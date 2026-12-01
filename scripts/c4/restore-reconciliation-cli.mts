import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isCommit, isRef } from "./capture-evidence.mts";
import { reconcile, type Expected, type ProtectedResult } from "./restore-reconciliation.mts";
const flags = ["--expected-cloud-commit", "--expected-plan-commit", "--capture-cloud-commit", "--capture-plan-commit", "--expected-source-db", "--expected-backup", "--expected-capture", "--expected-manifest", "--expected-attempt", "--expected-graph", "--expected-reconciliation", "--capture-evidence", "--manifest", "--captured-graph", "--reconciliation"];
const labels = ["<40-hex>", "<40-hex>", "<40-hex>", "<40-hex>", "<ROASTPILOT|ROASTPILOT_DEV>", ...Array<string>(6).fill("<64-hex>"), ...Array<string>(4).fill("<file>")];
type UsageName = "restore-reconciliation-cli" | "restore-baseline-cli";
const usageText = (name: UsageName) => "usage: " + name + " " + flags.map((f, i) => f + " " + labels[i]).join(" ") + "\n";
export type CliResponse = { exit: number; stdout: string; stderr: string };
const unreadable = () => ({ exit: 1, stdout: '{"verdict":"evidence_rejected","reason":"unreadable"}\n', stderr: "" });
/** Read four protected files in order and emit a fixed structural response only. */
export function readReconciliation(args: readonly string[], read: (path: string) => Uint8Array, name: UsageName): { response: CliResponse } | { result: ProtectedResult; expected: Expected } {
  const usage = usageText(name);
  if (args.length !== 30) return { response: { exit: 2, stdout: "", stderr: usage } }; // A01
  const v = flags.map((_, i) => args[i * 2 + 1]);
  if (flags.some((f, i) => args[i * 2] !== f) || v.slice(0, 4).some((s) => !isCommit(s)) || (v[4] !== "ROASTPILOT" && v[4] !== "ROASTPILOT_DEV") || v.slice(5, 11).some((s) => !isRef(s)) || v.slice(11).some((s) => !s)) return { response: { exit: 2, stdout: "", stderr: usage } };
  let capture: Uint8Array, manifest: Uint8Array, graph: Uint8Array, packet: Uint8Array;
  try { capture = read(v[11]); manifest = read(v[12]); graph = read(v[13]); packet = read(v[14]); } catch { return { response: unreadable() }; }
  if (manifest.length === 0) return { response: unreadable() }; // A02
  const e: Expected = { cloud: v[0], plan: v[1], captureCloud: v[2], capturePlan: v[3], sourceDb: v[4], backup: v[5], capture: v[6], manifest: v[7], attempt: v[8], graph: v[9], reconciliation: v[10] };
  return { result: reconcile(capture, manifest, graph, packet, e), expected: e };
}
/** Preserve the original public reconciliation protocol. */
export function runRestoreReconciliationCli(args: readonly string[], read: (path: string) => Uint8Array = readFileSync): CliResponse {
  const input = readReconciliation(args, read, "restore-reconciliation-cli");
  if ("response" in input) return input.response;
  const { verdict } = input.result;
  return { exit: verdict.verdict === "reconciliation_structurally_eligible" ? 0 : 1, stdout: JSON.stringify(verdict) + "\n", stderr: "" };
}
export function isDirectEntry(argument: string | undefined, url: string = import.meta.url): boolean {
  if (!argument) return false;
  try { return realpathSync(fileURLToPath(url)) === realpathSync(argument); } catch { return false; }
}
if (isDirectEntry(process.argv[1])) {
  const r = runRestoreReconciliationCli(process.argv.slice(2));
  process.stdout.write(r.stdout);
  process.stderr.write(r.stderr);
  process.exitCode = r.exit;
}
