/** Closed offline v1 relationships; no observations or projections are performed. */
import { z } from "zod";
import { isCommit, isRef, sha256Hex } from "./capture-evidence.mts";
const ref = z.string().refine(isRef);
const commit = z.string().refine(isCommit);
const integer = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const status = z.enum(["observed", "failed", "indeterminate", "not_observed"]);
const schema = z.strictObject({
  evidence: z.literal("roastpilot/c9-c4/prefix-enumeration"), version: z.literal(1),
  cloud_commit: commit, plan_commit: commit, source_db: z.enum(["ROASTPILOT", "ROASTPILOT_DEV"]),
  stage: z.literal("app.roast_artifacts"), mapping: ref,
  listing: z.strictObject({ query: ref, status, rows: integer, entries: z.array(z.strictObject({
    entry: ref, component: ref.nullable(), classification: z.enum(["tombstoned", "not_tombstoned", "unclassified"]),
  })) }),
  tombstones: z.strictObject({ query: ref, status, rows: integer, entries: z.array(z.strictObject({
    identity: ref, run_key: ref.nullable(),
  })) }), enumeration: z.array(ref),
});
type Evidence = z.infer<typeof schema>;
type Expected = { cloud: string; plan: string; sourceDb: string; mapping: string };
type Rejection = "schema" | "not_canonical" | "binding_mismatch" | "observation_binding" | "contradiction" | "false_declaration" | "enumeration_mismatch";
type Pending = "listing_unobserved" | "tombstones_unobserved" | "inventory_incomplete" | "duplicate_observation" | "unmappable_tombstone" | "ambiguous_mapping" | "unclassified_entry";
export type PrefixEnumerationVerdict = { verdict: "evidence_rejected"; reason: Rejection }
  | { verdict: "evidence_incomplete"; reason: Pending }
  | { verdict: "evidence_structurally_complete"; tombstoned_prefixes: number; enumeration: string };
const rejected = (reason: Rejection): PrefixEnumerationVerdict => ({ verdict: "evidence_rejected", reason });
const incomplete = (reason: Pending): PrefixEnumerationVerdict => ({ verdict: "evidence_incomplete", reason });
const compare = (a: string, b: string) => a < b ? -1 : Number(a !== b);
function encodeRecord(record: Evidence): Uint8Array {
  return new TextEncoder().encode(JSON.stringify({
    evidence: record.evidence, version: record.version, cloud_commit: record.cloud_commit, plan_commit: record.plan_commit,
    source_db: record.source_db, stage: record.stage, mapping: record.mapping,
    listing: { query: record.listing.query, status: record.listing.status, rows: record.listing.rows,
      entries: [...record.listing.entries].sort((a, b) => compare(a.entry, b.entry))
        .map(({ entry, component, classification }) => ({ entry, component, classification })) },
    tombstones: { query: record.tombstones.query, status: record.tombstones.status, rows: record.tombstones.rows,
      entries: [...record.tombstones.entries].sort((a, b) => compare(a.identity, b.identity))
        .map(({ identity, run_key }) => ({ identity, run_key })) },
    enumeration: [...record.enumeration].sort(),
  }) + "\n");
}
const sameBytes = (left: Uint8Array, right: Uint8Array) => left.length === right.length && left.every((value, index) => value === right[index]);
const hasDuplicate = (values: readonly (string | null)[]) => new Set(values).size !== values.length;
const sameSet = (left: readonly string[], right: readonly string[]) => {
  const a = new Set(left);
  const b = new Set(right);
  return [...a].every((value) => b.has(value)) && [...b].every((value) => a.has(value));
};
/** Check canonical bytes, independent bindings and closed inventory precedence. */
export function verifyPrefixEnumeration(bytes: Uint8Array, expected: Expected): PrefixEnumerationVerdict {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes));
  } catch {
    return rejected("schema");
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) return rejected("schema");
  const record = parsed.data;
  if (!sameBytes(bytes, encodeRecord(record))) return rejected("not_canonical");
  if (record.cloud_commit !== expected.cloud) return rejected("binding_mismatch");
  if (record.plan_commit !== expected.plan) return rejected("binding_mismatch");
  if (record.source_db !== expected.sourceDb) return rejected("binding_mismatch");
  if (record.mapping !== expected.mapping) return rejected("binding_mismatch");
  const L = record.listing;
  const T = record.tombstones;
  const keys = new Set(T.entries.flatMap((t) => t.run_key === null ? [] : [t.run_key]));
  if (L.query === T.query) return rejected("observation_binding");
  if (L.status !== "observed" && (L.rows !== 0 || L.entries.length !== 0 || record.enumeration.length !== 0)) return rejected("contradiction");
  if (T.status !== "observed" && (T.rows !== 0 || T.entries.length !== 0 || record.enumeration.length !== 0 || L.entries.some((e) => e.classification !== "unclassified"))) return rejected("contradiction");
  if (L.entries.length > L.rows) return rejected("contradiction");
  if (T.entries.length > T.rows) return rejected("contradiction");
  if (L.status !== "observed") return incomplete("listing_unobserved");
  if (T.status !== "observed") return incomplete("tombstones_unobserved");
  if (L.entries.length !== L.rows) return incomplete("inventory_incomplete");
  if (T.entries.length !== T.rows) return incomplete("inventory_incomplete");
  if (hasDuplicate(L.entries.map((e) => e.entry))) return incomplete("duplicate_observation");
  if (hasDuplicate(T.entries.map((t) => t.identity))) return incomplete("duplicate_observation");
  if (T.entries.some((t) => t.run_key === null)) return incomplete("unmappable_tombstone");
  if (hasDuplicate(T.entries.map((t) => t.run_key))) return incomplete("ambiguous_mapping");
  if (L.entries.some((e) => e.classification === "unclassified")) return incomplete("unclassified_entry");
  if (L.entries.some((e) => e.component === null && e.classification !== "unclassified")) return rejected("false_declaration");
  if (L.entries.some((e) => e.classification === "tombstoned" && !keys.has(e.component as string))) return rejected("false_declaration");
  if (L.entries.some((e) => e.classification === "not_tombstoned" && keys.has(e.component as string))) return rejected("false_declaration");
  const candidates = [...new Set(L.entries.filter((e) => e.classification === "tombstoned").map((e) => e.component as string))];
  if (hasDuplicate(record.enumeration)) return rejected("enumeration_mismatch");
  if (!sameSet(record.enumeration, candidates)) return rejected("enumeration_mismatch");
  return { verdict: "evidence_structurally_complete", tombstoned_prefixes: candidates.length, enumeration: sha256Hex(bytes) };
}
