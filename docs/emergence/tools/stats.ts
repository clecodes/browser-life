// Small statistics shared by every round's analysis.
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const mean = (v: number[]) =>
  v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
export const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0;
};
// Mean of whole-seed values with a percentile interval from resampling seeds.
export function bootstrap(v: number[], draws = 10_000, seed = 1) {
  const random = rng(seed);
  const means = new Float64Array(draws);
  for (let d = 0; d < draws; d++) {
    let s = 0;
    for (let i = 0; i < v.length; i++) s += v[Math.floor(random() * v.length)];
    means[d] = s / v.length;
  }
  means.sort();
  return {
    mean: mean(v),
    lo: means[Math.floor(draws * 0.025)],
    hi: means[Math.ceil(draws * 0.975) - 1],
  };
}
export const fix = (x: number, d = 2) => x.toFixed(d);
export const span = (b: { mean: number; lo: number; hi: number }, d = 2) =>
  fix(b.mean, d) + " (" + fix(b.lo, d) + " to " + fix(b.hi, d) + ")";
