import { createHash } from "node:crypto";

export const ref = (number: number) => number.toString(16).padStart(64, "0");
export const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
export const manifestBytes = new TextEncoder().encode("synthetic protected manifest\n");
export const expected = {
  cloud: "a".repeat(40), plan: "b".repeat(40), sourceDb: "ROASTPILOT_DEV", backup: ref(1), manifest: hash(manifestBytes),
};
export const tables = [
  "cloud_roasts", "roast_telemetry", "roast_artifacts", "tasting_reviews", "reference_roast_summaries",
  "cloud_sync_coordination", "cloud_roast_tombstones", "cloud_roast_field_revisions",
] as const;
const paths = [
  "started_at_utc", "beans_added_at_utc", "first_crack_at_utc", "beans_dropped_at_utc",
  "development_time_percent", "total_roast_seconds",
];
const rowCounts = [3, 5, 2, 2, 2, 1, 1, 9];
type Statement = {
  ordinal: number; kind: string; table: string | null; query: string; session: string | null;
  transaction: string | null; snapshot: string | null; status: string;
};
type File = { location: string; name: string; backup: string; rows: number; bytes: number;
  retained: { bytes: number; sha256: string } | null };
export function fixture() {
  const session = ref(2), transaction = ref(3), snapshot = ref(4);
  const kinds: [string, string | null][] = [
    ["context_check", null], ["preflight_list", null], ["begin", null], ["enter", null],
    ["s0_txn", null], ["s0_seq", null], ["s0_select", null], ["snapshot", null],
    ...tables.map((table): [string, string | null] => ["copy", table]),
    ["counts", null], ["profile_summary", "cloud_roasts"], ["presence_summary", "cloud_roasts"],
    ["profile_raw", "roast_telemetry"], ["profile_key_patterns", "reference_roast_summaries"],
    ["reference_keys", "reference_roast_summaries"], ["s1_txn", null], ["s1_seq", null],
    ["s1_select", null], ["decision", null], ["commit", null],
  ];
  const statements: Statement[] = kinds.map(([kind, table], i) => ({
    ordinal: i + 1, kind, table, query: ref(100 + i),
    session: i >= 8 && i <= 21 ? session : null,
    transaction: i >= 8 && i <= 21 ? transaction : null,
    snapshot: i >= 8 && i <= 21 ? snapshot : null, status: "succeeded",
  }));
  const exports = tables.map((table, index) => {
    const chunks = index === 1 ? [3, 2] : [rowCounts[index]];
    const location = "tables/" + table + "/";
    const files: File[] = chunks.map((rows, part) => ({
      location, name: table + "-" + part + ".parquet", backup: expected.backup, rows, bytes: 100 + index + part,
      retained: { bytes: 100 + index + part, sha256: ref(300 + index * 2 + part) },
    }));
    return { table, destination: location, files };
  });
  return {
    evidence: "roastpilot/c9-c4/capture", version: 1,
    cloud_commit: expected.cloud, plan_commit: expected.plan, source_db: expected.sourceDb,
    backup: expected.backup, manifest: expected.manifest, session,
    context: { role: "ROASTPILOT_ADMIN", database: expected.sourceDb, schema: "APP" },
    preflight_files: 0,
    boundary: { s0_txn: transaction, s0_seq: 9, s1_txn: transaction, s1_seq: 9, decision: "ACCEPT" },
    snapshot, statements,
    counts: tables.map((table, index) => ({ table, rows: rowCounts[index] })),
    exports,
    listing: exports.flatMap((exp) => exp.files.map(({ location, name, bytes }) => ({ location, name, bytes }))),
    profiles: [
      { target: "summary", table: "cloud_roasts", output_rows: 1, rows_covered: 3, null_count: 0, wrong_type_count: 0,
        paths: paths.map((path) => ({ path, count: 1 })) },
      { target: "raw", table: "roast_telemetry", output_rows: 1, rows_covered: 5, null_count: 0, wrong_type_count: 0, paths: [] },
      { target: "key_patterns", table: "reference_roast_summaries", output_rows: 1, rows_covered: 2, null_count: 0, wrong_type_count: 0, paths: [] },
    ],
    presence: { rows: [
      { row: ref(400), present: "110000" }, { row: ref(401), present: "001100" }, { row: ref(402), present: "000011" },
    ] },
    reference_keys: [{ key: ref(500), values: ref(600) }, { key: ref(501), values: ref(601) }],
  };
}
export type Fixture = ReturnType<typeof fixture>;
export const encode = (input: unknown) => new TextEncoder().encode(JSON.stringify(input) + "\n");
export function canonical(input: Fixture) {
  const byString = (a: string, b: string) => a < b ? -1 : Number(a !== b);
  const rank = (table: string) => tables.findIndex((name) => name === table);
  return encode({
    ...input,
    statements: [...input.statements].sort((a, b) => a.ordinal - b.ordinal),
    counts: [...input.counts].sort((a, b) => rank(a.table) - rank(b.table)),
    exports: [...input.exports].sort((a, b) => rank(a.table) - rank(b.table))
      .map((exp) => ({ ...exp, files: [...exp.files].sort((a, b) => byString(a.name, b.name)) })),
    listing: [...input.listing].sort((a, b) => byString(a.location, b.location) || byString(a.name, b.name)),
    presence: { rows: [...input.presence.rows].sort((a, b) => byString(a.row, b.row)) },
    reference_keys: [...input.reference_keys].sort((a, b) => byString(a.key, b.key)),
  });
}
