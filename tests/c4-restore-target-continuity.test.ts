import { expect, it, vi } from "vitest";
import * as producer from "../scripts/c4/restore-baseline.mts";
import * as stateProducer from "../scripts/c4/restore-target-state.mts";
import * as supplementProducer from "../scripts/c4/restore-target-supplement.mts";
import { reconcile } from "../scripts/c4/restore-reconciliation.mts";
import { verifyTargetContinuity, type ContinuityPhase, type TargetContinuityExpected, type TargetContinuityInputs } from "../scripts/c4/restore-target-continuity.mts";
import * as preflightProducer from "../scripts/c4/restore-target-preflight.mts";
import type { TargetPreflightExpected } from "../scripts/c4/restore-target-preflight.mts";
import { canonical, captureBytes, encode, expected, fixture, hash, manifest, ref } from "./c4-restore-fixture";

const phases = ["preflight", "pre_put", "post_put", "pre_commit", "post_restore"] as const;
const observed = <T>(query: number, value: T): { query: string; status: string; value: T | null } => ({ query: ref(query), status: "observed", value });
const frame = (id: string) => hash(new TextEncoder().encode("roastpilot/c9-c4/roast-row/v1\n" + id));
const artifact = () => ({ run_key: "synthetic-key-A", name: "synthetic.json", bytes: 10, sha256: ref(600) });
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

function observedValues(emptyStage: boolean) {
  return {
    stage: observed(920, { reported_rows: emptyStage ? 0 : 1, entries: emptyStage ? [] : [artifact()] }),
    coordination: observed(921, [{ lock_name: "cloud_sync_writer", write_seq: 10 }]),
    quality: observed(922, 0),
    profiles: observed(923, {
      profiles: [
        { target: "summary", table: "cloud_roasts", output_rows: 1, rows_covered: 2, null_count: 0, wrong_type_count: 0, paths: [
          { path: "started_at_utc", count: 1 }, { path: "beans_added_at_utc", count: 0 }, { path: "first_crack_at_utc", count: 0 },
          { path: "beans_dropped_at_utc", count: 0 }, { path: "development_time_percent", count: 0 }, { path: "total_roast_seconds", count: 0 },
        ] },
        { target: "raw", table: "roast_telemetry", output_rows: 1, rows_covered: 2, null_count: 0, wrong_type_count: 0, paths: [] },
        { target: "key_patterns", table: "reference_roast_summaries", output_rows: 1, rows_covered: 1, null_count: 0, wrong_type_count: 0, paths: [] },
      ],
      additional_variant_scope: "none",
    }),
    presence: observed(924, { rows: [{ row: frame("A"), present: "100000" }, { row: frame("C"), present: "000000" }] }),
    orphans: observed(925, { roast_telemetry: 0, roast_artifacts: 0, tasting_reviews: 0 }),
    stale_ip_hashes: observed(926, 0),
  };
}


function sample(last: ContinuityPhase = "post_restore", readTransaction: string | null = null) {
  const f = source(), upstream = { capture: captureBytes(f), manifest, graph: canonical(f.g), reconciliation: canonical(f.p) };
  const reconciliation = expected(f);
  const derived = producer.deriveBaseline(reconcile(upstream.capture, upstream.manifest, upstream.graph, upstream.reconciliation, reconciliation));
  if (derived.verdict.verdict !== "baseline_derived" || !derived.bytes) throw Error("synthetic fixture must derive");
  const preflight: TargetPreflightExpected = {
    cloud_commit: "e".repeat(40), plan_commit: "f".repeat(40), source_db: "ROASTPILOT_DEV", target_db: "_RECOVERY$01",
    capture: reconciliation.capture, manifest: reconciliation.manifest, attempt: reconciliation.attempt,
    session: ref(905), transaction: ref(906), owner_role: "SYNTHETIC_OWNER",
  };
  const pre = JSON.parse(new TextDecoder().decode(preflightRecord(preflight))) as PreRecord;
  const preBytes = encode(pre), baselineDigest = hash(derived.bytes), preflightDigest = hash(preBytes);
  const final = last === "post_restore";
  const expectation: TargetContinuityExpected = {
    preflight, reconciliation, baselineDigest, preflightDigest, continuityDigest: "", lastPhase: last,
    executionExtent: last === "preflight" ? "before_copy" : last === "pre_put" ? "open_before_put" : "put_possible",
    commitStatus: final ? "committed" : "not_attempted", commitQuery: final ? ref(9999) : null,
    readSession: final ? ref(9900) : null, readTransaction: final ? readTransaction : null,
  };
  const states = phases.map((phase, i) => ({
    evidence: "roastpilot/c9-c4/restore-target-state", version: 1, phase, attempt: preflight.attempt,
    target_db: preflight.target_db, baseline: baselineDigest, preflight: preflightDigest,
    session: phase === "post_restore" ? expectation.readSession : preflight.session,
    transaction: phase === "post_restore" ? readTransaction : preflight.transaction,
    observations: {
      retained_roasts: observed(2000 + i * 100, independentRows().retained_roasts),
      tombstones: observed(2001 + i * 100, independentRows().tombstones),
      revisions: observed(2002 + i * 100, independentRows().revisions),
      counts: observed(2003 + i * 100, independentRows().counts),
    },
  }));
  const supplements = phases.map((phase, i) => {
    const v = observedValues(phase === "pre_put");
    const selected = phase === "pre_commit" ? { stage: v.stage, coordination: v.coordination, quality: v.quality }
      : phase === "post_restore" ? { stage: v.stage, profiles: v.profiles, presence: v.presence, orphans: v.orphans, stale_ip_hashes: v.stale_ip_hashes, quality: v.quality }
      : { stage: v.stage };
    Object.values(selected).forEach((entry, n) => { entry.query = ref(3000 + i * 100 + n); });
    return { ...states[i], evidence: "roastpilot/c9-c4/restore-target-supplement", observations: selected };
  });
  const record = {
    evidence: "roastpilot/c9-c4/restore-target-continuity", version: 1, attempt: preflight.attempt, target_db: preflight.target_db,
    reconciliation: reconciliation.reconciliation, baseline: baselineDigest, preflight: preflightDigest,
    phases: phases.slice(0, phases.indexOf(last) + 1).map((phase, i) => ({
      ordinal: i + 1, phase, session: phase === "post_restore" ? expectation.readSession! : preflight.session,
      transaction: phase === "post_restore" ? readTransaction : preflight.transaction,
      state: i === 1 || i === 3 || i === 4 ? "" as string | null : null,
      supplement: i !== 0 ? "" as string | null : null,
      commit: phase === "post_restore" ? { query: expectation.commitQuery!, session: preflight.session, transaction: preflight.transaction } : null,
      read_only: phase === "post_restore",
    })),
  };
  const inputs: TargetContinuityInputs = { ...upstream, baseline: derived.bytes, preflight: preBytes, continuity: new Uint8Array(), observations: [] };
  const sample = { f, pre, states, supplements, record, expectation, inputs };
  refresh(sample);
  return sample;
}
type PreRecord = { observations: {
  context: { query: string; status: string; value: { database: string; schema: string; owner_role: string } | null };
  table_counts: { query: string; status: string; value: { cloud_roasts: number } | null };
  coordination: { query: string; status: string; value: { lock_name: string; write_seq: number }[] | null };
  stage: { query: string; status: string; value: number | null };
} };
type Sample = ReturnType<typeof sample>;
function refresh(f: Pick<Sample, "record" | "states" | "supplements" | "expectation" | "inputs">) {
  const slots = f.record.phases.map((p, i) => ({
    state: p.state === null ? null : canonical(f.states[i]),
    supplement: p.supplement === null ? null : producer.baselineBytes(f.supplements[i]),
  }));
  slots.forEach((slot, i) => {
    f.record.phases[i].state = slot.state === null ? null : hash(slot.state);
    f.record.phases[i].supplement = slot.supplement === null ? null : hash(slot.supplement);
  });
  f.inputs = { ...f.inputs, observations: slots, continuity: encode(f.record) };
  f.expectation = { ...f.expectation, continuityDigest: hash(f.inputs.continuity) };
}
const verify = (f: Sample) => verifyTargetContinuity(f.inputs, f.expectation);
const check = (f: Sample, reason: string, outcome = "evidence_rejected", extra: Record<string, unknown> = {}) => {
  expect(verify(f)).toMatchObject({ reason, outcome, ...extra });
};
const envelope = (f: Sample) => { f.inputs = { ...f.inputs, continuity: encode(f.record) }; f.expectation = { ...f.expectation, continuityDigest: hash(f.inputs.continuity) }; };
const matched = (f: Sample) => check(f, "numeric_and_operator_corroboration_required", "target_continuity_structurally_matched", { phase: f.expectation.lastPhase, check: "continuity", responsibility: "keep_writers_disconnected" });

it("matches every legal prefix and both independently bound read transactions without bypassing numeric work", () => {
  for (const phase of phases) { const f = sample(phase); matched(f); expect(verify(f).outstanding).toContain("numeric_3_5"); }
  matched(sample("post_restore", ref(9901)));
  const f = sample("post_restore");
  f.expectation = { ...f.expectation, readSession: f.expectation.preflight.session };
  f.record.phases[4].session = f.expectation.preflight.session;
  f.states[4].session = f.supplements[4].session = f.expectation.preflight.session;
  refresh(f); matched(f);
});

for (const [id, field, value] of [
  ["K17", "sourceDb", "ROASTPILOT"], ["K18", "capture", ref(42)], ["K19", "manifest", ref(42)], ["K20", "attempt", ref(42)],
] as const) it(id + " checks the specified witness", () => {
  const f = sample("preflight");
  f.expectation = { ...f.expectation, reconciliation: { ...f.expectation.reconciliation, [field]: value } };
  check(f, "independent_binding_mismatch");
});
for (const [id, field, value] of [
  ["K21", "attempt", ref(42)], ["K22", "target_db", "WRONG_TARGET"], ["K23", "reconciliation", ref(42)],
  ["K24", "baseline", ref(42)], ["K25", "preflight", ref(42)],
] as const) it(id + " checks the specified witness", () => {
  const f = sample("preflight"); Object.assign(f.record, { [field]: value }); envelope(f); check(f, "binding_mismatch");
});
for (const [id, field] of [["K30", "commitQuery"], ["K31", "readSession"], ["K32", "readTransaction"]] as const) {
  it(id + " checks the specified witness", () => {
    const f = sample("pre_put"); f.expectation = { ...f.expectation, [field]: ref(42) }; check(f, "commit_status_mismatch");
  });
}
for (const [id, field] of [["K33", "commitQuery"], ["K34", "readSession"]] as const) it(id + " checks the specified witness", () => {
  const f = sample(); f.expectation = { ...f.expectation, [field]: null }; check(f, "commit_status_mismatch");
});
for (const [id, field, value, reason] of [
  ["K36", "ordinal", 2, "phase_order"], ["K37", "phase", "pre_put", "phase_order"],
  ["K38", "session", ref(42), "session_mismatch"], ["K39", "transaction", null, "transaction_mismatch"],
  ["K40", "read_only", true, "read_binding_mismatch"],
] as const) it(id + " checks the specified witness", () => {
  const f = sample("preflight"); Object.assign(f.record.phases[0], { [field]: value }); envelope(f); check(f, reason);
});
for (const [id, field] of [["K43", "query"], ["K44", "session"], ["K45", "transaction"]] as const) it(id + " checks the specified witness", () => {
  const f = sample(); f.record.phases[4].commit![field] = ref(42); envelope(f); check(f, "commit_binding_mismatch");
});
for (const [id, field, kind] of [
  ["K47", "state", "bytes"], ["K48", "state", "digest"], ["K49", "state", "missingBytes"], ["K50", "state", "missingDigest"],
  ["K81", "supplement", "bytes"], ["K82", "supplement", "digest"], ["K83", "supplement", "missingBytes"], ["K84", "supplement", "missingDigest"],
] as const) it(id + " checks the specified witness", () => {
  const f = sample("pre_put"), i = kind.startsWith("missing") ? 1 : 0;
  const slots = [...f.inputs.observations];
  if (kind === "bytes") slots[i] = { ...slots[i], [field]: encode({ phase: "pre_put" }) };
  if (kind === "digest") f.record.phases[i][field] = ref(42);
  if (kind === "missingBytes") slots[i] = { ...slots[i], [field]: null };
  if (kind === "missingDigest") f.record.phases[i][field] = null;
  f.inputs = { ...f.inputs, observations: slots }; envelope(f);
  check(f, kind === "missingDigest" ? "observation_slots" : kind === "missingBytes" ? "observation_missing" : "observation_forbidden", kind === "missingBytes" ? "evidence_incomplete" : "evidence_rejected");
});
it("K12 checks the specified witness", () => {
  const f = sample("preflight"); f.inputs = { ...f.inputs, continuity: new Uint8Array([0xff]) }; check(f, "schema");
});
it("K13 checks the specified witness", () => {
  const f = sample("preflight"); f.expectation = { ...f.expectation, continuityDigest: "invalid" }; check(f, "schema");
});
it("K14 checks the specified witness", () => {
  const f = sample("preflight"); f.inputs = { ...f.inputs, continuity: new Uint8Array([...f.inputs.continuity, 10]) }; check(f, "not_canonical");
});
it("K15 checks the specified witness", () => {
  const f = sample("preflight"); const { evidence, version, ...rest } = f.record;
  f.inputs = { ...f.inputs, continuity: encode({ version, evidence, ...rest }) }; check(f, "not_canonical");
});
it("K16 checks the specified witness", () => {
  const f = sample("preflight"); f.expectation = { ...f.expectation, continuityDigest: ref(42) }; check(f, "continuity_digest_mismatch");
});
it("K26 checks the specified witness", () => {
  const f = sample(); f.record.phases.pop(); envelope(f); check(f, "phase_order");
});
it("K27 checks the specified witness", () => {
  const f = sample("preflight"); f.inputs = { ...f.inputs, observations: [...f.inputs.observations, { state: null, supplement: null }] }; check(f, "observation_slots");
});
it("K28 checks the specified witness", () => {
  const f = sample("pre_put"); f.expectation = { ...f.expectation, executionExtent: "put_possible" }; check(f, "execution_extent_mismatch", "evidence_rejected", { stageResidual: true, responsibility: "isolate_target", keepWritersDisconnected: true });
});
it("K29 checks the specified witness", () => {
  const f = sample("pre_put"); f.expectation = { ...f.expectation, commitStatus: "unknown" }; check(f, "commit_status_mismatch", "evidence_rejected", { responsibility: "isolate_target" });
});
it("K35 checks the specified witness", () => {
  const f = sample("preflight"); f.pre.observations.stage.query = f.pre.observations.context.query;
  replacePreflight(f); check(f, "query_reuse");
});
it("K41 checks the specified witness", () => {
  const f = sample("preflight"); f.record.phases[0].commit = { query: ref(42), session: f.expectation.preflight.session, transaction: f.expectation.preflight.transaction };
  envelope(f); check(f, "commit_binding_mismatch", "evidence_rejected", { responsibility: "isolate_target" });
});
it("K42 checks the specified witness", () => {
  const f = sample(); f.record.phases[4].commit = null; envelope(f); check(f, "commit_binding_mismatch");
});
it("K46 checks the specified witness", () => {
  const f = sample("pre_put"); f.inputs = { ...f.inputs, observations: f.inputs.observations.slice(0, 1) }; check(f, "observation_missing", "evidence_incomplete", { responsibility: "isolate_target", keepWritersDisconnected: true });
});
it("K51 checks the specified witness", () => {
  const f = sample("pre_put"); f.record.phases[1].state = ref(42); envelope(f); check(f, "observation_digest_mismatch");
});
it("K52 checks the specified witness", () => {
  const f = sample("pre_put"); f.supplements[1].observations.stage.query = f.states[1].observations.counts.query;
  refresh(f); check(f, "query_reuse");
});
it("K53 checks the specified witness", () => {
  const f = sample(); f.expectation = { ...f.expectation, commitQuery: f.pre.observations.stage.query };
  f.record.phases[4].commit!.query = f.expectation.commitQuery!; envelope(f); check(f, "query_reuse");
});
function replacePreflight(f: Sample) {
  f.inputs = { ...f.inputs, preflight: encode(f.pre) };
  f.expectation = { ...f.expectation, preflightDigest: hash(f.inputs.preflight) };
  f.record.preflight = f.expectation.preflightDigest;
  for (const r of [...f.states, ...f.supplements]) r.preflight = f.expectation.preflightDigest;
  refresh(f);
}
it("K54 checks the specified witness", () => {
  const f = sample("preflight"); f.pre.observations.table_counts.value!.cloud_roasts = 1; replacePreflight(f);
  check(f, "nonempty_table", "evidence_rejected", { check: "preflight", responsibility: "stop_before_copy" });
});
it("K55 checks the specified witness", () => {
  const f = sample("preflight"), admitted = preflightProducer.verifyTargetPreflight(f.inputs.preflight, f.expectation.preflight);
  if (admitted.verdict !== "target_preflight_structurally_eligible") throw Error("fixture admission required");
  const spy = vi.spyOn(preflightProducer, "verifyTargetPreflight").mockReturnValue({ ...admitted, preflight: ref(42) });
  try { check(f, "binding_mismatch"); } finally { spy.mockRestore(); }
});
it("K56 checks the specified witness", () => {
  const f = sample("preflight"); f.inputs = { ...f.inputs, capture: f.inputs.capture.slice(0, -1) }; check(f, "capture_unverified", "evidence_rejected", { check: "baseline" });
});
it("K57 checks the specified witness", () => {
  const f = sample("preflight"); f.f.g.stage_files.push({ run_key: "foreign-key", name: "extra.json", bytes: 1, sha256: ref(42) });
  f.inputs = { ...f.inputs, graph: canonical(f.f.g) }; f.expectation = { ...f.expectation, reconciliation: expected(f.f) };
  check(f, "unmatched_stage_file", "evidence_incomplete", { check: "baseline" });
});
it("K58 checks the specified witness", () => {
  const f = sample("preflight"); const spy = vi.spyOn(producer, "deriveBaseline").mockReturnValue({ verdict: { verdict: "baseline_derived", baseline: f.expectation.baselineDigest } });
  try { check(f, "upstream_rejected"); } finally { spy.mockRestore(); }
});
it("K59 checks the specified witness", () => {
  const f = sample("preflight");
  const spy = vi.spyOn(producer, "deriveBaseline").mockReturnValue({ verdict: { verdict: "baseline_derived", baseline: ref(42) }, bytes: f.inputs.baseline });
  try { check(f, "binding_mismatch"); } finally { spy.mockRestore(); }
});
it("K60 checks the specified witness", () => {
  const f = sample("preflight"), derivedBytes = f.inputs.baseline;
  f.inputs = { ...f.inputs, baseline: derivedBytes.slice(0, -1) }; bindBaseline(f);
  const spy = vi.spyOn(producer, "deriveBaseline").mockReturnValue({ verdict: { verdict: "baseline_derived", baseline: f.expectation.baselineDigest }, bytes: derivedBytes });
  try { check(f, "binding_mismatch"); } finally { spy.mockRestore(); }
});
it("K61 checks the specified witness", () => {
  const f = sample("preflight"), derivedBytes = f.inputs.baseline;
  const baseline = derivedBytes.slice(); baseline[0] = 0x20; f.inputs = { ...f.inputs, baseline }; bindBaseline(f);
  const spy = vi.spyOn(producer, "deriveBaseline").mockReturnValue({ verdict: { verdict: "baseline_derived", baseline: f.expectation.baselineDigest }, bytes: derivedBytes });
  try { check(f, "binding_mismatch"); } finally { spy.mockRestore(); }
});
function stateMismatch(f: Sample, i = 1) { f.states[i].observations.retained_roasts.value![0].operator_rating = 4; }
function supplementPending(f: Sample, i = 1) { f.supplements[i].observations.stage.status = "unobserved"; f.supplements[i].observations.stage.value = null; }
it("K62 checks the specified witness", () => {
  const f = sample("pre_put"); stateMismatch(f); refresh(f); check(f, "retained_roasts_mismatch", "evidence_rejected", { check: "state" });
});
it("K63 checks the specified witness", () => {
  const f = sample("pre_put"); stateMismatch(f); supplementPending(f); refresh(f); check(f, "retained_roasts_mismatch", "evidence_rejected", { check: "state" });
  f.states[1].observations.retained_roasts.value![0].operator_rating = 3; refresh(f);
  check(f, "observation_incomplete", "evidence_incomplete", { check: "supplement" });
});
it("K64 checks the specified witness", () => {
  const f = sample("pre_put"); f.supplements[1].observations.stage.value!.reported_rows = 1; refresh(f); check(f, "stage_count_mismatch", "evidence_rejected", { check: "supplement" });
});
it("K66 checks the specified witness", () => {
  const f = sample("pre_put"); f.states[1].observations.counts.status = "failed"; f.states[1].observations.counts.value = null;
  f.supplements[1].observations.stage.value!.reported_rows = 1; refresh(f);
  check(f, "stage_count_mismatch", "evidence_rejected", { check: "supplement" });
  f.supplements[1].observations.stage.value!.reported_rows = 0; refresh(f); check(f, "observation_incomplete", "evidence_incomplete", { check: "state" });
});
it("K67 checks the specified witness", () => {
  const f = sample("pre_put"); supplementPending(f); refresh(f); check(f, "observation_incomplete", "evidence_incomplete", { check: "supplement" });
});
it("K68 checks the specified witness", () => {
  const f = sample("preflight"); f.pre.observations.stage.value = 1; replacePreflight(f); check(f, "nonempty_stage");
});
for (const [id, verdict, reason] of [["K01", "reconciliation_stopped", "upstream_stopped"], ["K02", "evidence_rejected", "upstream_rejected"], ["K85", "evidence_incomplete", "upstream_incomplete"]] as const) {
  it(id + " checks the specified witness", () => {
    const f = sample("preflight"), sentinel = "PRIVATE_NOTE_SECRET_QUERY_PATH_DIGEST_" + ref(42);
    const spy = vi.spyOn(producer, "deriveBaseline").mockReturnValue({ verdict: { verdict, reason: sentinel } });
    try { check(f, reason, verdict); expect(JSON.stringify(verify(f))).not.toContain(sentinel); } finally { spy.mockRestore(); }
  });
}

