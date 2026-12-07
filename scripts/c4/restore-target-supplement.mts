/** Compare one protected supplemental restore checkpoint offline. */
import { z } from "zod";
import { sha256Hex } from "./capture-evidence.mts";
import { baselineBytes, deriveBaseline, type BaselineVerdict } from "./restore-baseline.mts";
import { decode, duplicate, integer, ref, same, text, tombstone } from "./restore-graph.mts";
import { reconcile, type Expected as ReconciliationExpected } from "./restore-reconciliation.mts";
import { verifyTargetPreflight, type TargetPreflightExpected } from "./restore-target-preflight.mts";

const status = z.enum(["observed", "unobserved", "failed", "indeterminate"]);
const observation = <T extends z.ZodType>(value: T) => z.strictObject({ query: ref, status, value: value.nullable() });
const runKey = text.min(1).max(64).regex(/^[0-9A-Za-z_]+(?:-[0-9A-Za-z_]+)*(?![\s\S])/); // S01
const name = text.min(1).refine(value => !value.startsWith("/")); // S02
const file = z.strictObject({ run_key: runKey, name, bytes: integer.min(1), sha256: ref }); // S03
const stage = observation(z.strictObject({ reported_rows: integer, entries: z.array(file) }));
const coordination = observation(z.array(z.strictObject({ lock_name: text, write_seq: integer })));
const count = observation(integer);
const orphans = observation(z.strictObject({ roast_telemetry: integer, roast_artifacts: integer, tasting_reviews: integer }));
const path = <T extends string>(pathName: T) => z.strictObject({ path: z.literal(pathName), count: integer });
const profile = <T extends string, U extends string, V extends z.ZodType>(target: T, table: U, paths: V) => z.strictObject({
  target: z.literal(target), table: z.literal(table), output_rows: integer, rows_covered: integer,
  null_count: integer, wrong_type_count: integer, paths,
});
const profiles = z.tuple([
  profile("summary", "cloud_roasts", z.tuple([
    path("started_at_utc"), path("beans_added_at_utc"), path("first_crack_at_utc"),
    path("beans_dropped_at_utc"), path("development_time_percent"), path("total_roast_seconds"),
  ])),
  profile("raw", "roast_telemetry", z.tuple([])),
  profile("key_patterns", "reference_roast_summaries", z.tuple([])),
]);
const presence = z.strictObject({ rows: z.array(z.strictObject({ row: ref, present: text.regex(/^[01]{6}(?![\s\S])/) })) }); // S04
const variantScope = z.enum(["none", "present", "unverified"]); // S05
const restoreProfiles = observation(z.strictObject({ profiles, additional_variant_scope: variantScope }));
const stageOnly = z.strictObject({ stage });
const recordFor = <P extends string, O extends z.ZodType>(phase: P, observations: O) => z.strictObject({
  evidence: z.literal("roastpilot/c9-c4/restore-target-supplement"), version: z.literal(1), phase: z.literal(phase),
  attempt: ref, target_db: text.regex(/^[A-Z_][A-Z0-9_$]*$/), baseline: ref, preflight: ref,
  session: ref, transaction: ref.nullable(), observations,
});
const recordSchema = z.discriminatedUnion("phase", [
  recordFor("pre_put", stageOnly),
  recordFor("post_put", stageOnly),
  recordFor("pre_commit", z.strictObject({ stage, coordination, quality: count })),
  recordFor("post_restore", z.strictObject({ stage, profiles: restoreProfiles, presence: observation(presence), orphans, stale_ip_hashes: count, quality: count })),
]).refine(record => record.phase === "post_restore" || record.transaction !== null); // S06

// Exact-byte admission of the full producer output precedes this limited projection.
const baselineProjection = z.object({
  evidence: z.literal("roastpilot/c9-c4/restore-baseline"), version: z.literal(1),
  tombstones: z.array(tombstone), stage_files: z.array(file), coordination_floor: integer, profiles, presence,
});
type SupplementRecord = z.infer<typeof recordSchema>;
type Baseline = z.infer<typeof baselineProjection>;
type File = z.infer<typeof file>;
type Profile = z.infer<typeof profiles>[number];
type Stage = NonNullable<z.infer<typeof stage>["value"]>;

export type TargetSupplementInputs = Readonly<{
  capture: Uint8Array; manifest: Uint8Array; graph: Uint8Array; reconciliation: Uint8Array;
  baseline: Uint8Array; preflight: Uint8Array; supplement: Uint8Array;
}>;
export type TargetSupplementExpected = Readonly<{
  preflight: TargetPreflightExpected; reconciliation: Readonly<ReconciliationExpected>;
  baselineDigest: string; preflightDigest: string;
  phase: SupplementRecord["phase"]; session: string; transaction: string | null;
}>;

