import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RoastHeadline } from "../components/RoastHeadline";
import { executeStatement, type SqlApiResult } from "../lib/sqlapi";
import { CuratedSummaryV1Schema, CuratedSummaryV2Schema, dropTempC, firstCrackTempC, getRoastBySlug, RoastSchemaError, type RoastStats } from "../lib/roast";

vi.mock("../lib/sqlapi", () => ({ executeStatement: vi.fn() }));
const keys = ["first_crack_at_utc", "beans_added_at_utc", "beans_dropped_at_utc", "total_roast_seconds", "development_time_percent"] as const;
const base = {
  started_at_utc: "2026-06-07T12:00:00Z",
  first_crack_at_utc: "2026-06-07T12:09:00Z",
  beans_added_at_utc: "2026-06-07T12:01:00Z",
  beans_dropped_at_utc: "2026-06-07T12:10:00Z",
  total_roast_seconds: 540,
  development_time_percent: 10,
};
const curve = [
  { elapsed_s: 550, bean_temp_c: 205, env_temp_c: null, heat_percent: null, fan_percent: null, ror_c_per_min: null },
  { elapsed_s: 530, bean_temp_c: 201, env_temp_c: null, heat_percent: null, fan_percent: null, ror_c_per_min: null },
  { elapsed_s: 600, bean_temp_c: 210, env_temp_c: null, heat_percent: null, fan_percent: null, ror_c_per_min: null },
];
const observed = (value: number | null) => ({ status: "available", value });
const unavailable = { status: "unavailable" } as const;
const baseline: RoastStats = {
  totalRoastSeconds: { status: "available", value: 540 },
  firstCrackSeconds: { status: "available", value: 480 },
  developmentTimePercent: { status: "available", value: 10 },
  firstCrackTempC: { status: "available", value: 201 },
  dropTempC: { status: "available", value: 210 },
};
function cell(declarations: readonly string[] = []): Record<string, unknown> {
  const result: Record<string, unknown> = { curated_version: 2, ...base, unavailable: declarations };
  for (const key of declarations) result[key] = null;
  return result;
}
async function read(summary: unknown, samples: unknown = curve, encoded = JSON.stringify(summary)) {
  const names = ["public_slug", "bean_origin", "bean_varietal", "bean_weight_g", "profile_name", "roast_level", "roasted_at_utc", "created_at", "summary", "curve", "operator_rating"];
  const result: SqlApiResult = {
    columns: names.map((name) => ({ name, type: "TEXT" })), rowCount: 1,
    rows: [["demoroastseedone234", "Ethiopia", null, "250", null, "light", base.started_at_utc, base.started_at_utc, encoded, samples === null ? null : JSON.stringify(samples), "1"]],
  };
  vi.mocked(executeStatement).mockResolvedValue(result);
  return (await getRoastBySlug("demoroastseedone234"))!;
}
async function rejects(summary: unknown) {
  await expect(read(summary)).rejects.toBeInstanceOf(RoastSchemaError);
}
beforeEach(() => vi.clearAllMocks());

// Enumerate partial permutations by numeric identity. The independent acceptance
// oracle is ascending numeric identity, not the reader's key/rank table.
function sequences(prefix: number[] = [], remaining = [0, 1, 2, 3, 4]): number[][] {
  return [prefix, ...remaining.flatMap((n) => sequences([...prefix, n], remaining.filter((v) => v !== n)))];
}
const cases = sequences().map((ids) => ({ ids, declarations: ids.map((id) => keys[id]), valid: ids.every((n, i) => i === 0 || ids[i - 1] < n) }));
describe("v2 declaration permutations", () => {
  it("covers exactly 32 canonical subsets and 294 noncanonical sequences", () => {
    expect(cases).toHaveLength(326);
    expect(cases.filter((entry) => entry.valid)).toHaveLength(32);
    expect(cases.filter((entry) => !entry.valid)).toHaveLength(294);
  });
  it.each(cases)("R2-order $ids canonical=$valid", async ({ declarations, valid }) => {
    if (!valid) return rejects(cell(declarations));
    const pending = read(cell(declarations));
    await expect(pending).resolves.toHaveProperty("summary", {
      ...base, ...Object.fromEntries(declarations.map((key) => [key, null])),
    });
    const roast = await pending;
    expect(Object.keys(roast.summary).sort()).toEqual(Object.keys(base).sort());
    for (const key of keys) expect(roast.summary[key]).toEqual(declarations.includes(key) ? null : base[key]);
    expect(JSON.stringify(roast)).not.toContain("NaN");
  });
});

