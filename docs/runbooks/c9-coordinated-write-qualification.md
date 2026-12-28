# C9 coordinated-write qualification checklist

This checklist records evidence for a later separately authorised synthetic DEV trial and gives no live execution authority.

No trial has run.

A completed checklist, a structural verifier verdict or an offline test is not evidence of warehouse behaviour.

G1–G6 remain operator-only and unperformed, and cloud sync stays off.

Each existing verifier keeps its distinct scope; none is extended or replaced here.
Use the [deletion and retry recording](c9-qualification.md), [fleet transition evidence](c9-transition-qualification.md), [prefix enumeration](c9-prefix-enumeration.md), [capture qualification](c9-capture-qualification.md), [restore reconciliation](c9-restore-reconciliation.md), [restore baseline](c9-restore-baseline.md), [numeric verification](c9-restore-numeric.md) and [protected offline check](c9-restore-target-cli.md) within their existing limits.
Shared reports contain no real roasts, credentials, raw notes, public identifiers, slugs, query IDs or stage paths.
Session and transaction identities and reviewer data stay only in protected evidence. Sensitive receipts stay in the protected store under the [backup manifest's protected evidence controls](backup-export.md).

## Conditions and schedule

- [ ] Bind the protected record to one approved synthetic target, software and migration revisions, role inventory, session identities A and B, independent observer C, test cohort, clock source, operation IDs and evidence owner. Use separate disposable identities per case. Keep sensitive receipts in protected evidence only. Apply the full shared-report exclusion rule above.
- [ ] Operator seed and live verifier tools are not run concurrently with the trial and never bypass ordering or tombstone enforcement.
- [ ] Record transaction ownership: upsert_roast, delete_roast, load_roast_telemetry and submit_review reject caller transactions and each owns its public writer transaction. recompute_reference_summary enters coordination without opening its own transaction and depends on an enclosing caller-owned transaction; cloud_sync_enter raises -20022 without one. Observe submit_review recomputation in its owner context. This checklist adds no wrapper or test hook. Sources: R__proc_upsert_roast.sql:17,331–336; R__proc_delete_roast.sql:15,42–47; R__proc_load_roast_telemetry.sql:34,64–69; R__proc_submit_review.sql:48,74–79; R__proc_recompute_summary.sql:30,40; R__proc_cloud_sync_enter.sql:10,20–22.

- [ ] Establish two genuinely independent connections and fresh observer reads. Verify `READ_CONSISTENCY_MODE=GLOBAL` only through a mechanism separately approved for G1. If it is absent, changes or cannot be verified, qualification fails closed and the decision returns to the operator. Verify transaction continuity across coordination. Verify exactly one coordination row and permitted procedure access, no unintended direct writer or public read grants. Verify submit_review resolves its intended recomputation in the owner context. Never adjust the account or expand permissions to make a test pass.
- [ ] Capture initial committed state, bound each request and its input revision, record actual server query and transaction identities, server ordering evidence, terminal result, received response, fresh independent readback and retry result separately. Never infer commit order from client clocks. Confirm each procedure owns its expected transaction. Do not wrap public calls that reject caller transactions. No retired helper or invented test hook.
- [ ] Record lock behaviour: distinguish missing or duplicate coordination row, lock wait, timeout and deadlock; they are never a pass alone. A missing or duplicate coordination row fails qualification. None alone establishes success, refusal or rollback. Record actual terminal outcomes with independent fresh readback. A wait may precede a verified commit. Unknowns fail closed. Do not repair the account or rows during a trial. No numeric timeout or budget is selected.
- [ ] For each race establish overlap from server evidence, start B while A is outstanding, then collect both terminal results and C's fresh view. Repeat with reversed order on fresh identities. Distinguish a verified wait, documented refusal and rollback from success. Retry a refused or uncertain request only with the same identity and after reconciling durable state. Missing overlap or unprovable ordering leaves that schedule unqualified. Require an independently approved way to produce any otherwise unobservable window.

| Case | Interleaving and control | Independent pass evidence |
|---|---|---|
| Create and retry | Race identical creates. Suppress one response only after separately confirmed commit. Replay after a newer field edit. Check conflicting identity separately. | One logical row and one stable returned ID and slug. No duplicate artefact or revision rows, no reset of edits. No second identity for a colliding slug. An altered replay cannot overwrite immutable fields. |
| Patch ordering | Deliver newer then older revisions for one field, race independent fields and repeat an accepted revision with same then different values. Include omission, explicit clear and a rejected value beside a valid field. | Compare each returned field with its value and durable accepted revision. Check applied, stale, already_applied, revision_conflict and rejected_value distinctly. No stale overwrite, whole-request acknowledgement inferred from one field, or loss of independent edits. A late success for an old revision cannot clear newer client intent. Mark client evidence outstanding until Agent exists. |
| Consent and reviews | Race withdrawal and review submission in both orders. Delay an older opt-in past withdrawal. Repeat with telemetry load and recomputation. Include a consenting peer and a subsequent deliberate higher-revision opt-in. | Fresh process aggregates and review counts reflect only currently consenting rows after ordered recomputation. Reviews and sharing survive opt-out. No stale re-entry, duplicate samples or lost review. Verify distinct review and process denominators. |
| Same group, different runs | Race writes to two identities in one origin and level and compare with a separate group. Include abort or failure with independently confirmed rollback. | No lost group update or partial change. Fresh values match an independent calculation, including the unaffected group. New committed work becomes visible across sessions. |
| Deletion and late work | Race deletion against each of patch, load, create retry and review. Include loss after delete commit, a second delete and disputed key or slug. | After committed deletion, one minimal tombstone with original identity and deletion sequence. No resurrected rows, reviews, telemetry, artefacts or stale group contribution. Mismatched requests never delete a neighbour. Late stage bytes remain a separate risk. |
| Stage and cache | Check a late upload after removal and a failed removal separately. Link the four existing C4 deletion/retry scenarios in [deletion and retry recording](c9-qualification.md), [prefix enumeration](c9-prefix-enumeration.md) and [D229 non-servability evidence](c9-transition-qualification.md). | Record point-in-time removal separately from server and cache acknowledgements. No permanent emptiness claim. Include page, preview, review and rollback surfaces. Never accept a cache acknowledgement alone as deletion. |
| Missing milestones | Compare consenting complete and explicitly incomplete v2 rows with the same group and a nonconsenting peer. Include absent first crack, charge and development, real zero, multiple scores and withdrawal. | Public page and review form work. No fabricated duration or temperature. Check each numeric denominator independently. No forecast of individual preferences from group averages. |

- [ ] Reconcile all attempts against observer snapshots and independent expected results. Preserve exact counts and group keys, nullable metrics, nearest binary64 ties to even, equivalent signed zeros and sample temperature standard deviation. Any difference stops qualification. Retain the 3.5 numeric rule and the 3.6 local limits unchanged. The 3.5 numeric rule is in [numeric verification](c9-restore-numeric.md); the 3.6 local limits are in the [protected offline check](c9-restore-target-cli.md).
- [ ] A contradiction, missing proof, unqualified consistency, unsupported owner execution, uncertain commit or unobserved race prevents a pass. Record the affected case and preserve evidence. Do not retry under a fresh identity to hide uncertainty. Apply existing approved isolation and recovery instructions where applicable.
- [ ] Separate operator verification of cleanup, retention, deployment inventory, G2 legacy callers and key formats, packaging, credentials, deployment and activation. No gate is cleared by this checklist.

## Separate v2 pre-rollout inventory

- [ ] This inventory is under separate live authority. Reconcile the entire population against absent, present and unclassifiable discriminator counts. Every stored summary with a present discriminator is in scope, and JSON null counts as present. Count valid v2, unsupported versions, legacy collisions and invalid v2 separately. Record legacy collisions separately even when values look valid. Unclassified rows are recorded. Resolve every discrepancy before rollout.
- [ ] Cover key closure, required start/timestamps, canonical declarations, SQL absence versus JSON null, finite numerics, projection/decoder agreement, out-of-band writes and deployed-caller compatibility. Private data stays out of public receipts. All inventory details and discrepancy receipts stay only in protected evidence under the full shared-report exclusion rule above.

A clean seed audit cannot satisfy this requirement.

No inventory has run.

## Agent producer prerequisite

Agent must prove clock alignment before any v2 upload.
Agent producer evidence is outstanding.
Cloud support may precede Agent adoption. A genuine UTC session start permits Z or an equivalent valid offset. Require a single session and common sample/event origin, including delayed startup and failed diagnostic exports. Compare selected sample identity and temperature, not duration alone. Contradictory or absent evidence blocks producer adoption and returns to the owner. Never invent an anchor or discard an eligible completion.
The fake-Agent controls and the clock probe establish neither producer alignment, live qualification, deployment nor activation.
No Agent scope is contracted here.
