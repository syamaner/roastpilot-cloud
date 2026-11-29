import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
const book = readFileSync("docs/runbooks/c9-prefix-enumeration.md", "utf8");
it("RB-1 retains the six standalone boundaries", () => {
  for (const line of [
    "Structural completeness checks only the supplied offline relationships. The operator must corroborate that the listing and tombstone records are complete and faithfully projected from the protected mapping.",
    "A tombstoned prefix matches only when the complete first path component exactly equals a tombstone run key. A neighbouring run key such as K-0 never matches K.",
    "An observed empty enumeration is a point-in-time result and never proves that a prefix stays empty.",
    "Digest binding, row counts, supplied identifiers and status labels do not prove authenticated evidence or a complete listing.",
    "This procedure gives no deletion, REMOVE or cleanup instruction.",
    "G1–G6 remain operator-only and unperformed, and RoastPilot Agent cloud sync stays disabled.",
  ]) expect(book.split("\n")).toContain(line);
});
it("RB-2 specifies the tag and all framing domains", () => {
  for (const domain of ["prefix-enumeration", "stage-entry/v1", "run-key/v1", "prefix-tombstone-identity/v1", "unclassified-stage-entry/v1", "unmappable-prefix-tombstone/v1", "query/v1"]) expect(book).toContain("roastpilot/c9-c4/" + domain);
  expect(book).toContain("joined by one LF, with no final LF");
  expect(book).toContain("SHA-256 of exact protected mapping bytes, unframed");
});
it("RB-3 specifies the grammar and six exact projection steps", () => {
  expect(book).toContain("^[0-9A-Za-z_]+(?:-[0-9A-Za-z_]+)*$");
  for (let step = 1; step <= 6; step++) expect(book).toMatch(new RegExp(`\\n${step}\\. `));
  for (const phrase of ["No case folding", "Remove exactly S", "first `/`", "nonempty remainder", "Reject trailing line terminators", "cloud_roast_id", "never the stage key"]) expect(book).toContain(phrase);
});
it("RB-4 adds only the offline invocation code fence", () => {
  expect(book.match(/```/g)).toHaveLength(2);
  const command = book.split("```text\n")[1].split("\n```")[0];
  expect(command).toBe("node --experimental-strip-types scripts/c4/prefix-enumeration-cli.mts --expected-cloud-commit <40-hex> --expected-plan-commit <40-hex> --expected-source-db <ROASTPILOT|ROASTPILOT_DEV> --mapping <mapping-file> <evidence-file>");
  const operation = /\b(?:REMOVE\s+@|PUT\s+|schemachange\s+deploy\b|ALTER\s+)/i;
  expect("output references and input references").not.toMatch(operation);
  for (const instruction of ["REMOVE @synthetic.stage/K/;", "PUT file://synthetic @synthetic.stage;", "schemachange deploy", "ALTER STAGE synthetic;"]) expect(instruction).toMatch(operation);
  expect(book).not.toMatch(operation);
});
it("RB-5 keeps protected storage and source controls", () => {
  expect(book).toContain("[backup manifest controls](backup-export.md)");
  expect(book).toContain("Portable records and public evidence never contain credentials, raw run keys, paths, slugs or query IDs.");
  expect(book).toContain("G1 must corroborate scope");
  expect(book).toContain("No retention period is selected");
});
it("RB-6 makes no qualification claim", () => {
  expect(book).toContain("this is no live qualification, authentication, restore, deployment or permanent-emptiness claim");
  expect(book).toContain("no shared snapshot");
  expect(book).toContain("There is no operator override");
});
