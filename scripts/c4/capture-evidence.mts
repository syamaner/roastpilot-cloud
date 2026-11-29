import { createHash } from "node:crypto";
import { z } from "zod";

const HEX = "0123456789abcdef";
const NAME = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_.-";
function token(value: unknown, minimum: number, maximum: number, alphabet: string): value is string {
  return typeof value === "string" && value.length >= minimum && value.length <= maximum
    && Array.from({ length: value.length }, (_, index) => value[index]).every((unit) => alphabet.includes(unit));
}
export const isCommit = (value: unknown): value is string => token(value, 40, 40, HEX);
export const isRef = (value: unknown): value is string => token(value, 64, 64, HEX);
const isName = (value: unknown): value is string =>
  token(value, 1, 128, NAME) && value[0] !== "." && !value.includes("..");
const isPresence = (value: unknown): value is string => token(value, 6, 6, "01");
export const sha256Hex = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const ref = z.string().refine(isRef);
const commit = z.string().refine(isCommit);
const integer = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const database = z.enum(["ROASTPILOT", "ROASTPILOT_DEV"]);
const TABLES = [
  "cloud_roasts", "roast_telemetry", "roast_artifacts", "tasting_reviews",
  "reference_roast_summaries", "cloud_sync_coordination", "cloud_roast_tombstones", "cloud_roast_field_revisions",
] as const;
const PATHS = [
  "started_at_utc", "beans_added_at_utc", "first_crack_at_utc", "beans_dropped_at_utc",
  "development_time_percent", "total_roast_seconds",
] as const;
const table = z.enum(TABLES);
const statement = z.strictObject({
  ordinal: integer,
  kind: z.enum(["context_check", "preflight_list", "begin", "enter", "s0_txn", "s0_seq", "s0_select", "snapshot",
    "copy", "counts", "profile_summary", "presence_summary", "profile_raw", "profile_key_patterns", "reference_keys",
    "s1_txn", "s1_seq", "s1_select", "decision", "commit", "rollback"]),
  table: table.nullable(), query: ref, session: ref.nullable(), transaction: ref.nullable(), snapshot: ref.nullable(),
  status: z.enum(["succeeded", "failed", "indeterminate"]),
});
const file = z.strictObject({
  location: z.string(), name: z.string().refine(isName), backup: ref, rows: integer, bytes: integer.min(1),
  retained: z.strictObject({ bytes: integer, sha256: ref }).nullable(),
});
const pathCount = <T extends typeof PATHS[number]>(path: T) => z.strictObject({ path: z.literal(path), count: integer });
const profileFields = { output_rows: integer, rows_covered: integer, null_count: integer, wrong_type_count: integer };
const schema = z.strictObject({
  evidence: z.literal("roastpilot/c9-c4/capture"), version: z.literal(1),
  cloud_commit: commit, plan_commit: commit, source_db: database, backup: ref, manifest: ref, session: ref,
  context: z.strictObject({ role: z.literal("ROASTPILOT_ADMIN"), database, schema: z.literal("APP") }),
  preflight_files: integer,
  boundary: z.strictObject({ s0_txn: ref, s0_seq: integer.min(1), s1_txn: ref, s1_seq: integer.min(1),
    decision: z.enum(["ACCEPT", "REJECT"]) }),
  snapshot: ref, statements: z.array(statement),
  counts: z.array(z.strictObject({ table, rows: integer })),
  exports: z.array(z.strictObject({ table, destination: z.string(), files: z.array(file) })),
  listing: z.array(z.strictObject({ location: z.string(), name: z.string().refine(isName), bytes: integer.min(1) })),
  profiles: z.tuple([
    z.strictObject({ target: z.literal("summary"), table: z.literal("cloud_roasts"), ...profileFields,
      paths: z.tuple([pathCount(PATHS[0]), pathCount(PATHS[1]), pathCount(PATHS[2]),
        pathCount(PATHS[3]), pathCount(PATHS[4]), pathCount(PATHS[5])]) }),
    z.strictObject({ target: z.literal("raw"), table: z.literal("roast_telemetry"), ...profileFields, paths: z.tuple([]) }),
    z.strictObject({ target: z.literal("key_patterns"), table: z.literal("reference_roast_summaries"),
      ...profileFields, paths: z.tuple([]) }),
  ]),
  presence: z.strictObject({ rows: z.array(z.strictObject({ row: ref, present: z.string().refine(isPresence) })) }),
  reference_keys: z.array(z.strictObject({ key: ref, values: ref })),
});
type Record = z.infer<typeof schema>;
type Statement = z.infer<typeof statement>;
type File = z.infer<typeof file>;
type Expected = { cloud: string; plan: string; sourceDb: string; backup: string; manifest: string };
type Rejection = "schema" | "not_canonical" | "binding_mismatch" | "preflight_nonempty" | "statement_sequence"
  | "query_reuse" | "contradiction" | "capture_rejected" | "statement_binding" | "export_binding" | "file_duplicate"
  | "inventory_mismatch" | "count_mismatch" | "row_mismatch" | "coordination_row" | "profile_mismatch" | "presence_mismatch";
