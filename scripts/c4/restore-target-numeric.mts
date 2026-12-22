/** Pure post-restore numeric verification; no verdict grants live authority. */
import { z } from "zod";
import { sha256Hex } from "./capture-evidence.mts";
import { baselineBytes } from "./restore-baseline.mts";
import { add, binary64, compare, mul, rational, type Rational } from "./restore-baseline-exact.mts";
import { decode, integer, ref, text } from "./restore-graph.mts";
import { verifyTargetContinuity, type TargetContinuityInputs, type TargetContinuityExpected, type TargetContinuityResult } from "./restore-target-continuity.mts";
const metrics = ["avg_rating", "first_crack_temp_avg_c", "first_crack_temp_stddev_c", "drop_temp_avg_c", "drop_temp_stddev_c", "development_percent_avg", "first_crack_time_avg_s", "total_time_avg_s"] as const;
const token = text.refine(s => s === "-0" || (Number.isFinite(Number(s)) && String(Number(s)) === s));
const row = z.strictObject({
  bean_origin: text, roast_level: text, roast_count: integer, review_count: integer,
  avg_rating: token.nullable(), first_crack_temp_avg_c: token.nullable(), first_crack_temp_stddev_c: token.nullable(),
  drop_temp_avg_c: token.nullable(), drop_temp_stddev_c: token.nullable(), development_percent_avg: token.nullable(),
  first_crack_time_avg_s: token.nullable(), total_time_avg_s: token.nullable(),
});
const recordSchema = z.strictObject({
  evidence: z.literal("roastpilot/c9-c4/restore-target-numeric"), version: z.literal(1), phase: z.literal("post_restore"),
  attempt: ref, target_db: text, baseline: ref, preflight: ref, continuity: ref, session: ref, transaction: ref.nullable(),
  observations: z.strictObject({ reference_summaries: z.strictObject({ query: ref, status: z.enum(["observed", "unobserved", "failed", "indeterminate"]), value: z.array(row).nullable() }) }),
});
const independent = z.strictObject({ numericDigest: ref, query: ref });
export type TargetNumericExpected = Readonly<z.infer<typeof independent>>;
type NumericReason = "numeric_pending" | "phase_conflict" | "numeric_missing" | "independent_binding_mismatch" | "schema" | "not_canonical" | "numeric_digest_mismatch" | "binding_mismatch" | "query_reuse" | "observation_incomplete" | "observation_contradiction" | "group_mismatch" | "counts_mismatch" | "numeric_mismatch" | "numeric_matched";
export type TargetNumericResult = Readonly<Omit<TargetContinuityResult, "check" | "reason" | "outcome"> & {
  check: TargetContinuityResult["check"] | "numeric";
  reason: TargetContinuityResult["reason"] | NumericReason;
  outcome: TargetContinuityResult["outcome"] | "target_numeric_matched";
}>;
type BaselineRow = Record<string, string | number | null>;
const key = (r: { bean_origin: unknown; roast_level: unknown }) => JSON.stringify([r.bean_origin, r.roast_level]);
const half = rational(BigInt(1), BigInt(2)), zero = rational(BigInt(0));
function bits(n: number): bigint {
  const v = new DataView(new ArrayBuffer(8)); v.setFloat64(0, n); return v.getBigUint64(0);
}
function fromBits(n: bigint): number {
  const v = new DataView(new ArrayBuffer(8)); v.setBigUint64(0, n); return v.getFloat64(0);
}
function neighbour(n: number, up: boolean): Rational {
  if (n === 0) return binary64(up ? Number.MIN_VALUE : -Number.MIN_VALUE);
  const next = fromBits(bits(n) + ((n > 0) === up ? BigInt(1) : -BigInt(1)));
  // The virtual neighbour at the finite limit is exactly +/- 2^1024.
  return Number.isFinite(next) ? binary64(next) : rational((up ? BigInt(1) : -BigInt(1)) << BigInt(1024));
}
function parseExact(s: string): Rational {
  const [n, d = "1"] = s.split("/"); return rational(BigInt(n), BigInt(d));
}
function matches(observed: string | null, expected: string | number | null, square: boolean): boolean {
  if (observed === null || expected === null) return observed === expected;
  const n = Number(observed), exact = parseExact(String(expected));
  if (square && n < 0) return false;
  const center = binary64(n);
  let lower = mul(add(neighbour(n, false), center), half);
  let upper = mul(add(neighbour(n, true), center), half);
  if (square) {
    lower = n === 0 ? zero : mul(lower, lower);
    upper = mul(upper, upper);
  }
  const lo = compare(exact, lower), hi = compare(exact, upper), even = (bits(n) & BigInt(1)) === BigInt(0);
  return (lo > 0 || (lo === 0 && even)) && (hi < 0 || (hi === 0 && even));
}
// Clone ordinary records once, then detach every byte view (including shared buffers).
function snapshot(inputs: TargetContinuityInputs): TargetContinuityInputs {
  const value = structuredClone(inputs);
  return {
    capture: Uint8Array.from(value.capture), manifest: Uint8Array.from(value.manifest),
    graph: Uint8Array.from(value.graph), reconciliation: Uint8Array.from(value.reconciliation),
    baseline: Uint8Array.from(value.baseline), preflight: Uint8Array.from(value.preflight), continuity: Uint8Array.from(value.continuity),
    observations: value.observations.map(s => ({ state: s.state === null ? null : Uint8Array.from(s.state), supplement: s.supplement === null ? null : Uint8Array.from(s.supplement) })),
  };
}
const snapshotFailure: TargetContinuityResult = {
  phase: "preflight", check: "continuity", outcome: "evidence_rejected", reason: "upstream_rejected",
  responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true,
  outstanding: ["original_and_current_source", "stable_history_through_put_and_commit", "target_and_role", "same_name_dr_approval", "actual_phase_timing", "uninterrupted_write_session_and_transaction", "commit_success_and_linkage", "read_only_verification", "disconnected_writers", "complete_listings", "artifact_row_path_mapping_and_checksum_acquisition", "additional_variant_scope", "thirty_day_observation_clock", "summary_arithmetic", "numeric_3_5", "live_qualification"],
};
/** Compare independently bound numeric evidence only after verifying the original chain. */
export function verifyTargetNumeric(inputs: TargetContinuityInputs, expected: TargetContinuityExpected, numeric: Uint8Array | null, numericExpected: TargetNumericExpected | null): TargetNumericResult {
  try { inputs = snapshot(inputs); expected = structuredClone(expected); }
  catch { return { ...snapshotFailure, outstanding: [...snapshotFailure.outstanding] }; }
  const upstream = verifyTargetContinuity(inputs, expected);
  try {
    const finish = (reason: NumericReason, outcome: TargetNumericResult["outcome"] = "evidence_rejected"): TargetNumericResult => ({
      ...upstream, check: "numeric", reason, outcome,
      responsibility: reason === "numeric_matched" ? upstream.responsibility : "isolate_target", stageResidual: true, keepWritersDisconnected: true,
      outstanding: reason === "numeric_matched" ? upstream.outstanding.filter(c => c !== "numeric_3_5") : upstream.outstanding,
    });
    if (expected.lastPhase !== "post_restore" && (numeric !== null || numericExpected !== null)) return upstream.outcome === "target_continuity_structurally_matched" ? finish("phase_conflict") : { ...upstream, responsibility: "isolate_target", stageResidual: true };
    if (upstream.outcome !== "target_continuity_structurally_matched") return upstream;
    if (upstream.phase !== "post_restore") return { ...upstream, outcome: "evidence_incomplete", reason: "numeric_pending" };
    if (numeric === null) return finish("numeric_missing", "evidence_incomplete");
    const numericBytes = Uint8Array.from(numeric);
    const binding = independent.safeParse(structuredClone(numericExpected));
    if (!binding.success) return finish("independent_binding_mismatch");
    const parsed = recordSchema.safeParse(decode(numericBytes));
    if (!parsed.success) return finish("schema");
    const record = parsed.data, encoded = baselineBytes(record);
    if (encoded.length !== numericBytes.length || !encoded.every((byte, i) => byte === numericBytes[i])) return finish("not_canonical");
    if (sha256Hex(numericBytes) !== binding.data.numericDigest) return finish("numeric_digest_mismatch");
    if ([[record.attempt, expected.preflight.attempt], [record.target_db, expected.preflight.target_db],
      [record.baseline, expected.baselineDigest], [record.preflight, expected.preflightDigest], [record.continuity, expected.continuityDigest],
      [record.session, expected.readSession], [record.transaction, expected.readTransaction],
      [record.observations.reference_summaries.query, binding.data.query]].some(([a, b]) => a !== b)) return finish("binding_mismatch");
    const observation = record.observations.reference_summaries;
    const prior = [inputs.preflight, ...inputs.observations.flatMap(s => [s.state, s.supplement]).filter(b => b !== null)];
    const queries = prior.flatMap(bytes => Object.values((decode(bytes) as { observations: Record<string, { query: string }> }).observations).map(o => o.query));
    queries.push(...[inputs.capture, inputs.reconciliation].flatMap(bytes => (decode(bytes) as { statements: { query: string }[] }).statements.map(s => s.query)));
    if (queries.includes(observation.query) || observation.query === expected.commitQuery) return finish("query_reuse");
    if ((observation.status === "observed") !== (observation.value !== null)) return finish("observation_contradiction");
    if (observation.value === null) return finish("observation_incomplete", "evidence_incomplete");
    const baseline = (decode(inputs.baseline) as { reference_summaries: (BaselineRow & { bean_origin: string; roast_level: string })[] }).reference_summaries;
    const actual = new Map(observation.value.map(r => [key(r), r]));
    const protectedRows = new Map(baseline.map(r => [key(r), r]));
    if (actual.size !== observation.value.length || protectedRows.size !== baseline.length || actual.size !== protectedRows.size || [...protectedRows.keys()].some(k => !actual.has(k))) return finish("group_mismatch");
    for (const [k, b] of protectedRows) {
      const a = actual.get(k)!;
      if (a.roast_count !== b.roast_count || a.review_count !== b.review_count) return finish("counts_mismatch");
      for (const metric of metrics) {
        const square = metric.endsWith("_stddev_c");
        const baselineKey = square ? metric.replace("_stddev_c", "_sample_variance") : metric;
        if (!matches(a[metric], b[baselineKey], square)) return finish("numeric_mismatch");
      }
    }
    return finish("numeric_matched", "target_numeric_matched");
  } catch { return { ...upstream, check: "numeric", reason: "schema", outcome: "evidence_rejected", responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true }; }
}