it("K03 checks the specified witness", () => {
  const f = sample("preflight"); f.record.phases[0].commit = { query: ref(42), session: ref(43), transaction: ref(44) };
  envelope(f); expect(verify(f).responsibility).toBe("isolate_target");
});
it("K04 checks the specified witness", () => {
  const f = sample("pre_put"); f.supplements[1].observations.stage.value = null; f.supplements[1].observations.stage.status = "unobserved";
  refresh(f); const slots = [...f.inputs.observations]; slots[1] = { ...slots[1], supplement: encode({ ...f.supplements[1], observations: {} }) };
  f.inputs = { ...f.inputs, observations: slots }; f.record.phases[1].supplement = hash(slots[1].supplement!); envelope(f);
  expect(verify(f)).toMatchObject({ stageResidual: true, reason: "schema" });
});
it("K05 checks the specified witness", () => {
  const f = sample("pre_put"); supplementPending(f); refresh(f); expect(verify(f).stageResidual).toBe(true);
});
it("K06 checks the specified witness", () => {
  const f = sample("pre_put"); f.supplements[1].observations.stage.value!.reported_rows = 1; refresh(f); expect(verify(f).stageResidual).toBe(true);
});
it("K07 checks the specified witness", () => {
  const f = sample("pre_put"); f.supplements[1].observations.stage.value!.entries.push(artifact()); refresh(f); expect(verify(f).stageResidual).toBe(true);
});
it("K08 checks the specified witness", () => {
  const f = sample("preflight"); f.expectation = { ...f.expectation, executionExtent: "open_before_put" };
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
});
it("K09 checks the specified witness", () => {
  const f = sample("preflight"); matched(f); expect(verify(f).responsibility).toBe("keep_writers_disconnected");
});
it("K10 checks the specified witness", () => {
  const f = sample("preflight"); f.expectation = { ...f.expectation, executionExtent: "unknown" };
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
});
it("K11 checks the specified witness", () => {
  const f = sample("pre_put"); stateMismatch(f); refresh(f);
  expect(verify(f)).toMatchObject({ responsibility: "rollback_rows", stageResidual: false, reason: "retained_roasts_mismatch" });
});
it("K69 checks the specified witness", () => {
  const aligned = sample("preflight"); aligned.inputs = { ...aligned.inputs, continuity: new Uint8Array() };
  aligned.expectation = { ...aligned.expectation, continuityDigest: hash(aligned.inputs.continuity) };
  expect(verify(aligned)).toMatchObject({ reason: "schema", responsibility: "isolate_target", stageResidual: true });
  const f = sample("preflight"); f.inputs = { ...f.inputs, continuity: new Uint8Array() };
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
});
it("K70 checks the specified witness", () => {
  const isolated = sample("preflight"); Object.assign(isolated.expectation, { executionExtent: "invalid-extent" });
  expect(verify(isolated)).toMatchObject({ reason: "schema", responsibility: "isolate_target", stageResidual: true });
  matched(sample("preflight"));
  const f = sample("preflight"); f.expectation = { ...f.expectation, continuityDigest: "bad-ref" };
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
});
it("K71 checks the specified witness", () => {
  const aligned = sample("preflight"); aligned.inputs = { ...aligned.inputs, continuity: new Uint8Array([...aligned.inputs.continuity, 10]) };
  aligned.expectation = { ...aligned.expectation, continuityDigest: hash(aligned.inputs.continuity) };
  expect(verify(aligned)).toMatchObject({ reason: "not_canonical", responsibility: "isolate_target", stageResidual: true });
  const f = sample("preflight"); f.inputs = { ...f.inputs, continuity: new Uint8Array([...f.inputs.continuity, 10]) };
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
});
it("K72 checks the specified witness", () => {
  const f = sample("pre_put"); const slots = [...f.inputs.observations]; slots[1] = { ...slots[1], state: null };
  f.inputs = { ...f.inputs, observations: slots }; expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
});
it("K73 checks the specified witness", () => {
  const f = sample("preflight"); f.expectation = { ...f.expectation, commitQuery: ref(42) }; expect(verify(f).responsibility).toBe("isolate_target");
});
it("K74 checks the specified witness", () => {
  const later = sample("pre_commit"); stateMismatch(later); later.states[3].phase = "post_restore"; refresh(later);
  check(later, "phase_binding_mismatch", "evidence_rejected", { phase: "pre_commit", responsibility: "isolate_target", stageResidual: true });
  const f = sample("pre_put"); f.states[1].phase = "post_restore"; refresh(f);
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true, reason: "phase_binding_mismatch" });
});
it("K75 checks the specified witness", () => {
  const f = sample("preflight"); f.pre.observations.stage.status = "indeterminate"; f.pre.observations.stage.value = null; replacePreflight(f);
  expect(verify(f)).toMatchObject({ stageResidual: true, reason: "observation_incomplete" });
});
it("K76 checks the specified witness", () => {
  const f = sample("preflight"); f.pre.observations.stage.value = 1; replacePreflight(f);
  expect(verify(f)).toMatchObject({ stageResidual: true, reason: "nonempty_stage", responsibility: "stop_before_copy" });
});
it("K77 checks the specified witness", () => {
  const f = sample("preflight"); f.record.phases[0].phase = "post_put"; envelope(f);
  expect(verify(f)).toMatchObject({ stageResidual: true, reason: "phase_order" });
});
it("K78 checks the specified witness", () => {
  const f = sample("pre_put"); f.supplements[1].phase = "post_put"; refresh(f);
  expect(verify(f)).toMatchObject({ stageResidual: true, reason: "phase_binding_mismatch" });
});
it("K79 checks the specified witness", () => {
  const f = sample("preflight"); f.record.phases[0].phase = "pre_put"; envelope(f);
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", reason: "phase_order" });
});
it("K80 checks the specified witness", () => {
  const complete = sample("preflight"), state = canonical(complete.states[1]);
  complete.inputs = { ...complete.inputs, observations: [{ state, supplement: null }] };
  complete.record.phases[0].state = hash(state); envelope(complete);
  expect(verify(complete)).toMatchObject({ reason: "observation_forbidden", responsibility: "isolate_target", stageResidual: true });
  const f = sample("preflight"); f.inputs = { ...f.inputs, observations: [{ state: encode({ phase: "pre_put" }), supplement: null }] };
  f.record.phases[0].state = hash(f.inputs.observations[0].state!); envelope(f);
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", reason: "observation_forbidden" });
});
for (const [id, field] of [["K86", "readSession"], ["K87", "readTransaction"]] as const) it(id + " checks the specified witness", () => {
  const f = sample("preflight"); f.expectation = { ...f.expectation, [field]: ref(42) };
  expect(verify(f).responsibility).toBe("isolate_target");
});
it("K88 checks the specified witness", () => {
  const f = sample("preflight"); f.expectation = { ...f.expectation, lastPhase: "post_restore" };
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", reason: "phase_order" });
});
it("rejects malformed, duplicate-key, unconsumed, reordered and altered UTF-8 records", () => {
  const f = sample("preflight");
  for (const [bytes, reason] of [
    [encode({ ...f.record, extra: true }), "schema"],
    [new TextEncoder().encode(new TextDecoder().decode(f.inputs.continuity).replace('"version":1', '"version":1,"version":1')), "not_canonical"],
    [new Uint8Array([0xef, 0xbb, 0xbf, ...f.inputs.continuity]), "schema"],
    [f.inputs.continuity.slice(0, -1), "not_canonical"],
    [encode({ ...f.record, phases: [{ ...f.record.phases[0], ordinal: 1.5 }] }), "schema"],
  ] as const) expect(verifyTargetContinuity({ ...f.inputs, continuity: bytes }, f.expectation)).toMatchObject({ outcome: "evidence_rejected", reason, responsibility: "isolate_target", stageResidual: true });
  const g = sample(); g.record.phases.reverse(); envelope(g); check(g, "phase_order");
});
it("missing both mandatory refs and bytes is incomplete rather than a shorter successful prefix", () => {
  const f = sample("pre_put"); f.record.phases[1].state = null; refresh(f);
  check(f, "observation_missing", "evidence_incomplete");
});
it("source stop, same-name pending and unavailable source retain their native ordering", () => {
  const f = sample("preflight"); f.f.p.boundary!.s0_seq = f.f.p.boundary!.s1_seq = 9;
  f.inputs = { ...f.inputs, reconciliation: canonical(f.f.p) }; f.expectation = { ...f.expectation, reconciliation: expected(f.f) };
  f.record.reconciliation = f.expectation.reconciliation.reconciliation; envelope(f);
  check(f, "source_discontinuity", "reconciliation_stopped");
  Object.assign(f.f.p, { observation: "unreachable", session: null, context: null, boundary: null, statements: [], tombstones: null, revisions: null });
  f.inputs = { ...f.inputs, reconciliation: canonical(f.f.p) }; f.expectation = { ...f.expectation, reconciliation: expected(f.f) };
  f.record.reconciliation = f.expectation.reconciliation.reconciliation; envelope(f); check(f, "source_unobserved", "evidence_incomplete");
  const g = sample("preflight");
  g.expectation = { ...g.expectation, preflight: { ...g.expectation.preflight, target_db: "ROASTPILOT_DEV" } };
  g.record.target_db = "ROASTPILOT_DEV"; Object.assign(g.pre, { target_db: "ROASTPILOT_DEV" });
  g.pre.observations.context.value!.database = "ROASTPILOT_DEV"; replacePreflight(g); check(g, "same_name_authority", "evidence_incomplete");
});
it("a concrete earlier failure is unchanged by a later success but its duties reflect commit exposure", () => {
  const f = sample("pre_put"); stateMismatch(f); refresh(f);
  const g = sample(); stateMismatch(g); refresh(g);
  expect(verify(f)).toMatchObject({ phase: "pre_put", reason: "retained_roasts_mismatch", responsibility: "rollback_rows", stageResidual: false });
  expect(verify(g)).toMatchObject({ phase: "pre_put", reason: "retained_roasts_mismatch", responsibility: "isolate_target", stageResidual: true });
});
it("competing rejections retain state priority and incorrect binding precedes incorrect values", () => {
  const f = sample("pre_put"); stateMismatch(f); f.supplements[1].observations.stage.value!.reported_rows = 1; refresh(f);
  check(f, "retained_roasts_mismatch", "evidence_rejected", { check: "state" });
  f.states[1].session = ref(42); refresh(f); check(f, "phase_binding_mismatch", "evidence_rejected", { check: "state" });
});
it("raw packet content, identity, private notes, counts and refs never escape the closed result", () => {
  const f = sample("pre_put"), secret = "PRIVATE_CONTENT_PATH_QUERY_" + ref(42);
  f.states[1].observations.retained_roasts.value![0].operator_notes = secret; refresh(f);
  const result = verify(f), text = JSON.stringify(result);
  check(f, "retained_roasts_mismatch");
  for (const prohibited of [secret, f.record.attempt, f.record.target_db, f.expectation.baselineDigest, f.expectation.commitQuery!, "synthetic-key-A"]) if (prohibited) expect(text).not.toContain(prohibited);
  expect(Object.keys(result)).toEqual(["phase", "check", "outcome", "reason", "responsibility", "stageResidual", "keepWritersDisconnected", "outstanding"]);
});
it("K65 checks the specified witness", () => {
  const f = sample("pre_put"); f.supplements[1].observations.stage.value!.reported_rows = 1; refresh(f);
  const spy = vi.spyOn(stateProducer, "verifyTargetState").mockReturnValue({ verdict: "reconciliation_stopped", reason: "source_discontinuity" });
  try { check(f, "source_discontinuity", "reconciliation_stopped", { check: "state" }); } finally { spy.mockRestore(); }
});
it("K98 checks the specified witness", () => {
  const f = sample("pre_put"); f.states[1].observations.counts.query = "invalid-query-ref"; refresh(f);
  check(f, "schema", "evidence_rejected", { check: "state" });
});
for (const [id, kind] of [["K89", "supplement"], ["K90", "state"]] as const) it(id + " checks the specified witness", () => {
  const f = sample("pre_put"); f.record.phases[1][kind] = null; refresh(f);
  expect(verify(f)).toMatchObject({ reason: "observation_missing", stageResidual: true, responsibility: "isolate_target" });
});
it("K91 checks the specified witness", () => {
  const comparison = sample("pre_put"); Object.assign(comparison.supplements[1].observations.stage.value!, { reported_rows: "bad-value" }); refresh(comparison);
  expect(verify(comparison).responsibility).toBe("rollback_rows");
  const operands = [...comparison.inputs.observations];
  const duplicated = new TextEncoder().encode(new TextDecoder().decode(operands[1].supplement!).replace('"version":1', '"version":1,"version":1'));
  operands[1] = { ...operands[1], supplement: duplicated }; comparison.inputs = { ...comparison.inputs, observations: operands }; comparison.record.phases[1].supplement = hash(duplicated); envelope(comparison);
  expect(verify(comparison).responsibility).toBe("isolate_target");
  const f = sample("pre_put"), slots = [...f.inputs.observations];
  const duplicate = new TextEncoder().encode(new TextDecoder().decode(slots[1].supplement!).replace('"version":1', '"version":1,"version":1'));
  slots[1] = { ...slots[1], supplement: duplicate }; f.inputs = { ...f.inputs, observations: slots };
  f.record.phases[1].supplement = hash(duplicate); envelope(f);
  expect(verify(f)).toMatchObject({ stageResidual: true, responsibility: "isolate_target", reason: "not_canonical" });
});
it("K92 checks the specified witness", () => {
  const f = sample("preflight"); f.expectation = { ...f.expectation, commitStatus: "committed" };
  expect(verify(f)).toMatchObject({ stageResidual: true, responsibility: "isolate_target" });
});
it("K93 checks the specified witness", () => {
  expect(verify(contradictoryPrefix("count")).stageResidual).toBe(true);
  for (const lastPhase of ["post_put", "pre_commit", "post_restore"] as const) {
    const f = sample("preflight"); f.expectation = { ...f.expectation, lastPhase };
    expect(verify(f)).toMatchObject({ stageResidual: true, reason: "phase_order" });
  }
});
it("K94 checks the specified witness", () => {
  const f = sample("preflight"); f.expectation = { ...f.expectation, commitStatus: "unknown" };
  expect(verify(f).responsibility).toBe("isolate_target");
});
it("K95 checks the specified witness", () => {
  const f = sample("preflight"); f.record.phases[0].phase = "post_restore"; envelope(f);
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", reason: "phase_order" });
});
it("K96 checks the specified witness", () => {
  const f = sample("pre_put"); f.states[1].evidence = "wrong-evidence"; refresh(f); check(f, "schema", "evidence_rejected", { check: "state" });
});
it("K97 checks the specified witness", () => {
  const f = sample(); stateMismatch(f); f.supplements[4].session = ref(42); refresh(f);
  check(f, "phase_binding_mismatch", "evidence_rejected", { phase: "post_restore", check: "supplement" });
  f.supplements[4].session = f.expectation.readSession!; refresh(f);
  check(f, "retained_roasts_mismatch", "evidence_rejected", { phase: "pre_put", check: "state" });
});
it("independently checks every observation identity binding across both channels before values", () => {
  for (const kind of ["state", "supplement"] as const) for (const [key, value] of [
    ["phase", "pre_commit"], ["attempt", ref(42)], ["target_db", "WRONG_TARGET"], ["baseline", ref(42)],
    ["preflight", ref(42)], ["session", ref(42)], ["transaction", ref(42)],
  ] as const) {
    const f = sample("pre_put"); Object.assign(kind === "state" ? f.states[1] : f.supplements[1], { [key]: value }); refresh(f);
    check(f, "phase_binding_mismatch", "evidence_rejected", { check: kind });
  }
});
for (const [id, field, value] of [["K99", "evidence", "wrong-evidence"], ["K100", "version", 2], ["K101", "extra", true]] as const) it(id + " checks the specified witness", () => {
  const f = sample("preflight"); Object.assign(f.record, { [field]: value }); envelope(f); check(f, "schema");
});
it("K102 checks the specified witness", () => {
  const f = sample("preflight"); Object.assign(f.record.phases[0], { extra: true }); envelope(f); check(f, "schema");
});
it("K103 checks the specified witness", () => {
  const f = sample(); Object.assign(f.record.phases[4].commit!, { extra: true }); envelope(f); check(f, "schema");
});
it("K104 checks the specified witness", () => {
  const f = sample("preflight"); f.record.phases[0].ordinal = 0; envelope(f); check(f, "schema");
});
it("K105 checks the specified witness", () => {
  const f = sample("preflight"); f.expectation = { ...f.expectation, commitQuery: ref(42) };
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
});
it("K106 checks the specified witness", () => {
  const comparison = sample("pre_put"), comparisonSlots = [...comparison.inputs.observations];
  const nestedValue = '{"x":'.repeat(15000) + 'null' + '}'.repeat(15000);
  const original = new TextDecoder().decode(comparisonSlots[1].supplement!);
  const nestedRecord = original.replace('"reported_rows":0', '"reported_rows":' + nestedValue);
  expect(nestedRecord).not.toBe(original);
  const nestedBytes = new TextEncoder().encode(nestedRecord);
  comparisonSlots[1] = { ...comparisonSlots[1], supplement: nestedBytes };
  comparison.inputs = { ...comparison.inputs, observations: comparisonSlots };
  comparison.record.phases[1].supplement = hash(nestedBytes); envelope(comparison);
  expect(verify(comparison)).toMatchObject({ reason: "schema", responsibility: "isolate_target", stageResidual: true });
  const ordinary = sample("pre_put"); Object.assign(ordinary.supplements[1].observations.stage.value!, { reported_rows: "malformed-comparison-value" }); refresh(ordinary);
  const ordinaryResult = verify(ordinary);
  expect(ordinaryResult).toMatchObject({ reason: "schema", responsibility: "rollback_rows", stageResidual: true });
  const supplementText = new TextDecoder().decode(ordinary.inputs.observations[1].supplement!);
  const canonicalSupplement = producer.baselineBytes;
  let encodingExceptionObserved = false;
  const encoder = vi.spyOn(producer, "baselineBytes").mockImplementation(value => {
    if (JSON.stringify(value) + "\n" === supplementText) {
      encodingExceptionObserved = true;
      encoder.mockRestore();
      throw Error("LOCAL_CANONICAL_ENCODING_EXCEPTION");
    }
    return canonicalSupplement(value);
  });
  try {
    expect(verify(ordinary)).toMatchObject({ reason: ordinaryResult.reason, responsibility: "isolate_target", stageResidual: true });
    expect(encodingExceptionObserved).toBe(true);
  } finally { encoder.mockRestore(); }
  expect(verify(ordinary)).toEqual(ordinaryResult);
  const f = sample("pre_put"), slots = [...f.inputs.observations];
  const deep = '{"x":'.repeat(15000) + 'null' + '}'.repeat(15000);
  const bytes = new TextEncoder().encode('{"deep":' + deep + ',' + new TextDecoder().decode(slots[1].supplement!).slice(1));
  slots[1] = { ...slots[1], supplement: bytes }; f.inputs = { ...f.inputs, observations: slots };
  f.record.phases[1].supplement = hash(bytes); envelope(f);
  expect(verify(f)).toMatchObject({ reason: "schema", responsibility: "isolate_target", stageResidual: true });
});