type Rejection = "independent_binding_mismatch" | "preflight_digest_mismatch" | "baseline_invalid" |
  "baseline_digest_mismatch" | "baseline_bytes_mismatch" | "schema" | "not_canonical" |
  "phase_binding_mismatch" | "observation_binding" | "observation_contradiction" |
  "stage_count_mismatch" | "stage_duplicate" | "stage_tombstoned" | "stage_unexpected" |
  "stage_missing" | "stage_facts_mismatch" | "quality_nonzero" | "orphans_nonzero" |
  "stale_ip_hashes_nonzero" | "coordination_invalid" | "coordination_below_floor" |
  "profile_nonzero" | "profile_mismatch" | "presence_duplicate" | "presence_mismatch";
type ProfilePending = "profile_zero_conflict" | "variant_scope_incomplete";
type Pending = "observation_incomplete" | ProfilePending;
const rejected = (reason: Rejection) => ({ verdict: "evidence_rejected" as const, reason });
const incomplete = (reason: Pending) => ({ verdict: "evidence_incomplete" as const, reason });
export type TargetSupplementResult = Exclude<BaselineVerdict, { verdict: "baseline_derived" }> |
  { verdict: "target_supplement_structurally_matched"; supplement: string };

const fileIdentity = (entry: File) => JSON.stringify([entry.run_key, entry.name]);

function compareStage(stageValue: Stage, expectedFiles: File[], tombstonedKeys: Set<string>): Rejection | null {
  const { reported_rows: rows, entries } = stageValue;
  if (rows !== entries.length) return "stage_count_mismatch"; // S07
  if (duplicate(entries.map(fileIdentity))) return "stage_duplicate"; // S08
  if (entries.some(entry => tombstonedKeys.has(entry.run_key))) return "stage_tombstoned"; // S09
  const expected = new Map(expectedFiles.map(entry => [fileIdentity(entry), entry]));
  if (entries.some(entry => !expected.has(fileIdentity(entry)))) return "stage_unexpected"; // S10
  if (entries.length < expectedFiles.length) return "stage_missing"; // S11
  if (entries.some(entry => !same(entry, expected.get(fileIdentity(entry))))) return "stage_facts_mismatch"; // S12 S13
  return null;
}

const comparableProfile = ({ target, table, output_rows, rows_covered, null_count, paths }: Profile) =>
  ({ target, table, output_rows, rows_covered, null_count, paths });

function comparePostRestore(observations: Extract<SupplementRecord, { phase: "post_restore" }>["observations"], expected: Baseline): Rejection | ProfilePending | null {
  const { orphans: observedOrphans, stale_ip_hashes: stale, quality, profiles: measured, presence: measuredPresence } = observations;
  if (observedOrphans.value !== null && Object.values(observedOrphans.value).some(count => count !== 0)) return "orphans_nonzero"; // S14 S15 S16
  if (stale.value !== null && stale.value !== 0) return "stale_ip_hashes_nonzero"; // S17
  if (quality.value !== null && quality.value !== 0) return "quality_nonzero"; // S18
  if (measured.value !== null) {
    const { profiles: observed } = measured.value;
    if (observed[0].null_count !== 0 || observed.some(profile => profile.wrong_type_count !== 0)) return "profile_nonzero"; // S19 S20 S21 S22
    // Expected nonzero type counts conflict with the observed-zero rule. Other fields still compare.
    if (!same(observed.map(comparableProfile), expected.profiles.map(comparableProfile))) return "profile_mismatch"; // S23
  }
  if (measuredPresence.value !== null) {
    const rows = measuredPresence.value.rows;
    if (duplicate(rows.map(entry => entry.row))) return "presence_duplicate"; // S27
    if (!same(rows, expected.presence.rows)) return "presence_mismatch"; // S28 S29 S30
  }
  if (expected.profiles.some(profile => profile.wrong_type_count !== 0)) return "profile_zero_conflict"; // S24
  if (measured.value !== null && measured.value.additional_variant_scope !== "none") return "variant_scope_incomplete"; // S25 S26
  return null;
}

