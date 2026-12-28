import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

import { expect, it } from "vitest";

const read = (file: string) => readFileSync(new URL(`../docs/runbooks/${file}`, import.meta.url), "utf8");
const book = read("c9-coordinated-write-qualification.md");
const recipe = /```|~~~|\b(?:call|grant|put|remove|alter)\b|(?:^|\n)\s*[$>]\s*|\b(?:commit|rollback)(?=[`;]|[ \t]*$)|\bbegin[`\s]+transaction\b|\buse[`\s]+role\b|\bselect[`\s]+\S+|\bupdate[`\s]+\S+[`\s]+set\b|\b(?:insert|update|delete|merge|create|drop|truncate)[`\s]+(?:into|from|table|procedure|database|schema|role|warehouse)\b|\bcreate[`\s]+or[`\s]+replace\b|\b(?:show[`\s]+(?:parameters|grants)|copy[`\s]+into|execute[`\s]+immediate|revoke[`\s]+usage)\b|\b(?:sudo[`\s]+)?(?:pnpm|npm|npx|snowsql|yarn|bash|node|python(?:3)?|snow|schemachange|gh|curl|vercel|git)[`\s]+\S+|\b(?:deploy|deployment)\s+(?:command|recipe)|\bdeploy\s+(?:to|now|production|preview|the)\b/im;
const claim = /(?<!\bno )\b(?:G[1-6](?:[–-]G?[1-6])?|(?:all\s+)?gates?)[`\s]+(?:(?:is|are|has|have|was|were|has been|have been)[`\s]+)?(?:now[`\s]+)?(?:complete(?:d)?|qualified|verified|passed|cleared|performed)\b|(?<!\bno )\b(?:trials?|inventory)[`\s]+(?:(?:has|have|was|were|has been|have been|is|are)[`\s]+)?(?:run|ran|executed|complete(?:d)?|passed)\b|\b(?:rollout|activation|deployment)[`\s]+(?:(?:is|was|has|has been)[`\s]+)?(?:complete(?:d)?|enabled|approved|verified|granted|passed)\b|\bcloud\s+sync\s+(?:is|stays|was|has been)\s+(?:now\s+)?(?:on|active|enabled|live|activated)\b|(?:\bC9(?:\s+delivery)?|#576)\s+(?:(?:is|was|has been)\s+)?(?:complete(?:d)?|verified)\b|\bwe\s+ran\s+the\s+trial\b/i;

it.each([
  "This checklist records evidence for a later separately authorised synthetic DEV trial and gives no live execution authority.",
  "No trial has run.",
  "A completed checklist, a structural verifier verdict or an offline test is not evidence of warehouse behaviour.",
  "G1–G6 remain operator-only and unperformed, and cloud sync stays off."
])("QW-1: %s", (required) => {
  expect(book.split("\n")).toContain(required);
});

it.each([
  "| Create and retry | Race identical creates. Suppress one response only after separately confirmed commit. Replay after a newer field edit. Check conflicting identity separately. | One logical row and one stable returned ID and slug. No duplicate artefact or revision rows, no reset of edits. No second identity for a colliding slug. An altered replay cannot overwrite immutable fields. |",
  "| Patch ordering | Deliver newer then older revisions for one field, race independent fields and repeat an accepted revision with same then different values. Include omission, explicit clear and a rejected value beside a valid field. | Compare each returned field with its value and durable accepted revision. Check applied, stale, already_applied, revision_conflict and rejected_value distinctly. No stale overwrite, whole-request acknowledgement inferred from one field, or loss of independent edits. A late success for an old revision cannot clear newer client intent. Mark client evidence outstanding until Agent exists. |",
  "| Consent and reviews | Race withdrawal and review submission in both orders. Delay an older opt-in past withdrawal. Repeat with telemetry load and recomputation. Include a consenting peer and a subsequent deliberate higher-revision opt-in. | Fresh process aggregates and review counts reflect only currently consenting rows after ordered recomputation. Reviews and sharing survive opt-out. No stale re-entry, duplicate samples or lost review. Verify distinct review and process denominators. |",
  "| Same group, different runs | Race writes to two identities in one origin and level and compare with a separate group. Include abort or failure with independently confirmed rollback. | No lost group update or partial change. Fresh values match an independent calculation, including the unaffected group. New committed work becomes visible across sessions. |",
  "| Deletion and late work | Race deletion against each of patch, load, create retry and review. Include loss after delete commit, a second delete and disputed key or slug. | After committed deletion, one minimal tombstone with original identity and deletion sequence. No resurrected rows, reviews, telemetry, artefacts or stale group contribution. Mismatched requests never delete a neighbour. Late stage bytes remain a separate risk. |",
  "| Stage and cache | Check a late upload after removal and a failed removal separately. Link the four existing C4 deletion/retry scenarios in [deletion and retry recording](c9-qualification.md), [prefix enumeration](c9-prefix-enumeration.md) and [D229 non-servability evidence](c9-transition-qualification.md). | Record point-in-time removal separately from server and cache acknowledgements. No permanent emptiness claim. Include page, preview, review and rollback surfaces. Never accept a cache acknowledgement alone as deletion. |",
  "| Missing milestones | Compare consenting complete and explicitly incomplete v2 rows with the same group and a nonconsenting peer. Include absent first crack, charge and development, real zero, multiple scores and withdrawal. | Public page and review form work. No fabricated duration or temperature. Check each numeric denominator independently. No forecast of individual preferences from group averages. |"
])("QW-2 case: %s", (required) => {
  expect(book.split("\n")).toContain(required);
});

it.each([
  "applied",
  "stale",
  "already_applied",
  "revision_conflict",
  "rejected_value"
])("QW-2 outcome: %s", (required) => {
  expect(book).toMatch(new RegExp(`\\b${required}\\b`));
});

it.each([
  "This inventory is under separate live authority.",
  "Reconcile the entire population against absent, present and unclassifiable discriminator counts.",
  "Every stored summary with a present discriminator is in scope, and JSON null counts as present.",
  "Count valid v2, unsupported versions, legacy collisions and invalid v2 separately.",
  "Record legacy collisions separately even when values look valid.",
  "Unclassified rows are recorded.",
  "Resolve every discrepancy before rollout.",
  "Cover key closure, required start/timestamps, canonical declarations, SQL absence versus JSON null, finite numerics, projection/decoder agreement, out-of-band writes and deployed-caller compatibility.",
  "Private data stays out of public receipts.",
  "All inventory details and discrepancy receipts stay only in protected evidence under the full shared-report exclusion rule above.",
  "A clean seed audit cannot satisfy this requirement.",
  "No inventory has run."
])("QW-6: %s", (required) => {
  expect(book).toContain(required);
});

it.each([
  "Agent must prove clock alignment before any v2 upload.",
  "Agent producer evidence is outstanding.",
  "Cloud support may precede Agent adoption.",
  "A genuine UTC session start permits Z or an equivalent valid offset.",
  "Require a single session and common sample/event origin, including delayed startup and failed diagnostic exports.",
  "Compare selected sample identity and temperature, not duration alone.",
  "Contradictory or absent evidence blocks producer adoption and returns to the owner.",
  "Never invent an anchor or discard an eligible completion.",
  "The fake-Agent controls and the clock probe establish neither producer alignment, live qualification, deployment nor activation.",
  "No Agent scope is contracted here."
])("QW-7: %s", (required) => {
  expect(book).toContain(required);
});

it.each([
  "Verify `READ_CONSISTENCY_MODE=GLOBAL` only through a mechanism separately approved for G1.",
  "If it is absent, changes or cannot be verified, qualification fails closed and the decision returns to the operator."
])("QW-8: %s", (required) => {
  expect(book).toContain(required);
});

it.each([
  "Shared reports contain no real roasts, credentials, raw notes, public identifiers, slugs, query IDs or stage paths.",
  "Session and transaction identities and reviewer data stay only in protected evidence.",
  "Sensitive receipts stay in the protected store under the [backup manifest's protected evidence controls](backup-export.md)."
])("QW-10: %s", (required) => {
  expect(book).toContain(required);
});

it.each([
  "- [ ] Operator seed and live verifier tools are not run concurrently with the trial and never bypass ordering or tombstone enforcement.",
  "- [ ] Record transaction ownership: upsert_roast, delete_roast, load_roast_telemetry and submit_review reject caller transactions and each owns its public writer transaction. recompute_reference_summary enters coordination without opening its own transaction and depends on an enclosing caller-owned transaction; cloud_sync_enter raises -20022 without one. Observe submit_review recomputation in its owner context. This checklist adds no wrapper or test hook. Sources: R__proc_upsert_roast.sql:17,331–336; R__proc_delete_roast.sql:15,42–47; R__proc_load_roast_telemetry.sql:34,64–69; R__proc_submit_review.sql:48,74–79; R__proc_recompute_summary.sql:30,40; R__proc_cloud_sync_enter.sql:10,20–22.",
  "- [ ] Establish two genuinely independent connections and fresh observer reads. Verify `READ_CONSISTENCY_MODE=GLOBAL` only through a mechanism separately approved for G1. If it is absent, changes or cannot be verified, qualification fails closed and the decision returns to the operator. Verify transaction continuity across coordination. Verify exactly one coordination row and permitted procedure access, no unintended direct writer or public read grants. Verify submit_review resolves its intended recomputation in the owner context. Never adjust the account or expand permissions to make a test pass.",
  "- [ ] Capture initial committed state, bound each request and its input revision, record actual server query and transaction identities, server ordering evidence, terminal result, received response, fresh independent readback and retry result separately. Never infer commit order from client clocks. Confirm each procedure owns its expected transaction. Do not wrap public calls that reject caller transactions. No retired helper or invented test hook.",
  "- [ ] For each race establish overlap from server evidence, start B while A is outstanding, then collect both terminal results and C's fresh view. Repeat with reversed order on fresh identities. Distinguish a verified wait, documented refusal and rollback from success. Retry a refused or uncertain request only with the same identity and after reconciling durable state. Missing overlap or unprovable ordering leaves that schedule unqualified. Require an independently approved way to produce any otherwise unobservable window.",
  "- [ ] Reconcile all attempts against observer snapshots and independent expected results. Preserve exact counts and group keys, nullable metrics, nearest binary64 ties to even, equivalent signed zeros and sample temperature standard deviation. Any difference stops qualification. Retain the 3.5 numeric rule and the 3.6 local limits unchanged. The 3.5 numeric rule is in [numeric verification](c9-restore-numeric.md); the 3.6 local limits are in the [protected offline check](c9-restore-target-cli.md).",
  "- [ ] A contradiction, missing proof, unqualified consistency, unsupported owner execution, uncertain commit or unobserved race prevents a pass. Record the affected case and preserve evidence. Do not retry under a fresh identity to hide uncertainty. Apply existing approved isolation and recovery instructions where applicable.",
  "- [ ] Bind the protected record to one approved synthetic target, software and migration revisions, role inventory, session identities A and B, independent observer C, test cohort, clock source, operation IDs and evidence owner. Use separate disposable identities per case. Keep sensitive receipts in protected evidence only. Apply the full shared-report exclusion rule above.",
  "- [ ] Separate operator verification of cleanup, retention, deployment inventory, G2 legacy callers and key formats, packaging, credentials, deployment and activation. No gate is cleared by this checklist."
])("QW conditions: %s", (required) => {
  expect(book).toContain(required);
});

it.each([
  "c9-qualification.md",
  "c9-transition-qualification.md",
  "c9-prefix-enumeration.md",
  "c9-capture-qualification.md",
  "c9-restore-reconciliation.md",
  "c9-restore-baseline.md",
  "c9-restore-numeric.md",
  "c9-restore-target-cli.md",
  "backup-export.md"
])("QW-3: %s link and target", (file) => {
  const siblings = book.split("\n").find((line) => line.startsWith("Use the [deletion and retry recording]"));
  const protectedEvidence = book.split("\n").find((line) => line.startsWith("Session and transaction identities"));
  expect(file === "backup-export.md" ? protectedEvidence : siblings).toContain(`](${file})`);
  expect(existsSync(new URL(`../docs/runbooks/${file}`, import.meta.url))).toBe(true);
});
it("QW-3: distinct scopes", () => {
  expect(book).toContain("Each existing verifier keeps its distinct scope; none is extended or replaced here.");
});

it("QW-4: no executable content", () => { expect(book).not.toMatch(recipe); });
it.each([
  "```sql",
  "~~~sh",
  "  CaLl app.writer()",
  "GRANT USAGE",
  "PUT local",
  "REMOVE stage",
  "ALTER ACCOUNT",
  "SELECT FROM table",
  "  SeLeCt 1",
  "SELECT * FROM x",
  "UPDATE x SET value = 1",
  "insert into rows",
  "update table x",
  "delete from rows",
  "merge into rows",
  "create procedure x",
  "drop table x",
  "  $ npm run build",
  "  nPx vercel deploy",
  "python3 script.py",
  "snow sql",
  "schemachange deploy",
  "Deploy to production",
  "deployment command",
  "The operator invokes `pnpm run deploy`.",
  "Use `npm run build` next.",
  "Use `npx vercel deploy` next.",
  "Use `snow sql` next.",
  "- pnpm run deploy",
  "- [ ] npm run build",
  "1. npx vercel deploy",
  "- [x] snow sql",
  "Inspect via SHOW PARAMETERS in account.",
  "Inspect via `SHOW` `PARAMETERS` in account.",
  "COMMIT;",
  "COMMIT",
  "Use `COMMIT` now.",
  "create or replace view x",
  "TRUNCATE TABLE x",
  "COPY INTO x",
  "EXECUTE IMMEDIATE statement",
  "REVOKE USAGE ON DATABASE x",
  "BEGIN TRANSACTION",
  "ROLLBACK",
  "ROLLBACK;",
  "Use `ROLLBACK` next.",
  "USE ROLE operator_role",
  "SHOW GRANTS",
  "snowsql -f migration.sql",
  "yarn deploy",
  "bash deploy.sh",
  "$",
  ">",
  "gh workflow run deploy",
  "curl https://example.invalid/deploy",
  "git push",
  "node deploy.js",
  "vercel deploy",
  "sudo npm run deploy"
])("QW-4 control: %s", (bad) => {
  expect(book + "\n" + bad).toMatch(recipe);
});
it.each([
  "Record the deployment inventory.",
  "Review transaction ownership.",
  "Compare the selected sample.",
  "Record removal separately.",
  "A wait may precede a verified commit.",
  "Never infer commit order from client clocks.",
  "Distinguish documented refusal and rollback from success.",
  "Record rollback separately."
])("QW-4 benign: %s", (good) => { expect(good).not.toMatch(recipe); });

it("QW-5: no positive completion claim", () => { expect(book).not.toMatch(claim); });
it.each([
  "G1 is qualified.",
  "G2 has been verified.",
  "G3 passed.",
  "G4 is cleared.",
  "G5 is complete.",
  "G6 has been completed.",
  "G1–G6 are complete.",
  "The trial has run.",
  "The trial ran.",
  "The trial was executed.",
  "The trial completed.",
  "Inventory executed successfully.",
  "Inventory is complete.",
  "Rollout is complete.",
  "Activation is approved.",
  "Deployment completed.",
  "Cloud sync is enabled.",
  "Cloud sync stays on.",
  "G1 has passed.",
  "G2 was verified.",
  "Trial has been run.",
  "Trial has been executed.",
  "Trials have run.",
  "All gates are cleared.",
  "Rollout has completed.",
  "Cloud sync is now enabled.",
  "Cloud sync is now live.",
  "Activation has been granted.",
  "C9 delivery is complete.",
  "#576 is complete.",
  "G1–G6 have been performed.",
  "C9 is verified.",
  "G1 is now complete.",
  "Cloud sync has been activated.",
  "We ran the trial."
])("QW-5 control: %s", (bad) => { expect(book + "\n" + bad).toMatch(claim); });
it.each([
  "No trial has run.",
  "No inventory has run.",
  "G1–G6 remain operator-only and unperformed, and cloud sync stays off.",
  "No gate is cleared by this checklist."
])("QW-5 negative: %s", (good) => { expect(good).not.toMatch(claim); });

it("QW-8: no unendorsed mechanism", () => {
  const mechanism = /owner-rights (?:session-)?probe|parameter inspection/i;
  expect(book).not.toMatch(mechanism);
  for (const bad of ["owner-rights probe", "owner-rights session-probe", "owner-rights parameter inspection"]) expect(book + bad).toMatch(mechanism);
});
const lock = book.split("\n").find((line) => line.startsWith("- [ ] Record lock behaviour:"));
it.each([
  "missing or duplicate coordination row",
  "lock wait",
  "missing or duplicate coordination row, lock wait, timeout and deadlock",
  "A missing or duplicate coordination row fails qualification.",
  "deadlock",
  "never a pass alone",
  "None alone establishes success, refusal or rollback.",
  "Record actual terminal outcomes with independent fresh readback.",
  "A wait may precede a verified commit.",
  "Unknowns fail closed.",
  "Do not repair the account or rows during a trial.",
  "No numeric timeout or budget is selected."
])("QW-9: %s", (required) => { expect(lock).toContain(required); });
it("QW-9: no numeric lock budget", () => {
  const budget = /\d+\s*(?:ms|s|seconds|minutes)\b/i;
  expect(lock).toBeDefined();
  expect(lock).not.toMatch(budget);
  for (const bad of ["timeout 30 seconds", "timeout 1ms", "wait 2 minutes", "wait 3s"]) expect(lock + bad).toMatch(budget);
});

const numeric = read("c9-restore-numeric.md").replace(/\s+/g, " ");
it.each(["remains open for 3.6", "capture and reporting belong to 3.6"])("QW-11 stale: %s", (stale) => { expect(numeric).not.toContain(stale); });
it.each([
  "The 3.6 protected offline check is documented in [c9-restore-target-cli.md](c9-restore-target-cli.md). #576 remains open pending the independent C0–C4 audit.",
  "protected-file admission and reporting belong to the 3.6 offline check; warehouse capture remains an operator observation."
])("QW-11 replacement: %s", (required) => { expect(numeric).toContain(required); });

it("QW-12: complete approved checklist bytes", () => {
  expect(createHash("sha256").update(book).digest("hex")).toBe("ad588dd7067c25e797a4ac80fe309f18fbd89d2ea558765698355696e0a14bb7");
});
