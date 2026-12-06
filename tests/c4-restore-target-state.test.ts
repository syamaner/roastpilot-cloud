import { expect, it, vi } from "vitest";
import * as baselineProducer from "../scripts/c4/restore-baseline.mts";
import { reconcile } from "../scripts/c4/restore-reconciliation.mts";
import { verifyTargetState, type TargetStateExpected, type TargetStateInputs } from "../scripts/c4/restore-target-state.mts";
import type { TargetPreflightExpected } from "../scripts/c4/restore-target-preflight.mts";
import { canonical, captureBytes, encode, expected, fixture, hash, manifest, ref, type Fixture } from "./c4-restore-fixture";

const rejected = (reason: string) => ({ verdict: "evidence_rejected", reason });
const pending = (reason: string) => ({ verdict: "evidence_incomplete", reason });
const matched = (bytes: Uint8Array) => ({ verdict: "target_state_structurally_matched", state: hash(bytes) });
const observed = <T>(query: number, value: T): { query: string; status: string; value: T | null } =>
  ({ query: ref(query), status: "observed", value });
const phaseNames = ["pre_put", "pre_commit", "post_restore"] as const;

function independentRows() {
  return {
    retained_roasts: [
      { id: "A", idempotency_key: "synthetic-key-A", public_slug: "synthetic-slug-A", operator_rating: 3 as number | null, operator_notes: "" as string | null, contributed_to_learning: true },
      { id: "C", idempotency_key: "synthetic-key-C", public_slug: "synthetic-slug-C", operator_rating: null as number | null, operator_notes: null as string | null, contributed_to_learning: true },
    ],
    tombstones: [
      { cloud_roast_id: "B" as string | null, idempotency_key: "synthetic-key-B", public_slug: "synthetic-slug-B", deletion_write_seq: 10 as number | null },
      { cloud_roast_id: null as string | null, idempotency_key: "synthetic-new-key", public_slug: "synthetic-new-slug", deletion_write_seq: 10 as number | null },
      { cloud_roast_id: null as string | null, idempotency_key: "synthetic-old-key", public_slug: "synthetic-old-slug", deletion_write_seq: null as number | null },
    ],
    revisions: ["A", "C"].flatMap(cloud_roast_id => ["contributed_to_learning", "operator_notes", "operator_rating"].map(field_name => ({
      cloud_roast_id, field_name, accepted_revision: cloud_roast_id === "A" && field_name === "operator_rating" ? 3 : 0,
      accepted_write_seq: 5,
    }))),
    counts: {
      cloud_roasts: 2, roast_telemetry: 2, roast_artifacts: 1, tasting_reviews: 2,
      cloud_roast_tombstones: 3, cloud_roast_field_revisions: 6,
    },
  };
}

function source() {
  const f = fixture();
  for (const artifact of f.g.artifacts) {
    const parent = f.g.roasts.find(r => r.id === artifact.roast_id)!;
    artifact.stage_path = "@app.roast_artifacts/" + parent.idempotency_key + "/synthetic.json";
  }
  for (const file of f.g.stage_files) file.run_key = "synthetic-key-" + file.run_key;
  f.g.roasts.find(r => r.id === "C")!.operator_rating = null;
  for (const rows of [f.g.revisions, f.p.revisions!]) {
    rows.find(r => r.cloud_roast_id === "A" && r.field_name === "operator_rating")!.accepted_revision = 3;
  }
  return f;
}

function getInputs(f: Fixture) {
  return { capture: captureBytes(f), manifest, graph: canonical(f.g), reconciliation: canonical(f.p) };
}

function preflightRecord({ owner_role, ...bindings }: TargetPreflightExpected, stageCount = 0) {
  return canonical({
    evidence: "roastpilot/c9-c4/restore-target-preflight", version: 1, ...bindings,
    observations: {
      context: observed(901, { database: bindings.target_db, schema: "APP", owner_role }),
      table_counts: observed(902, {
        cloud_roasts: 0, roast_telemetry: 0, roast_artifacts: 0, tasting_reviews: 0, reference_roast_summaries: 0,
        cloud_roast_tombstones: 0, cloud_roast_field_revisions: 0,
      }),
      coordination: observed(903, [{ lock_name: "cloud_sync_writer", write_seq: 7 }]),
      stage: observed(904, stageCount),
    },
  });
}

