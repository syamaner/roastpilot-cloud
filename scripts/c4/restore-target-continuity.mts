/** Pure ordered restore evidence composition; structural matches never authorise recovery. */
import { z } from "zod";
import { sha256Hex } from "./capture-evidence.mts";
import { baselineBytes, deriveBaseline } from "./restore-baseline.mts";
import { canonical as stateBytes, decode, integer, ref, text } from "./restore-graph.mts";
import { reconcile, type Expected as ReconciliationExpected } from "./restore-reconciliation.mts";
import { verifyTargetPreflight, type TargetPreflightExpected } from "./restore-target-preflight.mts";
import { verifyTargetState } from "./restore-target-state.mts";
import { verifyTargetSupplement } from "./restore-target-supplement.mts";

const phases = ["preflight", "pre_put", "post_put", "pre_commit", "post_restore"] as const;
const phaseSchema = z.enum(phases);
const extentSchema = z.enum(["before_copy", "open_before_put", "put_possible", "unknown"]);
const commitStatusSchema = z.enum(["not_attempted", "committed", "unknown"]);
const commit = z.strictObject({ query: ref, session: ref, transaction: ref }); // K103
const checkpoint = z.strictObject({ // K102
  ordinal: integer.min(1).max(5), // K104
  phase: phaseSchema, session: ref, transaction: ref.nullable(),
  state: ref.nullable(), supplement: ref.nullable(), commit: commit.nullable(), read_only: z.boolean(),
});
const continuity = z.strictObject({ // K101
  evidence: z.literal("roastpilot/c9-c4/restore-target-continuity"), version: z.literal(1), // K99 K100
  attempt: ref, target_db: text.regex(/^[A-Z_][A-Z0-9_$]*$/),
  reconciliation: ref, baseline: ref, preflight: ref, phases: z.array(checkpoint),
});
const independent = z.strictObject({
  continuityDigest: ref, lastPhase: phaseSchema, executionExtent: extentSchema, commitStatus: commitStatusSchema,
  commitQuery: ref.nullable(), readSession: ref.nullable(), readTransaction: ref.nullable(),
});
export type ContinuityPhase = typeof phases[number];
export type TargetContinuityExpected = Readonly<z.infer<typeof independent> & {
  preflight: TargetPreflightExpected; reconciliation: Readonly<ReconciliationExpected>;
  baselineDigest: string; preflightDigest: string;
}>;
export type TargetContinuityInputs = Readonly<{
  capture: Uint8Array; manifest: Uint8Array; graph: Uint8Array; reconciliation: Uint8Array;
  baseline: Uint8Array; preflight: Uint8Array; continuity: Uint8Array;
  observations: readonly Readonly<{ state: Uint8Array | null; supplement: Uint8Array | null }>[];
}>;
const upstreamReasons = [
  "ambiguous_identity",
  "artifact_file_missing",
  "artifact_path_unrecognised",
  "baseline_bytes_mismatch",
  "baseline_digest_mismatch",
  "baseline_invalid",
  "binding_mismatch",
  "capture_mismatch",
  "capture_unverified",
  "captured_file_inventory",
  "captured_integrity",
  "captured_revision_scope",
  "changed_revision",
  "coordination_below_floor",
  "coordination_invalid",
  "counts_mismatch",
  "duplicate_revision_identity",
  "duplicate_roast_identity",
  "duplicate_tombstone_identity",
  "independent_binding_mismatch",
  "newer_acknowledgement",
  "nonempty_stage",
  "nonempty_table",
  "not_canonical",
  "observation_binding",
  "observation_contradiction",
  "observation_incomplete",
  "observation_rejected",
  "orphans_nonzero",
  "phase_binding_mismatch",
  "preflight_digest_mismatch",
  "presence_duplicate",
  "presence_mismatch",
  "profile_mismatch",
  "profile_nonzero",
  "profile_zero_conflict",
  "quality_nonzero",
  "retained_roasts_mismatch",
  "revisions_mismatch",
  "rounding_sensitive_selection",
  "same_name_authority",
  "schema",
  "source_discontinuity",
  "source_integrity",
  "source_only_identity",
  "source_unobserved",
  "stage_count_mismatch",
  "stage_duplicate",
  "stage_facts_mismatch",
  "stage_missing",
  "stage_tombstoned",
  "stage_unexpected",
  "stale_ip_hashes_nonzero",
  "tombstones_mismatch",
  "unmatched_stage_file",
  "unsupported_run_key",
  "unsupported_value",
  "variant_scope_incomplete",
  "wrong_context",
  "wrong_coordination",
] as const;
const reasonSchema = z.enum(upstreamReasons);
type LocalReason = "schema" | "not_canonical" | "continuity_digest_mismatch" | "independent_binding_mismatch" | "binding_mismatch" | "phase_order" | "observation_slots" | "observation_missing" | "observation_forbidden" | "observation_digest_mismatch" | "session_mismatch" | "transaction_mismatch" | "commit_status_mismatch" | "execution_extent_mismatch" | "commit_binding_mismatch" | "read_binding_mismatch" | "query_reuse" | "upstream_rejected" | "upstream_incomplete" | "upstream_stopped" | "numeric_and_operator_corroboration_required";
type Reason = LocalReason | typeof upstreamReasons[number];
// A new inherited reason must be added to the closed redacted channel.
type InheritedFailure = Extract<ReturnType<typeof verifyTargetPreflight> | ReturnType<typeof verifyTargetState> | ReturnType<typeof verifyTargetSupplement>, { reason: string }>;
type LiteralReasons<T> = T extends { reason: infer R extends string } ? string extends R ? never : R : never;
const inheritedReasonParity: Exclude<LiteralReasons<InheritedFailure>, typeof upstreamReasons[number]> extends never ? true : never = true;
void inheritedReasonParity;
type Outcome = "evidence_rejected" | "evidence_incomplete" | "reconciliation_stopped" | "target_continuity_structurally_matched";
type Check = "continuity" | "preflight" | "baseline" | "state" | "supplement";
type Responsibility = "stop_before_copy" | "rollback_rows" | "isolate_target" | "keep_writers_disconnected";
const corroborations = Object.freeze([ // K110
  "original_and_current_source", "stable_history_through_put_and_commit", "target_and_role", "same_name_dr_approval",
  "actual_phase_timing", "uninterrupted_write_session_and_transaction", "commit_success_and_linkage", "read_only_verification",
  "disconnected_writers", "complete_listings", "artifact_row_path_mapping_and_checksum_acquisition", "additional_variant_scope",
  "thirty_day_observation_clock", "summary_arithmetic", "numeric_3_5", "live_qualification",
] as const);
export type TargetContinuityResult = Readonly<{
  phase: ContinuityPhase; check: Check; reason: Reason; outcome: Outcome;
  responsibility: Responsibility; stageResidual: boolean; keepWritersDisconnected: true; outstanding: readonly typeof corroborations[number][];
}>;
type Chain = z.infer<typeof continuity>;
type Failure = { verdict: "evidence_rejected" | "evidence_incomplete" | "reconciliation_stopped"; reason: string };
type ClosedFailure = { verdict: Failure["verdict"]; reason: Reason };
const failureSchema = z.object({ verdict: z.enum(["evidence_rejected", "evidence_incomplete", "reconciliation_stopped"]), reason: z.string() });
function failure(value: unknown): ClosedFailure {
  const parsed = failureSchema.safeParse(value);
  return parsed.success ? { verdict: parsed.data.verdict, reason: upstream(parsed.data) } : { verdict: "evidence_rejected", reason: "upstream_rejected" }; // K132 K137
}

