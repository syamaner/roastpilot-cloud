import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import * as derivation from "../scripts/c4/restore-baseline.mts";
import { type PublicationOutcome } from "../scripts/c4/atomic-publish.mts";
import { runRestoreBaselineCli } from "../scripts/c4/restore-baseline-cli.mts";
import { runRestoreReconciliationCli } from "../scripts/c4/restore-reconciliation-cli.mts";
import { argv, canonical, captureBytes, fixture, hash, manifest, rebind, type Fixture } from "./c4-restore-fixture";
const entry = "scripts/c4/restore-baseline-cli.mts";
const usage = "usage: restore-baseline-cli --expected-cloud-commit <40-hex> --expected-plan-commit <40-hex> --capture-cloud-commit <40-hex> --capture-plan-commit <40-hex> --expected-source-db <ROASTPILOT|ROASTPILOT_DEV> --expected-backup <64-hex> --expected-capture <64-hex> --expected-manifest <64-hex> --expected-attempt <64-hex> --expected-graph <64-hex> --expected-reconciliation <64-hex> --capture-evidence <file> --manifest <file> --captured-graph <file> --reconciliation <file>\n";
function usable() { const f = fixture(); for (const a of f.g.artifacts) a.stage_path = "@app.roast_artifacts/synthetic-key-" + a.roast_id + "/synthetic.json"; for (const s of f.g.stage_files) s.run_key = "synthetic-key-" + s.run_key; return f; }
const read = (f: Fixture) => (p: string) => ({ capture: captureBytes(f), manifest, graph: canonical(f.g), packet: canonical(f.p) })[p]!;
const response = (verdict: string, reason: string) => ({ exit: 1, stdout: JSON.stringify({ verdict, reason }) + "\n", stderr: "" });
it("uses the exact predecessor argv, ordered reads and success digest without protected output", () => {
  const f = usable(), reader = vi.fn(read(f)), r = runRestoreBaselineCli(argv(f), reader);
  expect(r).toEqual({ exit: 0, stdout: '{"verdict":"baseline_derived","baseline":"7a9efc12cd20fe93334f9d51bc1694a384b9eca3529c97e5ea0d82f8baf8cc77"}\n', stderr: "" }); expect(reader.mock.calls).toEqual([["capture"], ["manifest"], ["graph"], ["packet"]]); expect(r.stdout).not.toContain("synthetic");
});
it("rejects every malformed flag/token and output flag before any read", () => {
  const f = usable(), reader = vi.fn(read(f));
  for (const args of [[], [...argv(f), "--output", "synthetic-destination"], ...Array.from({ length: 30 }, (_, i) => { const a = argv(f); a[i] = ""; return a; })]) expect(runRestoreBaselineCli(args, reader)).toEqual({ exit: 2, stdout: "", stderr: usage });
  expect(reader).not.toHaveBeenCalled();
});
it("preserves predecessor rejection, pending and STOP priorities without protected echoes", () => {
  const cases = [
    { build: () => { const f = usable(); f.u.exports[0].files[0].retained = null; rebind(f); return f; }, expected: response("evidence_rejected", "capture_unverified") },
    { build: () => { const f = usable(); f.p.observation = "unreachable"; f.p.session = null; f.p.context = null; f.p.boundary = null; f.p.statements = []; f.p.tombstones = null; f.p.revisions = null; return f; }, expected: response("evidence_incomplete", "source_unobserved") },
    { build: () => { const f = usable(); f.p.boundary!.s0_seq = f.p.boundary!.s1_seq = 9; return f; }, expected: response("reconciliation_stopped", "source_discontinuity") },
  ];
  for (const { build, expected } of cases) { const f = build(); f.g.artifacts[0].stage_path = "synthetic-secret-private-path"; expect(runRestoreReconciliationCli(argv(f), read(f))).toEqual(expected); expect(runRestoreBaselineCli(argv(f), read(f))).toEqual(expected); }
});
it("stops at each unreadable protected input with fixed response and no exception echo", () => {
  const f = usable(); for (const failed of ["capture", "manifest", "graph", "packet"]) { const reader = vi.fn((p: string) => { if (p === failed) throw new Error("synthetic-private-exception"); return read(f)(p); }); expect(runRestoreBaselineCli(argv(f), reader)).toEqual(response("evidence_rejected", "unreadable")); expect(reader.mock.calls.at(-1)).toEqual([failed]); }
  expect(runRestoreBaselineCli(argv(f), (p) => p === "manifest" ? new Uint8Array() : read(f)(p))).toEqual(response("evidence_rejected", "unreadable"));
});
it("emits only the fixed pending response after valid usage", () => { const f = fixture(); expect(runRestoreBaselineCli(argv(f), read(f))).toEqual(response("evidence_incomplete", "artifact_path_unrecognised")); });
function disk(f: Fixture, dir: string) { const a = argv(f); for (let i = 23; i < 30; i += 2) { const name = a[i], file = join(dir, name); writeFileSync(file, read(f)(name)); a[i] = file; } return a; }
it("direct and symlink subprocess entries never modify protected files or disclose baseline bytes", () => {
  const dir = mkdtempSync(join(tmpdir(), "baseline-cli-")); try {
    const f = usable(), args = disk(f, dir), alias = join(dir, "alias.mts"); symlinkSync(join(process.cwd(), entry), alias);
    const before = readdirSync(dir).map((p) => [p, hash(readFileSync(join(dir, p)))]);
    for (const script of [entry, alias]) for (const params of [args, [], [...args, "--output", "relative-forbidden"]]) {
      const r = spawnSync(process.execPath, ["--experimental-strip-types", script, ...params], { cwd: process.cwd(), env: { NODE_ENV: "test" }, encoding: "utf8", timeout: 5000 }); expect(r.error).toBeUndefined(); expect(r.signal).toBeNull(); expect({ exit: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual(params.length === 30 ? runRestoreBaselineCli(argv(f), read(f)) : { exit: 2, stdout: "", stderr: usage });
    }
    expect(readdirSync(dir).map((p) => [p, hash(readFileSync(join(dir, p)))])).toEqual(before);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
it("instrumented direct entry covers streams and silent import with no read or write side effects", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baseline-import-")), saved = process.argv, exit = process.exitCode;
  const out = vi.spyOn(process.stdout, "write").mockReturnValue(true), err = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  try {
    const f = usable(), args = disk(f, dir); vi.resetModules(); process.argv = [process.execPath, join(process.cwd(), entry), ...args]; await import("../scripts/c4/restore-baseline-cli.mts"); expect(out.mock.calls).toEqual([[runRestoreBaselineCli(argv(f), read(f)).stdout]]); expect(err.mock.calls).toEqual([[""]]); expect(process.exitCode).toBe(0);
    for (const a of [[process.execPath], [process.execPath, join(dir, "absent.mts")], [process.execPath, join(process.cwd(), "tests/c4-restore-fixture.ts")]]) { out.mockClear(); err.mockClear(); vi.resetModules(); process.argv = a; await import("../scripts/c4/restore-baseline-cli.mts"); expect(out).not.toHaveBeenCalled(); expect(err).not.toHaveBeenCalled(); }
  } finally { process.argv = saved; process.exitCode = exit; out.mockRestore(); err.mockRestore(); rmSync(dir, { recursive: true, force: true }); }
});

it("P01 checks the specified witness", () => { const f = usable(), reader = vi.fn(read(f)), publish = vi.fn((): PublicationOutcome => ({ verdict: "publication_failed", reason: "failed_before_publish", temp: "clean", exit: 1 })); for (const extra of [["--output", "relative"], ["--output", "/private//bad"], ["--output", "/private/../bad"], ["--output", "/private/"], ["--output", "/private/\nbad"], ["--wrong", "/private/file"], ["--output", "/private/file", "--output", "/private/other"]]) expect(runRestoreBaselineCli([...argv(f), ...extra], reader, publish)).toEqual({ exit: 2, stdout: "", stderr: usage }); expect(reader).not.toHaveBeenCalled(); expect(publish).not.toHaveBeenCalled(); });
it("P02 checks the specified witness", () => { const f = usable(), publish = vi.fn((): PublicationOutcome => ({ verdict: "baseline_published", temp: "clean", exit: 0 })), spy = vi.spyOn(derivation, "deriveBaseline").mockReturnValue({ verdict: { verdict: "baseline_derived", baseline: "a".repeat(64) } }); try { runRestoreBaselineCli([...argv(f), "--output", "/synthetic-private/output"], read(f), publish); expect(publish).not.toHaveBeenCalled(); } finally { spy.mockRestore(); } });
it("P14 checks the specified witness", () => { const f = usable(), outcome = { verdict: "baseline_published" as const, temp: "clean" as const, exit: 0 as const, diagnostic: "synthetic-protected-path-errno-bytes" }; const result = runRestoreBaselineCli([...argv(f), "--output", "/synthetic-private/output"], read(f), () => outcome); expect(result).toEqual({ exit: 0, stdout: '{"verdict":"baseline_published","baseline":"7a9efc12cd20fe93334f9d51bc1694a384b9eca3529c97e5ea0d82f8baf8cc77","temp":"clean"}\n', stderr: "" }); });
it("does not call publication without opt-in or after rejected, stopped and pending input", () => {
  const f = usable(), publish = vi.fn(); expect(runRestoreBaselineCli(argv(f), read(f), publish).exit).toBe(0); expect(publish).not.toHaveBeenCalled();
  const rejected = usable(); rejected.u.exports[0].files[0].retained = null; rebind(rejected); const stopped = usable(); stopped.p.boundary!.s0_seq = stopped.p.boundary!.s1_seq = 9;
  const pending = usable(); pending.p.observation = "unreachable"; pending.p.session = null; pending.p.context = null; pending.p.boundary = null; pending.p.statements = []; pending.p.tombstones = null; pending.p.revisions = null;
  for (const g of [rejected, stopped, pending, fixture()]) { const expected = runRestoreBaselineCli(argv(g), read(g)); expect(runRestoreBaselineCli([...argv(g), "--output", "/synthetic-private/output"], read(g), publish)).toEqual(expected); } expect(publish).not.toHaveBeenCalled();
});
it("supplies exact canonical bytes and preserves all fixed warning envelopes", () => {
  const f = usable(), publish = vi.fn((destination: string, bytes: Uint8Array): PublicationOutcome => { void destination; void bytes; return { verdict: "baseline_published", temp: "clean", exit: 0 }; }); runRestoreBaselineCli([...argv(f), "--output", "/synthetic-private/output"], read(f), publish); expect(publish.mock.calls[0][0]).toBe("/synthetic-private/output"); expect(hash(publish.mock.calls[0][1])).toBe("7a9efc12cd20fe93334f9d51bc1694a384b9eca3529c97e5ea0d82f8baf8cc77");
  for (const outcome of [{ verdict: "publication_failed", reason: "exists", temp: "clean", exit: 1 }, { verdict: "publication_failed", reason: "failed_before_publish", temp: "retained", exit: 1 }, { verdict: "publication_failed", reason: "unsupported_platform", temp: "clean", exit: 1 }, { verdict: "baseline_published", temp: "retained", exit: 1 }, { verdict: "baseline_published_unsynced", temp: "clean", exit: 1 }, { verdict: "baseline_published_unsynced", temp: "retained", exit: 1 }] satisfies PublicationOutcome[]) { const publicValue = outcome.verdict === "publication_failed" ? { verdict: outcome.verdict, reason: outcome.reason, temp: outcome.temp } : { verdict: outcome.verdict, baseline: "7a9efc12cd20fe93334f9d51bc1694a384b9eca3529c97e5ea0d82f8baf8cc77", temp: outcome.temp }; expect(runRestoreBaselineCli([...argv(f), "--output", "/synthetic-private/output"], read(f), () => outcome)).toEqual({ exit: 1, stdout: JSON.stringify(publicValue) + "\n", stderr: "" }); }
});
it("publishes through native direct and symlink entries with exact bytes and refuses repeat output", () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "publication-cli-"))); chmodSync(dir, 0o700); try { const f = usable(), args = disk(f, dir), alias = join(dir, "alias.mts"); symlinkSync(join(process.cwd(), entry), alias); for (const [i, script] of [entry, alias].entries()) { const out = join(dir, "output " + i), run = () => spawnSync(process.execPath, ["--experimental-strip-types", script, ...args, "--output", out], { cwd: process.cwd(), env: { NODE_ENV: "test" }, encoding: "utf8", timeout: 5000 }); const r = run(); expect(r.error).toBeUndefined(); expect(r.status).toBe(0); expect(r.stderr).toBe(""); expect(r.stdout).toBe('{"verdict":"baseline_published","baseline":"7a9efc12cd20fe93334f9d51bc1694a384b9eca3529c97e5ea0d82f8baf8cc77","temp":"clean"}\n'); expect(hash(readFileSync(out))).toBe("7a9efc12cd20fe93334f9d51bc1694a384b9eca3529c97e5ea0d82f8baf8cc77"); expect(run().stdout).toBe('{"verdict":"publication_failed","reason":"exists","temp":"clean"}\n'); } } finally { rmSync(dir, { recursive: true, force: true }); }
});