function sample(phase: TargetStateExpected["phase"] = "pre_put", postTransaction: string | null = null) {
  const f = source(), upstream = getInputs(f), reconciliation = expected(f);
  const produced = baselineProducer.deriveBaseline(reconcile(upstream.capture, upstream.manifest, upstream.graph, upstream.reconciliation, reconciliation));
  if (produced.verdict.verdict !== "baseline_derived" || !produced.bytes) throw Error("synthetic baseline fixture is ineligible");
  // The independent expected preflight and historical capture revisions intentionally differ.
  const preflight: TargetPreflightExpected = {
    cloud_commit: "e".repeat(40), plan_commit: "f".repeat(40), source_db: "ROASTPILOT_DEV", target_db: "_RECOVERY$01",
    capture: reconciliation.capture, manifest: reconciliation.manifest, attempt: reconciliation.attempt,
    session: ref(905), transaction: ref(906), owner_role: "SYNTHETIC_OWNER",
  };
  const preflightBytes = preflightRecord(preflight);
  const separateExpected: TargetStateExpected = {
    preflight, reconciliation, baselineDigest: hash(produced.bytes), preflightDigest: hash(preflightBytes),
    phase, session: ref(907), transaction: phase === "post_restore" ? postTransaction : ref(908),
  };
  const rows = independentRows();
  const record = {
    evidence: "roastpilot/c9-c4/restore-target-state", version: 1,
    phase, attempt: preflight.attempt, target_db: preflight.target_db, baseline: separateExpected.baselineDigest,
    preflight: separateExpected.preflightDigest, session: separateExpected.session, transaction: separateExpected.transaction,
    observations: {
      retained_roasts: observed(909, rows.retained_roasts),
      tombstones: observed(910, rows.tombstones),
      revisions: observed(911, rows.revisions),
      counts: observed(912, rows.counts),
    },
  };
  const inputs: TargetStateInputs = { ...upstream, preflight: preflightBytes, baseline: produced.bytes, state: canonical(record) };
  return { expected: separateExpected, record, inputs };
}
type Sample = ReturnType<typeof sample>;
const verify = (f: Sample) => verifyTargetState({ ...f.inputs, state: canonical(f.record) }, f.expected);

it("matches every required complete checkpoint with exact state digest only", () => {
  for (const [phase, transaction] of [
    ...phaseNames.map(phase => [phase, null] as const), ["post_restore", ref(952)] as const,
  ]) {
    const f = sample(phase, transaction);
    expect(verify(f)).toEqual(matched(f.inputs.state));
    expect(verifyTargetState(f.inputs, f.expected)).toEqual(matched(f.inputs.state));
  }
});

for (const [id, field, newValue] of [
  ["C01", "sourceDb", "ROASTPILOT"], ["C02", "capture", ref(949)],
  ["C03", "manifest", ref(949)], ["C04", "attempt", ref(949)],
] as const) {
  it(`${id} checks the specified witness`, () => {
    const f = sample();
    expect(verifyTargetState(f.inputs, { ...f.expected, reconciliation: { ...f.expected.reconciliation, [field]: newValue } }))
      .toEqual(rejected("independent_binding_mismatch"));
  });
}

