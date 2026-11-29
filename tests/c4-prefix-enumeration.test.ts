import { expect, it } from "vitest";
import { verifyPrefixEnumeration } from "../scripts/c4/prefix-enumeration.mts";
import { bytes, canonical, expected, fixture, hash, K, L, Q, S, keyRef, project, tombstone, type Evidence } from "./c4-prefix-fixture";

const rejected = (reason: string) => ({ verdict: "evidence_rejected", reason });
const incomplete = (reason: string) => ({ verdict: "evidence_incomplete", reason });
const verify = (record: Evidence) => verifyPrefixEnumeration(canonical(record), expected);
const complete = (record: Evidence, count = 1) => ({ verdict: "evidence_structurally_complete", tombstoned_prefixes: count, enumeration: hash(canonical(record)) });
type Change = (record: Evidence) => void;
const witnesses: [string, Change, string, boolean?][] = [
  ["E06", (r) => { r.tombstones.query = r.listing.query; }, "observation_binding"],
  ["E07", (r) => { r.listing.status = "indeterminate"; }, "contradiction"],
  ["E08", (r) => { r.tombstones.status = "failed"; }, "contradiction"],
  ["E09", (r) => { r.listing.rows = 3; }, "contradiction"],
  ["E10", (r) => { r.tombstones.rows = 1; }, "contradiction"],
  ["P01", (r) => { r.listing = { ...r.listing, status: "not_observed", rows: 0, entries: [] }; r.enumeration = []; }, "listing_unobserved", true],
  ["P02", (r) => { r.listing.entries = []; r.listing.rows = 0; r.enumeration = []; r.tombstones = { ...r.tombstones, status: "not_observed", rows: 0, entries: [] }; }, "tombstones_unobserved", true],
  ["P03", (r) => { r.listing.rows = 5; }, "inventory_incomplete", true],
  ["P04", (r) => { r.tombstones.rows = 3; }, "inventory_incomplete", true],
  ["P05", (r) => { r.listing.entries.push({ ...r.listing.entries[1] }); r.listing.rows = 5; }, "duplicate_observation", true],
  ["P06", (r) => { r.tombstones.entries.push({ ...r.tombstones.entries[1] }); r.tombstones.rows = 3; }, "duplicate_observation", true],
  ["P07", (r) => { r.tombstones.entries[1].run_key = null; }, "unmappable_tombstone", true],
  ["P08", (r) => { r.tombstones.entries.push(tombstone(Q, "C".repeat(17))); r.tombstones.rows = 3; }, "ambiguous_mapping", true],
  ["P09", (r) => { r.listing.entries[3].classification = "unclassified"; }, "unclassified_entry", true],
  ["E11", (r) => { r.listing.entries[3].component = null; }, "false_declaration"],
  ["E12", (r) => { r.listing.entries[2].classification = "tombstoned"; r.enumeration.push(keyRef(K + "-0")); }, "false_declaration"],
  ["E13", (r) => { r.listing.entries[0].classification = "not_tombstoned"; }, "false_declaration"],
  ["E14", (r) => { r.enumeration.push(keyRef(K)); }, "enumeration_mismatch"],
  ["E15", (r) => { r.enumeration = []; }, "enumeration_mismatch"],
];
for (const [id, change, reason, pending] of witnesses) {
  it(`${id} checks the specified witness`, () => {
    const record = fixture(); change(record);
    expect(verify(record)).toEqual(pending ? incomplete(reason) : rejected(reason));
  });
}
it("E01 checks the specified witness", () => {
  const text = new TextDecoder().decode(canonical(fixture()));
  expect(verifyPrefixEnumeration(bytes(text.replace('"evidence":"roastpilot/c9-c4/prefix-enumeration","version":1', '"version":1,"evidence":"roastpilot/c9-c4/prefix-enumeration"')), expected)).toEqual(rejected("not_canonical"));
});
for (const [id, field, value] of [["E02", "cloud", "c".repeat(40)], ["E03", "plan", "d".repeat(40)], ["E04", "sourceDb", "ROASTPILOT"], ["E05", "mapping", "e".repeat(64)]] as const) {
  it(`${id} checks the specified witness`, () => {
    expect(verifyPrefixEnumeration(canonical(fixture()), { ...expected, [field]: value })).toEqual(rejected("binding_mismatch"));
  });
}
it("enumerates one exact K component with two files, excludes K-0 and empty Q, and is deterministic", () => {
  const record = fixture();
  expect(project(S + K + "/a").component).not.toBe(project(S + K + "-0/a").component);
  expect(verify(record)).toEqual(complete(record));
  expect(verify(record)).toEqual(verify(record));
  record.enumeration.push(keyRef(Q));
  expect(verify(record)).toEqual(rejected("enumeration_mismatch"));
});
it("distinguishes observed empty from unobserved and accepts observed zero tombstones", () => {
  const record = fixture(); record.listing.entries = []; record.listing.rows = 0; record.enumeration = [];
  expect(verify(record)).toEqual(complete(record, 0));
  record.listing.status = "not_observed";
  expect(verify(record)).toEqual(incomplete("listing_unobserved"));
  const zero = fixture(); zero.tombstones.entries = []; zero.tombstones.rows = 0; zero.enumeration = [];
  zero.listing.entries.forEach((e) => { e.classification = "not_tombstoned"; });
  expect(verify(zero)).toEqual(complete(zero, 0));
});
it("accepts multiple exact candidates and canonical sorted enumeration", () => {
  const record = fixture(); record.tombstones.entries.push(tombstone(L, "D".repeat(17))); record.tombstones.rows++;
  record.listing.entries[3].classification = "tombstoned"; record.enumeration.push(keyRef(L));
  expect(verify(record)).toEqual(complete(record, 2));
});
it("retains malformed and unknown names as pending observations without normalisation", () => {
  for (const name of [undefined, "other/K/a", S, S + "K", S + "K/", S + "/a", S + "１/a", S + "K K/a", S + "K--0/a", S + " K/a", S + "K /a", S + "K\n/a", S + "K\r\n/a", S + "K%2D0/a"]) {
    const entry = project(name);
    expect(entry).toMatchObject({ component: null, classification: "unclassified" });
    const record = fixture(); record.listing.entries.push(entry); record.listing.rows++;
    expect(verify(record)).toEqual(incomplete("unclassified_entry"));
  }
  expect(project(S + "Case_Key/a").component).not.toBe(project(S + "case_Key/a").component);
  expect(project(S + "K/a//../%2F").entry).not.toBe(project(S + "K/a/").entry);
});
it("retains malformed tombstones and gives partial inventory precedence over declarations", () => {
  const record = fixture(); record.tombstones.entries[1] = tombstone(Q, "0".repeat(17), 2);
  expect(record.tombstones.entries[1].run_key).toBeNull();
  expect(verify(record)).toEqual(incomplete("unmappable_tombstone"));
  expect(tombstone("K--0", "A".repeat(17)).run_key).toBeNull();
  const partial = fixture(); partial.tombstones.entries.shift(); partial.listing.entries[0].classification = "tombstoned";
  expect(verify(partial)).toEqual(incomplete("inventory_incomplete"));
});
it("rejects each contradictory status and payload shape before pending status", () => {
  for (const target of ["listing", "tombstones"] as const) {
    for (const disjunct of ["rows", "entries", "enumeration", ...(target === "tombstones" ? ["classified"] : [])]) {
      const record = fixture();
      record.listing.entries = []; record.listing.rows = 0; record.enumeration = [];
      record[target].status = "failed"; record[target].rows = 0; record[target].entries = [];
      if (disjunct === "rows") record[target].rows = 1;
      if (disjunct === "entries") {
        if (target === "listing") record.listing.entries = [project(S + "K/a", 1, "unclassified")];
        else record.tombstones.entries = [tombstone(K, "A".repeat(17))];
      }
      if (disjunct === "enumeration") record.enumeration = [keyRef(K)];
      if (disjunct === "classified") { record.listing.entries = [project(S + "L/a")]; record.listing.rows = 1; }
      expect(verify(record)).toEqual(rejected("contradiction"));
    }
  }
  const unknown = fixture(); unknown.tombstones = { ...unknown.tombstones, status: "indeterminate", rows: 0, entries: [] };
  unknown.enumeration = []; unknown.listing.entries.forEach((e) => { e.classification = "unclassified"; });
  expect(verify(unknown)).toEqual(incomplete("tombstones_unobserved"));
});
it("enforces binding and inventory precedence when several failures coexist", () => {
  const record = fixture(); record.listing.status = "failed"; record.cloud_commit = "c".repeat(40);
  expect(verify(record)).toEqual(rejected("binding_mismatch"));
  record.cloud_commit = expected.cloud; record.tombstones.query = record.listing.query;
  expect(verify(record)).toEqual(rejected("observation_binding"));
  const duplicate = fixture(); duplicate.listing.entries.push({ ...duplicate.listing.entries[0] }); duplicate.listing.rows += 2;
  expect(verify(duplicate)).toEqual(incomplete("inventory_incomplete"));
});
it("rejects invalid UTF-8, BOM and JSON as schema", () => {
  for (const input of [new Uint8Array([0xff]), bytes("\ufeff" + new TextDecoder().decode(canonical(fixture()))), bytes("{")]) {
    expect(verifyPrefixEnumeration(input, expected)).toEqual(rejected("schema"));
  }
});
it("rejects recursively unknown or missing keys and every closed schema boundary", () => {
  const text = new TextDecoder().decode(canonical(fixture()));
  const cases = [
    text.replace('"version":1', '"unknown":0,"version":1'), text.replace('"version":1,', ""),
    text.replace('"rows":4', '"unknown":0,"rows":4'), text.replace('"component":', '"unknown":0,"component":'),
    text.replace('"run_key":', '"unknown":0,"run_key":'), text.replace('"stage":"app.roast_artifacts"', '"stage":"app.other"'),
    text.replace('"observed"', '"other"'), text.replace('"tombstoned"', '"other"'),
    text.replace('"rows":4', '"rows":-1'), text.replace('"rows":4', '"rows":9007199254740992'),
    text.replace(expected.cloud, expected.cloud.slice(1)), text.replace(expected.cloud, expected.cloud + "a"),
    text.replace(expected.cloud, expected.cloud.toUpperCase()), text.replace('"version":1', '"version":"1"'),
    ...["a".repeat(63), "a".repeat(65), "A".repeat(64), "a".repeat(64) + "\\n"].map((ref) => text.replace(expected.mapping, ref)),
  ];
  for (const input of cases) expect(verifyPrefixEnumeration(bytes(input), expected)).toEqual(rejected("schema"));
});
it("rejects noncanonical whitespace, spelling, order and duplicate JSON keys", () => {
  const text = new TextDecoder().decode(canonical(fixture()));
  const record = JSON.parse(text) as Evidence;
  const unsortedListing = structuredClone(record); unsortedListing.listing.entries.reverse();
  const unsortedTombstones = structuredClone(record); unsortedTombstones.tombstones.entries.reverse();
  const multiple = fixture(); multiple.enumeration = [keyRef(K), keyRef(Q)];
  const ordered = JSON.parse(new TextDecoder().decode(canonical(multiple))) as Evidence; ordered.enumeration.reverse();
  const cases = [" " + text, text.trimEnd(), text.replace('"version":1', '"version":1.0'), text.replace(expected.cloud, "\\u0061" + expected.cloud.slice(1)), text.replace('"version":1', '"version":1,"version":1'), JSON.stringify(unsortedListing) + "\n", JSON.stringify(unsortedTombstones) + "\n", JSON.stringify(ordered) + "\n"];
  for (const input of cases) expect(verifyPrefixEnumeration(bytes(input), expected)).toEqual(rejected("not_canonical"));
});

