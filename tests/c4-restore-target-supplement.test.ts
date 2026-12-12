import { expect, it, vi } from "vitest";
import * as producer from "../scripts/c4/restore-baseline.mts";
import { reconcile } from "../scripts/c4/restore-reconciliation.mts";
import type { TargetPreflightExpected } from "../scripts/c4/restore-target-preflight.mts";
import { verifyTargetSupplement, type TargetSupplementExpected, type TargetSupplementInputs } from "../scripts/c4/restore-target-supplement.mts";
import { canonical, captureBytes, encode, expected, fixture, hash, manifest, rebind, ref } from "./c4-restore-fixture";

const rejected = (reason: string) => ({ verdict: "evidence_rejected", reason });
const pending = (reason: string) => ({ verdict: "evidence_incomplete", reason });
const matched = (bytes: Uint8Array) => ({ verdict: "target_supplement_structurally_matched", supplement: hash(bytes) });
const observed = <T>(query: number, value: T): { query: string; status: string; value: T | null } =>
  ({ query: ref(query), status: "observed", value });
const phases = ["pre_put", "post_put", "pre_commit", "post_restore"] as const;
const frame = (id: string) => hash(new TextEncoder().encode("roastpilot/c9-c4/roast-row/v1\n" + id));
const artifact = () => ({ run_key: "synthetic-key-A", name: "output/synthetic.json", bytes: 10, sha256: ref(600) });

// The shared prefix makes the UTF-16 surrogate sort before U+E000 even though U+10000 has the greater code point.
const unicodeFiles = () => [
  { ...artifact(), name: "output/\u{10000}-synthetic.json" },
  { ...artifact(), name: "output/\uE000-synthetic.json", bytes: 11, sha256: ref(601) },
];

function source({ empty = false, typeConflict = false, unicodeArtifacts = false } = {}) {
  const f = fixture();
  for (const row of f.g.artifacts) row.stage_path = "@app.roast_artifacts/synthetic-key-" + row.roast_id + "/" + artifact().name;
  for (const row of f.g.stage_files) {
    row.run_key = "synthetic-key-" + row.run_key;
    row.name = artifact().name;
  }
  if (empty) {
    f.g.artifacts = f.g.artifacts.filter(row => row.roast_id === "B");
    f.g.stage_files = f.g.stage_files.filter(row => row.run_key === "synthetic-key-B");
    f.u.counts[2].rows = f.u.exports[2].files[0].rows = 1;
  }
  if (unicodeArtifacts) {
    f.g.artifacts = f.g.artifacts.filter(row => row.roast_id !== "A");
    f.g.stage_files = f.g.stage_files.filter(row => row.run_key !== "synthetic-key-A");
    for (const file of unicodeFiles()) {
      f.g.artifacts.push({ roast_id: "A", kind: "synthetic", stage_path: "@app.roast_artifacts/" + file.run_key + "/" + file.name });
      f.g.stage_files.push(file);
    }
    f.u.counts[2].rows = f.u.exports[2].files[0].rows = f.g.artifacts.length;
  }
  if (typeConflict) {
    f.g.telemetry[0].raw_state = "OTHER";
    f.u.profiles[1].wrong_type_count = 1;
  }
  rebind(f);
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

// The test serialiser orders only collections this evidence can contain. The profile/path tuples stay positional.
function checkpoint(record: unknown): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(record, (key, value: unknown) => {
    if (!Array.isArray(value) || !["entries", "rows", "value"].includes(key)) return value;
    return [...value].sort((left, right) => {
      const a = JSON.stringify(left), b = JSON.stringify(right);
      return a < b ? -1 : Number(a !== b);
    });
  }) + "\n");
}