// Exercise the closed wire decoders directly: downstream presentation validation
// must not mask a weakened wire guard.
describe("isolated wire guards", () => {
  it("wire controls accept v1 and v2 before presentation", () => {
    expect(CuratedSummaryV1Schema.safeParse({ ...base, curated_version: 1 }).success).toBe(true);
    expect(CuratedSummaryV2Schema.safeParse(cell()).success).toBe(true);
  });
  it.each(Object.keys(base))("wire v1 rejects null %s", (key) => {
    expect(CuratedSummaryV1Schema.safeParse({ ...base, curated_version: 1, [key]: null }).success).toBe(false);
  });
  it.each(["curated_version", ...Object.keys(base)])("wire v1 requires %s", (key) => {
    const value: Record<string, unknown> = { ...base, curated_version: 1 }; delete value[key];
    expect(CuratedSummaryV1Schema.safeParse(value).success).toBe(false);
  });
  it.each([
    { curated_version: 2 }, { curated_version: "1" }, { curated_version: null },
    { unavailable: [] }, { private: "secret" }, { total_roast_seconds: "0" },
    { development_time_percent: {} }, { started_at_utc: "2026-02-30T12:00:00Z" },
  ])("wire v1 closed grammar %j", (patch) => {
    expect(CuratedSummaryV1Schema.safeParse({ ...base, curated_version: 1, ...patch }).success).toBe(false);
  });
  it.each(["total_roast_seconds", "development_time_percent"])("wire v1 nonfinite %s", (key) => {
    for (const value of [NaN, Infinity, -Infinity]) {
      expect(CuratedSummaryV1Schema.safeParse({ ...base, curated_version: 1, [key]: value }).success).toBe(false);
    }
  });
  it.each(["curated_version", ...Object.keys(base), "unavailable"])("wire v2 requires %s", (key) => {
    const value = cell(); delete value[key];
    expect(CuratedSummaryV2Schema.safeParse(value).success).toBe(false);
  });
  it("wire v2 rejects null start", () => {
    expect(CuratedSummaryV2Schema.safeParse({ ...cell(), started_at_utc: null }).success).toBe(false);
  });
  it.each(["started_at_utc", ...keys.slice(0, 3)])("wire v2 calendar %s", (key) => {
    expect(CuratedSummaryV2Schema.safeParse({ ...cell(), [key]: "2026-02-30T12:00:00Z" }).success).toBe(false);
  });
  it.each(["started_at_utc", ...keys.slice(0, 3)])("wire v2 precision %s", (key) => {
    expect(CuratedSummaryV2Schema.safeParse({ ...cell(), [key]: "2026-06-07T12:00:00.1234567890Z" }).success).toBe(false);
    expect(CuratedSummaryV2Schema.safeParse({ ...cell(), [key]: "2026-06-07T12:00:00.123456789Z" }).success).toBe(true);
  });
  it.each(["total_roast_seconds", "development_time_percent"])("wire v2 numeric type %s", (key) => {
    expect(CuratedSummaryV2Schema.safeParse({ ...cell(), [key]: "0" }).success).toBe(false);
    expect(CuratedSummaryV2Schema.safeParse({ ...cell(), [key]: 0 }).success).toBe(true);
  });
  it.each(["total_roast_seconds", "development_time_percent"])("wire v2 nonfinite %s", (key) => {
    for (const value of [NaN, Infinity, -Infinity]) {
      expect(CuratedSummaryV2Schema.safeParse({ ...cell(), [key]: value }).success).toBe(false);
    }
  });
  it.each(keys)("wire v2 equivalence %s", (key) => {
    expect(CuratedSummaryV2Schema.safeParse({ ...cell(), [key]: null }).success).toBe(false);
    expect(CuratedSummaryV2Schema.safeParse({ ...cell(), unavailable: [key] }).success).toBe(false);
    expect(CuratedSummaryV2Schema.safeParse(cell([key])).success).toBe(true);
  });
  it.each(cases)("wire v2 order $ids canonical=$valid", ({ declarations, valid }) => {
    expect(CuratedSummaryV2Schema.safeParse(cell(declarations)).success).toBe(valid);
  });
  it.each([
    { unavailable: [keys[0], keys[0]], first_crack_at_utc: null },
    { unavailable: [...keys, keys[0]] }, { unavailable: ["unknown"] },
    { unavailable: ["started_at_utc"] }, { unavailable: [0] },
    { unavailable: null }, { unavailable: "" }, { private: "secret" },
    { curated_version: 3 }, { curated_version: "2" }, { curated_version: null },
    { first_crack_at_utc: 123 }, { first_crack_at_utc: [] },
    { started_at_utc: "2026-06-07T12:00Z" },
    { started_at_utc: "2026-06-07T12:00:00" },
    { started_at_utc: "2026-06-07T12:00:00+99:99" },
  ])("wire v2 closed grammar %j", (patch) => {
    expect(CuratedSummaryV2Schema.safeParse({ ...cell(), ...patch }).success).toBe(false);
  });
});

