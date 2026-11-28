# Backup, export and disaster recovery

This runbook gives an operator the manual procedure for exporting and restoring
the Snowflake roast data graph and its staged artifact files.

## Context and decisions

Production is database `ROASTPILOT`; DEV is `ROASTPILOT_DEV`. Set `<source_db>`
deliberately to the one being exported and never mix environments. Automated
exports are deferred to #552. This procedure creates no workflow, principal,
role, warehouse or grant and cannot weaken the grant boundary. See
[Production deployment](prod-deploy-runbook.md) and
[Key-pair rotation](key-rotation.md) for existing operator identities.

Use an approved three-part backup stage as `<approved_backup_stage>` and a
unique, immutable `<backup_id>`. The stage must be in a dedicated backup
database outside the protected database and covered by the approved retention,
encryption and access policy.
Do not create a stage or grant here. Record the source database, timestamp,
query IDs, row counts, stage listing and checksums in a protected manifest;
never put exported data in the repository.

### Placeholder grammar

`<approved_backup_stage>` must be the exact existing three-part name
`<backup_db>.<schema>.<stage>`. Each unquoted segment must match
`^[A-Za-z_][A-Za-z0-9_$]*$`, and `<backup_db>` must be neither `ROASTPILOT` nor
`ROASTPILOT_DEV`. Before substitution, require `<backup_id>` and every
`idempotency_key`-derived `<run_id>` to be 1–64 characters and match
`^[0-9A-Za-z_]+(?:-[0-9A-Za-z_]+)*$`.
Semicolons, quotes, whitespace, `/../`, and `--` are forbidden in those IDs and
in every stage-name segment. `<source_db>` must be exactly `ROASTPILOT` or
`ROASTPILOT_DEV`; validate it and a later `<recovery_db>` as one unquoted
identifier segment under the same identifier grammar. These values reach a
multi-statement SnowSQL script and local paths; unknown or non-matching input
is an injection or traversal risk and must fail closed.

Snowflake named-stage grammar requires bare `@stage/path` references; quoting
the whole reference as a string is not valid named-stage syntax. The closed
grammars above protect those sites. The local `file://` operands below are
single-quoted, as Snowflake permits, but quoting does not replace validation.

## Export principal

The expected owner role is `ROASTPILOT_ADMIN`. Exact ownership is
`[VERIFY-LIVE]`: as `ACCOUNTADMIN`, inspect the schema, all eight captured tables and the
stage; stop if the owner is unknown or differs.

```sql
USE ROLE ACCOUNTADMIN;
SHOW SCHEMAS LIKE 'APP' IN DATABASE <source_db>;
SHOW OBJECTS IN SCHEMA <source_db>.APP;
SHOW STAGES IN SCHEMA <source_db>.APP;
```

Accept only the exact `<source_db>.APP` schema row, the eight named table rows
and the exact `ROAST_ARTIFACTS` stage row. All must show the expected owner
before switching roles; stop if any owner differs, is missing or is unknown.

Separately verify the real three-part backup destination before unloading PII:

```sql
SHOW STAGES IN SCHEMA <backup_db>.<schema>;
DESCRIBE STAGE <backup_db>.<schema>.<stage>;
SHOW GRANTS ON STAGE <backup_db>.<schema>.<stage>;
```

Accept exactly the intended stage. Confirm its database is not `ROASTPILOT` or
`ROASTPILOT_DEV`, and verify its owner, encryption configuration and access
policy from these live results. Missing, ambiguous or unexpected state fails
closed. This destination-stage check is distinct from the protected database's
`@app.roast_artifacts` ownership check above.

Run as the verified owner and select that same source database:

```sql
USE ROLE ROASTPILOT_ADMIN;
USE DATABASE <source_db>;
USE SCHEMA APP;
```

`PUBLIC_WEB` must never perform this export. Its only read surface is two secure
views plus `app.submit_review`; both filter `visibility <> 'private'`, so a
view-sourced export silently omits private roasts. Export every table from the
`app.<base_table>` named below.
`ROASTPILOT_AGENT` can read the tables and stage for export, but its direct table
`INSERT`, `UPDATE` and `DELETE` privileges are revoked, so it cannot perform the
bulk-`COPY` row restore; use the verified owner role for backup and restore. It
is not write-incapable generally: it retains stage `WRITE` and constrained
writes through the owner-rights `app.upsert_roast` and
`app.load_roast_telemetry` procedures.

## What is backed up

| Target | Kind | Relationship or handling |
| --- | --- | --- |
| `app.cloud_roasts` | Base table | Parent; `idempotency_key` determines the artifact run directory. |
| `app.roast_telemetry` | Base table | Child by `roast_id`; temperatures are Celsius. |
| `app.roast_artifacts` | Base table | Child rows containing `stage_path`; distinct from the stage. |
| `app.tasting_reviews` | Base table | Child rows; contains optional PII and nullable IP hashes. |
| `app.reference_roast_summaries` | Base table | Derived aggregate; export for evidence, recompute on restore. |
| `app.cloud_sync_coordination` | Protocol table | Single writer-coordination row; exported as capture evidence and never restored. The target's pre-provisioned `cloud_sync_writer` row is used instead. |
| `app.cloud_roast_tombstones` | Protocol table | Permanent minimal deletion identity and order; restored. |
| `app.cloud_roast_field_revisions` | Protocol table | Per-field accepted revision and acknowledgement state; restored. |
| `@app.roast_artifacts` | Internal stage | `SNOWFLAKE_SSE` files under `<run_id>/`, distinct from table rows. |

The row graph is `app.cloud_roasts` parent to telemetry, artifact rows and
reviews. Snowflake does not enforce foreign keys. Stage files and
`app.roast_artifacts` rows are a separate pair to capture and restore together.

Eight tables are exported in one coordinated capture. A restore target's seven data tables must be empty and its pre-provisioned `cloud_sync_writer` row must exist. Six data tables are loaded from the capture; `app.reference_roast_summaries` is recomputed rather than loaded, and the captured coordination row is never loaded.

## C9-C2 coordinated backup boundary (operator-only, unqualified)

All eight table exports below use one coordinated capture. These instructions
replace independent/quiescence-only capture as sufficient evidence. No live
capture or restore is authorised by software delivery; G1 must qualify unloads
inside the transaction, SHOW/SQLID membership and every command below.