function sample(phase: TargetSupplementExpected["phase"] = "post_put", config: { empty?: boolean; typeConflict?: boolean; postTransaction?: string; unicodeArtifacts?: boolean } = {}) {
  const f = source(config);
  const upstream = { capture: captureBytes(f), manifest, graph: canonical(f.g), reconciliation: canonical(f.p) };
  const reconciliation = expected(f);
  const derived = producer.deriveBaseline(reconcile(upstream.capture, upstream.manifest, upstream.graph, upstream.reconciliation, reconciliation));
  if (derived.verdict.verdict !== "baseline_derived" || !derived.bytes) throw new Error("fixture did not derive a baseline");

  const preflight: TargetPreflightExpected = {
    cloud_commit: "e".repeat(40), plan_commit: "f".repeat(40), source_db: "ROASTPILOT_DEV", target_db: "_RECOVERY$01",
    capture: reconciliation.capture, manifest: reconciliation.manifest, attempt: reconciliation.attempt,
    session: ref(905), transaction: ref(906), owner_role: "SYNTHETIC_OWNER",
  };
  const preflightBytes = preflightRecord(preflight);
  const expectation: TargetSupplementExpected = {
    preflight, reconciliation, baselineDigest: hash(derived.bytes), preflightDigest: hash(preflightBytes),
    phase, session: ref(907), transaction: phase === "post_restore" ? config.postTransaction ?? null : ref(908),
  };
  const values = observedValues(phase === "pre_put" || config.empty === true);
  const { stage, coordination, quality, profiles, presence, orphans, stale_ip_hashes } = values;
  const observations = phase === "pre_commit" ? { stage, coordination, quality }
    : phase === "post_restore" ? { stage, profiles, presence, orphans, stale_ip_hashes, quality } : { stage };
  const record = {
    evidence: "roastpilot/c9-c4/restore-target-supplement", version: 1, phase, attempt: preflight.attempt,
    target_db: preflight.target_db, baseline: expectation.baselineDigest, preflight: expectation.preflightDigest,
    session: expectation.session, transaction: expectation.transaction, observations,
  };
  const inputs: TargetSupplementInputs = { ...upstream, preflight: preflightBytes, baseline: derived.bytes, supplement: checkpoint(record) };
  return { expectation, inputs, record, values };
}
type Sample = ReturnType<typeof sample>;
const verify = (f: Sample, expectation = f.expectation) =>
  verifyTargetSupplement({ ...f.inputs, supplement: checkpoint(f.record) }, expectation);

it("matches each complete checkpoint and retains null and non-null post-restore transactions", () => {
  for (const phase of phases) {
    const f = sample(phase);
    expect(verifyTargetSupplement(f.inputs, f.expectation)).toEqual(matched(f.inputs.supplement));
  }
  const f = sample("post_restore", { postTransaction: ref(930) });
  expect(verify(f)).toEqual(matched(f.inputs.supplement));
  const empty = sample("post_put", { empty: true });
  expect(verify(empty)).toEqual(matched(empty.inputs.supplement));
});

for (const [guard, property, value] of [
  ["S01", "run_key", "synthetic-key-A\n"], ["S02", "name", "/output/synthetic.json"], ["S03", "bytes", 0],
] as const) {
  it(guard + " checks the specified witness", () => {
    const f = sample();
    Object.assign(f.values.stage.value!.entries[0], { [property]: value });
    expect(verify(f)).toEqual(rejected("schema"));
  });
}
it("preserves byte-for-byte case and nested name without normalising invalid run keys", () => {
  for (const run_key of ["synthetic-key-A\r\n", "synthetic-key-A/", "synthetic--A", "x".repeat(65), "synthetic-key-Å"]) {
    const f = sample();
    f.values.stage.value!.entries[0].run_key = run_key;
    expect(verify(f)).toEqual(rejected("schema"));
  }
  const f = sample();
  f.values.stage.value!.entries[0].name = "output/Synthetic.json";
  expect(verify(f)).toEqual(rejected("stage_unexpected"));
});

