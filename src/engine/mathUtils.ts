/** Small, dependency-free numeric helpers shared by the engine. */

export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const toRad = (deg: number): number => (deg * Math.PI) / 180;
export const toDeg = (rad: number): number => (rad * 180) / Math.PI;

export const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));

/** Abramowitz & Stegun 7.1.26 approximation (|error| < 1.5e-7). */
export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

/** Standard normal cumulative distribution function Φ(z). */
export const normalCdf = (z: number): number => 0.5 * (1 + erf(z / Math.SQRT2));

/** Probability that N(mean, sd) falls within [lo, hi]. */
export function probWithin(mean: number, sd: number, lo: number, hi: number): number {
  if (sd <= 0) return mean >= lo && mean <= hi ? 1 : 0;
  return normalCdf((hi - mean) / sd) - normalCdf((lo - mean) / sd);
}