it("K107 checks the specified witness", () => {
  const f = sample("preflight");
  for (const lastPhase of ["pre_put", "post_put", "pre_commit"] as const) {
    matched(sample(lastPhase));
    f.expectation = { ...f.expectation, lastPhase };
    expect(verify(f)).toMatchObject({ reason: "phase_order", responsibility: "isolate_target", stageResidual: true });
  }
  const finalClaim = sample("preflight"); finalClaim.expectation = { ...finalClaim.expectation, lastPhase: "post_restore" };
  expect(verify(finalClaim)).toMatchObject({ reason: "phase_order", responsibility: "isolate_target", stageResidual: true });
  matched(sample("post_restore"));
});
it("K108 checks the specified witness", () => {
  const f = sample("preflight");
  const text = new TextDecoder().decode(f.inputs.preflight).replace('"value":0}}}', '"value":1,"value":0}}}');
  expect(text).not.toBe(new TextDecoder().decode(f.inputs.preflight));
  f.inputs = { ...f.inputs, preflight: new TextEncoder().encode(text) };
  f.expectation = { ...f.expectation, preflightDigest: hash(f.inputs.preflight) };
  f.record.preflight = f.expectation.preflightDigest; envelope(f);
  expect(verify(f)).toMatchObject({ reason: "not_canonical", stageResidual: true });
  const g = sample("preflight"); matched(g); expect(verify(g).stageResidual).toBe(false);
});
it("K109 checks the specified witness", () => {
  const f = sample("preflight"); f.expectation = { ...f.expectation, continuityDigest: ref(42) };
  expect(verify(f)).toMatchObject({ reason: "continuity_digest_mismatch", stageResidual: true });
  const g = sample("pre_put"); g.states[1].attempt = ref(42); refresh(g);
  expect(verify(g)).toMatchObject({ reason: "phase_binding_mismatch", stageResidual: true, responsibility: "isolate_target" });
});
it("K110 checks the specified witness", () => {
  const result = verify(sample("preflight"));
  expect(Object.isFrozen(result.outstanding)).toBe(true);
  expect(() => (result.outstanding as string[]).pop()).toThrow();
  expect(verify(sample("preflight")).outstanding).toContain("disconnected_writers");
});
it("K111 checks the specified witness", () => {
  const f = sample("post_restore", ref(906));
  f.expectation = { ...f.expectation, readSession: f.expectation.preflight.session };
  f.record.phases[4].session = f.states[4].session = f.supplements[4].session = f.expectation.preflight.session;
  refresh(f); check(f, "read_binding_mismatch");
  check(sample("post_restore", ref(906)), "read_binding_mismatch", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  matched(sample("post_restore", ref(9901))); matched(sample("post_restore", null));
});
function stoppedSource(f: Sample) {
  f.f.p.boundary!.s0_seq = f.f.p.boundary!.s1_seq = 9;
  f.inputs = { ...f.inputs, reconciliation: canonical(f.f.p) };
  f.expectation = { ...f.expectation, reconciliation: expected(f.f) };
  f.record.reconciliation = f.expectation.reconciliation.reconciliation; envelope(f);
}
function sameName(f: Sample) {
  f.expectation = { ...f.expectation, preflight: { ...f.expectation.preflight, target_db: "ROASTPILOT_DEV" } };
  f.record.target_db = "ROASTPILOT_DEV"; Object.assign(f.pre, { target_db: "ROASTPILOT_DEV" });
  f.pre.observations.context.value!.database = "ROASTPILOT_DEV"; replacePreflight(f);
}
it("K112 checks the specified witness", () => {
  const f = sample("preflight"); sameName(f);
  check(f, "same_name_authority", "evidence_incomplete"); stoppedSource(f);
  check(f, "source_discontinuity", "reconciliation_stopped", { check: "baseline" });
  const g = sample("preflight"); supplementPending(g);
  g.pre.observations.stage.status = "indeterminate"; g.pre.observations.stage.value = null; replacePreflight(g);
  check(g, "observation_incomplete", "evidence_incomplete");
  g.inputs = { ...g.inputs, capture: g.inputs.capture.slice(0, -1) };
  check(g, "capture_unverified", "evidence_rejected", { check: "baseline" });
});
it("K113 checks the specified witness", () => {
  const f = sample("pre_put"), secret = "PRIVATE_THROW_SENTINEL_PATH_QUERY";
  const spy = vi.spyOn(stateProducer, "verifyTargetState").mockImplementation(() => { throw Error(secret); });
  try {
    check(f, "upstream_rejected", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
    expect(JSON.stringify(verify(f))).not.toContain(secret);
    expect(verify(f).outstanding).toEqual(exactCorroborations);
  } finally { spy.mockRestore(); }
  stateMismatch(f); refresh(f); check(f, "retained_roasts_mismatch");
});
it("uses each predecessor canonical encoder for conflicting observation bytes", () => {
  const f = sample("pre_put");
  // State canonicalisation sorts retained rows; supplement canonicalisation preserves profile tuples.
  f.states[1].observations.retained_roasts.value!.reverse(); refresh(f);
  matched(f); expect(verify(f).stageResidual).toBe(false);
  const slots = [...f.inputs.observations];
  slots[1] = { ...slots[1], state: encode(f.states[1]) };
  f.inputs = { ...f.inputs, observations: slots }; f.record.phases[1].state = hash(slots[1].state!); envelope(f);
  expect(verify(f)).toMatchObject({ reason: "not_canonical", stageResidual: true });
});

it("paired real chains retain later state and supplement failures and incomplete PUT duties", () => {
  for (const phase of ["pre_commit", "post_restore"] as const) {
    const i = phases.indexOf(phase), f = sample(phase);
    matched(f); stateMismatch(f, i); supplementPending(f, i); refresh(f);
    check(f, "retained_roasts_mismatch", "evidence_rejected", { phase, check: "state", responsibility: phase === "pre_commit" ? "rollback_rows" : "isolate_target", stageResidual: true });
    f.states[i].observations.retained_roasts.value![0].operator_rating = 3; refresh(f);
    check(f, "observation_incomplete", "evidence_incomplete", { phase, check: "supplement" });
    f.supplements[i].observations.stage.status = "observed";
    f.supplements[i].observations.stage.value = { reported_rows: 2, entries: [artifact()] }; refresh(f);
    check(f, "stage_count_mismatch", "evidence_rejected", { phase, check: "supplement" });
  }
  const f = sample("post_put"); matched(f); supplementPending(f, 2); refresh(f);
  check(f, "observation_incomplete", "evidence_incomplete", { phase: "post_put", responsibility: "rollback_rows", stageResidual: true });
});
it("paired final independent read bindings and read-only claims are enforced", () => {
  for (const field of ["readSession", "readTransaction"] as const) for (const value of [null, ref(42)]) {
    const f = sample("post_restore", field === "readTransaction" && value === null ? ref(9901) : null);
    matched(f); f.expectation = { ...f.expectation, [field]: value };
    check(f, field === "readSession" && value === null ? "commit_status_mismatch" : field === "readSession" ? "session_mismatch" : "transaction_mismatch");
  }
  const f = sample(); matched(f); f.record.phases[4].read_only = false; envelope(f); check(f, "read_binding_mismatch");
});
it("paired phase extent and final commit status cannot admit incomplete execution", () => {
  for (const phase of ["post_put", "pre_commit", "post_restore"] as const) for (const executionExtent of ["before_copy", "open_before_put", "unknown"] as const) {
    const f = sample(phase); matched(f); f.expectation = { ...f.expectation, executionExtent }; check(f, "execution_extent_mismatch");
  }
  for (const commitStatus of ["unknown", "not_attempted"] as const) {
    const f = sample(); matched(f); f.expectation = { ...f.expectation, commitStatus }; check(f, "commit_status_mismatch");
  }
  const f = sample("pre_commit"); matched(f); f.record.phases.push(sample().record.phases[4]); envelope(f); check(f, "phase_order");
});
it("paired queries cannot be reused across phases, preflight or commit", () => {
  for (const query of [ref(3100), ref(904), ref(9999)]) {
    const f = sample(); matched(f); f.supplements[4].observations.stage.query = query; refresh(f); check(f, "query_reuse");
  }
});

it("K114 checks the specified witness", () => {
  const f = sample("preflight"); f.pre.observations.stage.status = "indeterminate"; f.pre.observations.stage.value = null; replacePreflight(f);
  f.inputs = { ...f.inputs, capture: f.inputs.capture.slice(0, -1) };
  check(f, "capture_unverified", "evidence_rejected", { check: "baseline" });
});
it("K115 checks the specified witness", () => {
  const f = sample("preflight"); sameName(f);
  check(f, "same_name_authority", "evidence_incomplete", { check: "preflight" });
});
it("later incomplete inventory and competing failures keep phase-specific duties", () => {
  const put = sample("post_put"); matched(put);
  put.supplements[2].observations.stage.value = { reported_rows: 0, entries: [] }; refresh(put);
  check(put, "stage_missing", "evidence_rejected", { phase: "post_put", responsibility: "rollback_rows", stageResidual: true });
  for (const phase of ["pre_commit", "post_restore"] as const) {
    const f = sample(phase), i = phases.indexOf(phase);
    f.states[i].observations.counts.status = "indeterminate"; f.states[i].observations.counts.value = null;
    f.supplements[i].observations.stage.value!.reported_rows = 2; refresh(f);
    check(f, "stage_count_mismatch", "evidence_rejected", { phase, check: "supplement", responsibility: phase === "pre_commit" ? "rollback_rows" : "isolate_target" });
    f.supplements[i].observations.stage.value!.reported_rows = 1; refresh(f);
    check(f, "observation_incomplete", "evidence_incomplete", { phase, check: "state" });
  }
});
it("preflight malformed and integrity-conflicting evidence retains stage duties", () => {
  for (const bytes of [encode({ observations: { stage: { status: "observed", value: 0 } } }), new Uint8Array([255])]) {
    const f = sample("preflight"); f.inputs = { ...f.inputs, preflight: bytes };
    f.expectation = { ...f.expectation, preflightDigest: hash(bytes) }; f.record.preflight = hash(bytes); envelope(f);
    expect(verify(f)).toMatchObject({ reason: "schema", stageResidual: true });
  }
  for (const kind of ["state", "supplement"] as const) {
    const f = sample("pre_put"); f.record.phases[1][kind] = ref(42); envelope(f);
    expect(verify(f)).toMatchObject({ reason: "observation_digest_mismatch", stageResidual: true, responsibility: "isolate_target" });
  }
  const f = sample("preflight"); f.record.attempt = ref(42); envelope(f);
  expect(verify(f)).toMatchObject({ reason: "binding_mismatch", stageResidual: true });
});

it("K116 checks the specified witness", () => {
  const f = sample("preflight");
  f.expectation = { ...f.expectation, reconciliation: { ...f.expectation.reconciliation, sourceDb: "ROASTPILOT" } };
  expect(verify(f)).toMatchObject({ reason: "independent_binding_mismatch", stageResidual: true });
});

it("K117 checks the specified witness", () => {
  for (const key of ["session", "transaction"] as const) {
    const f = sample("pre_put"); matched(f);
    f.record.phases[1][key] = ref(42); f.states[1][key] = ref(42); f.supplements[1][key] = ref(42); refresh(f);
    expect(verify(f)).toMatchObject({ reason: key === "session" ? "session_mismatch" : "transaction_mismatch", stageResidual: true, responsibility: "isolate_target" });
  }
});
it("K118 checks the specified witness", () => {
  for (const kind of ["state", "supplement"] as const) {
    const f = sample("pre_put");
    Object.assign(kind === "state" ? f.states[1] : f.supplements[1], { extra: true }); refresh(f);
    expect(verify(f)).toMatchObject({ reason: "schema", stageResidual: true, responsibility: "isolate_target" });
    stoppedSource(f);
    expect(verify(f)).toMatchObject({ reason: "source_discontinuity", stageResidual: true, responsibility: "isolate_target" });
  }
});
it("same write session permits a fresh read transaction and rejects reuse across read sessions", () => {
  const f = sample("post_restore", ref(9901));
  f.expectation = { ...f.expectation, readSession: f.expectation.preflight.session };
  f.record.phases[4].session = f.states[4].session = f.supplements[4].session = f.expectation.preflight.session; refresh(f); matched(f);
  const g = sample("post_restore", ref(906)); check(g, "read_binding_mismatch");
});


function unobservedSource(f: Sample) {
  Object.assign(f.f.p, { observation: "unreachable", session: null, context: null, boundary: null, statements: [], tombstones: null, revisions: null });
  f.inputs = { ...f.inputs, reconciliation: canonical(f.f.p) };
  f.expectation = { ...f.expectation, reconciliation: expected(f.f) };
  f.record.reconciliation = f.expectation.reconciliation.reconciliation; envelope(f);
}
function sameNameChain(f: Sample) {
  sameName(f);
  for (const r of [...f.states, ...f.supplements]) r.target_db = f.expectation.preflight.target_db;
  refresh(f);
}
it("records early clean versus malformed controls without changing exposure policy", () => {
  const clean = sample("pre_put"); matched(clean); expect(verify(clean).stageResidual).toBe(false);
  const malformed = sample("pre_put"); Object.assign(malformed.states[1], { extra: true }); refresh(malformed);
  expect(verify(malformed)).toMatchObject({ reason: "schema", responsibility: "isolate_target", stageResidual: true });
  for (const invalid of [false, true]) {
    const f = sample("pre_put");
    if (invalid) { Object.assign(f.states[1], { extra: true }); refresh(f); }
    stoppedSource(f);
    expect(verify(f)).toMatchObject({ outcome: "reconciliation_stopped", reason: "source_discontinuity", responsibility: "isolate_target", stageResidual: true });
  }
});
it("real predecessor stops and pending results retain duties at every later checkpoint", () => {
  for (const phase of ["pre_put", "pre_commit", "post_restore"] as const) {
    for (const mode of ["stop", "unobserved", "same_name", "failed_preflight"] as const) {
      const f = sample(phase);
      if (mode === "stop") stoppedSource(f);
      if (mode === "unobserved") unobservedSource(f);
      if (mode === "same_name") sameNameChain(f);
      if (mode === "failed_preflight") { f.pre.observations.table_counts.value!.cloud_roasts = 1; replacePreflight(f); }
      const reason = mode === "stop" ? "source_discontinuity" : mode === "unobserved" ? "source_unobserved" : mode === "same_name" ? "same_name_authority" : "nonempty_table";
      const outcome = mode === "stop" ? "reconciliation_stopped" : mode === "failed_preflight" ? "evidence_rejected" : "evidence_incomplete";
      expect(verify(f)).toMatchObject({ phase: "preflight", reason, outcome, responsibility: mode === "failed_preflight" && phase !== "post_restore" ? "rollback_rows" : "isolate_target", stageResidual: true });
    }
  }
});
it("K119 checks the specified witness", () => {
  for (const mode of ["eligible", "pending", "rejected"] as const) {
    const f = sample("preflight");
    if (mode === "pending") { f.pre.observations.stage.status = "indeterminate"; f.pre.observations.stage.value = null; }
    if (mode === "rejected") f.pre.observations.table_counts.value!.cloud_roasts = 1;
    if (mode === "eligible") f.pre.observations.context.query = ref(7777);
    f.inputs = { ...f.inputs, preflight: encode(f.pre) };
    expect(verify(f)).toMatchObject({ reason: "binding_mismatch", outcome: "evidence_rejected" });
  }
});
it("K120 checks the specified witness", () => {
  for (const stop of [false, true]) {
    const f = sample("preflight"); if (stop) stoppedSource(f);
    f.inputs = { ...f.inputs, baseline: encode({ substituted: true }) };
    expect(verify(f)).toMatchObject({ reason: "binding_mismatch", outcome: "evidence_rejected" });
  }
});

function bindBaseline(f: Sample) {
  f.expectation = { ...f.expectation, baselineDigest: hash(f.inputs.baseline) };
  f.record.baseline = f.expectation.baselineDigest;
  for (const r of [...f.states, ...f.supplements]) r.baseline = f.expectation.baselineDigest;
  refresh(f);
}
const exactCorroborations = [
  "original_and_current_source", "stable_history_through_put_and_commit", "target_and_role", "same_name_dr_approval",
  "actual_phase_timing", "uninterrupted_write_session_and_transaction", "commit_success_and_linkage", "read_only_verification",
  "disconnected_writers", "complete_listings", "artifact_row_path_mapping_and_checksum_acquisition", "additional_variant_scope",
  "thirty_day_observation_clock", "summary_arithmetic", "numeric_3_5", "live_qualification",
];
it("every failure class and success retain the exact corroboration inventory including disconnected writers", () => {
  const rejected = sample("pre_put"); stateMismatch(rejected); refresh(rejected);
  const incomplete = sample("pre_put"); supplementPending(incomplete); refresh(incomplete);
  const stopped = sample("pre_put"); stoppedSource(stopped);
  const samples = [rejected, incomplete, stopped, sample()];
  expect(samples.map(f => verify(f).outcome)).toEqual(["evidence_rejected", "evidence_incomplete", "reconciliation_stopped", "target_continuity_structurally_matched"]);
  for (const f of samples) {
    expect(verify(f).outstanding).toEqual(exactCorroborations);
    expect(Object.isFrozen(verify(f).outstanding)).toBe(true);
  }
});
it("post_restore commit and read sentinels never leak through successful or failed results", () => {
  const f = sample("post_restore", ref(81003));
  f.expectation = { ...f.expectation, commitQuery: ref(81001), readSession: ref(81002) };
  f.record.phases[4].commit!.query = f.expectation.commitQuery!;
  f.record.phases[4].session = f.states[4].session = f.supplements[4].session = f.expectation.readSession!;
  const secret = "POST_RESTORE_PRIVATE_NOTE_QUERY_PATH_SENTINEL";
  refresh(f); matched(f);
  const clean = JSON.stringify(verify(f));
  f.states[4].observations.retained_roasts.value![0].operator_notes = secret; refresh(f);
  check(f, "retained_roasts_mismatch", "evidence_rejected", { phase: "post_restore" });
  const rejected = JSON.stringify(verify(f));
  for (const value of [secret, ref(81001), ref(81002), ref(81003), f.expectation.preflight.session, f.expectation.preflight.transaction, f.record.target_db, f.expectation.baselineDigest]) {
    expect(clean).not.toContain(value); expect(rejected).not.toContain(value);
  }
  expect(verify(f).outstanding).toEqual(exactCorroborations);
});
it("K121 checks the specified witness", () => {
  const f = sample("pre_put"); stateMismatch(f); refresh(f);
  expect(verify(f)).toMatchObject({ reason: "retained_roasts_mismatch", responsibility: "rollback_rows", stageResidual: false });
  f.states[1].observations.retained_roasts.value![0].operator_rating = 3;
  f.states[1].observations.retained_roasts.value!.push({ ...f.states[1].observations.retained_roasts.value![0] }); refresh(f);
  expect(verify(f)).toMatchObject({ reason: "duplicate_roast_identity", responsibility: "rollback_rows", stageResidual: true });
});
it("same-name and unobserved source pending tie retains preflight priority", () => {
  for (const phase of ["preflight", "pre_put", "pre_commit", "post_restore"] as const) {
    const f = sample(phase); sameNameChain(f); unobservedSource(f);
    expect(verify(f)).toMatchObject({ reason: "same_name_authority", outcome: "evidence_incomplete", check: "preflight", responsibility: phase === "preflight" ? "stop_before_copy" : "isolate_target", stageResidual: phase !== "preflight" });
  }
});

it("K122 checks the specified witness", () => {
  const f = sample("pre_put");
  f.record.phases[1].session = f.states[1].session = f.supplements[1].session = ref(88001); refresh(f);
  const state = vi.spyOn(stateProducer, "verifyTargetState"), supplement = vi.spyOn(supplementProducer, "verifyTargetSupplement");
  try {
    check(f, "session_mismatch");
    const calls = [...state.mock.calls, ...supplement.mock.calls]; expect(calls.length).toBeGreaterThan(0);
    expect(calls.every(([, binding]) => binding.session === ref(905))).toBe(true);
  } finally { state.mockRestore(); supplement.mockRestore(); }
});
it("K123 checks the specified witness", () => {
  const f = sample("pre_put");
  f.record.phases[1].phase = f.states[1].phase = f.supplements[1].phase = "pre_commit"; refresh(f);
  const state = vi.spyOn(stateProducer, "verifyTargetState"), supplement = vi.spyOn(supplementProducer, "verifyTargetSupplement");
  try {
    check(f, "phase_order");
    const calls = [...state.mock.calls, ...supplement.mock.calls]; expect(calls.length).toBeGreaterThan(0);
    expect(calls.every(([, binding]) => binding.phase === "pre_put")).toBe(true);
  } finally { state.mockRestore(); supplement.mockRestore(); }
});
it("K124 checks the specified witness", () => {
  const f = sample("pre_put");
  f.record.phases[1].transaction = f.states[1].transaction = f.supplements[1].transaction = ref(88002); refresh(f);
  const state = vi.spyOn(stateProducer, "verifyTargetState"), supplement = vi.spyOn(supplementProducer, "verifyTargetSupplement");
  try {
    check(f, "transaction_mismatch");
    const calls = [...state.mock.calls, ...supplement.mock.calls]; expect(calls.length).toBeGreaterThan(0);
    expect(calls.every(([, binding]) => binding.transaction === ref(906))).toBe(true);
  } finally { state.mockRestore(); supplement.mockRestore(); }
});

it("unexpected observation ordinal remains conservative with empty or either populated channel", () => {
  for (const channel of [null, "state", "supplement"] as const) {
    const f = sample("post_restore"), extra = { state: null as Uint8Array | null, supplement: null as Uint8Array | null };
    if (channel !== null) extra[channel] = channel === "state" ? canonical(f.states[1]) : producer.baselineBytes(f.supplements[1]);
    f.inputs = { ...f.inputs, observations: [...f.inputs.observations, extra] };
    expect(verify(f)).toMatchObject({ reason: "observation_slots", outcome: "evidence_rejected", responsibility: "isolate_target", stageResidual: true });
  }
});


it("K125 checks the specified witness", () => {
  const rejected = sample("pre_put"); stateMismatch(rejected); refresh(rejected);
  const incomplete = sample("pre_put"); supplementPending(incomplete); refresh(incomplete);
  const stopped = sample("pre_put"); stoppedSource(stopped);
  for (const f of [rejected, incomplete, stopped, sample()]) expect(verify(f).keepWritersDisconnected).toBe(true);
});
it("K126 checks the specified witness", () => {
  const f = sample("pre_put");
  const spy = vi.spyOn(stateProducer, "verifyTargetState").mockImplementation(() => { throw Error("PRIVATE_DUTY_THROW_SENTINEL"); });
  try { expect(verify(f).keepWritersDisconnected).toBe(true); } finally { spy.mockRestore(); }
});
it("K127 checks the specified witness", () => {
  for (const phase of ["preflight", "pre_put", "pre_commit"] as const) for (const field of ["session", "transaction"] as const) for (const value of [null, ref(89006)]) {
    const f = sample(phase); Object.assign(f.expectation.preflight, { [field]: value });
    expect(verify(f)).toMatchObject({ responsibility: "isolate_target", keepWritersDisconnected: true });
  }
});
it("K128 checks the specified witness", () => {
  for (const phase of ["preflight", "pre_put", "pre_commit"] as const) for (const field of ["session", "transaction"] as const) for (const value of [null, ref(89001), undefined]) {
    const f = sample(phase); if (value === undefined) Reflect.deleteProperty(f.pre, field); else Object.assign(f.pre, { [field]: value }); replacePreflight(f);
    expect(verify(f)).toMatchObject({ reason: value === null || value === undefined ? "schema" : "binding_mismatch", responsibility: "isolate_target", keepWritersDisconnected: true });
    stoppedSource(f);
    expect(verify(f)).toMatchObject({ reason: "source_discontinuity", responsibility: "isolate_target", keepWritersDisconnected: true });
  }
});
it("K129 checks the specified witness", () => {
  const aligned = sample("pre_put");
  aligned.record.phases[1].transaction = aligned.states[1].transaction = aligned.supplements[1].transaction = ref(89002); refresh(aligned);
  check(aligned, "transaction_mismatch", "evidence_rejected", { responsibility: "isolate_target", keepWritersDisconnected: true });
  for (const phase of ["preflight", "pre_put", "pre_commit"] as const) for (const field of ["transaction", "session"] as const) for (const value of [null, ref(89002), undefined]) {
    const f = sample(phase), i = phases.indexOf(phase);
    if (value === undefined) Reflect.deleteProperty(f.record.phases[i], field); else Object.assign(f.record.phases[i], { [field]: value }); envelope(f);
    const reason = value === undefined || (field === "session" && value === null) ? "schema" : field === "session" ? "session_mismatch" : "transaction_mismatch";
    expect(verify(f)).toMatchObject({ reason, responsibility: "isolate_target", keepWritersDisconnected: true });
  }
});
it("K130 checks the specified witness", () => {
  for (const phase of ["pre_put", "pre_commit"] as const) for (const kind of ["state", "supplement"] as const) for (const field of ["session", "transaction"] as const) for (const value of [null, ref(89003), undefined]) {
    const f = sample(phase), i = phases.indexOf(phase), record = kind === "state" ? f.states[i] : f.supplements[i];
    if (value === undefined) Reflect.deleteProperty(record, field); else Object.assign(record, { [field]: value });
    refresh(f);
    expect(verify(f)).toMatchObject({ outcome: "evidence_rejected", responsibility: "isolate_target", keepWritersDisconnected: true });
  }
});
it("known open write identity retains rollback for comparison-only defects through pre_commit", () => {
  for (const phase of ["pre_put", "pre_commit"] as const) for (const kind of ["state", "supplement"] as const) for (const mode of ["mismatch", "malformed", "missing"] as const) {
    const f = sample(phase), i = phases.indexOf(phase);
    if (kind === "state") {
      if (mode === "missing") { f.states[i].observations.counts.status = "unobserved"; f.states[i].observations.counts.value = null; }
      else if (mode === "malformed") Object.assign(f.states[i].observations.counts.value!, { cloud_roasts: "malformed-comparison-value" });
      else stateMismatch(f, i);
    } else if (mode === "missing") supplementPending(f, i);
    else Object.assign(f.supplements[i].observations.stage.value!, { reported_rows: mode === "malformed" ? "malformed-comparison-value" : 2 });
    refresh(f);
    expect(verify(f)).toMatchObject({ outcome: mode === "missing" ? "evidence_incomplete" : "evidence_rejected", responsibility: "rollback_rows", keepWritersDisconnected: true });
    if (mode === "malformed") expect(verify(f).stageResidual).toBe(true);
    Object.assign(f.pre, { transaction: null }); replacePreflight(f);
    expect(verify(f)).toMatchObject({ outcome: "evidence_rejected", responsibility: "isolate_target", keepWritersDisconnected: true, stageResidual: true });
  }
});
it("distinct post_restore reads stay separate from write-identity corroboration", () => {
  for (const transaction of [null, ref(89004)]) {
    const f = sample("post_restore", transaction); matched(f);
    expect(verify(f)).toMatchObject({ responsibility: "keep_writers_disconnected", keepWritersDisconnected: true });
    Object.assign(f.pre, { session: null }); replacePreflight(f);
    expect(verify(f)).toMatchObject({ responsibility: "isolate_target", keepWritersDisconnected: true });
  }
});


function bindPreflightBytes(f: Sample, bytes: Uint8Array) {
  f.inputs = { ...f.inputs, preflight: bytes };
  f.expectation = { ...f.expectation, preflightDigest: hash(bytes) }; f.record.preflight = f.expectation.preflightDigest;
  for (const r of [...f.states, ...f.supplements]) r.preflight = f.expectation.preflightDigest;
  refresh(f);
}
it("K131 checks the specified witness", () => {
  for (const phase of ["pre_put", "pre_commit"] as const) for (const field of ["session", "transaction"] as const) for (const malformed of [false, true]) {
    const f = sample(phase), correct = field === "session" ? ref(905) : ref(906);
    if (malformed) { Object.assign(f.pre.observations.table_counts.value!, { cloud_roasts: "malformed-comparison-value" }); replacePreflight(f); }
    const before = new TextDecoder().decode(f.inputs.preflight), needle = '"' + field + '":"' + correct + '"';
    const duplicate = before.replace(needle, '"' + field + '":"' + ref(89007) + '",' + needle); expect(duplicate).not.toBe(before);
    bindPreflightBytes(f, new TextEncoder().encode(duplicate));
    expect(verify(f)).toMatchObject({ reason: malformed ? "schema" : "not_canonical", responsibility: "isolate_target", keepWritersDisconnected: true, stageResidual: true });
    stoppedSource(f);
    expect(verify(f)).toMatchObject({ reason: "source_discontinuity", responsibility: "isolate_target", keepWritersDisconnected: true, stageResidual: true });
  }
  for (const phase of ["pre_put", "pre_commit"] as const) {
    const f = sample(phase), record = JSON.parse(new TextDecoder().decode(f.inputs.preflight)) as Record<string, unknown>;
    const { evidence, version, ...rest } = record;
    bindPreflightBytes(f, encode({ version, evidence, ...rest }));
    expect(verify(f)).toMatchObject({ reason: "not_canonical", responsibility: "isolate_target", keepWritersDisconnected: true, stageResidual: true });
  }
  for (const kind of ["preflight", "state"] as const) {
    const control = sample("pre_put");
    if (kind === "preflight") { Object.assign(control.pre.observations.table_counts.value!, { cloud_roasts: "malformed-comparison-value" }); replacePreflight(control); }
    else { Object.assign(control.states[1].observations.counts.value!, { cloud_roasts: "malformed-comparison-value" }); refresh(control); }
    expect(verify(control)).toMatchObject({ reason: "schema", responsibility: "rollback_rows", keepWritersDisconnected: true, stageResidual: true });
  }
});


function omitPeer(f: Sample, index: number, kind: "state" | "supplement") {
  f.record.phases[index][kind] = null; refresh(f);
}
it("K132 checks the specified witness", () => {
  const sentinel = "PRIVATE_FORGED_UPSTREAM_SUCCESS_NOTE_QUERY_PATH";
  for (const kind of ["state", "supplement"] as const) {
    const f = sample("pre_put");
    const forged = { verdict: "target_continuity_structurally_matched", reason: sentinel };
    const spy = kind === "state"
      ? vi.spyOn(stateProducer, "verifyTargetState").mockReturnValue(forged as unknown as ReturnType<typeof stateProducer.verifyTargetState>)
      : vi.spyOn(supplementProducer, "verifyTargetSupplement").mockReturnValue(forged as unknown as ReturnType<typeof supplementProducer.verifyTargetSupplement>);
    try {
      check(f, "upstream_rejected", "evidence_rejected", { check: kind });
      expect(JSON.stringify(verify(f))).not.toContain(sentinel);
    } finally { spy.mockRestore(); }
  }
});
it("K133 checks the specified witness", () => {
  for (const phase of ["pre_put", "pre_commit", "post_restore"] as const) {
    const f = sample(phase), i = phases.indexOf(phase), count = phase === "pre_put" ? 0 : 1; omitPeer(f, i, "state");
    f.supplements[i].observations.stage.value!.reported_rows = count + 1; refresh(f);
    check(f, "stage_count_mismatch", "evidence_rejected", { phase, check: "supplement", responsibility: "isolate_target" });
    f.supplements[i].observations.stage.value!.reported_rows = count; refresh(f);
    check(f, "observation_missing", "evidence_incomplete", { phase, check: "continuity", responsibility: "isolate_target" });
  }
});
it("K134 checks the specified witness", () => {
  for (const phase of ["pre_put", "pre_commit", "post_restore"] as const) {
    const f = sample(phase), i = phases.indexOf(phase); omitPeer(f, i, "supplement"); stateMismatch(f, i); refresh(f);
    check(f, "retained_roasts_mismatch", "evidence_rejected", { phase, check: "state", responsibility: "isolate_target" });
    f.states[i].observations.retained_roasts.value![0].operator_rating = 3; refresh(f);
    check(f, "observation_missing", "evidence_incomplete", { phase, check: "continuity", responsibility: "isolate_target" });
  }
});
it("supplied peer structural failures beat missing operands in both directions", () => {
  for (const phase of ["pre_put", "pre_commit", "post_restore"] as const) for (const missing of ["state", "supplement"] as const) for (const defect of ["session", "digest", "query", "schema"] as const) {
    const f = sample(phase), i = phases.indexOf(phase), peer = missing === "state" ? "supplement" : "state";
    omitPeer(f, i, missing);
    if (defect === "session") Object.assign(peer === "state" ? f.states[i] : f.supplements[i], { session: ref(90001) });
    if (defect === "query") {
      if (peer === "state") f.states[i].observations.counts.query = f.pre.observations.stage.query;
      else f.supplements[i].observations.stage.query = f.pre.observations.stage.query;
    }
    if (defect === "schema") Object.assign(peer === "state" ? f.states[i] : f.supplements[i], { evidence: "wrong-evidence" });
    refresh(f);
    if (defect === "digest") { f.record.phases[i][peer] = ref(90002); envelope(f); }
    check(f, defect === "session" ? "phase_binding_mismatch" : defect === "digest" ? "observation_digest_mismatch" : defect === "query" ? "query_reuse" : "schema", "evidence_rejected", { responsibility: "isolate_target" });
  }
});
it("every late mandatory operand and both absent remain incomplete with isolation", () => {
  for (const phase of ["pre_commit", "post_restore"] as const) for (const missing of ["state", "supplement", "both"] as const) {
    const f = sample(phase), i = phases.indexOf(phase);
    if (missing !== "supplement") f.record.phases[i].state = null;
    if (missing !== "state") f.record.phases[i].supplement = null;
    refresh(f);
    check(f, "observation_missing", "evidence_incomplete", { phase, responsibility: "isolate_target", keepWritersDisconnected: true });
  }
  const postPut = sample("post_put"); omitPeer(postPut, 2, "supplement");
  check(postPut, "observation_missing", "evidence_incomplete", { phase: "post_put", responsibility: "isolate_target", keepWritersDisconnected: true });
  const f = sample("pre_put"); f.record.phases[1].state = f.record.phases[1].supplement = null; refresh(f);
  check(f, "observation_missing", "evidence_incomplete", { responsibility: "isolate_target", keepWritersDisconnected: true });
});
it("forbidden post_put state and premature pre_commit commit remain rejected", () => {
  const f = sample("post_put"), slots = [...f.inputs.observations];
  slots[2] = { ...slots[2], state: canonical(f.states[2]) }; f.inputs = { ...f.inputs, observations: slots };
  f.record.phases[2].state = hash(slots[2].state!); envelope(f);
  check(f, "observation_forbidden", "evidence_rejected", { phase: "post_put" });
  const g = sample("pre_commit"); g.record.phases[3].commit = { query: ref(90003), session: ref(905), transaction: ref(906) }; envelope(g);
  check(g, "commit_binding_mismatch", "evidence_rejected", { phase: "pre_commit", responsibility: "isolate_target" });
});
it("K135 checks the specified witness", () => {
  for (const phase of [undefined, "unknown", "preflight"] as const) for (const kind of ["state", "supplement"] as const) {
    const f = sample("pre_put"), record = kind === "state" ? f.states[1] : f.supplements[1];
    if (phase === undefined) Reflect.deleteProperty(record, "phase"); else Object.assign(record, { phase });
    refresh(f);
    check(f, phase === "preflight" ? "phase_binding_mismatch" : "schema", "evidence_rejected", { responsibility: "isolate_target", keepWritersDisconnected: true });
  }
});

it("K136 checks the specified witness", () => {
  const f = sample("pre_put"); omitPeer(f, 1, "supplement");
  f.states[1].observations.counts.status = "failed"; f.states[1].observations.counts.value = null; refresh(f);
  check(f, "observation_incomplete", "evidence_incomplete", { check: "state", responsibility: "isolate_target" });
  const g = sample("pre_put"); omitPeer(g, 1, "state"); supplementPending(g); refresh(g);
  check(g, "observation_missing", "evidence_incomplete", { check: "continuity", responsibility: "isolate_target" });
});
it("K137 checks the specified witness", () => {
  const f = sample("pre_put"), sentinel = "PRIVATE_UNKNOWN_VERDICT_SENTINEL";
  const spy = vi.spyOn(supplementProducer, "verifyTargetSupplement").mockReturnValue({ verdict: sentinel, reason: sentinel } as unknown as ReturnType<typeof supplementProducer.verifyTargetSupplement>);
  try {
    check(f, "upstream_rejected", "evidence_rejected", { check: "supplement" });
    expect(JSON.stringify(verify(f))).not.toContain(sentinel);
  } finally { spy.mockRestore(); }
});


it("K138 checks the specified witness", () => {
  for (const phase of ["preflight", "pre_put", "post_put", "pre_commit"] as const) {
    const f = sample(phase), index = phases.indexOf(phase); matched(f);
    expect(verify(f).stageResidual).toBe(index >= 2);
    f.record.phases[index].read_only = true; envelope(f);
    check(f, "read_binding_mismatch", "evidence_rejected", { phase, responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true });
    f.record.attempt = ref(92006); envelope(f);
    check(f, "binding_mismatch", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true });
  }
});
function ambiguityFixture(reason: string): Sample {
  const f = sample("preflight");
  if (reason === "not_canonical") {
    const bytes = new TextEncoder().encode(new TextDecoder().decode(f.inputs.preflight).replace('"version":1', '"version":1,"version":1'));
    bindPreflightBytes(f, bytes);
  } else {
    if (reason === "schema") Object.assign(f.pre, { extra: true });
    if (reason === "binding_mismatch") Object.assign(f.pre, { cloud_commit: "a".repeat(40) });
    if (reason === "observation_binding") f.pre.observations.stage.query = f.pre.observations.context.query;
    if (reason === "observation_contradiction") f.pre.observations.table_counts.value = null;
    if (reason === "wrong_context") f.pre.observations.context.value!.owner_role = "OTHER_SYNTHETIC_OWNER";
    replacePreflight(f);
  }
  return f;
}
for (const [id, reason] of [["K139", "not_canonical"], ["K140", "schema"], ["K141", "binding_mismatch"], ["K142", "observation_binding"], ["K143", "observation_contradiction"], ["K144", "wrong_context"]] as const) it(id + " checks the specified witness", () => {
  const clean = sample("preflight"); matched(clean); expect(verify(clean).stageResidual).toBe(false);
  const f = ambiguityFixture(reason);
  expect(preflightProducer.verifyTargetPreflight(f.inputs.preflight, f.expectation.preflight)).toMatchObject({ verdict: "evidence_rejected", reason });
  expect(verify(f)).toMatchObject({ outcome: "evidence_rejected", stageResidual: true, responsibility: ["schema", "not_canonical", "binding_mismatch", "wrong_context"].includes(reason) ? "isolate_target" : "stop_before_copy", keepWritersDisconnected: true });
  if (["binding_mismatch", "observation_binding", "wrong_context"].includes(reason)) for (const mixedFault of ["write_identity", "missing_context", "comparison"] as const) {
    const mixed = ambiguityFixture(reason);
    if (mixedFault === "write_identity") Object.assign(mixed.pre, { session: ref(98001) });
    if (mixedFault === "missing_context") { mixed.pre.observations.context.status = "unobserved"; mixed.pre.observations.context.value = null; }
    if (mixedFault === "comparison") Object.assign(mixed.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" });
    replacePreflight(mixed);
    expect(verify(mixed)).toMatchObject({ stageResidual: true, keepWritersDisconnected: true, responsibility: mixedFault === "comparison" && reason === "observation_binding" ? "stop_before_copy" : "isolate_target" });
  }
});
it("K145 checks the specified witness", () => {
  const phase = sample("pre_put"); matched(phase);
  const { ordinal, phase: name, ...rest } = phase.record.phases[1];
  phase.inputs = { ...phase.inputs, continuity: encode({ ...phase.record, phases: [phase.record.phases[0], { phase: name, ordinal, ...rest }] }) };
  phase.expectation = { ...phase.expectation, continuityDigest: hash(phase.inputs.continuity) };
  check(phase, "not_canonical");
  const committed = sample(); matched(committed);
  const { query, session, transaction } = committed.record.phases[4].commit!;
  committed.inputs = { ...committed.inputs, continuity: encode({ ...committed.record, phases: committed.record.phases.map((p, i) => i === 4 ? { ...p, commit: { transaction, query, session } } : p) }) };
  committed.expectation = { ...committed.expectation, continuityDigest: hash(committed.inputs.continuity) };
  check(committed, "not_canonical");
});
it("K146 checks the specified witness", () => {
  const digest = sample("pre_put"); digest.expectation = { ...digest.expectation, continuityDigest: ref(92001) };
  check(digest, "continuity_digest_mismatch", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true });
  for (const phase of ["pre_put", "pre_commit"] as const) for (const kind of ["state", "supplement"] as const) for (const field of ["attempt", "target_db", "preflight"] as const) {
    const f = sample(phase), i = phases.indexOf(phase), record = kind === "state" ? f.states[i] : f.supplements[i];
    Object.assign(record, { [field]: field === "target_db" ? "OTHER_RECOVERY" : ref(92002) }); refresh(f);
    check(f, "phase_binding_mismatch", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true });
  }
  for (const field of ["sourceDb", "manifest", "capture", "attempt"] as const) {
    const f = sample("pre_put");
    f.expectation = { ...f.expectation, reconciliation: { ...f.expectation.reconciliation, [field]: field === "sourceDb" ? "ROASTPILOT" : ref(92003) } };
    check(f, "independent_binding_mismatch", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true });
  }
  const before = sample("preflight"); before.record.target_db = "OTHER_RECOVERY"; envelope(before);
  check(before, "binding_mismatch", "evidence_rejected", { responsibility: "isolate_target", keepWritersDisconnected: true });
});
it("K147 checks the specified witness", () => {
  for (const phase of ["preflight", "pre_put", "pre_commit"] as const) for (const field of ["attempt", "target_db", "database", "missing_context"] as const) {
    const f = sample(phase);
    if (field === "database") f.pre.observations.context.value!.database = "OTHER_RECOVERY";
    else if (field === "missing_context") { f.pre.observations.context.status = "unobserved"; f.pre.observations.context.value = null; }
    else Object.assign(f.pre, { [field]: field === "target_db" ? "OTHER_RECOVERY" : ref(92004) });
    replacePreflight(f);
    expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true });
    if (field === "attempt" || field === "target_db") {
      Reflect.deleteProperty(f.pre, field); replacePreflight(f);
      expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true });
    }
  }
  const comparison = sample("pre_put"); Object.assign(comparison.pre.observations.table_counts.value!, { cloud_roasts: "malformed-comparison-value" }); replacePreflight(comparison);
  check(comparison, "schema", "evidence_rejected", { responsibility: "rollback_rows", stageResidual: true, keepWritersDisconnected: true });
});
it("K148 checks the specified witness", () => {
  const f = sample("pre_put"); stoppedSource(f); f.inputs = { ...f.inputs, baseline: encode({ substituted: true }) };
  check(f, "binding_mismatch", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true });
  for (const kind of ["capture", "manifest", "graph", "reconciliation"] as const) {
    const g = sample("pre_put"); g.inputs = { ...g.inputs, [kind]: new Uint8Array() };
    expect(verify(g)).toMatchObject({ responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true });
  }
});
it("K149 checks the specified witness", () => {
  const before = sample("preflight"), noncanonical = new Uint8Array([...before.inputs.graph, 10]); before.inputs = { ...before.inputs, graph: noncanonical }; before.expectation = { ...before.expectation, reconciliation: { ...before.expectation.reconciliation, graph: hash(noncanonical) } }; expect(verify(before).responsibility).toBe("isolate_target");
  const bad = sample("pre_put"), graph = new Uint8Array([...bad.inputs.graph, 10]);
  bad.inputs = { ...bad.inputs, graph }; bad.expectation = { ...bad.expectation, reconciliation: { ...bad.expectation.reconciliation, graph: hash(graph) } };
  check(bad, "not_canonical", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true });
  for (const mode of ["stop", "unobserved"] as const) {
    const clean = sample("pre_put"); if (mode === "stop") stoppedSource(clean); else unobservedSource(clean);
    check(clean, mode === "stop" ? "source_discontinuity" : "source_unobserved", mode === "stop" ? "reconciliation_stopped" : "evidence_incomplete", { responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true });
  }
});
it("K150 checks the specified witness", () => {
  const before = sample("preflight"); stoppedSource(before); before.inputs = { ...before.inputs, baseline: new Uint8Array([...before.inputs.baseline, 10]) }; bindBaseline(before); expect(verify(before).responsibility).toBe("isolate_target");
  const f = sample("pre_put"); stoppedSource(f); f.inputs = { ...f.inputs, baseline: new Uint8Array([...f.inputs.baseline, 10]) }; bindBaseline(f);
  check(f, "source_discontinuity", "reconciliation_stopped", { responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true });
  const g = sample("pre_put"); g.inputs = { ...g.inputs, baseline: encode({ substituted: true }) }; bindBaseline(g);
  check(g, "binding_mismatch", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true });
});
it("K151 checks the specified witness", () => {
  const missing = sample("preflight"); missing.record.phases = []; refresh(missing);
  check(missing, "phase_order", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  const f = sample("preflight"); f.expectation = { ...f.expectation, lastPhase: "pre_put", executionExtent: "open_before_put" };
  check(f, "phase_order", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true, keepWritersDisconnected: true });
});
it("real source stop retains precedence over producer-only errors while metadata is checked globally", () => {
  const bad = sample("pre_commit"); stoppedSource(bad); bad.states[3].session = ref(92005); refresh(bad);
  check(bad, "phase_binding_mismatch", "evidence_rejected", { phase: "pre_commit", check: "state", responsibility: "isolate_target" });
  const body = sample("pre_commit"); stoppedSource(body); Object.assign(body.states[3], { extra: true }); refresh(body);
  check(body, "source_discontinuity", "reconciliation_stopped", { phase: "preflight", check: "baseline", responsibility: "isolate_target" });
});
it("reports raw reconciliation substitution diagnostics without changing producer ordering", () => {
  const f = sample("preflight"); f.inputs = { ...f.inputs, reconciliation: encode({ substituted: true }) };
  check(f, "binding_mismatch", "evidence_rejected", { check: "baseline" });
  f.inputs = { ...f.inputs, capture: f.inputs.capture.slice(0, -1) };
  check(f, "capture_unverified", "evidence_rejected", { check: "baseline" });
  const control = sample("preflight"); control.inputs = { ...control.inputs, capture: control.inputs.capture.slice(0, -1) };
  check(control, "capture_unverified", "evidence_rejected", { check: "baseline" });
});