it("S04 checks the specified witness", () => {
  const f = sample("post_restore");
  f.values.presence.value!.rows[0].present = "100000\n";
  expect(verify(f)).toEqual(rejected("schema"));
});
it("S05 checks the specified witness", () => {
  const f = sample("post_restore");
  f.values.profiles.value!.additional_variant_scope = "unlisted";
  expect(verify(f)).toEqual(rejected("schema"));
});
it("S06 checks the specified witness", () => {
  const f = sample("post_put");
  f.record.transaction = null;
  expect(verify(f, { ...f.expectation, transaction: null })).toEqual(rejected("schema"));
});
it("S07 checks the specified witness", () => {
  const f = sample();
  f.values.stage.value!.reported_rows = 2;
  expect(verify(f)).toEqual(rejected("stage_count_mismatch"));
});
it("S08 checks the specified witness", () => {
  const f = sample();
  f.values.stage.value = { reported_rows: 2, entries: [artifact(), artifact()] };
  expect(verify(f)).toEqual(rejected("stage_duplicate"));
});
it("S09 checks the specified witness", () => {
  const f = sample();
  f.values.stage.value = { reported_rows: 2, entries: [artifact(), { ...artifact(), run_key: "synthetic-key-B" }] };
  expect(verify(f)).toEqual(rejected("stage_tombstoned"));
  f.values.stage.value.entries[1].run_key = "synthetic-key-B-neighbour";
  expect(verify(f)).toEqual(rejected("stage_unexpected"));
});
it("S10 checks the specified witness", () => {
  const f = sample("pre_put");
  f.values.stage.value = { reported_rows: 1, entries: [artifact()] };
  expect(verify(f)).toEqual(rejected("stage_unexpected"));
});
it("S11 checks the specified witness", () => {
  const f = sample();
  f.values.stage.value = { reported_rows: 0, entries: [] };
  expect(verify(f)).toEqual(rejected("stage_missing"));
});
for (const [guard, property, value] of [["S12", "bytes", 11], ["S13", "sha256", ref(601)]] as const) {
  it(guard + " checks the specified witness", () => {
    const f = sample();
    Object.assign(f.values.stage.value!.entries[0], { [property]: value });
    expect(verify(f)).toEqual(rejected("stage_facts_mismatch"));
  });
}
for (const [guard, property] of [["S14", "roast_telemetry"], ["S15", "roast_artifacts"], ["S16", "tasting_reviews"]] as const) {
  it(guard + " checks the specified witness", () => {
    const f = sample("post_restore");
    f.values.orphans.value![property] = 1;
    expect(verify(f)).toEqual(rejected("orphans_nonzero"));
  });
}
for (const [guard, property, reason] of [
  ["S17", "stale_ip_hashes", "stale_ip_hashes_nonzero"], ["S18", "quality", "quality_nonzero"],
] as const) {
  it(guard + " checks the specified witness", () => {
    const f = sample("post_restore");
    f.values[property].value = 1;
    expect(verify(f)).toEqual(rejected(reason));
  });
}
for (const [guard, index, property] of [
  ["S19", 0, "null_count"], ["S20", 0, "wrong_type_count"], ["S21", 1, "wrong_type_count"], ["S22", 2, "wrong_type_count"],
] as const) {
  it(guard + " checks the specified witness", () => {
    const f = sample("post_restore");
    f.values.profiles.value!.profiles[index][property] = 1;
    expect(verify(f)).toEqual(rejected("profile_nonzero"));
  });
}
it("S23 checks the specified witness", () => {
  const f = sample("post_restore");
  f.values.profiles.value!.profiles[0].paths[0].count = 0;
  expect(verify(f)).toEqual(rejected("profile_mismatch"));
});
it("compares every independent profile field and preserves tuple order", () => {
  for (const index of [0, 1, 2]) {
    for (const field of ["output_rows", "rows_covered", "null_count"] as const) {
      if (index === 0 && field === "null_count") continue;
      const f = sample("post_restore");
      f.values.profiles.value!.profiles[index][field]++;
      expect(verify(f)).toEqual(rejected("profile_mismatch"));
    }
  }
  for (let index = 0; index < 6; index++) {
    const f = sample("post_restore");
    f.values.profiles.value!.profiles[0].paths[index].count++;
    expect(verify(f)).toEqual(rejected("profile_mismatch"));
  }
  const f = sample("post_restore");
  f.values.profiles.value!.profiles[0].paths.reverse();
  expect(verify(f)).toEqual(rejected("schema"));
  const swapped = sample("post_restore");
  swapped.values.profiles.value!.profiles.reverse();
  expect(verify(swapped)).toEqual(rejected("schema"));
  const table = sample("post_restore");
  table.values.profiles.value!.profiles[1].table = "cloud_roasts";
  expect(verify(table)).toEqual(rejected("schema"));
});
it("S24 checks the specified witness", () => {
  const f = sample("post_restore", { typeConflict: true });
  expect(verify(f)).toEqual(pending("profile_zero_conflict"));
  Object.assign(f.values.profiles, { status: "unobserved", value: null });
  expect(verify(f)).toEqual(pending("profile_zero_conflict"));
});
for (const [guard, scope] of [["S25", "present"], ["S26", "unverified"]] as const) {
  it(guard + " checks the specified witness", () => {
    const f = sample("post_restore");
    f.values.profiles.value!.additional_variant_scope = scope;
    expect(verify(f)).toEqual(pending("variant_scope_incomplete"));
  });
}
it("S27 checks the specified witness", () => {
  const f = sample("post_restore");
  f.values.presence.value!.rows[1].row = f.values.presence.value!.rows[0].row;
  expect(verify(f)).toEqual(rejected("presence_duplicate"));
});
for (const [guard, alter] of [
  ["S28", (f: Sample) => f.values.presence.value!.rows.pop()],
  ["S29", (f: Sample) => f.values.presence.value!.rows.push({ row: frame("X"), present: "000000" })],
  ["S30", (f: Sample) => { f.values.presence.value!.rows[0].present = "000000"; }],
] as const) {
  it(guard + " checks the specified witness", () => {
    const f = sample("post_restore");
    alter(f);
    expect(verify(f)).toEqual(rejected("presence_mismatch"));
  });
}

