import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";

import { runCaptureEvidenceCli } from "../scripts/c4/capture-evidence-cli.mts";
import { canonical, expected, fixture, hash, manifestBytes } from "./c4-capture-fixture";

const entry = "scripts/c4/capture-evidence-cli.mts";
const usage = "usage: capture-evidence-cli --expected-cloud-commit <40-hex> --expected-plan-commit <40-hex> --expected-source-db <ROASTPILOT|ROASTPILOT_DEV> --expected-backup <64-hex> --manifest <manifest-file> <evidence-file>\n";
const args = (evidence = "synthetic-evidence.json", manifest = "synthetic-manifest") => [
  "--expected-cloud-commit", expected.cloud, "--expected-plan-commit", expected.plan,
  "--expected-source-db", expected.sourceDb, "--expected-backup", expected.backup, "--manifest", manifest, evidence,
];
const unreadable = { exit: 1, stdout: '{"verdict":"evidence_rejected","reason":"unreadable"}\n', stderr: "" };
const read = (file: string) => file === "synthetic-manifest" ? manifestBytes : canonical(fixture());

it("C01 accepts the original manifest", () => {
  const bytes = canonical(fixture());
  expect(runCaptureEvidenceCli(args(), read)).toEqual({
    exit: 0, stdout: JSON.stringify({ verdict: "evidence_structurally_complete", capture: hash(bytes) }) + "\n", stderr: "",
  });
});

it("C02 rejects the specified witness", () => {
  const argv = args();
  argv[7] += "\n";
  expect(runCaptureEvidenceCli(argv, read)).toEqual({ exit: 2, stdout: "", stderr: usage });
});

it("C03 rejects the specified witness", () => {
  const argv = args();
  argv[5] += "\n";
  expect(runCaptureEvidenceCli(argv, read)).toEqual({ exit: 2, stdout: "", stderr: usage });
});

it("C04 rejects the specified witness", () => {
  const bytes = new Uint8Array();
  const input = fixture();
  input.manifest = hash(bytes);
  expect(runCaptureEvidenceCli(args(), (file) => file === "synthetic-manifest" ? bytes : canonical(input))).toEqual(unreadable);
});

it("binds the exact original manifest and reads evidence first", () => {
  const reader = vi.fn((file: string) => file === "synthetic-manifest" ? new TextEncoder().encode("substitute") : canonical(fixture()));
  expect(runCaptureEvidenceCli(args(), reader)).toEqual({
    exit: 1, stdout: '{"verdict":"evidence_rejected","reason":"binding_mismatch"}\n', stderr: "",
  });
  expect(reader.mock.calls).toEqual([["synthetic-evidence.json"], ["synthetic-manifest"]]);
});

it("returns fixed unreadable outcomes for either read failure", () => {
  for (const target of ["synthetic-evidence.json", "synthetic-manifest"]) {
    expect(runCaptureEvidenceCli(args(), (file) => {
      if (file === target) throw new Error("synthetic private error");
      return read(file);
    })).toEqual(unreadable);
  }
});

it("rejects all ASCII argv negatives before reading", () => {
  const reader = vi.fn(read);
  const replacements: [number, string][] = [
    [1, expected.cloud + "\n"], [1, expected.cloud + "\r\n"], [1, " " + expected.cloud],
    [1, expected.cloud.toUpperCase()], [1, "a".repeat(39)], [1, "a".repeat(41)], [1, "０".repeat(40)],
    [5, "roastpilot_dev"], [5, "ROASTPILOT_DEV\n"], [0, "--expected-plan-commit"],
    [7, expected.backup.toUpperCase().replace("0", "A")], [9, ""], [10, ""],
  ];
  for (const [index, value] of replacements) {
    const argv = args();
    argv[index] = value;
    expect(runCaptureEvidenceCli(argv, reader)).toEqual({ exit: 2, stdout: "", stderr: usage });
  }
  for (const argv of [[], args().slice(1), [...args(), "extra"]]) {
    expect(runCaptureEvidenceCli(argv, reader)).toEqual({ exit: 2, stdout: "", stderr: usage });
  }
  expect(reader).not.toHaveBeenCalled();
});

