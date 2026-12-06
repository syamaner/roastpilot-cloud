import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { verifyTargetPreflight, type TargetPreflightExpected } from "../scripts/c4/restore-target-preflight.mts";

const hash = (byte: string) => byte.repeat(64);
const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value) + "\n");
const observed = <T>(query: string, value: T): { query: string; status: string; value: T | null } =>
  ({ query: hash(query), status: "observed", value });
const reject = (reason: string) => ({ verdict: "evidence_rejected", reason });
const incomplete = (reason: string) => ({ verdict: "evidence_incomplete", reason });

function fixture(source: TargetPreflightExpected["source_db"] = "ROASTPILOT", target = "RECOVERY_QA", role = "RESTORE_OWNER") {
  const independentBindings = {
    cloud_commit: "a".repeat(40),
    plan_commit: "b".repeat(40),
    source_db: source,
    target_db: target,
    capture: hash("c"),
    manifest: hash("d"),
    attempt: hash("e"),
    session: hash("f"),
    transaction: hash("0"),
  };
  const expected: TargetPreflightExpected = { ...independentBindings, owner_role: role };
  const value = {
    evidence: "roastpilot/c9-c4/restore-target-preflight",
    version: 1,
    ...independentBindings,
    observations: {
      context: observed("1", { database: target, schema: "APP", owner_role: role }),
      table_counts: observed("2", {
        cloud_roasts: 0,
        roast_telemetry: 0,
        roast_artifacts: 0,
        tasting_reviews: 0,
        reference_roast_summaries: 0,
        cloud_roast_tombstones: 0,
        cloud_roast_field_revisions: 0,
      }),
      coordination: observed("3", [{ lock_name: "cloud_sync_writer", write_seq: 0 }]),
      stage: observed("4", 0),
    },
  };
  return { expected, value };
}

it("admits the distinct target's exact bytes and retains zero, positive and maximum initial sequences", () => {
  for (const write_seq of [0, 17, Number.MAX_SAFE_INTEGER]) {
    const { expected, value } = fixture("ROASTPILOT_DEV", "_RECOVERY$01");
    value.observations.coordination.value![0].write_seq = write_seq;
    const bytes = encode(value);
    expect(verifyTargetPreflight(bytes, expected)).toEqual({
      verdict: "target_preflight_structurally_eligible",
      preflight: createHash("sha256").update(bytes).digest("hex"),
      facts: value,
    });
  }
});

it("T01 checks the specified witness", () => {
  const { expected, value } = fixture();
  value.observations.coordination.value![0].lock_name = "~";
  const bytes = encode(value);
  bytes[bytes.indexOf(0x7e)] = 0xff;
  expect(verifyTargetPreflight(bytes, expected)).toEqual(reject("schema"));
});

it("T02 checks the specified witness", () => {
  const { expected, value } = fixture();
  Object.assign(value.observations.context.value!, { unknown: "synthetic" });
  expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("schema"));
});

it("T03 checks the specified witness", () => {
  const { expected, value } = fixture();
  const bytes = new TextEncoder().encode(JSON.stringify(value).replace('"version":1', '"version":1,"version":1') + "\n");
  expect(verifyTargetPreflight(bytes, expected)).toEqual(reject("not_canonical"));
});

it("T04 checks the specified witness", () => {
  const { expected, value } = fixture();
  expect(verifyTargetPreflight(new TextEncoder().encode(" " + JSON.stringify(value)), expected)).toEqual(reject("not_canonical"));
});

const changedBindings = [
  ["T05", "cloud_commit", "9".repeat(40)],
  ["T06", "plan_commit", "9".repeat(40)],
  ["T07", "source_db", "ROASTPILOT_DEV"],
  ["T08", "target_db", "OTHER_TARGET"],
  ["T09", "capture", hash("9")],
  ["T10", "manifest", hash("9")],
  ["T11", "attempt", hash("9")],
  ["T12", "session", hash("9")],
  ["T13", "transaction", hash("9")],
] as const;

for (const [test, field, alternative] of changedBindings) {
  it(`${test} checks the specified witness`, () => {
    const { expected, value } = fixture();
    expect(verifyTargetPreflight(encode(value), { ...expected, [field]: alternative })).toEqual(reject("binding_mismatch"));
  });
}

it("T14 checks the specified witness", () => {
  const { expected, value } = fixture();
  value.observations.stage.query = value.observations.context.query;
  expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("observation_binding"));
});

it("T15 checks the specified witness", () => {
  const { expected, value } = fixture();
  value.observations.stage.value = null;
  expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("observation_contradiction"));
});

it("T16 checks the specified witness", () => {
  const { expected, value } = fixture();
  for (const status of ["unobserved", "failed", "indeterminate"]) {
    value.observations.stage.status = status;
    expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("observation_contradiction"));
  }
});

for (const [test, field, alternative] of [
  ["T17", "database", "UNEXPECTED_DB"],
  ["T18", "schema", "PUBLIC"],
  ["T19", "owner_role", "WRONG_OWNER"],
] as const) {
  it(`${test} checks the specified witness`, () => {
    const { expected, value } = fixture();
    value.observations.context.value![field] = alternative;
    expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("wrong_context"));
  });
}

for (const [test, role] of [["T20", "PUBLIC_WEB"], ["T21", "ROASTPILOT_AGENT"]] as const) {
  it(`${test} checks the specified witness`, () => {
    const { expected, value } = fixture(undefined, undefined, role);
    expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("wrong_context"));
  });
}

