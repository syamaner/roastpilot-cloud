/** Offline read-only entry point. Protected baseline bytes never reach stdout. */
import { readFileSync } from "node:fs";
import { deriveBaseline } from "./restore-baseline.mts";
import { isDirectEntry, readReconciliation, type CliResponse } from "./restore-reconciliation-cli.mts";
/** Read exactly the predecessor's four files and emit one fixed public verdict. */
export function runRestoreBaselineCli(args: readonly string[], read: (path: string) => Uint8Array = readFileSync): CliResponse {
  const input = readReconciliation(args, read, "restore-baseline-cli");
  if ("response" in input) return input.response;
  const { verdict } = deriveBaseline(input.result, input.expected);
  return { exit: verdict.verdict === "baseline_derived" ? 0 : 1, stdout: JSON.stringify(verdict) + "\n", stderr: "" };
}
if (isDirectEntry(process.argv[1], import.meta.url)) {
  const result = runRestoreBaselineCli(process.argv.slice(2));
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  process.exitCode = result.exit;
}
