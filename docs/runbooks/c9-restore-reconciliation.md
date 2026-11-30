# C9 captured graph and source reconciliation

This offline, read-only check implements C4 U3b PR 2.1. It produces one closed
structural verdict. It does not derive, materialise or publish a baseline, accept
a real restore, contact a live service, execute SQL, or acquire another export.
Agent sync remains disabled. G1–G6 are operator-only and unperformed.

## Protected construction and independent acceptance

Follow [backup-export.md](backup-export.md) for the immutable original capture,
checksum verification, complete eight-table row reconstruction, and coordinated
source observation. Follow [c9-capture-qualification.md](c9-capture-qualification.md)
for original U3a canonical evidence, reference framing and original bindings.
Preserve every original input and all eight original counts without adjustment.

The accountable operator constructs the separate captured graph projection from
the checksum-verified original files under the existing protected controls. The
projection retains the contracted roast, telemetry, artifact, review, summary,
coordination, tombstone, revision, table-file and stage-file operands only. It
omits raw telemetry content, reviewer text, names, IP hashes, sliders, brew method
and summary aggregates. Legacy NULL identity/sequence values and empty notes
remain exact; no identity normalization or target-derived data is admitted.

The original table-file checksum record contains independently checked actual
local sizes and SHA-256 values, exact table/location/name identities and complete
membership. The operator corroborates every projected row against those files.
The existing protected store holds original files, the manifest, graph and
accepted source packet, all file checksums, independently expected digests and
the CLI output digest. Nothing protected belongs in public examples or logs.

The operator independently supplies the expected graph digest from verification
of the exact original-backed projection. Separately, the expected reconciliation
digest comes from the protected operator decision for this attempt and exact
packet from the existing coordinated source read. The CLI cannot make either
attestation. No usable real baseline exists without original-input corroboration.
This procedure selects no extra export, acquisition mechanism or Parquet adapter.

## Exact observed evidence

The operator corroborates actual execution, source membership, completeness,
context and timing from the protected transcript. The observation uses the
ROASTPILOT_ADMIN role, the expected source database and APP schema. Its distinct
later session and query references are not authentication or proof of freshness.
The independent attempt reference frames an operator-chosen, never-reused attempt
ID using the backup-ID grammar, including a distinct ID for retries.

The exact numeric OBS sequence is context_check, begin, enter, s0_txn, s0_seq,
s0_select, tombstone_read, revision_read, s1_txn, s1_seq, s1_select, decision,
then commit or rollback (ordinals 1–13). Only reads 7 and 8 carry session and
transaction associations; both match the packet session and S0 transaction.
All other associations are null. Query references are unique and disjoint from
U3a. ACCEPT agrees exactly with equal transaction and sequence boundaries, and
COMMIT agrees exactly with ACCEPT. Every statement must have succeeded. The
source sequence must be strictly later than original S1. The original captured
coordination value is recorded only; it is never a qualified snapshot floor.

Observed packets require non-null session, context, boundary and row arrays.
An unreachable packet requires all five nullable fields null and no statements;
its source history remains pending. Observed empty arrays are actual observations
and still face the complete integrity and reconciliation rules.

## Offline invocation and independent bindings

Use the current Cloud and Plan commits for the graph and packet, and the
original capture Cloud and Plan commits for U3a. Supply the original backup,
capture and manifest expectations independently; supply independent attempt,
graph and accepted-packet digests. The four file paths are read in the shown
order. No original flag may be omitted and no target operand is accepted.

```text
node --experimental-strip-types scripts/c4/restore-reconciliation-cli.mts --expected-cloud-commit <40-hex> --expected-plan-commit <40-hex> --capture-cloud-commit <40-hex> --capture-plan-commit <40-hex> --expected-source-db <ROASTPILOT|ROASTPILOT_DEV> --expected-backup <64-hex> --expected-capture <64-hex> --expected-manifest <64-hex> --expected-attempt <64-hex> --expected-graph <64-hex> --expected-reconciliation <64-hex> --capture-evidence <file> --manifest <file> --captured-graph <file> --reconciliation <file>
```

## Closed outcomes and precedence

First matching outcome wins, in this order:

1. Read failure or empty manifest: evidence_rejected / unreadable.
2. Capture digest, manifest digest or unchanged U3a failure: capture_unverified.
3. Independently expected graph or accepted-packet digest mismatch: binding_mismatch.
4. Graph schema, canonical bytes, current commits/source/capture/manifest bindings.
5. Packet schema, canonical bytes, current bindings and independent attempt.
6. Original eight counts, roast identities, per-row path presence (JSON null is
   present), summary/raw/key-pattern profiles, summary keys and coordination:
   capture_mismatch. Then exact original checksum-file membership and values:
   captured_file_inventory.
7. Captured key/slug uniqueness, tombstone uniqueness and overlap, child scope,
   revision scope before cardinality, sequence limits and stage/artifact
   uniqueness: captured_integrity, or captured_revision_scope for orphan or
   unknown-field revisions.
8. Unreachable source: evidence_incomplete / source_unobserved.
9. Session, query, exact OBS, boundary, terminal, association and context checks:
   observation_binding. Then status and ACCEPT checks: observation_rejected.
10. Strict chronology; source tombstone and revision integrity; permanent
    captured tombstone equality; newer deletion sequences; exact identity;
    excluded revision absence; source-only identities; newer acknowledgements;
    changed retained revisions, in that order.

Schema and canonical failures use schema and not_canonical respectively; field
bindings use binding_mismatch. All rejection reasons have verdict
evidence_rejected unless the pending source or STOP classification specifies
otherwise. A STOP emits reconciliation_stopped with source_discontinuity,
source_integrity, ambiguous_identity, source_only_identity,
newer_acknowledgement or changed_revision. STOP and pending are not ordinary
recovery success, and authorise no target write or PUT.

Exact newer tombstones exclude each matching captured identity once. Repeated
captured representations are preserved once, including NULL ids and legacy NULL
sequences. Genuine no-match tombstones are merged without subtracting a roast.
Partial or mixed identity and NULL-id overlaps stop. Changed or missing retained
revisions, newer acknowledgements and post-capture source-only identities stop.

Only reconciliation_structurally_eligible exits 0, returning the SHA-256 of the
exact protected packet bytes. Other structural responses exit 1; usage exits 2
with empty stdout and one fixed stderr line. No graph, IDs, inventory, paths,
raw values, errno or exception text is emitted.

## What structural eligibility cannot prove

The checksum-record/U3a binding proves recorded file inventory, original counts,
row identities, path presence and key sets. It cannot prove that projected
ratings, notes, consent, scores, temperatures, elapsed times, kinds, stage paths
or checksums are captured bytes. Independent original-file and row corroboration
and the separately accepted reconciliation packet remain operator obligations.

Canonical float tokens, including distinct -0, NaN, Infinity and -Infinity, are
preserved as strings without calculation here. Structural eligibility does not
make unsupported values suitable for baseline derivation; their later use in
derivation must remain pending under that separately ratified contract. This
slice computes no aggregates or live FLOAT tolerance and performs no target
preflight, publication or real-world qualification.
