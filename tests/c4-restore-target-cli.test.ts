import * as producer from "../scripts/c4/restore-baseline.mts";
import { reconcile } from "../scripts/c4/restore-reconciliation.mts";
import { type ContinuityPhase, type TargetContinuityExpected, type TargetContinuityInputs } from "../scripts/c4/restore-target-continuity.mts";
import type { TargetPreflightExpected } from "../scripts/c4/restore-target-preflight.mts";
import { canonical, captureBytes, rebind, encode, expected, fixture, hash, manifest, ref } from "./c4-restore-fixture";
const phases = ["preflight", "pre_put", "post_put", "pre_commit", "post_restore"] as const;
const observed = <T>(query: number, value: T): {
    query: string;
    status: string;
    value: T | null;
} => ({ query: ref(query), status: "observed", value });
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
            f.g.roasts.push(r);
            f.g.telemetry.push({ ...f.g.telemetry[2], roast_id: id });
            f.g.reviews.push({ roast_id: id, score: 3 });
            const revisions = f.g.revisions.filter(r => r.cloud_roast_id === "C").map(r => ({ ...r, cloud_roast_id: id }));
            f.g.revisions.push(...revisions);
            f.p.revisions!.push(...structuredClone(revisions));
            f.u.presence.rows.push({ row: frame(id), present: "100100" });
        }
        for (const i of [0, 1, 3]) {
            f.u.counts[i].rows = 5;
            f.u.exports[i].files[0].rows = 5;
        }
        f.u.counts[7].rows = 15;
        f.u.exports[7].files[0].rows = 15;
        f.u.profiles[0].rows_covered = f.u.profiles[1].rows_covered = 5;
    }
    for (const row of f.g.roasts.filter(x => x.id !== "B")) {
        for (const i of [0, 3])
            Object.assign(row.paths[i], { state: "string", text: i === 0 ? "1970-01-01T00:00:00Z" : "1970-01-01T00:00:01Z" });
        f.g.telemetry.find(t => t.roast_id === row.id)!.bean_temp_c = temps[["A", "C", "D", "E"].indexOf(row.id)];
    }
    f.u.profiles[0].paths[0].count = f.u.profiles[0].paths[3].count = mode === "four" ? 4 : 2;
    for (const item of f.u.presence.rows)
        if (item.present !== "010000")
            item.present = "100100";
    if (mode === "anchors") {
        for (const r of f.g.roasts.filter(r => r.id !== "B")) {
            const values = ["1970-01-01T00:00:00Z", "1970-01-01T00:00:00.001Z", "1970-01-01T00:00:01.2345Z", "1970-01-01T00:00:02Z", "25", "600"];
            r.paths.forEach((p, i) => Object.assign(p, { state: i < 4 ? "string" : "number", text: values[i] }));
        }
        f.u.profiles[0].paths.forEach((p, i) => {
            p.count = i === 1 ? 3 : 2;
        });
        f.u.presence.rows.forEach(p => {
            if (p.present !== "010000")
                p.present = "111111";
        });
        f.g.reviews.push({ roast_id: "A", score: 5 });
        f.u.counts[3].rows = 4;
        f.u.exports[3].files[0].rows = 4;
    }
    if (mode === "decimal") {
        for (const r of f.g.roasts.filter(r => r.id !== "B"))
            for (const i of [4, 5])
                Object.assign(r.paths[i], { state: "number", text: r.id === "A" ? "0.1" : "0.2" });
        for (const i of [4, 5])
            f.u.profiles[0].paths[i].count = 2;
        for (const p of f.u.presence.rows)
            if (p.present !== "010000")
                p.present = "100111";
    }
    if (mode === "partial")
        f.g.roasts[0].contributed_to_learning = false;
    if (mode === "heterogeneous") {
        const a = f.g.roasts[0], c = f.g.roasts[2];
        Object.assign(a.paths[1], { state: "string", text: "1970-01-01T00:00:00.001Z" });
        Object.assign(a.paths[2], { state: "string", text: "1970-01-01T00:00:01Z" });
        Object.assign(a.paths[3], { state: "absent", text: null });
        Object.assign(a.paths[4], { state: "number", text: "0.1" });
        Object.assign(c.paths[5], { state: "number", text: "0.2" });
        f.u.profiles[0].paths.forEach((p, i) => {
            p.count = [2, 2, 1, 1, 1, 1][i];
        });
        f.u.presence.rows.forEach(p => {
            if (p.row === frame("A"))
                p.present = "111010";
            if (p.row === frame("C"))
                p.present = "100101";
        });
    }
    if (mode === "empty")
        for (const r of f.g.roasts)
            r.bean_origin = null as unknown as string;
    if (mode === "split") {
        f.g.roasts[0].bean_origin = '"|x';
        f.g.roasts[2].bean_origin = "0|x";
    }
    if (mode === "withdrawn")
        for (const r of f.g.roasts)
            r.contributed_to_learning = false;
    f.u.presence.rows.sort((a, b) => a.row < b.row ? -1 : 1);
    rebind(f);
    for (const artifact of f.g.artifacts) {
        const parent = f.g.roasts.find(r => r.id === artifact.roast_id)!;
        artifact.stage_path = "@app.roast_artifacts/" + parent.idempotency_key + "/synthetic.json";
    }
    for (const file of f.g.stage_files)
        file.run_key = "synthetic-key-" + file.run_key;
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
    if (derived.verdict.verdict !== "baseline_derived" || !derived.bytes)
        throw Error("synthetic fixture must derive: " + JSON.stringify(derived.verdict));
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
            for (const i of [0, 3])
                v.profiles.value!.profiles[0].paths[i].count = 4;
            v.presence.value!.rows.push(...["D", "E"].map(id => ({ row: frame(id), present: "100100" })));
        }
        if (mode === "anchors") {
            v.profiles.value!.profiles[0].paths.forEach(p => {
                p.count = 2;
            });
            v.presence.value!.rows.forEach(p => {
                p.present = "111111";
            });
        }
        if (mode === "decimal") {
            for (const i of [4, 5])
                v.profiles.value!.profiles[0].paths[i].count = 2;
            for (const p of v.presence.value!.rows)
                p.present = "100111";
        }
        if (mode === "heterogeneous") {
            v.profiles.value!.profiles[0].paths.forEach((p, i) => {
                p.count = [2, 1, 1, 1, 1, 1][i];
            });
            v.presence.value!.rows.forEach(p => {
                p.present = p.row === frame("A") ? "111010" : "100101";
            });
        }
        const selected = phase === "pre_commit" ? { stage: v.stage, coordination: v.coordination, quality: v.quality }
            : phase === "post_restore" ? { stage: v.stage, profiles: v.profiles, presence: v.presence, orphans: v.orphans, stale_ip_hashes: v.stale_ip_hashes, quality: v.quality }
                : { stage: v.stage };
        Object.values(selected).forEach((entry, n) => {
            entry.query = ref(3000 + i * 100 + n);
        });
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
type PreRecord = {
    observations: {
        context: {
            query: string;
            status: string;
            value: {
                database: string;
                schema: string;
                owner_role: string;
            } | null;
        };
        table_counts: {
            query: string;
            status: string;
            value: {
                cloud_roasts: number;
            } | null;
        };
        coordination: {
            query: string;
            status: string;
            value: {
                lock_name: string;
                write_seq: number;
            }[] | null;
        };
        stage: {
            query: string;
            status: string;
            value: number | null;
        };
    };
};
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
import { describe, it, expect, vi } from "vitest";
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
import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { emit, main, run, type Reader } from '../scripts/c4/restore-target-cli.mts';
function disk(last: ContinuityPhase = 'post_restore', tx: string | null = null, session = ref(9900)) {
    const f = sample(last, tx, undefined, session), n = numericCase(f), bytes = producer.baselineBytes(n.record);
    const root = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), 'restore-cli-')));
    const evidence = join(root, 'evidence'), protectedDir = join(root, 'protected');
    fs.mkdirSync(evidence, { mode: 0o700 });
    fs.mkdirSync(protectedDir, { mode: 0o700 });
    const pins = { version: 1, continuity: f.expectation, numeric: last === 'post_restore' ? { numericDigest: hash(bytes), query: n.record.observations.reference_summaries.query } : null };
    const pinPath = join(protectedDir, 'pins.json');
    const save = (path: string, data: Uint8Array | string) => fs.writeFileSync(path, data, { mode: 0o600 });
    save(pinPath, JSON.stringify(pins) + '\n');
    for (const [key, value] of Object.entries(f.inputs))
        if (key !== 'observations')
            save(join(evidence, key === 'manifest' ? 'manifest.bin' : key + '.json'), value as Uint8Array);
    f.inputs.observations.forEach((slot, i) => {
        for (const key of ['state', 'supplement'] as const)
            if (slot[key] !== null)
                save(join(evidence, phases[i] + '.' + key + '.json'), slot[key]!);
    });
    if (last === 'post_restore')
        save(join(evidence, 'numeric.json'), bytes);
    const args = ['--pins', pinPath, '--evidence', evidence];
    return { f, n, pins, root, evidence, pinPath, args, save, bytes, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}