describe("strict versioned observations", () => {
  it.each(Object.keys(base))("V1-3 rejects v1 null %s", async (key) => rejects({ ...base, curated_version: 1, [key]: null }));
  it("V1-3 rejects paired v1 FC and development null", async () => rejects({ ...base, curated_version: 1, first_crack_at_utc: null, development_time_percent: null }));
  it.each([{}, { unavailable: [] }, { unavailable: [keys[0]], first_crack_at_utc: null }])("V1-4 never infers a version %j", async (extras) => rejects({ ...base, ...extras }));
  it.each([{ unavailable: [] }, { unavailable: [keys[0]], first_crack_at_utc: null }])("V1-4 rejects declarations on v1 %j", async (patch) => rejects({ ...base, curated_version: 1, ...patch }));
  it.each([...Object.keys(base), "curated_version", "unavailable"])("R2-missing rejects missing %s", async (key) => { const value = cell(); delete value[key]; await rejects(value); });
  it.each(keys)("R2-equivalence rejects unlisted null and overlap %s", async (key) => {
    await rejects({ ...cell(), [key]: null });
    await rejects({ ...cell([key]), [key]: base[key] });
  });
  it.each([
    { started_at_utc: null }, { unavailable: ["started_at_utc"] },
    { unavailable: ["unknown"] }, { unavailable: [keys[0], keys[0]], first_crack_at_utc: null },
    { unavailable: [0] }, { unavailable: [...keys, keys[0]] }, { unavailable: null }, { unavailable: "" },
    { private: "secret" }, { total_roast_seconds: "0" }, { development_time_percent: {} },
    { first_crack_at_utc: 123 }, { first_crack_at_utc: [] },
    { curated_version: 3 }, { curated_version: "2" }, { curated_version: null },
    { started_at_utc: "2026-02-30T12:00:00Z" }, { first_crack_at_utc: "2026-13-45T25:61:61Z" },
    { started_at_utc: "2026-06-07T12:00Z" }, { started_at_utc: "2026-06-07T12:00:00.1234567890Z" },
    { started_at_utc: "2026-06-07T12:00:00" },
  ])("R2-rej malformed v2 %j", async (patch) => rejects({ ...cell(), ...patch }));
  it.each([null, [], "summary", 2])("R2-rej non-object %j", rejects);
  it.each(["started_at_utc", ...keys.slice(0, 3)])("R2-timestamp rejects calendar-invalid %s", async (key) => rejects({ ...cell(), [key]: "2026-02-30T12:00:00Z" }));
  it.each(["started_at_utc", ...keys.slice(0, 3)])("R2-timestamp rejects out-of-range offset %s", async (key) => rejects({ ...cell(), [key]: "2026-06-07T12:00:00+99:99" }));
  it.each([null, "2026-02-30T12:00:00Z", "2026-06-07T12:00:00+99:99"])("R2-start rejects invalid anchor with both temperature events unavailable %j", async (started_at_utc) => {
    await rejects({ ...cell([keys[0], keys[2]]), started_at_utc });
  });
  it.each(["Z", "+00:00", "-05:30", "+14:00"])("R2-timestamp accepts grammar G offset %s", async (offset) => {
    expect((await read({ ...cell(), started_at_utc: `2026-06-07T12:00:00.123456789${offset}` })).summary.started_at_utc).toContain(offset);
  });
  it.each(["total_roast_seconds", "development_time_percent"])("R2-finite rejects overflow %s", async (key) => {
    const encoded = JSON.stringify(cell()).replace(`"${key}":${base[key as keyof typeof base]}`, `"${key}":1e309`);
    await expect(read(cell(), curve, encoded)).rejects.toBeInstanceOf(RoastSchemaError);
  });
  it("R2-order rejects invalid summary before timestamp arithmetic", async () => {
    const parse = vi.spyOn(Date, "parse");
    try { await rejects({ ...cell(), first_crack_at_utc: null }); expect(parse).not.toHaveBeenCalled(); }
    finally { parse.mockRestore(); }
  });
});