Before capturing tables: `BEGIN; CALL app.cloud_sync_enter();` then record
`current_transaction()` and coordination `write_seq` as S0. Keep that same
transaction across all eight table exports, counts and source profiles. After
those reads, record both values again as S1. The S0/S1 equality clause is exact:
**both transaction identifiers and both write_seq values must be equal**.
Any difference, NULL or unknown value rejects the capture: an admitted writer
committed or an unload committed implicitly. Reject and ROLLBACK; otherwise
COMMIT after recording S1. Whether unloads are supported in that transaction is
unproven until G1; inability to preserve the boundary rejects the capture.
Stages remain separate and require the existing quiescence/checksum discipline.

For restore, select a freshly migrated target, then `BEGIN; CALL app.cloud_sync_enter();`
before preconditions or data reads. All seven data tables must contain zero rows:
cloud_roasts, roast_telemetry, roast_artifacts, tasting_reviews,
reference_roast_summaries, cloud_roast_tombstones and cloud_roast_field_revisions.
The coordination table must have exactly one row named `cloud_sync_writer`.
Never load the captured coordination row. Restore identities/tombstones and
field revisions consistently with the parent/child ordering below. Do not PUT
stage files for tombstoned identities. Stage upload and transactional DML are
separate; an upload is not an acknowledgement or erasure guarantee.
Load all target rows provisionally in that same isolated, uncommitted
coordinated transaction before reconciliation; do not expose them or
reconnect a writer. The detailed restore order below governs file uploads.

Before reconciliation, set the preliminary coordination floor under that SAME
target transaction: `UPDATE app.cloud_sync_coordination SET write_seq = GREATEST(write_seq, <floor>) WHERE lock_name = 'cloud_sync_writer'`.
The floor is `GREATEST(<captured S1>, COALESCE(MAX(accepted_write_seq),0), COALESCE(MAX(deletion_write_seq),0))`
over restored revision/tombstone state. Then `SELECT COUNT(*) FROM app.data_quality_violations`
must return 0 before proceeding to reconciliation. Any nonzero result, failed
count or error means ROLLBACK.

Reconciliation is itself coordinated before accepting or reconnecting any
writer, never an unlocked source-side shortcut: obtain current source tombstones
and revisions through the same source capture protocol, and under the coordinated
target transaction merge newer tombstones, cascading/excluding their matching
roasts, reviews, telemetry, artifacts and field revisions.

Any source accepted_write_seq above captured S1 or any revision differing from
the capture makes restore **unreconciled**: STOP; only the operator decides.
If source history is unreachable, record "post-capture deletion/ack state unverified";
writers remain disconnected without an explicit operator decision. Never accept
unknown post-capture deletion/ack state as ordinary recovery success.

Resolve reconciliation eligibility before rebuilding summaries. Proceed only
after the required reconciliation and the eligibility decision are complete.
Before any target-stage PUT, derive the separate protected reconciliation
acceptance baseline and retained-artifact inventory from captured inputs and
accepted reconciliation evidence, as specified below. Upload only that
retained inventory and verify every file and the complete allowed target-stage
inventory before rebuilding summaries. Exact comparison of both complete
protocol-metadata tables to the independent expected state is also required
before any PUT, again before final acceptance/COMMIT and after restore.
Unknown source history, bad files or
unprovable expectations reject recovery; no PUT on unknown eligibility.

After loading and applying the required tombstone and revision reconciliation,
rebuild summaries in that same coordinated target transaction. Do not load the
captured derived rows. Execute `DELETE FROM app.reference_roast_summaries` inside
that same target transaction. Do not use `TRUNCATE` or any implicit-commit
operation inside this coordinated restore boundary. Query each distinct non-null
`(bean_origin, roast_level)` group in the reconciled
`app.cloud_roasts`, and invoke `app.recompute_reference_summary` once per group
with bound connector parameters. Any failed or indeterminate rebuild rejects
recovery: roll back under the existing recovery rules and keep writers disconnected.

After rebuilding, repeat the exact control-state comparison against the same
protected expected tombstone and retained revision rows. It must succeed before
final acceptance/COMMIT; any unknown, failed or indeterminate comparison rejects
recovery and keeps writers disconnected under the existing rollback rules.
The exact retained roast identity/value comparison must also succeed alongside
that repeated tombstone/revision verification before final acceptance/COMMIT.

After rebuilding, set the final coordination floor under that SAME target
transaction: `UPDATE app.cloud_sync_coordination SET write_seq = GREATEST(write_seq, <floor>) WHERE lock_name = 'cloud_sync_writer'`.
The floor is `GREATEST(<captured S1>, COALESCE(MAX(accepted_write_seq),0), COALESCE(MAX(deletion_write_seq),0))`
over restored revision/tombstone state. Then `SELECT COUNT(*) FROM app.data_quality_violations`
must return 0 before COMMIT; any nonzero result, failed count or error means
ROLLBACK.

## Export procedure

### Export all eight base tables

Parquet is the explicit format. `HEADER=TRUE` is required on every unload so
Snowflake writes source column names instead of generated `_col0`, `_col1`, …
field names; the restore's `MATCH_BY_COLUMN_NAME` depends on those source names.
The VARIANT/Parquet round-trip is `[VERIFY-LIVE]`. A new `<backup_id>` and
`OVERWRITE=FALSE` prevent replacement.

For this coordinated table export, first pause stage writers and let in-flight
stage/row operations finish. Start a fresh, dedicated SnowSQL session for each
coordinated capture attempt, including retries. In every fresh session, reselect
the documented owner role `ROASTPILOT_ADMIN`, the explicitly selected source
database `<source_db>` and the `APP` schema. Before any capture command or
`BEGIN`, verify those exact values with `CURRENT_ROLE()`, `CURRENT_DATABASE()`
and `CURRENT_SCHEMA()`. Stop on a mismatch or any missing or uncertain result.
Include `CURRENT_SESSION()` alongside those three values in ordinal 1's single
context-check SELECT:

```sql
SELECT CURRENT_ROLE() AS role, CURRENT_DATABASE() AS database, CURRENT_SCHEMA() AS schema, CURRENT_SESSION() AS session_id;
```