it("K152 checks the specified witness", () => {
  for (const phase of ["preflight", "pre_put", "pre_commit"] as const) for (const kind of ["preflight", "state", "supplement"] as const) {
    if (phase === "preflight" && kind !== "preflight") continue;
    const f = sample(phase), i = phases.indexOf(phase);
    if (kind === "preflight") { Object.assign(f.pre, { read_only: true }); replacePreflight(f); }
    else { Object.assign(kind === "state" ? f.states[i] : f.supplements[i], { read_only: true }); refresh(f); }
    expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
    if (phase !== "preflight") { stateMismatch(f); refresh(f); expect(verify(f).responsibility).toBe("isolate_target"); }
  }
});
it("K153 checks the specified witness", () => {
  for (const phase of ["preflight", "pre_put", "pre_commit"] as const) for (const kind of ["preflight", "state", "supplement"] as const) {
    if (phase === "preflight" && kind !== "preflight") continue;
    const f = sample(phase), i = phases.indexOf(phase);
    if (kind === "preflight") { Object.assign(f.pre, { commit: {} }); replacePreflight(f); }
    else { Object.assign(kind === "state" ? f.states[i] : f.supplements[i], { commit: {} }); refresh(f); }
    expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
    stoppedSource(f); expect(verify(f)).toMatchObject({ reason: "source_discontinuity", responsibility: "isolate_target", stageResidual: true });
  }
});
for (const [id, change] of [["K154", "length"], ["K155", "ordinal"], ["K156", "phase"]] as const) it(id + " checks the specified witness", () => {
  const f = sample("pre_commit"); stateMismatch(f); refresh(f);
  if (change === "length") f.record.phases.pop();
  if (change === "ordinal") f.record.phases[3].ordinal = 3;
  if (change === "phase") f.record.phases[3].phase = "pre_put";
  envelope(f); expect(verify(f)).toMatchObject({ responsibility: "isolate_target", reason: "phase_order" });
});
for (const [id, kind] of [["K157", "required"], ["K158", "forbidden"]] as const) it(id + " checks the specified witness", () => {
  const f = sample("pre_put"); stateMismatch(f); refresh(f);
  if (kind === "required") omitPeer(f, 1, "supplement");
  else { f.record.phases[0].state = ref(94001); f.inputs = { ...f.inputs, observations: f.inputs.observations.slice(1) }; envelope(f); }
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
  const missingSlot = sample("preflight"); missingSlot.record.phases[0].supplement = ref(94002); envelope(missingSlot);
  missingSlot.inputs = { ...missingSlot.inputs, observations: [] };
  check(missingSlot, "observation_forbidden", "evidence_rejected", { responsibility: "isolate_target" });
});
for (const [id, mode] of [["K159", "missing"], ["K160", "extra"], ["K161", "status"], ["K162", "query"]] as const) it(id + " checks the specified witness", () => {
  const f = sample("pre_commit"); stateMismatch(f); refresh(f);
  if (mode === "missing") Object.assign(f.supplements[3], { observations: null });
  if (mode === "extra") Object.assign(f.supplements[3].observations, { extra: observed(94003, 0) });
  if (mode === "status") f.supplements[3].observations.quality!.status = "unknown";
  if (mode === "query") f.supplements[3].observations.quality!.query = f.pre.observations.stage.query;
  refresh(f); expect(verify(f)).toMatchObject({ responsibility: "isolate_target", reason: mode === "query" ? "query_reuse" : "retained_roasts_mismatch" });
  const control = sample("pre_commit"); stateMismatch(control); refresh(control); expect(verify(control).responsibility).toBe("rollback_rows");
});
it("K163 checks the specified witness", () => {
  const f = sample("pre_commit"); stateMismatch(f); f.supplements[3].phase = "pre_put"; refresh(f);
  expect(verify(f).responsibility).toBe("isolate_target");
});
for (const [id, defect] of [["K164", "commit"], ["K165", "integrity"], ["K166", "canonical"], ["K167", "scope"], ["K168", "extent"], ["K169", "order"], ["K170", "slots"], ["K171", "queries"], ["K172", "source"]] as const) it(id + " checks the specified witness", () => {
  const f = sample("pre_commit"); stateMismatch(f); refresh(f);
  if (defect === "commit") f.expectation = { ...f.expectation, commitStatus: "unknown" };
  if (defect === "integrity") f.expectation = { ...f.expectation, continuityDigest: ref(94004) };
  if (defect === "canonical") bindPreflightBytes(f, new TextEncoder().encode(new TextDecoder().decode(f.inputs.preflight) + "\n"));
  if (defect === "scope") { f.pre.observations.context.value!.database = "OTHER_RECOVERY"; replacePreflight(f); }
  if (defect === "extent") f.expectation = { ...f.expectation, executionExtent: "open_before_put" };
  if (defect === "order") { f.record.phases[3].ordinal = 2; envelope(f); }
  if (defect === "slots") omitPeer(f, 3, "supplement");
  if (defect === "queries") { f.supplements[3].observations.quality!.status = "unknown"; refresh(f); }
  if (defect === "source") stoppedSource(f);
  expect(verify(f).responsibility).toBe("isolate_target");
  if (defect === "source") {
    const peer = sample("pre_commit"); stateMismatch(peer);
    const { entries, reported_rows } = peer.supplements[3].observations.stage.value!;
    peer.supplements[3].observations.stage.value = { entries, reported_rows }; refresh(peer);
    expect(verify(peer).responsibility).toBe("isolate_target");
  }
  if (defect === "commit") expect(verify(f).reason).toBe("commit_status_mismatch");
  if (defect === "integrity") expect(verify(f).reason).toBe("continuity_digest_mismatch");
  if (defect === "canonical") {
    const before = sample("preflight"); bindPreflightBytes(before, new TextEncoder().encode(new TextDecoder().decode(before.inputs.preflight) + "\n"));
    expect(verify(before).responsibility).toBe("isolate_target");
  }
  if (defect === "scope") {
    const before = sample("preflight"); before.pre.observations.context.value!.database = "OTHER_RECOVERY"; replacePreflight(before);
    expect(verify(before).responsibility).toBe("isolate_target");
  }
});
it("K173 checks the specified witness", () => {
  for (const phase of ["preflight", "pre_put", "pre_commit"] as const) for (const field of ["session", "transaction", "attempt", "target_db"] as const) {
    const f = sample(phase); Object.assign(f.pre, { [field]: field === "target_db" ? "OTHER_RECOVERY" : ref(94005) }); replacePreflight(f);
    expect(verify(f).responsibility).toBe("isolate_target");
  }
});
for (const [id, field] of [["K174", "extra"], ["K175", "evidence"], ["K176", "version"]] as const) it(id + " checks the specified witness", () => {
  const f = sample("pre_commit"); stateMismatch(f); Object.assign(f.supplements[3], { [field]: field === "version" ? 2 : "wrong" }); refresh(f);
  expect(verify(f).responsibility).toBe("isolate_target");
});
it("K177 checks the specified witness", () => {
  const f = sample("pre_commit"); stateMismatch(f); sameNameChain(f); expect(verify(f).responsibility).toBe("isolate_target");
  const control = sample("pre_commit"); Object.assign(control.pre.observations.table_counts.value!, { cloud_roasts: "defective-value" }); replacePreflight(control);
  expect(verify(control).responsibility).toBe("rollback_rows");
});
it("K178 checks the specified witness", () => {
  for (const field of ["cloud_commit", "evidence", "version"] as const) {
    const before = sample("preflight"); Reflect.deleteProperty(before.pre, field); replacePreflight(before);
    expect(verify(before).responsibility).toBe("isolate_target");
  }
  const genuine = sample("preflight"); genuine.pre.observations.table_counts.value!.cloud_roasts = 1; replacePreflight(genuine);
  expect(verify(genuine)).toMatchObject({ responsibility: "stop_before_copy", stageResidual: false });
  const f = sample("pre_commit"); stateMismatch(f); Reflect.deleteProperty(f.pre, "cloud_commit"); replacePreflight(f);
  expect(verify(f).responsibility).toBe("isolate_target");
});
it("all loaded envelope bindings and substituted same-identity preflight bytes require isolation", () => {
  for (const phase of ["pre_put", "post_put", "pre_commit"] as const) for (const field of ["attempt", "target_db", "reconciliation", "baseline", "preflight"] as const) {
    const f = sample(phase); Object.assign(f.record, { [field]: field === "target_db" ? "OTHER_RECOVERY" : ref(94006) }); envelope(f);
    expect(verify(f).responsibility).toBe("isolate_target");
  }
  for (const phase of ["pre_put", "pre_commit"] as const) {
    const f = sample(phase); f.inputs = { ...f.inputs, preflight: preflightRecord(f.expectation.preflight, 1) };
    expect(verify(f).responsibility).toBe("isolate_target");
  }
});
it("independent simultaneous peer conflicts defeat rollback without changing first comparison diagnostics", () => {
  for (const phase of ["pre_put", "pre_commit"] as const) for (const defect of ["session", "attempt", "extra", "read_only", "commit", "query", "phase"] as const) {
    const f = sample(phase), i = phases.indexOf(phase); stateMismatch(f);
    if (defect === "query") f.supplements[i].observations.stage.query = f.states[1].observations.counts.query;
    else Object.assign(f.supplements[i], { [defect]: defect === "read_only" ? true : defect === "commit" ? {} : defect === "phase" ? "post_put" : ref(94007) });
    refresh(f); expect(verify(f).responsibility).toBe("isolate_target");
  }
});

