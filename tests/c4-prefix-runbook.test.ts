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

it("pins exact ordered reference segments and original one-based ordinals", () => {
  const rows = book.split("\n");
  for (const row of [
    "| Entry | `roastpilot/c9-c4/stage-entry/v1`, exact P |",
    "| Component and run key | `roastpilot/c9-c4/run-key/v1`, exact run key; deliberately one shared domain |",
    "| Valid tombstone identity | `roastpilot/c9-c4/prefix-tombstone-identity/v1`, exact idempotency key, exact public slug |",
    "| Unclassified entry | `roastpilot/c9-c4/unclassified-stage-entry/v1`, listing query reference, 1-based original row ordinal in decimal without leading zeros |",
    "| Unmappable tombstone | `roastpilot/c9-c4/unmappable-prefix-tombstone/v1`, tombstone query reference, 1-based original row ordinal in decimal without leading zeros |",
    "| Query | `roastpilot/c9-c4/query/v1`, client-reported query ID |",
    "| Mapping | SHA-256 of exact protected mapping bytes, unframed |",
  ]) expect(rows).toContain(row);
});
it("pins ASCII boundaries, unknown applicability and protected portable evidence", () => {
  for (const phrase of [
    "with 1–64 ASCII characters", "references are exactly 64 lowercase hex characters",
    "When P and C are syntactically valid but applicability is unknown, retain `ref(P)`, `ref(C)` and the `unclassified` classification",
    "Structurally unmappable rows use the ordinal observation reference, a null component",
    "Keep the portable evidence file and its references together with the original protected mapping and both the mapping and enumeration digests in the existing protected store",
    "The portable evidence file and its references must not be published", "No retention period is selected",
  ]) expect(book).toContain(phrase);
});
it("pins verdict keys, exits, precedence and exact-stream runtime", () => {
  for (const phrase of [
    "validated runtime for the exact stdout and stderr streams is Node 22.22.2",
    "Invalid argv exits 2 with a fixed usage line on stderr",
    "A read failure or empty mapping exits 1 with `evidence_rejected` / `unreadable`",
    "Only `evidence_structurally_complete` exits 0",
    "Rejected and incomplete results exit 1 and contain exactly `verdict` and `reason`",
    "their verdicts are `evidence_rejected` and `evidence_incomplete`",
    "First applicable condition wins: schema failure; noncanonical encoding; expected binding mismatch",
    "duplicate entry then identity; unmappable tombstone; ambiguous run-key mapping; unclassified entry; false component/classification declaration; duplicated or unequal enumeration",
    "Pending reasons are respectively `listing_unobserved`, `tombstones_unobserved`, `inventory_incomplete`, `duplicate_observation`, `unmappable_tombstone`, `ambiguous_mapping`, `unclassified_entry`",
    "Rejections are `schema`, `not_canonical`, `binding_mismatch`, `observation_binding`, `contradiction`, `false_declaration`, `enumeration_mismatch`",
  ]) expect(book).toContain(phrase);
});
