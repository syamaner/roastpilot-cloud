# Protected offline restore check

Run on Node v22.22.2 on a local POSIX filesystem:

```sh
node scripts/c4/restore-target-cli.mts --pins /protected/pins/pins.json --evidence /protected/evidence
```

Supply exactly those four arguments, in that order. Paths must be absolute real
paths, with no symlinks, traversal, repeated separators or filesystem aliases.
The two leaf directories must be distinct, owned by the effective user and mode
0700. The pin file must be outside the evidence directory. Every input must be
an owner-only regular file (0400 or 0600), nonempty, with one link and a distinct
device/inode identity. Special files are rejected before opening. The adapter
uses read-only, nonblocking, no-follow file opens and closes every acquired descriptor.

Protect the two sources independently. Permissions alone do not establish
independent provenance. Exclude other readers, including through ACLs, and keep
the entire operator-controlled hierarchy quiescent throughout invocation. No
claim is made against a hostile directory owner or for atomic multi-file capture.

The pin file is UTF-8 JSON, compact `JSON.stringify` form plus one final LF,
without BOM. Objects are closed and ordered as follows; every nullable key is
required. Duplicate keys, escaped aliases, reordered fields, malformed Unicode,
coercions and alternate encodings are rejected.

- Root: `version` (1), `continuity`, `numeric`.
- Continuity: `preflight`, `reconciliation`, `baselineDigest`, `preflightDigest`,
  `continuityDigest`, `lastPhase`, `executionExtent`, `commitStatus`, `commitQuery`,
  `readSession`, `readTransaction`.
- Preflight: `cloud_commit`, `plan_commit`, `source_db`, `target_db`, `capture`,
  `manifest`, `attempt`, `session`, `transaction`, `owner_role`.
- Reconciliation: `cloud`, `plan`, `captureCloud`, `capturePlan`, `sourceDb`,
  `backup`, `capture`, `manifest`, `attempt`, `graph`, `reconciliation`.
- Numeric: null or `numericDigest`, `query`.

Commits and references use the existing verifier domains. Source databases are
ROASTPILOT or ROASTPILOT_DEV. Target and role use `[A-Z_][A-Z0-9_$]*`.
Phases are preflight, pre_put, post_put, pre_commit, post_restore. Execution extent
is before_copy, open_before_put, put_possible or unknown. Commit status is
not_attempted, committed or unknown. Commit query, read session and read transaction
are nullable references. Use independently obtained pins, never derive expectations
from these observations to manufacture a match.

The evidence directory contains exactly capture.json, manifest.bin, graph.json,
reconciliation.json, baseline.json, preflight.json and continuity.json, plus the
cumulative phase additions:

| Phase | Additional files |
| --- | --- |
| preflight | none |
| pre_put | pre_put.state.json, pre_put.supplement.json |
| post_put | post_put.supplement.json |
| pre_commit | pre_commit.state.json, pre_commit.supplement.json |
| post_restore | post_restore.state.json, post_restore.supplement.json |

The inventory independently admits numeric.json at **every** phase, in addition
to that phase's cumulative files. It is not silently excluded before post_restore.
numeric.json and non-null numeric pins are required for a final match, but missing
final numeric.json is admitted as absence so the verifier can report numeric_missing.
Absence is passed to the real verifier at every prefix. Earlier numeric claims
(bytes, pins or both) reach the real verifier conflict rule; an absent final record preserves numeric_missing. An
unreadable record is never converted into absence. manifest.bin is opaque;
protected evidence bytes are passed unchanged. No content supplies filesystem paths.

Admission limits are inclusive: 65,536 pin bytes and 67,108,864 total evidence
bytes. Sizes are checked before allocation, reads are bounded and EOF is checked.
An empty pin, common, observation or numeric file reports input_limit before decoding.
Oversized inputs remain unqualified; never truncate, skip or raise limits
automatically. These limits describe neither warehouse sizes nor memory budgets.
Inventory, file identities, metadata and sizes are rechecked after acquisition.