Retain its query ID and exact displayed session value in the protected transcript;
derive the portable session reference from that value.
In the verified session, acquire the shared gate and record S0 before selecting
the single snapshot timestamp below. Keep
that transaction open through all eight unloads, counts, profiles and S1. Keep
stage writers paused through the complete `LIST`/`GET` and checksum window
because stages have no Time Travel. Quiescence alone never replaces the table
transaction boundary.

Before the first write, prove that both destinations are empty:

```sql
LIST @<approved_backup_stage>/<backup_id>/;
```

The `LIST` must return zero files. Stop if the prefix is non-empty: a reused or
partial `<backup_id>` must be resolved before export. Also confirm that
`file:///secure/roastpilot-backups/<backup_id>/stage/roast_artifacts/` is an
empty, operator-controlled local directory, newly created if necessary, before
any `GET`; stale local files must never be mixed into the new backup.

```sql
BEGIN;
CALL app.cloud_sync_enter();
SET backup_s0_txn = (SELECT CURRENT_TRANSACTION());
SET backup_s0_seq = (SELECT write_seq FROM app.cloud_sync_coordination WHERE lock_name = 'cloud_sync_writer');
SELECT $backup_s0_txn AS transaction_id, $backup_s0_seq AS write_seq, 'S0' AS boundary;
SET backup_snapshot_ts = CURRENT_TIMESTAMP();
SELECT CURRENT_SESSION() AS session_id, CURRENT_TRANSACTION() AS transaction_id, $backup_snapshot_ts AS snapshot_ts;
COPY INTO @<approved_backup_stage>/<backup_id>/tables/cloud_roasts/
  FROM (SELECT * FROM app.cloud_roasts AT(TIMESTAMP => $backup_snapshot_ts))
  FILE_FORMAT=(TYPE=PARQUET COMPRESSION=SNAPPY) HEADER=TRUE OVERWRITE=FALSE DETAILED_OUTPUT=TRUE;
COPY INTO @<approved_backup_stage>/<backup_id>/tables/roast_telemetry/
  FROM (SELECT * FROM app.roast_telemetry AT(TIMESTAMP => $backup_snapshot_ts))
  FILE_FORMAT=(TYPE=PARQUET COMPRESSION=SNAPPY) HEADER=TRUE OVERWRITE=FALSE DETAILED_OUTPUT=TRUE;
COPY INTO @<approved_backup_stage>/<backup_id>/tables/roast_artifacts/
  FROM (SELECT * FROM app.roast_artifacts AT(TIMESTAMP => $backup_snapshot_ts))
  FILE_FORMAT=(TYPE=PARQUET COMPRESSION=SNAPPY) HEADER=TRUE OVERWRITE=FALSE DETAILED_OUTPUT=TRUE;
COPY INTO @<approved_backup_stage>/<backup_id>/tables/tasting_reviews/
  FROM (
    SELECT * REPLACE (
      IFF(created_at <= DATEADD('day', -30, CURRENT_TIMESTAMP()),
          NULL, submitted_ip_hash) AS submitted_ip_hash
    )
    FROM app.tasting_reviews AT(TIMESTAMP => $backup_snapshot_ts)
  )
  FILE_FORMAT=(TYPE=PARQUET COMPRESSION=SNAPPY) HEADER=TRUE OVERWRITE=FALSE DETAILED_OUTPUT=TRUE;
COPY INTO @<approved_backup_stage>/<backup_id>/tables/reference_roast_summaries/
  FROM (SELECT * FROM app.reference_roast_summaries AT(TIMESTAMP => $backup_snapshot_ts))
  FILE_FORMAT=(TYPE=PARQUET COMPRESSION=SNAPPY) HEADER=TRUE OVERWRITE=FALSE DETAILED_OUTPUT=TRUE;
COPY INTO @<approved_backup_stage>/<backup_id>/tables/cloud_sync_coordination/
  FROM (SELECT * FROM app.cloud_sync_coordination AT(TIMESTAMP => $backup_snapshot_ts))
  FILE_FORMAT=(TYPE=PARQUET COMPRESSION=SNAPPY) HEADER=TRUE OVERWRITE=FALSE DETAILED_OUTPUT=TRUE;
COPY INTO @<approved_backup_stage>/<backup_id>/tables/cloud_roast_tombstones/
  FROM (SELECT * FROM app.cloud_roast_tombstones AT(TIMESTAMP => $backup_snapshot_ts))
  FILE_FORMAT=(TYPE=PARQUET COMPRESSION=SNAPPY) HEADER=TRUE OVERWRITE=FALSE DETAILED_OUTPUT=TRUE;
COPY INTO @<approved_backup_stage>/<backup_id>/tables/cloud_roast_field_revisions/
  FROM (SELECT * FROM app.cloud_roast_field_revisions AT(TIMESTAMP => $backup_snapshot_ts))
  FILE_FORMAT=(TYPE=PARQUET COMPRESSION=SNAPPY) HEADER=TRUE OVERWRITE=FALSE DETAILED_OUTPUT=TRUE;
```

The observational SELECT immediately after the snapshot SET and before the first
COPY is separate protected evidence between ordinals 8 and 9, not a new portable
ordinal. Retain its distinct query ID, its position and all three exact displayed
values in the protected transcript. Confirm its session equals ordinal 1's session
and its transaction equals S0. Derive the snapshot reference from its exact displayed
timestamp using the existing framing in the capture qualification procedure. G1's
transcript check must account for this observation and demonstrate transaction
continuity across it, SET and every unload. Missing, ambiguous or mismatched
evidence leaves the capture unqualified under the existing rejection rules.

Capture counts at that same point and record `$backup_snapshot_ts`:

```sql
SELECT 'cloud_roasts' AS object_name, COUNT(*) AS row_count FROM app.cloud_roasts AT(TIMESTAMP => $backup_snapshot_ts)
UNION ALL SELECT 'roast_telemetry', COUNT(*) FROM app.roast_telemetry AT(TIMESTAMP => $backup_snapshot_ts)
UNION ALL SELECT 'roast_artifacts', COUNT(*) FROM app.roast_artifacts AT(TIMESTAMP => $backup_snapshot_ts)
UNION ALL SELECT 'tasting_reviews', COUNT(*) FROM app.tasting_reviews AT(TIMESTAMP => $backup_snapshot_ts)
UNION ALL SELECT 'reference_roast_summaries', COUNT(*) FROM app.reference_roast_summaries AT(TIMESTAMP => $backup_snapshot_ts)
UNION ALL SELECT 'cloud_sync_coordination', COUNT(*) FROM app.cloud_sync_coordination AT(TIMESTAMP => $backup_snapshot_ts)
UNION ALL SELECT 'cloud_roast_tombstones', COUNT(*) FROM app.cloud_roast_tombstones AT(TIMESTAMP => $backup_snapshot_ts)
UNION ALL SELECT 'cloud_roast_field_revisions', COUNT(*) FROM app.cloud_roast_field_revisions AT(TIMESTAMP => $backup_snapshot_ts);
```

