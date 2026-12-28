// The number work of the analysis, as in tools/autoseq/common.py. Curves have 50 points a second.
export const CURVE_RATE = 50;

export function percentile(values, q) {
  const v = Float64Array.from(values).sort(),
    at = ((v.length - 1) * q) / 100,
    k = Math.floor(at);
  return v[k] + ((v[k + 1] ?? v[k]) - v[k]) * (at - k);
}
export const median = values => percentile(values, 50);
export const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));
// The mean of curve[from] up to curve[to], cut to the curve.
export function mean(curve, from = 0, to = curve.length) {
  let sum = 0;
  const a = clamp(from, 0, curve.length - 1),
    b = clamp(to, a + 1, curve.length);
  for (let i = a; i < b; i++) sum += curve[i];
  return sum / (b - a);
}

// Scaled so that the loudest moments, not a single peak, sit at 1.
export function robust(x, q = 98) {
  const top = x.length ? percentile(x, q) : 0;
  return Float64Array.from(x, v => (top > 0 ? clamp(v / top) : 0));
}

function smooth(x, seconds, rate) {
  const n = Math.max(1, Math.round(seconds * rate) | 1),
    reach = n >> 1,
    w = Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 1)) / (n + 1))),
    all = w.reduce((a, b) => a + b);
  return Float64Array.from(x, (_, i) => {
    let v = 0;
    for (let k = 0; k < n; k++) v += w[k] * x[clamp(i + k - reach, 0, x.length - 1)];
    return v / all;
  });
}

// A row of `rate` points a second as a curve.
export const toCurve = (x, rate, seconds) =>
  Float64Array.from({ length: Math.ceil(seconds * CURVE_RATE) }, (_, i) => {
    const at = Math.min(x.length - 1, (i / CURVE_RATE) * rate),
      k = Math.floor(at);
    return x[k] + ((x[k + 1] ?? x[k]) - x[k]) * (at - k);
  });

// Loudness from 0 to 1, from the song's own quiet to its own loud.
export function level(left, right) {
  const hop = 882,
    length = left.length,
    n = Math.ceil(length / hop),
    power = new Float64Array(n + 2);
  // A high shelf first, as in loudness meters: ears hear a bright chorus as louder than its power says.
  for (const x of [left, right]) {
    let x1 = 0,
      x2 = 0,
      y1 = 0,
      y2 = 0;
    for (let i = 0; i < length; i++) {
      const y =
        1.53512485958697 * x[i] -
        2.69169618940638 * x1 +
        1.19839281085285 * x2 +
        1.69065929318241 * y1 -
        0.73248077421585 * y2;
      x2 = x1;
      x1 = x[i];
      y2 = y1;
      y1 = y;
      power[1 + Math.floor(i / hop)] += (y * y) / 2;
    }
  }
  const db = Float64Array.from({ length: n }, (_, k) => {
      const p = power[k] + power[k + 1] + (power[k + 2] ?? 0);
      return 20 * Math.log10(Math.sqrt(p / (3 * hop)) + 1e-9);
    }),
    calm = smooth(db, 2, CURVE_RATE),
    // Mastered music may differ by only a few dB between its quiet and loud parts; those still have to look different.
    depth = clamp(percentile(calm, 95) - percentile(calm, 5), 6, 36) * 1.3,
    top = percentile(db, 97);
  return db.map(v => clamp(1 + (v - top) / depth));
}
