import { clamp, mean, percentile } from './curves.js';
import { RATE } from './spectra.js';

// What there is to hear in music without a clear beat, chord or tune, such as the soft opening of an ambient piece: how
// its low, middle and high sounds swell, and every sound that stands out for a moment. All of it is measured against the
// seconds around it instead of the whole song, so a soft passage has as much to tell as a loud one.
const WIDE = 128, // bands in a row of mel
  STEP = 5, // rows that count as one
  RANGES = [
    [0, 16],
    [16, 60],
    [60, WIDE],
  ],
  GROUPS = 32, // of four bands, in which a new sound is looked for
  APART = 0.7; // seconds between two sounds that stand out, at least
export const AIR_RATE = RATE / STEP;

const db = power => 10 * Math.log10(power + 1e-7);
// Averaged over some seconds around every moment.
const slow = (x, seconds) => {
  const reach = Math.round((seconds * AIR_RATE) / 2);
  return x.map((_, i) => mean(x, i - reach, i + reach + 1));
};
// The given percentiles of the seconds around every second.
const around = (x, seconds, ...shares) => {
  const reach = seconds * AIR_RATE,
    rows = Array.from({ length: Math.ceil(x.length / AIR_RATE) }, (_, s) => {
      const near = x.subarray(Math.max(0, s * AIR_RATE - reach), s * AIR_RATE + reach);
      return shares.map(q => percentile(near, q));
    });
  return i => rows[Math.min(rows.length - 1, Math.round(i / AIR_RATE))];
};

// { low, mid, high, soft, events }: four curves from 0 to 1 at AIR_RATE, and events { t, v, h }. soft is how far the
// music is under the song's usual loudness.
export function air(mel, frames) {
  const n = Math.max(1, Math.floor(frames / STEP)),
    power = (f, from, to) => {
      let v = 0;
      for (let q = f * STEP; q < Math.min(frames, (f + 1) * STEP); q++)
        for (let m = from; m < to; m++) v += mel[q * WIDE + m];
      return v / STEP;
    },
    whole = Float64Array.from({ length: n }, (_, f) => db(power(f, 0, WIDE))),
    // Next to nothing is nothing, also in a file without any sound.
    top = Math.max(percentile(whole, 95), -10),
    audible = slow(whole, 1).map(v => clamp((v - top + 50) / 15)),
    [low, mid, high] = RANGES.map(([from, to]) => {
      const x = slow(
          Float64Array.from({ length: n }, (_, f) => db(power(f, from, to))),
          0.5,
        ),
        near = around(x, 12, 10, 92);
      return x.map((v, f) => {
        const [bottom, most] = near(f);
        return audible[f] * clamp((v - most) / Math.max(most - bottom, 6) + 1);
      });
    }),
    usual = percentile(whole, 75),
    soft = slow(whole, 4).map(v => clamp((usual - v - 4) / 6));

  // A sound that stands out: many bands rise at once, more than they usually do around it.
  const size = WIDE / GROUPS,
    rows = Array.from({ length: n }, (_, f) =>
      Float64Array.from({ length: GROUPS }, (_, g) => power(f, g * size, (g + 1) * size)),
    ),
    floor = around(
      whole.map(v => 10 ** (v / 10)),
      6,
      50,
    ),
    rise = new Float64Array(n),
    height = new Float64Array(n);
  for (let f = 2; f < n; f++) {
    const base = (0.2 * floor(f)[0]) / GROUPS + 1e-7;
    let at = 0;
    for (let g = 0; g < GROUPS; g++) {
      const up = Math.max(0, db(rows[f][g] + base) - db(Math.max(rows[f - 1][g], rows[f - 2][g]) + base));
      rise[f] += up;
      at += up * g;
    }
    height[f] = rise[f] ? at / rise[f] : 0;
  }
  const near = around(rise, 6, 50, 97),
    events = [];
  Array.from({ length: n }, (_, f) => ({ f, v: (rise[f] - near(f)[0]) / Math.max(1, near(f)[1] - near(f)[0]) }))
    .filter(({ f, v }) => v > 0.5 && audible[f] > 0.1 && rise[f] >= (rise[f - 1] ?? 0) && rise[f] > (rise[f + 1] ?? 0))
    .sort((a, b) => b.v - a.v)
    .forEach(e => {
      if (events.every(o => Math.abs(o.f - e.f) >= APART * AIR_RATE)) events.push(e);
    });
  const heights = events.map(e => height[e.f]),
    [lowest, highest] = events.length ? [percentile(heights, 5), percentile(heights, 95)] : [0, 1];
  return {
    low,
    mid,
    high,
    soft,
    events: events
      .sort((a, b) => a.f - b.f)
      .map(({ f, v }) => ({
        t: f / AIR_RATE,
        v: clamp(v),
        h: clamp((height[f] - lowest) / Math.max(1, highest - lowest)),
      })),
  };
}