The protected manifest must also record source-snapshot VARIANT type/null
profiles for `app.cloud_roasts.summary`, `app.roast_telemetry.raw`, and
`app.reference_roast_summaries.key_patterns`, including non-null counts for the
nested `summary` paths used by summary recomputation. Preserve per-row presence
where needed to detect one row losing a value while another gains one. Record
every source `(bean_origin, roast_level)` key and its derived aggregate values from
`app.reference_roast_summaries` at `$backup_snapshot_ts`; exclude only identity
and update-timestamp fields. These are recovery acceptance baselines, not a
replacement for recomputation.

Run each source profile as its own statement, in this order, inside the same transaction and snapshot:

```sql
SELECT COUNT(*) AS rows_covered,
       COALESCE(COUNT_IF(summary IS NULL), 0) AS null_count,
       COALESCE(COUNT_IF(summary IS NOT NULL AND TYPEOF(summary) <> 'OBJECT'), 0) AS wrong_type_count,
       COALESCE(COUNT_IF(summary:started_at_utc IS NOT NULL), 0) AS started_at_present,
       COALESCE(COUNT_IF(summary:beans_added_at_utc IS NOT NULL), 0) AS beans_added_present,
       COALESCE(COUNT_IF(summary:first_crack_at_utc IS NOT NULL), 0) AS first_crack_present,
       COALESCE(COUNT_IF(summary:beans_dropped_at_utc IS NOT NULL), 0) AS beans_dropped_present,
       COALESCE(COUNT_IF(summary:development_time_percent IS NOT NULL), 0) AS development_present,
       COALESCE(COUNT_IF(summary:total_roast_seconds IS NOT NULL), 0) AS total_seconds_present
FROM app.cloud_roasts AT(TIMESTAMP => $backup_snapshot_ts);
SELECT id,
       IFF(summary:started_at_utc IS NOT NULL, '1', '0') || IFF(summary:beans_added_at_utc IS NOT NULL, '1', '0') ||
       IFF(summary:first_crack_at_utc IS NOT NULL, '1', '0') || IFF(summary:beans_dropped_at_utc IS NOT NULL, '1', '0') ||
       IFF(summary:development_time_percent IS NOT NULL, '1', '0') || IFF(summary:total_roast_seconds IS NOT NULL, '1', '0') AS presence
FROM app.cloud_roasts AT(TIMESTAMP => $backup_snapshot_ts)
ORDER BY id;
SELECT COUNT(*) AS rows_covered,
       COALESCE(COUNT_IF(raw IS NULL), 0) AS null_count,
       COALESCE(COUNT_IF(raw IS NOT NULL AND TYPEOF(raw) <> 'OBJECT'), 0) AS wrong_type_count
FROM app.roast_telemetry AT(TIMESTAMP => $backup_snapshot_ts);
SELECT COUNT(*) AS rows_covered,
       COALESCE(COUNT_IF(key_patterns IS NULL), 0) AS null_count,
       COALESCE(COUNT_IF(key_patterns IS NOT NULL AND TYPEOF(key_patterns) <> 'ARRAY'), 0) AS wrong_type_count
FROM app.reference_roast_summaries AT(TIMESTAMP => $backup_snapshot_ts);
SELECT bean_origin, roast_level, roast_count, review_count, avg_rating,
       first_crack_temp_avg_c, first_crack_temp_stddev_c, drop_temp_avg_c, drop_temp_stddev_c,
       development_percent_avg, first_crack_time_avg_s, total_time_avg_s, key_patterns
FROM app.reference_roast_summaries AT(TIMESTAMP => $backup_snapshot_ts)
ORDER BY bean_origin, roast_level;
```

Finish every source profile above within this same transaction and snapshot,
then record S1 and evaluate the capture boundary:

```sql
SET backup_s1_txn = (SELECT CURRENT_TRANSACTION());
SET backup_s1_seq = (SELECT write_seq FROM app.cloud_sync_coordination WHERE lock_name = 'cloud_sync_writer');
SELECT $backup_s1_txn AS transaction_id, $backup_s1_seq AS write_seq, 'S1' AS boundary;
SELECT IFF($backup_s0_txn IS NOT NULL AND $backup_s1_txn IS NOT NULL
           AND $backup_s0_seq IS NOT NULL AND $backup_s1_seq IS NOT NULL
           AND $backup_s0_txn = $backup_s1_txn AND $backup_s0_seq = $backup_s1_seq,
           'ACCEPT', 'REJECT') AS capture_boundary_decision;
```

The operator must observe exactly one `ACCEPT` decision and retain both complete
S0/S1 rows. Any failed or indeterminate command rejects the capture, as does a
missing or unknown value, missing decision, `REJECT` or unequal transaction or
sequence. On rejection, run `ROLLBACK;` and do not accept its exports. Otherwise
run `COMMIT;` only after recording S1 and confirming all earlier commands succeeded.
A failed or indeterminate commit also rejects the capture.
G1 must qualify SET/unload transaction continuity,
these commands and the complete snapshot boundary; offline text is not runtime
support. Keeping all table and stage writers paused is additional discipline,
never an alternative to BEGIN/entry/S0/snapshot/reads/S1/equality/COMMIT.

The review unload keeps a non-null hash only while it remains inside its
original 30-day window; the exact live purge predicate is applied before bytes
reach Parquet. Time passing can age a retained hash after export. Therefore any
backup still holding a non-null hash must be deleted or re-scrubbed by that
hash's original 30-day deadline. Rollback does not remove unloaded files. Apply
the same original 30-day review-hash deadline to rejected or partial backup
prefixes and delete or re-scrub their files by that deadline. The backup
retention, encryption and access policy must enforce that deadline; immutability
does not override it.

