import { clamp, mean, median, percentile, robust } from './curves.js';
import { HITS, RATE } from './spectra.js';

// How a song is counted: its beats and bars, what a beat is made of (quarters or thirds) and how fast the drums go.

// How much a drum's bins rise from one frame to the next.
export function rises({ hits, loudest }, frames) {
  const wide = hits.length / frames,
    out = {};
  let column = 0;
  for (const [name, [a, b]] of Object.entries(HITS)) {
    const rise = new Float64Array(frames),
      last = new Float64Array(b - a);
    for (let f = 0; f < frames; f++) {
      let v = 0;
      for (let k = 0; k < b - a; k++) {
        const now = Math.log1p((100 * hits[f * wide + column + k]) / (loudest || 1));
        if (f) v += Math.max(0, now - last[k]);
        last[k] = now;
      }
      rise[f] = v / (b - a);
    }
    out[name] = robust(rise, 99.5);
    column += b - a;
  }
  return out;
}
// The strongest value within `near` frames of t.
export const at = (x, t, near) => {
  const k = Math.round(t * RATE);
  let v = 0;
  for (let i = Math.max(0, k - near); i <= Math.min(x.length - 1, k + near); i++) v = Math.max(v, x[i]);
  return v;
};

// How much the drums race, from 0 to 1, twenty times a second: whether the bass drum or the snare has far more than the
// usual three or four strong hits a second, as in a run on two bass drums. A distorted guitar rattles like that too, so
// the bass drum's own pattern (events) has to be dense as well.
export const RACE_RATE = 20;
export function racing(rise, events, frames) {
  const count = Math.ceil((frames / RATE) * RACE_RATE),
    rate = x => {
      const hits = new Float64Array(count);
      for (let f = 1; f < frames - 1; f++)
        if (x[f] > 0.5 && x[f] >= x[f - 1] && x[f] > x[f + 1] && x[f] >= (x[f - 2] ?? 0) && x[f] > (x[f + 2] ?? 0))
          hits[Math.floor((f / RATE) * RACE_RATE)]++;
      return hits;
    },
    // Over a second and a half around it.
    over = Math.round(0.75 * RACE_RATE),
    smooth = x => x.map((_, i) => mean(x, i - over, i + over + 1) * RACE_RATE),
    kick = smooth(rate(rise.kick)),
    snare = smooth(rate(rise.snare));
  return kick.map((v, i) => {
    const t = i / RACE_RATE,
      dense = events.filter(e => Math.abs(e.t - t) < 1).length / 2;
    return clamp((Math.max(v, snare[i]) - 5) / 2.5) * clamp((dense - 3) / 1.5);
  });
}

const SLOW = 0.72; // seconds
// The beats, from what the networks counted: [{ t, n, thirds }]. n is the number in the bar.
export function countOut(counted, attack, seconds) {
  let times = counted.map(([t]) => t),
    numbers = counted.map(([, n]) => n);
  const period = median(times.slice(1).map((t, k) => t - times[k])),
    perBar = Math.max(...numbers);
  // Carry the count on to both ends of the song.
  while (times[0] - period > -0.02) {
    times = [times[0] - period, ...times];
    numbers = [((numbers[0] - 2 + perBar) % perBar) + 1, ...numbers];
  }
  while (times.at(-1) + period < seconds) {
    times.push(times.at(-1) + period);
    numbers.push((numbers.at(-1) % perBar) + 1);
  }
  const long = k => (times[k + 1] ?? times[k] + period) - times[k],
    inside = (k, share) => at(attack, times[k] + share * long(k), 2);

  // The networks count a fast song in half its beats, or fewer. Where a slow beat has a second one in its middle that is
  // hit nearly as hard, both are beats, and a bar is half as long.
  const slow = times.map((_, k) => k).filter(k => long(k) > SLOW),
    middle = mean(slow.map(k => inside(k, 0.5))),
    start = mean(slow.map(k => inside(k, 0))),
    halved = slow.length > 8 && middle > 0.65 * start;
  let beats = times.map((t, k) => ({ t, n: numbers[k] }));
  if (halved) {
    const out = [];
    let n = 0;
    times.forEach((t, k) => {
      if (numbers[k] === 1) n = 0;
      out.push({ t, n: (n++ % perBar) + 1 });
      if (long(k) > SLOW) out.push({ t: t + long(k) / 2, n: (n++ % perBar) + 1 });
    });
    beats = out;
  }

  // Whether the hits inside a beat are at its thirds or at its quarters, over the sixteen beats around it.
  const share = (b, k, x) => at(attack, b.t + x * ((beats[k + 1]?.t ?? b.t + period) - b.t), 2),
    third = beats.map((b, k) => share(b, k, 1 / 3) + share(b, k, 2 / 3)),
    quarter = beats.map((b, k) => share(b, k, 1 / 4) + share(b, k, 3 / 4));
  beats.forEach((b, k) => (b.thirds = mean(third, k - 8, k + 8) > 1.25 * mean(quarter, k - 8, k + 8)));
  return { beats, perBar };
}