export type CaptureVerdict = { verdict: "evidence_rejected"; reason: Rejection }
  | { verdict: "evidence_incomplete"; reason: "digest_pending" }
  | { verdict: "evidence_structurally_complete"; capture: string };
const rejected = (reason: Rejection): CaptureVerdict => ({ verdict: "evidence_rejected", reason });
const incomplete = (reason: "digest_pending"): CaptureVerdict => ({ verdict: "evidence_incomplete", reason });
const compare = (a: string, b: string) => a < b ? -1 : Number(a !== b);
const byTable = (a: { table: typeof TABLES[number] }, b: { table: typeof TABLES[number] }) =>
  TABLES.indexOf(a.table) - TABLES.indexOf(b.table);

function encodeRecord(record: Record): Uint8Array {
  const ordered = {
    evidence: record.evidence, version: record.version, cloud_commit: record.cloud_commit, plan_commit: record.plan_commit,
    source_db: record.source_db, backup: record.backup, manifest: record.manifest, session: record.session,
    context: { role: record.context.role, database: record.context.database, schema: record.context.schema },
    preflight_files: record.preflight_files,
    boundary: { s0_txn: record.boundary.s0_txn, s0_seq: record.boundary.s0_seq,
      s1_txn: record.boundary.s1_txn, s1_seq: record.boundary.s1_seq, decision: record.boundary.decision },
    snapshot: record.snapshot,
    statements: [...record.statements].sort((a, b) => a.ordinal - b.ordinal).map((s) => ({
      ordinal: s.ordinal, kind: s.kind, table: s.table, query: s.query, session: s.session,
      transaction: s.transaction, snapshot: s.snapshot, status: s.status,
    })),
    counts: [...record.counts].sort(byTable).map(({ table, rows }) => ({ table, rows })),
    exports: [...record.exports].sort(byTable).map((exp) => ({
      table: exp.table, destination: exp.destination,
      files: [...exp.files].sort((a, b) => compare(a.name, b.name)).map((f) => ({
        location: f.location, name: f.name, backup: f.backup, rows: f.rows, bytes: f.bytes,
        retained: f.retained === null ? null : { bytes: f.retained.bytes, sha256: f.retained.sha256 },
      })),
    })),
    listing: [...record.listing].sort((a, b) => compare(a.location, b.location) || compare(a.name, b.name))
      .map(({ location, name, bytes }) => ({ location, name, bytes })),
    profiles: record.profiles.map((p) => ({
      target: p.target, table: p.table, output_rows: p.output_rows, rows_covered: p.rows_covered,
      null_count: p.null_count, wrong_type_count: p.wrong_type_count,
      paths: p.paths.map(({ path, count }) => ({ path, count })),
    })),
    presence: { rows: [...record.presence.rows].sort((a, b) => compare(a.row, b.row)).map(({ row, present }) => ({ row, present })) },
    reference_keys: [...record.reference_keys].sort((a, b) => compare(a.key, b.key)).map(({ key, values }) => ({ key, values })),
  };
  return new TextEncoder().encode(JSON.stringify(ordered) + "\n");
}
const sameBytes = (left: Uint8Array, right: Uint8Array) =>
  left.length === right.length && left.every((value, index) => value === right[index]);
