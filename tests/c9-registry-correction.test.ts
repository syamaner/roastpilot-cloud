import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

const registry = readFileSync(new URL("../docs/state/registry.md", import.meta.url), "utf8");
const heading = "### C9 delivery-state correction (Cloud c2ad512, after #604)";
const start = registry.indexOf("## C9 Cloud sync server (D220)");
const endMarker = "changes no activation authority.\n";
const end = registry.indexOf(endMarker, start) + endMarker.length;
const closeoutHeading = "### C9 software-audit reconciliation (Cloud d70d7d45, after #605)";
const correctionStart = registry.indexOf(heading);
const closeoutStart = registry.indexOf(closeoutHeading);
const epicIdx = registry.indexOf("## Epic order");
const validPositions = correctionStart >= 0 && closeoutStart > correctionStart && epicIdx > closeoutStart;
const correction = validPositions ? registry.slice(correctionStart, closeoutStart) : "";
const closeout = validPositions ? registry.slice(closeoutStart, epicIdx) : "";
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
// Derived from the pinned c2ad512 base before editing.
const c9Digest = "7f00c9db3276f1f630085d2b0a12e73b4ee1b85dc3fdd55197c8ee7d099593c4";
const baseDigest = "46a5d0d7411405f68ea435704fb615fd33eff90953276e7294eee856b76a096a";
const claim = /(?<!\bno )\b(?:G[1-6](?:[–-]G?[1-6])?|(?:all\s+)?gates?)[`\s]+(?:(?:is|are|has|have|was|were|has been|have been)[`\s]+)?(?:now[`\s]+)?(?:complete(?:d)?|qualified|verified|passed|cleared|performed)\b|(?<!\bno )\b(?:trials?|inventory)[`\s]+(?:(?:has|have|was|were|has been|have been|is|are)[`\s]+)?(?:run|ran|executed|complete(?:d)?|passed)\b|\b(?:rollout|activation|deployment)[`\s]+(?:(?:is|was|has|has been)[`\s]+)?(?:complete(?:d)?|enabled|approved|verified|granted|passed)\b|\bcloud\s+sync\s+(?:is|stays|was|has been)\s+(?:now\s+)?(?:on|active|enabled|live|activated)\b|(?:\bC9(?:\s+delivery)?|#576)\s+(?:(?:is|was|has been)\s+)?(?:complete(?:d)?|verified)\b|\bwe\s+ran\s+the\s+trial\b/i;

it("RG-1: historical C9 bytes", () => {
  expect(start).toBeGreaterThan(0);
  expect(end).toBeGreaterThan(start);
  expect(digest(registry.slice(start, end))).toBe(c9Digest);
});
const pointer = "**Active epic: C7 Ops — SUBSTANTIALLY COMPLETE (KICKED 15 Sep 2026; all C7 stories delivered EXCEPT S7 #552, which is deferred and unbuilt, and every other C7 issue is CLOSED). S1–S6 and S8 are delivered; S7 (#552) is the ONLY open C7 item — automated/scheduled backup export, deferred/needs-triage, unbuilt. The #565 grant-boundary follow-up was delivered + closed (PR #567 → main `175764d`); the S1/S8/resource-monitor umbrella issues #545/#551/#421 were closed 20 Sep after their deliverables merged.**";
it("RG-2: exact single C7 pointer", () => {
  expect(registry.split("\n").filter((line) => line === pointer)).toHaveLength(1);
});

it("RG-3: exactly six operator-only gates", () => {
  expect(registry.match(/^\| G[1-6] \|.*$/gm)).toHaveLength(6);
});
it.each([1, 2, 3, 4, 5, 6])("RG-3: G%s unchanged state", (gate) => {
  const rows = registry.split("\n").filter((line) => line.startsWith(`| G${gate} |`));
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatch(/\| operator-only; not performed \|$/);
});
it("RG-4: single correction after history before epic order", () => {
  expect(registry.split(heading)).toHaveLength(2);
  expect(registry.indexOf(heading)).toBeGreaterThanOrEqual(end);
  expect(registry.indexOf("## Epic order")).toBeGreaterThan(registry.indexOf(heading));
});
it.each([
  "| Unit | Merged PRs (first-parent) | Software | Operator evidence | Activation |",
  "| C0 | #577 | software merged | operator evidence pending | activation withheld |",
  "| C1 | #578 | software merged | operator evidence pending | activation withheld |",
  "| C2 | #582 | software merged | operator evidence pending | activation withheld |",
  "| C3 | #583, #584 | software merged | operator evidence pending | activation withheld |",
  "| C4 | #585, #587, #588, #592, #593, #594, #595, #596, #597, #598, #601, #602, #603 | software merged in part | operator evidence pending | activation withheld |",
  "| curated v2 summary follow-up | #604 | software merged | operator evidence pending | activation withheld |",
  "The historical C9-C0 through C9-C4 rows at base c2ad512 are the C0-time record and stay unchanged. \"This PR\" in row C9-C0 means #577.",
  "The PR adding `docs/runbooks/c9-coordinated-write-qualification.md` delivers the checklist, pending independent audit, separately from the merged C4 software.",
  "D221 coordination",
  "D222 GLOBAL",
  "D223 deletion and stage residual",
  "D226 credential and paging key",
  "D228 uncached rendering",
  "D229 legacy-cache completion",
  "ff1eba10bd2ccc6693db446de1b4009da2c55b34",
  "G1–G6 states are unchanged in the gate table above.",
  "Cloud #576 and Agent #955 remain OPEN pending independent audit.",
  "The factory remains decommissioned. This correction grants no pipeline powers."
])("RG-5: %s", (required) => { expect(correction).toContain(required); });
it("RG-5: no gate rows, qualification or positive completion claim", () => {
  expect(correction).not.toMatch(/\|\s*G[1-6]\s*\|/);
  expect(correction).not.toMatch(/\bqualified\b/i);
  expect(correction).not.toMatch(claim);
});
it("RG-6: removing both additions restores every base byte", () => {
  expect(correction.startsWith(heading + "\n")).toBe(true);
  expect(digest(registry.slice(0, correctionStart) + registry.slice(epicIdx))).toBe(baseDigest);
});
it.each([
  "~~**C2 onward**: factory-first~~ — **RETIRED.**",
  "**The autonomous CI factory is permanently stopped and treated as removed, not\npaused.**",
  "The autonomous CI factory is **off**, and headless Claude in CI is **retired**.",
  "**All work ships via the compliant model** (superseding the retired factory-first\nplan):",
  "including any current or future epic work (C7 Ops, C8) — the \"C2 onward is factory-first\" rule below is\n**retired** along with the factory (see the decommission notice at the top)."
])("RG-6 protected: %s", (required) => { expect(registry).toContain(required); });

it.each([
  "|G1|operator-only; not performed|",
  "| G2 | operator-only; not performed |",
  "|\tG6\t|operator-only; not performed|"
])("RG-5 gate row control: %s", (bad) => {
  expect(correction + "\n" + bad).toMatch(/\|\s*G[1-6]\s*\|/);
});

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
])("RG-5 control: %s", (bad) => { expect(correction + "\n" + bad).toMatch(claim); });
it.each([
  "No trial has run.",
  "No inventory has run.",
  "G1–G6 remain operator-only and unperformed, and cloud sync stays off.",
  "No gate is cleared by this checklist."
])("RG-5 negative: %s", (good) => { expect(good).not.toMatch(claim); });

it("RG-7: exact approved correction subsection bytes", () => {
  expect(digest(correction)).toBe("9b4d96e72d022bbdd7cc5f35a6246f0d12757c592480acb85f25315579d25f35");
});

const prePrDigest = "2137c9cefdf7f8235554972760f3252d73271448336f8c41d2039726a070c9b9";
const closeoutDigest = "d6ad5c38a31d652f3f8da96ca6f31bc97de360e8fc35d2f9a493f010bab7363c";
const gateRow = /\|\s*G[1-6]\s*\|/;
const qualified = /\bqualified\b/i;
const closure = /(?:#576|#955|\bC9\b|\bintegration\b)\s+(?:(?:is|was|are|has been|have been|now)\s+)*(?:closed|complete(?:d)?|done|finished)\b/i;
const stateWord = /\b(?:complete|completed|qualified|deployed|activated|enabled|approved|granted)\b/i;
const affirmativeClaim = /(?:\b(?:C9(?:\s+(?:delivery|integration))?|(?:cloud\s+)?sync|rollout|activation|deployment|integration|G[1-6](?:[–-]G?[1-6])?|(?:all\s+)?gates?)\b|#(?:576|955)\b)[`\s]+(?:(?:is|are|was|were|has|have|been|now|may|can|be)[`\s]+)*(?:shipped|released|resolved|closed|done|satisfied|met|ready|live|on|begin|proceed)\b|\bcloses?\s+#(?:576|955)\b|\bready\b/i;

it("RG-8: removing the closeout restores every pre-PR byte", () => {
  expect(digest(registry.slice(0, closeoutStart) + registry.slice(epicIdx))).toBe(prePrDigest);
});

it("RG-9: unique headings have valid positions and contiguous extraction boundaries", () => {
  expect(correctionStart).toBeGreaterThanOrEqual(0);
  expect(closeoutStart).toBeGreaterThan(correctionStart);
  expect(epicIdx).toBeGreaterThan(closeoutStart);
  expect(registry.split(heading)).toHaveLength(2);
  expect(registry.split(closeoutHeading)).toHaveLength(2);
  expect(registry.split("\n## Epic order\n")).toHaveLength(2);
  expect(correctionStart + correction.length).toBe(closeoutStart);
  expect(closeoutStart + closeout.length).toBe(epicIdx);
  expect(closeout.startsWith(closeoutHeading + "\n\n")).toBe(true);
  expect(closeout.endsWith(".\n\n")).toBe(true);
  expect(closeoutStart).toBeGreaterThanOrEqual(end);
});

it.each([
  "#605",
  "#605 preserved the C0-time bytes and added that correction.",
  "C4 offline software is delivered by #585, #587, #588, #592–#598, #601–#603 and #605.",
  "02fc4a6d3b282f77252bbb6876cf30e77378e974",
  "c2ad512e",
  "8150414981",
  "d70d7d455ad3c676f4589b13b47cc10e74ddc129",
  "ff1eba10bd2ccc6693db446de1b4009da2c55b34",
  "C4 offline software is delivered",
  "\"software merged in part\"",
  "are historical records",
  "The following entry gives the current status.",
  "- A separate v2 inventory, including legacy collisions, precedes rollout. The seed audit cannot substitute for it.",
  "- Agent exports stay closed and versioned and prove clock alignment before any v2 upload.",
  "- Agent E1/E2/E3 create with `operator_notes` as JSON null and send private note intent as a separate versioned field patch. Initial null never acknowledges local text. Rejected notes stay local and visibly unsynced without blocking sharing or newer consent. Explicit clear stays distinct from omission, and acknowledgement binds to the current per-field intent, including on retry after a lost create response.",
  "- G1 must verify owner-context support, transaction continuity, visibility and recomputation for account-level GLOBAL inspection under owner contract SHA-256 `a307d9c90e6f262f5d2216051a30652ac753d4fd2dee47c3a549e76d2e3fc2f6`. G5 retains that prerequisite. No fallback or privilege expansion is authorised.",
  "- Exact numeric disagreement stops qualification. No tolerance exists.",
  "- Actual Agent caching and refresh remain outstanding. Feedback is read only through authenticated HTTP.",
  "- Existing appliance SELECT access to private notes and reviewer IP hashes, and stage READ/WRITE, are rollout risks. A least-privilege review precedes G1/G2, covering stage removal and overwrite, legacy callers, alternate paths and operational roles.",
  "a307d9c90e6f262f5d2216051a30652ac753d4fd2dee47c3a549e76d2e3fc2f6",
  "Cloud #576 and Agent #955 remain OPEN.",
  "A separate approval governs merge",
  "G1–G6 remain operator-only and unperformed",
  "cloud sync stays off",
  "This entry claims no deployment, qualification, credential provisioning, grant change, feature activation, hardware, production or end-to-end readiness.",
  "The factory remains decommissioned. This entry grants no pipeline powers."
])("RG-10: required closeout content: %s", (required) => {
  expect(closeout).toContain(required);
});

it.each([
  ["claim", claim],
  ["gate row", gateRow],
  ["qualified", qualified],
  ["closure", closure],
  ["state word", stateWord],
  ["affirmative claim", affirmativeClaim]
] as const)("RG-11: no forbidden %s in closeout", (_name, pattern) => {
  expect(closeout).not.toMatch(pattern);
});

it.each([
  ["claim", claim, "Cloud sync is enabled."],
  ["gate row", gateRow, "| G1 | operator-only; not performed |"],
  ["qualified", qualified, "G3 is qualified."],
  ["closure", closure, "#576 is closed."],
  ["closure", closure, "#955 has been closed."],
  ["closure", closure, "C9 is done."],
  ["closure", closure, "The integration is complete."],
  ["closure", closure, "C9 integration complete."],
  ["state word", stateWord, "Deployment is enabled."],
  ["state word", stateWord, "Sync activated."],
  ["state word", stateWord, "G3 is qualified."]
] as const)("RG-11: %s control: %s %s", (_name, pattern, bad) => {
  expect(closeout + "\n" + bad).toMatch(pattern);
});

it.each([
  "Cloud #576 and Agent #955 remain OPEN.",
  "Agent exports stay closed and versioned"
])("RG-11: closure negative: %s", (good) => {
  expect(good).not.toMatch(closure);
});

it.each([
  ["c9-shipped", "C9 shipped."],
  ["rollout-may-begin", "Rollout may begin."],
  ["576-resolved", "#576 resolved."],
  ["gates-done", "G1–G6 are done."],
  ["sync-on", "Sync is on."],
  ["c9-live", "C9 is live."],
  ["rollout-can-proceed", "Rollout can proceed."],
  ["576-may-close", "#576 may be closed."],
  ["576-closes", "Closes #576."],
  ["955-resolved", "#955 resolved."],
  ["955-may-close", "#955 may be closed."],
  ["955-closes", "Closes #955."],
  ["c9-released", "C9 is released."],
  ["gates-satisfied", "G1–G6 are satisfied."],
  ["gate-met", "G1 is met."],
  ["rollout-ready", "Rollout is ready."],
  ["standalone-ready", "Ready."]
])("RG-11: affirmative claim control: %s", (_name, bad) => {
  expect(closeout + "\n" + bad).toMatch(affirmativeClaim);
});

it.each([
  ["issues-open", "Cloud #576 and Agent #955 remain OPEN."],
  ["exports-versioned", "Agent exports stay closed and versioned"],
  ["software-delivered", "C4 offline software is delivered by #585, #587, #588, #592–#598, #601–#603 and #605."],
  ["no-live-result", "The coordinated-write trial is a checklist with no live result."],
  ["gates-unperformed-sync-off", "G1–G6 remain operator-only and unperformed in the gate table above, and cloud sync stays off."],
  ["no-readiness", "This entry claims no deployment, qualification, credential provisioning, grant change, feature activation, hardware, production or end-to-end readiness."],
  ["merge-separate-approval", "A separate approval governs merge of this entry and any #576 disposition."]
])("RG-11: affirmative claim benign: %s", (_name, good) => {
  expect(good).not.toMatch(affirmativeClaim);
});

// Independent literal allow-list from the ratified addition; never inferred from registry bytes.
const approvedCloseoutLines = new Set([
  "### C9 software-audit reconciliation (Cloud d70d7d45, after #605)",
  "",
  "This additive entry follows the #604-era correction above, which stays unchanged. Its \"software merged in part\" C4 row and its \"pending independent audit\" statements are historical records of the state before #605 and the audit below. The following entry gives the current status.",
  "#605 preserved the C0-time bytes and added that correction. Its reviewed head `44fd7e11` and squash share tree `02fc4a6d3b282f77252bbb6876cf30e77378e974`, with sole squash parent `c2ad512e`.",
  "The independent static and supplemental software audit recorded on Cloud #576 (comment 8150414981) covered Cloud `d70d7d455ad3c676f4589b13b47cc10e74ddc129` against Plan `ff1eba10bd2ccc6693db446de1b4009da2c55b34` and found no current software defect against the ratified C0–C4 requirements.",
  "C4 offline software is delivered by #585, #587, #588, #592–#598, #601–#603 and #605. It covers offline instruments and qualification procedures only. The coordinated-write trial is a checklist with no live result.",
  "Remaining duties before rollout, carried from the audit",
  "- A separate v2 inventory, including legacy collisions, precedes rollout. The seed audit cannot substitute for it.",
  "- Agent exports stay closed and versioned and prove clock alignment before any v2 upload.",
  "- Agent E1/E2/E3 create with `operator_notes` as JSON null and send private note intent as a separate versioned field patch. Initial null never acknowledges local text. Rejected notes stay local and visibly unsynced without blocking sharing or newer consent. Explicit clear stays distinct from omission, and acknowledgement binds to the current per-field intent, including on retry after a lost create response.",
  "- G1 must verify owner-context support, transaction continuity, visibility and recomputation for account-level GLOBAL inspection under owner contract SHA-256 `a307d9c90e6f262f5d2216051a30652ac753d4fd2dee47c3a549e76d2e3fc2f6`. G5 retains that prerequisite. No fallback or privilege expansion is authorised.",
  "- Exact numeric disagreement stops qualification. No tolerance exists.",
  "- Actual Agent caching and refresh remain outstanding. Feedback is read only through authenticated HTTP.",
  "- Existing appliance SELECT access to private notes and reviewer IP hashes, and stage READ/WRITE, are rollout risks. A least-privilege review precedes G1/G2, covering stage removal and overwrite, legacy callers, alternate paths and operational roles.",
  "Cloud #576 and Agent #955 remain OPEN. A separate approval governs merge of this entry and any #576 disposition.",
  "G1–G6 remain operator-only and unperformed in the gate table above, and cloud sync stays off.",
  "This entry claims no deployment, qualification, credential provisioning, grant change, feature activation, hardware, production or end-to-end readiness.",
  "The factory remains decommissioned. This entry grants no pipeline powers."
]);
const hasOnlyApprovedCloseoutLines = (text: string): boolean =>
  text.split("\n").every((line) => approvedCloseoutLines.has(line));

it("RG-11: closeout contains only ratified lines", () => {
  expect(hasOnlyApprovedCloseoutLines(closeout)).toBe(true);
});

it.each([
  ["resolves-576", "Resolves #576."],
  ["fixes-955", "Fixes #955."],
  ["576-can-close", "#576 can close."],
  ["activation-authorised", "Activation is authorised."],
  ["rollout-permitted", "Rollout is permitted."],
  ["c9-delivery-finished", "C9 delivery is finished."],
  ["sync-turned-on", "Cloud sync is turned on."],
  ["gates-fulfilled", "G1–G6 are fulfilled."],
  ["production-readiness-confirmed", "Production readiness confirmed."],
  ["rollout-unblocked", "Rollout unblocked."],
  ["576-can-now-close", "#576 can now close."],
  ["audit-passed", "The audit passed."],
  ["rollout-authorized", "Rollout is authorized."],
  ["deployment-signed-off", "Deployment is signed off."],
  ["cleared-for-rollout", "Cleared for rollout."],
  ["go-live-allowed", "Go-live allowed."]
])("RG-11: ratified-line rejection control: %s: %s", (_name, bad) => {
  expect(hasOnlyApprovedCloseoutLines(closeout + "\n" + bad)).toBe(false);
});

it("RG-11: ratified-line benign control: approved negated sentence", () => {
  expect(hasOnlyApprovedCloseoutLines(closeout + "\n" +
    "This entry claims no deployment, qualification, credential provisioning, grant change, feature activation, hardware, production or end-to-end readiness.")).toBe(true);
});

it("RG-12: exact approved closeout subsection bytes", () => {
  expect(digest(closeout)).toBe(closeoutDigest);
});
