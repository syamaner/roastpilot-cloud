import { describe, expect, it } from "vitest";
import { absolute, add, binary64, compare, decimalFloat, mean, milliseconds, mul, rational, render, sub, timestamp, UnsupportedValue, variance } from "../scripts/c4/restore-baseline-exact.mts";
const q = (n: number, d = 1) => rational(BigInt(n), BigInt(d));
it("reduces signed rational arithmetic and canonical zero", () => {
  expect(render(rational(BigInt(6), BigInt(-4)))).toBe("-3/2"); expect(render(q(0, 999))).toBe("0");
  expect(() => q(1, 0)).toThrow(UnsupportedValue); expect(render(add(q(1, 2), q(1, 3)))).toBe("5/6");
  expect(render(sub(q(1), q(2)))).toBe("-1"); expect(render(mul(q(2, 3), q(3, 5)))).toBe("2/5");
  expect(compare(q(1), q(2))).toBe(-1); expect(compare(q(2), q(1))).toBe(1); expect(compare(q(1), q(1))).toBe(0);
  expect(render(absolute(q(-5, 2)))).toBe("5/2"); expect(render(absolute(q(5, 2)))).toBe("5/2"); expect(render(null)).toBeNull();
});
it("recovers binary64 normals, extrema, signed zero and subnormals exactly", () => {
  expect(render(binary64(0.1))).toBe("3602879701896397/36028797018963968"); expect(render(binary64(-0))).toBe("0"); expect(render(binary64(0))).toBe("0");
  expect(binary64(Number.MIN_VALUE)).toEqual([BigInt(1), BigInt(2) ** BigInt(1074)]);
  expect(binary64(Number.MAX_VALUE)).toEqual([(BigInt(2) ** BigInt(53) - BigInt(1)) * BigInt(2) ** BigInt(971), BigInt(1)]);
  expect(render(binary64(-2))).toBe("-2");
  for (const n of [NaN, Infinity, -Infinity]) expect(() => binary64(n)).toThrow(UnsupportedValue);
});
it("uses bounded decimal tokens with correctly rounded finite binary64", () => {
  expect(decimalFloat("0.1000000000000000055511151231257827021181583404541015625")).toEqual(binary64(0.1));
  expect(render(decimalFloat("-1e-400"))).toBe("0"); expect(render(decimalFloat("2.5E+1"))).toBe("25");
  for (const s of ["+1", "01", " 1", "1\n", "NaN", "1e401", "1e-401", "1e400", "1".repeat(129)]) expect(() => decimalFloat(s)).toThrow(UnsupportedValue);
});
it("averages only non-null operands with exact sums", () => {
  expect(mean([])).toBeNull(); expect(mean([null])).toBeNull(); expect(render(mean([q(1), null, q(2)]))).toBe("3/2");
});
describe("exact variance", () => {
  it("B17 checks the specified witness", () => { expect(render(variance([q(10), null, q(14)]))).toBe("8"); });
  it("B18 checks the specified witness", () => { expect(variance([null, q(14)])).toBeNull(); expect(variance([])).toBeNull(); });
});
it("validates Gregorian years, full timestamp grammar, offsets and nanoseconds", () => {
  expect(timestamp("1970-01-01T00:00:00Z")).toBe(BigInt(0));
  expect(timestamp("1970-01-01T14:00:00+14:00")).toBe(BigInt(0)); expect(timestamp("1969-12-31T10:00:00-14:00")).toBe(BigInt(0));
  expect(timestamp("1970-01-01T00:00:00.000000001Z")).toBe(BigInt(1));
  expect(timestamp("2000-03-01T00:00:00Z") - timestamp("2000-02-28T00:00:00Z")).toBe(BigInt(172800000000000));
  expect(timestamp("1900-03-01T00:00:00Z") - timestamp("1900-02-28T00:00:00Z")).toBe(BigInt(86400000000000));
  expect(timestamp("0001-01-01T00:00:00Z")).toBe(BigInt("-62135596800000000000")); expect(timestamp("9999-12-31T23:59:59.999999999Z")).toBe(BigInt("253402300799999999999"));
  for (const token of ["bad", "2024-01-01T00:00:00", "2024-01-01T00:00:00.1234567890Z", "0000-01-01T00:00:00Z", "1900-02-29T00:00:00Z", "2024-00-01T00:00:00Z", "2024-13-01T00:00:00Z", "2024-01-00T00:00:00Z", "2024-04-31T00:00:00Z", "2024-01-01T24:00:00Z", "2024-01-01T00:60:00Z", "2024-01-01T00:00:60Z", "2024-01-01T00:00:00+15:00", "2024-01-01T00:00:00+14:01", "2024-01-01T00:00:00+00:60"]) expect(() => timestamp(token)).toThrow(UnsupportedValue);
});
it("B16 checks the specified witness", () => { expect(milliseconds(timestamp("1969-12-31T23:59:59.999999999Z"), timestamp("1970-01-01T00:00:00Z"))).toBe(BigInt(1)); });
it("subtracts floored UTC millisecond boundaries rather than flooring the duration", () => {
  expect(milliseconds(timestamp("1970-01-01T00:00:00.000999999Z"), timestamp("1970-01-01T00:00:00.001000000Z"))).toBe(BigInt(1));
  expect(milliseconds(timestamp("1970-01-01T00:00:00.001Z"), timestamp("1969-12-31T23:59:59.999Z"))).toBe(BigInt(-2));
});
it("independently proves the 300ms binary64 distance collision", () => {
  // IEEE bit patterns: lower=5404319552844594/2^54, upper=5404319552844596/2^54.
  const denominator = BigInt(2) ** BigInt(54), lower = BigInt("5404319552844594"), upper = BigInt("5404319552844596");
  const exactLowerDistance = BigInt(3) * denominator - BigInt(10) * lower;
  const exactUpperDistance = BigInt(10) * upper - BigInt(3) * denominator;
  expect(exactLowerDistance).toBe(BigInt(12)); expect(exactUpperDistance).toBe(BigInt(8));
  const low = 0.29999999999999993, high = 0.30000000000000004;
  // Native IEEE extraction independently ties these literals to the integer oracle.
  const bits = (value: number) => { const v = new DataView(new ArrayBuffer(8)); v.setFloat64(0, value); return v.getBigUint64(0); };
  expect(bits(low)).toBe(BigInt("0x3fd3333333333332")); expect(bits(high)).toBe(BigInt("0x3fd3333333333334"));
  expect(low * Number(denominator)).toBe(Number(lower)); expect(high * Number(denominator)).toBe(Number(upper));
  expect(binary64(low)).toEqual(rational(lower, denominator)); expect(binary64(high)).toEqual(rational(upper, denominator));
  expect(exactUpperDistance < exactLowerDistance ? "high" : "low").toBe("high");
  expect(Math.abs(low - 0.3)).toBe(Math.abs(high - 0.3));
  const modelledWinner = [high, low].sort((a, b) => Math.abs(a - 0.3) - Math.abs(b - 0.3) || a - b)[0];
  expect(modelledWinner).toBe(low);
});
