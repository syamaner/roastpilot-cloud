/** Pure exact arithmetic for the pinned offline summary model. */
const Z = BigInt(0), O = BigInt(1), TWO = BigInt(2);
export type Rational = readonly [bigint, bigint];
/** An operand outside the deliberately closed model. */
export class UnsupportedValue extends Error {}
/** Construct a reduced signed rational with positive denominator. */
export function rational(n: bigint, d: bigint = O): Rational {
  if (d === Z) throw new UnsupportedValue();
  if (d < Z) { n = -n; d = -d; }
  let a = n < Z ? -n : n, b = d;
  while (b !== Z) { const next = a % b; a = b; b = next; }
  return [n / a, d / a];
}
export const add = (a: Rational, b: Rational): Rational => rational(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
export const sub = (a: Rational, b: Rational): Rational => rational(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
export const mul = (a: Rational, b: Rational): Rational => rational(a[0] * b[0], a[1] * b[1]);
export const compare = (a: Rational, b: Rational): number => a[0] * b[1] < b[0] * a[1] ? -1 : Number(a[0] * b[1] !== b[0] * a[1]);
export const absolute = (a: Rational): Rational => [a[0] < Z ? -a[0] : a[0], a[1]];
export const render = (a: Rational | null): string | null => a === null ? null : a[1] === O ? String(a[0]) : `${a[0]}/${a[1]}`;
/** Recover every finite binary64 value, including subnormals, exactly. */
export function binary64(n: number): Rational {
  if (!Number.isFinite(n)) throw new UnsupportedValue();
  const v = new DataView(new ArrayBuffer(8)); v.setFloat64(0, n);
  const bits = v.getBigUint64(0), fraction = bits & ((O << BigInt(52)) - O), exponent = Number((bits >> BigInt(52)) & BigInt(2047));
  const significand = exponent === 0 ? fraction : fraction + (O << BigInt(52));
  const power = exponent === 0 ? -1074 : exponent - 1075;
  const sign = (bits >> BigInt(63)) === Z ? O : -O;
  return power >= 0 ? rational(sign * significand * TWO ** BigInt(power)) : rational(sign * significand, TWO ** BigInt(-power));
}
/** Round only bounded decimal summary operands to finite binary64. */
export function decimalFloat(token: string): Rational {
  const m = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE]([+-]?[0-9]+))?$/.exec(token);
  if (token.length > 128 || m === null || Math.abs(Number(m[1] ?? 0)) > 400) throw new UnsupportedValue();
  return binary64(Number(token));
}
/** Average non-null exact operands. */
export function mean(values: readonly (Rational | null)[]): Rational | null {
  const xs = values.filter((v): v is Rational => v !== null);
  return xs.length === 0 ? null : mul(xs.reduce(add, rational(Z)), rational(O, BigInt(xs.length)));
}
/** Exact sample variance; the expectation is STDDEV squared, never its root. */
export function variance(values: readonly (Rational | null)[]): Rational | null {
  const xs = values.filter((v): v is Rational => v !== null), n = BigInt(xs.length);
  if (xs.length < 2) return null; // B18
  const sum = xs.reduce(add, rational(Z)), squares = xs.map((x) => mul(x, x)).reduce(add, rational(Z));
  return mul(sub(mul(rational(n), squares), mul(sum, sum)), rational(O, n * (n - O))); // B17
}
const floor = (a: bigint, b: bigint): bigint => a >= Z ? a / b : (a - b + O) / b;
/** Parse the pinned timestamp token grammar into exact UTC nanoseconds. */
export function timestamp(token: string): bigint {
  const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})(?:\.([0-9]{1,9}))?(Z|([+-])([0-9]{2}):([0-9]{2}))$/.exec(token);
  if (!m) throw new UnsupportedValue();
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map(Number), oh = Number(m[10] ?? 0), om = Number(m[11] ?? 0);
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > days[mo - 1] || h > 23 || mi > 59 || s > 59 || oh > 14 || om > 59 || (oh === 14 && om !== 0)) throw new UnsupportedValue();
  const prior = y - 1;
  const day = 365 * prior + Math.floor(prior / 4) - Math.floor(prior / 100) + Math.floor(prior / 400) + days.slice(0, mo - 1).reduce((a, b) => a + b, 0) + d - 1 - 719162;
  const offset = (oh * 60 + om) * (m[9] === "-" ? -1 : 1);
  return BigInt(day * 86400 + h * 3600 + mi * 60 + s - offset * 60) * BigInt(1000000000) + BigInt((m[7] ?? "").padEnd(9, "0"));
}
/** UTC millisecond boundary subtraction, also before the Unix epoch. */
export function milliseconds(start: bigint, end: bigint): bigint {
  return floor(end, BigInt(1000000)) - floor(start, BigInt(1000000)); // B16
}
