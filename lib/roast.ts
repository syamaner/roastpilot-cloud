/**
 * Typed reads from PUBLIC_WEB's two secure views.
 *
 * D-C4-2 deliberately uses two clocks: headline times start when beans are
 * charged, while curve temperatures use the telemetry row nearest each event
 * on the session-start clock. The winning row's bean temperature is returned
 * including null; drop temperature is anchored to beans_dropped_at_utc.
 */

import { z } from "zod";
import { executeStatement, type SqlApiResult } from "./sqlapi";

const ROAST_COLUMNS = [
  "public_slug",
  "bean_origin",
  "bean_varietal",
  "bean_weight_g",
  "profile_name",
  "roast_level",
  "roasted_at_utc",
  "created_at",
  "summary",
  "curve",
  "operator_rating",
] as const;

const REVIEW_COLUMNS = [
  "public_slug",
  "reviewer_name",
  "score",
  "aroma",
  "acidity",
  "sweetness",
  "body",
  "aftertaste",
  "brew_method",
  "notes",
  "created_at",
] as const;

const RATING_COLUMNS = ["review_count", "average_score"] as const;

/** The D-C5-4 cap keeps the reviews read inside lib/sqlapi.ts's single-partition transport guard; tie-broken ordering makes the returned set deterministic up to identical rows. Pinned in a test. */
export const REVIEWS_LIMIT = 50;

const ROAST_STATEMENT =
  "select public_slug,bean_origin,bean_varietal,bean_weight_g,profile_name,roast_level,roasted_at_utc,created_at,summary,curve,operator_rating from roast_by_slug where public_slug = :1";
const REVIEWS_STATEMENT =
  `select public_slug,reviewer_name,score,aroma,acidity,sweetness,body,aftertaste,brew_method,notes,created_at from reviews_by_roast where public_slug = :1 order by created_at desc, reviewer_name, score, aroma, acidity, sweetness, body, aftertaste, brew_method, notes limit ${REVIEWS_LIMIT}`;
const RATING_STATEMENT =
  "select count(*) as review_count, avg(score) as average_score from reviews_by_roast where public_slug = :1";

const isoTimestamp = z.iso.datetime({ offset: true });
const numberCell = z
  .string()
  .refine((value) => value.trim() !== "")
  .transform(Number)
  .pipe(z.number().finite());
const nullableNumberCell = numberCell.nullable();
const operatorRatingCell = z.enum(["1", "2", "3", "4", "5"]).transform(Number).nullable();
const reviewCountCell = numberCell.pipe(z.number().int().nonnegative());

export const CurveSampleSchema = z.strictObject({
  elapsed_s: z.number().finite().nullable(),
  bean_temp_c: z.number().finite().nullable(),
  env_temp_c: z.number().finite().nullable(),
  heat_percent: z.number().finite().nullable(),
  fan_percent: z.number().finite().nullable(),
  ror_c_per_min: z.number().finite().nullable(),
});

export interface CurveSample {
  elapsed_s: number | null;
  bean_temp_c: number | null;
  env_temp_c: number | null;
  heat_percent: number | null;
  fan_percent: number | null;
  ror_c_per_min: number | null;
}

const summaryFields = {
  started_at_utc: isoTimestamp,
  first_crack_at_utc: isoTimestamp,
  beans_added_at_utc: isoTimestamp,
  beans_dropped_at_utc: isoTimestamp,
  total_roast_seconds: z.number().finite(),
  development_time_percent: z.number().finite(),
};
/** Producer-declarable observations in canonical wire order. */
const K5 = [
  "first_crack_at_utc", "beans_added_at_utc", "beans_dropped_at_utc",
  "total_roast_seconds", "development_time_percent",
] as const;
const presentationFields = {
  started_at_utc: isoTimestamp,
  first_crack_at_utc: isoTimestamp.nullable(),
  beans_added_at_utc: isoTimestamp.nullable(),
  beans_dropped_at_utc: isoTimestamp.nullable(),
  total_roast_seconds: z.number().finite().nullable(),
  development_time_percent: z.number().finite().nullable(),
};
export const RoastSummarySchema = z.strictObject(presentationFields);
/** Closed v1 wire decoder, before presentation revalidation. */
export const CuratedSummaryV1Schema = z.strictObject({
  curated_version: z.literal(1),
  ...summaryFields,
});

