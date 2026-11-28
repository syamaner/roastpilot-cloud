import { expect, it } from "vitest";

import { verifyCaptureEvidence } from "../scripts/c4/capture-evidence.mts";
import { canonical, encode, expected, fixture, hash, ref } from "./c4-capture-fixture";

it("V01 rejects the specified witness", () => {
  const input = fixture();
   const { evidence, version, ...rest } = input;
   const bytes = encode({ version, evidence, ...rest });
   expect(verifyCaptureEvidence(bytes, expected)).toEqual({"verdict":"evidence_rejected","reason":"not_canonical"});
 });

it("V02 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   binding.cloud = "c".repeat(40);
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"binding_mismatch"});
 });

it("V03 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   binding.plan = "c".repeat(40);
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"binding_mismatch"});
 });

it("V04 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   binding.sourceDb = "ROASTPILOT";
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"binding_mismatch"});
 });

it("V05 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   binding.backup = ref(900);
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"binding_mismatch"});
 });

it("V06 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   binding.manifest = ref(901);
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"binding_mismatch"});
 });

it("V07 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.context.database = "ROASTPILOT";
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"binding_mismatch"});
 });

it("V08 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.preflight_files = 1;
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"preflight_nonempty"});
 });

it("V09 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   [input.statements[6].kind, input.statements[7].kind] = [input.statements[7].kind, input.statements[6].kind];
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"statement_sequence"});
 });

it("V10 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.statements[9].query = input.statements[8].query;
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"query_reuse"});
 });

it("V11 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.boundary.s1_seq++;
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"contradiction"});
 });

it("V12 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.statements[26].kind = "rollback";
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"contradiction"});
 });

it("V13 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.statements[16].status = "indeterminate";
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"capture_rejected"});
 });

it("V14 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.boundary.decision = "REJECT"; input.boundary.s1_seq++; input.statements[26].kind = "rollback";
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"capture_rejected"});
 });

it("V36 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.statements[8].session = ref(902);
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"statement_binding"});
 });

it("V37 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.statements[16].transaction = ref(903);
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"statement_binding"});
 });

it("V38 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.statements[19].snapshot = ref(904);
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"statement_binding"});
 });

it("V35 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.exports.splice(6, 1); input.listing = input.listing.filter((f) => f.location !== "tables/cloud_roast_tombstones/");
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"export_binding"});
 });

it("V15 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.exports[1].destination = "tables/cloud_roasts/";
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"export_binding"});
 });

it("V16 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   const file = input.exports[1].files[0];
  input.listing.find((f) => f.location === file.location && f.name === file.name)!.location = "tables/cloud_roasts/";
  file.location = "tables/cloud_roasts/";
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"export_binding"});
 });

it("V17 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.exports[1].files[0].backup = ref(905);
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"export_binding"});
 });

it("V18 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.exports[1].files.push({ ...input.exports[1].files[0], rows: 0 });
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"file_duplicate"});
 });

it("V19 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.listing.push({ ...input.listing[0] });
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"file_duplicate"});
 });

it("V20 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.listing.push({ ...input.listing[0], name: "stale.parquet" });
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"inventory_mismatch"});
 });

it("V21 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.listing[0].bytes++;
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"inventory_mismatch"});
 });

it("V22 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.exports[0].files[0].retained!.bytes++;
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"inventory_mismatch"});
 });

it("V23 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.counts[1] = { table: "cloud_roasts", rows: 3 };
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"count_mismatch"});
 });

it("V24 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.exports[0].files[0].rows++;
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"row_mismatch"});
 });

it("V25 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.counts[5].rows = 2; input.exports[5].files[0].rows = 2;
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"coordination_row"});
 });

it("V26 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.profiles[0].output_rows = 2;
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"profile_mismatch"});
 });

it("V27 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.profiles[0].rows_covered = 1;
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"profile_mismatch"});
 });

it("V28 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.profiles[1].null_count = 6;
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"profile_mismatch"});
 });

it("V32 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.reference_keys.push({ key: ref(906), values: ref(907) });
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"profile_mismatch"});
 });

it("V33 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.reference_keys[1].key = input.reference_keys[0].key;
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"profile_mismatch"});
 });

it("V29 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.presence.rows.push({ row: ref(908), present: "000000" });
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"presence_mismatch"});
 });

it("V30 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.presence.rows[1].row = input.presence.rows[0].row;
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"presence_mismatch"});
 });

it("V31 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.presence.rows[0].present = "010000";
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_rejected","reason":"presence_mismatch"});
 });

it("V34 rejects the specified witness", () => {
  const input = fixture();
   const binding = { ...expected };
   input.exports[0].files[0].retained = null;
   expect(verifyCaptureEvidence(canonical(input), binding)).toEqual({"verdict":"evidence_incomplete","reason":"digest_pending"});
 });

