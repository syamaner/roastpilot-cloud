import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { verifyCaptureEvidence } from "../scripts/c4/capture-evidence.mts";
import * as exact from "../scripts/c4/restore-baseline-exact.mts";
import { deriveBaseline, baselineBytes } from "../scripts/c4/restore-baseline.mts";
import { reconcile, type EligibleResult } from "../scripts/c4/restore-reconciliation.mts";
import { argv, canonical, captureBytes, expected, fixture, hash, manifest, rebind, ref, type Fixture } from "./c4-restore-fixture";
// Synthetic fixture refresh independently reconstructs every U3a assertion after edits.
export function baselineFixture() {
  const f = fixture();
  for (const a of f.g.artifacts) { const r = f.g.roasts.find((r) => r.id === a.roast_id)!; a.stage_path = "@app.roast_artifacts/" + r.idempotency_key + "/synthetic.json"; }
  for (const file of f.g.stage_files) file.run_key = f.g.roasts.find((r) => r.id === file.run_key)!.idempotency_key;
  return refresh(f);
}
export function refresh(f: Fixture): Fixture {
  const sets = [f.g.roasts, f.g.telemetry, f.g.artifacts, f.g.reviews, f.g.summaries, f.g.coordination, f.g.tombstones, f.g.revisions];
  for (let i = 0; i < sets.length; i++) { f.u.counts[i].rows = sets[i].length; f.u.exports[i].files[0].rows = sets[i].length; }
  const frame = (s: string) => hash(new TextEncoder().encode(s));
  f.u.presence.rows = f.g.roasts.map((r) => ({ row: frame("roastpilot/c9-c4/roast-row/v1\n" + r.id), present: r.paths.map((p) => p.state !== "absent" ? "1" : "0").join("") })).sort((a, b) => a.row < b.row ? -1 : 1);
  f.u.profiles[0].rows_covered = f.g.roasts.length; f.u.profiles[0].wrong_type_count = f.g.roasts.filter((r) => r.summary_type === "OTHER").length;
  f.u.profiles[0].paths.forEach((p, i) => p.count = f.g.roasts.filter((r) => r.paths[i].state !== "absent").length);
  f.u.profiles[1].rows_covered = f.g.telemetry.length; f.u.profiles[1].null_count = f.g.telemetry.filter((r) => r.raw_state === "NULL").length; f.u.profiles[1].wrong_type_count = f.g.telemetry.filter((r) => r.raw_state === "OTHER").length;
  rebind(f); return f;
}
export function admission(f: Fixture): EligibleResult {
  const result = reconcile(captureBytes(f), manifest, canonical(f.g), canonical(f.p), expected(f));
  expect(result.verdict.verdict).toBe("reconciliation_structurally_eligible"); if (!result.eligible) throw new Error("synthetic fixture not eligible"); return result;
}
export const derive = (f: Fixture) => deriveBaseline(admission(refresh(f)));
export function record(f: Fixture) { const r = derive(f); expect(r.verdict.verdict).toBe("baseline_derived"); return JSON.parse(new TextDecoder().decode(r.bytes!)); }
export function setPath(f: Fixture, id: string, index: number, text: string | null, state = index < 4 ? "string" : "number") { const p = f.g.roasts.find((r) => r.id === id)!.paths[index]; p.text = text; p.state = text === null ? "null" : state; }
const pending = (reason: string) => ({ verdict: { verdict: "evidence_incomplete", reason } });
function single(): Fixture { const f = baselineFixture(); f.g.roasts.find((r) => r.id === "C")!.contributed_to_learning = false; return f; }
function ranked(elapsed: string[], temps: (string | null)[], event = "1970-01-01T00:00:10Z") {
  const f = single(); setPath(f, "A", 0, "1970-01-01T00:00:00Z"); setPath(f, "A", 1, "1970-01-01T00:00:03Z"); setPath(f, "A", 2, event);
  f.g.telemetry = elapsed.map((elapsed_s, i) => ({ roast_id: "A", elapsed_s, bean_temp_c: temps[i], raw_state: "OBJECT" })); return f;
}
it("B01 checks the specified witness", () => {
  const f = baselineFixture(), e = expected(f); e.capture = ref(999);
  const input = reconcile(captureBytes(f), manifest, canonical(f.g), canonical(f.p), e);
  expect(deriveBaseline(input)).toEqual({ verdict: { verdict: "evidence_rejected", reason: "capture_unverified" } });
});
describe("complete artifact admission", () => {
  it("B02 checks the specified witness", () => { const f = baselineFixture(); f.g.artifacts[0].stage_path = "@other/" + f.g.roasts[0].idempotency_key + "/synthetic.json"; expect(derive(f)).toEqual(pending("artifact_path_unrecognised")); });
  it("B03 checks the specified witness", () => { const f = baselineFixture(); const old = f.g.roasts[0].idempotency_key; f.g.roasts[0].idempotency_key = "bad--key"; f.g.artifacts[0].stage_path = "@app.roast_artifacts/bad--key/synthetic.json"; f.g.stage_files.find((s) => s.run_key === old)!.run_key = "bad--key"; expect(derive(f)).toEqual(pending("unsupported_run_key")); });
  it("B04 checks the specified witness", () => { const f = baselineFixture(); f.g.stage_files = f.g.stage_files.filter((s) => s.run_key !== "synthetic-key-A"); expect(derive(f)).toEqual({ verdict: { verdict: "evidence_rejected", reason: "artifact_file_missing" } }); });
  it("B05 checks the specified witness", () => { for (const key of ["unknown-key", "synthetic-key-A"]) { const f = baselineFixture(); f.g.stage_files.push({ run_key: key, name: "unused", bytes: 1, sha256: ref(999) }); expect(derive(f)).toEqual(pending("unmatched_stage_file")); } });
  it("B06 checks the specified witness", () => { const f = baselineFixture(); f.g.stage_files.push({ run_key: "synthetic-new-key-longer", name: "late", bytes: 1, sha256: ref(999) }); expect(derive(f)).toEqual(pending("unmatched_stage_file")); });
});
it("excludes exact permanent and excluded keys including late uploads; no normalization or short prefix matching", () => {
  const f = baselineFixture(); for (const key of ["synthetic-old-key", "synthetic-new-key", "synthetic-key-B"]) f.g.stage_files.push({ run_key: key, name: "late/nested", bytes: 1, sha256: ref(999) });
  expect(record(f).stage_files).toEqual([{ run_key: "synthetic-key-A", name: "synthetic.json", bytes: 10, sha256: ref(600) }]);
  f.g.stage_files.push({ run_key: "synthetic-key-A/extra", name: "synthetic.json", bytes: 1, sha256: ref(999) }); expect(derive(f)).toEqual(pending("unmatched_stage_file"));
});
it("validates complete gates before lower priority errors regardless of array traversal", () => {
  const f = baselineFixture(); f.g.artifacts.push({ roast_id: "C", kind: "synthetic", stage_path: "wrong" }); f.g.stage_files = []; setPath(f, "A", 4, "1e400");
  expect(derive(f)).toEqual(pending("artifact_path_unrecognised")); f.g.artifacts.reverse(); expect(derive(f)).toEqual(pending("artifact_path_unrecognised"));
  f.g.artifacts = f.g.artifacts.filter((r) => r.roast_id !== "C"); expect(derive(f)).toEqual({ verdict: { verdict: "evidence_rejected", reason: "artifact_file_missing" } });
});
it("B07 checks the specified witness", () => { const f = ranked(["NaN"], ["90"]); expect(derive(f)).toEqual(pending("unsupported_value")); });
it("B08 checks the specified witness", () => { const f = ranked(["0.29999999999999993", "0.30000000000000004"], ["90", "100"], "1970-01-01T00:00:00.300Z"); expect(derive(f)).toEqual(pending("rounding_sensitive_selection")); });
it("B09 checks the specified witness", () => { const f = ranked(["10"], ["90"]); f.g.reviews.find((r) => r.roast_id === "C")!.score = 5; setPath(f, "C", 4, "100"); const r = record(f); expect(r.counts.cloud_roasts).toBe(2); expect(r.counts.tasting_reviews).toBe(2); expect(r.reference_summaries[0]).toMatchObject({ roast_count: 1, review_count: 1, avg_rating: "3", first_crack_temp_avg_c: "90", development_percent_avg: null }); });
it("B10 checks the specified witness", () => { const f = single(); f.g.roasts.find((r) => r.id === "C")!.roast_level = "opted-out-only"; expect(record(f).reference_summaries.find((s: { roast_level: string }) => s.roast_level === "opted-out-only")).toEqual({ bean_origin: "synthetic-origin", roast_level: "opted-out-only", roast_count: 0, review_count: 0, avg_rating: null, first_crack_temp_avg_c: null, first_crack_temp_sample_variance: null, drop_temp_avg_c: null, drop_temp_sample_variance: null, development_percent_avg: null, first_crack_time_avg_s: null, total_time_avg_s: null, key_patterns: [] }); });
it("B11 checks the specified witness", () => { const f = single(); f.g.telemetry[0].bean_temp_c = "99"; expect(record(f).reference_summaries[0].first_crack_temp_avg_c).toBeNull(); });
it("B12 checks the specified witness", () => { expect(record(ranked(["7", "10"], ["70", "100"])).reference_summaries[0].first_crack_temp_avg_c).toBe("100"); });
it("B13 checks the specified witness", () => { expect(record(ranked(["10"], ["100"])).reference_summaries[0].first_crack_time_avg_s).toBe("7"); });
it("B14 checks the specified witness", () => { expect(record(ranked(["11", "9"], ["10", "90"])).reference_summaries[0].first_crack_temp_avg_c).toBe("90"); });
it("B15 checks the specified witness", () => { expect(record(ranked(["10", "10"], ["100", "90"])).reference_summaries[0].first_crack_temp_avg_c).toBe("90"); });
it("B19 checks the specified witness", () => { expect(record(baselineFixture()).counts).toEqual({ cloud_roasts: 2, roast_telemetry: 2, roast_artifacts: 1, tasting_reviews: 2, cloud_roast_tombstones: 3, cloud_roast_field_revisions: 6 }); });
it("B20 checks the specified witness", () => { const f = baselineFixture(); f.g.coordination[0].write_seq = 999; const result = record(f); expect(result.captured_s1).toBe(9); expect(result.coordination_floor).toBe(10); expect(f.p.boundary!.s0_seq).toBe(11); });
it("handles null start, no telemetry, null temperatures and temperature null ordering", () => {
  const f = ranked(["11", "9"], ["10", "90"]); setPath(f, "A", 0, null); expect(record(f).reference_summaries[0].first_crack_temp_avg_c).toBe("90");
  f.g.telemetry = []; expect(record(f).reference_summaries[0].first_crack_temp_avg_c).toBeNull();
  const n = ranked(["10", "10", "10"], [null, "90", null]); expect(record(n).reference_summaries[0].first_crack_temp_avg_c).toBe("90");
  n.g.telemetry = [{ roast_id: "A", elapsed_s: "10", bean_temp_c: null, raw_state: "NULL" }]; expect(record(n).reference_summaries[0].first_crack_temp_avg_c).toBeNull();
});
it("computes exact means, both event temperatures and sample variances with non-null operands", () => {
  const f = baselineFixture(); for (const id of ["A", "C"]) { setPath(f, id, 0, "1970-01-01T00:00:00Z"); setPath(f, id, 1, "1970-01-01T00:00:03Z"); setPath(f, id, 2, "1970-01-01T00:00:10Z"); setPath(f, id, 3, "1970-01-01T00:00:11Z"); setPath(f, id, 4, "0.1"); setPath(f, id, 5, "12"); }
  f.g.telemetry = ["A", "C"].flatMap((roast_id, i) => [{ roast_id, elapsed_s: "10", bean_temp_c: String(10 + i * 4), raw_state: "OBJECT" }, { roast_id, elapsed_s: "11", bean_temp_c: String(20 + i * 8), raw_state: "OBJECT" }]);
  expect(record(f).reference_summaries[0]).toMatchObject({ roast_count: 2, first_crack_temp_avg_c: "12", first_crack_temp_sample_variance: "8", drop_temp_avg_c: "24", drop_temp_sample_variance: "32", development_percent_avg: "3602879701896397/36028797018963968", first_crack_time_avg_s: "7", total_time_avg_s: "12" });
});
it("unsupported used operands precede rounding sensitivity; unused operands cannot block", () => {
  const f = ranked(["0.29999999999999993", "0.30000000000000004"], ["90", "100"], "1970-01-01T00:00:00.300Z"); f.g.roasts.find((r) => r.id === "C")!.contributed_to_learning = true; setPath(f, "C", 4, "1e400"); expect(derive(f)).toEqual(pending("unsupported_value"));
  Object.assign(f.g.roasts.find((r) => r.id === "A")!, { bean_origin: null }); f.g.roasts.find((r) => r.id === "C")!.contributed_to_learning = false; expect(record(f).reference_summaries[0].roast_count).toBe(0);
  for (const [index, state, token] of [[0, "number", "1"], [2, "string", "bad"], [4, "string", "1"], [5, "number", "1e-401"]] as const) { const n = ranked(["10"], ["90"]); setPath(n, "A", index, token, state); expect(derive(n)).toEqual(pending("unsupported_value")); }
  const n = single(); n.g.telemetry[0].elapsed_s = "Infinity"; n.g.telemetry[0].bean_temp_c = "NaN"; expect(record(n).reference_summaries[0].first_crack_temp_avg_c).toBeNull();
});
it("canonicalizes UTF-16 variable arrays without deduplication while preserving profiles and path order", () => {
  expect(new TextDecoder().decode(baselineBytes({ rows: ["\ue000", "😀", "a", "a"], profiles: ["z", "a"], paths: ["z", "a"] }))).toBe('{"rows":["a","a","😀",""],"profiles":["z","a"],"paths":["z","a"]}\n');
});
it("binds a complete independently assembled literal golden record and digest", () => {
  const f = baselineFixture(), e = expected(f);
  const golden = { evidence: "roastpilot/c9-c4/restore-baseline", version: 1, cloud_commit: "c".repeat(40), plan_commit: "d".repeat(40), capture_cloud_commit: "a".repeat(40), capture_plan_commit: "b".repeat(40), source_db: "ROASTPILOT_DEV", backup: ref(1), capture: e.capture, manifest: hash(manifest), attempt: ref(700), graph: e.graph, reconciliation: e.reconciliation, captured_s1: 9, coordination_floor: 10,
    retained_roasts: [{ id: "A", idempotency_key: "synthetic-key-A", public_slug: "synthetic-slug-A", operator_rating: 3, operator_notes: "", contributed_to_learning: true }, { id: "C", idempotency_key: "synthetic-key-C", public_slug: "synthetic-slug-C", operator_rating: 3, operator_notes: null, contributed_to_learning: true }],
    tombstones: [{ cloud_roast_id: "B", idempotency_key: "synthetic-key-B", public_slug: "synthetic-slug-B", deletion_write_seq: 10 }, { cloud_roast_id: null, idempotency_key: "synthetic-new-key", public_slug: "synthetic-new-slug", deletion_write_seq: 10 }, { cloud_roast_id: null, idempotency_key: "synthetic-old-key", public_slug: "synthetic-old-slug", deletion_write_seq: null }],
    revisions: ["A", "C"].flatMap((cloud_roast_id) => ["contributed_to_learning", "operator_notes", "operator_rating"].map((field_name) => ({ cloud_roast_id, field_name, accepted_revision: 0, accepted_write_seq: 5 }))),
    counts: { cloud_roasts: 2, roast_telemetry: 2, roast_artifacts: 1, tasting_reviews: 2, cloud_roast_tombstones: 3, cloud_roast_field_revisions: 6 },
    profiles: [{ target: "summary", table: "cloud_roasts", output_rows: 1, rows_covered: 2, null_count: 0, wrong_type_count: 0, paths: ["started_at_utc", "beans_added_at_utc", "first_crack_at_utc", "beans_dropped_at_utc", "development_time_percent", "total_roast_seconds"].map((path, i) => ({ path, count: i === 0 ? 1 : 0 })) }, { target: "raw", table: "roast_telemetry", output_rows: 1, rows_covered: 2, null_count: 0, wrong_type_count: 0, paths: [] }, { target: "key_patterns", table: "reference_roast_summaries", output_rows: 1, rows_covered: 1, null_count: 0, wrong_type_count: 0, paths: [] }],
    presence: { rows: ["A", "C"].map((id) => ({ row: hash(new TextEncoder().encode("roastpilot/c9-c4/roast-row/v1\n" + id)), present: id === "A" ? "100000" : "000000" })).sort((a, b) => a.row < b.row ? -1 : 1) }, stage_files: [{ run_key: "synthetic-key-A", name: "synthetic.json", bytes: 10, sha256: ref(600) }],
    reference_summaries: [{ bean_origin: "synthetic-origin", roast_level: "synthetic-level", roast_count: 2, review_count: 2, avg_rating: "3", first_crack_temp_avg_c: null, first_crack_temp_sample_variance: null, drop_temp_avg_c: null, drop_temp_sample_variance: null, development_percent_avg: null, first_crack_time_avg_s: null, total_time_avg_s: null, key_patterns: [] }] };
  const bytes = new TextEncoder().encode(JSON.stringify(golden) + "\n"), result = derive(f);
  expect(result.bytes).toEqual(bytes); expect(result.verdict).toEqual({ verdict: "baseline_derived", baseline: hash(bytes) });
  // Freeze the digest independently after inspecting the literal record, never via production encoding.
  expect(hash(bytes)).toBe("7a9efc12cd20fe93334f9d51bc1694a384b9eca3529c97e5ea0d82f8baf8cc77"); expect(argv(f)).toHaveLength(30);
});
it("rebuilds summary/raw/presence profiles from retained rows and preserves exact private values", () => {
  const f = baselineFixture(); f.g.roasts[0].operator_notes = "synthetic café 😀\n"; f.g.roasts[0].operator_rating = null; f.g.roasts[2].summary_type = "OTHER"; f.g.telemetry[0].raw_state = "NULL"; f.g.telemetry[2].raw_state = "OTHER";
  const r = record(f); expect(r.retained_roasts[0]).toMatchObject({ operator_notes: "synthetic café 😀\n", operator_rating: null }); expect(r.profiles.map((p: { null_count: number; wrong_type_count: number }) => [p.null_count, p.wrong_type_count])).toEqual([[0, 1], [1, 1], [0, 0]]);
});