// G bounds v2 timestamps independently of calendar validation.
const v2Timestamp = isoTimestamp.refine((value) =>
  /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,9})?(Z|[+-][0-9]{2}:[0-9]{2})$/.test(value),
);
/** Closed v2 wire decoder, before presentation revalidation. */
export const CuratedSummaryV2Schema = z.strictObject({
  curated_version: z.literal(2),
  started_at_utc: v2Timestamp,
  first_crack_at_utc: v2Timestamp.nullable(),
  beans_added_at_utc: v2Timestamp.nullable(),
  beans_dropped_at_utc: v2Timestamp.nullable(),
  total_roast_seconds: z.number().finite().nullable(),
  development_time_percent: z.number().finite().nullable(),
  unavailable: z.array(z.enum(K5)).max(5),
}).superRefine((value, ctx) => {
  let previousRank = -1;
  for (const key of value.unavailable) {
    const rank = K5.indexOf(key);
    if (rank <= previousRank) ctx.addIssue({ code: "custom", message: "Invalid observation order" });
    previousRank = rank;
  }
  for (const key of K5) {
    if ((value[key] === null) !== value.unavailable.includes(key)) {
      ctx.addIssue({ code: "custom", message: "Invalid observation declaration" });
    }
  }
});

export type RoastSummary = z.infer<typeof RoastSummarySchema>;

export const RoastViewRowSchema = z.strictObject({
  public_slug: z.string(),
  bean_origin: z.string().nullable(),
  bean_varietal: z.string().nullable(),
  bean_weight_g: nullableNumberCell,
  profile_name: z.string().nullable(),
  roast_level: z.string().nullable(),
  roasted_at_utc: z.string().nullable(),
  created_at: z.string(),
  summary: RoastSummarySchema,
  curve: z.array(CurveSampleSchema).nullable(),
  operator_rating: operatorRatingCell,
});

export const ReviewViewRowSchema = z.strictObject({
  public_slug: z.string(),
  reviewer_name: z.string().nullable(),
  score: numberCell,
  aroma: nullableNumberCell,
  acidity: nullableNumberCell,
  sweetness: nullableNumberCell,
  body: nullableNumberCell,
  aftertaste: nullableNumberCell,
  brew_method: z.string().nullable(),
  notes: z.string().nullable(),
  created_at: z.string(),
});

export type Measurement<T> =
  | { status: "available"; value: T }
  | { status: "unavailable" };

export interface RoastStats {
  totalRoastSeconds: Measurement<number>;
  firstCrackSeconds: Measurement<number>;
  developmentTimePercent: Measurement<number>;
  firstCrackTempC: Measurement<number | null>;
  dropTempC: Measurement<number | null>;
}

function observed<T>(value: T | null): Measurement<T> {
  return value === null ? { status: "unavailable" } : { status: "available", value };
}

export interface Roast {
  public_slug: string;
  bean_origin: string | null;
  bean_varietal: string | null;
  bean_weight_g: number | null;
  profile_name: string | null;
  roast_level: string | null;
  roasted_at_utc: string | null;
  created_at: string;
  summary: RoastSummary;
  curve: CurveSample[] | null;
  operator_rating: number | null;
  stats: RoastStats;
}

export interface Review {
  public_slug: string;
  reviewer_name: string | null;
  score: number;
  aroma: number | null;
  acidity: number | null;
  sweetness: number | null;
  body: number | null;
  aftertaste: number | null;
  brew_method: string | null;
  notes: string | null;
  created_at: string;
}

export interface RoastRating {
  reviewCount: number;
  averageScore: number | null;
}

