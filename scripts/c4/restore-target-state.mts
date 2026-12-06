/** Offline comparison of one protected target state to its independently derived baseline. */
import { z } from "zod";
import { sha256Hex } from "./capture-evidence.mts";
import { deriveBaseline, type BaselineVerdict } from "./restore-baseline.mts";
import { canonicalBytes, decode, duplicate, identity, integer, ref, revision, same, text, tombstone, fields } from "./restore-graph.mts";
import { reconcile, type Expected as ReconciliationExpected } from "./restore-reconciliation.mts";
import { verifyTargetPreflight, type TargetPreflightExpected } from "./restore-target-preflight.mts";

const phase = z.enum(["pre_put", "pre_commit", "post_restore"]);
const identifier = text.regex(/^[A-Z_][A-Z0-9_$]*$/);
const status = z.enum(["observed", "unobserved", "failed", "indeterminate"]);
const observation = <T extends z.ZodType>(value: T) =>
  z.strictObject({ query: ref, status, value: value.nullable() }); // C42
const roastRows = z.array(z.strictObject({
  id: identity, idempotency_key: identity, public_slug: identity,
  operator_rating: integer.nullable(), operator_notes: text.nullable(),
  contributed_to_learning: z.boolean(),
}));
const tombstoneRows = z.array(tombstone);
const revisionRows = z.array(revision.extend({ field_name: z.enum(fields) })); // C44
const counts = z.strictObject({
  cloud_roasts: integer,
  roast_telemetry: integer,
  roast_artifacts: integer,
  tasting_reviews: integer,
  cloud_roast_tombstones: integer,
  cloud_roast_field_revisions: integer,
});
const state = z.strictObject({
  evidence: z.literal("roastpilot/c9-c4/restore-target-state"),
  version: z.literal(1),
  phase,
  attempt: ref,
  target_db: identifier,
  baseline: ref,
  preflight: ref,
  session: ref,
  transaction: ref.nullable(),
  observations: z.strictObject({
    retained_roasts: observation(roastRows),
    tombstones: observation(tombstoneRows),
    revisions: observation(revisionRows),
    counts: observation(counts),
  }),
}).refine(record => record.phase === "post_restore" || record.transaction !== null); // C14

// The producer's full v1 record is byte-bound before extracting just these fields.
const baselineProjection = z.object({
  evidence: z.literal("roastpilot/c9-c4/restore-baseline"),
  version: z.literal(1),
  retained_roasts: roastRows,
  tombstones: tombstoneRows,
  revisions: revisionRows,
  counts,
});

export type TargetStateInputs = Readonly<{
  capture: Uint8Array;
  manifest: Uint8Array;
  graph: Uint8Array;
  reconciliation: Uint8Array;
  baseline: Uint8Array;
  preflight: Uint8Array;
  state: Uint8Array;
}>;
export type TargetStateExpected = Readonly<{
  preflight: TargetPreflightExpected;
  reconciliation: Readonly<ReconciliationExpected>;
  baselineDigest: string;
  preflightDigest: string;
  phase: z.infer<typeof phase>;
  session: string;
  transaction: string | null;
}>;
type RejectedReason = "independent_binding_mismatch" | "preflight_digest_mismatch" | "baseline_digest_mismatch" |
  "baseline_bytes_mismatch" | "baseline_invalid" | "schema" | "not_canonical" | "phase_binding_mismatch" |
  "observation_binding" | "observation_contradiction" | "duplicate_roast_identity" | "duplicate_tombstone_identity" |
  "duplicate_revision_identity" | "retained_roasts_mismatch" | "tombstones_mismatch" | "revisions_mismatch" | "counts_mismatch";
type Rejected = { verdict: "evidence_rejected"; reason: RejectedReason };
export type TargetStateResult = Exclude<BaselineVerdict, { verdict: "baseline_derived" }> |
  { verdict: "target_state_structurally_matched"; state: string };

const rejected = (reason: RejectedReason): Rejected => ({ verdict: "evidence_rejected", reason });

