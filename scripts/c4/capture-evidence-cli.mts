import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { isCommit, isRef, sha256Hex, verifyCaptureEvidence } from "./capture-evidence.mts";

const usage = "usage: capture-evidence-cli --expected-cloud-commit <40-hex> --expected-plan-commit <40-hex> --expected-source-db <ROASTPILOT|ROASTPILOT_DEV> --expected-backup <64-hex> --manifest <manifest-file> <evidence-file>\n";
const unreadable = () => ({ exit: 1, stdout: '{"verdict":"evidence_rejected","reason":"unreadable"}\n', stderr: "" });
export function runCaptureEvidenceCli(args: readonly string[], read: (path: string) => Uint8Array = readFileSync) {
  const [cloudFlag, cloud, planFlag, plan, dbFlag, sourceDb, backupFlag, backup, manifestFlag, manifestFile, evidenceFile] = args;
  if (args.length !== 11 || cloudFlag !== "--expected-cloud-commit" || planFlag !== "--expected-plan-commit"
    || dbFlag !== "--expected-source-db" || backupFlag !== "--expected-backup" || manifestFlag !== "--manifest"
    || !isCommit(cloud) || !isCommit(plan)
    || !isRef(backup)
    || (sourceDb !== "ROASTPILOT" && sourceDb !== "ROASTPILOT_DEV")
    || !manifestFile || !evidenceFile) {
    return { exit: 2, stdout: "", stderr: usage };
  }
  let evidenceBytes: Uint8Array;
  let manifestBytes: Uint8Array;
  try {
    evidenceBytes = read(evidenceFile);
    manifestBytes = read(manifestFile);
  } catch {
    return unreadable();
  }
  if (manifestBytes.length === 0) return unreadable();
  const manifestDigest = sha256Hex(manifestBytes);
  const verdict = verifyCaptureEvidence(evidenceBytes, { cloud, plan, sourceDb, backup, manifest: manifestDigest });
  return { exit: verdict.verdict === "evidence_structurally_complete" ? 0 : 1, stdout: JSON.stringify(verdict) + "\n", stderr: "" };
}
function isDirectEntry(argument: string | undefined): boolean {
  if (!argument) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(argument);
  } catch {
    return false;
  }
}
if (isDirectEntry(process.argv[1])) {
  const result = runCaptureEvidenceCli(process.argv.slice(2));
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  process.exitCode = result.exit;
}
