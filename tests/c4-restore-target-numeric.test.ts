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

type Mode = "default" | "empty" | "split" | "withdrawn" | "anchors" | "four" | "decimal" | "partial" | "heterogeneous";
function source(temps: readonly string[], mode: Mode) {
  const f = fixture();
  if (mode === "four") {
    for (const id of ["D", "E"]) {
      const r = { ...structuredClone(f.g.roasts[2]), id, idempotency_key: "synthetic-key-" + id, public_slug: "synthetic-slug-" + id };
      f.g.roasts.push(r); f.g.telemetry.push({ ...f.g.telemetry[2], roast_id: id }); f.g.reviews.push({ roast_id: id, score: 3 });
      const revisions = f.g.revisions.filter(r => r.cloud_roast_id === "C").map(r => ({ ...r, cloud_roast_id: id }));
      f.g.revisions.push(...revisions); f.p.revisions!.push(...structuredClone(revisions));
      f.u.presence.rows.push({ row: frame(id), present: "100100" });
    }
    for (const i of [0, 1, 3]) { f.u.counts[i].rows = 5; f.u.exports[i].files[0].rows = 5; }
    f.u.counts[7].rows = 15; f.u.exports[7].files[0].rows = 15;
    f.u.profiles[0].rows_covered = f.u.profiles[1].rows_covered = 5;
  }
  for(const row of f.g.roasts.filter(x=>x.id!=="B")){
    for(const i of [0,3])Object.assign(row.paths[i],{state:"string",text:i===0?"1970-01-01T00:00:00Z":"1970-01-01T00:00:01Z"});
    f.g.telemetry.find(t=>t.roast_id===row.id)!.bean_temp_c=temps[["A", "C", "D", "E"].indexOf(row.id)];
  }
  f.u.profiles[0].paths[0].count=f.u.profiles[0].paths[3].count=mode === "four" ? 4 : 2;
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
  if (mode === "decimal") {
    for (const r of f.g.roasts.filter(r => r.id !== "B")) for (const i of [4, 5]) Object.assign(r.paths[i], { state: "number", text: r.id === "A" ? "0.1" : "0.2" });
    for (const i of [4, 5]) f.u.profiles[0].paths[i].count = 2;
    for (const p of f.u.presence.rows) if (p.present !== "010000") p.present = "100111";
  }
  if (mode === "partial") f.g.roasts[0].contributed_to_learning = false;
  if (mode === "heterogeneous") {
    const a = f.g.roasts[0], c = f.g.roasts[2];
    Object.assign(a.paths[1], { state: "string", text: "1970-01-01T00:00:00.001Z" });
    Object.assign(a.paths[2], { state: "string", text: "1970-01-01T00:00:01Z" });
    Object.assign(a.paths[3], { state: "absent", text: null });
    Object.assign(a.paths[4], { state: "number", text: "0.1" });
    Object.assign(c.paths[5], { state: "number", text: "0.2" });
    f.u.profiles[0].paths.forEach((p, i) => { p.count = [2, 2, 1, 1, 1, 1][i]; });
    f.u.presence.rows.forEach(p => { if (p.row === frame("A")) p.present = "111010"; if (p.row === frame("C")) p.present = "100101"; });
  }
  if (mode === "empty") for (const r of f.g.roasts) r.bean_origin = null as unknown as string;
  if (mode === "split") { f.g.roasts[0].bean_origin = '"|x'; f.g.roasts[2].bean_origin = "0|x"; }
  if (mode === "withdrawn") for (const r of f.g.roasts) r.contributed_to_learning = false;
  f.u.presence.rows.sort((a, b) => a.row < b.row ? -1 : 1);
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


function sample(last: ContinuityPhase = "post_restore", readTransaction: string | null = null, temps: readonly string[] = ["160", "160.1"], readSession = ref(9900), mode: Mode = "default") {
  const f = source(temps, mode), upstream = { capture: captureBytes(f), manifest, graph: canonical(f.g), reconciliation: canonical(f.p) };
  const reconciliation = expected(f);
  const derived = producer.deriveBaseline(reconcile(upstream.capture, upstream.manifest, upstream.graph, upstream.reconciliation, reconciliation));
  if (derived.verdict.verdict !== "baseline_derived" || !derived.bytes) throw Error("synthetic fixture must derive: " + JSON.stringify(derived.verdict));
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
      retained_roasts: observed(2000 + i * 100, [...independentRows().retained_roasts, ...(mode === "four" ? ["D", "E"].map(id => ({ ...independentRows().retained_roasts[1], id, idempotency_key: "synthetic-key-" + id, public_slug: "synthetic-slug-" + id, operator_rating: 3 })) : [])].map(r => ({ ...r, contributed_to_learning: mode !== "withdrawn" && !(mode === "partial" && r.id === "A") }))),
      tombstones: observed(2001 + i * 100, independentRows().tombstones),
      revisions: observed(2002 + i * 100, [...independentRows().revisions, ...(mode === "four" ? ["D", "E"].flatMap(id => independentRows().revisions.filter(r => r.cloud_roast_id === "C").map(r => ({ ...r, cloud_roast_id: id }))) : [])]),
      counts: observed(2003 + i * 100, { ...independentRows().counts, ...(mode === "four" ? { cloud_roasts: 4, roast_telemetry: 4, tasting_reviews: 4, cloud_roast_field_revisions: 12 } : {}), tasting_reviews: mode === "anchors" ? 3 : mode === "four" ? 4 : 2 }),
    },
  }));
  const supplements = phases.map((phase, i) => {
    const v = observedValues(phase === "pre_put");
    v.profiles.value!.profiles[2].rows_covered = mode === "empty" ? 0 : mode === "split" ? 2 : 1;
    if (mode === "four") {
      v.profiles.value!.profiles[0].rows_covered = v.profiles.value!.profiles[1].rows_covered = 4;
      for (const i of [0, 3]) v.profiles.value!.profiles[0].paths[i].count = 4;
      v.presence.value!.rows.push(...["D", "E"].map(id => ({ row: frame(id), present: "100100" })));
    }
    if (mode === "anchors") {
      v.profiles.value!.profiles[0].paths.forEach(p => { p.count = 2; });
      v.presence.value!.rows.forEach(p => { p.present = "111111"; });
    }
    if (mode === "decimal") {
      for (const i of [4, 5]) v.profiles.value!.profiles[0].paths[i].count = 2;
      for (const p of v.presence.value!.rows) p.present = "100111";
    }
    if (mode === "heterogeneous") {
      v.profiles.value!.profiles[0].paths.forEach((p, i) => { p.count = [2, 1, 1, 1, 1, 1][i]; });
      v.presence.value!.rows.forEach(p => { p.present = p.row === frame("A") ? "111010" : "100101"; });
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
  it("rejects negative sample deviation", () => { const c = numericCase(); Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_stddev_c: "-0.07071067811865073" }); expect(c.run().reason).toBe("numeric_mismatch"); });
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
  Object.assign(c.record.observations.reference_summaries.value![0], { bean_origin: "synthetic-origin" });
  const crossed = { numericDigest: ref(55555), query: ref(12000) };
  expect(c.run(undefined, crossed).reason).toBe("numeric_digest_mismatch");
  delete (c.record.observations.reference_summaries.value![0] as Record<string, unknown>).avg_rating;
  expect(c.run().reason).toBe("schema");
  expect(c.run(undefined, crossed).reason).toBe("schema");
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
  expect(result).toMatchObject({ reason: "upstream_rejected", phase: "preflight", responsibility: "isolate_target" });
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
it("uses one stable predecessor baseline despite numeric binding side effects", () => {
  const c = numericCase(); Object.assign(c.record.observations.reference_summaries.value![0], { review_count: 99 });
  const substitute = JSON.parse(new TextDecoder().decode(c.f.inputs.baseline)); substitute.reference_summaries[0].review_count = 99;
  let swapped = false, reads = 0;
  const inputs = { ...c.f.inputs, get baseline() { reads++; return swapped ? producer.baselineBytes(substitute) : c.f.inputs.baseline; } };
  const bytes = producer.baselineBytes(c.record);
  const binding = { numericDigest: hash(bytes), get query() { swapped = true; return ref(12000); } };
  expect(verifyTargetNumeric(inputs, c.f.expectation, bytes, binding).reason).toBe("counts_mismatch");
  expect(reads).toBe(1);
});
it("copies shared predecessor and numeric bytes before later accessors mutate them", () => {
  const c = numericCase();
  const shared = new Uint8Array(new SharedArrayBuffer(c.f.inputs.baseline.length)); shared.set(c.f.inputs.baseline);
  const bytes = producer.baselineBytes(c.record), numeric = new Uint8Array(new SharedArrayBuffer(bytes.length)); numeric.set(bytes);
  const bindings = { numericDigest: hash(bytes), get query() { shared.fill(0); numeric.fill(0); return ref(12000); } };
  expect(verifyTargetNumeric({ ...c.f.inputs, baseline: shared }, c.f.expectation, numeric, bindings).outcome).toBe("target_numeric_matched");
});
it("preserves predecessor failure without reading numeric binding getters", () => {
  const c = numericCase(); let read = false;
  const expected = { ...c.f.expectation, get baselineDigest(): string { throw Error("private-upstream"); } };
  const bindings = { get numericDigest(): string { read = true; throw Error("private-numeric"); }, query: ref(12000) };
  const result = verifyTargetNumeric(c.f.inputs, expected, producer.baselineBytes(c.record), bindings);
  expect(result).toMatchObject({ check: "continuity", reason: "upstream_rejected", responsibility: "isolate_target", stageResidual: true });
  expect(read).toBe(false);
  expect(JSON.stringify(result)).not.toContain("private-");
});

// Test-only exact binary rational recovery, independent of production helpers.
type Fraction = { numerator: bigint; denominator: bigint };
function exactTest(value: number): Fraction {
  const buffer = new ArrayBuffer(8), view = new DataView(buffer); view.setFloat64(0, value);
  const hi = view.getUint32(0), lo = view.getUint32(4), exponent = (hi >>> 20) & 2047;
  const significand = BigInt(hi & 1048575) * BigInt(4294967296) + BigInt(lo) + (exponent ? BigInt(4503599627370496) : BigInt(0));
  const power = exponent ? exponent - 1075 : -1074, sign = hi >>> 31 ? -BigInt(1) : BigInt(1);
  return { numerator: sign * significand * (power > 0 ? BigInt(2) ** BigInt(power) : BigInt(1)), denominator: power < 0 ? BigInt(2) ** BigInt(-power) : BigInt(1) };
}
function bitHex(value: number): string { const v = new DataView(new ArrayBuffer(8)); v.setFloat64(0, value); return v.getBigUint64(0).toString(16).padStart(16, "0"); }
it("pins binary64 hex and both adjacent deviation rejection oracles", () => {
  expect(bitHex(160)).toBe("4064000000000000"); expect(bitHex(160.1)).toBe("4064033333333333");
  expect(bitHex(0.07071067811865073)).toBe("3fb21a1851ff61e8");
  expect(bitHex(0.07071067811865074)).toBe("3fb21a1851ff61e9");
  const a = exactTest(160), b = exactTest(160.1);
  const delta = b.numerator * a.denominator - a.numerator * b.denominator;
  const denominator = BigInt(2) * (a.denominator * b.denominator) ** BigInt(2);
  expect(delta ** BigInt(2) * BigInt("2475880078570760549798248448")).toBe(BigInt("12379400392852395374107689") * denominator);
  const c = numericCase(); expect(c.run().outcome).toBe("target_numeric_matched");
  for (const value of ["0.07071067811865071", "0.07071067811865074", "-0.07071067811865073"]) {
    Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_stddev_c: value }); expect(c.run().reason).toBe("numeric_mismatch");
  }
});
it("rounds squared midpoint ties with both even endpoints using four roasts", () => {
  for (const [temperature, mean, deviation, rejected] of [["5e-324", "0", "0", "5e-324"], ["1.5e-323", "5e-324", "1e-323", "5e-324"]]) {
    const c = numericCase(sample("post_restore", null, [temperature, "0", "0", "0"], ref(9900), "four"));
    Object.assign(c.record.observations.reference_summaries.value![0], { roast_count: 4, review_count: 4, drop_temp_avg_c: mean, drop_temp_stddev_c: deviation });
    expect(c.run().outcome).toBe("target_numeric_matched");
    Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_stddev_c: rejected }); expect(c.run().reason).toBe("numeric_mismatch");
  }
});
it("handles normal-subnormal tie cancellation and impossible finite deviation", () => {
  for (const [temperatures, average, deviation] of [
    [["2.2250738585072014e-308", "2.225073858507201e-308"], "2.2250738585072014e-308", "5e-324"],
    [["-160", "160"], "0", "226.27416997969522"],
    [["10000000000000000", "10000000000000002"], "10000000000000000", "1.4142135623730951"],
  ] as const) {
    const c = numericCase(sample("post_restore", null, temperatures));
    Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_avg_c: average, drop_temp_stddev_c: deviation });
    expect(c.run().outcome).toBe("target_numeric_matched");
    Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_avg_c: temperatures[0] === "2.2250738585072014e-308" ? "2.225073858507201e-308" : "5" }); expect(c.run().reason).toBe("numeric_mismatch");
  }
  const c = numericCase(sample("post_restore", null, ["-1.7976931348623157e+308", "1.7976931348623157e+308"]));
  for (const finite of ["0", "1", "1.7976931348623157e+308"]) {
    Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_avg_c: "0", drop_temp_stddev_c: finite }); expect(c.run().reason).toBe("numeric_mismatch");
  }
});
it("rejects minimum subnormal deviation for exact zero variance", () => {
  const c = numericCase(sample("post_restore", null, ["0", "0"]));
  Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_avg_c: "0", drop_temp_stddev_c: "0" }); expect(c.run().outcome).toBe("target_numeric_matched");
  Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_stddev_c: "5e-324" }); expect(c.run().reason).toBe("numeric_mismatch");
});
it("rejects each isolated incorrect metric with a paired populated control", () => {
  const c = numericCase(sample("post_restore", null, ["160", "160.1"], ref(9900), "anchors"));
  const correct = { review_count: 3, avg_rating: "3.6666666666666665", first_crack_temp_avg_c: "160.05", first_crack_temp_stddev_c: "0.07071067811865073", drop_temp_avg_c: "160.05", drop_temp_stddev_c: "0.07071067811865073", development_percent_avg: "25", first_crack_time_avg_s: "1.233", total_time_avg_s: "600" };
  for (const metric of ["avg_rating", "first_crack_temp_avg_c", "first_crack_temp_stddev_c", "drop_temp_avg_c", "drop_temp_stddev_c", "development_percent_avg", "first_crack_time_avg_s", "total_time_avg_s"] as const) {
    Object.assign(c.record.observations.reference_summaries.value![0], correct); expect(c.run().outcome).toBe("target_numeric_matched");
    Object.assign(c.record.observations.reference_summaries.value![0], { [metric]: "0" }); expect(c.run().reason).toBe("numeric_mismatch");
  }
});
it("rejects omitted metric independently of malformed keys", () => {
  const c = numericCase(); expect(c.run().outcome).toBe("target_numeric_matched");
  Object.assign(c.record.observations.reference_summaries.value![0], { bean_origin: "synthetic-origin" });
  const crossed = { numericDigest: ref(55555), query: ref(12000) };
  expect(c.run(undefined, crossed).reason).toBe("numeric_digest_mismatch");
  delete (c.record.observations.reference_summaries.value![0] as Record<string, unknown>).avg_rating;
  expect(c.run().reason).toBe("schema");
  expect(c.run(undefined, crossed).reason).toBe("schema");
});
it("rejects unknown row field and swapped origin-level tuple with paired controls", () => {
  const c = numericCase(); expect(c.run().outcome).toBe("target_numeric_matched");
  Object.assign(c.record.observations.reference_summaries.value![0], { private_unknown: "private-row-sentinel" }); expect(c.run().reason).toBe("schema");
  delete (c.record.observations.reference_summaries.value![0] as Record<string, unknown>).private_unknown;
  Object.assign(c.record.observations.reference_summaries.value![0], { bean_origin: "synthetic-level", roast_level: "synthetic-origin" }); expect(c.run().reason).toBe("group_mismatch");
});
function recursiveQueries(value: unknown): string[] {
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([k, v]) => k === "query" ? [v as string] : recursiveQueries(v));
}
it("independently inventories all predecessor query properties with fresh controls", () => {
  const c = numericCase();
  const sourceBytes = { capture: c.f.inputs.capture, manifest: c.f.inputs.manifest, graph: c.f.inputs.graph, reconciliation: c.f.inputs.reconciliation, baseline: c.f.inputs.baseline, preflight: c.f.inputs.preflight, continuity: c.f.inputs.continuity };
  const counts: Record<string, number> = {}, queries: string[] = [];
  for (const [name, bytes] of Object.entries(sourceBytes)) { const found = name === "manifest" ? [] : recursiveQueries(JSON.parse(new TextDecoder().decode(bytes))); counts[name] = found.length; queries.push(...found); }
  const slots = c.f.inputs.observations.flatMap(s => [s.state, s.supplement]).filter(s => s !== null).flatMap(bytes => recursiveQueries(JSON.parse(new TextDecoder().decode(bytes))));
  expect(counts).toEqual({ capture: 27, manifest: 0, graph: 0, reconciliation: 13, baseline: 0, preflight: 4, continuity: 1 });
  expect(slots).toHaveLength(23); queries.push(...slots); expect(queries).toHaveLength(68); expect(new Set(queries).size).toBe(68);
  for (const query of queries) { c.record.observations.reference_summaries.query = query; expect(c.run().reason).toBe("query_reuse"); }
  c.record.observations.reference_summaries.query = ref(12000); expect(c.run().outcome).toBe("target_numeric_matched");
});
it("snapshots predecessor query sources and pins once before numeric accessors", () => {
  const c = numericCase(); const duplicate = c.f.pre.observations.context.query; c.record.observations.reference_summaries.query = duplicate;
  let swapped = false, preflightReads = 0, pinReads = 0;
  const altered = JSON.parse(new TextDecoder().decode(c.f.inputs.preflight)); altered.observations.context.query = ref(12345);
  const inputs = { ...c.f.inputs, get preflight() { preflightReads++; return swapped ? producer.baselineBytes(altered) : c.f.inputs.preflight; } };
  const expected = { ...c.f.expectation, get readSession() { pinReads++; return swapped ? ref(12345) : c.f.expectation.readSession; } };
  const bytes = producer.baselineBytes(c.record), binding = { numericDigest: hash(bytes), get query() { swapped = true; return duplicate; } };
  expect(verifyTargetNumeric(inputs, expected, bytes, binding).reason).toBe("query_reuse"); expect(preflightReads).toBe(1); expect(pinReads).toBe(1);
});
it("emits only exact closed result shapes across every numeric reason", () => {
  const results: { reason: string; result: ReturnType<typeof verifyTargetNumeric> }[] = [];
  const save = (reason: string, result: ReturnType<typeof verifyTargetNumeric>) => results.push({ reason, result });
  const prefix = sample("preflight");
  save("numeric_pending", verifyTargetNumeric(prefix.inputs, prefix.expectation, null, null));
  save("phase_conflict", numericCase(prefix).run());
  const c = numericCase(), validBytes = producer.baselineBytes(c.record);
  save("numeric_missing", verifyTargetNumeric(c.f.inputs, c.f.expectation, null, null));
  save("independent_binding_mismatch", verifyTargetNumeric(c.f.inputs, c.f.expectation, validBytes, null));
  save("numeric_matched", c.run());
  save("not_canonical", c.run(new TextEncoder().encode(JSON.stringify(c.record))));
  save("numeric_digest_mismatch", c.run(undefined, { numericDigest: ref(55555), query: ref(12000) }));
  const scenarios: [string, (r: ReturnType<typeof numericCase>["record"]) => void][] = [
    ["schema", r => Object.assign(r, { private_error: "private-error-sentinel" })],
    ["binding_mismatch", r => { r.attempt = ref(55555); }],
    ["query_reuse", r => { r.observations.reference_summaries.query = ref(901); }],
    ["observation_incomplete", r => { r.observations.reference_summaries.status = "failed"; r.observations.reference_summaries.value = null; }],
    ["observation_contradiction", r => { r.observations.reference_summaries.value = null; }],
    ["group_mismatch", r => { Object.assign(r.observations.reference_summaries.value![0], { bean_origin: "private-value-sentinel" }); }],
    ["counts_mismatch", r => { Object.assign(r.observations.reference_summaries.value![0], { review_count: 99 }); }],
    ["numeric_mismatch", r => { Object.assign(r.observations.reference_summaries.value![0], { avg_rating: "4" }); }],
  ];
  for (const [reason, alter] of scenarios) { const s = numericCase(); alter(s.record); save(reason, s.run()); }
  expect(results.map(r => r.reason).sort()).toEqual(["numeric_pending", "phase_conflict", "numeric_missing", "independent_binding_mismatch", "schema", "not_canonical", "numeric_digest_mismatch", "binding_mismatch", "query_reuse", "observation_incomplete", "observation_contradiction", "group_mismatch", "counts_mismatch", "numeric_mismatch", "numeric_matched"].sort());
  const outstanding = ["original_and_current_source", "stable_history_through_put_and_commit", "target_and_role", "same_name_dr_approval", "actual_phase_timing", "uninterrupted_write_session_and_transaction", "commit_success_and_linkage", "read_only_verification", "disconnected_writers", "complete_listings", "artifact_row_path_mapping_and_checksum_acquisition", "additional_variant_scope", "thirty_day_observation_clock", "summary_arithmetic", "numeric_3_5", "live_qualification"];
  for (const { reason, result } of results) {
    expect(Object.keys(result).sort()).toEqual(["phase", "check", "reason", "outcome", "responsibility", "stageResidual", "keepWritersDisconnected", "outstanding"].sort());
    expect(result.reason).toBe(reason); expect(result.keepWritersDisconnected).toBe(true);
    expect(result.outstanding).toEqual(reason === "numeric_matched" ? outstanding.filter(x => x !== "numeric_3_5") : outstanding);
    if (reason === "numeric_matched") { expect(result.responsibility).toBe("keep_writers_disconnected"); expect(result.stageResidual).toBe(verify(c.f).stageResidual); }
    else if (reason !== "numeric_pending") { expect(result.responsibility).toBe("isolate_target"); expect(result.stageResidual).toBe(true); }
    const encoded = JSON.stringify(result);
    for (const sentinel of ["private-value-sentinel", "private-error-sentinel", "synthetic-origin", "synthetic-level", "synthetic-key-A", c.f.expectation.baselineDigest, c.f.expectation.continuityDigest, c.f.expectation.preflight.attempt, ref(12000), ref(55555)]) expect(encoded).not.toContain(sentinel);
  }
});
it("preserves complete predecessor outstanding duties on snapshot failure", () => {
  const c = numericCase(), throwing = { ...c.f.inputs, get baseline(): Uint8Array { throw Error("private-baseline-accessor"); } };
  const actual = verifyTargetNumeric(throwing, c.f.expectation, null, null);
  expect(actual).toEqual({ ...verify(c.f), phase: "preflight", check: "continuity", reason: "upstream_rejected", outcome: "evidence_rejected", responsibility: "isolate_target", stageResidual: true });
  expect(JSON.stringify(actual)).not.toContain("private-baseline-accessor");
});
it("requires null-valued cells and null transaction to remain explicit", () => {
  const c = numericCase(); expect(c.record.transaction).toBeNull(); expect(c.run().outcome).toBe("target_numeric_matched");
  delete (c.record.observations.reference_summaries.value![0] as Record<string, unknown>).first_crack_temp_avg_c;
  expect(c.run().reason).toBe("schema");
  const t = numericCase(); delete (t.record as unknown as Record<string, unknown>).transaction;
  expect(t.run().reason).toBe("schema");
});
it("requires every root observation and row key on otherwise valid records", () => {
  const prototype = numericCase().record;
  for (const field of Object.keys(prototype)) { const c = numericCase(); delete (c.record as unknown as Record<string, unknown>)[field]; expect(c.run(undefined, { numericDigest: ref(55555), query: ref(12000) }).reason).toBe("schema"); }
  for (const field of Object.keys(prototype.observations)) { const c = numericCase(); delete (c.record.observations as unknown as Record<string, unknown>)[field]; expect(c.run(undefined, { numericDigest: ref(55555), query: ref(12000) }).reason).toBe("schema"); }
  for (const field of Object.keys(prototype.observations.reference_summaries)) { const c = numericCase(); delete (c.record.observations.reference_summaries as unknown as Record<string, unknown>)[field]; expect(c.run(undefined, { numericDigest: ref(55555), query: ref(12000) }).reason).toBe("schema"); }
  for (const field of Object.keys(prototype.observations.reference_summaries.value![0])) { const c = numericCase(); delete (c.record.observations.reference_summaries.value![0] as Record<string, unknown>)[field]; expect(c.run(undefined, { numericDigest: ref(55555), query: ref(12000) }).reason).toBe("schema"); }
});
it("rejects swapping unequal roast and review counts", () => {
  const c = numericCase(sample("post_restore", null, ["160", "160.1"], ref(9900), "anchors"));
  Object.assign(c.record.observations.reference_summaries.value![0], { review_count: 3, avg_rating: "3.6666666666666665", first_crack_temp_avg_c: "160.05", first_crack_temp_stddev_c: "0.07071067811865073", first_crack_time_avg_s: "1.233", development_percent_avg: "25", total_time_avg_s: "600" });
  expect(c.run().outcome).toBe("target_numeric_matched");
  Object.assign(c.record.observations.reference_summaries.value![0], { roast_count: 3, review_count: 2 }); expect(c.run().reason).toBe("counts_mismatch");
});
it("rejects permuted object key order with correct digest and newline", () => {
  const c = numericCase(); expect(c.run().outcome).toBe("target_numeric_matched");
  const { evidence, ...rest } = c.record;
  const bytes = new TextEncoder().encode(JSON.stringify({ ...rest, evidence }) + "\n");
  expect(c.run(bytes, { numericDigest: hash(bytes), query: ref(12000) }).reason).toBe("not_canonical");
});
it("strengthens confirmed rollback duties for every conflicting numeric claim", () => {
  for (const [phase, i, residual] of [["pre_put", 1, false], ["pre_commit", 3, true]] as const) {
    const f = sample(phase); f.states[i].observations.retained_roasts.value![0].operator_rating = 4; refresh(f);
    const original = verify(f);
    expect(original).toMatchObject({ reason: "retained_roasts_mismatch", responsibility: "rollback_rows", stageResidual: residual });
    expect(verifyTargetNumeric(f.inputs, f.expectation, null, null)).toEqual(original);
    const bytes = producer.baselineBytes(numericCase(f).record), pins = { numericDigest: hash(bytes), query: ref(12000) };
    for (const [numeric, independent] of [[bytes, null], [null, pins], [bytes, pins]] as const) {
      expect(verifyTargetNumeric(f.inputs, f.expectation, numeric, independent)).toEqual({ ...original, responsibility: "isolate_target", stageResidual: true });
    }
  }
});
it("rounds decimal process operands with exact midpoint parity", () => {
  const c = numericCase(sample("post_restore", null, ["160", "160.1"], ref(9900), "decimal"));
  Object.assign(c.record.observations.reference_summaries.value![0], { development_percent_avg: "0.15000000000000002", total_time_avg_s: "0.15000000000000002" });
  expect(c.run().outcome).toBe("target_numeric_matched");
  // The exact float operands' mean is a midpoint; the upper candidate has even significand.
  const a = exactTest(0.1), b = exactTest(0.2), lower = exactTest(0.15), upper = exactTest(0.15000000000000002);
  const meanN = a.numerator * b.denominator + b.numerator * a.denominator, meanD = BigInt(2) * a.denominator * b.denominator;
  const boundaryN = lower.numerator * upper.denominator + upper.numerator * lower.denominator, boundaryD = BigInt(2) * lower.denominator * upper.denominator;
  expect(meanN * boundaryD).toBe(boundaryN * meanD);
  expect(bitHex(0.15)).toBe("3fc3333333333333"); expect(bitHex(0.15000000000000002)).toBe("3fc3333333333334");
  for (const field of ["development_percent_avg", "total_time_avg_s"]) { Object.assign(c.record.observations.reference_summaries.value![0], { development_percent_avg: "0.15000000000000002", total_time_avg_s: "0.15000000000000002", [field]: "0.15" }); expect(c.run().reason).toBe("numeric_mismatch"); }
});
it("excludes heterogeneous null operands independently for distinct FC and drop", () => {
  const c = numericCase(sample("post_restore", null, ["160", "160.1"], ref(9900), "heterogeneous"));
  Object.assign(c.record.observations.reference_summaries.value![0], { first_crack_temp_avg_c: "160", first_crack_temp_stddev_c: null, drop_temp_avg_c: "160.1", drop_temp_stddev_c: null, development_percent_avg: "0.1", first_crack_time_avg_s: "0.999", total_time_avg_s: "0.2" });
  expect(c.run().outcome).toBe("target_numeric_matched");
  Object.assign(c.record.observations.reference_summaries.value![0], { first_crack_temp_avg_c: "160.1", drop_temp_avg_c: "160" }); expect(c.run().reason).toBe("numeric_mismatch");
});
it("excludes only the withdrawn roast from a partially retained group", () => {
  const c = numericCase(sample("post_restore", null, ["160", "160.1"], ref(9900), "partial"));
  Object.assign(c.record.observations.reference_summaries.value![0], { roast_count: 1, review_count: 1, drop_temp_avg_c: "160.1", drop_temp_stddev_c: null });
  expect(c.run().outcome).toBe("target_numeric_matched");
  Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_avg_c: "160.05" }); expect(c.run().reason).toBe("numeric_mismatch");
});
it("rejects one-step negative and finite-limit mean neighbours", () => {
  for (const [actual, neighbour] of [["-160", "-160.00000000000003"], ["-160", "-159.99999999999997"], ["1.7976931348623157e+308", "1.7976931348623155e+308"], ["-1.7976931348623157e+308", "-1.7976931348623155e+308"]]) {
    const c = numericCase(sample("post_restore", null, [actual, actual])); Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_avg_c: actual, drop_temp_stddev_c: "0" }); expect(c.run().outcome).toBe("target_numeric_matched");
    Object.assign(c.record.observations.reference_summaries.value![0], { drop_temp_avg_c: neighbour }); expect(c.run().reason).toBe("numeric_mismatch");
  }
});
it("preserves B07 and B08 failures from real protected baseline derivation", () => {
  for (const reason of ["unsupported_value", "rounding_sensitive_selection"] as const) {
    const c = numericCase(), g = c.f.f.g;
    if (reason === "unsupported_value") g.telemetry.find(t => t.roast_id === "A")!.elapsed_s = "NaN";
    else {
      Object.assign(g.roasts[0].paths[3], { state: "string", text: "1970-01-01T00:00:00.300Z" });
      Object.assign(g.telemetry.find(t => t.roast_id === "A")!, { elapsed_s: "0.29999999999999993", bean_temp_c: "90" });
      Object.assign(g.telemetry.find(t => t.roast_id === "C")!, { roast_id: "A", elapsed_s: "0.30000000000000004", bean_temp_c: "100" });
    }
    c.f.inputs = { ...c.f.inputs, graph: canonical(g) };
    c.f.expectation = { ...c.f.expectation, reconciliation: expected(c.f.f) };
    const original = verify(c.f); expect(original.reason).toBe(reason);
    expect(c.run()).toEqual(original);
    expect(verifyTargetNumeric(c.f.inputs, c.f.expectation, null, null)).toEqual(original);
  }
});