/** Verify actual upstream bytes before comparing a complete known checkpoint. */
export function verifyTargetState(inputs: TargetStateInputs, expected: TargetStateExpected): TargetStateResult {
  const { preflight, reconciliation } = expected;
  if (preflight.source_db !== reconciliation.sourceDb) return rejected("independent_binding_mismatch"); // C01
  if (preflight.capture !== reconciliation.capture) return rejected("independent_binding_mismatch"); // C02
  if (preflight.manifest !== reconciliation.manifest) return rejected("independent_binding_mismatch"); // C03
  if (preflight.attempt !== reconciliation.attempt) return rejected("independent_binding_mismatch"); // C04

  const admission = verifyTargetPreflight(inputs.preflight, preflight);
  if (admission.verdict !== "target_preflight_structurally_eligible") return admission; // C05 C06
  if (admission.preflight !== expected.preflightDigest) return rejected("preflight_digest_mismatch"); // C07

  const reconciled = reconcile(inputs.capture, inputs.manifest, inputs.graph, inputs.reconciliation, reconciliation);
  if (!reconciled.eligible) return reconciled.verdict; // C08 C09 C10
  const derived = deriveBaseline(reconciled);
  if (derived.verdict.verdict !== "baseline_derived") return derived.verdict; // C11
  if (derived.bytes === undefined) return rejected("baseline_invalid"); // C12
  if (derived.verdict.baseline !== expected.baselineDigest) return rejected("baseline_digest_mismatch"); // C15
  if (inputs.baseline.length !== derived.bytes.length) return rejected("baseline_bytes_mismatch"); // C16
  if (!derived.bytes.every((byte, index) => inputs.baseline[index] === byte)) return rejected("baseline_bytes_mismatch"); // C17
  const projection = baselineProjection.safeParse(decode(derived.bytes));
  if (!projection.success) return rejected("baseline_invalid"); // C18

  const parsed = state.safeParse(decode(inputs.state)); // C13
  if (!parsed.success) return rejected("schema");
  const record = parsed.data;
  if (!canonicalBytes(inputs.state, record)) return rejected("not_canonical"); // C19
  if (record.phase !== expected.phase) return rejected("phase_binding_mismatch"); // C20
  if (record.attempt !== preflight.attempt) return rejected("phase_binding_mismatch"); // C21
  if (record.target_db !== preflight.target_db) return rejected("phase_binding_mismatch"); // C22
  if (record.baseline !== expected.baselineDigest) return rejected("phase_binding_mismatch"); // C23
  if (record.preflight !== expected.preflightDigest) return rejected("phase_binding_mismatch"); // C24
  if (record.session !== expected.session) return rejected("phase_binding_mismatch"); // C25
  if (record.transaction !== expected.transaction) return rejected("phase_binding_mismatch"); // C26

  const observations = Object.values(record.observations);
  if (duplicate(observations.map(({ query }) => query))) return rejected("observation_binding"); // C27
  if (observations.some(({ status, value }) => (status === "observed") !== (value !== null))) return rejected("observation_contradiction"); // C28 C29
  const { retained_roasts, tombstones, revisions, counts: observedCounts } = record.observations;
  const expectedRows = projection.data; // C43
  if (retained_roasts.value !== null) {
    const rows = retained_roasts.value;
    if (duplicate(rows.map(r => r.id))) return rejected("duplicate_roast_identity"); // C30
    if (duplicate(rows.map(r => r.idempotency_key))) return rejected("duplicate_roast_identity"); // C31
    if (duplicate(rows.map(r => r.public_slug))) return rejected("duplicate_roast_identity"); // C32
    if (!same(rows, expectedRows.retained_roasts)) return rejected("retained_roasts_mismatch"); // C33
  }
  if (tombstones.value !== null) {
    const rows = tombstones.value;
    if (duplicate(rows.map(r => r.idempotency_key))) return rejected("duplicate_tombstone_identity"); // C34
    if (duplicate(rows.map(r => r.public_slug))) return rejected("duplicate_tombstone_identity"); // C35
    if (duplicate(rows.filter(r => r.cloud_roast_id !== null).map(r => r.cloud_roast_id))) return rejected("duplicate_tombstone_identity"); // C36
    if (!same(rows, expectedRows.tombstones)) return rejected("tombstones_mismatch"); // C37
  }
  if (revisions.value !== null) {
    const rows = revisions.value;
    if (duplicate(rows.map(r => JSON.stringify([r.cloud_roast_id, r.field_name])))) return rejected("duplicate_revision_identity"); // C38
    if (!same(rows, expectedRows.revisions)) return rejected("revisions_mismatch"); // C39
  }
  if (observedCounts.value !== null && !same(observedCounts.value, expectedRows.counts)) return rejected("counts_mismatch"); // C40 C45 C46 C47 C48 C49
  if (observations.some(({ status }) => status !== "observed")) return { verdict: "evidence_incomplete", reason: "observation_incomplete" }; // C41
  return { verdict: "target_state_structurally_matched", state: sha256Hex(inputs.state) };
}