it("uses only required timestamp operands and distinguishes used malformed counterparts", () => {
  const f = single(); setPath(f, "A", 0, "malformed-unused-start"); setPath(f, "A", 1, "malformed-unused-charge");
  expect(record(f).reference_summaries[0].first_crack_temp_avg_c).toBeNull();
  setPath(f, "A", 2, "1970-01-01T00:00:10Z"); expect(derive(f)).toEqual(pending("unsupported_value"));
  f.g.telemetry = []; setPath(f, "A", 1, "1970-01-01T00:00:03Z"); setPath(f, "A", 3, "unused-drop-with-no-telemetry");
  expect(record(f).reference_summaries[0]).toMatchObject({ first_crack_temp_avg_c: null, drop_temp_avg_c: null, first_crack_time_avg_s: "7" });
  const drop = single(); setPath(drop, "A", 0, "1970-01-01T00:00:00Z"); setPath(drop, "A", 1, "unused-charge"); setPath(drop, "A", 3, "1970-01-01T00:00:01Z"); expect(record(drop).reference_summaries[0].drop_temp_avg_c).toBe("90");
  setPath(drop, "A", 0, "used-malformed-start"); expect(derive(drop)).toEqual(pending("unsupported_value"));
});
it("preserves unexpected programming errors instead of disguising them as unsupported input", () => {
  const f = ranked(["10"], ["90"]), spy = vi.spyOn(exact, "timestamp").mockImplementationOnce(() => { throw new Error("synthetic defect"); });
  try { expect(() => derive(f)).toThrow("synthetic defect"); } finally { spy.mockRestore(); }
});
it("covers all-null tied temperatures and SQL null grouping keys", () => {
  const f = ranked(["10", "10"], [null, null]); expect(record(f).reference_summaries[0].first_crack_temp_avg_c).toBeNull();
  Object.assign(f.g.roasts.find((r) => r.id === "A")!, { roast_level: null }); expect(record(f).reference_summaries[0].roast_count).toBe(0);
});
it("handles no retained artifacts, run key boundary lengths and exact empty relative names", () => {
  const f = baselineFixture(); f.g.artifacts[0].stage_path = "@app.roast_artifacts/synthetic-key-A/"; expect(derive(f)).toEqual(pending("artifact_path_unrecognised"));
  f.g.roasts[0].idempotency_key = "A".repeat(65); f.g.artifacts[0].stage_path = "@app.roast_artifacts/" + "A".repeat(65) + "/x"; expect(derive(f)).toEqual(pending("unsupported_run_key"));
  f.g.roasts[0].idempotency_key = "A/extra"; f.g.artifacts[0].stage_path = "@app.roast_artifacts/A/extra/x"; expect(derive(f)).toEqual(pending("artifact_path_unrecognised"));
  f.g.artifacts = []; f.g.stage_files = []; expect(record(f).stage_files).toEqual([]);
});
it("orders a non-null temperature before null when elapsed signed zero representations tie", () => { const f = ranked(["-0", "0"], [null, "90"], "1970-01-01T00:00:00Z"); expect(record(f).reference_summaries[0].first_crack_temp_avg_c).toBe("90"); });