const hasDuplicate = (values: readonly string[]) => new Set(values).size !== values.length;
const sameTables = (values: readonly string[]) => values.length === TABLES.length && values.every((value, i) => value === TABLES[i]);
const fileKey = (file: { location: string; name: string }) => JSON.stringify([file.location, file.name]);
const sameKeySet = (left: string[], right: string[]) => {
  const a = new Set(left);
  const b = new Set(right);
  return a.size === b.size && [...a].every((key) => b.has(key));
};
const allFiles = (record: Record) => record.exports.flatMap((exp) => exp.files);
const countFor = (counts: Record["counts"], table: string) => counts.find((c) => c.table === table)?.rows;
const boundaryEqual = (boundary: Record["boundary"]) => boundary.s0_txn === boundary.s1_txn && boundary.s0_seq === boundary.s1_seq;
const terminalKind = (statements: Statement[]) => statements.at(-1)?.kind;
const readStatements = (record: Record) => record.statements.filter((s) => s.ordinal >= 9 && s.ordinal <= 22);
const otherStatements = (record: Record) => record.statements.filter((s) => s.ordinal < 9 || s.ordinal > 22);
const profileCounts = (profile: Record["profiles"][number]) =>
  [profile.null_count, profile.wrong_type_count, ...profile.paths.map((p) => p.count)];
const tally = (rows: Record["presence"]["rows"], index: number) => rows.filter((r) => r.present[index] === "1").length;
function sumRows(files: File[]): number | null {
  const total = files.reduce((sum, file) => sum + BigInt(file.rows), BigInt(0));
  return total <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(total) : null;
}
const SEQ: readonly [Statement["kind"], Statement["table"]][] = [
  ["context_check", null], ["preflight_list", null], ["begin", null], ["enter", null],
  ["s0_txn", null], ["s0_seq", null], ["s0_select", null], ["snapshot", null],
  ...TABLES.map((table): [Statement["kind"], Statement["table"]] => ["copy", table]),
  ["counts", null], ["profile_summary", "cloud_roasts"], ["presence_summary", "cloud_roasts"],
  ["profile_raw", "roast_telemetry"], ["profile_key_patterns", "reference_roast_summaries"],
  ["reference_keys", "reference_roast_summaries"], ["s1_txn", null], ["s1_seq", null],
  ["s1_select", null], ["decision", null], ["commit", null],
];
function sameSequence(statements: Statement[]): boolean {
  return statements.length === SEQ.length && statements.every((s, i) => s.ordinal === i + 1
    && s.table === SEQ[i][1] && (i === 26 ? s.kind === "commit" || s.kind === "rollback" : s.kind === SEQ[i][0]));
}

