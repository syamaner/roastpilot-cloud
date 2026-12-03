import { constants, chmodSync, existsSync, mkdtempSync, readFileSync, realpathSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { spawn } from "node:child_process";
import { describe, expect, it, vi } from "vitest";
import { nativePublication, publishCanonical, validOutputPath, type PublicationDependencies } from "../scripts/c4/atomic-publish.mts";
const bytes = new TextEncoder().encode('{"synthetic":"canonical"}\n');
const destination = "/synthetic-private/result";
const fail = (reason = "failed_before_publish", temp = "clean") => ({ verdict: "publication_failed", reason, temp, exit: 1 });
const success = (temp = "clean", exit = 0) => ({ verdict: "baseline_published", temp, exit });
function fake() {
  const events: string[] = [];
  const fs = { realpath: vi.fn((p: string) => p), openDirectory: vi.fn(() => 10), directory: vi.fn(() => ({ directory: true, uid: 42, mode: 0o40700 })), create: vi.fn(() => 11), chmod: vi.fn(() => { events.push("chmod"); }), write: vi.fn((_fd: number, _bytes: Uint8Array, _offset: number, length: number) => { events.push("write"); return length; }), sync: vi.fn((fd: number) => { events.push("sync" + fd); }), close: vi.fn((fd: number) => { events.push("close" + fd); }), link: vi.fn(() => { events.push("link"); }), unlink: vi.fn(() => { events.push("unlink"); }) };
  return { events, fs, deps: { platform: "linux", user: () => 42, name: () => "fixed", fs } satisfies PublicationDependencies };
}
function scratch() { const dir = realpathSync(mkdtempSync(join(tmpdir(), "synthetic-publish-"))); chmodSync(dir, 0o700); return dir; }
it("admits only absolute canonical spelling, with literal ordinary whitespace", () => {
  for (const p of ["/private/file", "/private/space name", "/private/ leading "]) expect(validOutputPath(p)).toBe(true);
  for (const p of ["", "/", "file", "//private/file", "/private//file", "/private/./file", "/private/../file", "/private/file/", "/private/\nfile", "/private/\u0085file", "/private/\0file"]) expect(validOutputPath(p)).toBe(false);
});
it("P03 checks the specified witness", () => { const f = fake(); f.deps.platform = "win32"; expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail("unsupported_platform")); expect(f.fs.realpath).not.toHaveBeenCalled(); });
it("P04 checks the specified witness", () => { const f = fake(); f.fs.directory.mockReturnValue({ directory: true, uid: 99, mode: 0o40700 }); expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail()); expect(f.fs.create).not.toHaveBeenCalled(); });
it("P05 checks the specified witness", () => { const f = fake(); f.fs.create.mockImplementation(() => { throw { code: "EEXIST" }; }); expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail()); expect(f.fs.create).toHaveBeenCalledWith("/synthetic-private/.!restore-baseline-fixed.tmp", constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600); expect(f.fs.unlink).not.toHaveBeenCalled(); });
it("P06 checks the specified witness", () => { const f = fake(); expect(publishCanonical(destination, bytes, f.deps)).toEqual(success()); expect(f.fs.chmod).toHaveBeenCalledWith(11, 0o600); });
it("P07 checks the specified witness", () => { const f = fake(); f.fs.write.mockReturnValueOnce(0).mockReturnValue(bytes.length); expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail()); expect(f.fs.write).toHaveBeenCalledTimes(1); expect(f.fs.link).not.toHaveBeenCalled(); });
it("P08 checks the specified witness", () => { const f = fake(); expect(publishCanonical(destination, bytes, f.deps)).toEqual(success()); expect(f.events).toEqual(["chmod", "write", "sync11", "close11", "link", "unlink", "sync10", "close10"]); });
it("P09 checks the specified witness", () => { const f = fake(); f.fs.link.mockImplementation(() => { throw { code: "EEXIST" }; }); expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail("exists")); expect(f.fs.unlink).toHaveBeenCalledWith("/synthetic-private/.!restore-baseline-fixed.tmp"); });
it("P10 checks the specified witness", () => { const f = fake(); f.fs.write.mockImplementation(() => { throw new Error("synthetic protected content"); }); expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail()); expect(f.fs.unlink.mock.calls).toEqual([["/synthetic-private/.!restore-baseline-fixed.tmp"]]); });
it("P11 checks the specified witness", () => { const f = fake(); f.fs.unlink.mockImplementation(() => { throw new Error(); }); expect(publishCanonical(destination, bytes, f.deps)).toEqual(success("retained", 1)); expect(f.fs.sync).toHaveBeenCalledWith(10); expect(f.fs.close).toHaveBeenCalledWith(10); });
it("P12 checks the specified witness", () => { const f = fake(); f.fs.sync.mockImplementation((fd) => { if (fd === 10) throw new Error(); }); expect(publishCanonical(destination, bytes, f.deps)).toEqual({ verdict: "baseline_published_unsynced", temp: "clean", exit: 1 }); });
describe("post-link precedence", () => {
  it("P13 checks the specified witness", () => { const f = fake(); f.fs.unlink.mockImplementation(() => { throw new Error(); }); f.fs.sync.mockImplementation((fd) => { if (fd === 10) throw new Error(); }); expect(publishCanonical(destination, bytes, f.deps)).toEqual({ verdict: "baseline_published_unsynced", temp: "retained", exit: 1 }); });
});
it("covers pre-link operation failures, invalid progress and owned cleanup failures", () => {
  for (const stage of ["realpath", "openDirectory", "directory", "create", "chmod", "write"] as const) { const f = fake(); f.fs[stage].mockImplementation(() => { throw new Error("synthetic-secret"); }); expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail()); expect(f.fs.link).not.toHaveBeenCalled(); }
  for (const value of [-1, NaN, Infinity, 1.5, bytes.length + 1]) { const f = fake(); f.fs.write.mockReturnValue(value); expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail()); }
  for (const stage of ["sync", "close"] as const) { const f = fake(); f.fs[stage].mockImplementation((fd) => { if (fd === 11) throw new Error(); }); expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail()); expect(f.fs.link).not.toHaveBeenCalled(); }
  const f = fake(); f.fs.write.mockImplementation(() => { throw new Error(); }); f.fs.close.mockImplementation(() => { throw new Error(); }); f.fs.unlink.mockImplementation(() => { throw new Error(); }); expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail("failed_before_publish", "retained"));
});
it("closes even after pre-link failures and distinguishes all link error classes", () => {
  for (const error of [null, "synthetic", {}, { code: "EPERM" }, { code: 1 }]) { const f = fake(); f.fs.link.mockImplementation(() => { throw error; }); expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail()); expect(f.fs.close).toHaveBeenCalledWith(10); }
  const f = fake(); f.fs.close.mockImplementation(() => { throw new Error(); }); f.fs.directory.mockReturnValue({ directory: false, uid: 42, mode: 0o40700 }); expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail());
});
it("requires canonical private directory identity and checks both supported platforms", () => {
  for (const stat of [{ directory: false, uid: 42, mode: 0o40700 }, { directory: true, uid: 42, mode: 0o40710 }]) { const f = fake(); f.fs.directory.mockReturnValue(stat); expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail()); }
  const f = fake(); f.fs.realpath.mockReturnValue("/different"); expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail()); expect(f.fs.openDirectory).not.toHaveBeenCalled();
  const g = fake(); g.deps.platform = "darwin"; expect(publishCanonical(destination, bytes, g.deps)).toEqual(success()); expect(publishCanonical("relative", bytes, g.deps)).toEqual(fail());
});
it("loops partial writes and reports directory close failures after attempting sync", () => {
  const f = fake(); f.fs.write.mockReturnValueOnce(2).mockReturnValueOnce(bytes.length - 2); expect(publishCanonical(destination, bytes, f.deps)).toEqual(success()); expect(f.fs.write.mock.calls.map((c) => c.slice(2))).toEqual([[0, bytes.length], [2, bytes.length - 2]]);
  const g = fake(); g.fs.close.mockImplementation((fd) => { if (fd === 10) throw new Error(); }); expect(publishCanonical(destination, bytes, g.deps)).toEqual({ verdict: "baseline_published_unsynced", temp: "clean", exit: 1 });
});
it("native publication has exact bytes/mode and no destination visibility before full copy", () => {
  const dir = scratch(); try {
    const out = join(dir, "result with space"), original = bytes.slice(); let observations = 0;
    const deps = { ...nativePublication, fs: { ...nativePublication.fs, write: (fd: number, b: Uint8Array, offset: number, length: number) => { expect(existsSync(out)).toBe(false); observations++; return nativePublication.fs.write(fd, b, offset, Math.min(length, 3)); } } };
    expect(publishCanonical(out, bytes, deps)).toEqual(success()); expect(observations).toBeGreaterThan(1); expect(readFileSync(out)).toEqual(Buffer.from(original)); expect(statSync(out).mode & 0o777).toBe(0o600); expect(readdirSync(dir)).toEqual(["result with space"]); expect(bytes).toEqual(original);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
it("native collisions preserve existing file, dangling symlink and foreign staging collision", () => {
  const dir = scratch(); try {
    const out = join(dir, "existing"); writeFileSync(out, "synthetic existing"); expect(publishCanonical(out, bytes)).toEqual(fail("exists")); expect(readFileSync(out, "utf8")).toBe("synthetic existing");
    const dangling = join(dir, "dangling"); symlinkSync(join(dir, "absent"), dangling); expect(publishCanonical(dangling, bytes)).toEqual(fail("exists")); expect(statSync(out).isFile()).toBe(true);
    const temp = join(dir, ".!restore-baseline-fixed.tmp"); writeFileSync(temp, "foreign staging"); expect(publishCanonical(join(dir, "new"), bytes, { ...nativePublication, name: () => "fixed" })).toEqual(fail()); expect(readFileSync(temp, "utf8")).toBe("foreign staging");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
it("native admission rejects missing, symlinked and shared parents", () => {
  const dir = scratch(); try {
    expect(publishCanonical(join(dir, "missing", "result"), bytes)).toEqual(fail()); const alias = join(dir, "alias"); symlinkSync(dir, alias); expect(publishCanonical(join(alias, "result"), bytes)).toEqual(fail()); chmodSync(dir, 0o750); expect(publishCanonical(join(dir, "result"), bytes)).toEqual(fail());
  } finally { chmodSync(dir, 0o700); rmSync(dir, { recursive: true, force: true }); }
});
it("native post-link failures keep the complete output and report exact cleanup/sync state", () => {
  const dir = scratch(); try {
    for (const [cleanup, sync, close] of [[true, false, false], [false, true, false], [false, false, true], [true, true, true]]) {
      const out = join(dir, `result-${cleanup}-${sync}-${close}`); let directory = -1;
      const fs = { ...nativePublication.fs, openDirectory: (p: string) => { directory = nativePublication.fs.openDirectory(p); return directory; }, unlink: (p: string) => { if (cleanup) throw new Error(); nativePublication.fs.unlink(p); }, sync: (fd: number) => { if (sync && fd === directory) throw new Error(); nativePublication.fs.sync(fd); }, close: (fd: number) => { nativePublication.fs.close(fd); if (close && fd === directory) throw new Error(); } };
      const r = publishCanonical(out, bytes, { ...nativePublication, fs }); expect(r).toEqual({ verdict: sync || close ? "baseline_published_unsynced" : "baseline_published", temp: cleanup ? "retained" : "clean", exit: 1 }); expect(readFileSync(out)).toEqual(Buffer.from(bytes));
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
it("two native processes produce one complete winner and one no-replace collision", async () => {
  const dir = scratch(); try {
    const out = join(dir, "winner"), url = new URL("../scripts/c4/atomic-publish.mts", import.meta.url).href;
    const code = `import {publishCanonical} from ${JSON.stringify(url)}; process.stdout.write(JSON.stringify(publishCanonical(process.argv[1], new TextEncoder().encode('synthetic concurrent bytes\\n'))));`;
    const run = () => new Promise<unknown>((resolve, reject) => { const child = spawn(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", code, out], { env: { NODE_ENV: "test" } }); let stdout = "", stderr = ""; child.stdout.on("data", (c) => { stdout += c; }); child.stderr.on("data", (c) => { stderr += c; }); child.on("error", reject); child.on("close", (status) => { try { expect(status).toBe(0); expect(stderr).toBe(""); resolve(JSON.parse(stdout)); } catch (e) { reject(e); } }); });
    const result = await Promise.all([run(), run()]); expect(result).toContainEqual(success()); expect(result).toContainEqual(fail("exists")); expect(readFileSync(out, "utf8")).toBe("synthetic concurrent bytes\n"); expect(readdirSync(dir)).toEqual(["winner"]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it("native publication stays invisible while a deterministic partial-copy seam is blocked", async () => {
  const dir = scratch(); try {
    const out = join(dir, "blocked-result"), url = new URL("../scripts/c4/atomic-publish.mts", import.meta.url).href;
    const code = `import {publishCanonical,nativePublication} from ${JSON.stringify(url)}; import {readSync} from 'node:fs'; let first=true; const fs={...nativePublication.fs,write(fd,b,o,n){if(first){first=false; const written=nativePublication.fs.write(fd,b,o,3); process.stdout.write('ready\\n'); readSync(0,new Uint8Array(1),0,1,null); return written;} return nativePublication.fs.write(fd,b,o,n);}}; const result=publishCanonical(process.argv[1],new TextEncoder().encode('synthetic blocked bytes\\n'),{...nativePublication,fs}); process.stdout.write(JSON.stringify(result));`;
    await new Promise<void>((resolve, reject) => { const child = spawn(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", code, out], { env: { NODE_ENV: "test" } }); let stdout = "", stderr = "", released = false; child.stdout.on("data", (chunk) => { stdout += chunk; if (!released && stdout.startsWith("ready\n")) { try { expect(existsSync(out)).toBe(false); const staging = readdirSync(dir); expect(staging).toHaveLength(1); expect(readFileSync(join(dir, staging[0]), "utf8")).toBe("syn"); released = true; child.stdin.end("x"); } catch (e) { child.kill(); reject(e); } } }); child.stderr.on("data", (chunk) => { stderr += chunk; }); child.on("error", reject); child.on("close", (status) => { try { expect(status).toBe(0); expect(stderr).toBe(""); expect(released).toBe(true); expect(JSON.parse(stdout.slice("ready\n".length))).toEqual(success()); expect(readFileSync(out, "utf8")).toBe("synthetic blocked bytes\n"); resolve(); } catch (e) { reject(e); } }); });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it("P15 checks the specified witness", () => {
  for (const name of [".restore-baseline-fixed.tmp", ".RESTORE-BASELINE-FIXED.TMP", ".!restore-baseline-fixed.tmp", ".!RESTORE-BASELINE-FIXED.TMP", ".！restore-baseline-fixed.tmp", "ordinary output"]) {
    const dir = scratch(); try {
      const out = join(dir, name), observed: boolean[] = [], staging: string[] = [];
      const fs = { ...nativePublication.fs, create: (p: string, flags: number, mode: number) => { staging.push(p); return nativePublication.fs.create(p, flags, mode); }, write: (fd: number, b: Uint8Array, offset: number, length: number) => { observed.push(existsSync(out)); return nativePublication.fs.write(fd, b, offset, length); } };
      const result = publishCanonical(out, bytes, { ...nativePublication, name: () => "fixed", fs });
      expect(observed, "P15 final-name visibility").not.toContain(true); expect(observed.length).toBeGreaterThan(0);
      expect(result).toEqual(success()); expect(staging).toHaveLength(1);
      expect(basename(staging[0]).normalize("NFKD").toLowerCase()).not.toBe(name.normalize("NFKD").toLowerCase());
      expect(basename(staging[0]).includes("!")).not.toBe(name.normalize("NFKD").includes("!"));
      expect(readFileSync(out)).toEqual(Buffer.from(bytes)); expect(statSync(out).mode & 0o777).toBe(0o600); expect(readdirSync(dir)).toEqual([name]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
});
it("rejects invalid injected nonces before create, without restricting operator filenames", () => {
  for (const nonce of ["", "bad!nonce", "bad/nonce", "bad\\nonce", "bad\nnonce", undefined]) { const f = fake(); f.deps.name = () => nonce as unknown as string; expect(publishCanonical(destination, bytes, f.deps)).toEqual(fail()); expect(f.fs.create).not.toHaveBeenCalled(); expect(f.fs.unlink).not.toHaveBeenCalled(); expect(f.fs.close).toHaveBeenCalledWith(10); }
});