Stdout is one compact redacted JSON line; stderr is empty for the supported
invocation. Exit 0 means only target_numeric_matched offline consistency. Every
outstanding duty still applies, including summary_arithmetic and live_qualification.
Earlier matching prefixes remain incomplete. Exit 1 covers other verifier results
and acquisition/output failures; exit 2 means a bad flag, argument count or order. Correct argument shape with
an unsafe path exits 1. A broken output
stream can prevent a complete line and always sets failure status. No fallback
exception text is printed. A broken Node installation or shell failure before entry
is outside this interface.

First-error precedence is argument shape, pin protection and bounded reading,
strict pin decoding, evidence directory protection and bounded inventory, sorted
file admission and aggregate bounds, reads and final stability checks, then the
fixed verifier. Within path checks, syntax precedes component symlinks and realpath
identity; file kind/ownership/mode/link checks precede size and descriptor identity.
The lexical pin/evidence overlap check runs after the pin-parent path check and
before its mode/ownership check and pin-file admission. Distinct directory
identities are checked after evidence-directory protection and before inventory.
Duplicate file device/inode checks follow file size admission and precede open;
aggregate evidence size follows admission of all sorted files and precedes their
reads. An inventory mismatch therefore wins over a bad evidence-file mode, while
a bad pin wins over evidence inventory. Close failure overrides a prior result with unreadable. OS acquisition exceptions
are unreadable. Unexpected non-acquisition execution exceptions are internal_error.
Boundary reasons are usage, invalid_pins, unsafe_input, input_limit,
unreadable, invalid_inventory or internal_error; boundary failures always require
isolation and disconnected writers and retain all 16 predecessor duties.

Keep writers disconnected for **every** result, including exit 0. The returned
responsibility describes the remaining operator duty under the existing procedure;
it does not execute or authorise recovery:

- stop_before_copy: stop before copying; the confirmed pre-copy context does not
  permit continuation on this diagnostic.
- rollback_rows: the verifier identified a comparison defect with a confirmed open
  write transaction; handle row rollback through the existing approved procedure.
- isolate_target: preserve isolation when identity, evidence or transaction exposure
  is uncertain, contradictory or already committed.
- keep_writers_disconnected: the offline checks matched, but independent
  corroborations and qualification still prevent reconnection.

stageResidual records possible stage effects remaining outside row rollback. A
true value requires those effects to remain in the operator's recovery scope;
false does not grant reconnection or erase any outstanding duty. The adapter
preserves the verifier's value. Boundary failures retain it as true.

The outstanding list retains these independently corroborated duties from the
[qualification procedure](c9-qualification.md),
[capture qualification](c9-capture-qualification.md),
[transition qualification](c9-transition-qualification.md),
[reconciliation](c9-restore-reconciliation.md),
[baseline](c9-restore-baseline.md) and [numeric verification](c9-restore-numeric.md):
original_and_current_source; stable_history_through_put_and_commit;
target_and_role; same_name_dr_approval; actual_phase_timing;
uninterrupted_write_session_and_transaction; commit_success_and_linkage;
read_only_verification; disconnected_writers; complete_listings;
artifact_row_path_mapping_and_checksum_acquisition; additional_variant_scope;
thirty_day_observation_clock; summary_arithmetic; numeric_3_5; live_qualification.
Only a final numeric match clears numeric_3_5. No other duty is discharged by this
invocation; boundary failures retain all sixteen.

This tool writes no files, changes no permissions, and performs no SQL, network,
hardware or sync operations. It never authorises reconnection, restoration or live
action. Honour existing retention and review-hash deadlines and dispose of inputs
through the approved procedure; no new retention period or secure-erasure claim
is introduced. Keep private evidence and identifiers out of repository fixtures,
logs and support messages. C0–C4 audit and live qualification remain separate.
