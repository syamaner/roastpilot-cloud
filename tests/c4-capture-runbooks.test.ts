import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (file: string) => readFileSync(new URL(`../docs/runbooks/${file}`, import.meta.url), "utf8");
const backup = read("backup-export.md");
const qualification = read("c9-capture-qualification.md");
const profileLead = "Run each source profile as its own statement, in this order, inside the same transaction and snapshot:";
const manifestParagraph = "Bind the complete table-file inventory and each checksum to the protected original capture manifest. Use only previously approved evidence and access procedures. Missing, ambiguous or unsupported observations leave the capture incomplete. Keep the original protection and review-hash deadline. Record the capture's offline evidence and verify it with [the C9-C4 capture qualification procedure](c9-capture-qualification.md). Structural completeness does not qualify the capture.";
function section(book: string, heading: string): string {
  const start = book.indexOf(heading);
  if (start < 0) throw new Error("Missing runbook heading");
  const end = book.indexOf("\n## ", start + heading.length);
  return book.slice(start, end < 0 ? undefined : end);
}
function profileSql(book: string): string {
  const rest = book.split(profileLead);
  if (rest.length !== 2) throw new Error("Missing or duplicate profile lead");
  return rest[1].split("```sql\n")[1].split("```")[0];
}
function validProfiles(sql: string): boolean {
  const statements = sql.split(";").map((s) => s.trim()).filter(Boolean);
  const expected = ["cloud_roasts", "cloud_roasts", "roast_telemetry", "reference_roast_summaries", "reference_roast_summaries"];
  if (statements.length !== 5) return false;
  if (!statements.every((s, i) => s.includes("FROM app." + expected[i] + " AT(TIMESTAMP => $backup_snapshot_ts)"))) return false;
  const froms = [...sql.matchAll(/\bFROM\s+([^\s]+)\s+AT\(TIMESTAMP => \$backup_snapshot_ts\)/g)];
  if (froms.length !== 5 || froms.some((m) => !m[1].startsWith("app."))) return false;
  return (sql.match(/COUNT_IF\(/g) ?? []).length === (sql.match(/COALESCE\(COUNT_IF\(/g) ?? []).length
    && (sql.match(/\), 0\)/g) ?? []).length === 12;
}

it("RB-1 pins all eight captured tables and the restore inventory", () => {
  const backed = section(backup, "## What is backed up");
  for (const table of ["cloud_roasts", "roast_telemetry", "roast_artifacts", "tasting_reviews",
    "reference_roast_summaries", "cloud_sync_coordination", "cloud_roast_tombstones", "cloud_roast_field_revisions"]) {
    expect(backed).toContain("`app." + table + "`");
  }
  for (const row of [
    "| `app.cloud_sync_coordination` | Protocol table | Single writer-coordination row; exported as capture evidence and never restored. The target's pre-provisioned `cloud_sync_writer` row is used instead. |",
    "| `app.cloud_roast_tombstones` | Protocol table | Permanent minimal deletion identity and order; restored. |",
    "| `app.cloud_roast_field_revisions` | Protocol table | Per-field accepted revision and acknowledgement state; restored. |",
  ]) expect(backed).toContain(row);
  expect(backed).toContain("Eight tables are exported in one coordinated capture. A restore target's seven data tables must be empty and its pre-provisioned `cloud_sync_writer` row must exist. Six data tables are loaded from the capture; `app.reference_roast_summaries` is recomputed rather than loaded, and the captured coordination row is never loaded.");
});
it("RB-2 removes stale five-table instructions", () => {
  expect(backup).not.toMatch(/all five|five named|Export all five/);
});
it("RB-3 pins the captured-table ownership row", () => {
  expect(backup).toMatch(/^\| Export all eight captured tables \|/m);
});
it("RB-4 pins the five snapshot profiles and tests unqualified SQL rejection", () => {
  const sql = profileSql(backup);
  expect(validProfiles(sql)).toBe(true);
  expect(validProfiles(sql.replace("FROM app.cloud_roasts", "FROM cloud_roasts"))).toBe(false);
  for (const path of ["started_at_utc", "beans_added_at_utc", "first_crack_at_utc",
    "beans_dropped_at_utc", "development_time_percent", "total_roast_seconds"]) expect(sql).toContain("summary:" + path);
  expect(sql).toContain("ORDER BY id;");
  expect(sql).toContain("ORDER BY bean_origin, roast_level;");
});
it("RB-5 pins the manifest paragraph inside its exact anchors", () => {
  const start = backup.indexOf("does not override it.");
  const end = backup.indexOf("### Export the internal artifact stage", start);
  expect(start).toBeGreaterThan(-1);
  const between = backup.slice(start + "does not override it.".length, end).trim();
  expect(between).toBe(manifestParagraph);
  expect(between).not.toMatch(/```|\bGET\b|\bPUT\b|file:\/\/|COPY INTO/);
});
it("RB-6 pins all five standalone limits", () => {
  for (const line of [
    "Structural completeness checks only the supplied offline relationships. The operator must verify that the record faithfully projects the protected original manifest.",
    "Repeated transaction, sequence or snapshot references do not prove that each statement ran inside the coordinated transaction.",
    "A single aggregate output row is never a count of source rows covered.",
    "A rejected or partial capture prefix keeps the original 30-day review-hash deadline.",
    "G1–G6 remain operator-only and unperformed, and cloud sync stays off.",
  ]) expect(qualification.split("\n")).toContain(line);
});
it("RB-7 pins every protected reference domain", () => {
  for (const domain of ["backup", "session", "transaction", "query", "snapshot", "roast-row", "summary-key"]) {
    expect(qualification).toContain("roastpilot/c9-c4/" + domain + "/v1");
  }
});
it("RB-8 links the capture procedure from the backup runbook", () => {
  expect(backup).toContain("[the C9-C4 capture qualification procedure](c9-capture-qualification.md)");
});
it("RB-9 keeps secrets and raw identifiers outside portable evidence and leaves qualification pending", () => {
  expect(qualification).toContain("Keep credentials, Authorization headers, raw identifiers, query IDs, note text and raw outputs out of portable records and public evidence.");
  expect(qualification).not.toMatch(/(?:record|include|store) credentials|G[1-6] (?:is|has been) qualified|cloud sync is on/i);
  expect(qualification).toContain("Structural completion leaves G1 qualification and operator corroboration pending.");
});

it("pins ordinal 1's single pre-BEGIN context and session query", () => {
  const capture = section(backup, "## Export procedure");
  const contextSql = "SELECT CURRENT_ROLE() AS role, CURRENT_DATABASE() AS database, CURRENT_SCHEMA() AS schema, CURRENT_SESSION() AS session_id;";
  expect(capture.split(contextSql)).toHaveLength(2);
  expect(capture.indexOf(contextSql)).toBeLessThan(capture.indexOf("BEGIN;"));
  expect(capture).toContain("ordinal 1's single");
  expect(capture).toContain("Retain its query ID and exact displayed session value in the protected transcript;");
  expect(capture).toContain("derive the portable session reference from that value.");
  expect(qualification).toContain("ordinal 1's single context-check SELECT, including CURRENT_SESSION()");
  expect(qualification).toContain("derive the session reference from that value.");
});

it("pins the separate snapshot observation immediately between SET and first COPY", () => {
  const capture = section(backup, "## Export procedure");
  const observation = "SELECT CURRENT_SESSION() AS session_id, CURRENT_TRANSACTION() AS transaction_id, $backup_snapshot_ts AS snapshot_ts;";
  expect(capture.split(observation)).toHaveLength(2);
  expect(capture).toContain("SET backup_snapshot_ts = CURRENT_TIMESTAMP();\n" + observation
    + "\nCOPY INTO @<approved_backup_stage>/<backup_id>/tables/cloud_roasts/");
  expect(capture).toContain("separate protected evidence between ordinals 8 and 9, not a new portable\nordinal.");
  expect(capture).toContain("Retain its distinct query ID, its position and all three exact displayed\nvalues in the protected transcript.");
  expect(capture).toContain("Confirm its session equals ordinal 1's session\nand its transaction equals S0.");
  expect(capture).toContain("Derive the snapshot reference from its exact displayed\ntimestamp using the existing framing");
  expect(capture).toContain("demonstrate transaction\ncontinuity across it, SET and every unload.");
  expect(capture).toContain("Missing, ambiguous or mismatched\nevidence leaves the capture unqualified under the existing rejection rules.");
  expect(qualification).toContain("Retain 27 distinct observed query references in order.");
  expect(qualification).toContain("distinct query ID (different from all 27 ordinal query IDs)");
  expect(qualification).toContain("its position between those statements and its three exact displayed values in the protected transcript.");
  expect(qualification).toContain("Confirm the session matches ordinal 1 and the transaction matches S0.");
  expect(qualification).toContain("Derive the snapshot reference from the exact displayed timestamp using the existing framing.");
  expect(qualification).toContain("the portable sequence remains 27 ordinals, and no extra statement or fields are added to the portable record.");
  expect(qualification).toContain("G1's transcript check must account for the observation and demonstrate transaction continuity across it, SET and all unloads.");
  expect(qualification).toContain("Missing, ambiguous or mismatched evidence leaves the capture unqualified under the existing rejection rules.");
});