it("C05 checks the specified witness", () => {
  const f = sample(), preflight = preflightRecord(f.expected.preflight, 1);
  expect(verifyTargetState({ ...f.inputs, preflight }, { ...f.expected, preflightDigest: hash(preflight) }))
    .toEqual(rejected("nonempty_stage"));
});
it("C06 checks the specified witness", () => {
  const f = sample();
  const preflightExpected = { ...f.expected.preflight, target_db: f.expected.preflight.source_db };
  const preflight = preflightRecord(preflightExpected);
  expect(verifyTargetState({ ...f.inputs, preflight }, { ...f.expected, preflight: preflightExpected, preflightDigest: hash(preflight) }))
    .toEqual(pending("same_name_authority"));
});
it("C07 checks the specified witness", () => {
  const f = sample();
  f.record.preflight = ref(949);
  expect(verifyTargetState({ ...f.inputs, state: canonical(f.record) }, { ...f.expected, preflightDigest: ref(949) }))
    .toEqual(rejected("preflight_digest_mismatch"));
});
it("C08 checks the specified witness", () => {
  const f = sample();
  const capture = f.inputs.capture.slice(0, -1);
  expect(verifyTargetState({ ...f.inputs, capture }, f.expected)).toEqual(rejected("capture_unverified"));
});
it("C09 checks the specified witness", () => {
  const f = sample(), g = source();
  Object.assign(g.p, { observation: "unreachable", session: null, context: null, boundary: null, statements: [], tombstones: null, revisions: null });
  expect(verifyTargetState({ ...f.inputs, reconciliation: canonical(g.p) }, { ...f.expected, reconciliation: expected(g) }))
    .toEqual(pending("source_unobserved"));
});
it("C10 checks the specified witness", () => {
  const f = sample(), g = source();
  g.p.boundary!.s0_seq = g.p.boundary!.s1_seq = 9;
  expect(verifyTargetState({ ...f.inputs, reconciliation: canonical(g.p) }, { ...f.expected, reconciliation: expected(g) }))
    .toEqual({ verdict: "reconciliation_stopped", reason: "source_discontinuity" });
});
it("C11 checks the specified witness", () => {
  const f = sample(), g = source();
  g.g.stage_files.push({ run_key: "synthetic-foreign", name: "other.json", bytes: 10, sha256: ref(950) });
  expect(verifyTargetState({ ...f.inputs, graph: canonical(g.g) }, { ...f.expected, reconciliation: expected(g) }))
    .toEqual(pending("unmatched_stage_file"));
});
it("C12 checks the specified witness", () => {
  const f = sample();
  const spy = vi.spyOn(baselineProducer, "deriveBaseline").mockReturnValue({ verdict: { verdict: "baseline_derived", baseline: f.expected.baselineDigest } });
  try { expect(verify(f)).toEqual(rejected("baseline_invalid")); }
  finally { spy.mockRestore(); }
});
it("C13 checks the specified witness", () => {
  const f = sample();
  // Put the invalid byte inside a well-formed private note to distinguish fatal decode from canonical rejection.
  f.record.observations.retained_roasts.value![0].operator_notes = "~";
  const bytes = canonical(f.record);
  bytes[bytes.indexOf(0x7e)] = 0xff;
  expect(verifyTargetState({ ...f.inputs, state: bytes }, f.expected)).toEqual(rejected("schema"));
});
it("C14 checks the specified witness", () => {
  const f = sample();
  f.record.transaction = null;
  expect(verifyTargetState({ ...f.inputs, state: canonical(f.record) }, { ...f.expected, transaction: null }))
    .toEqual(rejected("schema"));
});
it("C15 checks the specified witness", () => {
  const f = sample();
  const baseline = f.inputs.baseline.slice(0, -1), baselineDigest = hash(baseline);
  f.record.baseline = baselineDigest;
  expect(verifyTargetState({ ...f.inputs, baseline, state: canonical(f.record) }, { ...f.expected, baselineDigest }))
    .toEqual(rejected("baseline_digest_mismatch"));
});
it("C16 checks the specified witness", () => {
  const f = sample(), baseline = Uint8Array.from([...f.inputs.baseline, 10]);
  expect(verifyTargetState({ ...f.inputs, baseline }, f.expected)).toEqual(rejected("baseline_bytes_mismatch"));
});
it("C17 checks the specified witness", () => {
  const f = sample(), baseline = f.inputs.baseline.slice();
  baseline[0] = 0x20;
  expect(verifyTargetState({ ...f.inputs, baseline }, f.expected)).toEqual(rejected("baseline_bytes_mismatch"));
});
it("C18 checks the specified witness", () => {
  const f = sample();
  const rows = independentRows();
  const baseline = encode({
    evidence: "roastpilot/c9-c4/restore-baseline", version: 1, ...rows,
    retained_roasts: [{ ...rows.retained_roasts[0], operator_rating: "not-an-integer" }],
  });
  // A malformed producer is tested with a mock only. Actual positive fixtures use the real chain.
  const baselineDigest = hash(baseline);
  const spy = vi.spyOn(baselineProducer, "deriveBaseline").mockReturnValue({ verdict: { verdict: "baseline_derived", baseline: baselineDigest }, bytes: baseline });
  try { expect(verifyTargetState({ ...f.inputs, baseline }, { ...f.expected, baselineDigest })).toEqual(rejected("baseline_invalid")); }
  finally { spy.mockRestore(); }
});

it("C19 checks the specified witness", () => {
  const f = sample();
  const duplicateMember = new TextEncoder().encode(new TextDecoder().decode(f.inputs.state).replace('"version":1', '"version":1,"version":1'));
  for (const state of [f.inputs.state.slice(0, -1), duplicateMember])
    expect(verifyTargetState({ ...f.inputs, state }, f.expected)).toEqual(rejected("not_canonical"));
  f.record.observations.revisions.value!.reverse();
  expect(verifyTargetState({ ...f.inputs, state: encode(f.record) }, f.expected)).toEqual(rejected("not_canonical"));
});