// The moments inside every beat on which something can be hit: four, or three in a beat of thirds. place is where it is
// in the bar, in twelfths of a beat.
export function slotsOf(beats, period, seconds) {
  const slots = beats.flatMap((b, k) => {
    const next = beats[k + 1]?.t ?? b.t + period,
      n = b.thirds ? 3 : 4;
    return Array.from({ length: n }, (_, q) => ({
      t: b.t + ((next - b.t) * q) / n,
      place: (b.n - 1) * 12 + (12 / n) * q,
    }));
  });
  return slots.filter(s => s.t >= -0.02 && s.t < seconds);
}

// Counts on from the start of every part, as if each of them starts with a new bar.
export function restart(beats, parts, perBar) {
  let k = beats.findIndex(b => b.n === 1);
  for (const { from } of parts.slice(1)) {
    const start = beats.findIndex(b => b.t > from - 0.05),
      by = beats[start]?.n - 1;
    if (start > k && by)
      for (let i = start; i < beats.length; i++) beats[i].n = ((beats[i].n - 1 - by + perBar) % perBar) + 1;
    k = start;
  }
}

// Where the whole band holds still for a moment, in a part that is loud otherwise: [{ from, to }].
const STILL = 10; // dB under the usual of the ten seconds around it
export function stopsIn(mel, frames) {
  const wide = mel.length / frames,
    loud = Float64Array.from({ length: frames }, (_, f) => {
      let v = 0;
      for (let g = Math.max(0, f - 3) * wide; g < Math.min(frames, f + 4) * wide; g++) v += mel[g];
      return 10 * Math.log10(v / 7 + 1e-6);
    }),
    top = percentile(loud, 90),
    usual = Float64Array.from({ length: Math.ceil(frames / RATE) + 1 }, (_, s) =>
      percentile(loud.subarray(Math.max(0, (s - 5) * RATE), Math.min(frames, (s + 5) * RATE)), 60),
    ),
    out = [];
  let from = -1;
  for (let f = 0; f <= frames; f++) {
    const near = usual[Math.round(f / RATE)],
      still = f < frames && near > top - 6 && loud[f] < near - STILL;
    if (still && from < 0) from = f;
    if (!still && from >= 0) {
      const last = out.at(-1);
      // A drum or a syllable on its own doesn't end it.
      if (last && from / RATE - last.to < 0.3) last.to = f / RATE;
      else out.push({ from: from / RATE, to: f / RATE });
      from = -1;
    }
  }
  const long = out.filter(s => s.to - s.from >= 0.4 && s.to - s.from < 3);
  // One after the other they are the rhythm.
  return long.filter(s => long.filter(o => Math.abs(o.from - s.from) < 6).length < 3);
}
