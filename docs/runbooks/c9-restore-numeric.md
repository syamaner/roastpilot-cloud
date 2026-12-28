# C9 C4 numeric verification (3.5)

`verifyTargetNumeric` is a pure offline extension of the original continuity
chain. Its first two arguments are the unchanged chain inputs and independent
expectations. The remaining arguments are nullable protected numeric bytes and
independent `{ numericDigest, query }` bindings. It performs no acquisition,
warehouse operation or file access; protected-file admission and reporting belong to the 3.6 offline check; warehouse capture remains an operator observation.

The numeric record uses the contract's ordered closed objects and the existing
`baselineBytes` encoder. Capture must canonicalise rows before protecting bytes;
already protected noncanonical bytes are rejected. Exact tuple keys match the
complete group set independently of SQL collation. Duplicate rows remain visible
and reject. Null metrics are explicit; FLOAT cells are finite canonical binary64
strings, including `-0`; counts are safe nonnegative JSON integers.

The original chain verifies derivation and baseline digest before numeric work.
Only its `reference_summaries` are consumed. Means use exact rational midpoint
intervals and binary64 ties to even. Standard deviations compare squared
nonnegative intervals to exact sample variance, with a separate zero boundary.
Virtual neighbours at the finite limit preserve overflow rounding semantics.
The signs of rounded zero are interchangeable. There is no tolerance setting.

Earlier prefixes remain pending. Numeric claims accompanying an earlier requested
phase require isolation and retain possible stage residuals, including when an
upstream diagnostic wins. Post-commit failures and unavailable observations require
isolation and disconnected writers. A numeric match clears only `numeric_3_5`;
all predecessor duties and other corroborations remain, including
`summary_arithmetic` and `live_qualification`. Fixed outputs contain no observed
rows, query references, private identifiers, digests or exception messages.

This software evidence grants no acceptance, reconnection, deployment, restore,
sync activation, live warehouse, hardware or merge authority. The 3.6 protected offline check is documented in [c9-restore-target-cli.md](c9-restore-target-cli.md). #576 remains open pending the independent C0–C4 audit.

The exact ordered root fields are `evidence`, `version`, `phase`, `attempt`,
`target_db`, `baseline`, `preflight`, `continuity`, `session`, `transaction`,
`observations`. The first three are `roastpilot/c9-c4/restore-target-numeric`,
integer `1`, and `post_restore`. Transaction is required even when null.
`observations` contains only `reference_summaries`, whose ordered fields are
`query`, `status`, `value`. The query must be independently pinned and distinct
from every capture and reconciliation statement, preflight observation, state
and supplement observation, and the restore commit query.

Each row has the ordered fields `bean_origin`, `roast_level`, `roast_count`,
`review_count`, `avg_rating`, `first_crack_temp_avg_c`,
`first_crack_temp_stddev_c`, `drop_temp_avg_c`, `drop_temp_stddev_c`,
`development_percent_avg`, `first_crack_time_avg_s`, `total_time_avg_s`.
Keys are non-null text without trimming or case folding. A non-null metric uses
JavaScript's canonical finite `String(Number(token))` spelling, or `-0`.
Omitted cells, extras, duplicate JSON keys, invalid UTF-8, unpaired surrogates,
nonfinite tokens and noncanonical byte representations reject.

`observed` requires an array, including `[]` when no groups exist.
`unobserved`, `failed` and `indeterminate` require explicit null and remain
incomplete. Other status/value combinations reject. Groups without contributing
roasts remain present with both counts zero and all eight metrics null.
Temperature metrics use one operand per contributing roast; repeated review
scores affect only the score mean. Null operands are excluded per column.

Before chain verification, the verifier takes one ordinary-data snapshot of
predecessor inputs and expectations. It detaches every byte view, including
shared buffers. Chain verification and numeric comparison consume that same
snapshot; accessor-backed replacements cannot change the baseline or query
inventory between checks. Numeric bytes and their independent pins are copied
only after predecessor precedence permits numeric work. Snapshot failures use
fixed redacted continuity diagnostics with isolation and retained stage duties.

Missing independent numeric pins with supplied bytes reject with
`independent_binding_mismatch`. A supplied pin object whose accessors throw,
or another exceptional unrepresentable numeric input at the pure function
boundary, uses the fixed numeric `schema` diagnostic with isolation; exception
text is never returned. Throwing predecessor snapshots retain the fixed
continuity `upstream_rejected` diagnostic and all outstanding duties. These
closed diagnostic categories do not authorise recovery or substitute missing
independent evidence. Invalid or omitted numeric cells are schema failures
before digest comparison; valid structured bytes with crossed digest pins
report `numeric_digest_mismatch`.
