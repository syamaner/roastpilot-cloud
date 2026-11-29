import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";

import { runPrefixEnumerationCli } from "../scripts/c4/prefix-enumeration-cli.mts";
import { canonical, expected, fixture, hash, mappingBytes } from "./c4-prefix-fixture";

const entry = "scripts/c4/prefix-enumeration-cli.mts";
const usage = "usage: prefix-enumeration-cli --expected-cloud-commit <40-hex> --expected-plan-commit <40-hex> --expected-source-db <ROASTPILOT|ROASTPILOT_DEV> --mapping <mapping-file> <evidence-file>\n";
const args = (evidence = "synthetic-evidence.json", mapping = "synthetic-mapping") => [
  "--expected-cloud-commit", expected.cloud, "--expected-plan-commit", expected.plan,
  "--expected-source-db", expected.sourceDb, "--mapping", mapping, evidence,
];
const unreadable = { exit: 1, stdout: '{"verdict":"evidence_rejected","reason":"unreadable"}\n', stderr: "" };
const read = (file: string) => file === "synthetic-mapping" ? mappingBytes : canonical(fixture());

it("C01 checks the specified witness", () => {
  const bytes = canonical(fixture());
  expect(runPrefixEnumerationCli(args(), read)).toEqual({
    exit: 0, stdout: JSON.stringify({ verdict: "evidence_structurally_complete", tombstoned_prefixes: 1, enumeration: hash(bytes) }) + "\n", stderr: "",
  });
});

it("C02 checks the specified witness", () => {
  const argv = args(); argv[5] += "\n";
  expect(runPrefixEnumerationCli(argv, read)).toEqual({ exit: 2, stdout: "", stderr: usage });
});

it("C03 checks the specified witness", () => {
  const bytes = new Uint8Array();
  const input = fixture();
  input.mapping = hash(bytes);
  expect(runPrefixEnumerationCli(args(), (file) => file === "synthetic-mapping" ? bytes : canonical(input))).toEqual(unreadable);
});

it("binds the exact original mapping and reads evidence first", () => {
  const reader = vi.fn((file: string) => file === "synthetic-mapping" ? new TextEncoder().encode("substitute") : canonical(fixture()));
  expect(runPrefixEnumerationCli(args(), reader)).toEqual({
    exit: 1, stdout: '{"verdict":"evidence_rejected","reason":"binding_mismatch"}\n', stderr: "",
  });
  expect(reader.mock.calls).toEqual([["synthetic-evidence.json"], ["synthetic-mapping"]]);
});

it("returns fixed unreadable outcomes for either read failure", () => {
  for (const target of ["synthetic-evidence.json", "synthetic-mapping"]) {
    expect(runPrefixEnumerationCli(args(), (file) => {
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
    [7, ""], [8, ""], [6, "--other"], [2, "--other"], [4, "--other"],
    [3, "b".repeat(39)], [3, "B".repeat(40)], [5, "ROASTPILOT_DEV\r\n"],
  ];
  for (const [index, value] of replacements) {
    const argv = args();
    argv[index] = value;
    expect(runPrefixEnumerationCli(argv, reader)).toEqual({ exit: 2, stdout: "", stderr: usage });
  }
  for (const argv of [[], args().slice(1), [...args(), "extra"]]) {
    expect(runPrefixEnumerationCli(argv, reader)).toEqual({ exit: 2, stdout: "", stderr: usage });
  }
  expect(reader).not.toHaveBeenCalled();
});

it("runs the documented and symlinked entry with real synthetic files", () => {
  const directory = mkdtempSync(join(tmpdir(), "c4-capture-cli-"));
  try {
    const evidence = join(directory, "evidence.json");
    const mapping = join(directory, "mapping");
    const alias = join(process.cwd(), "scripts/c4/.prefix-enumeration-test-alias.mts");
    const bytes = canonical(fixture());
    writeFileSync(evidence, bytes);
    writeFileSync(mapping, mappingBytes);
    symlinkSync(join(process.cwd(), entry), alias);
    for (const script of [entry, alias]) {
      for (const [parameters, status, stdout, stderr] of [
        [args(evidence, mapping), 0, JSON.stringify({ verdict: "evidence_structurally_complete", tombstoned_prefixes: 1, enumeration: hash(bytes) }) + "\n", ""],
        [args(join(directory, "absent"), mapping), 1, unreadable.stdout, ""],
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
    rmSync(join(process.cwd(), "scripts/c4/.prefix-enumeration-test-alias.mts"), { force: true });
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
    await import("../scripts/c4/prefix-enumeration-cli.mts");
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
    const mapping = join(directory, "mapping");
    const bytes = canonical(fixture());
    writeFileSync(evidence, bytes);
    writeFileSync(mapping, mappingBytes);
    vi.resetModules();
    process.argv = [process.execPath, join(process.cwd(), entry), ...args(evidence, mapping)];
    process.exitCode = undefined;
    await import("../scripts/c4/prefix-enumeration-cli.mts");
    expect(stdout.mock.calls).toEqual([[
      JSON.stringify({ verdict: "evidence_structurally_complete", tombstoned_prefixes: 1, enumeration: hash(bytes) }) + "\n",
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
    await import("../scripts/c4/prefix-enumeration-cli.mts");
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

it("accepts the other exact database token and reports pending without leaks", () => {
  const input = fixture(); input.source_db = "ROASTPILOT";
  const argv = args(); argv[5] = "ROASTPILOT";
  const result = runPrefixEnumerationCli(argv, (file) => file === "synthetic-mapping" ? mappingBytes : canonical(input));
  expect(result).toEqual({ exit: 0, stdout: JSON.stringify({ verdict: "evidence_structurally_complete", tombstoned_prefixes: 1, enumeration: hash(canonical(input)) }) + "\n", stderr: "" });
  input.listing.status = "not_observed"; input.listing.rows = 0; input.listing.entries = []; input.enumeration = [];
  expect(runPrefixEnumerationCli(argv, (file) => file === "synthetic-mapping" ? mappingBytes : canonical(input))).toEqual({ exit: 1, stdout: '{"verdict":"evidence_incomplete","reason":"listing_unobserved"}\n', stderr: "" });
});

it("rejects independent plan-token line endings and reordered complete flag/value pairs", () => {
  const reader = vi.fn(read);
  for (const suffix of ["\n", "\r\n"]) {
    const argv = args(); argv[3] += suffix;
    expect(runPrefixEnumerationCli(argv, reader)).toEqual({ exit: 2, stdout: "", stderr: usage });
  }
  const argv = args();
  const reordered = [...argv.slice(2, 4), ...argv.slice(0, 2), ...argv.slice(4)];
  expect(runPrefixEnumerationCli(reordered, reader)).toEqual({ exit: 2, stdout: "", stderr: usage });
  expect(reader).not.toHaveBeenCalled();
});
it("stops after an evidence read failure before attempting the mapping read", () => {
  const reader = vi.fn(() => { throw new Error("synthetic private error"); });
  expect(runPrefixEnumerationCli(args(), reader)).toEqual(unreadable);
  expect(reader.mock.calls).toEqual([["synthetic-evidence.json"]]);
});
it("reports zero-byte evidence as schema after reading the nonempty mapping", () => {
  const reader = vi.fn((file: string) => file === "synthetic-mapping" ? mappingBytes : new Uint8Array());
  expect(runPrefixEnumerationCli(args(), reader)).toEqual({ exit: 1, stdout: '{"verdict":"evidence_rejected","reason":"schema"}\n', stderr: "" });
  expect(reader.mock.calls).toEqual([["synthetic-evidence.json"], ["synthetic-mapping"]]);
});
