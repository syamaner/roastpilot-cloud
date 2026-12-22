import * as producer from "../scripts/c4/restore-baseline.mts";
import { reconcile } from "../scripts/c4/restore-reconciliation.mts";
import { verifyTargetContinuity, type ContinuityPhase, type TargetContinuityExpected, type TargetContinuityInputs } from "../scripts/c4/restore-target-continuity.mts";
import type { TargetPreflightExpected } from "../scripts/c4/restore-target-preflight.mts";
import { canonical, captureBytes, rebind, encode, expected, fixture, hash, manifest, ref } from "./c4-restore-fixture";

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

type Mode = "default" | "empty" | "split" | "withdrawn" | "anchors";
function source(temps: readonly [string, string], mode: Mode) {
  const f = fixture();
  for(const row of f.g.roasts.filter(x=>x.id!=="B")){
    for(const i of [0,3])Object.assign(row.paths[i],{state:"string",text:i===0?"1970-01-01T00:00:00Z":"1970-01-01T00:00:01Z"});
    f.g.telemetry.find(t=>t.roast_id===row.id)!.bean_temp_c=temps[row.id==="A"?0:1];
  }
  f.u.profiles[0].paths[0].count=f.u.profiles[0].paths[3].count=2;
  for(const item of f.u.presence.rows)if(item.present!=="010000")item.present="100100";
  if (mode === "anchors") {
    for (const r of f.g.roasts.filter(r => r.id !== "B")) {
      const values = ["1970-01-01T00:00:00Z", "1970-01-01T00:00:00.001Z", "1970-01-01T00:00:01.2345Z", "1970-01-01T00:00:02Z", "25", "600"];
      r.paths.forEach((p, i) => Object.assign(p, { state: i < 4 ? "string" : "number", text: values[i] }));
    }
    f.u.profiles[0].paths.forEach((p, i) => { p.count = i === 1 ? 3 : 2; });
    f.u.presence.rows.forEach(p => { if (p.present !== "010000") p.present = "111111"; });
    f.g.reviews.push({ roast_id: "A", score: 5 });
    f.u.counts[3].rows = 4; f.u.exports[3].files[0].rows = 4;
  }
  if (mode === "empty") for (const r of f.g.roasts) r.bean_origin = null as unknown as string;
  if (mode === "split") { f.g.roasts[0].bean_origin = '"|x'; f.g.roasts[2].bean_origin = "0|x"; }
  if (mode === "withdrawn") for (const r of f.g.roasts) r.contributed_to_learning = false;
  rebind(f);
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
          { path: "started_at_utc", count: 2 }, { path: "beans_added_at_utc", count: 0 }, { path: "first_crack_at_utc", count: 0 },
          { path: "beans_dropped_at_utc", count: 2 }, { path: "development_time_percent", count: 0 }, { path: "total_roast_seconds", count: 0 },
        ] },
        { target: "raw", table: "roast_telemetry", output_rows: 1, rows_covered: 2, null_count: 0, wrong_type_count: 0, paths: [] },
        { target: "key_patterns", table: "reference_roast_summaries", output_rows: 1, rows_covered: 1, null_count: 0, wrong_type_count: 0, paths: [] },
      ],
      additional_variant_scope: "none",
    }),
    presence: observed(924, { rows: [{ row: frame("A"), present: "100100" }, { row: frame("C"), present: "100100" }] }),
    orphans: observed(925, { roast_telemetry: 0, roast_artifacts: 0, tasting_reviews: 0 }),
    stale_ip_hashes: observed(926, 0),
  };
}