for (const [guard, key, value] of [
  ["S31", "sourceDb", "ROASTPILOT"], ["S32", "capture", ref(950)], ["S33", "manifest", ref(951)], ["S34", "attempt", ref(952)],
] as const) {
  it(guard + " checks the specified witness", () => {
    const f = sample();
    expect(verify(f, { ...f.expectation, reconciliation: { ...f.expectation.reconciliation, [key]: value } }))
      .toEqual(rejected("independent_binding_mismatch"));
  });
}
it("S35 checks the specified witness", () => {
  const f = sample();
  expect(verifyTargetSupplement({ ...f.inputs, preflight: preflightRecord(f.expectation.preflight, 1) }, f.expectation))
    .toEqual(rejected("nonempty_stage"));
});
it("preserves same-name preflight pending before its digest check", () => {
  const f = sample(), preflight = { ...f.expectation.preflight, target_db: f.expectation.preflight.source_db };
  expect(verifyTargetSupplement({ ...f.inputs, preflight: preflightRecord(preflight) }, { ...f.expectation, preflight }))
    .toEqual(pending("same_name_authority"));
});
it("S36 checks the specified witness", () => {
  const f = sample();
  f.record.preflight = ref(951);
  expect(verify(f, { ...f.expectation, preflightDigest: f.record.preflight })).toEqual(rejected("preflight_digest_mismatch"));
});
it("S37 checks the specified witness", () => {
  const f = sample();
  expect(verifyTargetSupplement({ ...f.inputs, capture: Uint8Array.of(0) }, f.expectation))
    .toEqual(rejected("capture_unverified"));
});
it("S38 checks the specified witness", () => {
  const f = sample(), original = source();
  original.g.stage_files.push({ ...artifact(), name: "unmatched.json" });
  const graph = canonical(original.g);
  expect(verifyTargetSupplement({ ...f.inputs, graph }, { ...f.expectation, reconciliation: expected(original) }))
    .toEqual(pending("unmatched_stage_file"));
});
it("S39 checks the specified witness", () => {
  const f = sample();
  const derive = vi.spyOn(producer, "deriveBaseline").mockReturnValue({ verdict: { verdict: "baseline_derived", baseline: f.record.baseline } });
  try { expect(verify(f)).toEqual(rejected("baseline_invalid")); } finally { derive.mockRestore(); }
});
it("S40 checks the specified witness", () => {
  const f = sample();
  const altered = f.inputs.baseline.slice();
  altered[0] = 0;
  f.record.baseline = hash(altered);
  // Supply independently verified producer bytes separately from the digest of changed bytes.
  expect(verify(f, { ...f.expectation, baselineDigest: f.record.baseline })).toEqual(rejected("baseline_digest_mismatch"));
  expect(verifyTargetSupplement({ ...f.inputs, baseline: altered, supplement: checkpoint(f.record) }, { ...f.expectation, baselineDigest: f.record.baseline }))
    .toEqual(rejected("baseline_digest_mismatch"));
});
it("S41 checks the specified witness", () => {
  const f = sample();
  const baseline = Uint8Array.from([...f.inputs.baseline, 10]);
  expect(verifyTargetSupplement({ ...f.inputs, baseline }, f.expectation)).toEqual(rejected("baseline_bytes_mismatch"));
});
it("S42 checks the specified witness", () => {
  const f = sample();
  const baseline = f.inputs.baseline.slice();
  baseline[0] = 0;
  expect(verifyTargetSupplement({ ...f.inputs, baseline }, f.expectation)).toEqual(rejected("baseline_bytes_mismatch"));
});
it("S43 checks the specified witness", () => {
  const f = sample("pre_put");
  const baseline = encode({ evidence: "roastpilot/c9-c4/restore-baseline", version: 1 });
  const baselineDigest = hash(baseline);
  const derive = vi.spyOn(producer, "deriveBaseline").mockReturnValue({ verdict: { verdict: "baseline_derived", baseline: baselineDigest }, bytes: baseline });
  try {
    expect(verifyTargetSupplement({ ...f.inputs, baseline }, { ...f.expectation, baselineDigest })).toEqual(rejected("baseline_invalid"));
  } finally { derive.mockRestore(); }
});