it("gives noncanonical encoding precedence over a wrong binding", () => {
  expect(verifyPrefixEnumeration(bytes(" " + new TextDecoder().decode(canonical(fixture()))), { ...expected, cloud: "c".repeat(40) })).toEqual(rejected("not_canonical"));
});
const precedencePairs: [string, Change, string][] = [
  ["listing duplicate before unmappable tombstone", (r) => {
    r.listing.entries.push({ ...r.listing.entries[1] }); r.listing.rows++;
    r.tombstones.entries[1].run_key = null;
  }, "duplicate_observation"],
  ["tombstone duplicate before unmappable tombstone", (r) => {
    r.tombstones.entries.push({ ...r.tombstones.entries[1] }); r.tombstones.rows++;
    r.tombstones.entries[0].run_key = null;
  }, "duplicate_observation"],
  ["null run key before an ambiguous nonnull pair", (r) => {
    r.tombstones.entries.push(tombstone(Q, "C".repeat(17))); r.tombstones.rows++;
    r.tombstones.entries[0].run_key = null;
  }, "unmappable_tombstone"],
  ["ambiguous pair before unclassified entry", (r) => {
    r.tombstones.entries.push(tombstone(Q, "C".repeat(17))); r.tombstones.rows++;
    r.listing.entries[3].classification = "unclassified";
  }, "ambiguous_mapping"],
  ["unclassified entry before a false classification in another row", (r) => {
    r.listing.entries[3].classification = "unclassified";
    r.listing.entries[2].classification = "tombstoned";
  }, "unclassified_entry"],
];
for (const [name, change, reason] of precedencePairs) {
  it(`preserves precedence: ${name}`, () => {
    const record = fixture(); change(record);
    expect(verify(record)).toEqual(incomplete(reason));
  });
}
it("gives false declaration precedence over enumeration mismatch", () => {
  const record = fixture(); record.listing.entries[3].component = null; record.enumeration = [];
  expect(verify(record)).toEqual(rejected("false_declaration"));
});
it("requires strict tombstones containers and separately present component and run_key keys", () => {
  const text = new TextDecoder().decode(canonical(fixture()));
  for (const input of [
    text.replace('"tombstones":{', '"tombstones":{"unknown":0,'),
    text.replace(/"component":"[0-9a-f]+",/, ""),
    text.replace(/,"run_key":"[0-9a-f]+"/, ""),
  ]) {
    expect(input).not.toBe(text);
    expect(verifyPrefixEnumeration(bytes(input), expected)).toEqual(rejected("schema"));
  }
});
it("rejects a decoded 64-character ref consisting of 63 ASCII hex units and a line feed", () => {
  const text = new TextDecoder().decode(canonical(fixture())).replace(expected.mapping, "a".repeat(63) + "\\n");
  expect((JSON.parse(text) as Evidence).mapping).toHaveLength(64);
  expect(verifyPrefixEnumeration(bytes(text), expected)).toEqual(rejected("schema"));
});
it("pins full ASCII key boundaries, edge hyphens and permitted underscores in fixture projection", () => {
  for (const key of ["K", "_", "_K", "K_", "_K_", "A".repeat(64)]) {
    expect(project(S + key + "/a")).toMatchObject({ component: keyRef(key), classification: "not_tombstoned" });
    expect(tombstone(key, "A".repeat(17)).run_key).toBe(keyRef(key));
  }
  for (const key of ["A".repeat(65), "-", "-K", "K-", "K\n", "K\r", "K\r\n"]) {
    expect(project(S + key + "/a")).toMatchObject({ component: null, classification: "unclassified" });
    expect(tombstone(key, "A".repeat(17)).run_key).toBeNull();
  }
});
it("pins slug lengths 16, 17, 64 and 65 and rejects trailing line terminators", () => {
  for (const length of [17, 64]) expect(tombstone(K, "A".repeat(length)).run_key).toBe(keyRef(K));
  for (const slug of ["A".repeat(16), "A".repeat(65), "A".repeat(17) + "\n", "A".repeat(17) + "\r", "A".repeat(17) + "\r\n"]) {
    expect(tombstone(K, slug).run_key).toBeNull();
  }
});
