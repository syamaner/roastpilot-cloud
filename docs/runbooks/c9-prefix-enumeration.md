# Offline tombstoned-prefix enumeration v1

Structural completeness checks only the supplied offline relationships. The operator must corroborate that the listing and tombstone records are complete and faithfully projected from the protected mapping.

A tombstoned prefix matches only when the complete first path component exactly equals a tombstone run key. A neighbouring run key such as K-0 never matches K.

An observed empty enumeration is a point-in-time result and never proves that a prefix stays empty.

Digest binding, row counts, supplied identifiers and status labels do not prove authenticated evidence or a complete listing.

This procedure gives no deletion, REMOVE or cleanup instruction.

G1–G6 remain operator-only and unperformed, and RoastPilot Agent cloud sync stays disabled.

## Operator evidence and responsibilities

Use only the existing approved whole-stage listing and authoritative tombstone evidence described in [backup-export.md](backup-export.md). The existing whole-stage observation is `LIST @app.roast_artifacts;`, without a path or PATTERN. This procedure adds no SQL, parser or acquisition sequence. The approved stage is exactly `app.roast_artifacts`, in the independently selected `ROASTPILOT` or `ROASTPILOT_DEV` database.

Keep the portable evidence file and its references together with the original protected mapping and both the mapping and enumeration digests in the existing protected store under the [backup manifest controls](backup-export.md). The portable evidence file and its references must not be published. Portable records and public evidence never contain credentials, raw run keys, paths, slugs or query IDs. References are correlatable and confirmable, not anonymised. No retention period is selected; a later contract determines cross-slice binding.

The operator supplies `cloud_commit`, `plan_commit` and `source_db`; independently obtained current records supply the expected CLI values. The CLI hashes the exact bytes of the independently selected protected mapping and never parses that file. The operator must corroborate that the mapping is the original, complete listing and applicable tombstone inventory and that its projection is faithful.

The mapping preserves original row order and exact names, expected database and stage, and the exact displayed stage prefix S including its final `/`. For each observation record acquisition outcome and chronology, original query identifier, client session and snapshot or transaction identifiers when available, and the authoritative source supporting applicable tombstones. Explicitly record unavailable metadata and its reason. G1 must corroborate scope, S, session and snapshot or transaction context, timing and applicability against existing authorised evidence. This asserts no shared snapshot and requires no new query sequence.

The operator records distinct client-reported query IDs, acquisition statuses, reported row counts, entry projections and independently corroborated classifications. Unknown applicability is `unclassified`. Corroborate each distinct neighbouring key individually; structural checks cannot establish that a `not_tombstoned` entry is live. Tombstone authority and completeness, listing completeness, timing and faithful projection remain operator responsibilities.

## Exact projection

The legacy whole-string ASCII run-key grammar is `^[0-9A-Za-z_]+(?:-[0-9A-Za-z_]+)*$`, with 1–64 ASCII characters. Reject trailing line terminators; a partial regular-expression match is insufficient.

1. Use exactly the listed name N. A missing or non-string N, or one not starting with the corroborated S byte for byte, is unclassified. An ambiguous scope or S boundary leaves affected rows unclassified.
2. Remove exactly S to obtain relative path P. An empty P is unclassified.
3. Find the first `/` in P. A missing slash or empty first component is unclassified.
4. Take the complete first component C ending at that slash. Apply the entire run-key grammar above, including the ASCII length and whole-string boundary.
5. Require a nonempty remainder after the first slash. An empty remainder is unclassified.
6. For a structurally classifiable path derive `entry = ref(P)` and `component = ref(C)` from exact P and C. When P and C are syntactically valid but applicability is unknown, retain `ref(P)`, `ref(C)` and the `unclassified` classification. Structurally unmappable rows use the ordinal observation reference, a null component and the `unclassified` classification.

No case folding, trimming, percent decoding, Unicode normalisation, dot-segment resolution or slash collapsing is applied.

A valid tombstone uses its exact `idempotency_key` as the run key and its exact `public_slug`, which must match the whole-string ASCII grammar `^[1-9A-HJ-NP-Za-km-z]{17,64}$`. Retain malformed rows with an unmappable observation identity and null run key. `cloud_roast_id` may be null and is never the stage key.