for (const [test, table] of [
  ["T22", "cloud_roasts"],
  ["T23", "roast_telemetry"],
  ["T24", "roast_artifacts"],
  ["T25", "tasting_reviews"],
  ["T26", "reference_roast_summaries"],
  ["T27", "cloud_roast_tombstones"],
  ["T28", "cloud_roast_field_revisions"],
] as const) {
  it(`${test} checks the specified witness`, () => {
    const { expected, value } = fixture();
    value.observations.table_counts.value![table] = 1;
    expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("nonempty_table"));
  });
}

it("T29 checks the specified witness", () => {
  const { expected, value } = fixture();
  value.observations.stage.value = 9;
  expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("nonempty_stage"));
});

it("T30 checks the specified witness", () => {
  const { expected, value } = fixture();
  value.observations.coordination.value = [];
  expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("wrong_coordination"));
});

it("T31 checks the specified witness", () => {
  const { expected, value } = fixture();
  value.observations.coordination.value!.push({ lock_name: "cloud_sync_writer", write_seq: 0 });
  expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("wrong_coordination"));
});

it("T32 checks the specified witness", () => {
  const { expected, value } = fixture();
  value.observations.coordination.value![0].lock_name = "unexpected";
  expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("wrong_coordination"));
});

it("T33 checks the specified witness", () => {
  const { expected, value } = fixture("ROASTPILOT", "ROASTPILOT");
  expect(verifyTargetPreflight(encode(value), expected)).toEqual(incomplete("same_name_authority"));
  const different = fixture("ROASTPILOT", "RECOVERY_QA");
  expect(verifyTargetPreflight(encode(different.value), different.expected).verdict).toBe("target_preflight_structurally_eligible");
});

it("T34 checks the specified witness", () => {
  const { expected, value } = fixture();
  for (const name of ["context", "table_counts", "coordination", "stage"] as const) {
    for (const status of ["unobserved", "failed", "indeterminate"]) {
      const one = structuredClone(value);
      one.observations[name].value = null;
      one.observations[name].status = status;
      expect(verifyTargetPreflight(encode(one), expected)).toEqual(incomplete("observation_incomplete"));
    }
  }
});

it("T35 checks the specified witness", () => {
  const { expected, value } = fixture("ROASTPILOT", "ROASTPILOT");
  value.observations.context.status = "unobserved";
  value.observations.context.value = null;
  value.observations.stage.value = 1;
  expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("nonempty_stage"));
});

it("T36 checks the specified witness", () => {
  const { expected, value } = fixture();
  value.observations.coordination.value![0].write_seq = Number.MAX_SAFE_INTEGER + 1;
  expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("schema"));
});

it("T37 checks the specified witness", () => {
  const { expected, value } = fixture();
  value.target_db = "lowercase_target";
  expect(verifyTargetPreflight(encode(value), { ...expected, target_db: value.target_db })).toEqual(reject("schema"));
});

it("requires canonical nested order and canonical coordination row order without deduplication", () => {
  const { expected, value } = fixture();
  const { query, status, value: facts } = value.observations.context;
  const reordered = { ...value, observations: { ...value.observations, context: { status, query, value: facts } } };
  expect(verifyTargetPreflight(encode(reordered), expected)).toEqual(reject("not_canonical"));
  value.observations.coordination.value!.push({ lock_name: "aaa", write_seq: 0 });
  expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("not_canonical"));
  value.observations.coordination.value!.reverse();
  expect(verifyTargetPreflight(encode(value), expected)).toEqual(reject("wrong_coordination"));
});

it("rejects omitted fields, extra keys, coercion, malformed refs and a malformed evidence root", () => {
  const { expected, value } = fixture();
  for (const corrupt of [
    { ...value, evidence: "unexpected" },
    { ...value, version: "1" },
    { ...value, source_db: "OTHER" },
    { ...value, capture: hash("A") },
    { ...value, cloud_commit: "abc" },
    { ...value, attempt: undefined },
    { ...value, extra: true },
    { ...value, observations: { ...value.observations, other: value.observations.stage } },
    { ...value, observations: { ...value.observations, stage: { ...value.observations.stage, value: "0" } } },
    { ...value, observations: { ...value.observations, stage: { ...value.observations.stage, status: "unknown" } } },
    { ...value, observations: { ...value.observations, stage: { ...value.observations.stage, value: undefined } } },
    { ...value, observations: { ...value.observations, coordination: { ...value.observations.coordination, value: [{ lock_name: "\uD800", write_seq: 0 }] } } },
    null,
  ]) expect(verifyTargetPreflight(encode(corrupt), expected)).toEqual(reject("schema"));
  expect(verifyTargetPreflight(new TextEncoder().encode("{"), expected)).toEqual(reject("schema"));
});

it("T38 checks the specified witness", () => {
  const { expected, value } = fixture();
  const bytes = encode(value);
  const result = verifyTargetPreflight(bytes, expected);
  if (result.verdict !== "target_preflight_structurally_eligible") throw new Error("fixture must be eligible");
  const row = result.facts.observations.coordination.value![0];
  expect(Reflect.set(row, "write_seq", 9), "T38 protected nested facts are immutable").toBe(false);
  expect(Reflect.set(result, "preflight", "synthetic")).toBe(false);
  expect(Reflect.set(result.facts, "target_db", "OTHER_TARGET")).toBe(false);
  expect(row.write_seq).toBe(0);
  expect(result.preflight).toBe(createHash("sha256").update(bytes).digest("hex"));
  expect(bytes).toEqual(encode(value));
  expect(Object.isFrozen(expected)).toBe(false);
});
