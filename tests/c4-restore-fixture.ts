import { createHash } from "node:crypto";

export const ref = (n: number) => n.toString(16).padStart(64, "0");
export const encode = (v: unknown) => new TextEncoder().encode(JSON.stringify(v) + "\n");
export const hash = (v: Uint8Array) => createHash("sha256").update(v).digest("hex");
const framed = (s: string) => hash(new TextEncoder().encode(s));
export const tables = ["cloud_roasts", "roast_telemetry", "roast_artifacts", "tasting_reviews", "reference_roast_summaries", "cloud_sync_coordination", "cloud_roast_tombstones", "cloud_roast_field_revisions"];
const paths = ["started_at_utc", "beans_added_at_utc", "first_crack_at_utc", "beans_dropped_at_utc", "development_time_percent", "total_roast_seconds"];
export const fields = ["operator_rating", "operator_notes", "contributed_to_learning"];
export const manifest = new TextEncoder().encode("synthetic original manifest\n");
// Independent fixture encoder: it deliberately imports no production code.
export function canonical(v: unknown): Uint8Array {
  const walk = (x: unknown, key: string): unknown => {
    if (Array.isArray(x)) {
      const ordered = x.map((item) => walk(item, ""));
      if (key !== "statements" && key !== "paths") ordered.sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : Number(JSON.stringify(a) !== JSON.stringify(b)));
      return ordered;
    }
    return x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, value]) => [k, walk(value, k)])) : x;
  };
  return encode(walk(v, ""));
}
export function fixture() {
  const session = ref(2), txn = ref(3), snapshot = ref(4);
  const roasts = ["A", "B", "C"].map((id, i) => ({ id, idempotency_key: "synthetic-key-" + id, public_slug: "synthetic-slug-" + id, bean_origin: "synthetic-origin", roast_level: "synthetic-level", operator_rating: 3 as number | null, operator_notes: i === 0 ? "" : null as string | null, contributed_to_learning: true, summary_type: "OBJECT", paths: paths.map((path, j) => ({ path, state: j === i && i < 2 ? "null" : "absent", text: null as string | null })) }));
  const revisions = roasts.flatMap((r) => fields.map((field_name) => ({ cloud_roast_id: r.id, field_name, accepted_revision: 0, accepted_write_seq: 5 })));
  const tombstones = [{ cloud_roast_id: null as string | null, idempotency_key: "synthetic-old-key", public_slug: "synthetic-old-slug", deletion_write_seq: null as number | null }];
  const counts = [3, 3, 2, 3, 2, 1, 1, 9];
  const exports = tables.map((table, i) => ({ table, destination: `tables/${table}/`, files: [{ location: `tables/${table}/`, name: `synthetic-${i}.parquet`, backup: ref(1), rows: counts[i], bytes: 100 + i, retained: { bytes: 100 + i, sha256: ref(300 + i) } as { bytes: number; sha256: string } | null }] }));
  const sourceFiles = tables.map((table, i) => ({ table, location: `tables/${table}/`, name: `synthetic-${i}.parquet`, bytes: 100 + i, sha256: ref(300 + i) }));
  const captureKinds: [string, string | null][] = [["context_check", null], ["preflight_list", null], ["begin", null], ["enter", null], ["s0_txn", null], ["s0_seq", null], ["s0_select", null], ["snapshot", null], ...tables.map((t): [string, string] => ["copy", t]), ["counts", null], ["profile_summary", tables[0]], ["presence_summary", tables[0]], ["profile_raw", tables[1]], ["profile_key_patterns", tables[4]], ["reference_keys", tables[4]], ["s1_txn", null], ["s1_seq", null], ["s1_select", null], ["decision", null], ["commit", null]];
  const u = { evidence: "roastpilot/c9-c4/capture", version: 1, cloud_commit: "a".repeat(40), plan_commit: "b".repeat(40), source_db: "ROASTPILOT_DEV", backup: ref(1), manifest: hash(manifest), session,
    context: { role: "ROASTPILOT_ADMIN", database: "ROASTPILOT_DEV", schema: "APP" }, preflight_files: 0, boundary: { s0_txn: txn, s0_seq: 9, s1_txn: txn, s1_seq: 9, decision: "ACCEPT" }, snapshot,
    statements: captureKinds.map(([kind, table], i) => ({ ordinal: i + 1, kind, table, query: ref(100 + i), session: i >= 8 && i <= 21 ? session : null, transaction: i >= 8 && i <= 21 ? txn : null, snapshot: i >= 8 && i <= 21 ? snapshot : null, status: "succeeded" })),
    counts: tables.map((table, i) => ({ table, rows: counts[i] })), exports, listing: exports.flatMap((e) => e.files.map(({ location, name, bytes }) => ({ location, name, bytes }))),
    profiles: [{ target: "summary", table: tables[0], output_rows: 1, rows_covered: 3, null_count: 0, wrong_type_count: 0, paths: paths.map((path, i) => ({ path, count: i < 2 ? 1 : 0 })) }, { target: "raw", table: tables[1], output_rows: 1, rows_covered: 3, null_count: 0, wrong_type_count: 0, paths: [] }, { target: "key_patterns", table: tables[4], output_rows: 1, rows_covered: 2, null_count: 0, wrong_type_count: 0, paths: [] }],
    presence: { rows: roasts.map((r, i) => ({ row: framed("roastpilot/c9-c4/roast-row/v1\n" + r.id), present: i === 0 ? "100000" : i === 1 ? "010000" : "000000" })).sort((a, b) => a.row < b.row ? -1 : 1) },
    reference_keys: ["synthetic-level", "synthetic-other"].map((level, i) => ({ key: framed("roastpilot/c9-c4/summary-key/v1\n" + JSON.stringify(["synthetic-origin", level])), values: ref(500 + i) })).sort((a, b) => a.key < b.key ? -1 : 1) };
  const g = { evidence: "roastpilot/c9-c4/restore-graph", version: 1, cloud_commit: "c".repeat(40), plan_commit: "d".repeat(40), source_db: "ROASTPILOT_DEV", capture: "", manifest: hash(manifest), roasts,
    telemetry: roasts.map((r) => ({ roast_id: r.id, elapsed_s: "1", bean_temp_c: "90" as string | null, raw_state: "OBJECT" })), artifacts: roasts.slice(0, 2).map((r) => ({ roast_id: r.id, kind: "synthetic", stage_path: "synthetic/" + r.id })), reviews: roasts.map((r) => ({ roast_id: r.id, score: 3 })),
    summaries: ["synthetic-level", "synthetic-other"].map((roast_level) => ({ bean_origin: "synthetic-origin", roast_level, key_patterns_state: "ARRAY" })), coordination: [{ lock_name: "cloud_sync_writer", write_seq: 0 }], tombstones, revisions, source_files: sourceFiles, stage_files: roasts.slice(0, 2).map((r, i) => ({ run_key: r.id, name: "synthetic.json", bytes: 10, sha256: ref(600 + i) })) };
  const obsKinds = ["context_check", "begin", "enter", "s0_txn", "s0_seq", "s0_select", "tombstone_read", "revision_read", "s1_txn", "s1_seq", "s1_select", "decision", "commit"];
  const p = { evidence: "roastpilot/c9-c4/restore-reconciliation", version: 1, cloud_commit: g.cloud_commit, plan_commit: g.plan_commit, source_db: "ROASTPILOT_DEV", capture: "", manifest: hash(manifest), attempt: ref(700), observation: "observed", session: ref(701) as string | null,
    context: { role: "ROASTPILOT_ADMIN", database: "ROASTPILOT_DEV", schema: "APP" } as { role: string; database: string; schema: string } | null,
    boundary: { s0_txn: ref(702), s0_seq: 11, s1_txn: ref(702), s1_seq: 11, decision: "ACCEPT" } as { s0_txn: string; s0_seq: number; s1_txn: string; s1_seq: number; decision: string } | null,
    statements: obsKinds.map((kind, i) => ({ ordinal: i + 1, kind, query: ref(800 + i), session: i === 6 || i === 7 ? ref(701) : null, transaction: i === 6 || i === 7 ? ref(702) : null, status: "succeeded" })),
    tombstones: [...structuredClone(tombstones), { cloud_roast_id: "B", idempotency_key: roasts[1].idempotency_key, public_slug: roasts[1].public_slug, deletion_write_seq: 10 }, { cloud_roast_id: null, idempotency_key: "synthetic-new-key", public_slug: "synthetic-new-slug", deletion_write_seq: 10 }] as typeof tombstones | null,
    revisions: structuredClone(revisions.filter((r) => r.cloud_roast_id !== "B")) as typeof revisions | null };
  const f = { u, g, p };
  rebind(f);
  return f;
}
export type Fixture = ReturnType<typeof fixture>;
export function captureBytes(f: Fixture) { return encode({ ...f.u, listing: [...f.u.listing].sort((a, b) => a.location < b.location ? -1 : a.location > b.location ? 1 : a.name < b.name ? -1 : 1) }); }
export function rebind(f: Fixture) { f.g.capture = f.p.capture = hash(captureBytes(f)); }
export function unchanged(f: Fixture) { f.p.tombstones = structuredClone(f.g.tombstones); f.p.revisions = structuredClone(f.g.revisions); return f; }
export function expected(f: Fixture) { return { cloud: "c".repeat(40), plan: "d".repeat(40), captureCloud: "a".repeat(40), capturePlan: "b".repeat(40), sourceDb: "ROASTPILOT_DEV", backup: ref(1), capture: hash(captureBytes(f)), manifest: hash(manifest), attempt: ref(700), graph: hash(canonical(f.g)), reconciliation: hash(canonical(f.p)) }; }
export function argv(f: Fixture) { const e = expected(f); return ["--expected-cloud-commit", e.cloud, "--expected-plan-commit", e.plan, "--capture-cloud-commit", e.captureCloud, "--capture-plan-commit", e.capturePlan, "--expected-source-db", e.sourceDb, "--expected-backup", e.backup, "--expected-capture", e.capture, "--expected-manifest", e.manifest, "--expected-attempt", e.attempt, "--expected-graph", e.graph, "--expected-reconciliation", e.reconciliation, "--capture-evidence", "capture", "--manifest", "manifest", "--captured-graph", "graph", "--reconciliation", "packet"]; }