## Record and reference framing

UTF-8 compact JSON must have exactly one final LF, no BOM and no extra keys. All objects are strict and recursively validated. Commits are exactly 40 lowercase hex characters; references are exactly 64 lowercase hex characters. Integers are safe and nonnegative. Preserve these key orders:

- Record: `evidence`, `version`, `cloud_commit`, `plan_commit`, `source_db`, `stage`, `mapping`, `listing`, `tombstones`, `enumeration`. The tag is `roastpilot/c9-c4/prefix-enumeration`, version 1, stage `app.roast_artifacts`.
- Listing: `query`, `status`, `rows`, `entries`. Entry: `entry`, `component`, `classification`. Sort entries ascending by entry reference, stably.
- Tombstones: `query`, `status`, `rows`, `entries`. Tombstone: `identity`, `run_key`. Sort entries ascending by identity reference, stably.
- Sort enumeration references ascending. Never deduplicate during encoding.

Statuses are `observed`, `failed`, `indeterminate`, `not_observed`. Classifications are `tombstoned`, `not_tombstoned`, `unclassified`. Component and run-key references may be null. Enumeration is the exact set of nonempty tombstoned components, excluding tombstoned keys with no listed files and corroborated neighbours.

References hash UTF-8 segments joined by one LF, with no final LF:

| Reference | Segments in order |
|---|---|
| Entry | `roastpilot/c9-c4/stage-entry/v1`, exact P |
| Component and run key | `roastpilot/c9-c4/run-key/v1`, exact run key; deliberately one shared domain |
| Valid tombstone identity | `roastpilot/c9-c4/prefix-tombstone-identity/v1`, exact idempotency key, exact public slug |
| Unclassified entry | `roastpilot/c9-c4/unclassified-stage-entry/v1`, listing query reference, 1-based original row ordinal in decimal without leading zeros |
| Unmappable tombstone | `roastpilot/c9-c4/unmappable-prefix-tombstone/v1`, tombstone query reference, 1-based original row ordinal in decimal without leading zeros |
| Query | `roastpilot/c9-c4/query/v1`, client-reported query ID |
| Mapping | SHA-256 of exact protected mapping bytes, unframed |

## Offline invocation and outcomes

From the repository root with Node 22. The validated runtime for the exact stdout and stderr streams is Node 22.22.2:

```text
node --experimental-strip-types scripts/c4/prefix-enumeration-cli.mts --expected-cloud-commit <40-hex> --expected-plan-commit <40-hex> --expected-source-db <ROASTPILOT|ROASTPILOT_DEV> --mapping <mapping-file> <evidence-file>
```

The CLI reads evidence first and mapping second. Invalid argv exits 2 with a fixed usage line on stderr. A read failure or empty mapping exits 1 with `evidence_rejected` / `unreadable`. All other verdicts are one compact JSON line on stdout, with empty stderr and no raw names, paths, input references or exception details. Only `evidence_structurally_complete` exits 0. Rejected and incomplete results exit 1 and contain exactly `verdict` and `reason`; their verdicts are `evidence_rejected` and `evidence_incomplete`.

First applicable condition wins: schema failure; noncanonical encoding; expected binding mismatch; query reuse; contradictory statuses or entries exceeding row counts; unobserved listing then tombstones; incomplete row inventories; duplicate entry then identity; unmappable tombstone; ambiguous run-key mapping; unclassified entry; false component/classification declaration; duplicated or unequal enumeration. Pending reasons are respectively `listing_unobserved`, `tombstones_unobserved`, `inventory_incomplete`, `duplicate_observation`, `unmappable_tombstone`, `ambiguous_mapping`, `unclassified_entry`. Rejections are `schema`, `not_canonical`, `binding_mismatch`, `observation_binding`, `contradiction`, `false_declaration`, `enumeration_mismatch`. There is no operator override.

Completion reports `evidence_structurally_complete`, `tombstoned_prefixes` (candidate count), and `enumeration` (SHA-256 of exact evidence bytes). Observed complete empty inventories can yield count 0; an unobserved inventory stays pending. Retain both digests under the protected controls. Late uploads remain possible; this is no live qualification, authentication, restore, deployment or permanent-emptiness claim.
