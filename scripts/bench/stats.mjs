// The saved value and the A/B interval must use the same estimator.
const sorted = (xs) => [...xs].sort((a, b) => a - b);
function quantile(s, q) {
  const p = (s.length - 1) * q;
  const lo = Math.floor(p), hi = Math.ceil(p);
  return s[lo] + (s[hi] - s[lo]) * (p - lo);
}
const median = (xs) => quantile(sorted(xs), 0.5);
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function summary(xs) {
  const s = sorted(xs);
  const m = quantile(s, 0.5);
  const mad = median(s.map((x) => Math.abs(x - m)));
  return {
    median: m, mean: mean(xs), p25: quantile(s, 0.25), p75: quantile(s, 0.75), p95: quantile(s, 0.95),
    min: s[0], max: s.at(-1), n: s.length, mad, mad_pct: (mad / m) * 100,
  };
}

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Resample matching trial slots together, then take the ratio of the two estimates in each draw. */
export function bootstrapRatio(a, b, seed, estimator) {
  if (!a.length || a.length !== b.length) throw new Error("a paired interval needs the same nonzero number of samples on both sides");
  const estimate = estimator === "mean" ? mean : median;
  const r = rng(seed), out = [];
  for (let k = 0; k < 2000; k++) {
    const x = [], y = [];
    for (let i = 0; i < a.length; i++) {
      const j = Math.floor(r() * a.length);
      x.push(a[j]);
      y.push(b[j]);
    }
    const base = estimate(x);
    if (base <= 0) return null;
    out.push(estimate(y) / base);
  }
  const ratios = sorted(out);
  return [quantile(ratios, 0.025), quantile(ratios, 0.975)];
}
