import { describe, expect, it } from "vitest";
import { reconcile } from "../scripts/c4/restore-reconciliation.mts";
import { canonical, captureBytes, expected, fixture, hash, manifest, ref, unchanged, type Fixture } from "./c4-restore-fixture";
const run = (f: Fixture, packet = canonical(f.p)) => reconcile(captureBytes(f), manifest, canonical(f.g), packet, { ...expected(f), reconciliation: hash(packet) });
const stopped = (reason: string) => ({ verdict: "reconciliation_stopped", reason });
const rejected = (reason: string) => ({ verdict: "evidence_rejected", reason });
const cases: [string, string, (f: Fixture) => void][] = [
  ["N02", "binding_mismatch", (f) => { f.p.cloud_commit = "e".repeat(40); }],
  ["N03", "binding_mismatch", (f) => { f.p.plan_commit = "e".repeat(40); }],
  ["N04", "binding_mismatch", (f) => { f.p.source_db = "ROASTPILOT"; }],
  ["N05", "binding_mismatch", (f) => { f.p.capture = ref(999); }],
  ["N06", "binding_mismatch", (f) => { f.p.manifest = ref(999); }],
  ["N07", "binding_mismatch", (f) => { f.p.attempt = ref(999); }],
  ["O01", "observation_binding", (f) => { f.p.session = f.u.session; f.p.statements[6].session = f.p.statements[7].session = f.u.session; }],
  ["O02", "observation_binding", (f) => { f.p.statements[6].query = f.u.statements[0].query; }],
  ["O03", "observation_binding", (f) => { [f.p.statements[6].kind, f.p.statements[7].kind] = [f.p.statements[7].kind, f.p.statements[6].kind]; }],
  ["O04", "observation_binding", (f) => { f.p.boundary!.s1_seq++; }],
  ["O05", "observation_binding", (f) => { f.p.statements[12].kind = "rollback"; }],
  ["O06", "observation_rejected", (f) => { f.p.statements[7].status = "indeterminate"; }],
  ["O07", "observation_binding", (f) => { f.p.statements[6].transaction = ref(999); }],
  ["O08", "observation_binding", (f) => { f.p.context!.database = "ROASTPILOT"; }],
];
const stops: [string, string, (f: Fixture) => void][] = [
  ["C01", "source_discontinuity", (f) => { unchanged(f); f.p.boundary!.s0_seq = f.p.boundary!.s1_seq = 9; }],
  ["Q01", "source_integrity", (f) => { f.p.tombstones![2].public_slug = f.p.tombstones![1].public_slug; }],
  ["Q02", "source_integrity", (f) => { f.p.revisions!.splice(f.p.revisions!.findIndex((r) => r.cloud_roast_id === "A"), 1); }],
  ["R01", "source_discontinuity", (f) => { f.p.tombstones!.shift(); }],
  ["R02", "source_discontinuity", (f) => { f.p.tombstones![1].deletion_write_seq = null; }],
  ["R03", "ambiguous_identity", (f) => { f.p.tombstones![1].public_slug = "synthetic-different-slug"; }],
  ["R04", "source_integrity", (f) => { f.p.revisions!.push(...structuredClone(f.g.revisions.filter((r) => r.cloud_roast_id === "B"))); }],
  ["R05", "source_only_identity", (f) => { f.p.revisions!.push(...f.g.revisions.filter((r) => r.cloud_roast_id === "B").map((r) => ({ ...r, cloud_roast_id: "synthetic-unknown", accepted_write_seq: 10 }))); }],
  ["R06", "newer_acknowledgement", (f) => { f.p.revisions!.find((r) => r.cloud_roast_id === "A" && r.field_name === "operator_rating")!.accepted_write_seq = 10; }],
  ["R07", "changed_revision", (f) => { f.p.revisions!.find((r) => r.cloud_roast_id === "A" && r.field_name === "operator_rating")!.accepted_revision++; }],
];
describe("source observation witnesses", () => {
  it("N01 checks the specified witness", () => { const f = fixture(); const { evidence, version, ...rest } = f.p; expect(run(f, canonical({ version, evidence, ...rest })).verdict).toEqual(rejected("not_canonical")); });
  for (const [id, reason, change] of cases) it(`${id} checks the specified witness`, () => { const f = fixture(); change(f); expect(run(f).verdict).toEqual(rejected(reason)); });
  it("P01 checks the specified witness", () => { const f = fixture(); f.p.observation = "unreachable"; f.p.session = f.p.context = f.p.boundary = f.p.tombstones = f.p.revisions = null; f.p.statements = []; expect(run(f).verdict).toEqual({ verdict: "evidence_incomplete", reason: "source_unobserved" }); });
  for (const [id, reason, change] of stops) it(`${id} checks the specified witness`, () => { const f = fixture(); change(f); expect(run(f).verdict).toEqual(stopped(reason)); });
});
describe("reconciliation behaviour", () => {
  it("retains A/C, excludes B once, preserves permanent legacy NULL and genuine no-match", () => { const f = fixture(); const r = run(f); expect(r.verdict).toEqual({ verdict: "reconciliation_structurally_eligible", reconciliation: hash(canonical(f.p)) }); expect(r.retained).toEqual(["A", "C"]); expect(r.excluded).toEqual(["B"]); expect(r.expected_tombstones).toHaveLength(3); expect(r.expected_tombstones).toContainEqual(f.g.tombstones[0]); expect(r.graph?.roasts[0].operator_notes).toBe(""); });
  it("keeps all rows for an independently observed unchanged source at a strict later sequence", () => { const r = run(unchanged(fixture())); expect(r.retained).toEqual(["A", "B", "C"]); expect(r.excluded).toEqual([]); expect(r.expected_tombstones).toHaveLength(1); });
  for (const change of ["missing", "extra", "unknown"] as const) it(`stops ${change} source revision`, () => { const f = fixture(); if (change === "missing") f.p.revisions!.pop(); if (change === "extra") f.p.revisions!.push(structuredClone(f.p.revisions![0])); if (change === "unknown") f.p.revisions![0].field_name = "synthetic-unknown"; expect(run(f).verdict).toEqual(stopped("source_integrity")); });
  it("stops a completely missing source identity revision set", () => { const f = fixture(); f.p.revisions = f.p.revisions!.filter((r) => r.cloud_roast_id !== "A"); expect(run(f).verdict).toEqual(stopped("changed_revision")); });
  for (const part of ["id", "key", "slug", "mixed", "null-key", "null-slug"] as const) it(`stops partial identity ${part}`, () => { const f = fixture(); const t = f.p.tombstones![1]; if (part === "id") t.idempotency_key = t.public_slug = "synthetic-other"; if (part === "key") { t.cloud_roast_id = "synthetic-other"; t.public_slug = "synthetic-other"; } if (part === "slug") { t.cloud_roast_id = "synthetic-other"; t.idempotency_key = "synthetic-other"; } if (part === "mixed") t.public_slug = f.g.roasts[0].public_slug; if (part === "null-key") { t.cloud_roast_id = null; t.public_slug = "synthetic-other"; } if (part === "null-slug") { t.cloud_roast_id = null; t.idempotency_key = "synthetic-other"; } expect(run(f).verdict).toEqual(stopped("ambiguous_identity")); });
  for (const part of ["idempotency_key", "public_slug"] as const) it(`rejects captured legacy NULL overlap by ${part}`, () => { const f = fixture(); f.g.tombstones[0][part] = f.g.roasts[0][part]; expect(run(f).verdict).toEqual(rejected("captured_integrity")); });
  it("distinguishes observed empty collections from unreachable", () => { const f = fixture(); f.p.tombstones = []; f.p.revisions = []; expect(run(f).verdict).toEqual(stopped("source_discontinuity")); });
  it("rejects unreachable with a non-null boundary", () => { const f = fixture(); f.p.observation = "unreachable"; f.p.session = f.p.context = f.p.tombstones = f.p.revisions = null; f.p.statements = []; expect(run(f).verdict).toEqual(rejected("schema")); });
  it("rejects unknown packet keys", () => { const f = fixture(); expect(run(f, canonical({ ...f.p, target_rows: [] })).verdict).toEqual(rejected("schema")); });
  it("requires all 13 numeric ordinals without sorting", () => { const f = fixture(); f.p.statements[6].ordinal = 8; expect(run(f).verdict).toEqual(rejected("observation_binding")); });
  it("rejects rollback with a consistent REJECT observation", () => { const f = fixture(); f.p.boundary!.decision = "REJECT"; f.p.boundary!.s1_seq++; f.p.statements[12].kind = "rollback"; expect(run(f).verdict).toEqual(rejected("observation_rejected")); });
});
for (const change of ["transaction", "first-read-session", "other-session", "other-transaction", "duplicate-query", "length"] as const) it(`rejects observation ${change}`, () => { const f = fixture(); if (change === "transaction") f.p.boundary!.s1_txn = ref(999); if (change === "first-read-session") f.p.statements[6].session = ref(999); if (change === "other-session") f.p.statements[0].session = ref(999); if (change === "other-transaction") f.p.statements[0].transaction = ref(999); if (change === "duplicate-query") f.p.statements[0].query = f.p.statements[1].query; if (change === "length") f.p.statements.pop(); expect(run(f).verdict).toEqual(rejected("observation_binding")); });
for (const change of ["key", "id"] as const) it(`stops source duplicate ${change}`, () => { const f = fixture(); if (change === "key") f.p.tombstones![2].idempotency_key = f.p.tombstones![1].idempotency_key; else f.p.tombstones![2].cloud_roast_id = "B"; expect(run(f).verdict).toEqual(stopped("source_integrity")); });
it("stops source revision above its observed boundary", () => { const f = fixture(); f.p.revisions![0].accepted_write_seq = 12; expect(run(f).verdict).toEqual(stopped("source_integrity")); });
for (const sequence of [9, 12]) it(`stops newer deletion outside original/later boundary ${sequence}`, () => { const f = fixture(); f.p.tombstones![1].deletion_write_seq = sequence; expect(run(f).verdict).toEqual(stopped("source_discontinuity")); });
it("stops changed permanent captured tombstones", () => { const f = fixture(); f.p.tombstones![0].public_slug = "synthetic-changed"; expect(run(f).verdict).toEqual(stopped("source_discontinuity")); });
it("enforces each observed non-null requirement", () => { for (const key of ["session", "context", "boundary", "tombstones", "revisions"] as const) { const f = fixture(); f.p[key] = null; expect(run(f).verdict).toEqual(rejected("schema")); } });
it("enforces each unreachable null and empty requirement", () => { for (const key of ["session", "context", "boundary", "tombstones", "revisions", "statements"] as const) { const f = fixture(), original = structuredClone(f.p); f.p.observation = "unreachable"; f.p.session = f.p.context = f.p.boundary = f.p.tombstones = f.p.revisions = null; f.p.statements = []; Object.assign(f.p, { [key]: original[key] }); expect(run(f).verdict).toEqual(rejected("schema")); } });
it("stops exactly three source revision rows with a repeated known field", () => {
  const f = fixture();
  const rows = f.p.revisions!.filter((r) => r.cloud_roast_id === "A");
  rows[2].field_name = rows[0].field_name;
  expect(run(f).verdict).toEqual(stopped("source_integrity"));
});
it("allows a newer tombstone sequence equal to the observed S0 sequence", () => {
  const f = fixture();
  f.p.tombstones![1].deletion_write_seq = f.p.boundary!.s0_seq;
  expect(run(f).verdict).toEqual({ verdict: "reconciliation_structurally_eligible", reconciliation: hash(canonical(f.p)) });
});
it("admits source revision sequence equality at Sobs before stopping its newer acknowledgement", () => {
  const f = fixture();
  f.p.revisions![0].accepted_write_seq = f.p.boundary!.s0_seq;
  expect(run(f).verdict).toEqual(stopped("newer_acknowledgement"));
});
it("requires ACCEPT when both observed boundaries are equal", () => {
  const f = fixture();
  f.p.boundary!.decision = "REJECT";
  f.p.statements[12].kind = "rollback";
  expect(run(f).verdict).toEqual(rejected("observation_binding"));
});
it("requires rollback when an unequal observation is REJECT", () => {
  const f = fixture();
  f.p.boundary!.decision = "REJECT";
  f.p.boundary!.s1_seq++;
  expect(run(f).verdict).toEqual(rejected("observation_binding"));
});
it("reports observation associations before a non-success decision", () => {
  const f = fixture();
  f.p.boundary!.decision = "REJECT";
  f.p.boundary!.s1_seq++;
  f.p.statements[12].kind = "rollback";
  f.p.statements[6].transaction = ref(999);
  expect(run(f).verdict).toEqual(rejected("observation_binding"));
});
it("reports source chronology before source integrity", () => {
  const f = unchanged(fixture());
  f.p.boundary!.s0_seq = f.p.boundary!.s1_seq = 9;
  f.p.tombstones!.push(structuredClone(f.p.tombstones![0]));
  expect(run(f).verdict).toEqual(stopped("source_discontinuity"));
});
