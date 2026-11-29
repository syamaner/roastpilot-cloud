import { createHash } from "node:crypto";

export const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
export const bytes = (text: string) => new TextEncoder().encode(text);
export const frame = (...segments: string[]) => hash(bytes(segments.join("\n")));
export const K = "11111111-1111-4111-8111-111111111111";
export const L = "22222222-2222-4222-8222-222222222222";
export const Q = "33333333-3333-4333-8333-333333333333";
export const S = "synthetic-stage/";
export const keyRef = (key: string) => frame("roastpilot/c9-c4/run-key/v1", key);
export const query = (id: string) => frame("roastpilot/c9-c4/query/v1", id);
export const mappingBytes = bytes("synthetic protected mapping, deliberately not JSON\n");
export const expected = { cloud: "a".repeat(40), plan: "b".repeat(40), sourceDb: "ROASTPILOT_DEV", mapping: hash(mappingBytes) };
type Status = "observed" | "failed" | "indeterminate" | "not_observed";
type Classification = "tombstoned" | "not_tombstoned" | "unclassified";
export type Entry = { entry: string; component: string | null; classification: Classification };
export type Tombstone = { identity: string; run_key: string | null };
export type Evidence = {
  evidence: string; version: number; cloud_commit: string; plan_commit: string; source_db: string; stage: string; mapping: string;
  listing: { query: string; status: Status; rows: number; entries: Entry[] };
  tombstones: { query: string; status: Status; rows: number; entries: Tombstone[] }; enumeration: string[];
};
const runKey = (value: string) => value.length >= 1 && value.length <= 64
  && /^[0-9A-Za-z_]+(?:-[0-9A-Za-z_]+)*$/.test(value) && !/[\r\n]/.test(value);
export function project(name: unknown, ordinal = 1, classification: Classification = "not_tombstoned"): Entry {
  const unclassified: Entry = { entry: frame("roastpilot/c9-c4/unclassified-stage-entry/v1", query("listing"), String(ordinal)), component: null, classification: "unclassified" };
  if (typeof name !== "string" || !name.startsWith(S)) return unclassified;
  const relative = name.slice(S.length);
  const slash = relative.indexOf("/");
  if (slash <= 0 || slash === relative.length - 1) return unclassified;
  const component = relative.slice(0, slash);
  if (!runKey(component)) return unclassified;
  return { entry: frame("roastpilot/c9-c4/stage-entry/v1", relative), component: keyRef(component), classification };
}
export function tombstone(key: string, slug: string, ordinal = 1): Tombstone {
  if (!runKey(key) || !/^[1-9A-HJ-NP-Za-km-z]{17,64}$/.test(slug) || /[\r\n]/.test(slug)) {
    return { identity: frame("roastpilot/c9-c4/unmappable-prefix-tombstone/v1", query("tombstones"), String(ordinal)), run_key: null };
  }
  return { identity: frame("roastpilot/c9-c4/prefix-tombstone-identity/v1", key, slug), run_key: keyRef(key) };
}
export function fixture(): Evidence {
  return {
    evidence: "roastpilot/c9-c4/prefix-enumeration", version: 1, cloud_commit: expected.cloud, plan_commit: expected.plan,
    source_db: expected.sourceDb, stage: "app.roast_artifacts", mapping: expected.mapping,
    listing: { query: query("listing"), status: "observed", rows: 4, entries: [
      project(S + K + "/a.json", 1, "tombstoned"), project(S + K + "/b.json", 2, "tombstoned"),
      project(S + K + "-0/c.json", 3), project(S + L + "/d.json", 4),
    ] },
    tombstones: { query: query("tombstones"), status: "observed", rows: 2, entries: [tombstone(K, "A".repeat(17)), tombstone(Q, "B".repeat(17))] },
    enumeration: [keyRef(K)],
  };
}
const sorted = <T>(values: T[], field: (value: T) => string) => [...values].sort((a, b) => field(a) < field(b) ? -1 : Number(field(a) !== field(b)));
export function canonical(record: Evidence): Uint8Array {
  const ordered = {
    evidence: record.evidence, version: record.version, cloud_commit: record.cloud_commit, plan_commit: record.plan_commit,
    source_db: record.source_db, stage: record.stage, mapping: record.mapping,
    listing: { query: record.listing.query, status: record.listing.status, rows: record.listing.rows,
      entries: sorted(record.listing.entries, (e) => e.entry).map((e) => ({ entry: e.entry, component: e.component, classification: e.classification })) },
    tombstones: { query: record.tombstones.query, status: record.tombstones.status, rows: record.tombstones.rows,
      entries: sorted(record.tombstones.entries, (t) => t.identity).map((t) => ({ identity: t.identity, run_key: t.run_key })) },
    enumeration: [...record.enumeration].sort(),
  };
  return bytes(JSON.stringify(ordered) + "\n");
}
