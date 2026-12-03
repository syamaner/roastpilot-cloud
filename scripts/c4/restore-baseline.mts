/** Protected pure baseline derivation, downstream of unchanged reconciliation. */
import { sha256Hex } from "./capture-evidence.mts";
import { digestText, type Graph } from "./restore-graph.mts";
import { isIssuedEligibility, type DeepReadonly, type ProtectedResult, type Verdict } from "./restore-reconciliation.mts";
import { absolute, binary64, compare, decimalFloat, mean, milliseconds, rational, render, sub, timestamp, UnsupportedValue, variance, type Rational } from "./restore-baseline-exact.mts";
export type BaselineVerdict = Exclude<Verdict, { verdict: "reconciliation_structurally_eligible" }> | { verdict: "baseline_derived"; baseline: string };
export type BaselineResult = { verdict: BaselineVerdict; bytes?: Uint8Array };
const pending = (reason: string): BaselineResult => ({ verdict: { verdict: "evidence_incomplete", reason } });
const rejected = (reason: string): BaselineResult => ({ verdict: { verdict: "evidence_rejected", reason } });
type Roast = DeepReadonly<Graph["roasts"][number]>;
type Path = Roast["paths"][number];
const nullable = (p: Path) => p.state === "absent" || p.state === "null";
function time(p: Path): bigint | null {
  if (nullable(p)) return null;
  if (p.state !== "string") throw new UnsupportedValue();
  return timestamp(p.text!);
}
function numeric(p: Path): Rational | null {
  if (nullable(p)) return null;
  if (p.state !== "number") throw new UnsupportedValue();
  return decimalFloat(p.text!);
}
function seconds(start: bigint | null, end: bigint | null): Rational | null {
  return start === null || end === null ? null : rational(milliseconds(start, end), BigInt(1000));
}
function temperature(rows: DeepReadonly<Graph["telemetry"]>, start: bigint | null, event: bigint | null): { value: Rational | null; sensitive: boolean } {
  if (event === null) return { value: null, sensitive: false }; // B11
  const offset = seconds(start, event);
  const samples = rows.map((r) => ({ elapsed: binary64(Number(r.elapsed_s)), temp: r.bean_temp_c === null ? null : binary64(Number(r.bean_temp_c)), native: Number(r.elapsed_s) }));
  const rank = (modelled: boolean) => samples.slice().sort((a, b) => {
    const distance = offset === null ? 0 : modelled ? compare(binary64(Math.abs(a.native - Number(offset[0]) / Number(offset[1]))), binary64(Math.abs(b.native - Number(offset[0]) / Number(offset[1])))) : compare(absolute(sub(a.elapsed, offset)), absolute(sub(b.elapsed, offset)));
    if (distance !== 0) return distance;
    const elapsed = compare(a.elapsed, b.elapsed); // B14
    if (elapsed !== 0) return elapsed;
    return a.temp === null ? Number(b.temp !== null) : b.temp === null ? -1 : compare(a.temp, b.temp); // B15
  })[0]?.temp ?? null;
  const exact = rank(false), modelled = rank(true);
  return { value: exact, sensitive: render(exact) !== render(modelled) };
}
/** Compact canonical UTF-8 record; profiles and their six paths retain order. */
export function baselineBytes(value: unknown): Uint8Array {
  const walk = (v: unknown, key: string): unknown => {
    if (Array.isArray(v)) {
      const xs = v.map((x) => walk(x, ""));
      return key === "profiles" || key === "paths" ? xs : xs.sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : Number(JSON.stringify(a) !== JSON.stringify(b)));
    }
    return v !== null && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)])) : v;
  };
  return new TextEncoder().encode(JSON.stringify(walk(value, "")) + "\n");
}
/** Derive only from the protected eligible result; never re-read source or target. */
export function deriveBaseline(input: ProtectedResult): BaselineResult {
  if (!input.eligible) return { verdict: input.verdict }; // B01
  if (!isIssuedEligibility(input)) return rejected("binding_mismatch"); // S01
  const e = input.bindings;
  const g = input.graph, ids = new Set(input.retained), roasts = g.roasts.filter((r) => ids.has(r.id));
  const telemetry = g.telemetry.filter((r) => ids.has(r.roast_id)), artifacts = g.artifacts.filter((r) => ids.has(r.roast_id)), reviews = g.reviews.filter((r) => ids.has(r.roast_id));
  const revisions = g.revisions.filter((r) => ids.has(r.cloud_roast_id)), tombstones = input.expected_tombstones;
  const parents = new Map(roasts.map((r) => [r.id, r]));
  const references = artifacts.map((a) => {
    const key = parents.get(a.roast_id)!.idempotency_key, prefix = "@app.roast_artifacts/" + key + "/";
    const name = a.stage_path.slice(prefix.length);
    return { key, name, recognised: a.stage_path.startsWith(prefix) && name.length > 0 && !name.startsWith("/") && !key.includes("/") };
  });
  if (references.some((r) => !r.recognised)) return pending("artifact_path_unrecognised"); // B02
  if (references.some((r) => r.key.length > 64 || !/^[0-9A-Za-z_]+(?:-[0-9A-Za-z_]+)*$/.test(r.key))) return pending("unsupported_run_key"); // B03
  const identity = (key: string, name: string) => JSON.stringify([key, name]);
  const files = new Map(g.stage_files.map((f) => [identity(f.run_key, f.name), f]));
  if (references.some((r) => !files.has(identity(r.key, r.name)))) return rejected("artifact_file_missing"); // B04
  const selected = new Set(references.map((r) => identity(r.key, r.name)));
  const excludedKeys = new Set([...g.roasts.filter((r) => input.excluded.includes(r.id)).map((r) => r.idempotency_key), ...tombstones.map((t) => t.idempotency_key)]);
  const excludedFile = (key: string) => excludedKeys.has(key); // B06
  if (g.stage_files.some((f) => !excludedFile(f.run_key) && !selected.has(identity(f.run_key, f.name)))) return pending("unmatched_stage_file"); // B05
  const children = new Map(roasts.map((r) => [r.id, [] as DeepReadonly<Graph["telemetry"][number]>[]]));
  for (const row of telemetry) children.get(row.roast_id)!.push(row);
  const groups = new Map<string, Roast[]>();
  for (const r of roasts) if (r.bean_origin !== null && r.roast_level !== null) { // B10
    const key = JSON.stringify([r.bean_origin, r.roast_level]); groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  let unsupported = false, sensitive = false;
  const summaries = [...groups.values()].map((group) => {
    const contributing = group.filter((r) => r.contributed_to_learning); // B09
    const contributingIds = new Set(contributing.map((r) => r.id)), scores = reviews.filter((r) => contributingIds.has(r.roast_id)).map((r) => rational(BigInt(r.score)));
    const fc: (Rational | null)[] = [], drop: (Rational | null)[] = [], dev: (Rational | null)[] = [], fcTime: (Rational | null)[] = [], total: (Rational | null)[] = [];
    for (const r of contributing) {
      try {
        const rows = children.get(r.id)!, event = time(r.paths[2]), end = rows.length === 0 ? null : time(r.paths[3]);
        const start = rows.length > 0 && (event !== null || end !== null) ? time(r.paths[0]) : null;
        const charge = event === null ? null : time(r.paths[1]);
        const f = temperature(rows, start, event), d = temperature(rows, start, end); // B12
        fc.push(f.value); drop.push(d.value); sensitive ||= f.sensitive || d.sensitive;
        fcTime.push(seconds(charge, event)); // B13
        dev.push(numeric(r.paths[4])); total.push(numeric(r.paths[5]));
      } catch (error) { if (!(error instanceof UnsupportedValue)) throw error; unsupported = true; }
    }
    return { bean_origin: group[0].bean_origin, roast_level: group[0].roast_level, roast_count: contributing.length, review_count: scores.length, avg_rating: render(mean(scores)), first_crack_temp_avg_c: render(mean(fc)), first_crack_temp_sample_variance: render(variance(fc)), drop_temp_avg_c: render(mean(drop)), drop_temp_sample_variance: render(variance(drop)), development_percent_avg: render(mean(dev)), first_crack_time_avg_s: render(mean(fcTime)), total_time_avg_s: render(mean(total)), key_patterns: [] };
  });
  if (unsupported) return pending("unsupported_value"); // B07
  if (sensitive) return pending("rounding_sensitive_selection"); // B08
  const counts = { cloud_roasts: roasts.length, roast_telemetry: telemetry.length, roast_artifacts: artifacts.length, tasting_reviews: reviews.length, cloud_roast_tombstones: tombstones.length, cloud_roast_field_revisions: revisions.length }; // B19
  const profile = (target: string, table: string, rows: number, nulls: number, wrong: number, paths: { path: string; count: number }[]) => ({ target, table, output_rows: 1, rows_covered: rows, null_count: nulls, wrong_type_count: wrong, paths });
  const pathNames = ["started_at_utc", "beans_added_at_utc", "first_crack_at_utc", "beans_dropped_at_utc", "development_time_percent", "total_roast_seconds"];
  const floor = tombstones.reduce((seq, t) => Math.max(seq, t.deletion_write_seq ?? 0), revisions.reduce((seq, r) => Math.max(seq, r.accepted_write_seq), input.captured_s1)); // B20
  const bytes = baselineBytes({ evidence: "roastpilot/c9-c4/restore-baseline", version: 1, cloud_commit: e.cloud, plan_commit: e.plan, capture_cloud_commit: e.captureCloud, capture_plan_commit: e.capturePlan, source_db: e.sourceDb, backup: e.backup, capture: e.capture, manifest: e.manifest, attempt: e.attempt, graph: e.graph, reconciliation: e.reconciliation, captured_s1: input.captured_s1, coordination_floor: floor,
    retained_roasts: roasts.map(({ id, idempotency_key, public_slug, operator_rating, operator_notes, contributed_to_learning }) => ({ id, idempotency_key, public_slug, operator_rating, operator_notes, contributed_to_learning })), tombstones, revisions, counts,
    profiles: [profile("summary", "cloud_roasts", roasts.length, 0, roasts.filter((r) => r.summary_type === "OTHER").length, pathNames.map((path, i) => ({ path, count: roasts.filter((r) => r.paths[i].state !== "absent").length }))), profile("raw", "roast_telemetry", telemetry.length, telemetry.filter((r) => r.raw_state === "NULL").length, telemetry.filter((r) => r.raw_state === "OTHER").length, []), profile("key_patterns", "reference_roast_summaries", summaries.length, 0, 0, [])],
    presence: { rows: roasts.map((r) => ({ row: digestText("roastpilot/c9-c4/roast-row/v1\n" + r.id), present: r.paths.map((p) => p.state !== "absent" ? "1" : "0").join("") })) }, stage_files: g.stage_files.filter((f) => selected.has(identity(f.run_key, f.name))), reference_summaries: summaries });
  return { verdict: { verdict: "baseline_derived", baseline: sha256Hex(bytes) }, bytes };
}
