# C9-C4 coordinated capture evidence

Structural completeness checks only the supplied offline relationships. The operator must verify that the record faithfully projects the protected original manifest.

Repeated transaction, sequence or snapshot references do not prove that each statement ran inside the coordinated transaction.

A single aggregate output row is never a count of source rows covered.

A rejected or partial capture prefix keeps the original 30-day review-hash deadline.

G1–G6 remain operator-only and unperformed, and cloud sync stays off.

## Operator record

Use one record for each capture attempt, including retries, in a fresh dedicated session under the [backup manifest's protected evidence controls](backup-export.md). Verify the role, selected source database and APP schema before BEGIN with ordinal 1's single context-check SELECT, including CURRENT_SESSION(), as shown in the backup procedure. Retain that query ID and its exact displayed session value in the protected transcript; derive the session reference from that value. G1 must separately qualify unload and SET continuity. Keep the original protected transcript, manifest, table-file inventory and checksum observations.

Finalise the manifest before deriving its portable record. The operator selects that immutable original independently, then the CLI hashes its exact bytes. An edit to the manifest changes the binding. The record contains correlatable references. Protect their mapping to original sources and authorisations. Keep credentials, Authorization headers, raw identifiers, query IDs, note text and raw outputs out of portable records and public evidence. Follow existing protected handling and access procedures.

Record the detailed per-file COPY rows, complete selected tables-subtree inventory, retained lengths and checksums independently. Remove exactly the selected destination prefix from each observed filename. Reject projection if the remainder contains a slash or fails the name grammar. Exact detailed-output column forms need G1 qualification. Zero output rows give an empty file array. Preserve source profiles independently of per-row presence and source aggregate keys. COUNT(*) supplies rows covered. A non-null count supplies a separate profile value.

The relationship checks compare COPY row sums with source counts, inventory keys and sizes with exported files, and retained lengths with COPY sizes. Inventory identity uses the case-sensitive pair of exact strings `[location, name]` for duplicates, set equality and size lookup without normalising or re-splitting either field. They check the profile output shape and rows covered, path-presence tallies and reference-key counts and uniqueness. They cannot establish LIST completeness, checksum authenticity, faithful projection or transaction membership. Those remain operator observations supported by the protected manifest and dedicated session transcript.

## Grammar and canonical form

Use compact UTF-8 JSON with one final LF, recursively exact keys and no extra fields. Tokens use their complete ASCII string. Commits have 40 lowercase hexadecimal characters and references have 64. Names have 1–128 ASCII letters, digits, underscore, dot or hyphen, never an initial dot or two consecutive dots. Presence is six ASCII bits. Integers are safe and nonnegative, while boundary sequences and file sizes are positive. The source database is exactly ROASTPILOT or ROASTPILOT_DEV.

Arrays sort stably by the indicated key without deduplication. Profiles and their summary paths have fixed tuple order. Tables are ordered cloud_roasts, roast_telemetry, roast_artifacts, tasting_reviews, reference_roast_summaries, cloud_sync_coordination, cloud_roast_tombstones, cloud_roast_field_revisions.

| Object | Exact key order |
| --- | --- |
| Record | evidence, version, cloud_commit, plan_commit, source_db, backup, manifest, session, context, preflight_files, boundary, snapshot, statements, counts, exports, listing, profiles, presence, reference_keys |
| Context | role, database, schema |
| Boundary | s0_txn, s0_seq, s1_txn, s1_seq, decision |
| Statement | ordinal, kind, table, query, session, transaction, snapshot, status |
| Count | table, rows |
| Export | table, destination, files |
| File | location, name, backup, rows, bytes, retained |
| Retained | bytes, sha256 |
| Listing | location, name, bytes |
| Profile | target, table, output_rows, rows_covered, null_count, wrong_type_count, paths |
| Path | path, count |
| Presence | rows, containing objects ordered row, present |
| Reference key | key, values |

The evidence tag is `roastpilot/c9-c4/capture`, version 1. Context is ROASTPILOT_ADMIN, the selected source database, APP. Boundary decision is ACCEPT or REJECT. Statement status is succeeded, failed or indeterminate. Statement table and association references may be null where specified. Retained metadata may be null pending a digest.

Statements sort by ordinal, counts and exports by table order, files by name, listing by location then name, presence by row and reference keys by key. Locations and destinations equal `tables/<table>/`. Every file carries the record's backup reference. The three profiles are summary/cloud_roasts, raw/roast_telemetry and key_patterns/reference_roast_summaries. The summary path tuple is started_at_utc, beans_added_at_utc, first_crack_at_utc, beans_dropped_at_utc, development_time_percent, total_roast_seconds. Other paths are empty.

## Statement sequence

Retain 27 distinct observed query references in order. Context check, preflight list, BEGIN, enter, S0 transaction, S0 sequence, S0 SELECT and snapshot are ordinals 1–8. The eight COPY statements occupy 9–16 in table order. Counts is 17. Summary profile, per-row summary presence, raw profile, key-patterns profile and reference keys are 18–22. S1 transaction, S1 sequence, S1 SELECT, decision and COMMIT or ROLLBACK are 23–27.

Immediately after SET backup_snapshot_ts (ordinal 8) and before the first COPY (ordinal 9), submit the single observational SELECT shown in the backup procedure for CURRENT_SESSION(), CURRENT_TRANSACTION() and $backup_snapshot_ts. Retain its distinct query ID (different from all 27 ordinal query IDs), its position between those statements and its three exact displayed values in the protected transcript. Confirm the session matches ordinal 1 and the transaction matches S0. Derive the snapshot reference from the exact displayed timestamp using the existing framing. This is a separate protected observation: the portable sequence remains 27 ordinals, and no extra statement or fields are added to the portable record. G1's transcript check must account for the observation and demonstrate transaction continuity across it, SET and all unloads. Missing, ambiguous or mismatched evidence leaves the capture unqualified under the existing rejection rules.

Associate each independently submitted statement at ordinals 9–22 with the protected session, S0 transaction and snapshot. Use null for missing or unverified associations. All other ordinal associations are null. Query references identify observed submitted statements and exclude client download events. Equal S0/S1 transaction and sequence pairs require ACCEPT and COMMIT. Unequal pairs require REJECT and ROLLBACK and cannot qualify.

## Reference framing

Hash the UTF-8 segments separated by one LF with no final LF using SHA-256. Keep the exact underlying observation in the protected manifest.

| Reference | Domain followed by segments |
| --- | --- |
| backup | `roastpilot/c9-c4/backup/v1`, approved backup stage, backup ID |
| session | `roastpilot/c9-c4/session/v1`, CURRENT_SESSION() result |
| s0_txn and s1_txn | `roastpilot/c9-c4/transaction/v1`, observed transaction value |
| query | `roastpilot/c9-c4/query/v1`, observed client-reported query ID |
| snapshot | `roastpilot/c9-c4/snapshot/v1`, displayed backup_snapshot_ts |
| row | `roastpilot/c9-c4/roast-row/v1`, cloud_roasts.id |
| key | `roastpilot/c9-c4/summary-key/v1`, compact JSON array [bean_origin,roast_level] with observed non-null string components |

The values reference hashes the exact canonical value line for that key in the original manifest. The manifest and retained.sha256 hashes use exact file bytes without domain framing.

## Offline invocation and result

Select expected bindings from independent current operator records.

```text
node --experimental-strip-types scripts/c4/capture-evidence-cli.mts --expected-cloud-commit <40-hex> --expected-plan-commit <40-hex> --expected-source-db <ROASTPILOT|ROASTPILOT_DEV> --expected-backup <64-hex> --manifest <manifest-file> <evidence-file>
```

Invalid argv exits 2 with empty stdout and one fixed usage line on stderr. The CLI reads the evidence and then the manifest. A failed read or empty manifest gives rejected unreadable and exit 1. All other outputs are one compact JSON line with empty stderr. A complete record gives `{"verdict":"evidence_structurally_complete","capture":"<sha256 of evidence bytes>"}` and exit 0. Preserve this capture digest and the manifest digest for U3b.

The first matching rejection reason wins in this order. schema covers decode, parse, strict schema and token failures. not_canonical covers byte spelling and order. binding_mismatch covers independent expected values and context database. preflight_nonempty requires an empty prefix. statement_sequence and query_reuse require the exact sequence and unique observed query references. contradiction requires boundary/decision/terminal agreement. capture_rejected covers any failed or indeterminate status or REJECT. statement_binding requires every read's session, transaction and snapshot associations. export_binding requires exactly eight table exports and correct destination, file location and backup. file_duplicate rejects duplicate file or listing keys. inventory_mismatch rejects missing/extra files, mismatched sizes or retained lengths. count_mismatch requires eight count rows. row_mismatch checks exact file-row sums without integer overflow. coordination_row requires one coordination row. profile_mismatch checks each output row, covered rows, bounded counters and reference keys. presence_mismatch checks per-row coverage, uniqueness and every path tally. A null retained digest gives incomplete digest_pending, exit 1. Every rejection also exits 1.

Structural completion leaves G1 qualification and operator corroboration pending. U3b needs a separate contract for restore verification bound to both capture and manifest, separately accepted current-source deletion reconciliation, adjusted baselines, identity filtering and recomputation. It also needs protected mapping and exact-component enumeration of tombstoned stage prefixes, including neighbouring names and unknown or incomplete inventories.