Bind the complete table-file inventory and each checksum to the protected original capture manifest. Use only previously approved evidence and access procedures. Missing, ambiguous or unsupported observations leave the capture incomplete. Keep the original protection and review-hash deadline. Record the capture's offline evidence and verify it with [the C9-C4 capture qualification procedure](c9-capture-qualification.md). Structural completeness does not qualify the capture.

### Export the internal artifact stage

The internal stage uses `SNOWFLAKE_SSE`. Retain its complete listing. Paths use
the `idempotency_key`-derived `<run_id>` directory. Download every directory and
compute checksums:

```sql
LIST @app.roast_artifacts;
GET @app.roast_artifacts/<run_id>/
  'file:///secure/roastpilot-backups/<backup_id>/stage/roast_artifacts/<run_id>/'
  PATTERN='.*';
```

`GET` and `PUT` are unavailable in a Snowsight worksheet. Run them with SnowSQL
or a file-transfer-capable connector. Preserve relative paths from `LIST`; do
not flatten run directories.
The files and exported `app.roast_artifacts` table are distinct targets. The
backup is incomplete unless both are present and reconcile.

## Privacy constraint

> **Privacy constraint (verbatim):** Hashed IP, never raw: `submitted_ip_hash` is
> a hash; no raw IP is stored or exported, and no step may reconstruct or derive
> one. `reviewer_name` is optional free-text PII, so the export is a PII-bearing
> artifact: store it encrypted, access-control it, and never paste it into an
> issue, pull request, chat or log. IP hashes are purged at 30 days or older by
> setting `submitted_ip_hash = NULL`; re-apply that purge after restore.
> Temperatures are Celsius everywhere; no Fahrenheit value or conversion is permitted.

## Restore and disaster recovery

Restore only into an empty target created by reviewed migrations. Verify its
database and owner role live. Never use `PUBLIC_WEB` or `ROASTPILOT_AGENT`.
Stop if identity, age, checksums, completeness or ownership is unknown.

Immediately before any load, deliberately select the recovery database rather
than inheriting the earlier source selection. `<recovery_db>` is the intended
recovery target, not a default alias for the manifest's source database:

```sql
USE DATABASE <recovery_db>;
USE SCHEMA APP;
SELECT CURRENT_DATABASE(), CURRENT_SCHEMA();
BEGIN; CALL app.cloud_sync_enter();
SELECT
  (SELECT COUNT(*) FROM app.cloud_roasts) AS cloud_roasts,
  (SELECT COUNT(*) FROM app.roast_telemetry) AS roast_telemetry,
  (SELECT COUNT(*) FROM app.roast_artifacts) AS roast_artifacts,
  (SELECT COUNT(*) FROM app.tasting_reviews) AS tasting_reviews,
  (SELECT COUNT(*) FROM app.reference_roast_summaries) AS reference_roast_summaries,
  (SELECT COUNT(*) FROM app.cloud_roast_tombstones) AS cloud_roast_tombstones,
  (SELECT COUNT(*) FROM app.cloud_roast_field_revisions) AS cloud_roast_field_revisions,
  (SELECT COUNT(*) FROM app.cloud_sync_coordination WHERE lock_name = 'cloud_sync_writer') AS named_coordination_rows;
LIST @app.roast_artifacts;
```

`CURRENT_DATABASE()` must exactly equal the deliberately chosen recovery
target, all seven data-table counts must be zero, with exactly one named coordination row, and `LIST @app.roast_artifacts;` must
return zero files. A non-empty stage is persisted state from a prior or partial
restore and must be cleaned through the approved recovery cleanup process before
this preflight is repeated. Stop before `COPY` if the target is the live source,
any table or stage is non-empty, or identity is unknown. Reusing the source name
is permissible only after the former source is unavailable, a fresh migration
has recreated an empty schema, and the operator has explicitly approved that
disaster-recovery target.

### Bind captured inputs to original evidence

Before deriving any reconciliation acceptance baseline, verify the complete
captured table-file inventory and each file checksum against the protected
immutable original capture manifest. Reconstruct the complete captured row
sets and require the original recorded row counts for ALL EIGHT captured
tables: `cloud_roasts`, `roast_telemetry`, `roast_artifacts`, `tasting_reviews`,
`reference_roast_summaries`, `cloud_sync_coordination`, `cloud_roast_tombstones`
and `cloud_roast_field_revisions`. Explicitly include the complete captured
tombstone and field-revision row sets. This uses original capture counts,
before accepted deletions adjust any later expectations, not target counts.

Missing or extra files, checksum mismatch, missing or extra rows, conflicting
evidence, or any unknown, failed or indeterminate check rejects recovery.
An incomplete captured tombstone or field-revision row set must be rejected
against the original manifest counts and file evidence before adjusted
baseline derivation. Do not alter the original manifest, exports, original
counts or capture procedure to make an incomplete backup pass. Keep the
existing capture boundary and source-history eligibility checks. These are
protected operator-only input checks, not a new capture or reconciliation
algorithm; no captured private data belongs in public logs or fixtures.

Snowflake does not enforce foreign keys; an out-of-order restore can silently
create orphans. Load the parent before its children: `app.cloud_roasts`, then
`app.roast_telemetry`, `app.roast_artifacts` rows and `app.tasting_reviews`, with
tombstones and field revisions loaded consistently in that same transaction.
All COPY templates below are provisional row loads inside the same isolated,
uncommitted coordinated target transaction. They are not recovery acceptance:
do not expose the rows or reconnect any writer. Stage upload and file checks
follow the complete row loads and deletion reconciliation, not artifact-row
insertion. This supersedes the earlier stage-before-artifact-row ordering.

### Load provisional parent and telemetry rows

```sql
COPY INTO app.cloud_roasts
  FROM @<approved_backup_stage>/<backup_id>/tables/cloud_roasts/
  FILE_FORMAT=(TYPE=PARQUET) MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE ON_ERROR=ABORT_STATEMENT PURGE=FALSE;
COPY INTO app.roast_telemetry
  FROM @<approved_backup_stage>/<backup_id>/tables/roast_telemetry/
  FILE_FORMAT=(TYPE=PARQUET) MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE ON_ERROR=ABORT_STATEMENT PURGE=FALSE;
```

### Load provisional artifact rows and reviews

