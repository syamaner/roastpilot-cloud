/** Protected POSIX offline adapter. A match never grants live authority. */
import * as fs from 'node:fs';
import { dirname, join, isAbsolute, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { commit, database, ref, text } from './restore-graph.mts';
import { verifyTargetNumeric } from './restore-target-numeric.mts';
import type { TargetContinuityInputs } from './restore-target-continuity.mts';
const phases = ['preflight', 'pre_put', 'post_put', 'pre_commit', 'post_restore'] as const;
const identifier = text.regex(/^[A-Z_][A-Z0-9_$]*$/);
const pinsSchema = z.strictObject({ version: z.literal(1), continuity: z.strictObject({
        preflight: z.strictObject({ cloud_commit: commit, plan_commit: commit, source_db: database, target_db: identifier, capture: ref, manifest: ref, attempt: ref, session: ref, transaction: ref, owner_role: identifier }),
        reconciliation: z.strictObject({ cloud: commit, plan: commit, captureCloud: commit, capturePlan: commit, sourceDb: database, backup: ref, capture: ref, manifest: ref, attempt: ref, graph: ref, reconciliation: ref }),
        baselineDigest: ref, preflightDigest: ref, continuityDigest: ref, lastPhase: z.enum(phases), executionExtent: z.enum(['before_copy', 'open_before_put', 'put_possible', 'unknown']), commitStatus: z.enum(['not_attempted', 'committed', 'unknown']), commitQuery: ref.nullable(), readSession: ref.nullable(), readTransaction: ref.nullable(),
    }), numeric: z.strictObject({ numericDigest: ref, query: ref }).nullable() });
const duties = ['original_and_current_source', 'stable_history_through_put_and_commit', 'target_and_role', 'same_name_dr_approval', 'actual_phase_timing', 'uninterrupted_write_session_and_transaction', 'commit_success_and_linkage', 'read_only_verification', 'disconnected_writers', 'complete_listings', 'artifact_row_path_mapping_and_checksum_acquisition', 'additional_variant_scope', 'thirty_day_observation_clock', 'summary_arithmetic', 'numeric_3_5', 'live_qualification'];
const PIN_LIMIT = 65536;
const EVIDENCE_LIMIT = 67108864;
const INVENTORY_LIMIT = 15;
type Reason = 'usage' | 'invalid_pins' | 'unsafe_input' | 'input_limit' | 'unreadable' | 'invalid_inventory' | 'internal_error';
class Boundary extends Error {
    readonly reason: Reason;
    constructor(reason: Reason) { super(reason); this.reason = reason; }
}
const fail = (reason: Reason): never => { throw new Boundary(reason); };
/** Filesystem fault seam; callers cannot inject verifier results. */
export type Reader = Pick<typeof fs, 'lstatSync' | 'openSync' | 'fstatSync' | 'readSync' | 'closeSync' | 'opendirSync' | 'realpathSync'>;
const same = (a: fs.BigIntStats, b: fs.BigIntStats): boolean => ['dev', 'ino', 'mode', 'uid', 'gid', 'nlink', 'size', 'mtimeNs', 'ctimeNs'].every(k => a[k as keyof fs.BigIntStats] === b[k as keyof fs.BigIntStats]);
/** Convert only acquisition failures to the fixed filesystem diagnostic. */
function acquire<T>(operation: () => T): T {
    try { return operation(); } catch { return fail('unreadable'); }
}
/** Close the filesystem seam over acquisition operations, including directory handles. */
function protectedReader(io: Reader): Reader {
    return {
        lstatSync: ((...args: Parameters<typeof fs.lstatSync>) => acquire(() => io.lstatSync(...args))) as typeof fs.lstatSync,
        openSync: (...args) => acquire(() => io.openSync(...args)),
        fstatSync: ((...args: Parameters<typeof fs.fstatSync>) => acquire(() => io.fstatSync(...args))) as typeof fs.fstatSync,
        readSync: ((...args: Parameters<typeof fs.readSync>) => acquire(() => io.readSync(...args))) as typeof fs.readSync,
        closeSync: fd => acquire(() => io.closeSync(fd)),
        realpathSync: Object.assign({} as typeof fs.realpathSync, { native: ((...args: Parameters<typeof fs.realpathSync.native>) => acquire(() => io.realpathSync.native(...args))) as typeof fs.realpathSync.native }),
        opendirSync: (...args) => acquire(() => io.opendirSync(...args)),
    };
}
/** Strictly decode independent pins without changing their validator domains. */
function decodePins(bytes: Uint8Array): z.infer<typeof pinsSchema> {
    try {
        const pins = pinsSchema.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)));
        if (!Buffer.from(JSON.stringify(pins) + '\n').equals(bytes)) fail('invalid_pins');
        return pins;
    } catch { return fail('invalid_pins'); }
}
/** Assemble original evidence bytes into the verifier's ordered observation prefix. */
function assemble(bytes: ReadonlyMap<string, Uint8Array>, last: number): TargetContinuityInputs {
    const get = (name: string): Uint8Array => bytes.get(name)!;
    return { capture: get('capture.json'), manifest: get('manifest.bin'), graph: get('graph.json'), reconciliation: get('reconciliation.json'), baseline: get('baseline.json'), preflight: get('preflight.json'), continuity: get('continuity.json'), observations: phases.slice(0, last + 1).map((p, i) => ({ state: i === 0 || i === 2 ? null : get(p + '.state.json'), supplement: i === 0 ? null : get(p + '.supplement.json') })) };
}
/** Single closed boundary projection used for all boundary failures. */
function boundary(reason: Reason) {
    return { check: 'boundary', phase: null, reason, outcome: 'evidence_rejected', responsibility: 'isolate_target', stageResidual: true, keepWritersDisconnected: true, outstanding: duties };
}
/** Render exactly the public eight-field diagnostic. */
function render(verdict: ReturnType<typeof verifyTargetNumeric> | ReturnType<typeof boundary>): string {
    return JSON.stringify({ check: verdict.check, phase: verdict.phase, reason: verdict.reason, outcome: verdict.outcome, responsibility: verdict.responsibility, stageResidual: verdict.stageResidual, keepWritersDisconnected: verdict.keepWritersDisconnected, outstanding: verdict.outstanding }) + '\n';
}
/** Run the fixed verifier after protected bounded acquisition, returning a redacted line. */
export function run(args: readonly string[], io: Reader = fs): {
    code: number;
    line: string;
} {
    const held: {
        path: string;
        fd: number;
        stat: fs.BigIntStats;
    }[] = [];
    let result: ReturnType<typeof verifyTargetNumeric> | ReturnType<typeof boundary>, code = 1;
    try {
        io = protectedReader(io);
        if (args.length !== 4 || args[0] !== '--pins' || args[2] !== '--evidence')
            fail('usage');
        const pinPath = args[1], evidence = args[3];
        const uid = process.geteuid?.();
        if (uid === undefined || !fs.constants.O_NOFOLLOW || !fs.constants.O_NONBLOCK)
            fail('unsafe_input');
        const pathCheck = (path: string): fs.BigIntStats => {
            if (!isAbsolute(path) || normalize(path) !== path || path.split('/').some(p => p === '.' || p === '..') || path.includes('//') || path.endsWith('/'))
                fail('unsafe_input');
            let current = '';
            for (const part of path.slice(1).split('/')) {
                current += '/' + part;
                if (io.lstatSync(current, { bigint: true }).isSymbolicLink())
                    fail('unsafe_input');
            }
            if (io.realpathSync.native(path) !== path)
                fail('unsafe_input');
            return io.lstatSync(path, { bigint: true });
        };
        const directories = [{ path: dirname(pinPath), stat: pathCheck(dirname(pinPath)) }];
        if (dirname(pinPath) === evidence || pinPath.startsWith(evidence + '/'))
            fail('unsafe_input');
        for (const d of directories)
            if (!d.stat.isDirectory() || d.stat.uid !== BigInt(uid!) || (d.stat.mode & BigInt(0o7777)) !== BigInt(0o700))
                fail('unsafe_input');
        const admit = (path: string, limit: number) => {
            const stat = pathCheck(path);
            if (!stat.isFile() || stat.uid !== BigInt(uid!) || ![BigInt(0o400), BigInt(0o600)].includes(stat.mode & BigInt(0o7777)) || stat.nlink !== BigInt(1))
                fail('unsafe_input');
            if (stat.size <= BigInt(0) || stat.size > BigInt(limit))
                fail('input_limit');
            if (held.some(h => h.stat.dev === stat.dev && h.stat.ino === stat.ino))
                fail('unsafe_input');
            const fd = io.openSync(path, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
            const item = { path, fd, stat };
            held.push(item);
            if (!same(stat, io.fstatSync(fd, { bigint: true })))
                fail('unsafe_input');
            return item;
        };
        const read = (h: typeof held[number]): Uint8Array => {
            const bytes = Buffer.alloc(Number(h.stat.size));
            let offset = 0;
            while (offset < bytes.length) {
                const n = io.readSync(h.fd, bytes, offset, Math.min(65536, bytes.length - offset), null);
                if (n <= 0 || n > bytes.length - offset)
                    fail('unreadable');
                offset += n;
            }
            if (io.readSync(h.fd, Buffer.alloc(1), 0, 1, null) !== 0)
                fail('unsafe_input');
            if (!same(h.stat, io.fstatSync(h.fd, { bigint: true })) || !same(h.stat, pathCheck(h.path)))
                fail('unsafe_input');
            return bytes;
        };
        const pinBytes = read(admit(pinPath, PIN_LIMIT));
        const pins = decodePins(pinBytes);
        const inventory = (): string[] => {
            const dir = io.opendirSync(evidence);
            const names: string[] = [];
            try {
                for (;;) {
                    const entry = acquire(() => dir.readSync());
                    if (!entry)
                        break;
                    names.push(entry.name);
                    if (names.length > INVENTORY_LIMIT)
                        fail('invalid_inventory');
                }
            }
            finally {
                acquire(() => dir.closeSync());
            }
            return names.sort();
        };
        directories.push({ path: evidence, stat: pathCheck(evidence) });
        const dirStat = directories[1].stat;
        if (!dirStat.isDirectory() || dirStat.uid !== BigInt(uid!) || (dirStat.mode & BigInt(0o7777)) !== BigInt(0o700) || (directories[0].stat.dev === dirStat.dev && directories[0].stat.ino === dirStat.ino))
            fail('unsafe_input');
        const names = inventory();
        const common = ['capture', 'manifest', 'graph', 'reconciliation', 'baseline', 'preflight', 'continuity'] as const;
        const required = common.map(n => n === 'manifest' ? 'manifest.bin' : n + '.json');
        const last = phases.indexOf(pins!.continuity.lastPhase);
        for (let i = 1; i <= last; i++) {
            if (i !== 2)
                required.push(phases[i] + '.state.json');
            required.push(phases[i] + '.supplement.json');
        }
        if (names.includes('numeric.json'))
            required.push('numeric.json');
        if (JSON.stringify(names) !== JSON.stringify(required.sort()))
            fail('invalid_inventory');
        const files = names.map(name => ({ name, h: admit(join(evidence, name), EVIDENCE_LIMIT) }));
        if (files.reduce((sum, f) => sum + f.h.stat.size, BigInt(0)) > BigInt(EVIDENCE_LIMIT))
            fail('input_limit');
        const bytes = new Map(files.map(f => [f.name, read(f.h)]));
        const inputs = assemble(bytes, last);
        if (JSON.stringify(inventory()) !== JSON.stringify(names))
            fail('invalid_inventory');
        for (const h of held)
            if (!same(h.stat, io.fstatSync(h.fd, { bigint: true })) || !same(h.stat, pathCheck(h.path)))
                fail('unsafe_input');
        for (const d of directories)
            if (!same(d.stat, pathCheck(d.path)))
                fail('unsafe_input');
        const verdict = verifyTargetNumeric(inputs, pins!.continuity, bytes.get('numeric.json') ?? null, pins!.numeric);
        result = verdict;
        code = verdict.outcome === 'target_numeric_matched' ? 0 : 1;
    }
    catch (error) {
        result = boundary(error instanceof Boundary ? error.reason : 'internal_error');
    }
    finally {
        for (const h of held) {
            try {
                io.closeSync(h.fd);
            }
            catch {
                result = boundary('unreadable');
                code = 1;
            }
        }
    }
    if ((result! as {
        reason: string;
    }).reason === 'usage')
        code = 2;
    return { code, line: render(result!) };
}
/** Emit one fixed line; output failure changes the exit status without diagnostics. */
export function emit(args: readonly string[], output: Pick<NodeJS.WriteStream, 'on' | 'write'>, setCode: (code: number) => void): void {
    const result = run(args);
    setCode(result.code);
    output.on('error', () => { setCode(1); });
    try {
        output.write(result.line);
    }
    catch {
        setCode(1);
    }
}
// Node resolves the main module to its real path, including a symlink invocation.
if (process.argv[1] && fs.realpathSync.native(process.argv[1]) === fileURLToPath(import.meta.url)) {
    emit(process.argv.slice(2), process.stdout, code => { process.exitCode = code; });
}
