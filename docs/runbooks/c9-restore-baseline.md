# C9 C4 read-only restore baseline derivation

This offline command consumes exactly the protected capture, original manifest,
captured graph and reconciliation packet admitted by PR 2.1. It performs no
source or target query and writes no files. G1–G6 remain operator-only. Delivery
and mock/synthetic validation do not authorize activation or live qualification.

Run `node --experimental-strip-types scripts/c4/restore-baseline-cli.mts` with
these flags in exactly this order, each followed by one value:

```
--expected-cloud-commit <40-hex>
--expected-plan-commit <40-hex>
--capture-cloud-commit <40-hex>
--capture-plan-commit <40-hex>
--expected-source-db <ROASTPILOT|ROASTPILOT_DEV>
--expected-backup <64-hex>
--expected-capture <64-hex>
--expected-manifest <64-hex>
--expected-attempt <64-hex>
--expected-graph <64-hex>
--expected-reconciliation <64-hex>
--capture-evidence <file>
--manifest <file>
--captured-graph <file>
--reconciliation <file>
```

Wrong usage, including `--output`, exits 2 before reads and prints fixed usage
on stderr. Valid usage produces one compact verdict line on stdout, with empty
stderr: exit 0 and `baseline_derived` with the exact protected record SHA-256,
or exit 1 and the unchanged predecessor verdict or fixed derivation reason.
No protected record bytes, paths, roast values or exceptions reach either stream.
Imports are silent. The pure caller receives canonical protected bytes only on
success; future protected publication belongs to PR 2.3.

After complete predecessor admission, complete-input gates run in order:
`artifact_path_unrecognised`, `unsupported_run_key`, `artifact_file_missing`,
`unmatched_stage_file`, `unsupported_value`, `rounding_sensitive_selection`.
Missing exact retained files reject; the other derivation reasons pend. Retained
stage paths must use the literal stage, exact complete run key and nonempty
relative name. Exclusion compares entire keys, including permanent tombstones
with no captured parent and late uploads. Unknown files remain pending.

Record v1 binds all eleven argument expectations and captured S1. It preserves
exact private control values, captured revisions, permanent tombstones, retained
parent/child counts, three rebuilt U3a profiles, six-path presence and exact
artifact files. Coordination floor uses captured S1, retained accepted write
sequences and non-null permanent deletion sequences. Captured coordination and
later observation values are never the floor. Variable arrays sort by compact
JSON in UTF-16 order without deduplication; profiles and paths retain fixed order.
Encoding is compact UTF-8 JSON with exactly one LF, hashed over those exact bytes.

Reference summaries model the pinned `R__proc_recompute_summary.sql`: non-null
groups include opted-out-only groups, while only consenting retained parents and
their children contribute. Temperature events use the start anchor; first-crack
time uses charge. Explicit-offset Gregorian timestamps use integer nanoseconds
and UTC millisecond boundaries, also before epoch. Numeric operands use finite
binary64 values represented as exact reduced signed rationals. Null aggregates
remain JSON null. Means and sample variances are exact; variance is STDDEV
squared, with no square root or live Snowflake FLOAT agreement claim. A different
temperature selected by exact versus binary64 distance comparison pends. The
model does not silently tolerate unsupported used operands.

Behavioral tests use synthetic data only. B01–B20 freeze predecessor preservation,
file admission, used-value failure, ranking, contributor/grouping membership,
anchors, tie breakers, negative-epoch boundaries, variance, counts and floor.
Existing PR 2.1 witnesses remain required. Independent QA, security/privacy,
schema and Codex review and an owner merge decision remain separate requirements.
