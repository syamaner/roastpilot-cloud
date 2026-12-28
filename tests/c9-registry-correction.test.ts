import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

const registry = readFileSync(new URL("../docs/state/registry.md", import.meta.url), "utf8");
const heading = "### C9 delivery-state correction (Cloud c2ad512, after #604)";
const start = registry.indexOf("## C9 Cloud sync server (D220)");
const endMarker = "changes no activation authority.\n";
const end = registry.indexOf(endMarker, start) + endMarker.length;
const correction = registry.slice(registry.indexOf(heading), registry.indexOf("## Epic order"));
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
// Derived from the pinned c2ad512 base before editing.
const c9Digest = "7f00c9db3276f1f630085d2b0a12e73b4ee1b85dc3fdd55197c8ee7d099593c4";
const baseDigest = "46a5d0d7411405f68ea435704fb615fd33eff90953276e7294eee856b76a096a";
const claim = /\bG[1-6](?:[–-]G?[1-6])?\s+(?:(?:is|are|has been|have been)\s+)?(?:complete(?:d)?|qualified|verified|passed|cleared)\b|(?<!\bno )\b(?:trial|inventory)\s+(?:has run|ran|was executed|executed|is complete|completed)\b|\b(?:rollout|activation|deployment)\s+(?:(?:is|was|has been)\s+)?(?:complete(?:d)?|enabled|approved|verified)\b|\bcloud\s+sync\s+(?:is|stays)\s+(?:on|active|enabled)\b/i;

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
  "Rows 1028–1032 above are the C0-time record and stay unchanged. \"This PR\" in row C9-C0 means #577.",
  "This PR is checklist delivery, pending independent audit, recorded separately from the merged C4 software.",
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
  expect(correction).not.toMatch(/\| G[1-6] \|/);
  expect(correction).not.toMatch(/\bqualified\b/i);
  expect(correction).not.toMatch(claim);
});
it("RG-6: removing only the insertion restores every base byte", () => {
  expect(correction.startsWith(heading + "\n")).toBe(true);
  expect(digest(registry.replace(correction, ""))).toBe(baseDigest);
});
it.each([
  "~~**C2 onward**: factory-first~~ — **RETIRED.**",
  "**The autonomous CI factory is permanently stopped and treated as removed, not\npaused.**",
  "The autonomous CI factory is **off**, and headless Claude in CI is **retired**.",
  "**All work ships via the compliant model** (superseding the retired factory-first\nplan):",
  "including any current or future epic work (C7 Ops, C8) — the \"C2 onward is factory-first\" rule below is\n**retired** along with the factory (see the decommission notice at the top)."
])("RG-6 protected: %s", (required) => { expect(registry).toContain(required); });
