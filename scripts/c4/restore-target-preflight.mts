/** Offline admission of a protected pre-load observation, never restore acceptance. */
import { z } from "zod";
import { sha256Hex } from "./capture-evidence.mts";
import { canonicalBytes, commit, database, duplicate, integer, ref, text } from "./restore-graph.mts";
import type { DeepReadonly } from "./restore-reconciliation.mts";

const identifier = text.regex(/^[A-Z_][A-Z0-9_$]*$/);
const status = z.enum(["observed", "unobserved", "failed", "indeterminate"]);
const observation = <T extends z.ZodType>(value: T) =>
  z.strictObject({ query: ref, status, value: value.nullable() });

const context = z.strictObject({ database: identifier, schema: identifier, owner_role: identifier }); // T02
const counts = z.strictObject({
  cloud_roasts: integer,
  roast_telemetry: integer,
  roast_artifacts: integer,
  tasting_reviews: integer,
  reference_roast_summaries: integer,
  cloud_roast_tombstones: integer,
  cloud_roast_field_revisions: integer,
});
const coordination = z.array(z.strictObject({ lock_name: text, write_seq: integer })); // T36
const bindings = z.strictObject({
  cloud_commit: commit,
  plan_commit: commit,
  source_db: database,
  target_db: identifier, // T37
  capture: ref,
  manifest: ref,
  attempt: ref,
  session: ref,
  transaction: ref,
});
const preflight = z.strictObject({
  evidence: z.literal("roastpilot/c9-c4/restore-target-preflight"),
  version: z.literal(1),
  ...bindings.shape,
  observations: z.strictObject({
    context: observation(context),
    table_counts: observation(counts),
    coordination: observation(coordination),
    stage: observation(integer),
  }),
});
type Evidence = z.infer<typeof preflight>;
export type TargetPreflightExpected = Readonly<z.infer<typeof bindings> & { owner_role: string }>;

type RejectedReason = "schema" | "not_canonical" | "binding_mismatch" | "observation_binding" |
  "observation_contradiction" | "wrong_context" | "nonempty_table" | "nonempty_stage" | "wrong_coordination";
type PendingReason = "same_name_authority" | "observation_incomplete";
type Rejected = { verdict: "evidence_rejected"; reason: RejectedReason };
type Pending = { verdict: "evidence_incomplete"; reason: PendingReason };
export type TargetPreflightResult = Rejected | Pending | DeepReadonly<{
  verdict: "target_preflight_structurally_eligible";
  preflight: string;
  /** Protected observations for the in-process composer only. */
  facts: Evidence;
}>;

const rejected = (reason: RejectedReason): Rejected => ({ verdict: "evidence_rejected", reason });
const pending = (reason: PendingReason): Pending => ({ verdict: "evidence_incomplete", reason });

function decode(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes)); // T01
  } catch {
    return undefined;
  }
}

function freeze<T>(value: T): DeepReadonly<T> {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freeze(child); // T38
    Object.freeze(value);
  }
  return value as DeepReadonly<T>;
}

/** Check canonical bytes, independent expectations and the closed pre-load verdict order. */
export function verifyTargetPreflight(bytes: Uint8Array, expected: TargetPreflightExpected): TargetPreflightResult {
  const parsed = preflight.safeParse(decode(bytes));
  if (!parsed.success) return rejected("schema");
  const evidence = parsed.data;
  if (!canonicalBytes(bytes, evidence)) return rejected("not_canonical"); // T03 T04

  if (evidence.cloud_commit !== expected.cloud_commit) return rejected("binding_mismatch"); // T05
  if (evidence.plan_commit !== expected.plan_commit) return rejected("binding_mismatch"); // T06
  if (evidence.source_db !== expected.source_db) return rejected("binding_mismatch"); // T07
  if (evidence.target_db !== expected.target_db) return rejected("binding_mismatch"); // T08
  if (evidence.capture !== expected.capture) return rejected("binding_mismatch"); // T09
  if (evidence.manifest !== expected.manifest) return rejected("binding_mismatch"); // T10
  if (evidence.attempt !== expected.attempt) return rejected("binding_mismatch"); // T11
  if (evidence.session !== expected.session) return rejected("binding_mismatch"); // T12
  if (evidence.transaction !== expected.transaction) return rejected("binding_mismatch"); // T13

  const observations = Object.values(evidence.observations);
  if (duplicate(observations.map(({ query }) => query))) return rejected("observation_binding"); // T14
  if (observations.some(({ status, value }) => (status === "observed") !== (value !== null))) return rejected("observation_contradiction"); // T15 T16

  const { context, table_counts, coordination, stage } = evidence.observations; // T35
  if (context.value !== null) {
    if (context.value.database !== expected.target_db) return rejected("wrong_context"); // T17
    if (context.value.schema !== "APP") return rejected("wrong_context"); // T18
    if (context.value.owner_role !== expected.owner_role) return rejected("wrong_context"); // T19
    if (context.value.owner_role === "PUBLIC_WEB") return rejected("wrong_context"); // T20
    if (context.value.owner_role === "ROASTPILOT_AGENT") return rejected("wrong_context"); // T21
  }
  if (table_counts.value !== null && Object.values(table_counts.value).some(count => count !== 0)) return rejected("nonempty_table"); // T22 T23 T24 T25 T26 T27 T28
  if (stage.value !== null && stage.value !== 0) return rejected("nonempty_stage"); // T29
  if (coordination.value !== null) {
    if (coordination.value.length !== 1) return rejected("wrong_coordination"); // T30 T31
    if (coordination.value.some(row => row.lock_name !== "cloud_sync_writer")) return rejected("wrong_coordination"); // T32
  }

  if (evidence.target_db === evidence.source_db) return pending("same_name_authority"); // T33
  if (observations.some(({ status }) => status !== "observed")) return pending("observation_incomplete"); // T34
  return freeze({ verdict: "target_preflight_structurally_eligible", preflight: sha256Hex(bytes), facts: evidence } as const);
}