```sql
COPY INTO app.roast_artifacts
  FROM @<approved_backup_stage>/<backup_id>/tables/roast_artifacts/
  FILE_FORMAT=(TYPE=PARQUET) MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE ON_ERROR=ABORT_STATEMENT PURGE=FALSE;
COPY INTO app.tasting_reviews
  FROM @<approved_backup_stage>/<backup_id>/tables/tasting_reviews/
  FILE_FORMAT=(TYPE=PARQUET) MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE ON_ERROR=ABORT_STATEMENT PURGE=FALSE;
```

An old backup can revive already-purged `submitted_ip_hash` values. Before
admitting traffic, re-apply the retention rule:

```sql
UPDATE app.tasting_reviews
SET submitted_ip_hash = NULL
WHERE submitted_ip_hash IS NOT NULL
  AND created_at <= DATEADD('day', -30, CURRENT_TIMESTAMP());
```

If backup age or retention horizon is unknown, fail closed: set every non-null
`submitted_ip_hash` in restored `app.tasting_reviews` to `NULL`.

### Load tombstones and field revisions

Load the captured cloud_roast_tombstones and cloud_roast_field_revisions as
part of this same coordinated target transaction. Never load the captured
coordination row. All row loads must be complete before the next step; do not
PUT files or reconnect writers at this point. Captured and newer tombstones
must exclude every matching loaded parent, child and revision row before any
PUT or acceptance, using the existing validated identity and cascade rules.

Load the captured values without initialising or resetting accepted revisions
or write sequences. These two COPY templates are provisional loads in the SAME
isolated, uncommitted, coordinated target transaction:

```sql
COPY INTO app.cloud_roast_tombstones
  FROM @<approved_backup_stage>/<backup_id>/tables/cloud_roast_tombstones/
  FILE_FORMAT=(TYPE=PARQUET) MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE ON_ERROR=ABORT_STATEMENT PURGE=FALSE;
COPY INTO app.cloud_roast_field_revisions
  FROM @<approved_backup_stage>/<backup_id>/tables/cloud_roast_field_revisions/
  FILE_FORMAT=(TYPE=PARQUET) MATCH_BY_COLUMN_NAME=CASE_INSENSITIVE ON_ERROR=ABORT_STATEMENT PURGE=FALSE;
```

Never load the captured coordination row. G1 must still qualify both commands
and transaction continuity; the templates are not live execution evidence.

### Reconcile the complete graph before files

Apply the preliminary coordination floor and zero-quality check from the
coordinated boundary above, then perform its current-source tombstone/revision
reconciliation under the same coordinated target transaction. Obtain the
current source evidence through the same source capture protocol. Apply the
existing validated identity and cascade/exclusion rules to the complete loaded
graph, including captured and newer tombstones. Resolve reconciliation
eligibility before any PUT. A changed or newer source acknowledgement/revision,
ambiguous identity, unknown or unreachable source deletion state means STOP:
no PUT and no ordinary recovery success. Preserve the existing operator-only
decision boundary; this does not authorise restoring newer edits.

### Derive a separate reconciliation acceptance baseline

Derive adjusted expectations only after the complete captured-input checks
against the immutable original manifest above have succeeded.

Preserve the original protected capture manifest and exports unchanged as
evidence. Derive and protect a separate reconciliation acceptance baseline
independently from those captured inputs and the verified, eligible deletion
reconciliation evidence. Record the original manifest identity and the accepted
reconciliation evidence with this baseline, including the retained identities
and their captured file names, sizes and checksums. Never derive expected
results from restored-target query results, or rewrite the original manifest
to match the target. Unknown or unprovable expectations reject recovery.

Filter the captured parent and child rows using the existing validated identity
and cascade rules. Count each matching captured identity once; repeated
tombstones must not double-count it, and a tombstone matching no captured row
must not subtract any row. Do not decrement counts by the number of tombstones.
Apply the matching parent exclusion to its captured telemetry, artifact, review
and field-revision rows. Ambiguous identity is a STOP, never a guessed match.
This describes the existing deletion reconciliation, not a new filtered-Parquet
input mechanism or reconciliation algorithm.

The independent baseline must contain:

- Exact captured `operator_rating`, `operator_notes` and
  `contributed_to_learning` values for every surviving retained roast, bound to
  its captured `id`, `idempotency_key` and `public_slug`. Exclude ONLY identities
  removed by the existing accepted deletion reconciliation. Preserve explicit
  SQL NULL in nullable ratings and private notes exactly; preserve the consent
  boolean exactly. Never initialise or reset these values or revisions, infer
  expected values from the target, or restore newer edits/acknowledgements.
  Keep the existing identity and reconciliation rules. This baseline is
  protected and operator-only: never put private note content or other roast
  data into public logs, repository fixtures, PRs or new public projections.
- Complete expected permanent tombstone rows after the existing validated
  reconciliation: preserve every captured tombstone and include every eligible
  authoritative tombstone admitted by those rules. Bind all four fields exactly:
  `cloud_roast_id`, `idempotency_key`, `public_slug`, `deletion_write_seq`.
  Preserve legitimate NULL cloud IDs and legacy NULL deletion sequences exactly;
  never invent an ID or coerce a legacy NULL sequence to zero.
- Exact retained per-field revision rows for every surviving restored roast:
  `cloud_roast_id`, `field_name`, `accepted_revision`, `accepted_write_seq`, from
  the captured state under the unchanged eligibility rules. Exclude revision
  rows only for identities removed by the accepted deletion reconciliation.
  Preserve the exact captured acknowledgement values; do not fabricate
  revision-zero rows, restore newer edits/acknowledgements or infer values from
  the target.
- Expected counts for `app.cloud_roast_tombstones` and
  `app.cloud_roast_field_revisions` as supplementary protocol-metadata checks.
  These TWO counts do not replace the FOUR loaded data-table counts or exact
  control-state comparisons. Derive all expected rows and counts only from the
  immutable captured inputs and verified eligible reconciliation evidence.
- Expected counts for all four loaded tables: `app.cloud_roasts`,
  `app.roast_telemetry`, `app.roast_artifacts` and `app.tasting_reviews`, computed
  from the retained captured rows rather than tombstone counts.
- Expected VARIANT null/type/presence profiles, including the captured nested
  summary paths and per-row presence for retained identities. Derive the
  expected rebuilt `key_patterns` profile under the unchanged summary rules.