export function verifyCaptureEvidence(bytes: Uint8Array, expected: Expected): CaptureVerdict {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes));
  } catch {
    return rejected("schema");
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) return rejected("schema");
  const record = parsed.data;
  if (!sameBytes(bytes, encodeRecord(record))) return rejected("not_canonical");
  if (record.cloud_commit !== expected.cloud) return rejected("binding_mismatch");
  if (record.plan_commit !== expected.plan) return rejected("binding_mismatch");
  if (record.source_db !== expected.sourceDb) return rejected("binding_mismatch");
  if (record.backup !== expected.backup) return rejected("binding_mismatch");
  if (record.manifest !== expected.manifest) return rejected("binding_mismatch");
  if (record.context.database !== record.source_db) return rejected("binding_mismatch");
  if (record.preflight_files !== 0) return rejected("preflight_nonempty");
  if (!sameSequence(record.statements)) return rejected("statement_sequence");
  if (hasDuplicate(record.statements.map((s) => s.query))) return rejected("query_reuse");
  if ((record.boundary.decision === "ACCEPT") !== boundaryEqual(record.boundary)) return rejected("contradiction");
  if ((record.boundary.decision === "ACCEPT") !== (terminalKind(record.statements) === "commit")) return rejected("contradiction");
  if (record.statements.some((s) => s.status !== "succeeded")) return rejected("capture_rejected");
  if (record.boundary.decision !== "ACCEPT") return rejected("capture_rejected");
  if (readStatements(record).some((s) => s.session !== record.session)) return rejected("statement_binding");
  if (readStatements(record).some((s) => s.transaction !== record.boundary.s0_txn)) return rejected("statement_binding");
  if (readStatements(record).some((s) => s.snapshot !== record.snapshot) || otherStatements(record).some((s) => s.session !== null || s.transaction !== null || s.snapshot !== null)) return rejected("statement_binding");
  if (!sameTables(record.exports.map((e) => e.table))) return rejected("export_binding");
  for (const exp of record.exports) {
    if (exp.destination !== `tables/${exp.table}/`) return rejected("export_binding");
    for (const file of exp.files) {
      if (file.location !== `tables/${exp.table}/`) return rejected("export_binding");
      if (file.backup !== record.backup) return rejected("export_binding");
    }
  }
  for (const exp of record.exports) {
    if (hasDuplicate(exp.files.map(fileKey))) return rejected("file_duplicate");
  }
  if (hasDuplicate(record.listing.map(fileKey))) return rejected("file_duplicate");
  if (!sameKeySet(record.listing.map(fileKey), allFiles(record).map(fileKey))) return rejected("inventory_mismatch");
  for (const file of allFiles(record)) {
    const listed = record.listing.find((entry) => fileKey(entry) === fileKey(file))!;
    if (listed.bytes !== file.bytes) return rejected("inventory_mismatch");
    if (file.retained !== null && file.retained.bytes !== file.bytes) return rejected("inventory_mismatch");
  }
  if (!sameTables(record.counts.map((c) => c.table))) return rejected("count_mismatch");
  for (const exp of record.exports) {
    if (sumRows(exp.files) !== countFor(record.counts, exp.table)) return rejected("row_mismatch");
  }
  if (countFor(record.counts, "cloud_sync_coordination") !== 1) return rejected("coordination_row");
  for (const profile of record.profiles) {
    if (profile.output_rows !== 1) return rejected("profile_mismatch");
    if (profile.rows_covered !== countFor(record.counts, profile.table)) return rejected("profile_mismatch");
    if (profileCounts(profile).some((n) => n > profile.rows_covered)) return rejected("profile_mismatch");
  }
  if (record.reference_keys.length !== countFor(record.counts, "reference_roast_summaries")) return rejected("profile_mismatch");
  if (hasDuplicate(record.reference_keys.map((k) => k.key))) return rejected("profile_mismatch");
  if (record.presence.rows.length !== countFor(record.counts, "cloud_roasts")) return rejected("presence_mismatch");
  if (hasDuplicate(record.presence.rows.map((r) => r.row))) return rejected("presence_mismatch");
  const summary = record.profiles[0];
  for (let index = 0; index < summary.paths.length; index++) {
    if (tally(record.presence.rows, index) !== summary.paths[index].count) return rejected("presence_mismatch");
  }
  if (allFiles(record).some((f) => f.retained === null)) return incomplete("digest_pending");
  return { verdict: "evidence_structurally_complete", capture: sha256Hex(bytes) };
}