it("rejects noncanonical ordering in each row collection", () => {
  for (const collection of ["retained_roasts", "tombstones", "revisions"] as const) {
    const f = sample();
    f.record.observations[collection].value!.sort((left, right) => {
      const a = JSON.stringify(left), b = JSON.stringify(right);
      return a < b ? 1 : a > b ? -1 : 0;
    });
    expect(verifyTargetState({ ...f.inputs, state: encode(f.record) }, f.expected)).toEqual(rejected("not_canonical"));
  }
});

for (const [id, field, newValue] of [
  ["C20", "phase", "pre_commit"], ["C21", "attempt", ref(949)], ["C22", "target_db", "OTHER_TARGET"],
  ["C23", "baseline", ref(949)], ["C24", "preflight", ref(949)], ["C25", "session", ref(949)], ["C26", "transaction", ref(949)],
] as const) {
  it(`${id} checks the specified witness`, () => {
    const f = sample();
    Object.assign(f.record, { [field]: newValue });
    expect(verify(f)).toEqual(rejected("phase_binding_mismatch"));
  });
}

it("C27 checks the specified witness", () => {
  const f = sample();
  f.record.observations.counts.query = f.record.observations.revisions.query;
  expect(verify(f)).toEqual(rejected("observation_binding"));
});

it("binds an unavailable post-restore transaction to the independent expectation in both directions", () => {
  const transaction = ref(952);
  for (const [recordValue, expectedValue] of [[null, transaction], [transaction, null]] as const) {
    const f = sample("post_restore", recordValue);
    expect(verifyTargetState(f.inputs, f.expected)).toEqual(matched(f.inputs.state));
    expect(verifyTargetState(f.inputs, { ...f.expected, transaction: expectedValue }))
      .toEqual(rejected("phase_binding_mismatch"));
  }
  for (const phase of ["pre_put", "pre_commit"] as const) {
    const f = sample(phase);
    expect(verifyTargetState(f.inputs, { ...f.expected, transaction: null }))
      .toEqual(rejected("phase_binding_mismatch"));
  }
});
it("C28 checks the specified witness", () => {
  const f = sample();
  f.record.observations.counts.value = null;
  expect(verify(f)).toEqual(rejected("observation_contradiction"));
});
it("C29 checks the specified witness", () => {
  const f = sample();
  f.record.observations.counts.status = "failed";
  expect(verify(f)).toEqual(rejected("observation_contradiction"));
});

for (const [id, field] of [["C30", "id"], ["C31", "idempotency_key"], ["C32", "public_slug"]] as const) {
  it(`${id} checks the specified witness`, () => {
    const f = sample(), rows = f.record.observations.retained_roasts.value!;
    rows[1][field] = rows[0][field];
    expect(verify(f)).toEqual(rejected("duplicate_roast_identity"));
  });
}

it("C33 checks the specified witness", () => {
  const f = sample();
  f.record.observations.retained_roasts.value![0].operator_notes = "synthetic-different-note";
  expect(verify(f)).toEqual(rejected("retained_roasts_mismatch"));
});