// Unknown upstream text is never copied into the closed public diagnostic channel.
function upstream(result: Failure): Reason {
  const known = reasonSchema.safeParse(result.reason);
  if (known.success) return known.data; // K68
  if (result.verdict === "reconciliation_stopped") return "upstream_stopped"; // K01
  if (result.verdict === "evidence_rejected") return "upstream_rejected"; // K02
  return "upstream_incomplete"; // K85
}

/** Verify one exact contiguous evidence prefix against independently protected bindings. */
export function verifyTargetContinuity(inputs: TargetContinuityInputs, expected: TargetContinuityExpected): TargetContinuityResult {
  try { return verify(inputs, expected); }
  catch { return { phase: "preflight", check: "continuity", outcome: "evidence_rejected", reason: "upstream_rejected", responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true, outstanding: corroborations }; } // K113 K126
}

// Recovery checks closed nested shapes independently of producer diagnostic order.
// Malformed scalar comparison values do not dispute the confirmed write identity.
type ValueShape = string | readonly ValueShape[] | { readonly [key: string]: ValueShape };
function comparisonShape(value: unknown, shape: ValueShape): boolean {
  if (value === null || typeof value !== "object") return true;
  if (Array.isArray(shape)) return Array.isArray(value) && value.every(item => comparisonShape(item, shape[0])); // K205
  if (typeof shape === "string" || Array.isArray(value)) return false; // K206
  const fields = shape as { readonly [key: string]: ValueShape };
  return JSON.stringify(Object.keys(value)) === JSON.stringify(Object.keys(fields)) && Object.entries(fields).every(([key, child]) => comparisonShape((value as Record<string, unknown>)[key], child)); // K207 K208 K172 K182
}
const scalar = "scalar";
const tableCounts = { cloud_roasts: scalar, roast_telemetry: scalar, roast_artifacts: scalar, tasting_reviews: scalar };
const retainedCounts = { ...tableCounts, cloud_roast_tombstones: scalar, cloud_roast_field_revisions: scalar };
const coordinationShape = [{ lock_name: scalar, write_seq: scalar }];
const stageShape = { reported_rows: scalar, entries: [{ run_key: scalar, name: scalar, bytes: scalar, sha256: scalar }] };
const profileShape = { target: scalar, table: scalar, output_rows: scalar, rows_covered: scalar, null_count: scalar, wrong_type_count: scalar, paths: [{ path: scalar, count: scalar }] };
const valueShapes: Readonly<Record<string, ValueShape>> = {
  context: { database: scalar, schema: scalar, owner_role: scalar },
  table_counts: { ...tableCounts, reference_roast_summaries: scalar, cloud_roast_tombstones: scalar, cloud_roast_field_revisions: scalar },
  retained_roasts: [{ id: scalar, idempotency_key: scalar, public_slug: scalar, operator_rating: scalar, operator_notes: scalar, contributed_to_learning: scalar }],
  tombstones: [{ cloud_roast_id: scalar, idempotency_key: scalar, public_slug: scalar, deletion_write_seq: scalar }],
  revisions: [{ cloud_roast_id: scalar, field_name: scalar, accepted_revision: scalar, accepted_write_seq: scalar }],
  counts: retainedCounts, coordination: coordinationShape, stage: stageShape,
  profiles: { profiles: [profileShape], additional_variant_scope: scalar },
  presence: { rows: [{ row: scalar, present: scalar }] },
  orphans: { roast_telemetry: scalar, roast_artifacts: scalar, tasting_reviews: scalar }, quality: scalar, stale_ip_hashes: scalar,
};