it("rejects an exact matched nonrelative retained stage filename at B02 admission", () => {
  const f = baselineFixture(); f.g.artifacts[0].stage_path = "@app.roast_artifacts/synthetic-key-A//synthetic.json"; f.g.stage_files.find((s) => s.run_key === "synthetic-key-A")!.name = "/synthetic.json";
  expect(admission(refresh(f)).verdict.verdict).toBe("reconciliation_structurally_eligible");
  expect(derive(f)).toEqual(pending("artifact_path_unrecognised"));
});
it("preserves literal nested relative retained stage names without normalization", () => {
  const f = baselineFixture(); f.g.artifacts[0].stage_path = "@app.roast_artifacts/synthetic-key-A/nested/synthetic.json"; f.g.stage_files.find((s) => s.run_key === "synthetic-key-A")!.name = "nested/synthetic.json";
  expect(record(f).stage_files).toEqual([{ run_key: "synthetic-key-A", name: "nested/synthetic.json", bytes: 10, sha256: ref(600) }]);
});

it("derives exclusively from the copied frozen eleven verified bindings after caller mutation", () => {
  const f = baselineFixture(), caller = expected(f), verified = { ...caller };
  const input = reconcile(captureBytes(f), manifest, canonical(f.g), canonical(f.p), caller);
  expect(input.eligible).toBe(true); if (!input.eligible) throw new Error("synthetic fixture not eligible");
  expect(Object.isFrozen(input)).toBe(true); expect(Reflect.set(input, "bindings", { ...caller, cloud: "synthetic-replacement" })).toBe(false);
  expect(input.bindings).not.toBe(caller); expect(Object.isFrozen(input.bindings)).toBe(true); expect(input.bindings).toEqual(verified);
  const original = deriveBaseline(input);
  for (const key of Object.keys(caller) as (keyof typeof caller)[]) caller[key] = "synthetic-mutated-unverified";
  expect(Reflect.set(input.bindings, "cloud", "synthetic-replacement")).toBe(false);
  expect(input.bindings).toEqual(verified); expect(deriveBaseline(input)).toEqual(original);
  const r = JSON.parse(new TextDecoder().decode(original.bytes!));
  expect([r.cloud_commit, r.plan_commit, r.capture_cloud_commit, r.capture_plan_commit, r.source_db, r.backup, r.capture, r.manifest, r.attempt, r.graph, r.reconciliation]).toEqual([verified.cloud, verified.plan, verified.captureCloud, verified.capturePlan, verified.sourceDb, verified.backup, verified.capture, verified.manifest, verified.attempt, verified.graph, verified.reconciliation]);
  expect(original.verdict).toEqual({ verdict: "baseline_derived", baseline: "7a9efc12cd20fe93334f9d51bc1694a384b9eca3529c97e5ea0d82f8baf8cc77" });
});
it("preserves a permanent legacy null deletion sequence when captured S1 dominates the floor", () => {
  const f = baselineFixture(); f.p.tombstones = structuredClone(f.g.tombstones); f.p.revisions = structuredClone(f.g.revisions);
  const r = record(f); expect(r.captured_s1).toBe(9); expect(r.coordination_floor).toBe(9);
  expect(r.tombstones).toEqual([{ cloud_roast_id: null, idempotency_key: "synthetic-old-key", public_slug: "synthetic-old-slug", deletion_write_seq: null }]);
  expect(r.counts.cloud_roasts).toBe(3); expect(r.counts.cloud_roast_tombstones).toBe(1);
});
it("checks an invalid retained key before a missing exact retained file", () => {
  const f = baselineFixture(); f.g.roasts[0].idempotency_key = "bad--key"; f.g.artifacts[0].stage_path = "@app.roast_artifacts/bad--key/missing";
  f.g.stage_files = []; expect(derive(f)).toEqual(pending("unsupported_run_key"));
});
it("checks a missing retained file before a non-excluded unmatched file", () => {
  const f = baselineFixture(); f.g.stage_files = [{ run_key: "unknown-key", name: "unreferenced", bytes: 1, sha256: ref(999) }];
  expect(derive(f)).toEqual({ verdict: { verdict: "evidence_rejected", reason: "artifact_file_missing" } });
});
it("checks unmatched stage files before a used unsupported arithmetic operand", () => {
  const f = baselineFixture(); setPath(f, "A", 4, "1e400"); f.g.stage_files.push({ run_key: "unknown-key", name: "unreferenced", bytes: 1, sha256: ref(999) });
  expect(derive(f)).toEqual(pending("unmatched_stage_file"));
});
it("distinguishes explicit null from absence in presence while preserving null arithmetic", () => {
  const f = baselineFixture(); setPath(f, "A", 4, null);
  const present = record(f), row = hash(new TextEncoder().encode("roastpilot/c9-c4/roast-row/v1\nA"));
  expect(present.presence.rows.find((r: { row: string }) => r.row === row).present).toBe("100010"); expect(present.profiles[0].paths[4]).toEqual({ path: "development_time_percent", count: 1 }); expect(present.reference_summaries[0].development_percent_avg).toBeNull();
  f.g.roasts[0].paths[4].state = "absent"; const absent = record(f);
  expect(absent.presence.rows.find((r: { row: string }) => r.row === row).present).toBe("100000"); expect(absent.profiles[0].paths[4]).toEqual({ path: "development_time_percent", count: 0 }); expect(absent.reference_summaries[0].development_percent_avg).toBeNull();
});

