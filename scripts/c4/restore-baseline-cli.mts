/** Offline derivation and explicitly requested protected local publication. */
import { readFileSync } from "node:fs";
import { publishCanonical, validOutputPath, type PublicationOutcome } from "./atomic-publish.mts";
import { deriveBaseline } from "./restore-baseline.mts";
import { isDirectEntry, readReconciliation, type CliResponse } from "./restore-reconciliation-cli.mts";
/** Read exactly the predecessor's four files and emit one fixed public verdict. */
export function runRestoreBaselineCli(args: readonly string[], read: (path: string) => Uint8Array = readFileSync, publish: (destination: string, bytes: Uint8Array) => PublicationOutcome = publishCanonical): CliResponse {
  const valid = args.length === 30 || (args.length === 32 && args[30] === "--output" && validOutputPath(args[31])); // P01
  const input = readReconciliation(valid ? args.slice(0, 30) : [], read, "restore-baseline-cli");
  if ("response" in input) return input.response;
  const derived = deriveBaseline(input.result), verdict = derived.verdict;
  if (args.length === 32 && verdict.verdict === "baseline_derived" && derived.bytes !== undefined) { // P02
    const outcome = publish(args[31], derived.bytes);
    const publicVerdict = outcome.verdict === "publication_failed" ? { verdict: outcome.verdict, reason: outcome.reason, temp: outcome.temp } : { verdict: outcome.verdict, baseline: verdict.baseline, temp: outcome.temp }; // P14
    return { exit: outcome.exit, stdout: JSON.stringify(publicVerdict) + "\n", stderr: "" };
  }
  return { exit: verdict.verdict === "baseline_derived" ? 0 : 1, stdout: JSON.stringify(verdict) + "\n", stderr: "" };
}
if (isDirectEntry(process.argv[1], import.meta.url)) {
  const result = runRestoreBaselineCli(process.argv.slice(2));
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  process.exitCode = result.exit;
}