it("accepts identical complete records with their exact evidence digest", () => {
  const bytes = canonical(fixture());
  expect(bytes).toEqual(canonical(fixture()));
  const verdict = { verdict: "evidence_structurally_complete", capture: hash(bytes) };
  expect(verifyCaptureEvidence(bytes, expected)).toEqual(verdict);
  expect(verifyCaptureEvidence(bytes, expected)).toEqual(verdict);
});

it("accepts an empty tombstone export without files", () => {
  const input = fixture();
  input.counts[6].rows = 0;
  input.exports[6].files = [];
  input.listing = input.listing.filter((file) => file.location !== "tables/cloud_roast_tombstones/");
  const bytes = canonical(input);
  expect(verifyCaptureEvidence(bytes, expected)).toEqual({ verdict: "evidence_structurally_complete", capture: hash(bytes) });
});

it("rejects BOM, invalid UTF-8, invalid JSON and missing or unknown keys", () => {
  const input = fixture();
  const { version, ...missing } = input;
  expect(version).toBe(1);
  for (const bytes of [
    new Uint8Array([0xff]), new TextEncoder().encode("\uFEFF" + new TextDecoder().decode(canonical(input))),
    new TextEncoder().encode("{"), encode({ ...input, secret: "synthetic" }), encode(missing),
  ]) expect(verifyCaptureEvidence(bytes, expected)).toEqual({ verdict: "evidence_rejected", reason: "schema" });
});

it("checks the full ASCII alphabet and length for every bounded token", () => {
  const input = fixture();
  const text = new TextDecoder().decode(canonical(input));
  for (const bad of [
    "a".repeat(63), "a".repeat(65), "A".repeat(64), "a".repeat(63) + "\n",
    "a".repeat(63) + "\r", "a".repeat(63) + "\0", "a".repeat(63) + " ",
    "a".repeat(63) + "\u00a0", "a".repeat(63) + "０",
  ]) {
    expect(verifyCaptureEvidence(canonical({ ...input, backup: bad }), expected)).toEqual({ verdict: "evidence_rejected", reason: "schema" });
  }
  for (const bad of ["../x", "a/b", ".p", "dätá", "a".repeat(129), "data.parquet\n", "ab..cd"]) {
    const fresh = fixture();
    fresh.exports[0].files[0].name = bad;
    expect(verifyCaptureEvidence(canonical(fresh), expected)).toEqual({ verdict: "evidence_rejected", reason: "schema" });
  }
  for (const bad of ["00001", "0000012", "00000x"]) {
    const fresh = fixture();
    fresh.presence.rows[0].present = bad;
    expect(verifyCaptureEvidence(canonical(fresh), expected)).toEqual({ verdict: "evidence_rejected", reason: "schema" });
  }
  expect(text.endsWith("\n")).toBe(true);
});

it("rejects wrong context, profile tuples, unsafe integers and invalid sequences", () => {
  const input = fixture();
  for (const bytes of [
    encode({ ...input, context: { ...input.context, role: "PUBLIC" } }),
    encode({ ...input, context: { ...input.context, schema: "PUBLIC" } }),
    encode({ ...input, profiles: [input.profiles[1], input.profiles[0], input.profiles[2]] }),
    encode({ ...input, profiles: [{ ...input.profiles[0], paths: [...input.profiles[0].paths].reverse() }, ...input.profiles.slice(1)] }),
    encode({ ...input, boundary: { ...input.boundary, s0_seq: null } }),
    encode({ ...input, boundary: { ...input.boundary, s0_seq: 0 } }),
    encode({ ...input, preflight_files: -1 }),
    encode({ ...input, preflight_files: Number.MAX_SAFE_INTEGER + 1 }),
  ]) expect(verifyCaptureEvidence(bytes, expected)).toEqual({ verdict: "evidence_rejected", reason: "schema" });
});

it("rejects noncanonical nested order, duplicate keys, escapes and number spelling", () => {
  const input = fixture();
  const text = new TextDecoder().decode(canonical(input));
  const utf8 = new TextEncoder();
  const { role, database, schema } = input.context;
  for (const bytes of [
    encode({ ...input, context: { database, role, schema } }),
    utf8.encode(text.replace('"version":1', '"version":1,"version":1')),
    utf8.encode(text.replace(input.cloud_commit, "\\u0061" + input.cloud_commit.slice(1))),
    utf8.encode(text.replace('"version":1', '"version":1.0')),
    utf8.encode(text.replace('"version":1', '"version":1e0')),
    utf8.encode(" " + text), utf8.encode(text.trimEnd()),
  ]) expect(verifyCaptureEvidence(bytes, expected)).toEqual({ verdict: "evidence_rejected", reason: "not_canonical" });
});

it("rejects unsorted file, listing and presence arrays", () => {
  for (const mutate of [
    (input: ReturnType<typeof fixture>) => input.exports[1].files.reverse(),
    (input: ReturnType<typeof fixture>) => input.listing.reverse(),
    (input: ReturnType<typeof fixture>) => input.presence.rows.reverse(),
  ]) {
    const input = fixture();
    mutate(input);
    expect(verifyCaptureEvidence(encode(input), expected)).toEqual({ verdict: "evidence_rejected", reason: "not_canonical" });
  }
});