it("S01 checks the specified witness", () => {
  const issued = admission(baselineFixture()), original = deriveBaseline(issued);
  expect(original.verdict).toEqual({ verdict: "baseline_derived", baseline: "7a9efc12cd20fe93334f9d51bc1694a384b9eca3529c97e5ea0d82f8baf8cc77" });
  for (const copy of [{ ...issued }, Object.freeze({ ...issued }), structuredClone(issued), Object.create(issued) as EligibleResult]) expect(deriveBaseline(copy)).toEqual({ verdict: { verdict: "evidence_rejected", reason: "binding_mismatch" } });
  expect(deriveBaseline(issued)).toEqual(original);
});
// S02: the entire owned parsed snapshot is frozen without freezing caller bytes.
it("S02 checks the specified witness", () => {
  const f = baselineFixture(), bytes = [captureBytes(f), manifest.slice(), canonical(f.g), canonical(f.p)], before = bytes.map((b) => b.slice()), caller = expected(f);
  const input = reconcile(bytes[0], bytes[1], bytes[2], bytes[3], caller); expect(input.eligible).toBe(true); if (!input.eligible) throw new Error("synthetic fixture not eligible");
  const original = deriveBaseline(input);
  const frozen = [input.graph, input.graph.roasts, input.graph.roasts[0], input.graph.roasts[0].paths, input.graph.roasts[0].paths[0], input.retained, input.excluded, input.expected_tombstones, input.expected_tombstones[0], input.graph.telemetry[0], input.graph.revisions[0], input.graph.stage_files[0]];
  expect(frozen.every(Object.isFrozen)).toBe(true);
  for (const [object, key, value] of [[input.graph.roasts[0], "operator_notes", "synthetic-tamper"], [input.graph.roasts[0].paths[0], "state", "string"], [input.graph.telemetry[0], "bean_temp_c", "999"], [input.graph.revisions[0], "accepted_write_seq", 999], [input.graph.stage_files[0], "sha256", ref(999)], [input.retained, "0", "B"], [input.excluded, "0", "A"], [input.expected_tombstones[0], "deletion_write_seq", 999]] as const) expect(Reflect.set(object, key, value)).toBe(false);
  expect(() => Reflect.apply(Array.prototype.push, input.retained, ["B"])).toThrow(TypeError);
  expect(deriveBaseline(input)).toEqual(original);
  expect(original.verdict).toEqual({ verdict: "baseline_derived", baseline: "7a9efc12cd20fe93334f9d51bc1694a384b9eca3529c97e5ea0d82f8baf8cc77" });
  expect(bytes).toEqual(before); expect(Object.isFrozen(caller)).toBe(false); expect(Object.isFrozen(f.g.roasts[0])).toBe(false);
  for (const b of bytes) b.fill(0); f.g.roasts[0].operator_notes = "caller can still mutate"; expect(deriveBaseline(input)).toEqual(original);
});
it("preserves the rejected predecessor verdict identity before issuer checks", () => {
  const f = baselineFixture(), e = expected(f); e.capture = ref(999); const input = reconcile(captureBytes(f), manifest, canonical(f.g), canonical(f.p), e);
  expect(deriveBaseline(input).verdict).toBe(input.verdict);
});
it("admits exactly 64-character artifact keys but never longer lookalikes or a different full component", () => {
  const f = baselineFixture(), key = "A".repeat(64); f.g.roasts[0].idempotency_key = key; f.g.artifacts[0].stage_path = "@app.roast_artifacts/" + key + "/nested/file"; const file = f.g.stage_files.find((s) => s.run_key === "synthetic-key-A")!; file.run_key = key; file.name = "nested/file";
  expect(record(f).stage_files).toEqual([{ run_key: key, name: "nested/file", bytes: 10, sha256: ref(600) }]);
  f.g.stage_files.push({ run_key: key + "B", name: "nested/file", bytes: 1, sha256: ref(999) }); expect(derive(f)).toEqual(pending("unmatched_stage_file")); f.g.stage_files.pop();
  f.g.artifacts[0].stage_path = "@app.roast_artifacts/" + key + "B/nested/file"; expect(derive(f)).toEqual(pending("artifact_path_unrecognised"));
});
it("retains opted-out telemetry and reviews in counts while binding independent rational and presence members", () => {
  const f = ranked(["10"], ["90"]); f.g.telemetry.push({ roast_id: "C", elapsed_s: "10", bean_temp_c: "999", raw_state: "OBJECT" }); f.g.reviews.find((r) => r.roast_id === "A")!.score = 2; f.g.reviews.push({ roast_id: "A", score: 3 }); f.g.reviews.find((r) => r.roast_id === "C")!.score = 5;
  setPath(f, "A", 4, "0.1"); setPath(f, "A", 5, "12"); setPath(f, "C", 2, "1970-01-01T00:00:10Z"); setPath(f, "C", 4, "999");
  const result = derive(f), r = JSON.parse(new TextDecoder().decode(result.bytes!));
  expect(r.counts).toEqual({ cloud_roasts: 2, roast_telemetry: 2, roast_artifacts: 1, tasting_reviews: 3, cloud_roast_tombstones: 3, cloud_roast_field_revisions: 6 });
  const summary = { bean_origin: "synthetic-origin", roast_level: "synthetic-level", roast_count: 1, review_count: 2, avg_rating: "5/2", first_crack_temp_avg_c: "90", first_crack_temp_sample_variance: null, drop_temp_avg_c: null, drop_temp_sample_variance: null, development_percent_avg: "3602879701896397/36028797018963968", first_crack_time_avg_s: "7", total_time_avg_s: "12", key_patterns: [] };
  expect(r.reference_summaries).toEqual([summary]);
  const present = ["A", "C"].map((id) => ({ row: hash(new TextEncoder().encode("roastpilot/c9-c4/roast-row/v1\n" + id)), present: id === "A" ? "111011" : "001010" })).sort((a, b) => a.row < b.row ? -1 : 1);
  expect(r.presence.rows).toEqual(present);
  const text = new TextDecoder().decode(result.bytes!); expect(text).toContain('"reference_summaries":[' + JSON.stringify(summary) + ']'); expect(text).toContain('"presence":{"rows":' + JSON.stringify(present) + '}');
});