function sample(last: ContinuityPhase = "post_restore", readTransaction: string | null = null, temps: readonly [string, string] = ["160", "160.1"], readSession = ref(9900), mode: Mode = "default") {
  const f = source(temps, mode), upstream = { capture: captureBytes(f), manifest, graph: canonical(f.g), reconciliation: canonical(f.p) };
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
    readSession: final ? readSession : null, readTransaction: final ? readTransaction : null,
  };
  const states = phases.map((phase, i) => ({
    evidence: "roastpilot/c9-c4/restore-target-state", version: 1, phase, attempt: preflight.attempt,
    target_db: preflight.target_db, baseline: baselineDigest, preflight: preflightDigest,
    session: phase === "post_restore" ? expectation.readSession : preflight.session,
    transaction: phase === "post_restore" ? readTransaction : preflight.transaction,
    observations: {
      retained_roasts: observed(2000 + i * 100, independentRows().retained_roasts.map(r => ({ ...r, contributed_to_learning: mode !== "withdrawn" }))),
      tombstones: observed(2001 + i * 100, independentRows().tombstones),
      revisions: observed(2002 + i * 100, independentRows().revisions),
      counts: observed(2003 + i * 100, { ...independentRows().counts, tasting_reviews: mode === "anchors" ? 3 : 2 }),
    },
  }));
  const supplements = phases.map((phase, i) => {
    const v = observedValues(phase === "pre_put");
    v.profiles.value!.profiles[2].rows_covered = mode === "empty" ? 0 : mode === "split" ? 2 : 1;
    if (mode === "anchors") {
      v.profiles.value!.profiles[0].paths.forEach(p => { p.count = 2; });
      v.presence.value!.rows.forEach(p => { p.present = "111111"; });
    }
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
import { describe, it, expect } from "vitest";
import { verifyTargetNumeric } from "../scripts/c4/restore-target-numeric.mts";

function numericCase(f = sample()) {
  const e = f.expectation;
  const record = {
    evidence: "roastpilot/c9-c4/restore-target-numeric", version: 1, phase: "post_restore",
    attempt: e.preflight.attempt, target_db: e.preflight.target_db, baseline: e.baselineDigest,
    preflight: e.preflightDigest, continuity: e.continuityDigest, session: e.readSession, transaction: e.readTransaction,
    observations: { reference_summaries: { query: ref(12000), status: "observed", value: [{
      bean_origin: "synthetic-origin", roast_level: "synthetic-level", roast_count: 2, review_count: 2,
      avg_rating: "3", first_crack_temp_avg_c: null as string | null, first_crack_temp_stddev_c: null as string | null,
      drop_temp_avg_c: "160.05", drop_temp_stddev_c: "0.07071067811865073", development_percent_avg: null as string | null,
      first_crack_time_avg_s: null as string | null, total_time_avg_s: null as string | null,
    }] as object[] | null } },
  };
  const run = (bytes = producer.baselineBytes(record), binding = { numericDigest: hash(bytes), query: record.observations.reference_summaries.query }) => verifyTargetNumeric(f.inputs, f.expectation, bytes, binding);
  return { f, record, run };
}
describe("post-restore numeric evidence", () => {
  it("matches literal double-rounding oracle and preserves independent duties", () => {
    const c = numericCase();
    expect(verify(c.f).outcome).toBe("target_continuity_structurally_matched");
    expect(c.run()).toMatchObject({ outcome: "target_numeric_matched", reason: "numeric_matched", responsibility: "keep_writers_disconnected", keepWritersDisconnected: true, stageResidual: true });
    expect(c.run().outstanding).not.toContain("numeric_3_5");
    expect(c.run().outstanding).toContain("summary_arithmetic");
    expect(c.run().outstanding).toContain("live_qualification");
  });
  it("rejects the double-rounded standard deviation neighbour", () => {
    const c = numericCase();
    Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_stddev_c: "0.07071067811865074" });
    expect(c.run().reason).toBe("numeric_mismatch");
  });
  it.each(phases.slice(0, 4))("retains earlier prefix %s pending and isolates conflicting evidence", phase => {
    const f = sample(phase), c = numericCase(f);
    expect(verifyTargetNumeric(f.inputs, f.expectation, null, null)).toMatchObject({ outcome: "evidence_incomplete", reason: "numeric_pending" });
    expect(c.run()).toMatchObject({ reason: "phase_conflict", responsibility: "isolate_target", stageResidual: true });
    expect(verifyTargetNumeric(f.inputs, f.expectation, null, { numericDigest: ref(4), query: ref(5) }).reason).toBe("phase_conflict");
  });
  it("requires independent numeric bytes and bindings", () => {
    const c = numericCase();
    expect(verifyTargetNumeric(c.f.inputs, c.f.expectation, null, null).reason).toBe("numeric_missing");
    expect(verifyTargetNumeric(c.f.inputs, c.f.expectation, producer.baselineBytes(c.record), null).reason).toBe("independent_binding_mismatch");
  });
  it("preserves original predecessor failure", () => {
    const c = numericCase(); c.f.expectation = { ...c.f.expectation, continuityDigest: ref(99) };
    expect(c.run()).toEqual(verify(c.f));
  });
  it("rejects invalid structure before interpreting status", () => {
    const c = numericCase(); Object.assign(c.record, { extra: "private-sentinel" });
    expect(c.run().reason).toBe("schema");
    expect(JSON.stringify(c.run())).not.toContain("private-sentinel");
  });
  it("rejects noncanonical evidence with recomputed digest", () => {
    const c = numericCase(); expect(c.run(new TextEncoder().encode(JSON.stringify(c.record))).reason).toBe("not_canonical");
  });
  it("rejects digest substitution", () => {
    const c = numericCase(); expect(c.run(undefined, { numericDigest: ref(99), query: ref(12000) }).reason).toBe("numeric_digest_mismatch");
  });
  for (const field of ["attempt", "target_db", "baseline", "preflight", "continuity", "session", "transaction"] as const) {
    it(`rejects crossed ${field} binding`, () => { const c = numericCase(); Object.assign(c.record, { [field]: ref(12345) }); expect(c.run().reason).toBe("binding_mismatch"); });
  }
  it("rejects independent query substitution", () => { const c = numericCase(); expect(c.run(undefined, { numericDigest: hash(producer.baselineBytes(c.record)), query: ref(2) }).reason).toBe("binding_mismatch"); });
  it("rejects every actual predecessor query and commit query", () => {
    const c = numericCase();
    const bytes = [c.f.inputs.preflight, ...c.f.inputs.observations.flatMap(s => [s.state, s.supplement]).filter(b => b !== null)];
    const queries = bytes.flatMap(b => Object.values((JSON.parse(new TextDecoder().decode(b)) as { observations: Record<string, { query: string }> }).observations).map(v => v.query));
    queries.push(...[c.f.inputs.capture, c.f.inputs.reconciliation].flatMap(b => (JSON.parse(new TextDecoder().decode(b)) as { statements: { query: string }[] }).statements.map(s => s.query)));
    for (const query of [...queries, c.f.expectation.commitQuery!]) { c.record.observations.reference_summaries.query = query; expect(c.run().reason).toBe("query_reuse"); }
  });
  it.each(["unobserved", "failed", "indeterminate"])("keeps %s incomplete only with explicit null", status => {
    const c = numericCase(); c.record.observations.reference_summaries.status = status;
    expect(c.run().reason).toBe("observation_contradiction");
    c.record.observations.reference_summaries.value = null;
    expect(c.run()).toMatchObject({ outcome: "evidence_incomplete", reason: "observation_incomplete", responsibility: "isolate_target" });
  });
  it("rejects observed null", () => { const c = numericCase(); c.record.observations.reference_summaries.value = null; expect(c.run().reason).toBe("observation_contradiction"); });
  it("rejects missing group", () => { const c = numericCase(); c.record.observations.reference_summaries.value = []; expect(c.run().reason).toBe("group_mismatch"); });
  it("rejects duplicate group", () => { const c = numericCase(); c.record.observations.reference_summaries.value!.push(c.record.observations.reference_summaries.value![0]); expect(c.run().reason).toBe("group_mismatch"); });
  it("rejects crossed group keys", () => { const c = numericCase(); Object.assign(c.record.observations.reference_summaries.value![0], { bean_origin: "other" }); expect(c.run().reason).toBe("group_mismatch"); });
  it("rejects count mismatch", () => { const c = numericCase(); Object.assign(c.record.observations.reference_summaries.value![0], { review_count: 3 }); expect(c.run().reason).toBe("counts_mismatch"); });
  it("rejects numeric mismatch and retains isolation", () => { const c = numericCase(); Object.assign(c.record.observations.reference_summaries.value![0], { avg_rating: "4" }); expect(c.run()).toMatchObject({ reason: "numeric_mismatch", responsibility: "isolate_target", stageResidual: true }); });
  it("rejects null replacing populated metric", () => { const c = numericCase(); Object.assign(c.record.observations.reference_summaries.value![0], { avg_rating: null }); expect(c.run().reason).toBe("numeric_mismatch"); });
  it("rejects value replacing null metric", () => { const c = numericCase(); Object.assign(c.record.observations.reference_summaries.value![0], { first_crack_temp_avg_c: "0" }); expect(c.run().reason).toBe("numeric_mismatch"); });
  it("rejects negative sample deviation", () => { const c = numericCase(); Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_stddev_c: "-0.07071067811865074" }); expect(c.run().reason).toBe("numeric_mismatch"); });
  it.each(["NaN", "Infinity", "-Infinity", "160.050", "", " 3"])("rejects unsupported FLOAT %s", value => { const c = numericCase(); Object.assign(c.record.observations.reference_summaries.value![0], { avg_rating: value }); expect(c.run().reason).toBe("schema"); });
});
it("preserves failing earlier diagnostic while strengthening conflicting duties", () => {
  const f = sample("preflight"); f.expectation = { ...f.expectation, continuityDigest: ref(88) };
  const r = verifyTargetNumeric(f.inputs, f.expectation, null, { numericDigest: ref(1), query: ref(2) });
  expect(r).toEqual({ ...verify(f), responsibility: "isolate_target", stageResidual: true });
});
it("uses both read-session choices crossed with both transactions", () => {
  for (const session of [ref(9900), ref(905)]) for (const transaction of [null, ref(11111)]) {
    const c = numericCase(sample("post_restore", transaction, ["160", "160.1"], session));
    expect(c.run().outcome).toBe("target_numeric_matched");
  }
});
it("rejects malformed UTF8 duplicate keys omitted cells and unpaired surrogates", () => {
  const c = numericCase();
  expect(c.run(Uint8Array.of(255)).reason).toBe("schema");
  const literal = new TextDecoder().decode(producer.baselineBytes(c.record));
  expect(c.run(new TextEncoder().encode(literal.replace('"version":1', '"version":1,"version":1'))).reason).toBe("not_canonical");
  Object.assign(c.record.observations.reference_summaries.value![0], { bean_origin: "\ud800" });
  expect(c.run().reason).toBe("schema");
  delete (c.record.observations.reference_summaries.value![0] as Record<string, unknown>).avg_rating;
  expect(c.run().reason).toBe("schema");
});
it("accepts signed zeros and rejects nearest nonzero neighbours", () => {
  const c = numericCase(sample("post_restore", null, ["0", "0"]));
  for (const sign of ["0", "-0"]) {
    Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_avg_c: sign, drop_temp_stddev_c: sign });
    expect(c.run().outcome).toBe("target_numeric_matched");
  }
  for (const neighbour of ["5e-324", "-5e-324"]) {
    Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_avg_c: neighbour });
    expect(c.run().reason).toBe("numeric_mismatch");
  }
});
it("rounds positive and negative subnormal midpoint ties to even zero", () => {
  for (const value of ["5e-324", "-5e-324"]) {
    const c = numericCase(sample("post_restore", null, ["0", value]));
    Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_avg_c: "0", drop_temp_stddev_c: "5e-324" });
    expect(c.run().outcome).toBe("target_numeric_matched");
    Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_avg_c: value });
    expect(c.run().reason).toBe("numeric_mismatch");
  }
});
it("accepts exact negative means and finite upper limits", () => {
  for (const value of ["-160", "1.7976931348623157e+308", "-1.7976931348623157e+308"]) {
    const c = numericCase(sample("post_restore", null, [value, value]));
    Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_avg_c: value, drop_temp_stddev_c: "0" });
    expect(c.run().outcome).toBe("target_numeric_matched");
  }
});
it("rejects neighbours on both sides and population deviation", () => {
  for (const value of ["160.04999999999998", "160.05000000000004"]) {
    const c = numericCase(); Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_avg_c: value }); expect(c.run().reason).toBe("numeric_mismatch");
  }
  const c = numericCase(); Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_stddev_c: "0.04999999999999716" }); expect(c.run().reason).toBe("numeric_mismatch");
});
it("redacts thrown independent binding diagnostics", () => {
  const c = numericCase();
  const binding = { get numericDigest(): string { throw Error("private-error-sentinel"); }, query: ref(12000) };
  const result = c.run(undefined, binding);
  expect(result).toMatchObject({ reason: "schema", outcome: "evidence_rejected", responsibility: "isolate_target", stageResidual: true });
  expect(JSON.stringify(result)).not.toContain("private-error-sentinel");
});
it("redacts throwing independent phase without reflecting untrusted phase", () => {
  const c = numericCase();
  const expected = { ...c.f.expectation, get lastPhase(): ContinuityPhase { throw Error("secret-phase"); } };
  const result = verifyTargetNumeric(c.f.inputs, expected, null, null);
  expect(result).toMatchObject({ reason: "schema", phase: "preflight", responsibility: "isolate_target" });
  expect(JSON.stringify(result)).not.toContain("secret-phase");
});
it("checks the protected exact variance against independent integer arithmetic", () => {
  const c = numericCase();
  const baseline = JSON.parse(new TextDecoder().decode(c.f.inputs.baseline));
  // 160.1 is exactly 5633017971422003 / 35184372088832.
  const deltaNumerator = BigInt("5633017971422003") - BigInt(160) * BigInt("35184372088832");
  expect(deltaNumerator * deltaNumerator).toBe(BigInt("12379400392852395374107689"));
  expect(BigInt(2) * BigInt("35184372088832") ** BigInt(2)).toBe(BigInt("2475880078570760549798248448"));
  expect(baseline.reference_summaries[0].drop_temp_sample_variance).toBe("12379400392852395374107689/2475880078570760549798248448");
});
it("pins golden canonical bytes independently", () => {
  const value = { evidence: "roastpilot/c9-c4/restore-target-numeric", version: 1, phase: "post_restore", attempt: "a", target_db: "T", baseline: "b", preflight: "p", continuity: "c", session: "s", transaction: null, observations: { reference_summaries: { query: "q", status: "observed", value: [] } } };
  const golden = '{"evidence":"roastpilot/c9-c4/restore-target-numeric","version":1,"phase":"post_restore","attempt":"a","target_db":"T","baseline":"b","preflight":"p","continuity":"c","session":"s","transaction":null,"observations":{"reference_summaries":{"query":"q","status":"observed","value":[]}}}\n';
  expect(producer.baselineBytes(value)).toEqual(new TextEncoder().encode(golden));
});
it("requires explicit empty array for zero retained groups", () => {
  const c = numericCase(sample("post_restore", null, ["160", "160.1"], ref(9900), "empty"));
  c.record.observations.reference_summaries.value = [];
  expect(c.run().outcome).toBe("target_numeric_matched");
  c.record.observations.reference_summaries.value = null;
  expect(c.run().reason).toBe("observation_contradiction");
});
it("retains withdrawn groups with zero counts and all explicit null metrics", () => {
  const c = numericCase(sample("post_restore", null, ["160", "160.1"], ref(9900), "withdrawn"));
  c.record.observations.reference_summaries.value = [{ bean_origin: "synthetic-origin", roast_level: "synthetic-level", roast_count: 0, review_count: 0, avg_rating: null, first_crack_temp_avg_c: null, first_crack_temp_stddev_c: null, drop_temp_avg_c: null, drop_temp_stddev_c: null, development_percent_avg: null, first_crack_time_avg_s: null, total_time_avg_s: null }];
  expect(c.run().outcome).toBe("target_numeric_matched");
  c.record.observations.reference_summaries.value = [];
  expect(c.run().reason).toBe("group_mismatch");
});
it("compares complete separator-bearing tuples independent of SQL order", () => {
  const c = numericCase(sample("post_restore", null, ["160", "160.1"], ref(9900), "split"));
  const base = c.record.observations.reference_summaries.value![0];
  c.record.observations.reference_summaries.value = [
    { ...base, bean_origin: '"|x', roast_count: 1, review_count: 1, drop_temp_avg_c: "160", drop_temp_stddev_c: null },
    { ...base, bean_origin: "0|x", roast_count: 1, review_count: 1, drop_temp_avg_c: "160.1", drop_temp_stddev_c: null },
  ];
  // SQL character order puts quote first; JSON serialisation puts digit first.
  const bytes = producer.baselineBytes(c.record), text = new TextDecoder().decode(bytes);
  expect(text.indexOf('"bean_origin":"0|x"')).toBeLessThan(text.indexOf('"bean_origin":"\\"|x"'));
  expect(c.run(bytes).outcome).toBe("target_numeric_matched");
  expect(c.run(new TextEncoder().encode(JSON.stringify(c.record) + "\n")).reason).toBe("not_canonical");
  Object.assign(c.record.observations.reference_summaries.value[0], { drop_temp_avg_c: "160.1" });
  Object.assign(c.record.observations.reference_summaries.value[1], { drop_temp_avg_c: "160" });
  expect(c.run().reason).toBe("numeric_mismatch");
});
it("uses charge-relative millisecond boundaries and per-roast unweighted process metrics", () => {
  const c = numericCase(sample("post_restore", null, ["160", "160.1"], ref(9900), "anchors"));
  Object.assign(c.record.observations.reference_summaries.value![0], {
    review_count: 3, avg_rating: "3.6666666666666665", first_crack_temp_avg_c: "160.05",
    first_crack_temp_stddev_c: "0.07071067811865073", first_crack_time_avg_s: "1.233",
    development_percent_avg: "25", total_time_avg_s: "600",
  });
  expect(c.run().outcome).toBe("target_numeric_matched");
  Object.assign(c.record.observations.reference_summaries.value![0], { first_crack_time_avg_s: "1.234" });
  expect(c.run().reason).toBe("numeric_mismatch");
  Object.assign(c.record.observations.reference_summaries.value![0], { first_crack_time_avg_s: "1.233", drop_temp_avg_c: "160.03333333333333" });
  expect(c.run().reason).toBe("numeric_mismatch");
});
it("rejects extra distinct group while preserving every protected key", () => {
  const c = numericCase(); const rows = c.record.observations.reference_summaries.value!;
  rows.push({ ...rows[0], bean_origin: "additional-private-sentinel" });
  expect(c.run().reason).toBe("group_mismatch");
});
it("rejects roast count mismatch independently of review count", () => {
  const c = numericCase(); Object.assign(c.record.observations.reference_summaries.value![0], { roast_count: 3 });
  expect(c.run().reason).toBe("counts_mismatch");
});
it("rejects malformed counts rather than treating them as FLOAT", () => {
  for (const count of [1.5, -1, Number.MAX_SAFE_INTEGER + 1, "2"]) for (const field of ["roast_count", "review_count"]) {
    const c = numericCase(); Object.assign(c.record.observations.reference_summaries.value![0], { [field]: count });
    expect(c.run().reason).toBe("schema");
  }
});