describe("independent derivation and rendering", () => {
  const impacts: Record<typeof keys[number], (keyof RoastStats)[]> = {
    first_crack_at_utc: ["firstCrackSeconds", "firstCrackTempC"],
    beans_added_at_utc: ["firstCrackSeconds"], beans_dropped_at_utc: ["dropTempC"],
    total_roast_seconds: ["totalRoastSeconds"], development_time_percent: ["developmentTimePercent"],
  };
  it.each(keys)("S-2 independent missing observation %s", async (key) => {
    const expected = { ...baseline };
    for (const stat of impacts[key]) expected[stat] = unavailable;
    const pending = read(cell([key]));
    await expect(pending).resolves.toHaveProperty("stats", expected);
    const roast = await pending;
    expect(roast.stats).toEqual(expected);
    const markup = renderToStaticMarkup(<RoastHeadline roast={roast} />);
    expect(markup.match(/<dd>Unavailable<\/dd>/g)).toHaveLength(impacts[key].length);
    expect(markup).not.toMatch(/NaN|<dd>null<\/dd>|<dd>—<\/dd>/);
  });
  it.each(["first crack", "charge"].flatMap((operand) =>
    [NaN, Infinity, -Infinity].map((instant) => ({ operand, instant })),
  ))("S-2 finite duration guard fails closed on nonfinite $operand instant $instant", async ({ operand, instant }) => {
    const firstCrackInstant = Date.parse(base.first_crack_at_utc);
    const parse = vi.spyOn(Date, "parse");
    if (operand === "charge") parse.mockReturnValueOnce(firstCrackInstant);
    parse.mockReturnValueOnce(instant);
    try { await expect(read(cell())).rejects.toBeInstanceOf(RoastSchemaError); }
    finally { parse.mockRestore(); }
  });
  it("S-3 known event without samples stays available(null)", async () => {
    for (const samples of [null, [], [{ ...curve[0], elapsed_s: null }], [{ ...curve[0], bean_temp_c: null }]]) {
      const roast = await read(cell(), samples);
      expect(roast.stats.firstCrackTempC).toEqual(observed(null));
      expect(roast.stats.dropTempC).toEqual(observed(null));
      const markup = renderToStaticMarkup(<RoastHeadline roast={roast} />);
      expect(markup.match(/<dd>—<\/dd>/g)).toHaveLength(2);
      expect(markup).not.toContain("Unavailable");
    }
  });
  it("S-3 absent events stay unavailable with a populated curve", async () => {
    const roast = await read(cell([keys[0], keys[2]]));
    expect(roast.stats.firstCrackTempC).toEqual(unavailable);
    expect(roast.stats.dropTempC).toEqual(unavailable);
    expect(firstCrackTempC(curve, roast.summary)).toBeNull();
    expect(dropTempC(curve, roast.summary)).toBeNull();
  });
  it("S-5 equal distance chooses lower elapsed regardless of array order", async () => {
    expect((await read(cell())).stats.firstCrackTempC).toEqual(observed(201));
    expect((await read(cell(), [...curve].reverse())).stats.firstCrackTempC).toEqual(observed(201));
  });
  it("S-6 genuine zeros stay observed and render zeros", async () => {
    const roast = await read({ ...cell(), first_crack_at_utc: base.beans_added_at_utc, total_roast_seconds: 0, development_time_percent: 0 }, [{ ...curve[0], bean_temp_c: 0 }]);
    expect(roast.stats).toEqual({ totalRoastSeconds: observed(0), firstCrackSeconds: observed(0), developmentTimePercent: observed(0), firstCrackTempC: observed(0), dropTempC: observed(0) });
    const markup = renderToStaticMarkup(<RoastHeadline roast={roast} />);
    expect(markup.match(/<dd>0:00<\/dd>/g)).toHaveLength(2);
    expect(markup).toContain("<dd>0.0 %</dd>");
    expect(markup.match(/<dd>0.0 °C<\/dd>/g)).toHaveLength(2);
    expect(markup).not.toContain("Unavailable");
  });
  it.each([
    ["totalRoastSeconds", "Total roast time"], ["firstCrackSeconds", "First crack time"],
    ["firstCrackTempC", "First crack temp"], ["dropTempC", "Drop temp"], ["developmentTimePercent", "Development %"],
  ] as const)("H-1 label pairing %s", async (stat, label) => {
    const roast = await read(cell()); roast.stats[stat] = { status: "unavailable" };
    const markup = renderToStaticMarkup(<RoastHeadline roast={roast} />);
    expect(markup).toContain(`>${label}</dt><dd>Unavailable</dd>`);
    expect(markup.match(/<dd>Unavailable<\/dd>/g)).toHaveLength(1);
  });
  it("P-3 reader to headline preserves low-score roast and independent stats", async () => {
    const roast = await read(cell([keys[0], keys[4]]));
    expect(roast.operator_rating).toBe(1);
    expect(roast.stats.totalRoastSeconds).toEqual(observed(540));
    expect(roast.stats.dropTempC).toEqual(observed(210));
    const markup = renderToStaticMarkup(<RoastHeadline roast={roast} />);
    expect(markup.match(/<dd>Unavailable<\/dd>/g)).toHaveLength(3);
    expect(markup).toContain("<dd>9:00</dd>");
    expect(markup).toContain("<dd>210.0 °C</dd>");
    await expect(markup).toMatchFileSnapshot("../e2e/fixtures/roast-measurements.html");
  });
});