it("runs the documented and symlinked entry with real synthetic files", () => {
  const directory = mkdtempSync(join(tmpdir(), "c4-capture-cli-"));
  try {
    const evidence = join(directory, "evidence.json");
    const manifest = join(directory, "manifest");
    const alias = join(directory, "entry.mts");
    const bytes = canonical(fixture());
    writeFileSync(evidence, bytes);
    writeFileSync(manifest, manifestBytes);
    symlinkSync(join(process.cwd(), entry), alias);
    for (const script of [entry, alias]) {
      for (const [parameters, status, stdout, stderr] of [
        [args(evidence, manifest), 0, JSON.stringify({ verdict: "evidence_structurally_complete", capture: hash(bytes) }) + "\n", ""],
        [args(join(directory, "absent"), manifest), 1, unreadable.stdout, ""],
        [[], 2, "", usage],
      ] as const) {
        const result = spawnSync(process.execPath, ["--experimental-strip-types", script, ...parameters], {
          cwd: process.cwd(), env: { NODE_ENV: "test" }, encoding: "utf8", timeout: 5000,
        });
        expect(result.error).toBeUndefined();
        expect(result.signal).toBeNull();
        expect({ status: result.status, stdout: result.stdout, stderr: result.stderr }).toEqual({ status, stdout, stderr });
      }
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

it("imports silently without a process entry and restores process state", async () => {
  const argv = process.argv;
  const exit = process.exitCode;
  const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  try {
    vi.resetModules();
    process.argv = [process.execPath];
    await import("../scripts/c4/capture-evidence-cli.mts");
    expect(stdout).not.toHaveBeenCalled();
    expect(stderr).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(exit);
  } finally {
    process.argv = argv;
    process.exitCode = exit;
    stdout.mockRestore();
    stderr.mockRestore();
  }
});

it("dispatches through the instrumented direct entry and writes the exact verdict", async () => {
  const directory = mkdtempSync(join(tmpdir(), "c4-capture-dispatch-"));
  const argv = process.argv;
  const exit = process.exitCode;
  const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  try {
    const evidence = join(directory, "evidence.json");
    const manifest = join(directory, "manifest");
    const bytes = canonical(fixture());
    writeFileSync(evidence, bytes);
    writeFileSync(manifest, manifestBytes);
    vi.resetModules();
    process.argv = [process.execPath, join(process.cwd(), entry), ...args(evidence, manifest)];
    process.exitCode = undefined;
    await import("../scripts/c4/capture-evidence-cli.mts");
    expect(stdout.mock.calls).toEqual([[
      JSON.stringify({ verdict: "evidence_structurally_complete", capture: hash(bytes) }) + "\n",
    ]]);
    expect(stderr.mock.calls).toEqual([[""]]);
    expect(process.exitCode).toBe(0);
  } finally {
    process.argv = argv;
    process.exitCode = exit;
    stdout.mockRestore();
    stderr.mockRestore();
    rmSync(directory, { recursive: true, force: true });
  }
});

it("imports silently with a missing process entry path", async () => {
  const directory = mkdtempSync(join(tmpdir(), "c4-capture-import-"));
  const argv = process.argv;
  const exit = process.exitCode;
  const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  try {
    vi.resetModules();
    process.argv = [process.execPath, join(directory, "absent.mts")];
    await import("../scripts/c4/capture-evidence-cli.mts");
    expect(stdout).not.toHaveBeenCalled();
    expect(stderr).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(exit);
  } finally {
    process.argv = argv;
    process.exitCode = exit;
    stdout.mockRestore();
    stderr.mockRestore();
    rmSync(directory, { recursive: true, force: true });
  }
});