- Expected reference-summary keys and every aggregate value after the permitted
  deletions. Derive them independently from the retained captured roast,
  telemetry and review rows using the unchanged aggregation semantics and the
  independent `contributed_to_learning = true` filter. Retained opted-out rows
  still count in loaded tables but never contribute to those aggregates. Keep
  the existing grouping, time anchors, telemetry selection/tie rules and null
  semantics; include the expected rebuilt `key_patterns` values. No restored
  summary output is an oracle for itself.
- The retained-artifact inventory: only captured files belonging to surviving,
  non-tombstoned artifact identities, bound to the existing validated run keys,
  relative names, sizes and checksums. Derive this inventory from the protected
  captured graph and accepted reconciliation evidence, not the target listing.

With unchanged reconciliation, retain the original applicable expectations.
For example, if two contributing captured roasts share a group and a valid
deletion matches one of them, the expected roast count is one in the derived
acceptance baseline; the original capture evidence still records two. Derive
the remaining profiles, children and aggregate values from the surviving
captured rows; never merely subtract one from every count or reuse an average
that included the deleted roast.

### Compare exact control state before files

After all provisional loads, coordinated reconciliation/eligibility and
independent baseline derivation, compare BOTH complete target protocol-metadata
tables with the independently expected rows and every field value. Require
null-safe equality and no missing, extra, duplicate or mismatched row. NULL
matches only an expected NULL; an unexpected NULL or a NULL-to-value change
rejects recovery. Count equality or a zero-quality result alone is insufficient.

Read the complete target rows, without filtering or DISTINCT that could hide
missing, extra or duplicate control state:

```sql
SELECT cloud_roast_id, idempotency_key, public_slug, deletion_write_seq
FROM app.cloud_roast_tombstones;
SELECT cloud_roast_id, field_name, accepted_revision, accepted_write_seq
FROM app.cloud_roast_field_revisions;
```

The observations above are only actual target state for comparison, never the
source of expected state. Compare the complete target `app.cloud_roast_tombstones`
and `app.cloud_roast_field_revisions` against the same protected expected rows;
also check both supplementary protocol-table counts. Do not reset or repair
unexpected target values to make the comparison pass.

#### Compare retained roast values with acknowledgements

Observe the complete target roast identity/value rows read-only, alongside
the complete tombstone and field-revision comparisons. Run this observation
only in the protected operator workflow; its private note results must not be
copied into public logs, repository fixtures, PRs or public projections:

```sql
SELECT id, idempotency_key, public_slug, operator_rating, operator_notes,
       contributed_to_learning
FROM app.cloud_roasts;
```

Require null-safe exact complete row/value equality against the independently
expected retained captured roast rows: no missing, extra, duplicate, identity,
field-value or NULL mismatch. Bind each value to its captured `id`,
`idempotency_key` and `public_slug`; preserve legitimate explicit SQL NULL
ratings/notes and the consent boolean exactly. The query observes actual
target state only; it never defines expected values. Do not change data or
reset revisions to make verification pass.

The exact retained roast identity/value comparison must succeed alongside
tombstone/revision verification BEFORE any PUT, again before final
acceptance/COMMIT, and in read-only post-restore verification. Matching
acknowledgement numbers, counts, valid field types, VARIANT profiles or
aggregates alone is insufficient. The FOUR data-table count comparisons and
TWO supplementary protocol-table counts are all required; none replaces the
exact state comparisons. Any unknown, failed or indeterminate value check
rejects recovery: before COMMIT roll back target rows; after COMMIT keep the
target isolated and unaccepted, with writers disconnected. Stage effects
remain separate and nontransactional, with no new REMOVE or cleanup authority.

A target with the correct captured revision rows but a different or missing
`operator_rating`, `operator_notes` or `contributed_to_learning` value must be
rejected, even when counts, shapes, tombstones and revision comparisons pass.
This includes a lost nullable rating/private note represented by an unexpected
NULL. No new SQL comparison algorithm or Snowflake runtime qualification is
selected by these requirements.

Exact control-state verification must succeed BEFORE any PUT, again before
final acceptance/COMMIT, and in read-only post-restore verification. Any unknown,
failed or indeterminate comparison rejects recovery and keeps writers
disconnected. Before COMMIT, roll back target rows under the existing rules;
after COMMIT, keep the target isolated and unaccepted. Existing source-history
and changed-revision STOP conditions remain unchanged.

A target missing even one captured permanent tombstone must be rejected even
when all FOUR data-table counts and data quality pass. A target with three
structurally valid revision rows but lower or different `accepted_revision` or
`accepted_write_seq` must be rejected despite passing shape checks. Missing,
extra or duplicate control rows and unexpected NULL/value changes reject
recovery. This verifies the existing state; it chooses no new reconciliation
or cleanup algorithm and makes no Snowflake runtime claim.

### Upload and verify only retained artifact files

Only after eligibility and the independent baseline/retained-artifact inventory
are complete, upload the expected retained, checksummed captured files to their
original validated prefixes. Do not PUT stage files for tombstoned identities.
The wildcard template below is permitted only when every local file it selects
is in that retained-artifact inventory; otherwise STOP without uploading it.
Because `GET` preserved stored bytes, use `AUTO_COMPRESS=FALSE`; another export
method must explicitly match its compression.

```sql
PUT 'file:///secure/roastpilot-backups/<backup_id>/stage/roast_artifacts/<run_id>/*'
  @app.roast_artifacts/<run_id>/
  AUTO_COMPRESS=FALSE OVERWRITE=FALSE;
```

`PUT` requires SnowSQL or a file-transfer-capable connector, not Snowsight.
Verify each retained file's name, size and checksum and the complete permitted
target-stage inventory against the independently derived retained-artifact
inventory `[VERIFY-LIVE]` before rebuilding summaries. Missing, unexpected,
tombstoned, unmatched or unverified files reject recovery. A provisional
metadata row is not evidence that its file exists or is correct. Do not excuse
an unexpected target file just because every expected file was found.

Stage effects do not roll back. If disallowed or unverified files were already
uploaded, STOP and keep the target isolated under the existing separately
authorised recovery cleanup and empty-target preflight rules. This selects no
automatic REMOVE, new cleanup recipe, actor or privilege. A point-in-time
listing does not prove permanent prefix emptiness or atomic erasure. The D223
residual is limited to later appliance uploads under its existing permission;
it never excuses preventable operator restore uploads.