/** A bounded validation failure that never exposes result-cell contents. */
export class RoastSchemaError extends Error {
  constructor() {
    super("Roast read data did not match the expected schema.");
    this.name = "RoastSchemaError";
  }
}

function schemaError(): RoastSchemaError {
  return new RoastSchemaError();
}

function assertColumns(
  result: SqlApiResult,
  expected: readonly string[],
): void {
  const actual = result.columns.map((column) => column.name.toLowerCase());
  if (
    actual.length !== expected.length ||
    actual.some((name, index) => name !== expected[index])
  ) {
    throw schemaError();
  }
}

function assertRowCount(result: SqlApiResult): void {
  if (result.rowCount !== result.rows.length) throw schemaError();
}

function parseVariant<T>(cell: string, schema: z.ZodType<T>): T {
  let value: unknown;
  try {
    value = JSON.parse(cell);
  } catch {
    throw schemaError();
  }

  const parsed = schema.safeParse(value);
  if (!parsed.success) throw schemaError();
  return parsed.data;
}

function parseRoastRow(row: ReadonlyArray<string | null>): Roast {
  if (row.length !== ROAST_COLUMNS.length || row[8] === null) {
    throw schemaError();
  }

  const value = parseVariant(row[8], z.unknown());
  if (typeof value !== "object" || value === null || Array.isArray(value) ||
      !Object.hasOwn(value, "curated_version")) throw schemaError();
  const version = (value as Record<string, unknown>).curated_version;
  const decoded = version === 1
    ? CuratedSummaryV1Schema.safeParse(value)
    : version === 2 ? CuratedSummaryV2Schema.safeParse(value) : null;
  if (decoded === null || !decoded.success) throw schemaError();
  const curated = decoded.data;
  const summary: RoastSummary = {
    started_at_utc: curated.started_at_utc,
    first_crack_at_utc: curated.first_crack_at_utc,
    beans_added_at_utc: curated.beans_added_at_utc,
    beans_dropped_at_utc: curated.beans_dropped_at_utc,
    total_roast_seconds: curated.total_roast_seconds,
    development_time_percent: curated.development_time_percent,
  };
  const curve =
    row[9] === null
      ? null
      : parseVariant(row[9], z.array(CurveSampleSchema));
  const parsed = RoastViewRowSchema.safeParse({
    public_slug: row[0],
    bean_origin: row[1],
    bean_varietal: row[2],
    bean_weight_g: row[3],
    profile_name: row[4],
    roast_level: row[5],
    roasted_at_utc: row[6],
    created_at: row[7],
    summary,
    curve,
    operator_rating: row[10],
  });
  if (!parsed.success) throw schemaError();

  const firstCrackSeconds =
    summary.first_crack_at_utc === null || summary.beans_added_at_utc === null
      ? null
      : (Date.parse(summary.first_crack_at_utc) -
          Date.parse(summary.beans_added_at_utc)) / 1_000;
  // Unreachable after RoastSummarySchema validates both ISO timestamps.
  /* v8 ignore next */
  if (firstCrackSeconds !== null && !Number.isFinite(firstCrackSeconds)) throw schemaError();

  return {
    ...parsed.data,
    stats: {
      totalRoastSeconds: observed(summary.total_roast_seconds),
      firstCrackSeconds: observed(firstCrackSeconds),
      developmentTimePercent: observed(summary.development_time_percent),
      firstCrackTempC: summary.first_crack_at_utc === null
        ? { status: "unavailable" } : { status: "available", value: firstCrackTempC(curve, summary) },
      dropTempC: summary.beans_dropped_at_utc === null
        ? { status: "unavailable" } : { status: "available", value: dropTempC(curve, summary) },
    },
  };
}

function parseReviewRow(row: ReadonlyArray<string | null>): Review {
  if (row.length !== REVIEW_COLUMNS.length) throw schemaError();
  const parsed = ReviewViewRowSchema.safeParse({
    public_slug: row[0],
    reviewer_name: row[1],
    score: row[2],
    aroma: row[3],
    acidity: row[4],
    sweetness: row[5],
    body: row[6],
    aftertaste: row[7],
    brew_method: row[8],
    notes: row[9],
    created_at: row[10],
  });
  if (!parsed.success) throw schemaError();
  return parsed.data;
}

