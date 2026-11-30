import { describe, expect, it } from "vitest";
import { reconcile } from "../scripts/c4/restore-reconciliation.mts";
import { canonical, captureBytes, encode, expected, fixture, hash, manifest, rebind, ref, unchanged, type Fixture } from "./c4-restore-fixture";

const run = (f: Fixture, graph = canonical(f.g)) => reconcile(captureBytes(f), manifest, graph, canonical(f.p), { ...expected(f), graph: hash(graph) }).verdict;
const rejected = (reason: string) => ({ verdict: "evidence_rejected", reason });
function counts(f: Fixture) {
  const sets = [f.g.roasts, f.g.telemetry, f.g.artifacts, f.g.reviews, f.g.summaries, f.g.coordination, f.g.tombstones, f.g.revisions];
  f.u.counts.forEach((c, i) => { c.rows = sets[i].length; f.u.exports[i].files[0].rows = c.rows; });
  rebind(f);
}
const cases: [string, string, (f: Fixture) => void][] = [
  ["G02", "binding_mismatch", (f) => { f.g.cloud_commit = "e".repeat(40); }],
  ["G03", "binding_mismatch", (f) => { f.g.plan_commit = "e".repeat(40); }],
  ["G04", "binding_mismatch", (f) => { f.g.source_db = "ROASTPILOT"; }],
  ["G05", "binding_mismatch", (f) => { f.g.capture = ref(990); }],
  ["G06", "binding_mismatch", (f) => { f.g.manifest = ref(990); }],
  ["X01", "capture_mismatch", (f) => { f.g.reviews.pop(); }],
  ["X02", "capture_mismatch", (f) => { f.g.roasts[0].id = "synthetic-replacement"; for (const r of f.g.revisions) if (r.cloud_roast_id === "A") r.cloud_roast_id = "synthetic-replacement"; }],
  ["X03", "capture_mismatch", (f) => { [f.g.roasts[0].paths[0].state, f.g.roasts[1].paths[0].state] = [f.g.roasts[1].paths[0].state, f.g.roasts[0].paths[0].state]; }],
  ["X04", "capture_mismatch", (f) => { f.g.roasts[2].summary_type = "OTHER"; }],
  ["X05", "capture_mismatch", (f) => { f.g.telemetry[0].raw_state = "OTHER"; }],
  ["X06", "capture_mismatch", (f) => { f.g.summaries[0].key_patterns_state = "NULL"; }],
  ["X07", "capture_mismatch", (f) => { f.g.summaries[0].roast_level = "synthetic-changed"; }],
  ["X08", "capture_mismatch", (f) => { f.g.coordination[0].lock_name = "cloud_sync_writer2"; }],
  ["X09", "captured_file_inventory", (f) => { f.g.source_files[0].sha256 = ref(990); }],
  ["I02", "captured_integrity", (f) => { f.g.roasts[0].idempotency_key = f.g.roasts[1].idempotency_key; }],
  ["I03", "captured_integrity", (f) => { f.g.roasts[0].public_slug = f.g.roasts[1].public_slug; }],
  ["I04", "captured_integrity", (f) => { f.g.tombstones.push({ cloud_roast_id: "synthetic-old-id", idempotency_key: f.g.tombstones[0].idempotency_key, public_slug: "synthetic-distinct-slug", deletion_write_seq: 3 }); counts(f); }],
  ["I05", "captured_integrity", (f) => { f.g.tombstones.push({ cloud_roast_id: "synthetic-old-id", idempotency_key: "synthetic-distinct-key", public_slug: f.g.tombstones[0].public_slug, deletion_write_seq: 3 }); counts(f); }],
  ["I06", "captured_integrity", (f) => { f.g.tombstones[0].cloud_roast_id = "synthetic-old-id"; f.g.tombstones.push({ cloud_roast_id: "synthetic-old-id", idempotency_key: "synthetic-distinct-key", public_slug: "synthetic-distinct-slug", deletion_write_seq: 3 }); counts(f); }],
  ["I07", "captured_integrity", (f) => { f.g.tombstones[0].public_slug = f.g.roasts[2].public_slug; }],
  ["I08", "captured_integrity", (f) => { f.g.reviews[0].roast_id = "synthetic-unknown"; }],
  ["I09", "captured_integrity", (f) => { f.g.revisions.find((r) => r.cloud_roast_id === "C")!.cloud_roast_id = "A"; }],
  ["I10", "captured_revision_scope", (f) => { f.g.revisions[0].field_name = "operator_rating2"; }],
  ["I11", "captured_integrity", (f) => { f.g.revisions[0].accepted_write_seq = 10; }],
  ["I12", "captured_integrity", (f) => { f.g.tombstones[0].deletion_write_seq = 10; }],
  ["I13", "captured_integrity", (f) => { f.g.stage_files.push(structuredClone(f.g.stage_files[0])); }],
  ["I14", "captured_integrity", (f) => { f.g.artifacts[1].stage_path = f.g.artifacts[0].stage_path; }],
];
describe("captured graph witnesses", () => {
  it("G01 checks the specified witness", () => { const f = fixture(); const { evidence, version, ...rest } = f.g; expect(run(f, canonical({ version, evidence, ...rest }))).toEqual(rejected("not_canonical")); });
  for (const [id, reason, change] of cases) it(`${id} checks the specified witness`, () => { const f = fixture(); change(f); expect(run(f)).toEqual(rejected(reason)); });
});
describe("closed captured graph behaviour", () => {
  for (const component of ["location", "name", "table", "bytes", "sha256"] as const) it(`binds exact original file ${component}`, () => { const f = fixture(); if (component === "bytes") f.g.source_files[0].bytes++; else f.g.source_files[0][component] = component === "sha256" ? ref(999) : "synthetic-substitution"; expect(run(f)).toEqual(rejected(component === "table" ? "schema" : "captured_file_inventory")); });
  for (const change of ["absent", "extra", "duplicate"] as const) it(`rejects ${change} original files`, () => { const f = fixture(); if (change === "absent") f.g.source_files.pop(); else f.g.source_files.push(change === "extra" ? { ...f.g.source_files[0], name: "synthetic-extra" } : structuredClone(f.g.source_files[0])); expect(run(f)).toEqual(rejected("captured_file_inventory")); });
  for (const table of ["roasts", "telemetry", "artifacts", "reviews", "summaries", "coordination", "tombstones", "revisions"] as const) it(`rejects changed graph ${table} count against unchanged admitted U3a`, () => {
    const f = fixture();
    f.g[table].pop();
    expect(run(f)).toEqual(rejected("capture_mismatch"));
  });
  for (const token of ["1.50", "01", "-0.0"]) it(`rejects noncanonical float ${token}`, () => { const f = fixture(); f.g.telemetry[0].elapsed_s = token; expect(run(f)).toEqual(rejected("schema")); });
  for (const token of ["-0", "NaN", "Infinity", "-Infinity", "1e+21"]) it(`preserves canonical float ${token} without deriving a baseline`, () => { const f = unchanged(fixture()); f.g.telemetry[0].elapsed_s = token; expect(run(f).verdict).toBe("reconciliation_structurally_eligible"); });
  it("preserves legacy exact identities, empty notes and JSON null presence", () => { const f = unchanged(fixture()); expect(run(f).verdict).toBe("reconciliation_structurally_eligible"); });
  it("rejects captured orphan revisions before missing-field integrity", () => { const f = fixture(); f.g.revisions[0].cloud_roast_id = "synthetic-unknown"; expect(run(f)).toEqual(rejected("captured_revision_scope")); });
  it("rejects lone Unicode surrogates", () => { const f = fixture(); f.g.roasts[0].operator_notes = "\ud800"; expect(run(f)).toEqual(rejected("schema")); });
});
it("checks summary null profile independently of path presence", () => { const f = fixture(); f.u.profiles[0].null_count = 1; rebind(f); expect(run(f)).toEqual(rejected("capture_mismatch")); });
it("rejects duplicate captured summary keys with original counts intact", () => { const f = fixture(); f.g.summaries[1] = structuredClone(f.g.summaries[0]); expect(run(f)).toEqual(rejected("capture_mismatch")); });
it("preserves well-formed non-ASCII identity and distinguishes null from empty notes", () => { const f = unchanged(fixture()); f.g.roasts[0].operator_notes = "synthetic-😀-é"; f.g.roasts[1].operator_rating = null; expect(run(f).verdict).toBe("reconciliation_structurally_eligible"); });
for (const [state, text, valid] of [["string", "synthetic", true], ["string", null, false], ["number", "1.50", true], ["number", "-0", true], ["number", null, false], ["number", "01", false], ["number", "1".repeat(129), false], ["other", null, true], ["other", "synthetic", false], ["null", "synthetic", false]] as const) it(`validates exact path ${state}/${text}`, () => { const f = fixture(); f.g.roasts[0].paths[0] = { ...f.g.roasts[0].paths[0], state, text }; expect(run(f).verdict).toBe(valid ? "reconciliation_structurally_eligible" : "evidence_rejected"); });
it("requires OTHER summaries to have every path absent", () => { const f = fixture(); f.g.roasts[0].summary_type = "OTHER"; expect(run(f)).toEqual(rejected("schema")); });
for (const name of [".hidden", "synthetic..parquet", "synthetic/name", ""]) it(`rejects original file grammar ${name}`, () => { const f = fixture(); f.g.source_files[0].name = name; expect(run(f)).toEqual(rejected("schema")); });
it("rejects reversed roast order in an otherwise eligible graph", () => {
  const f = fixture();
  const graph = JSON.parse(new TextDecoder().decode(canonical(f.g))) as Fixture["g"];
  graph.roasts.reverse();
  expect(run(f, encode(graph))).toEqual(rejected("not_canonical"));
});
it("rejects an equal-length noncanonical final byte", () => {
  const f = fixture();
  const graph = canonical(f.g);
  graph[graph.length - 1] = 0x20;
  expect(run(f, graph)).toEqual(rejected("not_canonical"));
});
it("rejects an unequal-length noncanonical graph", () => {
  const f = fixture();
  const graph = new Uint8Array([...canonical(f.g), 0x0a]);
  expect(run(f, graph)).toEqual(rejected("not_canonical"));
});
it("rejects a same-length original file inventory with a duplicate replacing an entry", () => {
  const f = fixture();
  f.g.source_files[1] = structuredClone(f.g.source_files[0]);
  expect(run(f)).toEqual(rejected("captured_file_inventory"));
});
it("rejects an original file assigned to a different valid table", () => {
  const f = fixture();
  f.g.source_files[0].table = "roast_telemetry";
  expect(run(f)).toEqual(rejected("captured_file_inventory"));
});
it("rejects a valid alternative original file location with its filename unchanged", () => {
  const f = fixture();
  f.g.source_files[0].location = "tables/roast_telemetry/";
  expect(run(f)).toEqual(rejected("captured_file_inventory"));
});
it("rejects two graph coordination rows against the unchanged single-row capture", () => {
  const f = fixture();
  f.g.coordination.push(structuredClone(f.g.coordination[0]));
  expect(run(f)).toEqual(rejected("capture_mismatch"));
});
it("rejects exactly three captured revision rows with a repeated known field", () => {
  const f = fixture();
  const rows = f.g.revisions.filter((r) => r.cloud_roast_id === "A");
  rows[2].field_name = rows[0].field_name;
  expect(run(f)).toEqual(rejected("captured_integrity"));
});
for (const table of ["telemetry", "artifacts"] as const) it(`rejects orphan captured ${table} separately`, () => {
  const f = fixture();
  f.g[table][0].roast_id = "synthetic-orphan";
  expect(run(f)).toEqual(rejected("captured_integrity"));
});
it("allows captured revisions and permanent tombstone sequence equal to original S1", () => {
  const f = unchanged(fixture());
  for (const r of f.g.revisions) r.accepted_write_seq = 9;
  f.g.tombstones[0].deletion_write_seq = 9;
  f.p.revisions = structuredClone(f.g.revisions);
  f.p.tombstones = structuredClone(f.g.tombstones);
  expect(run(f)).toEqual({ verdict: "reconciliation_structurally_eligible", reconciliation: hash(canonical(f.p)) });
});
it("reports original file inventory before captured identity integrity", () => {
  const f = fixture();
  f.g.source_files[0].sha256 = ref(999);
  f.g.roasts[0].idempotency_key = f.g.roasts[1].idempotency_key;
  expect(run(f)).toEqual(rejected("captured_file_inventory"));
});
