import { z } from "zod";
import { isCommit, isRef, sha256Hex } from "./capture-evidence.mts";

const wellFormed = (s: string) => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(s);
export const text = z.string().refine(wellFormed);
export const identity = text.min(1).max(256);
export const integer = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const ref = text.refine(isRef);
export const commit = text.refine(isCommit);
export const database = z.enum(["ROASTPILOT", "ROASTPILOT_DEV"]);
export const fields = ["operator_rating", "operator_notes", "contributed_to_learning"] as const;
export const tables = ["cloud_roasts", "roast_telemetry", "roast_artifacts", "tasting_reviews", "reference_roast_summaries", "cloud_sync_coordination", "cloud_roast_tombstones", "cloud_roast_field_revisions"] as const;
const paths = ["started_at_utc", "beans_added_at_utc", "first_crack_at_utc", "beans_dropped_at_utc", "development_time_percent", "total_roast_seconds"] as const;
const float = text.refine((s) => ["-0", "NaN", "Infinity", "-Infinity"].includes(s) || (s.length > 0 && String(Number(s)) === s));
const numberToken = (s: string) => s.length <= 128 && /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/.test(s);
const path = <T extends typeof paths[number]>(p: T) => z.strictObject({ path: z.literal(p), state: z.enum(["absent", "null", "string", "number", "other"]), text: text.nullable() }).refine((p) => p.state === "string" ? p.text !== null : p.state === "number" ? p.text !== null && numberToken(p.text) : p.text === null);
export const tombstone = z.strictObject({ cloud_roast_id: identity.nullable(), idempotency_key: identity, public_slug: identity, deletion_write_seq: integer.nullable() });
export const revision = z.strictObject({ cloud_roast_id: identity, field_name: text, accepted_revision: integer, accepted_write_seq: integer });
const name = text.refine((s) => /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,127}$/.test(s) && !s.includes(".."));
export const graphSchema = z.strictObject({
  evidence: z.literal("roastpilot/c9-c4/restore-graph"), version: z.literal(1), cloud_commit: commit, plan_commit: commit, source_db: database, capture: ref, manifest: ref,
  roasts: z.array(z.strictObject({ id: identity, idempotency_key: identity, public_slug: identity, bean_origin: text.nullable(), roast_level: text.nullable(), operator_rating: integer.nullable(), operator_notes: text.nullable(), contributed_to_learning: z.boolean(), summary_type: z.enum(["OBJECT", "OTHER"]), paths: z.tuple([path(paths[0]), path(paths[1]), path(paths[2]), path(paths[3]), path(paths[4]), path(paths[5])]) }).refine((r) => r.summary_type === "OBJECT" || r.paths.every((p) => p.state === "absent"))),
  telemetry: z.array(z.strictObject({ roast_id: identity, elapsed_s: float, bean_temp_c: float.nullable(), raw_state: z.enum(["NULL", "OBJECT", "OTHER"]) })),
  artifacts: z.array(z.strictObject({ roast_id: identity, kind: text, stage_path: text })), reviews: z.array(z.strictObject({ roast_id: identity, score: integer })),
  summaries: z.array(z.strictObject({ bean_origin: text, roast_level: text, key_patterns_state: z.enum(["NULL", "ARRAY", "OTHER"]) })),
  coordination: z.array(z.strictObject({ lock_name: text, write_seq: integer })), tombstones: z.array(tombstone), revisions: z.array(revision),
  source_files: z.array(z.strictObject({ table: z.enum(tables), location: text, name, bytes: integer.min(1), sha256: ref })),
  stage_files: z.array(z.strictObject({ run_key: text, name: text, bytes: integer.min(1), sha256: ref })),
});
export type Graph = z.infer<typeof graphSchema>;
export type Tombstone = z.infer<typeof tombstone>;
export type Revision = z.infer<typeof revision>;
export type Bindings = { cloud: string; plan: string; sourceDb: string; capture: string; manifest: string };
export type Capture = { counts: { table: string; rows: number }[]; presence: { rows: { row: string; present: string }[] }; profiles: { null_count: number; wrong_type_count: number; paths: { path: string; count: number }[] }[]; reference_keys: { key: string }[]; exports: { table: string; files: { location: string; name: string; bytes: number; retained: { bytes: number; sha256: string } }[] }[]; boundary: { s1_seq: number }; session: string; statements: { query: string }[] };
export const digestText = (s: string) => sha256Hex(new TextEncoder().encode(s));
export const duplicate = (a: readonly unknown[]) => new Set(a).size !== a.length;
export const sameSet = (a: readonly string[], b: readonly string[]) => new Set(a).size === new Set(b).size && a.every((v) => b.includes(v));
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const overlap = (t: Tombstone, r: Graph["roasts"][number]) => t.idempotency_key === r.idempotency_key || t.public_slug === r.public_slug || (t.cloud_roast_id !== null && t.cloud_roast_id === r.id);
export const exact = (t: Tombstone, r: Graph["roasts"][number]) => t.cloud_roast_id !== null && t.cloud_roast_id === r.id && t.idempotency_key === r.idempotency_key && t.public_slug === r.public_slug;
// Zod reconstructs declared key order; only OBS and fixed path tuples retain order.
export function canonical(value: unknown): Uint8Array {
  function order(v: unknown, k: string): unknown {
    if (Array.isArray(v)) {
      const a = v.map((item) => order(item, ""));
      return k === "statements" || k === "paths" ? a : a.sort((x, y) => JSON.stringify(x) < JSON.stringify(y) ? -1 : Number(JSON.stringify(x) !== JSON.stringify(y)));
    }
    if (v !== null && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, order(x, k)]));
    return v;
  }
  return new TextEncoder().encode(JSON.stringify(order(value, "")) + "\n");
}
export function decode(bytes: Uint8Array): unknown {
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes)); } catch { return undefined; }
}
export const canonicalBytes = (bytes: Uint8Array, value: unknown) => {
  const encoded = canonical(value);
  return bytes.length === encoded.length && bytes.every((byte, index) => byte === encoded[index]);
};
export function checkGraph(bytes: Uint8Array, expected: Bindings): Graph | string {
  const parsed = graphSchema.safeParse(decode(bytes));
  if (!parsed.success) return "schema";
  const g = parsed.data;
  if (!canonicalBytes(bytes, g)) return "not_canonical"; // G01
  if (g.cloud_commit !== expected.cloud) return "binding_mismatch"; // G02
  if (g.plan_commit !== expected.plan) return "binding_mismatch"; // G03
  if (g.source_db !== expected.sourceDb) return "binding_mismatch"; // G04
  if (g.capture !== expected.capture) return "binding_mismatch"; // G05
  if (g.manifest !== expected.manifest) return "binding_mismatch"; // G06
  return g;
}
export function checkCaptured(g: Graph, u: Capture): string | null {
  const sets = [g.roasts, g.telemetry, g.artifacts, g.reviews, g.summaries, g.coordination, g.tombstones, g.revisions];
  if (tables.some((t, i) => sets[i].length !== u.counts.find((c) => c.table === t)!.rows)) return "capture_mismatch"; // X01
  if (!sameSet(g.roasts.map((r) => digestText("roastpilot/c9-c4/roast-row/v1\n" + r.id)), u.presence.rows.map((r) => r.row))) return "capture_mismatch"; // X02
  if (g.roasts.some((r) => { const row = u.presence.rows.find((p) => p.row === digestText("roastpilot/c9-c4/roast-row/v1\n" + r.id)); return row !== undefined && r.paths.map((p) => p.state !== "absent" ? "1" : "0").join("") !== row.present; })) return "capture_mismatch"; // X03
  if (u.profiles[0].null_count !== 0 || u.profiles[0].wrong_type_count !== g.roasts.filter((r) => r.summary_type === "OTHER").length || u.profiles[0].paths.some((p, i) => p.count !== g.roasts.filter((r) => r.paths[i].state !== "absent").length)) return "capture_mismatch"; // X04
  if (u.profiles[1].null_count !== g.telemetry.filter((r) => r.raw_state === "NULL").length || u.profiles[1].wrong_type_count !== g.telemetry.filter((r) => r.raw_state === "OTHER").length) return "capture_mismatch"; // X05
  if (u.profiles[2].null_count !== g.summaries.filter((r) => r.key_patterns_state === "NULL").length || u.profiles[2].wrong_type_count !== g.summaries.filter((r) => r.key_patterns_state === "OTHER").length) return "capture_mismatch"; // X06
  if (!sameSet(g.summaries.map((r) => digestText("roastpilot/c9-c4/summary-key/v1\n" + JSON.stringify([r.bean_origin, r.roast_level]))), u.reference_keys.map((r) => r.key))) return "capture_mismatch"; // X07
  if (g.coordination[0].lock_name !== "cloud_sync_writer") return "capture_mismatch"; // X08
  const files = u.exports.flatMap((e) => e.files.map((f) => ({ table: e.table, location: f.location, name: f.name, bytes: f.bytes, sha256: f.retained.sha256 })));
  if (g.source_files.length !== files.length || duplicate(g.source_files.map((f) => JSON.stringify([f.location, f.name]))) || !g.source_files.every((f) => files.some((x) => same(f, x)))) return "captured_file_inventory"; // X09
  if (duplicate(g.roasts.map((r) => r.idempotency_key))) return "captured_integrity"; // I02
  if (duplicate(g.roasts.map((r) => r.public_slug))) return "captured_integrity"; // I03
  if (duplicate(g.tombstones.map((r) => r.idempotency_key))) return "captured_integrity"; // I04
  if (duplicate(g.tombstones.map((r) => r.public_slug))) return "captured_integrity"; // I05
  if (duplicate(g.tombstones.filter((r) => r.cloud_roast_id !== null).map((r) => r.cloud_roast_id))) return "captured_integrity"; // I06
  if (g.tombstones.some((t) => g.roasts.some((r) => overlap(t, r)))) return "captured_integrity"; // I07
  const ids = new Set(g.roasts.map((r) => r.id));
  if ([...g.telemetry, ...g.artifacts, ...g.reviews].some((r) => !ids.has(r.roast_id))) return "captured_integrity"; // I08
  if (g.revisions.some((r) => !ids.has(r.cloud_roast_id) || !fields.some((f) => f === r.field_name))) return "captured_revision_scope"; // I10
  if (g.roasts.some((r) => { const rows = g.revisions.filter((v) => v.cloud_roast_id === r.id); return rows.length !== 3 || duplicate(rows.map((v) => v.field_name)); })) return "captured_integrity"; // I09
  if (g.revisions.some((r) => r.accepted_write_seq > u.boundary.s1_seq)) return "captured_integrity"; // I11
  if (g.tombstones.some((r) => r.deletion_write_seq !== null && r.deletion_write_seq > u.boundary.s1_seq)) return "captured_integrity"; // I12
  if (duplicate(g.stage_files.map((f) => JSON.stringify([f.run_key, f.name])))) return "captured_integrity"; // I13
  if (duplicate(g.artifacts.map((a) => a.stage_path))) return "captured_integrity"; // I14
  return null;
}