const result = (args: string[], io?: Reader) => JSON.parse(run(args, io).line);
describe('protected restore CLI', () => {
    it.each(phases)('preserves real verifier prefix %s', phase => {
        const d = disk(phase);
        try {
            const expectedResult = verifyTargetNumeric(d.f.inputs, d.f.expectation, phase === 'post_restore' ? d.bytes : null, d.pins.numeric);
            expect(result(d.args)).toEqual(expectedResult);
            expect(run(d.args).code).toBe(phase === 'post_restore' ? 0 : 1);
        }
        finally {
            d.cleanup();
        }
    });
    it.each([null, ref(9901)])('supports transaction %s and same read session', tx => {
        const d = disk('post_restore', tx, ref(905));
        try {
            expect(run(d.args).code).toBe(0);
        }
        finally {
            d.cleanup();
        }
    });
    it('actual Node entry emits only fixed JSON and no warnings', () => {
        const d = disk();
        try {
            const p = spawnSync(process.execPath, [resolve('scripts/c4/restore-target-cli.mts'), ...d.args], { encoding: 'utf8' });
            expect(p.status).toBe(0);
            expect(p.stderr).toBe('');
            expect(p.stdout).toBe(run(d.args).line);
        }
        finally {
            d.cleanup();
        }
    });
    it('usage has exit two and redacts sentinels', () => {
        expect(run(['SECRET']).code).toBe(2);
        expect(run(['SECRET']).line).not.toContain('SECRET');
    });
    it('missing final numeric preserves numeric_missing', () => {
        const d = disk();
        try {
            fs.unlinkSync(join(d.evidence, 'numeric.json'));
            expect(result(d.args).reason).toBe('numeric_missing');
        }
        finally {
            d.cleanup();
        }
    });
    it.each(['preflight', 'pre_put', 'post_put', 'pre_commit'] as const)('earlier numeric claims cannot enable rollback %s', phase => {
        const d = disk(phase);
        try {
            d.save(join(d.evidence, 'numeric.json'), d.bytes);
            expect(result(d.args).responsibility).toBe('isolate_target');
            expect(run(d.args).code).toBe(1);
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects every missing observation and extra file', () => {
        const d = disk();
        try {
            for (const name of fs.readdirSync(d.evidence).filter(n => n !== 'numeric.json')) {
                const path = join(d.evidence, name), b = fs.readFileSync(path);
                fs.unlinkSync(path);
                expect(result(d.args).reason).toBe('invalid_inventory');
                d.save(path, b);
            }
            d.save(join(d.evidence, 'SECRET'), 'x');
            expect(result(d.args).reason).toBe('invalid_inventory');
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects malformed protected evidence at every position', () => {
        const d = disk();
        try {
            for (const name of fs.readdirSync(d.evidence)) {
                const path = join(d.evidence, name), b = fs.readFileSync(path);
                d.save(path, 'SECRET');
                expect(run(d.args).code).toBe(1);
                expect(run(d.args).line).not.toContain('SECRET');
                d.save(path, b);
            }
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects omitted duplicate and reordered pin keys at every level', () => {
        const d = disk();
        try {
            const original = JSON.stringify(d.pins) + '\n';
            const objects = [d.pins, d.pins.continuity, d.pins.continuity.preflight, d.pins.continuity.reconciliation, d.pins.numeric!];
            for (const obj of objects) {
                for (const key of Object.keys(obj)) {
                    const target = JSON.stringify(obj), value = (obj as unknown as Record<string, unknown>)[key], entry = JSON.stringify(key) + ':' + JSON.stringify(value);
                    const omitted = { ...obj } as Record<string, unknown>;
                    delete omitted[key];
                    for (const replacement of [JSON.stringify(omitted), target.replace(entry, entry + ',' + entry), JSON.stringify(Object.fromEntries(Object.entries(obj).reverse()))]) {
                        d.save(d.pinPath, original.replace(target, replacement));
                        expect(result(d.args).reason).toBe('invalid_pins');
                    }
                }
            }
        }
        finally {
            d.cleanup();
        }
    });
    it.each(['utf8', 'empty', 'over', 'mode', 'symlink', 'hardlink', 'directory', 'alias'] as const)('rejects unsafe pins %s', kind => {
        const d = disk();
        try {
            if (kind === 'utf8')
                d.save(d.pinPath, Buffer.from([255]));
            if (kind === 'empty')
                d.save(d.pinPath, '');
            if (kind === 'over')
                d.save(d.pinPath, Buffer.alloc(65537));
            if (kind === 'mode')
                fs.chmodSync(d.pinPath, 0o644);
            if (kind === 'symlink') {
                fs.renameSync(d.pinPath, d.pinPath + '.real');
                fs.symlinkSync(d.pinPath + '.real', d.pinPath);
            }
            if (kind === 'hardlink')
                fs.linkSync(d.pinPath, d.pinPath + '.link');
            if (kind === 'directory') {
                fs.unlinkSync(d.pinPath);
                fs.mkdirSync(d.pinPath);
            }
            if (kind === 'alias')
                d.args[1] = d.pinPath.replace('/pins.json', '/../protected/pins.json');
            expect(run(d.args).code).toBe(1);
            expect(result(d.args)).toEqual(boundaryResult(kind === 'over' || kind === 'empty' ? 'input_limit' : kind === 'utf8' ? 'invalid_pins' : 'unsafe_input'));
        }
        finally {
            d.cleanup();
        }
    });
    it.each(['read', 'close', 'enumeration', 'descriptor', 'eof', 'inventory'] as const)('fails closed on injected %s fault', kind => {
        const d = disk();
        try {
            let opens = 0;
            const io: Reader = { ...fs, readSync: ((...a: Parameters<typeof fs.readSync>) => {
                    if (kind === 'read')
                        throw Error('SECRET');
                    if (kind === 'eof')
                        return 0;
                    return fs.readSync(...a);
                }) as typeof fs.readSync, closeSync: fd => {
                    fs.closeSync(fd);
                    if (kind === 'close')
                        throw Error('SECRET');
                }, opendirSync: (...a: Parameters<typeof fs.opendirSync>) => {
                    if (kind === 'enumeration')
                        throw Error('SECRET');
                    if (kind === 'inventory' && ++opens === 2)
                        d.save(join(d.evidence, 'extra'), 'x');
                    return fs.opendirSync(...a);
                }, fstatSync: ((...a: Parameters<typeof fs.fstatSync>) => {
                    const s = fs.fstatSync(...a);
                    return kind === 'descriptor' ? { ...s, ino: BigInt(0) } : s;
                }) as typeof fs.fstatSync };
            const actual = run(d.args, io);
            expect(actual).toEqual({ code: 1, line: JSON.stringify(boundaryResult(kind === 'descriptor' ? 'unsafe_input' : kind === 'inventory' ? 'invalid_inventory' : 'unreadable')) + '\n' });
        }
        finally {
            d.cleanup();
        }
    });
    it('output failures remain nonzero without a fallback stream', () => {
        let code = 0;
        let handler: (() => void) | undefined;
        const output = { on: (_event: string, cb: () => void) => {
                handler = cb;
                return output;
            }, write: () => {
                throw Error('SECRET');
            } };
        emit([], output as unknown as Pick<NodeJS.WriteStream, 'on' | 'write'>, c => {
            code = c;
        });
        expect(code).toBe(1);
        code = 0;
        handler!();
        expect(code).toBe(1);
    });
    it('reads short chunks without changing bytes or modes', () => {
        const d = disk();
        try {
            const snapshot = () => {
                const fd = fs.openSync(d.pinPath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
                try { return { bytes: fs.readFileSync(fd), mode: fs.fstatSync(fd).mode }; }
                finally { fs.closeSync(fd); }
            };
            const before = snapshot();
            const io: Reader = { ...fs, readSync: ((fd: number, b: NodeJS.ArrayBufferView, o: number, n: number, p: number | null) => fs.readSync(fd, b, o, Math.min(7, n), p)) as typeof fs.readSync };
            expect(run(d.args, io).code).toBe(0);
            const after = snapshot();
            expect(after.bytes).toEqual(before.bytes);
            expect(after.mode).toBe(before.mode);
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects bounded raw inventory overflow', () => {
        const d = disk();
        try {
            for (let i = 0; i < 17; i++)
                d.save(join(d.evidence, 'extra' + i), 'x');
            expect(result(d.args).reason).toBe('invalid_inventory');
        }
        finally {
            d.cleanup();
        }
    });
    it('checks directory protection and pin precedence', () => {
        const d = disk();
        try {
            fs.chmodSync(d.evidence, 0o755);
            expect(result(d.args).reason).toBe('unsafe_input');
            d.save(d.pinPath, 'SECRET');
            expect(result(d.args).reason).toBe('invalid_pins');
            fs.chmodSync(d.pinPath, 0o644);
            expect(result(d.args).reason).toBe('unsafe_input');
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects aggregate evidence overflow before reads', () => {
        const d = disk();
        try {
            const p = join(d.evidence, 'manifest.bin');
            fs.truncateSync(p, 67108864);
            expect(result(d.args).reason).toBe('input_limit');
            fs.truncateSync(p, 67108865);
            expect(result(d.args).reason).toBe('input_limit');
        }
        finally {
            d.cleanup();
        }
    });
    it.each([['open', 1], ['post-read', 2], ['final', 3]] as const)('rejects a transient descriptor mismatch only at %s validation', (stage, check) => {
        const d = disk();
        try {
            const target = join(d.evidence, 'baseline.json');
            const inode = fs.statSync(target, { bigint: true }).ino;
            let targetFd: number | undefined, readStarted = false, inventories = 0;
            let calls = 0, faults = 0;
            const faultStages: string[] = [];
            const io: Reader = { ...fs,
                openSync: (...args) => { const fd = fs.openSync(...args); if (args[0] === target) targetFd = fd; return fd; },
                readSync: ((...args: Parameters<typeof fs.readSync>) => { if (args[0] === targetFd) readStarted = true; return fs.readSync(...args); }) as typeof fs.readSync,
                opendirSync: (...args) => { inventories++; return fs.opendirSync(...args); },
                fstatSync: ((fd: number) => {
                    const st = fs.fstatSync(fd, { bigint: true });
                    if (fd === targetFd && st.ino === inode) {
                        calls++;
                        const observedStage = inventories === 2 ? 'final' : readStarted ? 'post-read' : 'open';
                        if (observedStage === stage && faults === 0) {
                            faults++; faultStages.push(observedStage);
                            return altered(st, { ino: st.ino + BigInt(1) });
                        }
                    }
                    return st;
                }) as typeof fs.fstatSync,
            };
            expect(run(d.args, io)).toEqual({ code: 1, line: JSON.stringify(boundaryResult('unsafe_input')) + '\n' });
            expect(calls).toBe(check); expect(faults).toBe(1);
            expect(faultStages).toEqual([stage]);
            expect(readStarted).toBe(stage !== 'open');
            expect(inventories).toBe(stage === 'final' ? 2 : 1);
            expect(result(d.args)).toEqual(diskVerifier(d));
        } finally { d.cleanup(); }
    });
    it('does not admit crossed independent bindings', () => {
        const d = disk();
        try {
            d.pins.continuity = { ...d.pins.continuity, preflight: { ...d.pins.continuity.preflight, attempt: ref(1) } };
            d.save(d.pinPath, JSON.stringify(d.pins) + '\n');
            expect(run(d.args).code).toBe(1);
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects unavailable effective-user safeguard', () => {
        const d = disk();
        try {
            const spy = vi.spyOn(process, 'geteuid').mockReturnValue(undefined as unknown as number);
            try {
                expect(result(d.args).reason).toBe('unsafe_input');
            }
            finally {
                spy.mockRestore();
            }
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects native case aliases', () => {
        const d = disk();
        try {
            d.args[1] = d.pinPath.replace('pins.json', 'PINS.JSON');
            const expectedReason = fs.existsSync(d.args[1]) ? 'unsafe_input' : 'unreadable';
            expect(result(d.args).reason).toBe(expectedReason);
            d.args[1] = d.pinPath;
            const realpath = Object.assign((path: fs.PathLike) => fs.realpathSync(path), { native: (path: fs.PathLike) => String(path) === d.pinPath ? d.pinPath + '.alias' : fs.realpathSync.native(path) });
            const io: Reader = { ...fs, realpathSync: realpath as typeof fs.realpathSync };
            expect(result(d.args, io).reason).toBe('unsafe_input');
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects pin directory overlap', () => {
        const d = disk();
        try {
            d.args[3] = d.pinPath.slice(0, d.pinPath.lastIndexOf('/'));
            expect(result(d.args).reason).toBe('unsafe_input');
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects nonprivate pin directory', () => {
        const d = disk();
        try {
            fs.chmodSync(d.pinPath.slice(0, d.pinPath.lastIndexOf('/')), 0o755);
            expect(result(d.args).reason).toBe('unsafe_input');
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects an aliased device inode even when link metadata claims one', () => {
        const d = disk();
        try {
            const original = fs.lstatSync(d.pinPath, { bigint: true });
            const io: Reader = { ...fs, lstatSync: ((path: fs.PathLike, opts: {
                    bigint: true;
                }) => {
                    const st = fs.lstatSync(path, opts);
                    return String(path).endsWith('baseline.json') ? Object.assign(Object.create(Object.getPrototypeOf(st)), st, { dev: original.dev, ino: original.ino }) : st;
                }) as typeof fs.lstatSync };
            expect(result(d.args, io).reason).toBe('unsafe_input');
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects bytes beyond declared EOF', () => {
        const d = disk();
        try {
            const io: Reader = { ...fs, readSync: ((fd: number, b: NodeJS.ArrayBufferView, o: number, n: number, p: number | null) => n === 1 ? 1 : fs.readSync(fd, b, o, n, p)) as typeof fs.readSync };
            expect(result(d.args, io).reason).toBe('unsafe_input');
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects changed inventory at final enumeration', () => {
        const d = disk();
        try {
            let count = 0;
            const io: Reader = { ...fs, opendirSync: ((...a: Parameters<typeof fs.opendirSync>) => {
                    if (++count === 2)
                        fs.unlinkSync(join(d.evidence, 'numeric.json'));
                    return fs.opendirSync(...a);
                }) as typeof fs.opendirSync };
            expect(result(d.args, io).reason).toBe('invalid_inventory');
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects path substitution after reads', () => {
        const d = disk();
        try {
            let count = 0;
            const io: Reader = { ...fs, opendirSync: ((...a: Parameters<typeof fs.opendirSync>) => {
                    if (++count === 2)
                        fs.chmodSync(join(d.evidence, 'baseline.json'), 0o400);
                    return fs.opendirSync(...a);
                }) as typeof fs.opendirSync };
            expect(result(d.args, io).reason).toBe('unsafe_input');
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects changed directory metadata at final recheck', () => {
        const d = disk();
        try {
            let count = 0;
            const io: Reader = { ...fs, opendirSync: ((...a: Parameters<typeof fs.opendirSync>) => {
                    if (++count === 2)
                        fs.chmodSync(d.evidence, 0o500);
                    return fs.opendirSync(...a);
                }) as typeof fs.opendirSync };
            expect(result(d.args, io).reason).toBe('unsafe_input');
        }
        finally {
            fs.chmodSync(d.evidence, 0o700);
            d.cleanup();
        }
    });
    it('dispatches only the real entry flag with fixed stdout', () => {
        const original = process.argv, originalCode = process.exitCode;
        const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
        const on = vi.spyOn(process.stdout, 'on').mockReturnValue(process.stdout);
        try {
            process.argv = [process.execPath, resolve('scripts/c4/restore-target-cli.mts')];
            main(false);
            main(undefined);
            expect(write).not.toHaveBeenCalled();
            expect(process.exitCode).toBe(originalCode);
            main(true);
            expect(write).toHaveBeenCalledWith(run([]).line);
            expect(process.exitCode).toBe(2);
        }
        finally {
            process.argv = original;
            process.exitCode = originalCode;
            write.mockRestore();
            on.mockRestore();
        }
    });
    it('rejects FIFO evidence without blocking', () => {
        const d = disk();
        try {
            const path = join(d.evidence, 'numeric.json');
            fs.unlinkSync(path);
            execFileSync('/usr/bin/mkfifo', [path]);
            const p = spawnSync(process.execPath, [resolve('scripts/c4/restore-target-cli.mts'), ...d.args], { encoding: 'utf8', timeout: 5000 });
            expect(p.error).toBeUndefined();
            expect(p.status).toBe(1);
            expect(p.stderr).toBe('');
            expect(JSON.parse(p.stdout).reason).toBe('unsafe_input');
        }
        finally {
            d.cleanup();
        }
    });
    it('keeps inclusive byte limits distinct from malformed content', () => {
        const d = disk();
        try {
            const original = fs.readFileSync(d.pinPath);
            d.save(d.pinPath, Buffer.alloc(65536, 32));
            expect(result(d.args).reason).toBe('invalid_pins');
            d.save(d.pinPath, original);
            const path = join(d.evidence, 'manifest.bin');
            const other = fs.readdirSync(d.evidence).filter(n => n !== 'manifest.bin').reduce((sum, n) => sum + fs.statSync(join(d.evidence, n)).size, 0);
            fs.truncateSync(path, 67108864 - other);
            expect(result(d.args).reason).not.toBe('input_limit');
            fs.truncateSync(path, 67108865 - other);
            expect(result(d.args).reason).toBe('input_limit');
        }
        finally {
            d.cleanup();
        }
    });
    it('rejects unknown fields escaped duplicates and malformed Unicode pins', () => {
        const d = disk();
        try {
            const original = JSON.stringify(d.pins) + '\n';
            for (const content of [original.replace('"version":1', '"version":1,"unknown":null'), original.replace('"version":1', '"version":1,"\\u0076ersion":1'), original.replace('"version":1', '"version":1,"\\ud800":null'), '\ufeff' + original]) {
                d.save(d.pinPath, content);
                expect(result(d.args).reason).toBe('invalid_pins');
            }
        }
        finally {
            d.cleanup();
        }
    });
    it('preserves rollback controls and isolates conflicting bytes pins or both', () => {
        for (const [phase, i, residual] of [['pre_put', 1, false], ['pre_commit', 3, true]] as const) {
            const d = disk(phase);
            try {
                d.f.states[i].observations.retained_roasts.value![0].operator_rating = 4;
                refresh(d.f);
                d.pins.continuity = d.f.expectation;
                d.save(join(d.evidence, 'continuity.json'), d.f.inputs.continuity);
                d.save(join(d.evidence, phase + '.state.json'), d.f.inputs.observations[i].state!);
                d.save(d.pinPath, JSON.stringify(d.pins) + '\n');
                const control = result(d.args);
                expect(control).toMatchObject({ reason: 'retained_roasts_mismatch', responsibility: 'rollback_rows', stageResidual: residual });
                for (const [bytes, pins] of [[true, false], [false, true], [true, true]]) {
                    if (bytes)
                        d.save(join(d.evidence, 'numeric.json'), d.bytes);
                    else if (fs.existsSync(join(d.evidence, 'numeric.json')))
                        fs.unlinkSync(join(d.evidence, 'numeric.json'));
                    d.pins.numeric = pins ? { numericDigest: hash(d.bytes), query: ref(12000) } : null;
                    d.save(d.pinPath, JSON.stringify(d.pins) + '\n');
                    expect(result(d.args)).toEqual({ ...control, responsibility: 'isolate_target', stageResidual: true });
                }
            }
            finally {
                d.cleanup();
            }
        }
    });
    it('direct process rejects with exit one or two and redacts both streams', () => {
        const d = disk();
        try {
            for (const [args, code] of [[['SECRET'], 2], [d.args, 1]] as const) {
                d.save(d.pinPath, 'SECRET');
                const p = spawnSync(process.execPath, [resolve('scripts/c4/restore-target-cli.mts'), ...args], { encoding: 'utf8' });
                expect(p.status).toBe(code);
                expect(p.stderr).toBe('');
                expect(p.stdout).not.toContain('SECRET');
                expect(Object.keys(JSON.parse(p.stdout))).toEqual(['check', 'phase', 'reason', 'outcome', 'responsibility', 'stageResidual', 'keepWritersDisconnected', 'outstanding']);
            }
        }
        finally {
            d.cleanup();
        }
    });
});


const boundaryResult = (reason: string) => ({
    check: 'boundary', phase: null, reason, outcome: 'evidence_rejected',
    responsibility: 'isolate_target', stageResidual: true, keepWritersDisconnected: true,
    outstanding: verifyTargetNumeric(sample().inputs, sample().expectation, null, null).outstanding,
});
function projectedLine(v: ReturnType<typeof verifyTargetNumeric>): string {
    return JSON.stringify({ check: v.check, phase: v.phase, reason: v.reason, outcome: v.outcome,
        responsibility: v.responsibility, stageResidual: v.stageResidual,
        keepWritersDisconnected: v.keepWritersDisconnected, outstanding: v.outstanding }) + '\n';
}
function diskVerifier(d: ReturnType<typeof disk>) {
    const get = (name: string) => fs.readFileSync(join(d.evidence, name));
    const inputs: TargetContinuityInputs = {
        capture: get('capture.json'), manifest: get('manifest.bin'), graph: get('graph.json'),
        reconciliation: get('reconciliation.json'), baseline: get('baseline.json'), preflight: get('preflight.json'), continuity: get('continuity.json'),
        observations: phases.slice(0, phases.indexOf(d.pins.continuity.lastPhase) + 1).map((p, i) => ({
            state: i === 0 || i === 2 ? null : get(p + '.state.json'),
            supplement: i === 0 ? null : get(p + '.supplement.json'),
        })),
    };
    return verifyTargetNumeric(inputs, d.pins.continuity, fs.existsSync(join(d.evidence, 'numeric.json')) ? get('numeric.json') : null, d.pins.numeric);
}
function altered(st: fs.BigIntStats, changes: Partial<fs.BigIntStats>): fs.BigIntStats {
    return Object.assign(Object.create(Object.getPrototypeOf(st)), st, changes);
}
describe('directed boundary regression proofs', () => {
    it('projects every boundary reason with all sixteen original duties', () => {
        const d = disk();
        try {
            expect(boundaryResult('usage').outstanding).toHaveLength(16);
            expect(result(['SECRET'])).toEqual(boundaryResult('usage'));
            const args = new Proxy(d.args, { get(target, key, receiver) {
                if (key === 'length') throw Error('SECRET');
                return Reflect.get(target, key, receiver);
            } });
            expect(result(args)).toEqual(boundaryResult('internal_error'));
            for (const [reason, io] of [
                ['unreadable', { ...fs, openSync: () => { throw Error('SECRET'); } }],
                ['invalid_inventory', { ...fs, opendirSync: () => { const dir = fs.opendirSync(d.evidence); dir.readSync = () => null; return dir; } }],
                ['unsafe_input', { ...fs, fstatSync: ((fd: number) => altered(fs.fstatSync(fd, { bigint: true }), { ino: BigInt(-1) })) as typeof fs.fstatSync }],
                ['input_limit', { ...fs, lstatSync: ((p: fs.PathLike) => { const st = fs.lstatSync(p, { bigint: true }); return String(p) === d.pinPath ? altered(st, { size: BigInt(65537) }) : st; }) as typeof fs.lstatSync }],
            ] as const) expect(result(d.args, io as Reader)).toEqual(boundaryResult(reason));
            d.save(d.pinPath, 'SECRET');
            expect(result(d.args)).toEqual(boundaryResult('invalid_pins'));
        } finally { d.cleanup(); }
    });
    it.each([
        [], ['--pins'], ['--evidence', 'SECRET', '--pins', 'SECRET'],
        ['--wrong', 'SECRET', '--evidence', 'SECRET'], ['--pins', 'SECRET', '--wrong', 'SECRET'],
        ['--pins', 'SECRET', '--evidence', 'SECRET', 'extra'],
    ])('rejects argument shape %j', (...args) => {
        // Vitest spreads array table entries into the callback.
        const argv = args.filter(x => typeof x === 'string') as string[];
        expect(run(argv)).toEqual({ code: 2, line: JSON.stringify(boundaryResult('usage')) + '\n' });
    });
    it.each([null, ref(9901)])('matches both independent read sessions with transaction %s', tx => {
        for (const session of [ref(905), ref(9900)]) {
            const d = disk('post_restore', tx, session);
            try { expect(result(d.args)).toEqual(diskVerifier(d)); expect(run(d.args).code).toBe(0); }
            finally { d.cleanup(); }
        }
    });
    it.each(phases.slice(0, 4))('preserves literal pending and every numeric conflict at %s', phase => {
        const d = disk(phase);
        try {
            expect(result(d.args)).toEqual(diskVerifier(d));
            expect(result(d.args).reason).toBe('numeric_pending');
            for (const [bytes, pins] of [[true, false], [false, true], [true, true]]) {
                if (bytes) d.save(join(d.evidence, 'numeric.json'), d.bytes);
                else if (fs.existsSync(join(d.evidence, 'numeric.json'))) fs.unlinkSync(join(d.evidence, 'numeric.json'));
                d.pins.numeric = pins ? { numericDigest: hash(d.bytes), query: ref(12000) } : null;
                d.save(d.pinPath, JSON.stringify(d.pins) + '\n');
                expect(result(d.args)).toEqual(diskVerifier(d));
                expect(result(d.args).responsibility).toBe('isolate_target');
            }
        } finally { d.cleanup(); }
    });
    it('compares entire verifier output for malformed bytes at each position and crossed bindings', () => {
        const d = disk();
        try {
            for (const name of fs.readdirSync(d.evidence)) {
                const p = join(d.evidence, name), original = fs.readFileSync(p);
                d.save(p, 'SECRET');
                expect(result(d.args)).toEqual(diskVerifier(d));
                expect(run(d.args).code).toBe(1);
                d.save(p, original);
            }
            d.pins.continuity = { ...d.pins.continuity, preflight: { ...d.pins.continuity.preflight, attempt: ref(1) } };
            d.save(d.pinPath, JSON.stringify(d.pins) + '\n');
            expect(result(d.args)).toEqual(diskVerifier(d));
            expect(run(d.args).code).toBe(1);
        } finally { d.cleanup(); }
    });
    it('independently enforces ownership of both directories and a file with passing controls', () => {
        const d = disk();
        try {
            for (const target of [d.evidence, join(d.root, 'protected'), d.pinPath]) {
                const io: Reader = { ...fs, lstatSync: ((p: fs.PathLike) => {
                    const st = fs.lstatSync(p, { bigint: true });
                    return String(p) === target ? altered(st, { uid: st.uid + BigInt(1) }) : st;
                }) as typeof fs.lstatSync, fstatSync: ((fd: number) => {
                    const st = fs.fstatSync(fd, { bigint: true });
                    const targetStat = fs.lstatSync(target, { bigint: true });
                    return st.dev === targetStat.dev && st.ino === targetStat.ino ? altered(st, { uid: st.uid + BigInt(1) }) : st;
                }) as typeof fs.fstatSync };
                expect(result(d.args, io)).toEqual(boundaryResult('unsafe_input'));
                expect(run(d.args).code).toBe(0);
            }
        } finally { d.cleanup(); }
    });
    it('accepts 0400 on every input and preserves all bytes and modes on success and failure', () => {
        const d = disk();
        try {
            const paths = [d.pinPath, ...fs.readdirSync(d.evidence).map(n => join(d.evidence, n))];
            paths.forEach(p => fs.chmodSync(p, 0o400));
            const snapshot = () => paths.map(p => [fs.readFileSync(p), fs.statSync(p).mode]);
            const before = snapshot();
            expect(run(d.args).code).toBe(0);
            expect(snapshot()).toEqual(before);
            expect(result(d.args, { ...fs, readSync: (() => { throw Error('SECRET'); }) as typeof fs.readSync })).toEqual(boundaryResult('unreadable'));
            expect(snapshot()).toEqual(before);
        } finally { d.cleanup(); }
    });
    it('detects duplicate inode independently of descriptor identity checks', () => {
        const d = disk();
        try {
            const pin = fs.lstatSync(d.pinPath, { bigint: true });
            const target = join(d.evidence, 'baseline.json');
            const io: Reader = { ...fs, lstatSync: ((p: fs.PathLike) => {
                const st = fs.lstatSync(p, { bigint: true });
                return String(p) === target ? altered(st, { dev: pin.dev, ino: pin.ino }) : st;
            }) as typeof fs.lstatSync, fstatSync: ((fd: number) => {
                const st = fs.fstatSync(fd, { bigint: true });
                const actual = fs.lstatSync(target, { bigint: true });
                return st.ino === actual.ino ? altered(st, { dev: pin.dev, ino: pin.ino }) : st;
            }) as typeof fs.fstatSync };
            expect(result(d.args, io)).toEqual(boundaryResult('unsafe_input'));
            expect(run(d.args).code).toBe(0);
        } finally { d.cleanup(); }
    });
    it.each(['path', 'fd'] as const)('checks %s metadata after the second inventory', kind => {
        const d = disk();
        try {
            let inventories = 0, hits = 0;
            const target = join(d.evidence, 'baseline.json'), inode = fs.lstatSync(target, { bigint: true }).ino;
            const io: Reader = { ...fs, opendirSync: (...args) => { inventories++; return fs.opendirSync(...args); },
                lstatSync: ((p: fs.PathLike) => { const st = fs.lstatSync(p, { bigint: true }); if (kind === 'path' && inventories === 2 && String(p) === target) { hits++; return altered(st, { ctimeNs: st.ctimeNs + BigInt(1) }); } return st; }) as typeof fs.lstatSync,
                fstatSync: ((fd: number) => { const st = fs.fstatSync(fd, { bigint: true }); if (kind === 'fd' && inventories === 2 && st.ino === inode) { hits++; return altered(st, { ctimeNs: st.ctimeNs + BigInt(1) }); } return st; }) as typeof fs.fstatSync,
            };
            expect(result(d.args, io)).toEqual(boundaryResult('unsafe_input'));
            expect(inventories).toBe(2); expect(hits).toBe(kind === 'path' ? 2 : 1);
            expect(run(d.args).code).toBe(0);
        } finally { d.cleanup(); }
    });
    it.each(['success', 'read', 'close'] as const)('closes every acquired descriptor after %s', kind => {
        const d = disk();
        try {
            const opened: number[] = [], closed: number[] = [];
            const io: Reader = { ...fs, openSync: (...args) => {
                expect(args[1]).toBe(fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
                const fd = fs.openSync(...args); opened.push(fd); return fd;
            }, readSync: ((...args: Parameters<typeof fs.readSync>) => {
                if (kind === 'read' && opened.length > 1) throw Error('SECRET');
                return fs.readSync(...args);
            }) as typeof fs.readSync, closeSync: fd => {
                fs.closeSync(fd); closed.push(fd);
                if (kind === 'close' && closed.length === 1) throw Error('SECRET');
            } };
            expect(result(d.args, io)).toEqual(kind === 'success' ? diskVerifier(d) : boundaryResult('unreadable'));
            expect(closed).toEqual(opened);
            expect(opened.length).toBeGreaterThan(1);
            for (const fd of opened) expect(() => fs.fstatSync(fd)).toThrow();
        } finally { d.cleanup(); }
    });
    it.each(['read', 'close'] as const)('isolates directory handle %s failure', kind => {
        const d = disk();
        try {
            let closed = 0;
            const opened: number[] = [], closedFiles: number[] = [];
            const io: Reader = { ...fs, openSync: (...args) => { const fd = fs.openSync(...args); opened.push(fd); return fd; }, closeSync: fd => { fs.closeSync(fd); closedFiles.push(fd); }, opendirSync: (...args) => {
                const dir = fs.opendirSync(...args), close = dir.closeSync.bind(dir);
                if (kind === 'read') dir.readSync = () => { throw Error('SECRET'); };
                dir.closeSync = () => { close(); closed++; if (kind === 'close') throw Error('SECRET'); };
                return dir;
            } };
            expect(result(d.args, io)).toEqual(boundaryResult('unreadable')); expect(closed).toBe(1); expect(opened).toHaveLength(1); expect(closedFiles).toEqual(opened);
        } finally { d.cleanup(); }
    });
    it('never treats unreadable numeric as absent', () => {
        const d = disk();
        try {
            const io: Reader = { ...fs, openSync: (...args) => { if (args[0] === join(d.evidence, 'numeric.json')) throw Error('SECRET'); return fs.openSync(...args); } };
            expect(result(d.args, io)).toEqual(boundaryResult('unreadable'));
        } finally { d.cleanup(); }
    });
    it('stops raw directory enumeration at sixteen entries and closes it', () => {
        const d = disk();
        try {
            let reads = 0, closes = 0;
            const io: Reader = { ...fs, opendirSync: (...args) => {
                const dir = fs.opendirSync(...args), close = dir.closeSync.bind(dir);
                dir.readSync = () => { reads++; return reads <= 17 ? { name: 'extra' + reads } as fs.Dirent : null; };
                dir.closeSync = () => { closes++; close(); }; return dir;
            } };
            expect(result(d.args, io)).toEqual(boundaryResult('invalid_inventory'));
            expect(reads).toBe(16); expect(closes).toBe(1);
        } finally { d.cleanup(); }
    });
    it('does not read evidence after aggregate admission overflow', () => {
        const d = disk();
        try {
            fs.truncateSync(join(d.evidence, 'manifest.bin'), 67108864);
            const evidenceFds = new Set<number>(), reads: number[] = [];
            const io: Reader = { ...fs, openSync: (...args) => { const fd = fs.openSync(...args); if (args[0] !== d.pinPath) evidenceFds.add(fd); return fd; },
                readSync: ((...args: Parameters<typeof fs.readSync>) => { if (evidenceFds.has(args[0])) reads.push(args[0]); return fs.readSync(...args); }) as typeof fs.readSync };
            expect(result(d.args, io)).toEqual(boundaryResult('input_limit')); expect(reads).toEqual([]);
        } finally { d.cleanup(); }
    });
    it('fails stdout against matching evidence with no diagnostic fallback', async () => {
        const d = disk();
        try {
            expect(run(d.args).code).toBe(0);
            let code = 0;
            const output = { on: () => output, write: () => { throw Error('SECRET'); } };
            emit(d.args, output as unknown as Pick<NodeJS.WriteStream, 'on' | 'write'>, c => { code = c; });
            expect(code).toBe(1);
            const child = spawn(process.execPath, [resolve('scripts/c4/restore-target-cli.mts'), ...d.args], { stdio: ['ignore', 'pipe', 'pipe'] });
            child.stdout.destroy();
            let stderr = ''; child.stderr.on('data', b => { stderr += String(b); });
            const status = await new Promise<number | null>((resolve, reject) => { child.on('error', reject); child.on('close', resolve); });
            expect(status).toBe(1); expect(stderr).toBe('');
        } finally { d.cleanup(); }
    });
});


describe('entry identity and acquisition discriminators', () => {
    it('runs canonical, native case and symlink entries including preserved main symlinks', () => {
        const d = disk();
        try {
            const entry = resolve('scripts/c4/restore-target-cli.mts');
            const linked = join(d.root, 'entry'); fs.mkdirSync(linked);
            for (const name of fs.readdirSync(resolve('scripts/c4')).filter(n => n.endsWith('.mts')))
                fs.symlinkSync(resolve('scripts/c4', name), join(linked, name));
            fs.symlinkSync(resolve('node_modules'), join(d.root, 'node_modules'));
            const invocations = [[entry], [join(linked, 'restore-target-cli.mts')], ['--preserve-symlinks-main', join(linked, 'restore-target-cli.mts')]];
            const variant = entry.replace('restore-target-cli.mts', 'RESTORE-TARGET-CLI.mts');
            if (fs.existsSync(variant)) invocations.push([variant]);
            for (const invocation of invocations) {
                for (const [args, code, line] of [[[], 2, JSON.stringify(boundaryResult('usage')) + '\n'], [d.args, 0, projectedLine(diskVerifier(d))]] as const) {
                    const p = spawnSync(process.execPath, [...invocation, ...args], { encoding: 'utf8', timeout: 5000 });
                    expect(p.error).toBeUndefined(); expect(p.status).toBe(code);
                    expect(p.stdout).toBe(line); expect(p.stderr).toBe('');
                }
            }
            const imported = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify('file://' + entry)})`], { encoding: 'utf8' });
            expect(imported.status).toBe(0); expect(imported.stdout).toBe(''); expect(imported.stderr).toBe('');
        } finally { d.cleanup(); }
    });
    it('rejects empty common observation numeric and pin inputs at the acquisition boundary', () => {
        const d = disk();
        try {
            for (const path of [d.pinPath, ...fs.readdirSync(d.evidence).map(n => join(d.evidence, n))]) {
                const original = fs.readFileSync(path); d.save(path, '');
                expect(run(d.args)).toEqual({ code: 1, line: JSON.stringify(boundaryResult('input_limit')) + '\n' });
                d.save(path, original);
            }
            expect(result(d.args)).toEqual(diskVerifier(d));
        } finally { d.cleanup(); }
    });
    it.each(['symlink', 'hardlink', 'directory', 'mode'] as const)('rejects evidence %s before interpreting bytes', kind => {
        const d = disk();
        try {
            const path = join(d.evidence, 'numeric.json'), outside = join(d.root, 'numeric');
            if (kind === 'mode') fs.chmodSync(path, 0o644);
            else if (kind === 'directory') { fs.unlinkSync(path); fs.mkdirSync(path); }
            else if (kind === 'hardlink') fs.linkSync(path, outside);
            else { fs.renameSync(path, outside); fs.symlinkSync(outside, path); }
            expect(result(d.args)).toEqual(boundaryResult('unsafe_input'));
        } finally { d.cleanup(); }
    });
    it.each(['pins', 'evidence'] as const)('rejects noncanonical %s paths and symlink components', kind => {
        const d = disk();
        try {
            const index = kind === 'pins' ? 1 : 3, original = d.args[index];
            const alias = join(d.root, 'alias'); fs.symlinkSync(d.root, alias);
            const paths = [original.slice(1), original.replace(d.root, d.root + '/.'), original.replace(d.root, d.root + '/'), original + '/', original.replace(d.root, alias)];
            if (kind === 'evidence') {
                const evidenceAlias = join(d.root, 'evidence-alias'); fs.symlinkSync(d.evidence, evidenceAlias); paths.push(evidenceAlias);
            }
            for (const path of paths) {
                d.args[index] = path;
                expect(result(d.args)).toEqual(boundaryResult('unsafe_input'));
            }
            d.args[index] = original; expect(result(d.args)).toEqual(diskVerifier(d));
        } finally { d.cleanup(); }
    });
    it('rejects a directory inode alias with otherwise valid directory metadata', () => {
        const d = disk();
        try {
            const pinDir = fs.lstatSync(join(d.root, 'protected'), { bigint: true });
            const io: Reader = { ...fs, lstatSync: ((p: fs.PathLike) => {
                const st = fs.lstatSync(p, { bigint: true });
                return String(p) === d.evidence ? altered(st, { dev: pinDir.dev, ino: pinDir.ino }) : st;
            }) as typeof fs.lstatSync };
            expect(result(d.args, io)).toEqual(boundaryResult('unsafe_input'));
            expect(result(d.args)).toEqual(diskVerifier(d));
        } finally { d.cleanup(); }
    });
    it.each(['grow', 'truncate'] as const)('detects real file %s during bounded reads', kind => {
        const d = disk();
        try {
            const target = join(d.evidence, 'manifest.bin');
            const inode = fs.statSync(target, { bigint: true }).ino;
            let changed = false;
            const io: Reader = { ...fs, readSync: ((...args: Parameters<typeof fs.readSync>) => {
                if (!changed && fs.fstatSync(args[0], { bigint: true }).ino === inode) {
                    changed = true;
                    if (kind === 'grow') fs.appendFileSync(target, 'x');
                    else fs.truncateSync(target, 0);
                }
                return fs.readSync(...args);
            }) as typeof fs.readSync };
            expect(result(d.args, io)).toEqual(boundaryResult(kind === 'grow' ? 'unsafe_input' : 'unreadable'));
            expect(changed).toBe(true);
            d.save(target, d.f.inputs.manifest); expect(result(d.args)).toEqual(diskVerifier(d));
        } finally { d.cleanup(); }
    });
    it.each(['dev', 'ino', 'mode', 'uid', 'gid', 'nlink', 'size', 'mtimeNs', 'ctimeNs'] as const)('independently compares stable %s metadata', field => {
        const d = disk();
        try {
            const target = join(d.evidence, 'baseline.json');
            const inode = fs.statSync(target, { bigint: true }).ino;
            let targetFd: number | undefined, readStarted = false, inventories = 0;
            let faults = 0;
            const faultStages: string[] = [];
            const io: Reader = { ...fs,
                openSync: (...args) => { const fd = fs.openSync(...args); if (args[0] === target) targetFd = fd; return fd; },
                readSync: ((...args: Parameters<typeof fs.readSync>) => { if (args[0] === targetFd) readStarted = true; return fs.readSync(...args); }) as typeof fs.readSync,
                opendirSync: (...args) => { inventories++; return fs.opendirSync(...args); },
                fstatSync: ((fd: number) => {
                    const st = fs.fstatSync(fd, { bigint: true });
                    if (fd === targetFd && st.ino === inode && readStarted && inventories === 1 && faults === 0) {
                        faults++; faultStages.push('post-read');
                        return altered(st, { [field]: st[field] + BigInt(1) });
                    }
                    return st;
                }) as typeof fs.fstatSync,
            };
            expect(result(d.args, io)).toEqual(boundaryResult('unsafe_input')); expect(faults).toBe(1);
            expect(faultStages).toEqual(['post-read']);
            expect(readStarted).toBe(true); expect(inventories).toBe(1);
            expect(result(d.args)).toEqual(diskVerifier(d));
        } finally { d.cleanup(); }
    });
    it.each(['reconciliation', 'baselineDigest', 'preflightDigest', 'continuityDigest', 'numericDigest', 'query'] as const)('preserves exact verifier diagnostic for crossed %s', field => {
        const d = disk();
        try {
            if (field === 'reconciliation') d.pins.continuity = { ...d.pins.continuity, reconciliation: { ...d.pins.continuity.reconciliation, reconciliation: ref(1) } };
            else if (field === 'numericDigest' || field === 'query') d.pins.numeric = { ...d.pins.numeric!, [field]: ref(1) };
            else d.pins.continuity = { ...d.pins.continuity, [field]: ref(1) };
            d.save(d.pinPath, JSON.stringify(d.pins) + '\n');
            const expected = diskVerifier(d);
            expect(expected.outcome).not.toBe('target_numeric_matched');
            expect(run(d.args)).toEqual({ code: 1, line: projectedLine(expected) });
        } finally { d.cleanup(); }
    });
});