it("S44 checks the specified witness", () => {
  const f = sample();
  const supplement = checkpoint({ ...f.record, stage_scope: "synthetic" });
  expect(verifyTargetSupplement({ ...f.inputs, supplement }, f.expectation)).toEqual(rejected("schema"));
});
it("S45 checks the specified witness", () => {
  const f = sample();
  const supplement = Uint8Array.from([...f.inputs.supplement, 10]);
  expect(verifyTargetSupplement({ ...f.inputs, supplement }, f.expectation)).toEqual(rejected("not_canonical"));
});
it("S46 checks the specified witness", () => {
  const f = sample();
  const { version, ...rest } = f.record;
  const supplement = checkpoint({ version, ...rest });
  expect(verifyTargetSupplement({ ...f.inputs, supplement }, f.expectation)).toEqual(rejected("not_canonical"));
});
it("rejects malformed UTF-8, missing fields and fields admitted only in a different phase", () => {
  const f = sample();
  const { presence, ...unused } = f.values;
  expect(verifyTargetSupplement({ ...f.inputs, supplement: Uint8Array.of(0xff) }, f.expectation)).toEqual(rejected("schema"));
  for (const observations of [{}, { stage: f.values.stage, presence }, { ...unused, presence }]) {
    const supplement = checkpoint({ ...f.record, observations });
    expect(verifyTargetSupplement({ ...f.inputs, supplement }, f.expectation)).toEqual(rejected("schema"));
  }
  const noScope = sample("post_restore");
  const profiles = noScope.values.profiles.value!.profiles;
  const supplement = checkpoint({ ...noScope.record, observations: { ...noScope.record.observations, profiles: observed(923, { profiles }) } });
  expect(verifyTargetSupplement({ ...noScope.inputs, supplement }, noScope.expectation)).toEqual(rejected("schema"));
});
it("S47 checks the specified witness", () => {
  const f = sample();
  expect(verify(f, { ...f.expectation, phase: "pre_put" })).toEqual(rejected("phase_binding_mismatch"));
});
for (const [guard, property, value] of [
  ["S48", "attempt", ref(951)], ["S49", "target_db", "_OTHER"], ["S50", "baseline", ref(953)],
  ["S51", "preflight", ref(954)], ["S52", "session", ref(955)], ["S53", "transaction", ref(956)],
] as const) {
  it(guard + " checks the specified witness", () => {
    const f = sample();
    Object.assign(f.record, { [property]: value });
    expect(verify(f)).toEqual(rejected("phase_binding_mismatch"));
  });
}
it("requires null-safe independent post-restore transaction equality in both directions", () => {
  const absent = sample("post_restore");
  expect(verify(absent, { ...absent.expectation, transaction: ref(999) })).toEqual(rejected("phase_binding_mismatch"));
  const present = sample("post_restore", { postTransaction: ref(999) });
  expect(verify(present, { ...present.expectation, transaction: null })).toEqual(rejected("phase_binding_mismatch"));
});
it("S54 checks the specified witness", () => {
  const f = sample("post_restore");
  f.values.quality.query = f.values.stage.query;
  expect(verify(f)).toEqual(rejected("observation_binding"));
});
it("S55 checks the specified witness", () => {
  const f = sample();
  f.values.stage.value = null;
  expect(verify(f)).toEqual(rejected("observation_contradiction"));
});
it("S56 checks the specified witness", () => {
  const f = sample();
  f.values.stage.status = "indeterminate";
  expect(verify(f)).toEqual(rejected("observation_contradiction"));
});
it("S57 checks the specified witness", () => {
  const f = sample("pre_put");
  expect(verify(f)).toEqual(matched(f.inputs.supplement));
});
it("S58 checks the specified witness", () => {
  const f = sample("pre_commit");
  f.values.quality.value = 1;
  expect(verify(f)).toEqual(rejected("quality_nonzero"));
});
it("S59 checks the specified witness", () => {
  const f = sample("pre_commit");
  f.values.coordination.value!.push({ ...f.values.coordination.value![0] });
  expect(verify(f)).toEqual(rejected("coordination_invalid"));
  f.values.coordination.value = [];
  expect(verify(f)).toEqual(rejected("coordination_invalid"));
});
it("S60 checks the specified witness", () => {
  const f = sample("pre_commit");
  f.values.coordination.value![0].lock_name = "synthetic_other";
  expect(verify(f)).toEqual(rejected("coordination_invalid"));
});
it("S61 checks the specified witness", () => {
  const f = sample("pre_commit");
  f.values.coordination.value![0].write_seq = 9;
  expect(verify(f)).toEqual(rejected("coordination_below_floor"));
});
it("accepts sequence equality and sequence above the independently derived floor", () => {
  const f = sample("pre_commit");
  expect(verify(f)).toEqual(matched(f.inputs.supplement));
  f.values.coordination.value![0].write_seq = Number.MAX_SAFE_INTEGER;
  expect(verify(f)).toEqual(matched(checkpoint(f.record)));
});
it("S62 checks the specified witness", () => {
  const f = sample("post_restore");
  f.values.profiles.value!.additional_variant_scope = "present";
  expect(verify(f)).toEqual(pending("variant_scope_incomplete"));
});
it("S63 checks the specified witness", () => {
  for (const status of ["unobserved", "failed", "indeterminate"]) {
    const f = sample();
    Object.assign(f.values.stage, { status, value: null });
    expect(verify(f)).toEqual(pending("observation_incomplete"));
  }
});
it("S64 checks the specified witness", () => {
  const f = sample("post_restore");
  Object.assign(f.values.stage, { status: "failed", value: null });
  f.values.presence.value!.rows.pop();
  expect(verify(f)).toEqual(rejected("presence_mismatch"));
});

