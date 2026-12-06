/** Same-directory, no-overwrite publication within an operator-selected private boundary. */
import { constants, openSync, fstatSync, fchmodSync, writeSync, fsyncSync, closeSync, linkSync, unlinkSync, realpathSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { basename, dirname, join } from "node:path";
export type TempState = "clean" | "retained";
export type PublicationOutcome = { verdict: "publication_failed"; reason: "exists" | "failed_before_publish" | "unsupported_platform"; temp: TempState; exit: 1 } | { verdict: "baseline_published" | "baseline_published_unsynced"; temp: TempState; exit: 0 | 1 };
/** Consumer-owned local operations; descriptors and flags stay inside this adapter. */
export interface PublicationFs {
  realpath(path: string): string;
  openDirectory(path: string): number;
  directory(fd: number): { directory: boolean; uid: number; mode: number };
  create(path: string, flags: number, mode: number): number;
  chmod(fd: number, mode: number): void;
  write(fd: number, bytes: Uint8Array, offset: number, length: number): number;
  sync(fd: number): void;
  close(fd: number): void;
  link(source: string, destination: string): void;
  unlink(path: string): void;
}
export type PublicationDependencies = { platform: string; user: () => number; name: () => string; fs: PublicationFs };
/** Native local implementation, also usable under deterministic synthetic test seams. */
export const nativePublication: PublicationDependencies = {
  platform: process.platform, user: () => process.geteuid!(), name: randomUUID,
  fs: { realpath: realpathSync, openDirectory: (p) => openSync(p, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW), directory: (fd) => { const s = fstatSync(fd); return { directory: s.isDirectory(), uid: s.uid, mode: s.mode }; }, create: openSync, chmod: fchmodSync, write: (fd, bytes, offset, length) => writeSync(fd, bytes, offset, length, null), sync: fsyncSync, close: closeSync, link: linkSync, unlink: unlinkSync },
};
/** Accept canonical absolute spelling only; ordinary spaces remain literal. */
export function validOutputPath(path: string): boolean {
  return path.startsWith("/") && !/[\u0000-\u001f\u007f-\u009f]/u.test(path) && path.slice(1).split("/").every((part) => part.length > 0 && part !== "." && part !== "..");
}
const exists = (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "EEXIST";
/** Publish only supplied canonical bytes, preserving any pre-existing destination. */
export function publishCanonical(destination: string, bytes: Uint8Array, deps: PublicationDependencies = nativePublication): PublicationOutcome {
  const fail = (reason: "exists" | "failed_before_publish" | "unsupported_platform", temp: TempState = "clean"): PublicationOutcome => ({ verdict: "publication_failed", reason, temp, exit: 1 });
  if (deps.platform !== "linux" && deps.platform !== "darwin") return fail("unsupported_platform"); // P03
  let directory: number | undefined, file: number | undefined, temporary: string | undefined;
  let linked = false, clean = true, durable = true, reason: "exists" | "failed_before_publish" = "failed_before_publish";
  try {
    if (!validOutputPath(destination)) throw new Error();
    const parent = dirname(destination);
    if (deps.fs.realpath(parent) !== parent) throw new Error();
    directory = deps.fs.openDirectory(parent);
    const stat = deps.fs.directory(directory);
    if (!stat.directory || stat.uid !== deps.user() || (stat.mode & 0o077) !== 0) throw new Error(); // P04
    const nonce = deps.name();
    if (typeof nonce !== "string" || !/^[0-9A-Za-z_-]+$/.test(nonce)) throw new Error();
    // ASCII ! stays significant under native case/canonical normalization. NFKD
    // is conservative namespace inspection only; the destination stays literal.
    const prefix = basename(destination).normalize("NFKD").includes("!") ? ".restore-baseline-" : ".!restore-baseline-"; // P15
    const candidate = join(parent, prefix + nonce + ".tmp");
    file = deps.fs.create(candidate, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600); // P05
    temporary = candidate;
    deps.fs.chmod(file, 0o600); // P06
    let offset = 0;
    while (offset < bytes.length) {
      const progress = deps.fs.write(file, bytes, offset, bytes.length - offset);
      if (!Number.isInteger(progress) || progress <= 0 || progress > bytes.length - offset) throw new Error(); // P07
      offset += progress;
    }
    deps.fs.sync(file); // P08
    const completed = file; file = undefined; deps.fs.close(completed);
    try { deps.fs.link(temporary, destination); linked = true; } catch (error) { reason = exists(error) ? "exists" : "failed_before_publish"; } // P09
  } catch { /* Fixed pre-link failure; protected diagnostics never leave the adapter. */ }
  finally {
    if (file !== undefined) { try { deps.fs.close(file); } catch { /* No publication after a failed copy. */ } }
    if (temporary !== undefined) { try { deps.fs.unlink(temporary); } catch { clean = false; } } // P10
    if (directory !== undefined) {
      if (linked) { try { deps.fs.sync(directory); } catch { durable = false; } } // P12
      try { deps.fs.close(directory); } catch { if (linked) durable = false; }
    }
  }
  const temp: TempState = clean ? "clean" : "retained";
  if (!linked) return fail(reason, temp);
  if (!durable) return { verdict: "baseline_published_unsynced", temp, exit: 1 }; // P13
  return { verdict: "baseline_published", temp, exit: clean ? 0 : 1 }; // P11
}