function verify(inputs: TargetContinuityInputs, expected: TargetContinuityExpected): TargetContinuityResult {
  const parsed = continuity.safeParse(decode(inputs.continuity));
  const bindings = independent.safeParse({
    continuityDigest: expected.continuityDigest, lastPhase: expected.lastPhase, executionExtent: expected.executionExtent,
    commitStatus: expected.commitStatus, commitQuery: expected.commitQuery, readSession: expected.readSession, readTransaction: expected.readTransaction,
  });
  const chain: Chain | undefined = parsed.success ? parsed.data : undefined;
  // Exposure is a union, independent of the first diagnostic. No malformed or conflicting testimony clears duties.
  const canonical = parsed.success ? new TextEncoder().encode(JSON.stringify(parsed.data) + "\n") : new Uint8Array();
  const canonicalMatch = canonical.length === inputs.continuity.length && canonical.every((byte, index) => inputs.continuity[index] === byte);
  const rawPhases = inputs.observations.flatMap(slot => [slot.state, slot.supplement]).filter(bytes => bytes !== null).map(bytes =>
    z.object({ phase: z.enum(["pre_put", "post_put", "pre_commit", "post_restore"]) }).safeParse(decode(bytes)));
  const slotMismatch = chain !== undefined && (inputs.observations.length !== chain.phases.length || chain.phases.some((p, i) => { // K193
    const slot = inputs.observations[i];
    return slot === undefined || ["state", "supplement"].some(kind => {
      const key = kind as "state" | "supplement";
      return (slot[key] === null) !== (p[key] === null) || (key === "supplement" && i > 0 && slot[key] === null) || (key === "state" && [1, 3, 4].includes(i) && slot[key] === null); // K89 K90 K157 K170 K194
    });
  }));
  const observationBytes = inputs.observations.flatMap(slot => (["state", "supplement"] as const).flatMap(kind => slot[kind] === null ? [] : [{ kind, bytes: slot[kind] }]));
  const operandNoncanonical = observationBytes.some(({ kind, bytes }) => {
    try {
      const canonical = (kind === "state" ? stateBytes : baselineBytes)(decode(bytes));
      return canonical.length !== bytes.length || !canonical.every((byte, index) => bytes[index] === byte);
    } catch { return true; } // K106 malformed nesting cannot clear exposure or escape as an exception.
  });
  const uncertain = !parsed.success || !bindings.success || !canonicalMatch || slotMismatch || rawPhases.some(p => !p.success) || operandNoncanonical; // K91 K69 K70 K71 K72 K135 K213
  const committed = uncertain || expected.commitStatus !== "not_attempted" || // K94
    expected.commitQuery !== null || // K73
    expected.readSession !== null || expected.readTransaction !== null || // K86 K87
    chain?.phases.some(p => p.commit !== null || p.read_only); // K03 K138
  const preStage = z.object({ observations: z.object({ stage: z.object({ status: z.literal("observed"), value: integer }) }) }).safeParse(decode(inputs.preflight));
  const admission = verifyTargetPreflight(inputs.preflight, expected.preflight);
  // Binding/context rejection is covered by scope or write identity; canonical query
  // rejection reaches the duplicate scan unless an earlier malformed operand already retains exposure.
  const preflightAmbiguous = admission.verdict === "evidence_rejected" && ["schema", "not_canonical", "observation_contradiction"].includes(admission.reason); // K108 K139 K140 K143
  const independentConflict = [[expected.preflight.source_db, expected.reconciliation.sourceDb], [expected.preflight.capture, expected.reconciliation.capture], [expected.preflight.manifest, expected.reconciliation.manifest], [expected.preflight.attempt, expected.reconciliation.attempt]].some(([a, b]) => a !== b); // K218 K219 K220 K221
  const reconciled = reconcile(inputs.capture, inputs.manifest, inputs.graph, inputs.reconciliation, expected.reconciliation);
  const baselineProof = reconciled.eligible ? deriveBaseline(reconciled) : undefined;
  const sourceUnverified = !reconciled.eligible && !(reconciled.verdict.verdict === "reconciliation_stopped" || (reconciled.verdict.verdict === "evidence_incomplete" && reconciled.verdict.reason === "source_unobserved")); // K149
  const canonicalBaseline = baselineBytes(decode(inputs.baseline));
  const baselineUnverified = sha256Hex(inputs.baseline) !== expected.baselineDigest || canonicalBaseline.length !== inputs.baseline.length || !canonicalBaseline.every((byte, index) => inputs.baseline[index] === byte) || (baselineProof !== undefined && (baselineProof.verdict.verdict !== "baseline_derived" || baselineProof.bytes === undefined || baselineProof.verdict.baseline !== expected.baselineDigest || baselineProof.bytes.length !== inputs.baseline.length || !baselineProof.bytes.every((byte, index) => inputs.baseline[index] === byte))); // K150 K200 K214
  const sourceDispute = independentConflict || sourceUnverified || baselineUnverified; // K116
  const identity = z.object({ session: ref, transaction: ref });
  const writeExpected = identity.safeParse(expected.preflight);
  const sameWrite = (value: unknown): boolean => {
    const observed = identity.safeParse(value);
    return observed.success && writeExpected.success && observed.data.session === writeExpected.data.session && observed.data.transaction === writeExpected.data.transaction;
  };
  const preflightScope = z.object({ attempt: ref, target_db: text, observations: z.object({ context: z.object({ query: ref, status: z.literal("observed"), value: z.object({ database: text, schema: text, owner_role: text }) }) }) }).safeParse(decode(inputs.preflight));
  const preflightScopeConflict = !preflightScope.success || preflightScope.data.attempt !== expected.preflight.attempt || preflightScope.data.target_db !== expected.preflight.target_db || preflightScope.data.observations.context.value.database !== expected.preflight.target_db || (writeExpected.success && sameWrite(decode(inputs.preflight)) && admission.verdict === "evidence_rejected" && ["binding_mismatch", "wrong_context"].includes(admission.reason)); // K147 K222 K223 K224 K250 K141 K144
  // Final-prefix absence is already covered by the independent post-commit claim.
  const requiredPrefixMissing = expected.lastPhase !== "post_restore" && chain !== undefined && chain.phases.length < phases.indexOf(expected.lastPhase) + 1; // K151
  const invalidWriteIdentity = !writeExpected.success; // K127
  const preflightWriteConflict = writeExpected.success && !sameWrite(decode(inputs.preflight)); // K128
  const preflightCanonical = stateBytes(decode(inputs.preflight));
  const preflightIdentityAmbiguous = preflightCanonical.length !== inputs.preflight.length || !preflightCanonical.every((byte, index) => inputs.preflight[index] === byte) || (admission.verdict === "evidence_rejected" && admission.reason === "not_canonical"); // K131
  const envelopeWriteConflict = writeExpected.success && chain?.phases.some((p, index) => index < 4 && !sameWrite(p)); // K129 K225
  const observationWriteConflict = writeExpected.success && inputs.observations.some((slot, index) => index < 4 && sameWrite(chain?.phases[index]) && [slot.state, slot.supplement].some(bytes => bytes !== null && !sameWrite(decode(bytes)))); // K130 K226
  const writeIdentityConflict = invalidWriteIdentity || preflightWriteConflict || envelopeWriteConflict || observationWriteConflict; // K117
  const integrityConflict = writeIdentityConflict || sourceDispute || sha256Hex(inputs.continuity) !== expected.continuityDigest || sha256Hex(inputs.preflight) !== expected.preflightDigest || // K186 K187
    (chain !== undefined && [[chain.attempt, expected.preflight.attempt], [chain.target_db, expected.preflight.target_db], [chain.reconciliation, expected.reconciliation.reconciliation], [chain.baseline, expected.baselineDigest], [chain.preflight, expected.preflightDigest]].some(([actual, binding]) => actual !== binding)) || // K188 K189 K190 K191 K192
    inputs.observations.some((slot, i) => (["state", "supplement"] as const).some(kind => {
      const bytes = slot[kind], phase = chain?.phases[i];
      if (bytes === null || phase === undefined) return false;
      const raw = z.record(z.string(), z.unknown()).safeParse(decode(bytes));
      return sha256Hex(bytes) !== phase[kind] || !raw.success || // K195
        [[raw.data.attempt, chain!.attempt], [raw.data.target_db, chain!.target_db], [raw.data.baseline, chain!.baseline], [raw.data.preflight, chain!.preflight]].some(([actual, binding]) => actual !== binding); // K196 K197 K198 K199
    }));
  // Ask the original validators about malformed operands even when an earlier checkpoint wins.
  // Missing/unknown stage structure is handled by the independent stage guards below.
  const unresolvedObservation = inputs.observations.map((slot, i) => {
    const phase = phases[i]; // K123
    if (phase === undefined) return slot.state !== null || slot.supplement !== null;
    if (phase === "preflight") return false; // K236
    const session = phase === "post_restore" ? expected.readSession : expected.preflight.session; // K122
    if (session === null) return true;
    const expectation = { preflight: expected.preflight, reconciliation: expected.reconciliation, baselineDigest: expected.baselineDigest, preflightDigest: expected.preflightDigest, phase, session, transaction: phase === "post_restore" ? expected.readTransaction : expected.preflight.transaction }; // K124
    return (["state", "supplement"] as const).map(kind => {
      const bytes = slot[kind];
      if (bytes === null || (kind === "state" && phase === "post_put")) return false;
      if (kind === "supplement" && !z.object({ observations: z.object({ stage: z.object({ value: z.object({ reported_rows: integer, entries: z.array(z.unknown()) }) }) }) }).safeParse(decode(bytes)).success) return false;
      const result = kind === "state" ? verifyTargetState({ ...inputs, state: bytes }, { ...expectation, phase: phase as "pre_put" | "pre_commit" | "post_restore" }) : verifyTargetSupplement({ ...inputs, supplement: bytes }, expectation);
      if (result.verdict === "target_state_structurally_matched" || result.verdict === "target_supplement_structurally_matched") return false; // K227 K228
      // A concrete value mismatch is inspectable; unavailable upstream evidence cannot clear an operand.
      return !["phase_binding_mismatch", "retained_roasts_mismatch", "tombstones_mismatch", "revisions_mismatch", "counts_mismatch", "stage_count_mismatch", "stage_facts_mismatch", "quality_nonzero", "orphans_nonzero", "stale_ip_hashes_nonzero", "coordination_below_floor", "profile_nonzero", "profile_mismatch", "presence_mismatch"].includes(result.reason); // K121
    }).some(Boolean);
  }).some(Boolean);
  const phaseExposure = inputs.observations.some((slot, i) => [slot.state, slot.supplement].some(bytes => {
    if (bytes === null) return false;
    const observed = z.object({ phase: phaseSchema }).safeParse(decode(bytes));
    return observed.success && (observed.data.phase !== "pre_put" || observed.data.phase !== chain?.phases[i]?.phase); // K78
  }));
  const loaded = expected.lastPhase !== "preflight" || expected.executionExtent !== "before_copy" || chain?.phases.some(p => p.ordinal >= 2 || p.phase !== "preflight") || rawPhases.length > 0; // K08 K79 K80 K107
  const stageResidual = preflightScopeConflict || (requiredPrefixMissing && ["preflight", "pre_put"].includes(expected.lastPhase)) || unresolvedObservation || preflightAmbiguous || integrityConflict || committed || // K92 K105 K109 K118 K245
    !preStage.success || preStage.data.observations.stage.value > 0 || // K75 K76
    phaseExposure ||
    inputs.observations.some(slot => {
      const raw = z.object({ observations: z.object({ stage: z.object({ value: z.unknown() }) }) }).safeParse(decode(slot.supplement ?? new Uint8Array()));
      if (!raw.success) return slot.supplement !== null; // K04
      const stage = z.object({ reported_rows: integer, entries: z.array(z.unknown()) }).safeParse(raw.data.observations.stage.value);
      return !stage.success || stage.data.reported_rows > 0 || stage.data.entries.length > 0; // K05 K06 K07
    });
  // Positive recovery proof: all non-value evidence must confirm the open write.
  const preflightValue = decode(inputs.preflight);
  const queryRefs = new Set<string>();
  let crossQueryReuse = false;
  const comparisonEnvelope = (value: unknown, keys: readonly string[], trackQueries = true): boolean => {
    const root = z.object({ observations: z.record(z.string(), z.unknown()) }).safeParse(value);
    const rawObservations = root.success ? (value as { observations: Record<string, unknown> }).observations : undefined;
    if (!root.success || JSON.stringify(Object.keys(rawObservations!)) !== JSON.stringify(keys)) return false; // K159 K160 K215
    return keys.every(key => {
      const item = z.strictObject({ query: ref, status: z.enum(["observed", "unobserved", "failed", "indeterminate"]), value: z.unknown().optional() }).safeParse(rawObservations![key]); // K161
      const rawItem = rawObservations![key];
      const itemOrder = rawItem !== null && typeof rawItem === "object" && ['["query","status","value"]', '["query","status"]'].includes(JSON.stringify(Object.keys(rawItem))); // K179
      const duplicateQuery = trackQueries && item.success && queryRefs.has(item.data.query); // K237
      crossQueryReuse ||= duplicateQuery;
      if (!item.success || !itemOrder || duplicateQuery) return false;
      if (key !== "context" && !comparisonShape((rawItem as { value?: unknown }).value, key === "stage" && value === preflightValue ? scalar : valueShapes[key])) return false; // K209
      if (trackQueries) queryRefs.add(item.data.query); return true;
    });
  };
  const recordShapeConfirmed = observationBytes.every(({ kind, bytes }) => {
    const original = decode(bytes);
    const raw = z.record(z.string(), z.unknown()).safeParse(original);
    return raw.success && JSON.stringify(Object.keys(original as object)) === '["evidence","version","phase","attempt","target_db","baseline","preflight","session","transaction","observations"]' && raw.data.evidence === "roastpilot/c9-c4/restore-target-" + kind && raw.data.version === 1; // K174 K175 K176 K216
  });
  const preflightHeader = z.strictObject({
    evidence: z.literal("roastpilot/c9-c4/restore-target-preflight"), version: z.literal(1),
    cloud_commit: z.literal(expected.preflight.cloud_commit), plan_commit: z.literal(expected.preflight.plan_commit),
    source_db: z.literal(expected.preflight.source_db), target_db: text, // K201
    capture: z.literal(expected.preflight.capture), manifest: z.literal(expected.preflight.manifest), attempt: ref, // K202 K203
    session: ref, transaction: ref, observations: z.unknown(),
  }).safeParse(decode(inputs.preflight));
  const headerOrder = preflightHeader.success && JSON.stringify(Object.keys(decode(inputs.preflight) as object)) === JSON.stringify(Object.keys(preflightHeader.data)); // K180
  const preflightContext = preflightScope.success ? preflightScope.data.observations.context.value : undefined;
  const contextRecord = z.object({ observations: z.object({ context: z.object({ value: z.record(z.string(), z.unknown()) }) }) }).safeParse(decode(inputs.preflight));
  const rawContext = contextRecord.success ? (preflightValue as { observations: { context: { value: object } } }).observations.context.value : undefined;
  const contextConfirmed = contextRecord.success && JSON.stringify(Object.keys(rawContext!)) === '["database","schema","owner_role"]' && preflightContext?.schema === "APP" && preflightContext.owner_role === expected.preflight.owner_role; // K181 K211 K212 K217
  const preflightComparisonConfirmed = admission.verdict === "target_preflight_structurally_eligible" || (admission.verdict === "evidence_rejected" && ["schema", "nonempty_table", "nonempty_stage", "wrong_coordination", "observation_contradiction"].includes(admission.reason)) || // K177 K229 K230 K231 K232 K233 K244
    (admission.verdict === "evidence_incomplete" && admission.reason === "observation_incomplete"); // K243
  const envelopesConfirmed = (trackQueries: boolean) => comparisonEnvelope(preflightValue, ["context", "table_counts", "coordination", "stage"], trackQueries) && inputs.observations.every((slot, i) =>
    (["state", "supplement"] as const).every(kind => {
      const bytes = slot[kind]; if (bytes === null) return true;
      return comparisonEnvelope(decode(bytes), kind === "state" ? ["retained_roasts", "tombstones", "revisions", "counts"] : i < 3 ? ["stage"] : i === 3 ? ["stage", "coordination", "quality"] : ["stage", "profiles", "presence", "orphans", "stale_ip_hashes", "quality"], trackQueries);
    }));
  const comparisonEnvelopesConfirmed = envelopesConfirmed(true);
  const comparisonStructureConfirmed = envelopesConfirmed(false); // K210
  const confirmedOpen = recordShapeConfirmed && comparisonEnvelopesConfirmed && preflightComparisonConfirmed; // K171 K234 K235
  const comparisonReasons: readonly Reason[] = ["schema", "nonempty_table", "nonempty_stage", "wrong_coordination", "duplicate_roast_identity", "duplicate_tombstone_identity", "duplicate_revision_identity", "observation_incomplete", "observation_contradiction", "retained_roasts_mismatch", "tombstones_mismatch", "revisions_mismatch", "counts_mismatch", "stage_count_mismatch", "stage_duplicate", "stage_tombstoned", "stage_unexpected", "stage_missing", "stage_facts_mismatch", "quality_nonzero", "orphans_nonzero", "stale_ip_hashes_nonzero", "coordination_invalid", "coordination_below_floor", "profile_nonzero", "profile_mismatch", "presence_duplicate", "presence_mismatch", "profile_zero_conflict", "variant_scope_incomplete"];
  const requestedLength = phases.indexOf(expected.lastPhase) + 1;
  const countContradiction = chain !== undefined && chain.phases.length !== requestedLength; // K238 K93
  const ordinalContradiction = chain?.phases.some((phase, i) => phase.ordinal !== i + 1); // K239
  const phaseContradiction = chain?.phases.some((phase, i) => phase.phase !== phases[i]); // K240 K77
  const extentContradiction = expected.executionExtent !== (requestedLength === 1 ? "before_copy" : requestedLength === 2 ? "open_before_put" : "put_possible"); // K241 K184 K185
  const finish = (phase: ContinuityPhase, check: Check, outcome: Outcome, reason: Reason): TargetContinuityResult => ({
    phase, check, outcome, reason,
    responsibility: outcome === "target_continuity_structurally_matched" ? "keep_writers_disconnected" // K09
      : committed || integrityConflict || preflightIdentityAmbiguous || preflightScopeConflict || !headerOrder || !contextConfirmed || (!loaded && !comparisonStructureConfirmed) || requiredPrefixMissing ? "isolate_target" : loaded ? confirmedOpen && comparisonReasons.includes(reason) ? "rollback_rows" : "isolate_target" : "stop_before_copy", // K10 K11 K146 K173 K166 K167 K178 K152 K153 K204
    stageResidual: stageResidual || crossQueryReuse || countContradiction || ordinalContradiction || phaseContradiction || extentContradiction, // K242 K246 K247 K248 K249 K142
    keepWritersDisconnected: true, outstanding: corroborations, // K125
  });
  const fail = (reason: Reason, phase: ContinuityPhase = "preflight", outcome: Outcome = "evidence_rejected") => finish(phase, "continuity", outcome, reason);
  if (!parsed.success || !bindings.success) return fail("schema"); // K12 K13
  const record = parsed.data;
  // Preserve array order; the generic predecessor encoder sorts collections and is deliberately not used here.
  if (canonical.length !== inputs.continuity.length) return fail("not_canonical"); // K14
  if (!canonical.every((byte, index) => inputs.continuity[index] === byte)) return fail("not_canonical"); // K15 K145
  if (sha256Hex(inputs.continuity) !== expected.continuityDigest) return fail("continuity_digest_mismatch"); // K16 K165
  const { preflight, reconciliation } = expected;
  if (preflight.source_db !== reconciliation.sourceDb) return fail("independent_binding_mismatch"); // K17
  if (preflight.capture !== reconciliation.capture) return fail("independent_binding_mismatch"); // K18
  if (preflight.manifest !== reconciliation.manifest) return fail("independent_binding_mismatch"); // K19
  if (preflight.attempt !== reconciliation.attempt) return fail("independent_binding_mismatch"); // K20
  if (record.attempt !== preflight.attempt) return fail("binding_mismatch"); // K21
  if (record.target_db !== preflight.target_db) return fail("binding_mismatch"); // K22
  if (record.reconciliation !== reconciliation.reconciliation) return fail("binding_mismatch"); // K23
  if (record.baseline !== expected.baselineDigest) return fail("binding_mismatch"); // K24
  if (record.preflight !== expected.preflightDigest) return fail("binding_mismatch"); // K25
  if (sha256Hex(inputs.preflight) !== expected.preflightDigest) return fail("binding_mismatch"); // K119
  if (sha256Hex(inputs.baseline) !== expected.baselineDigest) return fail("binding_mismatch"); // K120 K148
  const length = phases.indexOf(expected.lastPhase) + 1;
  if (record.phases.length !== length) return fail("phase_order"); // K26 K154 K88
  if (inputs.observations.length > length) return fail("observation_slots"); // K27
  const requiredExtent = length === 1 ? "before_copy" : length === 2 ? "open_before_put" : "put_possible";
  if (expected.executionExtent !== requiredExtent) return fail("execution_extent_mismatch"); // K28 K168
  if (expected.commitStatus !== (length === 5 ? "committed" : "not_attempted")) return fail("commit_status_mismatch"); // K29 K164
  if (length < 5 && (expected.commitQuery !== null || expected.readSession !== null || expected.readTransaction !== null)) return fail("commit_status_mismatch"); // K30 K31 K32
  if (length === 5 && (expected.commitQuery === null || expected.readSession === null)) return fail("commit_status_mismatch"); // K33 K34
  const queries = new Set<string>();
  const remember = (bytes: Uint8Array): boolean => {
    const parsed = z.object({ observations: z.record(z.string(), z.object({ query: ref })) }).safeParse(decode(bytes));
    if (!parsed.success) return true; // K98 actual producer owns the fixed schema failure.
    for (const observation of Object.values(parsed.data.observations)) {
      if (queries.has(observation.query)) return false; // K35
      queries.add(observation.query);
    }
    return true;
  };
  if (!remember(inputs.preflight)) return fail("query_reuse"); // K183
  for (const [index, phase] of record.phases.entries()) {
    if (phase.ordinal !== index + 1) return fail("phase_order", phase.phase); // K36 K155 K169
    if (phase.phase !== phases[index]) return fail("phase_order", phase.phase); // K37 K156 K95
    const post = phase.phase === "post_restore";
    if (phase.session !== (post ? expected.readSession : preflight.session)) return fail("session_mismatch", phase.phase); // K38
    if (phase.transaction !== (post ? expected.readTransaction : preflight.transaction)) return fail("transaction_mismatch", phase.phase); // K39
    if (phase.read_only !== post) return fail("read_binding_mismatch", phase.phase); // K40
    if (!post && phase.commit !== null) return fail("commit_binding_mismatch", phase.phase); // K41
    if (post) {
      if (phase.transaction === preflight.transaction) return fail("read_binding_mismatch", phase.phase); // K111
      if (phase.commit === null) return fail("commit_binding_mismatch", phase.phase); // K42
      if (phase.commit.query !== expected.commitQuery) return fail("commit_binding_mismatch", phase.phase); // K43
      if (phase.commit.session !== preflight.session) return fail("commit_binding_mismatch", phase.phase); // K44
      if (phase.commit.transaction !== preflight.transaction) return fail("commit_binding_mismatch", phase.phase); // K45
    }
    const slot = inputs.observations[index];
    // The preflight position is an explicit null/null slot. Forbidden refs remain checked without bytes.

    const stateRequired = index === 1 || index === 3 || index === 4;
    const supplementRequired = index !== 0;
    for (const [kind, required] of [["state", stateRequired], ["supplement", supplementRequired]] as const) {
      const bytes = slot?.[kind] ?? null, digest = phase[kind];
      if (!required && (bytes !== null || digest !== null)) return fail("observation_forbidden", phase.phase); // K47 K48 K81 K82 K158
      if (required && bytes !== null && digest === null) return fail("observation_slots", phase.phase); // K50 K84
      if (bytes !== null) {
        if (sha256Hex(bytes) !== digest) return fail("observation_digest_mismatch", phase.phase); // K51
        if (!remember(bytes)) return fail("query_reuse", phase.phase); // K52 K162
        const metadata = z.object({
          evidence: z.literal("roastpilot/c9-c4/restore-target-" + kind), version: z.literal(1), phase: phaseSchema,
          attempt: ref, target_db: text, baseline: ref, preflight: ref, session: ref, transaction: ref.nullable(),
        }).safeParse(decode(bytes));
        if (!metadata.success) return finish(phase.phase, kind, "evidence_rejected", "schema"); // K96
        const observed = metadata.data;
        if ([[observed.phase, phase.phase], [observed.attempt, record.attempt], [observed.target_db, record.target_db], // K163 K74
          [observed.baseline, record.baseline], [observed.preflight, record.preflight], [observed.session, phase.session],
          [observed.transaction, phase.transaction]].some(([actual, binding]) => actual !== binding)) return finish(phase.phase, kind, "evidence_rejected", "phase_binding_mismatch"); // K97

      }
    }
  }
  if (expected.commitQuery !== null && queries.has(expected.commitQuery)) return fail("query_reuse", "post_restore"); // K53

  const initial: { check: "preflight" | "baseline"; result: ClosedFailure }[] = [];
  if (admission.verdict !== "target_preflight_structurally_eligible") initial.push({ check: "preflight", result: failure(admission) }); // K54
  else if (admission.preflight !== expected.preflightDigest) return fail("binding_mismatch"); // K55
  if (!reconciled.eligible) initial.push({ check: "baseline", result: failure(reconciled.verdict) }); // K56
  else {
    const derived = baselineProof!;
    if (derived.verdict.verdict !== "baseline_derived") initial.push({ check: "baseline", result: failure(derived.verdict) }); // K57
    else {
      if (derived.bytes === undefined) return fail("upstream_rejected"); // K58
      if (derived.verdict.baseline !== expected.baselineDigest) return fail("binding_mismatch"); // K59
      if (inputs.baseline.length !== derived.bytes.length) return fail("binding_mismatch"); // K60
      if (!derived.bytes.every((byte, index) => inputs.baseline[index] === byte)) return fail("binding_mismatch"); // K61
    }
  }
  const initialFailure = initial.find(f => f.result.verdict === "reconciliation_stopped") // K112
    ?? initial.find(f => f.result.verdict === "evidence_rejected") ?? initial[0]; // K114
  if (initialFailure !== undefined) return finish("preflight", initialFailure.check, initialFailure.result.verdict, initialFailure.result.reason); // K115

  for (const [index, phase] of record.phases.entries()) {
    const slot = inputs.observations[index];
    if (slot === undefined) return fail("observation_missing", phase.phase, "evidence_incomplete"); // K46
    if (phase.phase === "preflight") continue;
    // The strict prefix, session and transaction checks above already passed.
    const requestedPhase = phases[index] as "pre_put" | "post_put" | "pre_commit" | "post_restore";
    const expectation = { preflight, reconciliation, baselineDigest: expected.baselineDigest, preflightDigest: expected.preflightDigest,
      phase: requestedPhase, session: requestedPhase === "post_restore" ? expected.readSession! : preflight.session,
      transaction: requestedPhase === "post_restore" ? expected.readTransaction : preflight.transaction };
    const state = requestedPhase !== "post_put" && slot.state !== null ? verifyTargetState({ ...inputs, state: slot.state }, { ...expectation, phase: requestedPhase }) : null; // K62 K134
    const supplement = slot.supplement !== null ? verifyTargetSupplement({ ...inputs, supplement: slot.supplement }, expectation) : null; // K133
    // Compare both peers before pending evidence; ties retain state-before-supplement ordering.
    const failures: { check: "state" | "supplement" | "continuity"; result: ClosedFailure }[] = [];
    const absent: ClosedFailure = { verdict: "evidence_incomplete", reason: "observation_missing" };
    if (state !== null && state.verdict !== "target_state_structurally_matched") failures.push({ check: "state", result: failure(state) }); // K63
    if (state === null && requestedPhase !== "post_put") failures.push({ check: "continuity", result: absent }); // K49
    if (supplement !== null && supplement.verdict !== "target_supplement_structurally_matched") failures.push({ check: "supplement", result: failure(supplement) }); // K64
    if (supplement === null) failures.push({ check: "continuity", result: absent }); // K83
    const chosen = failures.find(f => f.result.verdict === "reconciliation_stopped") // K65
      ?? failures.find(f => f.result.verdict === "evidence_rejected") ?? failures[0]; // K66 K136
    if (chosen !== undefined) return finish(phase.phase, chosen.check, chosen.result.verdict, chosen.result.reason); // K67
  }
  return finish(expected.lastPhase, "continuity", "target_continuity_structurally_matched", "numeric_and_operator_corroboration_required");
}