it("preserves known failures across profile conflicts and unavailable peers in phase order", () => {
  const f = sample("post_restore", { typeConflict: true });
  f.values.profiles.value!.additional_variant_scope = "unverified";
  expect(verify(f)).toEqual(pending("profile_zero_conflict"));
  f.values.presence.value!.rows[0].present = "000000";
  expect(verify(f)).toEqual(rejected("presence_mismatch"));
  f.values.profiles.value!.profiles[0].rows_covered++;
  expect(verify(f)).toEqual(rejected("profile_mismatch"));
  f.values.profiles.value!.profiles[1].wrong_type_count++;
  expect(verify(f)).toEqual(rejected("profile_nonzero"));
  f.values.quality.value = 1;
  expect(verify(f)).toEqual(rejected("quality_nonzero"));
  f.values.stale_ip_hashes.value = 1;
  expect(verify(f)).toEqual(rejected("stale_ip_hashes_nonzero"));
  f.values.orphans.value!.roast_artifacts = 1;
  expect(verify(f)).toEqual(rejected("orphans_nonzero"));
  f.values.stage.value!.reported_rows++;
  expect(verify(f)).toEqual(rejected("stage_count_mismatch"));
  const g = sample("pre_commit");
  Object.assign(g.values.coordination, { status: "unobserved", value: null });
  expect(verify(g)).toEqual(pending("observation_incomplete"));
  g.values.quality.value = 1;
  expect(verify(g)).toEqual(rejected("quality_nonzero"));
});