describe("AC8 synthetic v2 six-path consumers (offline only)", () => {
  const k5 = ["first_crack_at_utc", "beans_added_at_utc", "beans_dropped_at_utc", "total_roast_seconds", "development_time_percent"];
  const observed = {
    curated_version: 2, unavailable: [] as string[], started_at_utc: "1970-01-01T00:00:00Z",
    beans_added_at_utc: "1970-01-01T00:00:03Z", first_crack_at_utc: "1970-01-01T00:00:10Z",
    beans_dropped_at_utc: "1970-01-01T00:00:11Z", total_roast_seconds: 20, development_time_percent: 10,
  };
  function source(unavailable: string[] = []): Record<string, unknown> {
    const summary: Record<string, unknown> = { ...observed, unavailable };
    for (const key of unavailable) delete summary[key];
    return summary;
  }
  function captureSource(f: Fixture, id: string, summary: Record<string, unknown>) {
    // K5 and baseline use different orders: map by name. Version and marker
    // fields remain in the synthetic source, outside protected evidence.
    const roast = f.g.roasts.find((r) => r.id === id)!;
    roast.paths = roast.paths.map(({ path }) => {
      const value = summary[path];
      return { path, state: !Object.hasOwn(summary, path) ? "absent" : value === null ? "null" : typeof value,
        text: value === undefined || value === null ? null : String(value) };
    });
  }
  function group(unavailableA: string[] = [], unavailableC: string[] = k5): Fixture {
    const f = baselineFixture();
    captureSource(f, "A", source(unavailableA)); captureSource(f, "C", source(unavailableC));
    f.g.telemetry = ["A", "C"].flatMap((roast_id) => [
      { roast_id, elapsed_s: "9", bean_temp_c: "90", raw_state: "OBJECT" },
      { roast_id, elapsed_s: "11", bean_temp_c: "110", raw_state: "OBJECT" },
    ]);
    f.g.reviews = [{ roast_id: "A", score: 1 }, { roast_id: "A", score: 3 }, { roast_id: "C", score: 5 }];
    return f;
  }
  const noSamples = {
    first_crack_temp_avg_c: null, first_crack_temp_sample_variance: null, drop_temp_avg_c: null,
    drop_temp_sample_variance: null, development_percent_avg: null, first_crack_time_avg_s: null, total_time_avg_s: null,
  };
  it("A-1 mixed availability counts every roast/review and keeps review weighting distinct from process samples", () => {
    const result = record(group());
    expect(result.counts).toMatchObject({ cloud_roasts: 2, tasting_reviews: 3, roast_telemetry: 4 });
    expect(result.reference_summaries).toEqual([{
      bean_origin: "synthetic-origin", roast_level: "synthetic-level", roast_count: 2, review_count: 3, avg_rating: "3",
      first_crack_temp_avg_c: "90", first_crack_temp_sample_variance: null, drop_temp_avg_c: "110",
      drop_temp_sample_variance: null, development_percent_avg: "10", first_crack_time_avg_s: "7", total_time_avg_s: "20", key_patterns: [],
    }]);
  });
  it("A-1 all unavailable keeps non-zero roast and review counts with null numeric aggregates", () => {
    const f = group(k5, k5), result = record(f);
    expect(f.g.roasts.filter((r) => r.id !== "B").every((r) => r.paths.slice(1).every((p) => p.state === "absent"))).toBe(true);
    expect(result.counts).toMatchObject({ cloud_roasts: 2, tasting_reviews: 3 });
    expect(result.reference_summaries[0]).toEqual({ bean_origin: "synthetic-origin", roast_level: "synthetic-level",
      roast_count: 2, review_count: 3, avg_rating: "3", ...noSamples, key_patterns: [] });
  });
  it("A-1 an observed event tie picks lower elapsed while an absent event contributes no temperature", () => {
    const f = group(["beans_dropped_at_utc"], k5); f.g.telemetry.reverse();
    expect(record(f).reference_summaries[0]).toMatchObject({ first_crack_temp_avg_c: "90", first_crack_time_avg_s: "7", drop_temp_avg_c: null });
  });
  it("A-1 consent withdrawal excludes the roast and all its reviews from learning aggregates", () => {
    const f = group(); f.g.roasts.find((r) => r.id === "A")!.contributed_to_learning = false;
    const result = record(f);
    // Retained storage counts remain independent of learning consent.
    expect(result.counts).toMatchObject({ cloud_roasts: 2, tasting_reviews: 3 });
    expect(result.reference_summaries[0]).toMatchObject({ roast_count: 1, review_count: 1, avg_rating: "5", ...noSamples });
  });
  it("A-1 an empty contributing group keeps its grouping key with zero counts and null aggregates", () => {
    const f = group(); for (const roast of f.g.roasts) roast.contributed_to_learning = false;
    expect(record(f).reference_summaries).toEqual([{ bean_origin: "synthetic-origin", roast_level: "synthetic-level",
      roast_count: 0, review_count: 0, avg_rating: null, ...noSamples, key_patterns: [] }]);
  });
  it("A-1 a one-sample group preserves existing null sample variance rendering", () => {
    const f = group(); f.g.roasts.find((r) => r.id === "C")!.contributed_to_learning = false;
    expect(record(f).reference_summaries[0]).toMatchObject({ roast_count: 1, review_count: 2, avg_rating: "2",
      first_crack_temp_avg_c: "90", first_crack_temp_sample_variance: null, drop_temp_avg_c: "110", drop_temp_sample_variance: null });
  });
  it("A-2 six-path capture observes v2 absence versus JSON null; it does not verify extra fields", () => {
    const f = group(), summary = source(["first_crack_at_utc", "development_time_percent"]);
    expect(summary).toMatchObject({ curated_version: 2, unavailable: ["first_crack_at_utc", "development_time_percent"] });
    captureSource(f, "A", summary); refresh(f);
    // This six-path check does not verify extra fields, version or declaration
    // grammar. It proves only existing path presence/counts, not SQL runtime.
    expect(f.g.roasts[0].paths).toEqual([
      { path: "started_at_utc", state: "string", text: observed.started_at_utc },
      { path: "beans_added_at_utc", state: "string", text: observed.beans_added_at_utc },
      { path: "first_crack_at_utc", state: "absent", text: null },
      { path: "beans_dropped_at_utc", state: "string", text: observed.beans_dropped_at_utc },
      { path: "development_time_percent", state: "absent", text: null },
      { path: "total_roast_seconds", state: "number", text: "20" },
    ]);
    const row = hash(new TextEncoder().encode("roastpilot/c9-c4/roast-row/v1\nA"));
    const check = (presence: string, counts: number[]) => {
      const bytes = captureBytes(f);
      expect(verifyCaptureEvidence(bytes, { cloud: f.u.cloud_commit, plan: f.u.plan_commit, sourceDb: f.u.source_db,
        backup: f.u.backup, manifest: f.u.manifest })).toEqual({ verdict: "evidence_structurally_complete", capture: hash(bytes) });
      expect(f.u.presence.rows.find((r) => r.row === row)!.present).toBe(presence);
      expect(f.u.profiles[0].paths.map((p) => p.count)).toEqual(counts);
      expect(new TextDecoder().decode(bytes)).not.toMatch(/curated_version|unavailable/);
      expect(admission(f).eligible).toBe(true);
    };
    check("110101", [2, 2, 0, 1, 0, 1]);
    captureSource(f, "A", { ...summary, first_crack_at_utc: null }); refresh(f);
    expect(f.g.roasts[0].paths[2]).toEqual({ path: "first_crack_at_utc", state: "null", text: null });
    check("111101", [2, 2, 1, 1, 0, 1]);
    expect(record(f).reference_summaries[0].first_crack_temp_avg_c).toBeNull();
  });
  it("A-3 recompute SQL keeps its existing missing-path consumer without version or marker tokens", () => {
    const sql = readFileSync(new URL("../snowflake/migrations/R__proc_recompute_summary.sql", import.meta.url), "utf8");
    expect(sql).not.toMatch(/curated_version|unavailable/i);
  });
});