for (const [id, field] of [["C34", "idempotency_key"], ["C35", "public_slug"], ["C36", "cloud_roast_id"]] as const) {
  it(`${id} checks the specified witness`, () => {
    const f = sample(), rows = f.record.observations.tombstones.value!;
    rows[1][field] = rows[0][field]!;
    expect(verify(f)).toEqual(rejected("duplicate_tombstone_identity"));
  });
}
it("C37 checks the specified witness", () => {
  const f = sample();
  f.record.observations.tombstones.value![0].deletion_write_seq = 9;
  expect(verify(f)).toEqual(rejected("tombstones_mismatch"));
});
it("C38 checks the specified witness", () => {
  const f = sample(), rows = f.record.observations.revisions.value!;
  rows[1].field_name = rows[0].field_name;
  rows[1].accepted_write_seq = 4;
  expect(verify(f)).toEqual(rejected("duplicate_revision_identity"));
});
it("C39 checks the specified witness", () => {
  const f = sample();
  f.record.observations.revisions.value!.find(r => r.accepted_revision === 3)!.accepted_revision = 2;
  expect(verify(f)).toEqual(rejected("revisions_mismatch"));
});
for (const [id, position] of [
  ["C40", "cloud_roasts"], ["C45", "roast_telemetry"], ["C46", "roast_artifacts"],
  ["C47", "tasting_reviews"], ["C48", "cloud_roast_tombstones"], ["C49", "cloud_roast_field_revisions"],
] as const) {
  it(`${id} checks the specified witness`, () => {
    const f = sample();
    f.record.observations.counts.value![position]++;
    expect(verify(f)).toEqual(rejected("counts_mismatch"));
  });
}
it("C41 checks the specified witness", () => {
  const f = sample();
  for (const key of ["retained_roasts", "tombstones", "revisions", "counts"] as const) {
    for (const status of ["unobserved", "failed", "indeterminate"]) {
      const record = structuredClone(f.record);
      record.observations[key].status = status;
      record.observations[key].value = null;
      expect(verifyTargetState({ ...f.inputs, state: canonical(record) }, f.expected)).toEqual(pending("observation_incomplete"));
    }
  }
});
it("C42 checks the specified witness", () => {
  const f = sample();
  Object.assign(f.record.observations.counts, { unauthorized: "synthetic-unapproved-field" });
  expect(verify(f)).toEqual(rejected("schema"));
});
it("C43 checks the specified witness", () => {
  const f = sample();
  f.record.observations.retained_roasts.status = "unobserved";
  f.record.observations.retained_roasts.value = null;
  f.record.observations.counts.value!.roast_artifacts++;
  expect(verify(f)).toEqual(rejected("counts_mismatch"));
});
it("C44 checks the specified witness", () => {
  const f = sample();
  f.record.observations.revisions.value![0].field_name = "unexpected";
  expect(verify(f)).toEqual(rejected("schema"));
});

it("compares all retained values with exact NULL semantics and unchanged counts for every phase", () => {
  for (const phase of phaseNames) {
    for (const [index, edit] of [
      [0, { id: "B" }], [0, { idempotency_key: "synthetic-key-B" }], [0, { public_slug: "synthetic-slug-B" }],
      [0, { operator_rating: null }], [1, { operator_rating: 3 }],
      [0, { operator_notes: null }], [1, { operator_notes: "" }], [0, { contributed_to_learning: false }],
    ] as const) {
      const f = sample(phase);
      Object.assign(f.record.observations.retained_roasts.value![index], edit);
      expect(verify(f)).toEqual(rejected("retained_roasts_mismatch"));
    }
  }
});

it("compares all permanent tombstone values including both admitted legacy NULLs", () => {
  const alternates = [
    [0, { cloud_roast_id: "D" }], [0, { cloud_roast_id: null }], [2, { cloud_roast_id: "D" }],
    [0, { idempotency_key: "synthetic-key-D" }], [0, { public_slug: "synthetic-slug-D" }],
    [0, { deletion_write_seq: null }], [2, { deletion_write_seq: 10 }],
  ] as const;
  for (const [index, edit] of alternates) {
    const f = sample();
    Object.assign(f.record.observations.tombstones.value![index], edit);
    expect(verify(f)).toEqual(rejected("tombstones_mismatch"));
  }
});

it("requires exact revision membership, accepted revision and write sequence with unchanged counts", () => {
  for (const [edit, verdict] of [
    [{ cloud_roast_id: "D" }, "revisions_mismatch"], [{ field_name: "operator_notes" }, "duplicate_revision_identity"],
    [{ accepted_revision: 2 }, "revisions_mismatch"], [{ accepted_write_seq: 4 }, "revisions_mismatch"],
  ] as const) {
    const f = sample();
    Object.assign(f.record.observations.revisions.value!.find(r => r.accepted_revision === 3)!, edit);
    expect(verify(f)).toEqual(rejected(verdict));
  }
});

it("rejects missing and extra members independently of all six measured counts", () => {
  for (const [collection, reason] of [
    ["retained_roasts", "retained_roasts_mismatch"], ["tombstones", "tombstones_mismatch"], ["revisions", "revisions_mismatch"],
  ] as const) {
    const missing = sample();
    missing.record.observations[collection].value!.pop();
    expect(verify(missing)).toEqual(rejected(reason));
  }
  const extra = sample(), { retained_roasts, tombstones, revisions } = extra.record.observations;
  retained_roasts.value!.push({ ...retained_roasts.value![0], id: "D", idempotency_key: "extra-key", public_slug: "extra-slug" });
  expect(verify(extra)).toEqual(rejected("retained_roasts_mismatch"));
  retained_roasts.value!.pop();
  tombstones.value!.push({ ...tombstones.value![0], cloud_roast_id: "D", idempotency_key: "extra-key", public_slug: "extra-slug" });
  expect(verify(extra)).toEqual(rejected("tombstones_mismatch"));
  tombstones.value!.pop();
  revisions.value!.push({ ...revisions.value![0], cloud_roast_id: "D" });
  expect(verify(extra)).toEqual(rejected("revisions_mismatch"));
});