it("keeps unobserved post-restore profile and presence observations incomplete", () => {
  const missingProfile = sample("post_restore");
  Object.assign(missingProfile.values.profiles, { status: "failed", value: null });
  expect(verify(missingProfile)).toEqual(pending("observation_incomplete"));
  const missingPresence = sample("post_restore");
  Object.assign(missingPresence.values.presence, { status: "unobserved", value: null });
  expect(verify(missingPresence)).toEqual(pending("observation_incomplete"));
});

function pinnedCanonicalCollections() {
  const f = sample("post_restore", { unicodeArtifacts: true });
  f.values.stage.value = { reported_rows: 2, entries: unicodeFiles() };
  f.values.presence.value = { rows: [
    { row: "5ac2fb88ce4b1e741a5b66c09c559d3f5798c69b195b90e9e6e4ce1addccbb85", present: "000000" },
    { row: "5f87bb7703b00cc8b1d66314fea7ac9313eb5931f9787cbb11e8348895cd835d", present: "100000" },
  ] };
  return f;
}

const verifyRaw = (f: Sample, supplement: Uint8Array = encode(f.record)) =>
  verifyTargetSupplement({ ...f.inputs, supplement }, f.expectation);

it("accepts explicitly ordered UTF-16 file names and both retained presence rows", () => {
  const f = pinnedCanonicalCollections();
  const bytes = encode(f.record);
  expect(verifyRaw(f, bytes)).toEqual(matched(bytes));
});

it("rejects reversed stage files and presence rows independently without re-sorting the record", () => {
  const f = pinnedCanonicalCollections();
  f.values.stage.value!.entries.reverse();
  expect(verifyRaw(f)).toEqual(rejected("not_canonical"));
  f.values.stage.value!.entries.reverse();
  f.values.presence.value!.rows.reverse();
  expect(verifyRaw(f)).toEqual(rejected("not_canonical"));
});

it("rejects reordered nested keys and otherwise equivalent noncompact JSON", () => {
  const f = pinnedCanonicalCollections();
  const { bytes, ...file } = f.values.stage.value!.entries[0];
  f.values.stage.value!.entries[0] = { bytes, ...file };
  expect(verifyRaw(f)).toEqual(rejected("not_canonical"));

  const independent = pinnedCanonicalCollections();
  const noncompact = new TextEncoder().encode(JSON.stringify(independent.record, null, 2) + "\n");
  expect(verifyRaw(independent, noncompact)).toEqual(rejected("not_canonical"));
});

it("rejects negative, fractional, string, and unsafe observation scalars", () => {
  const negative = sample("post_put");
  negative.values.stage.value!.reported_rows = -1;
  expect(verify(negative)).toEqual(rejected("schema"));

  const fractional = sample("post_put");
  fractional.values.stage.value!.entries[0].bytes = 1.25;
  expect(verify(fractional)).toEqual(rejected("schema"));

  const stringValue = sample("pre_commit");
  Object.assign(stringValue.values.quality, { value: "0" });
  expect(verify(stringValue)).toEqual(rejected("schema"));

  const unsafe = sample("pre_commit");
  unsafe.values.coordination.value![0].write_seq = Number.MAX_SAFE_INTEGER + 1;
  expect(verify(unsafe)).toEqual(rejected("schema"));
});

it("checks observation contradiction before a known stage count mismatch", () => {
  const f = sample("post_restore");
  f.values.stage.value!.reported_rows++;
  f.values.presence.value = null;
  expect(verify(f)).toEqual(rejected("observation_contradiction"));
  f.values.presence.status = "unobserved";
  expect(verify(f)).toEqual(rejected("stage_count_mismatch"));
});

it("checks nonzero data quality before a below-floor coordination row", () => {
  const f = sample("pre_commit");
  f.values.quality.value = 1;
  f.values.coordination.value![0].write_seq = 9;
  expect(verify(f)).toEqual(rejected("quality_nonzero"));
  f.values.quality.value = 0;
  expect(verify(f)).toEqual(rejected("coordination_below_floor"));
});

it("S65 checks the specified witness", () => {
  const f = sample();
  const file = { ...artifact(), run_key: "synthetic-key-B" };
  f.values.stage.value = { reported_rows: 2, entries: [artifact(), file] };
  expect(verify(f)).toEqual(rejected("stage_tombstoned"));

  file.run_key = "synthetic-key-B-neighbour";
  expect(verify(f)).toEqual(rejected("stage_unexpected"));
});
