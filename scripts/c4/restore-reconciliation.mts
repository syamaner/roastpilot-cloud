import { z } from "zod";
import { sha256Hex, verifyCaptureEvidence } from "./capture-evidence.mts";
import { canonicalBytes, checkCaptured, checkGraph, commit, database, decode, duplicate, exact, fields, integer, overlap, ref, revision, same, tombstone, type Bindings, type Capture, type Graph, type Tombstone } from "./restore-graph.mts";

const kinds = ["context_check", "begin", "enter", "s0_txn", "s0_seq", "s0_select", "tombstone_read", "revision_read", "s1_txn", "s1_seq", "s1_select", "decision", "commit", "rollback"] as const;
const packetSchema = z.strictObject({
  evidence: z.literal("roastpilot/c9-c4/restore-reconciliation"), version: z.literal(1), cloud_commit: commit, plan_commit: commit, source_db: database, capture: ref, manifest: ref, attempt: ref,
  observation: z.enum(["observed", "unreachable"]), session: ref.nullable(),
  context: z.strictObject({ role: z.literal("ROASTPILOT_ADMIN"), database, schema: z.literal("APP") }).nullable(),
  boundary: z.strictObject({ s0_txn: ref, s0_seq: integer.min(1), s1_txn: ref, s1_seq: integer.min(1), decision: z.enum(["ACCEPT", "REJECT"]) }).nullable(),
  statements: z.array(z.strictObject({ ordinal: integer, kind: z.enum(kinds), query: ref, session: ref.nullable(), transaction: ref.nullable(), status: z.enum(["succeeded", "failed", "indeterminate"]) })),
  tombstones: z.array(tombstone).nullable(), revisions: z.array(revision).nullable(),
}).refine((p) => p.observation === "observed" ? p.session !== null && p.context !== null && p.boundary !== null && p.tombstones !== null && p.revisions !== null : p.session === null && p.context === null && p.boundary === null && p.tombstones === null && p.revisions === null && p.statements.length === 0);
export type Packet = z.infer<typeof packetSchema>;
export type Expected = Bindings & { backup: string; captureCloud: string; capturePlan: string; attempt: string; graph: string; reconciliation: string };
export type Verdict = { verdict: "evidence_rejected" | "evidence_incomplete" | "reconciliation_stopped"; reason: string } | { verdict: "reconciliation_structurally_eligible"; reconciliation: string };
const eligibleBrand: unique symbol = Symbol("restore-reconciliation-eligible");
export type DeepReadonly<T> = { readonly [K in keyof T]: DeepReadonly<T[K]> };
export type EligibleResult = DeepReadonly<{ [eligibleBrand]: true; bindings: Expected; eligible: true; verdict: Extract<Verdict, { verdict: "reconciliation_structurally_eligible" }>; graph: Graph; retained: string[]; excluded: string[]; expected_tombstones: Tombstone[]; captured_s1: number }>;
const issued = new WeakSet<EligibleResult>();
/** Check the actual in-process issuer identity, including against branded copies. */
export function isIssuedEligibility(input: EligibleResult): boolean { return issued.has(input); }
// Only reconciler-owned JSON/schema objects and newly allocated arrays enter here.
function deepFreeze<T>(value: T): DeepReadonly<T> {
  if (value !== null && typeof value === "object") { // S02
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value as DeepReadonly<T>;
}
export type ProtectedResult = EligibleResult | { eligible: false; verdict: Exclude<Verdict, { verdict: "reconciliation_structurally_eligible" }>; graph?: never; retained?: never; excluded?: never; expected_tombstones?: never; captured_s1?: never };
const reject = (reason: string): ProtectedResult => ({ eligible: false, verdict: { verdict: "evidence_rejected", reason } });
const stop = (reason: string): ProtectedResult => ({ eligible: false, verdict: { verdict: "reconciliation_stopped", reason } });
function checkPacket(bytes: Uint8Array, e: Expected): Packet | string {
  const parsed = packetSchema.safeParse(decode(bytes));
  if (!parsed.success) return "schema";
  const p = parsed.data;
  if (!canonicalBytes(bytes, p)) return "not_canonical"; // N01
  if (p.cloud_commit !== e.cloud) return "binding_mismatch"; // N02
  if (p.plan_commit !== e.plan) return "binding_mismatch"; // N03
  if (p.source_db !== e.sourceDb) return "binding_mismatch"; // N04
  if (p.capture !== e.capture) return "binding_mismatch"; // N05
  if (p.manifest !== e.manifest) return "binding_mismatch"; // N06
  if (p.attempt !== e.attempt) return "binding_mismatch"; // N07
  return p;
}
/** Verify protected offline inputs; the public verdict never conveys operator acceptance. */
export function reconcile(captureBytes: Uint8Array, manifest: Uint8Array, graphBytes: Uint8Array, packetBytes: Uint8Array, expected: Expected): ProtectedResult {
  const e: Readonly<Expected> = Object.freeze({ cloud: expected.cloud, plan: expected.plan, captureCloud: expected.captureCloud, capturePlan: expected.capturePlan, sourceDb: expected.sourceDb, backup: expected.backup, capture: expected.capture, manifest: expected.manifest, attempt: expected.attempt, graph: expected.graph, reconciliation: expected.reconciliation });
  if (sha256Hex(captureBytes) !== e.capture) return reject("capture_unverified"); // A03
  if (sha256Hex(manifest) !== e.manifest) return reject("capture_unverified"); // A04
  const verified = verifyCaptureEvidence(captureBytes, { cloud: e.captureCloud, plan: e.capturePlan, sourceDb: e.sourceDb, backup: e.backup, manifest: e.manifest });
  if (verified.verdict !== "evidence_structurally_complete") return reject("capture_unverified"); // A05
  if (sha256Hex(graphBytes) !== e.graph) return reject("binding_mismatch"); // A06
  if (sha256Hex(packetBytes) !== e.reconciliation) return reject("binding_mismatch"); // A07
  const g = checkGraph(graphBytes, e);
  if (typeof g === "string") return reject(g);
  const p = checkPacket(packetBytes, e);
  if (typeof p === "string") return reject(p);
  // Safe only after the unchanged verifier has admitted the entire U3a record.
  const u = decode(captureBytes) as Capture;
  const captured = checkCaptured(g, u);
  if (captured !== null) return reject(captured);
  if (p.observation === "unreachable") return { eligible: false, verdict: { verdict: "evidence_incomplete", reason: "source_unobserved" } }; // P01
  if (p.session === u.session) return reject("observation_binding"); // O01
  if (duplicate(p.statements.map((s) => s.query)) || p.statements.some((s) => u.statements.some((c) => c.query === s.query))) return reject("observation_binding"); // O02
  if (p.statements.length !== 13 || p.statements.some((s, i) => s.ordinal !== i + 1 || (i === 12 ? s.kind !== "commit" && s.kind !== "rollback" : s.kind !== kinds[i]))) return reject("observation_binding"); // O03
  // Observed schema and exact OBS establish non-null context/boundary.
  const b = p.boundary!;
  if ((b.decision === "ACCEPT") !== (b.s0_txn === b.s1_txn && b.s0_seq === b.s1_seq)) return reject("observation_binding"); // O04
  if ((b.decision === "ACCEPT") !== (p.statements.at(-1)?.kind === "commit")) return reject("observation_binding"); // O05
  if (p.statements.some((s) => s.ordinal === 7 || s.ordinal === 8 ? s.session !== p.session || s.transaction !== b.s0_txn : s.session !== null || s.transaction !== null)) return reject("observation_binding"); // O07
  if (p.context!.database !== e.sourceDb) return reject("observation_binding"); // O08
  if (p.statements.some((s) => s.status !== "succeeded") || b.decision !== "ACCEPT") return reject("observation_rejected"); // O06
  const s1 = u.boundary.s1_seq, observed = b.s0_seq;
  if (observed <= s1) return stop("source_discontinuity"); // C01
  const ts = p.tombstones!, rv = p.revisions!;
  if (duplicate(ts.map((t) => t.idempotency_key)) || duplicate(ts.map((t) => t.public_slug)) || duplicate(ts.filter((t) => t.cloud_roast_id !== null).map((t) => t.cloud_roast_id))) return stop("source_integrity"); // Q01
  const sourceIds = new Set(rv.map((r) => r.cloud_roast_id));
  if ([...sourceIds].some((id) => { const rows = rv.filter((r) => r.cloud_roast_id === id); return rows.length !== 3 || duplicate(rows.map((r) => r.field_name)) || rows.some((r) => !fields.some((f) => f === r.field_name) || r.accepted_write_seq > observed); })) return stop("source_integrity"); // Q02
  if (g.tombstones.some((t) => !ts.some((s) => s.idempotency_key === t.idempotency_key && same(s, t)))) return stop("source_discontinuity"); // R01
  const newer = ts.filter((t) => !g.tombstones.some((c) => c.idempotency_key === t.idempotency_key));
  if (newer.some((t) => t.deletion_write_seq === null || t.deletion_write_seq <= s1 || t.deletion_write_seq > observed)) return stop("source_discontinuity"); // R02
  if (newer.some((t) => g.roasts.some((r) => overlap(t, r) && !exact(t, r)))) return stop("ambiguous_identity"); // R03
  const excluded = g.roasts.filter((r) => newer.some((t) => exact(t, r))).map((r) => r.id);
  if (rv.some((r) => excluded.includes(r.cloud_roast_id))) return stop("source_integrity"); // R04
  if (rv.some((r) => !g.roasts.some((c) => c.id === r.cloud_roast_id))) return stop("source_only_identity"); // R05
  const retained = g.roasts.filter((r) => !excluded.includes(r.id)).map((r) => r.id);
  if (rv.some((r) => retained.includes(r.cloud_roast_id) && r.accepted_write_seq > s1)) return stop("newer_acknowledgement"); // R06
  if (retained.some((id) => !same(g.revisions.filter((r) => r.cloud_roast_id === id), rv.filter((r) => r.cloud_roast_id === id)))) return stop("changed_revision"); // R07
  const result = deepFreeze<EligibleResult>({ [eligibleBrand]: true, bindings: e, eligible: true, captured_s1: s1, verdict: { verdict: "reconciliation_structurally_eligible", reconciliation: sha256Hex(packetBytes) }, graph: g, retained, excluded, expected_tombstones: [...g.tombstones, ...newer] });
  issued.add(result);
  return result;
}