function nearestSampleTempC(
  curve: CurveSample[] | null,
  summary: RoastSummary,
  eventKey: "first_crack_at_utc" | "beans_dropped_at_utc",
): number | null {
  const EPSILON = 1e-9;
  const event = summary[eventKey];
  if (event === null || curve === null || curve.length === 0) return null;

  const eventElapsed =
    (Date.parse(event) - Date.parse(summary.started_at_utc)) /
    1_000;
  // Unreachable after RoastSummarySchema validates both ISO timestamps.
  /* v8 ignore next */
  if (!Number.isFinite(eventElapsed)) return null;

  let nearest: {
    elapsed: number;
    temperature: number | null;
    distance: number;
  } | null = null;
  // Accepted non-security residual: elapsed_s is assumed effectively unique per
  // roast but is not constrained. Exact duplicates with different temperatures
  // follow secure-view array order here, unlike the procedure's temperature
  // tiebreaker; duplicate elapsed_s represents malformed telemetry ingest.
  for (const sample of curve) {
    if (
      typeof sample.elapsed_s !== "number" ||
      !Number.isFinite(sample.elapsed_s)
    ) {
      continue;
    }
    const distance = Math.abs(sample.elapsed_s - eventElapsed);
    if (
      nearest === null ||
      distance < nearest.distance - EPSILON ||
      (Math.abs(distance - nearest.distance) <= EPSILON &&
        sample.elapsed_s < nearest.elapsed)
    ) {
      nearest = {
        elapsed: sample.elapsed_s,
        temperature: sample.bean_temp_c,
        distance,
      };
    }
  }
  return nearest?.temperature ?? null;
}

/** Returns the nearest telemetry row's temperature at first crack. */
export function firstCrackTempC(
  curve: CurveSample[] | null,
  summary: RoastSummary,
): number | null {
  return nearestSampleTempC(curve, summary, "first_crack_at_utc");
}

/** Returns the nearest telemetry row's temperature at drop. */
export function dropTempC(
  curve: CurveSample[] | null,
  summary: RoastSummary,
): number | null {
  return nearestSampleTempC(curve, summary, "beans_dropped_at_utc");
}

function slugBinding(slug: string) {
  return { "1": { type: "TEXT", value: slug } };
}

export async function getRoastBySlug(slug: string): Promise<Roast | null> {
  const result = await executeStatement(ROAST_STATEMENT, slugBinding(slug));
  assertColumns(result, ROAST_COLUMNS);
  assertRowCount(result);
  if (result.rowCount === 0) return null;
  if (result.rowCount !== 1) throw schemaError();
  return parseRoastRow(result.rows[0]);
}

export async function getReviewsByRoast(slug: string): Promise<Review[]> {
  const result = await executeStatement(REVIEWS_STATEMENT, slugBinding(slug));
  assertColumns(result, REVIEW_COLUMNS);
  assertRowCount(result);
  if (result.rowCount === 0) return [];
  return result.rows.map(parseReviewRow);
}

export async function getRoastRatingBySlug(
  slug: string,
): Promise<RoastRating> {
  const result = await executeStatement(RATING_STATEMENT, slugBinding(slug));
  assertColumns(result, RATING_COLUMNS);
  assertRowCount(result);
  if (result.rowCount !== 1) throw schemaError();

  const parsed = z
    .strictObject({
      reviewCount: reviewCountCell,
      averageScore: nullableNumberCell,
    })
    .safeParse({
      reviewCount: result.rows[0][0],
      averageScore: result.rows[0][1],
    });
  if (!parsed.success) throw schemaError();
  if ((parsed.data.reviewCount === 0) !== (parsed.data.averageScore === null)) {
    throw schemaError();
  }
  return parsed.data;
}
