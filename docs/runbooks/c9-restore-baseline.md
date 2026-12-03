# C9 C4 restore baseline derivation and optional protected publication

This offline command consumes exactly the protected capture, original manifest,
captured graph and reconciliation packet admitted by PR 2.1. It performs no
source or target query. The default form writes no files. G1–G6 remain operator-only. Delivery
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

Wrong usage exits 2 before reads and prints fixed usage
on stderr. Valid usage produces one compact verdict line on stdout, with empty
stderr: exit 0 and `baseline_derived` with the exact protected record SHA-256,
or exit 1 and the unchanged predecessor verdict or fixed derivation reason.
No protected record bytes, paths, roast values or exceptions reach either stream.
Imports are silent. The pure caller receives canonical protected bytes only on
success. The optional local publisher consumes only those derived bytes.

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

## Optional protected publication

Append exactly one trailing `--output <absolute-local-file-path>` pair to request
publication. The original 30-argument form remains read-only. The path must spell
an existing canonical absolute parent directory and one nonempty final component;
empty, dot and dot-dot components and control characters are rejected. Ordinary
spaces remain literal. Invalid or duplicate options fail before input reads.
Rejection, pending or STOP evidence never reaches publication.

The operator selects the existing protected store, authorizes the destination,
controls access and retention, and must assert that its trusted ancestors and
mount remain stable and that storage is local. Shared writable or symlinked
parents and remote filesystems do not meet the contract. The adapter checks the
parent's real path, directory identity, effective-user ownership and absence of
group/other permissions under that assumption. It does not contain another
process running as the same user, and does not discover or create a store.

On Linux and macOS, publication exclusively creates one hidden random staging
name in that directory, sets mode0600, copies every byte, fsyncs and closes the
file, then links it atomically at the final name without replacement. It removes
its staging name and attempts directory fsync and close after linking. No rename,
destination deletion, overwrite fallback or directory creation is performed.

The fixed stdout line includes only the derived digest on published outcomes:

- `baseline_published`, `temp:"clean"`, exit0 confirms successful native calls.
- `publication_failed` with `exists`, exit1 preserves the existing destination,
  including a dangling symlink. Verify it against the expected digest under
  protected controls before using it. Repeating the command never replaces it.
- `publication_failed` with `failed_before_publish` or `unsupported_platform`,
  exit1, includes no digest. A staging collision transfers no cleanup ownership.
- `baseline_published` with `temp:"retained"`, exit1, means output is linked but
  owned staging cleanup could not be confirmed.
- `baseline_published_unsynced`, exit1, means output is linked but directory sync
  or close failed. This outcome takes precedence over cleanup failure. Its temp
  field still distinguishes `clean` and `retained`.

Any owned staging name that cannot be confirmed removed yields `temp:"retained"`,
including a pre-link failure. Operators handle warnings and interrupted runs
manually within the protected store. Preserve the visible output and verify it
against the expected digest before use; do not run destructive cleanup automation.
No verdict is claimed for arbitrary process termination, and successful fsync
calls are not power-loss proof across all storage. Stderr remains empty after
valid usage; protected paths, bytes and exception details never reach streams.
Publication is not operator acceptance, target verification or activation.