it("compares known rows and counts in contract precedence before an unavailable peer", () => {
  const f = sample();
  const { retained_roasts, tombstones, revisions, counts } = f.record.observations;
  retained_roasts.value![0].operator_rating = null;
  tombstones.value![0].deletion_write_seq = 1;
  revisions.value![0].accepted_write_seq = 1;
  counts.value!.roast_telemetry++;
  for (const [entry, verdict] of [
    [retained_roasts, "retained_roasts_mismatch"], [tombstones, "tombstones_mismatch"],
    [revisions, "revisions_mismatch"], [counts, "counts_mismatch"],
  ] as const) {
    expect(verify(f)).toEqual(rejected(verdict));
    entry.status = "indeterminate";
    entry.value = null;
  }
  expect(verify(f)).toEqual(pending("observation_incomplete"));
});

it("enforces upstream and observation precedence with simultaneous faults", () => {
  const f = sample();
  const preflight = preflightRecord(f.expected.preflight, 1);
  const capture = f.inputs.capture.slice(0, -1);
  const inputs = { ...f.inputs, capture, preflight };
  const bound = { ...f.expected, preflightDigest: hash(preflight) };
  expect(verifyTargetState(inputs, { ...bound, reconciliation: { ...bound.reconciliation, capture: ref(949) } }))
    .toEqual(rejected("independent_binding_mismatch"));
  expect(verifyTargetState(inputs, bound)).toEqual(rejected("nonempty_stage"));
  expect(verifyTargetState({ ...f.inputs, capture }, f.expected)).toEqual(rejected("capture_unverified"));

  const { counts, revisions } = f.record.observations;
  f.record.attempt = ref(949);
  counts.query = revisions.query;
  counts.status = "indeterminate";
  revisions.value![0].accepted_write_seq = 1;
  const state = canonical(f.record);
  expect(verifyTargetState({ ...f.inputs, state: state.slice(0, -1) }, f.expected)).toEqual(rejected("not_canonical"));
  expect(verify(f)).toEqual(rejected("phase_binding_mismatch"));
  f.record.attempt = f.expected.preflight.attempt;
  expect(verify(f)).toEqual(rejected("observation_binding"));
  counts.query = ref(912);
  expect(verify(f)).toEqual(rejected("observation_contradiction"));
  counts.status = "observed";
  expect(verify(f)).toEqual(rejected("revisions_mismatch"));
});

it("compares tombstones, revisions and counts and detects incomplete evidence at each checkpoint", () => {
  for (const phase of phaseNames) {
    const f = sample(phase);
    const { tombstones, revisions, counts } = f.record.observations;
    tombstones.value![0].deletion_write_seq = 1;
    revisions.value![0].accepted_write_seq = 1;
    counts.value!.roast_artifacts++;
    for (const [entry, reason] of [
      [tombstones, "tombstones_mismatch"], [revisions, "revisions_mismatch"], [counts, "counts_mismatch"],
    ] as const) {
      expect(verify(f)).toEqual(rejected(reason));
      entry.status = "unobserved";
      entry.value = null;
    }
    expect(verify(f)).toEqual(pending("observation_incomplete"));
  }
});

it("rejects closed record and value-shape violations without disclosing row data", () => {
  const f = sample();
  const cases = [
    { ...f.record, phase: "unknown" }, { ...f.record, version: 2 }, { ...f.record, target_db: "lower" },
    { ...f.record, baseline: "invalid" }, { ...f.record, authority: true }, { ...f.record, observations: {} },
    { ...f.record, observations: { ...f.record.observations, counts: observed(912, { ...independentRows().counts, cloud_roasts: Number.MAX_SAFE_INTEGER + 1 }) } },
    { ...f.record, observations: { ...f.record.observations, retained_roasts: observed(909, [{ ...independentRows().retained_roasts[0], contributed_to_learning: "true" }]) } },
  ];
  for (const data of cases) expect(verifyTargetState({ ...f.inputs, state: canonical(data) }, f.expected)).toEqual(rejected("schema"));
  expect(verifyTargetState({ ...f.inputs, state: new TextEncoder().encode("{") }, f.expected)).toEqual(rejected("schema"));
});
