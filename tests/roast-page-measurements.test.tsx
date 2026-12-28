import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { notFound } from "next/navigation";
import Page, { generateMetadata } from "../app/r/[slug]/page";
import { getRoastBySlug, RoastSchemaError } from "../lib/roast";
import { executeStatement, type SqlApiResult } from "../lib/sqlapi";

vi.mock("../lib/sqlapi", () => ({ executeStatement: vi.fn() }));
vi.mock("@/lib/roast", async () => import("../lib/roast"));
vi.mock("@/lib/slug", async () => import("../lib/slug"));
vi.mock("@/lib/roast-format", async () => import("../lib/roast-format"));
const notFoundSentinel = vi.hoisted(() => new Error("not-found sentinel"));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => { throw notFoundSentinel; }),
}));

const slug = "demoroastseedone234";
const roastColumns = ["public_slug", "bean_origin", "bean_varietal", "bean_weight_g", "profile_name", "roast_level", "roasted_at_utc", "created_at", "summary", "curve", "operator_rating"];
const reviewColumns = ["public_slug", "reviewer_name", "score", "aroma", "acidity", "sweetness", "body", "aftertaste", "brew_method", "notes", "created_at"];
const summary = {
  curated_version: 2,
  started_at_utc: "2026-06-07T12:00:00Z",
  first_crack_at_utc: null,
  beans_added_at_utc: "2026-06-07T12:01:00Z",
  beans_dropped_at_utc: "2026-06-07T12:10:00Z",
  total_roast_seconds: 540,
  development_time_percent: null,
  unavailable: ["first_crack_at_utc", "development_time_percent"],
};
const curve = [
  { elapsed_s: 60, bean_temp_c: 120, env_temp_c: 130, heat_percent: 70, fan_percent: 30, ror_c_per_min: 10 },
  { elapsed_s: 600, bean_temp_c: 210, env_temp_c: 220, heat_percent: 40, fan_percent: 60, ror_c_per_min: 5 },
];
function result(columns: string[], rows: (string | null)[][]): SqlApiResult {
  return { columns: columns.map((name) => ({ name, type: "TEXT" })), rowCount: rows.length, rows };
}
function roastResult(cell: unknown = summary, visible = true): SqlApiResult {
  return result(roastColumns, visible ? [[slug, "Ethiopia Guji", "74110", "250", "Filter 01", "light", "2026-06-07T12:10:00Z", "2026-06-07T12:11:00Z", JSON.stringify(cell), JSON.stringify(curve), "1"]] : []);
}
function provideReads(cell: unknown = summary, visible = true): void {
  vi.mocked(executeStatement).mockImplementation(async (statement) => {
    if (statement.includes("from roast_by_slug")) return roastResult(cell, visible);
    if (statement.startsWith("select count(*)")) return result(["review_count", "average_score"], [["1", "1"]]);
    if (statement.includes("from reviews_by_roast")) return result(reviewColumns, [[slug, "Synthetic taster", "1", null, null, null, null, null, "Filter", "Low score control", "2026-06-07T13:00:00Z"]]);
    throw new Error("Unexpected SQL read");
  });
}
async function renderPage(publicSlug = slug): Promise<string> {
  return renderToStaticMarkup(await Page({ params: Promise.resolve({ slug: publicSlug }) }));
}

beforeEach(() => vi.clearAllMocks());

describe("v2 public page through real SQL-result readers", () => {
  it("P-1/P-3/P-5 preserves low-score partial roast, populated curve, review form and bean/rating metadata", async () => {
    provideReads();
    const roast = await getRoastBySlug(slug);
    expect(roast?.operator_rating).toBe(1);
    expect(roast?.stats.dropTempC).toEqual({ status: "available", value: 210 });
    const markup = await renderPage();
    expect(markup).toContain("Ethiopia Guji · 74110");
    expect(markup.match(/<dd>Unavailable<\/dd>/g)).toHaveLength(3);
    expect(markup).toContain("<dd>9:00</dd>");
    expect(markup).toContain("<dd>210.0 °C</dd>");
    expect(markup).toMatch(/<path[^>]*data-testid="series-bean"[^>]*d="M[^\"]+L[^\"]+"/);
    expect(markup).toContain("Taster reviews");
    expect(markup).toContain("Low score control");
    expect(markup).toContain("Score: 1");
    expect(markup).toContain("<form");
    expect(markup).toContain("Submit review");
    expect(markup).toContain('href="https://github.com/syamaner/roastpilot-cloud/issues/new?template=taster-report.yml"');
    expect(markup).not.toMatch(/NaN|<dd>null<\/dd>/);
    expect(await generateMetadata({ params: Promise.resolve({ slug }) })).toEqual({
      title: "Ethiopia Guji · 74110",
      description: "2026-06-07 · 1.0 / 5",
      openGraph: { title: "Ethiopia Guji · 74110", description: "2026-06-07 · 1.0 / 5" },
      twitter: { card: "summary_large_image", title: "Ethiopia Guji · 74110", description: "2026-06-07 · 1.0 / 5" },
    });
    expect(notFound).not.toHaveBeenCalled();
  });

  it.each([
    { ...summary, unavailable: [] },
    { ...summary, started_at_utc: "2026-02-30T12:00:00Z" },
    { ...summary, started_at_utc: "2026-06-07T12:00:00+99:99" },
  ])("P-4 actual reader rejection propagates through page and metadata for malformed v2 %j", async (cell) => {
    provideReads(cell);
    await expect(renderPage()).rejects.toBeInstanceOf(RoastSchemaError);
    await expect(generateMetadata({ params: Promise.resolve({ slug }) })).rejects.toBeInstanceOf(RoastSchemaError);
    expect(notFound).not.toHaveBeenCalled();
    expect(vi.mocked(executeStatement).mock.calls.every(([statement]) => statement.includes("from roast_by_slug"))).toBe(true);
  });

  it("private and unknown slugs with zero visible SQL rows share 404 and minimal metadata without review reads", async () => {
    provideReads(summary, false);
    for (const publicSlug of ["privateroastseed123", "unknownroastseed123"]) {
      await expect(renderPage(publicSlug)).rejects.toBe(notFoundSentinel);
      expect(await generateMetadata({ params: Promise.resolve({ slug: publicSlug }) })).toEqual({ title: "RoastPilot Cloud" });
    }
    expect(notFound).toHaveBeenCalledTimes(2);
    expect(executeStatement).toHaveBeenCalledTimes(4);
    for (const [statement, bindings] of vi.mocked(executeStatement).mock.calls) {
      expect(statement).toContain("from roast_by_slug");
      expect(["privateroastseed123", "unknownroastseed123"]).toContain(bindings?.["1"].value);
    }
  });
});