/** Bind actual predecessor outputs and compare only the evidence required for the requested phase. */
export function verifyTargetSupplement(inputs: TargetSupplementInputs, expected: TargetSupplementExpected): TargetSupplementResult {
  const { preflight, reconciliation } = expected;
  if (preflight.source_db !== reconciliation.sourceDb) return rejected("independent_binding_mismatch"); // S31
  if (preflight.capture !== reconciliation.capture) return rejected("independent_binding_mismatch"); // S32
  if (preflight.manifest !== reconciliation.manifest) return rejected("independent_binding_mismatch"); // S33
  if (preflight.attempt !== reconciliation.attempt) return rejected("independent_binding_mismatch"); // S34

  const admission = verifyTargetPreflight(inputs.preflight, preflight);
  if (admission.verdict !== "target_preflight_structurally_eligible") return admission; // S35
  if (admission.preflight !== expected.preflightDigest) return rejected("preflight_digest_mismatch"); // S36

  const reconciled = reconcile(inputs.capture, inputs.manifest, inputs.graph, inputs.reconciliation, reconciliation);
  if (!reconciled.eligible) return reconciled.verdict; // S37
  const derived = deriveBaseline(reconciled);
  if (derived.verdict.verdict !== "baseline_derived") return derived.verdict; // S38
  if (derived.bytes === undefined) return rejected("baseline_invalid"); // S39
  if (derived.verdict.baseline !== expected.baselineDigest) return rejected("baseline_digest_mismatch"); // S40
  if (inputs.baseline.length !== derived.bytes.length) return rejected("baseline_bytes_mismatch"); // S41
  if (!derived.bytes.every((byte, index) => inputs.baseline[index] === byte)) return rejected("baseline_bytes_mismatch"); // S42
  const projection = baselineProjection.safeParse(decode(derived.bytes));
  if (!projection.success) return rejected("baseline_invalid"); // S43

  const parsed = recordSchema.safeParse(decode(inputs.supplement));
  if (!parsed.success) return rejected("schema"); // S44
  const record = parsed.data;
  // The producer encoder preserves the specified profiles and paths tuple order.
  const canonical = baselineBytes(record);
  if (inputs.supplement.length !== canonical.length || !canonical.every((value, index) => inputs.supplement[index] === value)) return rejected("not_canonical"); // S45 S46
  if (record.phase !== expected.phase) return rejected("phase_binding_mismatch"); // S47
  if (record.attempt !== preflight.attempt) return rejected("phase_binding_mismatch"); // S48
  if (record.target_db !== preflight.target_db) return rejected("phase_binding_mismatch"); // S49
  if (record.baseline !== expected.baselineDigest) return rejected("phase_binding_mismatch"); // S50
  if (record.preflight !== expected.preflightDigest) return rejected("phase_binding_mismatch"); // S51
  if (record.session !== expected.session) return rejected("phase_binding_mismatch"); // S52
  if (record.transaction !== expected.transaction) return rejected("phase_binding_mismatch"); // S53

  const observations: { query: string; status: string; value: unknown }[] = Object.values(record.observations);
  if (duplicate(observations.map(entry => entry.query))) return rejected("observation_binding"); // S54
  if (observations.some(({ status, value }) => (status === "observed") !== (value !== null))) return rejected("observation_contradiction"); // S55 S56

  const baseline = projection.data; // S64
  const observedStage = record.observations.stage.value;
  if (observedStage !== null) {
    const expectedFiles = record.phase === "pre_put" ? [] : baseline.stage_files; // S57
    const reason = compareStage(observedStage, expectedFiles, new Set(baseline.tombstones.map(row => row.idempotency_key)));
    if (reason !== null) return rejected(reason);
  }

  if (record.phase === "pre_commit") {
    const { coordination: measured, quality } = record.observations;
    if (quality.value !== null && quality.value !== 0) return rejected("quality_nonzero"); // S58
    if (measured.value !== null) {
      const rows = measured.value;
      if (rows.length !== 1 || rows[0].lock_name !== "cloud_sync_writer") return rejected("coordination_invalid"); // S59 S60
      if (rows[0].write_seq < baseline.coordination_floor) return rejected("coordination_below_floor"); // S61
    }
  }
  if (record.phase === "post_restore") {
    const reason = comparePostRestore(record.observations, baseline);
    if (reason === "profile_zero_conflict" || reason === "variant_scope_incomplete") return incomplete(reason); // S62
    if (reason !== null) return rejected(reason);
  }

  if (observations.some(entry => entry.status !== "observed")) return incomplete("observation_incomplete"); // S63
  return { verdict: "target_supplement_structurally_matched", supplement: sha256Hex(inputs.supplement) };
}