it("rejects null read association and association metadata on every non-read form", () => {
  const input = fixture();
  input.statements[8].session = null;
  expect(verifyCaptureEvidence(canonical(input), expected)).toEqual({ verdict: "evidence_rejected", reason: "statement_binding" });
  for (const key of ["session", "transaction", "snapshot"] as const) {
    const fresh = fixture();
    fresh.statements[0][key] = ref(999);
    expect(verifyCaptureEvidence(canonical(fresh), expected)).toEqual({ verdict: "evidence_rejected", reason: "statement_binding" });
  }
});

it("checks all six summary path tallies", () => {
  for (let index = 0; index < 6; index++) {
    const input = fixture();
    input.profiles[0].paths[index].count = 0;
    expect(verifyCaptureEvidence(canonical(input), expected)).toEqual({ verdict: "evidence_rejected", reason: "presence_mismatch" });
  }
});

it("rejects exact sums outside the safe integer range without rounding", () => {
  const input = fixture();
  input.exports[1].files[0].rows = Number.MAX_SAFE_INTEGER;
  input.exports[1].files[1].rows = 1;
  expect(verifyCaptureEvidence(canonical(input), expected)).toEqual({ verdict: "evidence_rejected", reason: "row_mismatch" });
});

it("rejects a canonical listing split that preserves the combined path and size", () => {
  const input = fixture();
  const entry = input.listing[0];
  const originalPath = entry.location + entry.name;
  const originalSize = entry.bytes;
  entry.location += entry.name[0];
  entry.name = entry.name.slice(1);
  expect(entry.location + entry.name).toBe(originalPath);
  expect(entry.bytes).toBe(originalSize);
  expect(verifyCaptureEvidence(canonical(input), expected)).toEqual({ verdict: "evidence_rejected", reason: "inventory_mismatch" });
});

it.each([
  ["wrong table", (input: ReturnType<typeof fixture>) => { input.statements[8].table = "roast_telemetry"; }],
  ["wrong ordinal", (input: ReturnType<typeof fixture>) => { input.statements[8].ordinal = 0; }],
  ["short sequence", (input: ReturnType<typeof fixture>) => { input.statements.pop(); }],
  ["long sequence", (input: ReturnType<typeof fixture>) => {
    input.statements.push({ ...input.statements[26], ordinal: 28, query: ref(999) });
  }],
] as const)("rejects statement sequence with %s", (_name, mutate) => {
  const input = fixture();
  mutate(input);
  expect(verifyCaptureEvidence(canonical(input), expected)).toEqual({ verdict: "evidence_rejected", reason: "statement_sequence" });
});

it.each([8, 9, 22, 23])("rejects invalid association metadata at ordinal %i", (ordinal) => {
  for (const key of ["session", "transaction", "snapshot"] as const) {
    const input = fixture();
    input.statements[ordinal - 1][key] = ref(999);
    expect(verifyCaptureEvidence(canonical(input), expected)).toEqual({ verdict: "evidence_rejected", reason: "statement_binding" });
    if (ordinal === 9 || ordinal === 22) {
      const missing = fixture();
      missing.statements[ordinal - 1][key] = null;
      expect(verifyCaptureEvidence(canonical(missing), expected)).toEqual({ verdict: "evidence_rejected", reason: "statement_binding" });
    }
  }
});

it.each([0, 1, 2])("rejects excessive wrong_type_count for profile %i", (index) => {
  const input = fixture();
  input.profiles[index].wrong_type_count = input.profiles[index].rows_covered + 1;
  expect(verifyCaptureEvidence(canonical(input), expected)).toEqual({ verdict: "evidence_rejected", reason: "profile_mismatch" });
});

it.each([0, 1, 2, 3, 4, 5])("rejects excessive summary path count %i", (index) => {
  const input = fixture();
  input.profiles[0].paths[index].count = input.profiles[0].rows_covered + 1;
  expect(verifyCaptureEvidence(canonical(input), expected)).toEqual({ verdict: "evidence_rejected", reason: "profile_mismatch" });
});

it.each(["statements", "counts", "exports", "reference_keys"] as const)("rejects unsorted %s array", (key) => {
  const input: ReturnType<typeof fixture> = JSON.parse(new TextDecoder().decode(canonical(fixture())));
  const canonicalBytes = encode(input);
  expect(verifyCaptureEvidence(canonicalBytes, expected)).toEqual({ verdict: "evidence_structurally_complete", capture: hash(canonicalBytes) });
  input[key].reverse();
  expect(verifyCaptureEvidence(encode(input), expected)).toEqual({ verdict: "evidence_rejected", reason: "not_canonical" });
});