### Rebuild and finish the coordinated target transaction

Only after full file verification, rebuild summaries using the transactional
DELETE and existing procedure in the coordinated boundary above. Then repeat
the exact control-state comparison against the same protected expected rows.
Repeat the null-safe exact retained roast identity/value comparison alongside
those control-state checks against the same independent captured-value
expectations.
Only after it succeeds, apply
the final coordination floor and zero-quality check before COMMIT. No captured
coordination-row load or implicit-commit operation is permitted. Any failed or
indeterminate command, bad file, unknown check or inability to maintain this
same transaction rejects recovery: roll back target rows and keep writers
disconnected. Stage files do not roll back with those rows. A failed
post-commit verification keeps the target isolated and unaccepted. G1 must
still qualify every command and the complete runtime sequence; G1–G6 remain
operator-only and unperformed, with the feature OFF.

## Verify

Repeat both complete protocol-metadata table comparisons and their
supplementary counts in this read-only post-restore verification. Use the
same protected expected tombstone and retained revision rows, never values
inferred from the target. Null-safe exact equality must again reject every
missing, extra, duplicate or mismatched row and unexpected NULL/value change.
An unknown, failed or indeterminate result keeps recovery unaccepted and the
target isolated with writers disconnected. The four data-table counts below
remain required and cannot substitute for these complete control-state checks.

Repeat the exact retained roast identity/value comparison read-only alongside
the tombstone/revision comparisons after restore. Use the same independent
protected captured-value expectations and reject every missing, extra,
duplicate, identity, value or NULL mismatch. Do not reset values or revisions
to pass. Unknown, failed or indeterminate checks leave recovery unaccepted,
the target isolated and writers disconnected. The four data-table and two
supplementary protocol-table counts remain required; none replaces exact
value and acknowledgement state verification.

Before accepting recovery, validate the restored semi-structured values:

```sql
SELECT
  COUNT(*) AS roast_count,
  COUNT_IF(summary IS NULL) AS summary_null,
  COUNT_IF(TYPEOF(summary) <> 'OBJECT') AS summary_not_object,
  COUNT_IF(summary:started_at_utc IS NOT NULL) AS started_at_present,
  COUNT_IF(summary:beans_added_at_utc IS NOT NULL) AS beans_added_present,
  COUNT_IF(summary:first_crack_at_utc IS NOT NULL) AS first_crack_present,
  COUNT_IF(summary:beans_dropped_at_utc IS NOT NULL) AS beans_dropped_present,
  COUNT_IF(summary:development_time_percent IS NOT NULL) AS development_present,
  COUNT_IF(summary:total_roast_seconds IS NOT NULL) AS total_seconds_present
FROM app.cloud_roasts;
SELECT
  COUNT_IF(raw IS NULL) AS raw_null,
  COUNT_IF(raw IS NOT NULL AND TYPEOF(raw) <> 'OBJECT') AS raw_not_object
FROM app.roast_telemetry;
SELECT
  COUNT_IF(key_patterns IS NULL) AS key_patterns_null,
  COUNT_IF(key_patterns IS NOT NULL AND TYPEOF(key_patterns) <> 'ARRAY') AS key_patterns_not_array
FROM app.reference_roast_summaries;
```

`summary_null` and every unexpected-type count must be zero. The other null,
nested-path and per-row presence results must equal the retained-row profiles
in the separately protected reconciliation acceptance baseline; an unexpected
loss is a restore failure even when the procedure returned success. Apply the
same comparison to every additional captured VARIANT shape, adjusted only by
the accepted matching deletion reconciliation.

All results here are `[VERIFY-LIVE]`. Compare the reconciliation acceptance
baseline counts only for the four loaded tables: `app.cloud_roasts`, `app.roast_telemetry`, `app.roast_artifacts`
and `app.tasting_reviews`. Confirm zero orphan `roast_id` values in the three
child tables by left-joining each to `app.cloud_roasts`. Confirm every
`app.roast_artifacts.stage_path` resolves under `@app.roast_artifacts` with its
expected checksum. Compare the complete target-stage listing to the
independently derived retained-artifact inventory. No missing, unexpected or
tombstoned file is acceptable. A point-in-time match does not promise permanent
prefix emptiness.

Confirm no retained `submitted_ip_hash` is 30 days old or older. Require zero
owner-only data-quality violations. Read the rebuilt summary rows and compare
their keys and values with the reconciliation acceptance baseline. This
verification is read-only:

```sql
SELECT bean_origin, roast_level, roast_count, review_count, avg_rating,
       first_crack_temp_avg_c, first_crack_temp_stddev_c,
       drop_temp_avg_c, drop_temp_stddev_c, development_percent_avg,
       first_crack_time_avg_s, total_time_avg_s
FROM app.reference_roast_summaries
ORDER BY bean_origin, roast_level;
```

Never compare only the summary row count with the exported snapshot: an absent
or zero-count old group can legitimately change it. Procedure success alone is
not acceptance evidence; the VARIANT profiles and freshly derived aggregate
values must match the reconciliation acceptance baseline. Keep the target isolated and stop if any check
is unknown or fails.

## Ownership summary

| Step | Owner and identity |
| --- | --- |
| Verify source and target ownership | Operator as `ACCOUNTADMIN` |
| Export all eight captured tables | Operator through verified `ROASTPILOT_ADMIN` ownership |
| `LIST` and `GET` `@app.roast_artifacts` | Operator through verified owner role using SnowSQL or connector |
| Protect the backup and manifest | Backup operator in the approved encrypted store |
| Apply migrations to an empty recovery target | Deployment operator through `ROASTPILOT_ADMIN` |
| Restore table rows in order | Operator through verified `ROASTPILOT_ADMIN` ownership |
| `PUT` retained stage files after provisional row reconciliation | Operator through verified owner role using SnowSQL or connector |
| Re-purge restored IP hashes | Operator through verified `ROASTPILOT_ADMIN` ownership |
| Recompute summaries and complete live verification | Operator through verified `ROASTPILOT_ADMIN` ownership |

Schemachange owns schema evolution; this manual procedure owns only the data and
file movement. No CI job or public application principal substitutes for the
operator identities above.
