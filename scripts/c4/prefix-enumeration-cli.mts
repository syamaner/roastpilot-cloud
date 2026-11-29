/** Local two-file adapter for offline prefix evidence. */
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isCommit, sha256Hex } from "./capture-evidence.mts";
import { verifyPrefixEnumeration } from "./prefix-enumeration.mts";
const usage = "usage: prefix-enumeration-cli --expected-cloud-commit <40-hex> --expected-plan-commit <40-hex> --expected-source-db <ROASTPILOT|ROASTPILOT_DEV> --mapping <mapping-file> <evidence-file>\n";
const unreadable = () => ({ exit: 1, stdout: '{"verdict":"evidence_rejected","reason":"unreadable"}\n', stderr: "" });
/** Read evidence then protected mapping, bind exact bytes and return fixed streams. */
export function runPrefixEnumerationCli(args: readonly string[], read: (path: string) => Uint8Array = readFileSync): { exit: number; stdout: string; stderr: string } {
  const [cloudFlag, cloud, planFlag, plan, dbFlag, sourceDb, mappingFlag, mappingFile, evidenceFile] = args;
  if (args.length !== 9 || cloudFlag !== "--expected-cloud-commit" || planFlag !== "--expected-plan-commit"
    || dbFlag !== "--expected-source-db" || mappingFlag !== "--mapping"
    || !isCommit(cloud) || !isCommit(plan)
    || (sourceDb !== "ROASTPILOT" && sourceDb !== "ROASTPILOT_DEV")
    || !mappingFile || !evidenceFile) {
    return { exit: 2, stdout: "", stderr: usage };
  }
  let evidenceBytes: Uint8Array;
  let mappingBytes: Uint8Array;
  try {
    evidenceBytes = read(evidenceFile);
    mappingBytes = read(mappingFile);
  } catch {
    return unreadable();
  }
  if (mappingBytes.length === 0) return unreadable();
  const mappingDigest = sha256Hex(mappingBytes);
  const verdict = verifyPrefixEnumeration(evidenceBytes, { cloud, plan, sourceDb, mapping: mappingDigest });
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
  const result = runPrefixEnumerationCli(process.argv.slice(2));
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  process.exitCode = result.exit;
}