it("K179 checks the specified witness", () => {
  for (const phase of ["pre_put", "pre_commit"] as const) for (const mode of ["reordered", "extra"] as const) {
    const f = sample(phase), i = phases.indexOf(phase); stateMismatch(f);
    Object.assign(f.supplements[i].observations.stage.value!, { reported_rows: "defective-value" });
    const { query, status, value } = f.supplements[i].observations.stage;
    Object.assign(f.supplements[i].observations, { stage: mode === "extra" ? { query, status, value, extra: true } : { status, query, value } });
    refresh(f); expect(verify(f).responsibility).toBe("isolate_target");
  }
});
it("K180 checks the specified witness", () => {
  const f = sample("pre_commit"); stateMismatch(f);
  Object.assign(f.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" }); replacePreflight(f);
  const raw = JSON.parse(new TextDecoder().decode(f.inputs.preflight)); const { evidence, version, ...rest } = raw;
  bindPreflightBytes(f, encode({ version, evidence, ...rest }));
  expect(verify(f).responsibility).toBe("isolate_target");
});
it("K181 checks the specified witness", () => {
  const f = sample("pre_commit"); stateMismatch(f);
  Object.assign(f.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" });
  Object.assign(f.pre.observations.context.value!, { extra: true }); replacePreflight(f);
  expect(verify(f).responsibility).toBe("isolate_target");
});
it("only malformed or missing values permit rollback within otherwise confirmed records", () => {
  for (const phase of ["pre_put", "pre_commit"] as const) for (const kind of ["preflight", "state", "supplement"] as const) {
    const f = sample(phase), i = phases.indexOf(phase);
    if (kind === "preflight") { Reflect.deleteProperty(f.pre.observations.table_counts, "value"); replacePreflight(f); }
    if (kind === "state") { Reflect.deleteProperty(f.states[i].observations.counts, "value"); refresh(f); }
    if (kind === "supplement") { Reflect.deleteProperty(f.supplements[i].observations.stage, "value"); refresh(f); }
    expect(verify(f).responsibility).toBe("rollback_rows");
  }
});

it("K182 checks the specified witness", () => {
  for (const phase of ["pre_put", "pre_commit"] as const) {
    const f = sample(phase), i = phases.indexOf(phase); stateMismatch(f);
    const { reported_rows, entries } = f.supplements[i].observations.stage.value!;
    f.supplements[i].observations.stage.value = { entries, reported_rows }; refresh(f);
    check(f, "retained_roasts_mismatch", "evidence_rejected", { responsibility: "isolate_target" });
    const malformed = sample(phase); stateMismatch(malformed); Object.assign(malformed.supplements[i].observations.stage.value!, { reported_rows: "bad-value" }); refresh(malformed);
    expect(verify(malformed).responsibility).toBe("rollback_rows");
  }
});

it("K183 checks the specified witness", () => {
  const f = sample("preflight"); f.pre.observations.table_counts.query = f.pre.observations.stage.query; replacePreflight(f); check(f, "query_reuse");
});
for (const [id, executionExtent] of [["K184", "put_possible"], ["K185", "unknown"]] as const) it(id + " checks the specified witness", () => {
  expect(verify(contradictoryPrefix("extent")).stageResidual).toBe(true);
  const f = sample("preflight"); f.expectation = { ...f.expectation, executionExtent }; expect(verify(f).stageResidual).toBe(true);
});
it("K186 checks the specified witness", () => {
  for (const phase of ["preflight", "pre_put", "pre_commit"] as const) {
    const f = sample(phase); f.inputs = { ...f.inputs, preflight: preflightRecord(f.expectation.preflight, 1) };
    expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
  }
});
it("K187 checks the specified witness", () => {
  const f = sample("preflight"); f.expectation = { ...f.expectation, continuityDigest: ref(95001) }; expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
});
for (const [id, field] of [["K188", "attempt"], ["K189", "target_db"], ["K190", "reconciliation"], ["K191", "baseline"], ["K192", "preflight"]] as const) it(id + " checks the specified witness", () => {
  const f = sample("preflight"); Object.assign(f.record, { [field]: field === "target_db" ? "OTHER_RECOVERY" : ref(95002) }); envelope(f);
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
});
it("K193 checks the specified witness", () => {
  const f = sample("preflight"); f.inputs = { ...f.inputs, observations: [...f.inputs.observations, { state: null, supplement: null }] };
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
});
it("K194 checks the specified witness", () => {
  const f = sample("preflight"); f.record.phases[0].state = ref(95003); envelope(f);
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
});
it("K195 checks the specified witness", () => {
  const f = sample("pre_put"); stateMismatch(f); refresh(f); f.record.phases[1].state = ref(95004); envelope(f);
  check(f, "observation_digest_mismatch", "evidence_rejected", { stageResidual: true });
});
for (const [id, field] of [["K196", "attempt"], ["K197", "target_db"], ["K198", "baseline"], ["K199", "preflight"]] as const) it(id + " checks the specified witness", () => {
  const f = sample("pre_put"); Object.assign(f.states[1], { [field]: field === "target_db" ? "OTHER_RECOVERY" : ref(95005) }); refresh(f);
  check(f, "phase_binding_mismatch", "evidence_rejected", { stageResidual: true });
});

it("K200 checks the specified witness", () => {
  const f = sample("preflight"); stoppedSource(f); f.inputs = { ...f.inputs, baseline: encode({ substituted: true }) };
  check(f, "binding_mismatch", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  const control = sample("preflight"); stoppedSource(control);
  check(control, "source_discontinuity", "reconciliation_stopped", { responsibility: "stop_before_copy", stageResidual: false });
});

for (const [id, field] of [["K201", "source_db"], ["K202", "capture"], ["K203", "manifest"]] as const) it(id + " checks the specified witness", () => {
  for (const phase of ["preflight", "pre_put", "pre_commit"] as const) {
    const f = sample(phase); Object.assign(f.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" });
    Object.assign(f.pre, { [field]: field === "source_db" ? "OTHER_SOURCE" : ref(96001) }); replacePreflight(f);
    check(f, "schema", "evidence_rejected", { responsibility: "isolate_target" });
    const control = sample(phase); Object.assign(control.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" }); replacePreflight(control);
    expect(verify(control).responsibility).toBe(phase === "preflight" ? "stop_before_copy" : "rollback_rows");
  }
});

it("K204 checks the specified witness", () => {
  const f = sample("preflight"); f.record.phases = []; refresh(f);
  check(f, "phase_order", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  const control = sample("preflight"); control.pre.observations.table_counts.value!.cloud_roasts = 1; replacePreflight(control);
  check(control, "nonempty_table", "evidence_rejected", { responsibility: "stop_before_copy", stageResidual: false });
});

const reverseKeys = (value: object) => Object.fromEntries(Object.entries(value).reverse());
const malformedCounts = (f: Sample) => { Object.assign(f.states[1].observations.counts.value!, { cloud_roasts: "bad-value" }); };
it("K205 checks the specified witness", () => {
  const f = sample("pre_put"); malformedCounts(f);
  Object.assign(f.states[1].observations.retained_roasts, { value: { read_only: true } }); refresh(f);
  expect(verify(f).responsibility).toBe("isolate_target");
  const control = sample("pre_put"); malformedCounts(control); refresh(control); expect(verify(control).responsibility).toBe("rollback_rows");
});
it("K206 checks the specified witness", () => {
  const f = sample("pre_put"); malformedCounts(f);
  Object.assign(f.states[1].observations.counts.value!, { roast_telemetry: { commit: true } }); refresh(f);
  expect(verify(f).responsibility).toBe("isolate_target");
});
it("K207 checks the specified witness", () => {
  const f = sample("pre_put"); malformedCounts(f);
  f.states[1].observations.retained_roasts.value![0] = reverseKeys(f.states[1].observations.retained_roasts.value![0]) as ReturnType<typeof independentRows>["retained_roasts"][number]; refresh(f);
  expect(verify(f).responsibility).toBe("isolate_target");
});
it("K208 checks the specified witness", () => {
  const f = sample("pre_commit"); stateMismatch(f);
  Object.assign(f.supplements[3].observations.stage.value!, { reported_rows: "bad-value" });
  f.supplements[3].observations.stage.value!.entries[0] = reverseKeys(f.supplements[3].observations.stage.value!.entries[0]) as ReturnType<typeof artifact>; refresh(f);
  expect(verify(f).responsibility).toBe("isolate_target");
});
it("K209 checks the specified witness", () => {
  const f = sample("pre_put"); f.pre.observations.table_counts.value!.cloud_roasts = 1;
  f.states[1].observations.counts.value = reverseKeys(f.states[1].observations.counts.value!) as ReturnType<typeof independentRows>["counts"];
  replacePreflight(f); check(f, "nonempty_table", "evidence_rejected", { responsibility: "isolate_target" });
});
it("K210 checks the specified witness", () => {
  const f = sample("preflight"); Object.assign(f.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" });
  f.pre.observations.coordination.value![0] = reverseKeys(f.pre.observations.coordination.value![0]) as { lock_name: string; write_seq: number };
  replacePreflight(f); check(f, "schema", "evidence_rejected", { responsibility: "isolate_target" });
});
for (const [id, field] of [["K211", "schema"], ["K212", "owner_role"]] as const) it(id + " checks the specified witness", () => {
  const f = sample("pre_put"); Object.assign(f.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" });
  f.pre.observations.context.value![field] = "OTHER"; replacePreflight(f);
  check(f, "schema", "evidence_rejected", { responsibility: "isolate_target" });
});
it("K213 checks the specified witness", () => {
  const f = sample("preflight");
  const { evidence, version, ...rest } = f.record;
  const bytes = encode({ version, evidence, ...rest });
  f.inputs = { ...f.inputs, continuity: bytes }; f.expectation = { ...f.expectation, continuityDigest: hash(bytes) };
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
});
it("nested comparison shapes remain closed behind competing failures at every depth", () => {
  for (const mutate of [
    (f: Sample) => { f.pre.observations.table_counts.value = reverseKeys(f.pre.observations.table_counts.value!) as typeof f.pre.observations.table_counts.value; Object.assign(f.supplements[1].observations.stage.value!, { reported_rows: "bad-value" }); },
    (f: Sample) => { const v = f.supplements[1].observations.stage.value!; Object.assign(v, { reported_rows: "bad-value" }); f.supplements[1].observations.stage.value = reverseKeys(v) as typeof v; },
    (f: Sample) => { Object.assign(f.pre.observations, { read_only: true }); },
    (f: Sample) => { Object.assign(f.pre.observations.table_counts, { commit: true }); },
    (f: Sample) => { Object.assign(f.states[1].observations.tombstones.value![0], { read_only: true }); },
    (f: Sample) => { Object.assign(f.states[1].observations.revisions.value![0], { commit: {} }); },
  ]) {
    const f = sample("pre_put"); malformedCounts(f); mutate(f); replacePreflight(f);
    expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
  }
  const control = sample("pre_put"); malformedCounts(control); refresh(control);
  expect(verify(control)).toMatchObject({ responsibility: "rollback_rows", stageResidual: true });
});
it("K214 checks the specified witness", () => {
  for (const phase of ["preflight", "pre_put", "pre_commit"] as const) {
    const f = sample(phase);
    const spy = vi.spyOn(producer, "deriveBaseline").mockReturnValue({ verdict: { verdict: "evidence_incomplete", reason: "unmatched_stage_file" } });
    try { check(f, "unmatched_stage_file", "evidence_incomplete", { responsibility: "isolate_target", stageResidual: true }); } finally { spy.mockRestore(); }
    const control = sample(phase); matched(control);
  }
});
it("comma-containing keys cannot alias closed nested fields behind malformed comparisons", () => {
  const f = sample("pre_put"); malformedCounts(f);
  Object.assign(f.supplements[1].observations.stage, { value: { "reported_rows,entries": 0 } }); refresh(f);
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
  const control = sample("pre_put"); malformedCounts(control); refresh(control);
  expect(verify(control).responsibility).toBe("rollback_rows");
});
it("real precommit comparison failures retain rollback and stage residual", () => {
  const cases: [string, (f: Sample) => void][] = [
    ["tombstones_mismatch", f => { f.states[3].observations.tombstones.value![0].deletion_write_seq = 99; }],
    ["revisions_mismatch", f => { f.states[3].observations.revisions.value![0].accepted_revision = 99; }],
    ["counts_mismatch", f => { f.states[3].observations.counts.value!.cloud_roasts = 99; }],
    ["stage_duplicate", f => { f.supplements[3].observations.stage.value!.entries.push(artifact()); f.supplements[3].observations.stage.value!.reported_rows = 2; }],
    ["stage_tombstoned", f => { f.supplements[3].observations.stage.value!.entries[0].run_key = "synthetic-key-B"; }],
    ["stage_unexpected", f => { f.supplements[3].observations.stage.value!.entries[0].run_key = "foreign-key"; }],
    ["stage_facts_mismatch", f => { f.supplements[3].observations.stage.value!.entries[0].bytes = 99; }],
    ["coordination_invalid", f => { f.supplements[3].observations.coordination!.value![0].lock_name = "other"; }],
    ["coordination_below_floor", f => { f.supplements[3].observations.coordination!.value![0].write_seq = 0; }],
    ["quality_nonzero", f => { f.supplements[3].observations.quality!.value = 1; }],
    ["wrong_coordination", f => { f.pre.observations.coordination.value![0].lock_name = "other"; }],
    ["nonempty_stage", f => { f.pre.observations.stage.value = 1; }],
  ];
  for (const [reason, mutate] of cases) {
    const f = sample("pre_commit"); mutate(f); replacePreflight(f);
    check(f, reason, "evidence_rejected", { responsibility: "rollback_rows", stageResidual: true });
  }
});
it("preflight and peer postcommit claims cannot hide behind malformed comparison values", () => {
  for (const phase of ["preflight", "pre_put", "pre_commit"] as const) for (const claim of ["read_only", "commit"] as const) for (const depth of ["envelope", "item", "array"] as const) {
    const f = sample(phase); Object.assign(f.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" });
    const target = depth === "envelope" ? f.pre.observations : depth === "item" ? f.pre.observations.coordination : f.pre.observations.coordination.value![0];
    Object.assign(target, { [claim]: claim === "read_only" ? true : {} }); replacePreflight(f);
    expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
    const control = sample(phase); Object.assign(control.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" }); replacePreflight(control);
    expect(verify(control).responsibility).toBe(phase === "preflight" ? "stop_before_copy" : "rollback_rows");
  }
  const f = sample("pre_commit"); stateMismatch(f);
  Object.assign(f.supplements[3].observations.stage.value!, { reported_rows: "bad-value" });
  f.supplements[3].observations.coordination!.value![0] = reverseKeys(f.supplements[3].observations.coordination!.value![0]) as { lock_name: string; write_seq: number }; refresh(f);
  expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
});
it("derived baseline defects preserve isolation independently of their diagnostic", () => {
  const f = sample("preflight"); f.f.g.stage_files.push({ run_key: "foreign-key", name: "extra.json", bytes: 1, sha256: ref(42) });
  f.inputs = { ...f.inputs, graph: canonical(f.f.g) }; f.expectation = { ...f.expectation, reconciliation: expected(f.f) };
  check(f, "unmatched_stage_file", "evidence_incomplete", { responsibility: "isolate_target", stageResidual: true });
  for (const defect of ["bytes", "digest", "length", "content"] as const) {
    const f = sample("preflight");
    const proof = { verdict: { verdict: "baseline_derived" as const, baseline: defect === "digest" ? ref(45) : f.expectation.baselineDigest }, bytes: defect === "bytes" ? undefined : defect === "length" ? f.inputs.baseline.slice(0, -1) : f.inputs.baseline.slice() };
    if (defect === "content") proof.bytes![0] = 0x20;
    const spy = vi.spyOn(producer, "deriveBaseline").mockReturnValue(proof);
    try { expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true }); } finally { spy.mockRestore(); }
  }
});

const extraOwnKey = (record: object) => Object.defineProperty(record, "__proto__", { value: "unexpected-own-string", enumerable: true, configurable: true });
it("K215 checks the specified witness", () => {
  const f = sample("pre_put"); stateMismatch(f); extraOwnKey(f.states[1].observations); refresh(f);
  check(f, "schema", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  const control = sample("pre_put"); stateMismatch(control); refresh(control);
  check(control, "retained_roasts_mismatch", "evidence_rejected", { responsibility: "rollback_rows", stageResidual: false });
});
it("K216 checks the specified witness", () => {
  const f = sample("pre_put"); stateMismatch(f); extraOwnKey(f.states[1]); refresh(f);
  check(f, "schema", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  const control = sample("pre_put"); stateMismatch(control); refresh(control);
  check(control, "retained_roasts_mismatch", "evidence_rejected", { responsibility: "rollback_rows", stageResidual: false });
});
it("K217 checks the specified witness", () => {
  const f = sample("pre_put"); Object.assign(f.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" }); extraOwnKey(f.pre.observations.context.value!); replacePreflight(f);
  check(f, "schema", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  const control = sample("pre_put"); Object.assign(control.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" }); replacePreflight(control);
  check(control, "schema", "evidence_rejected", { responsibility: "rollback_rows", stageResidual: true });
});
it("extra own proto keys remain rejected at every original decoded depth", () => {
  for (const phase of ["preflight", "pre_put", "pre_commit"] as const) for (const depth of ["root", "observations", "item", "context", "row"] as const) {
    const f = sample(phase); Object.assign(f.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" });
    const record = depth === "root" ? f.pre : depth === "observations" ? f.pre.observations : depth === "item" ? f.pre.observations.coordination : depth === "context" ? f.pre.observations.context.value! : f.pre.observations.coordination.value![0];
    extraOwnKey(record); replacePreflight(f);
    check(f, "schema", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  }
  for (const kind of ["state", "supplement"] as const) for (const depth of ["root", "observations", "item", "value", "row"] as const) {
    const f = sample("pre_commit"); stateMismatch(f);
    const record = kind === "state" ? f.states[3] : f.supplements[3];
    const item = kind === "state" ? f.states[3].observations.counts : f.supplements[3].observations.stage;
    const target = depth === "root" ? record : depth === "observations" ? record.observations : depth === "item" ? item : depth === "value" ? item.value! : kind === "state" ? f.states[3].observations.retained_roasts.value![0] : f.supplements[3].observations.stage.value!.entries[0];
    extraOwnKey(target); refresh(f);
    check(f, "retained_roasts_mismatch", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  }
  matched(sample("preflight")); matched(sample("pre_put")); matched(sample("pre_commit"));
});
it("independent digest expectations cannot be supplied by their evidence packets", () => {
  for (const field of ["baselineDigest", "preflightDigest"] as const) {
    const f = sample("pre_put"); f.expectation = { ...f.expectation, [field]: ref(97001) };
    check(f, "binding_mismatch", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
    matched(sample("pre_put"));
  }
});
it("real duplicate identities and contradictory observations retain exact reasons and duties", () => {
  for (const [reason, mutate] of [
    ["duplicate_tombstone_identity", (f: Sample) => { f.states[1].observations.tombstones.value!.push({ ...f.states[1].observations.tombstones.value![0] }); }],
    ["duplicate_revision_identity", (f: Sample) => { f.states[1].observations.revisions.value!.push({ ...f.states[1].observations.revisions.value![0] }); }],
    ["observation_contradiction", (f: Sample) => { f.states[1].observations.counts.status = "unobserved"; }],
  ] as const) {
    const f = sample("pre_put"); mutate(f); refresh(f);
    check(f, reason, "evidence_rejected", { responsibility: "rollback_rows", stageResidual: true });
    const control = sample("pre_put"); matched(control); expect(verify(control).stageResidual).toBe(false);
  }
});
for (const [id, field] of [["K218", "source_db"], ["K219", "capture"], ["K220", "manifest"], ["K221", "attempt"]] as const) it(id + " checks the specified witness", () => {
  const f = sample("preflight");
  const value = field === "source_db" ? "ROASTPILOT" : ref(97002);
  f.expectation = { ...f.expectation, preflight: { ...f.expectation.preflight, [field]: value } };
  Object.assign(f.pre, { [field]: value });
  if (field === "attempt") f.record.attempt = value;
  replacePreflight(f);
  check(f, "independent_binding_mismatch", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  const control = sample("preflight"); matched(control); expect(verify(control).stageResidual).toBe(false);
});
for (const [id, field] of [["K222", "attempt"], ["K223", "target_db"], ["K224", "database"]] as const) it(id + " checks the specified witness", () => {
  const f = sample("preflight"); Object.assign(f.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" });
  if (field === "database") f.pre.observations.context.value!.database = "OTHER_RECOVERY";
  else Object.assign(f.pre, { [field]: field === "attempt" ? ref(97003) : "OTHER_RECOVERY" });
  replacePreflight(f);
  check(f, "schema", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  const control = sample("preflight"); Object.assign(control.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" }); replacePreflight(control);
  check(control, "schema", "evidence_rejected", { responsibility: "stop_before_copy", stageResidual: true });
});
it("K225 checks the specified witness", () => {
  const f = sample("pre_put");
  f.record.phases[1].session = f.states[1].session = f.supplements[1].session = ref(97004); refresh(f);
  check(f, "session_mismatch", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  const control = sample("pre_put"); matched(control); expect(verify(control).stageResidual).toBe(false);
});
it("K226 checks the specified witness", () => {
  const f = sample("pre_put"); f.states[1].session = ref(97005); refresh(f);
  check(f, "phase_binding_mismatch", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  const control = sample("pre_put"); matched(control); expect(verify(control).stageResidual).toBe(false);
});
for (const id of ["K227", "K228"]) it(id + " checks the specified witness", () => {
  const f = sample("pre_put"); matched(f); expect(verify(f).stageResidual).toBe(false);
});
for (const [id, reason] of [["K229", "eligible"], ["K230", "schema"], ["K231", "nonempty_table"], ["K232", "nonempty_stage"], ["K233", "wrong_coordination"]] as const) it(id + " checks the specified witness", () => {
  const f = sample("pre_put"); stateMismatch(f);
  if (reason === "schema") Object.assign(f.pre.observations.table_counts.value!, { cloud_roasts: "bad-value" });
  if (reason === "nonempty_table") f.pre.observations.table_counts.value!.cloud_roasts = 1;
  if (reason === "nonempty_stage") f.pre.observations.stage.value = 1;
  if (reason === "wrong_coordination") f.pre.observations.coordination.value![0].lock_name = "other";
  replacePreflight(f);
  check(f, reason === "eligible" ? "retained_roasts_mismatch" : reason, "evidence_rejected", { responsibility: "rollback_rows" });
  const control = sample("pre_put"); matched(control); expect(verify(control).stageResidual).toBe(false);
});
it("K234 checks the specified witness", () => {
  const f = sample("pre_put"); f.pre.observations.table_counts.status = "unobserved"; replacePreflight(f);
  check(f, "observation_contradiction", "evidence_rejected", { responsibility: "rollback_rows", stageResidual: true });
  const control = sample("pre_put"); stateMismatch(control); refresh(control);
  check(control, "retained_roasts_mismatch", "evidence_rejected", { responsibility: "rollback_rows", stageResidual: false });
});
it("K235 checks the specified witness", () => {
  const f = sample("pre_put"); stateMismatch(f); extraOwnKey(f.states[1]); refresh(f);
  check(f, "schema", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  const control = sample("pre_put"); stateMismatch(control); refresh(control);
  check(control, "retained_roasts_mismatch", "evidence_rejected", { responsibility: "rollback_rows", stageResidual: false });
});
it("substituted rebound baseline bytes retain binding precedence over nonempty preflight", () => {
  const f = sample("preflight"); f.pre.observations.table_counts.value!.cloud_roasts = 1; replacePreflight(f);
  f.inputs = { ...f.inputs, baseline: encode({ substituted: true }) }; bindBaseline(f);
  check(f, "binding_mismatch", "evidence_rejected", { check: "continuity", responsibility: "isolate_target", stageResidual: true });
  const control = sample("preflight"); control.pre.observations.table_counts.value!.cloud_roasts = 1; replacePreflight(control);
  check(control, "nonempty_table", "evidence_rejected", { check: "preflight", responsibility: "stop_before_copy", stageResidual: false });
});
it("K236 checks the specified witness", () => {
  const f = sample("preflight"); matched(f); expect(verify(f).stageResidual).toBe(false);
});
it("K237 checks the specified witness", () => {
  const f = sample("preflight"); f.pre.observations.table_counts.query = f.pre.observations.stage.query; replacePreflight(f);
  check(f, "query_reuse", "evidence_rejected", { responsibility: "stop_before_copy", stageResidual: true });
  const control = sample("preflight"); matched(control); expect(verify(control).stageResidual).toBe(false);
});

function contradictoryPrefix(kind: "count" | "ordinal" | "phase" | "extent") {
  const f = sample(kind === "count" ? "pre_put" : "preflight");
  if (kind === "count") f.expectation = { ...f.expectation, lastPhase: "preflight", executionExtent: "before_copy" };
  if (kind === "ordinal") f.record.phases[0].ordinal = 2;
  if (kind === "phase") f.record.phases[0].phase = "pre_put";
  if (kind === "extent") f.expectation = { ...f.expectation, executionExtent: "open_before_put" };
  envelope(f);
  return f;
}
for (const [id, kind] of [["K238", "count"], ["K239", "ordinal"], ["K240", "phase"], ["K241", "extent"], ["K246", "count"], ["K247", "ordinal"], ["K248", "phase"], ["K249", "extent"]] as const) it(id + " checks the specified witness", () => {
  check(contradictoryPrefix(kind), kind === "extent" ? "execution_extent_mismatch" : "phase_order", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  const control = sample("preflight"); matched(control); expect(verify(control).stageResidual).toBe(false);
});
it("K242 checks the specified witness", () => {
  const f = sample("pre_put"); f.states[1].observations.counts.query = f.pre.observations.stage.query; refresh(f);
  check(f, "query_reuse", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  const control = sample("pre_put"); stateMismatch(control); refresh(control);
  check(control, "retained_roasts_mismatch", "evidence_rejected", { responsibility: "rollback_rows", stageResidual: false });
});
it("K243 checks the specified witness", () => {
  for (const phase of ["pre_put", "pre_commit"] as const) for (const checkpoint of ["preflight", "state", "supplement"] as const) for (const status of ["unobserved", "failed", "indeterminate"] as const) {
    const f = sample(phase), index = phases.indexOf(phase);
    if (checkpoint === "preflight") { f.pre.observations.table_counts.status = status; f.pre.observations.table_counts.value = null; replacePreflight(f); }
    if (checkpoint === "state") { f.states[index].observations.counts.status = status; f.states[index].observations.counts.value = null; refresh(f); }
    if (checkpoint === "supplement") { supplementPending(f, index); f.supplements[index].observations.stage.status = status; refresh(f); }
    check(f, "observation_incomplete", "evidence_incomplete", { responsibility: "rollback_rows", stageResidual: true });
    matched(sample(phase));
  }
});
it("K244 checks the specified witness", () => {
  const f = sample("pre_put"); f.pre.observations.table_counts.status = "unobserved"; replacePreflight(f);
  check(f, "observation_contradiction", "evidence_rejected", { responsibility: "rollback_rows", stageResidual: true });
});
it("K245 checks the specified witness", () => {
  const f = sample("preflight"); f.pre.observations.context.status = "unobserved"; f.pre.observations.context.value = null; replacePreflight(f);
  check(f, "observation_incomplete", "evidence_incomplete", { responsibility: "isolate_target", stageResidual: true });
  const control = sample("preflight"); control.pre.observations.table_counts.status = "unobserved"; control.pre.observations.table_counts.value = null; replacePreflight(control);
  check(control, "observation_incomplete", "evidence_incomplete", { responsibility: "stop_before_copy", stageResidual: false });
});
it("contradictions retain earlier positive stage exposure and cannot be masked by comparison failures", () => {
  for (const kind of ["count", "ordinal", "phase", "extent"] as const) {
    const f = contradictoryPrefix(kind); f.pre.observations.table_counts.value!.cloud_roasts = 1; replacePreflight(f);
    expect(verify(f)).toMatchObject({ responsibility: "isolate_target", stageResidual: true });
  }
  const f = sample("pre_put"); Object.assign(f.supplements[1], { evidence: "unknown-stage-provenance" }); stateMismatch(f); refresh(f);
  check(f, "schema", "evidence_rejected", { responsibility: "isolate_target", stageResidual: true });
  const exposed = sample("preflight"); exposed.pre.observations.stage.value = 1; replacePreflight(exposed); exposed.record.phases[0].ordinal = 2; envelope(exposed);
  expect(verify(exposed).stageResidual).toBe(true);
});

it("K250 checks the specified witness", () => {
  const f = sample("preflight"); f.pre.observations.context.status = "unobserved"; f.pre.observations.context.value = null; replacePreflight(f);
  check(f, "observation_incomplete", "evidence_incomplete", { responsibility: "isolate_target", stageResidual: true });
  const control = sample("preflight"); matched(control); expect(verify(control).stageResidual).toBe(false);
});
