import { CURVE_RATE, clamp, level, mean, median, percentile, robust, toCurve } from './curves.js';
import { HITS, RATE } from './spectra.js';
import { CHROMA_RATE } from './pitch.js';

// Method "grid", the arranger: how the song is counted, which chords it has and what repeats. The same as
// tools/autoseq/grid.py, step by step, so change both; docs/auto-sequences.md says how it works.

const sum = values => values.reduce((a, b) => a + b, 0);
const event = (t, d, v, h = 0.5) => ({ t, d, v: clamp(v), h: clamp(h) });
const most = (count, score) => {
  let best = 0;
  for (let i = 1; i < count; i++) if (score(i) > score(best)) best = i;
  return best;
};

// How much a drum's bins rise from one frame to the next.
function rises({ hits, loudest }, frames) {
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
const at = (x, t, near) => {
  const k = Math.round(t * RATE);
  let v = 0;
  for (let i = Math.max(0, k - near); i <= Math.min(x.length - 1, k + near); i++) v = Math.max(v, x[i]);
  return v;
};

// The colour of the sound: twelve numbers per frame from the mel bands (MFCC 2 to 13).
function timbre(mel, frames) {
  const n = mel.length / frames,
    wave = Array.from({ length: 12 }, (_, c) =>
      Array.from({ length: n }, (_, k) => Math.sqrt(2 / n) * Math.cos((Math.PI * (2 * k + 1) * (c + 1)) / (2 * n))),
    ),
    db = Float64Array.from(mel, v => 10 * Math.log10(Math.max(1e-10, v))),
    out = new Float64Array(frames * 12);
  let top = -Infinity;
  for (const v of db) if (v > top) top = v;
  for (let f = 0; f < frames; f++)
    for (let c = 0; c < 12; c++)
      for (let k = 0; k < n; k++) out[f * 12 + c] += wave[c][k] * Math.max(top - 80, db[f * n + k]);
  // Each around zero and about as large as the others.
  for (let c = 0; c < 12; c++) {
    let m = 0,
      s = 0;
    for (let f = 0; f < frames; f++) m += out[f * 12 + c] / frames;
    for (let f = 0; f < frames; f++) s += (out[f * 12 + c] - m) ** 2 / frames;
    for (let f = 0; f < frames; f++) out[f * 12 + c] = (out[f * 12 + c] - m) / (Math.sqrt(s) + 1e-9);
  }
  return out;
}
const averages = (x, wide, from, to) => {
  const a = Math.min(from, x.length / wide - 1),
    b = clamp(to, a + 1, x.length / wide),
    row = new Array(wide).fill(0);
  for (let f = a; f < b; f++) for (let c = 0; c < wide; c++) row[c] += x[f * wide + c] / (b - a);
  return row;
};
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

const barsOf = beats => beats.filter(b => b.n === 1).map(b => b.t);

// Groups of two bars, or four quick ones, that sound alike get the same letter; a new letter starts a section.
function sections(notes, colour, energy, beats, seconds) {
  let starts = barsOf(beats);
  if (!starts.length || starts[0] > 0.3) starts = [0, ...starts];
  const edges = [...starts, seconds],
    rows = starts.map((a, k) => {
      const b = edges[k + 1],
        chroma = averages(
          notes,
          12,
          Math.floor(a * CHROMA_RATE),
          Math.max(Math.floor(a * CHROMA_RATE) + 1, Math.floor(b * CHROMA_RATE)),
        ),
        top = Math.max(...chroma) || 1,
        x = Math.floor(a * RATE),
        e = Math.floor(a * CURVE_RATE);
      return [
        ...chroma.map(v => (0.7 * v) / top),
        ...averages(colour, 12, x, Math.max(x + 1, Math.floor(b * RATE))).map(v => 0.45 * v),
        2.2 * mean(energy, e, Math.max(e + 1, Math.floor(b * CURVE_RATE))),
      ];
    }),
    size = median(edges.slice(1).map((e, k) => e - edges[k])) < 2.2 ? 4 : 2,
    groups = [];
  for (let k = 0; k < rows.length; k += size) {
    const part = rows.slice(k, k + size);
    groups.push(part[0].map((_, c) => sum(part.map(r => r[c])) / part.length));
  }
  const apart = groups.flatMap((a, i) => groups.slice(i + 1).map(b => distance(a, b))),
    usual = apart.length ? median(apart) : 1,
    kinds = [],
    parts = [],
    labels = [];
  groups.forEach((g, k) => {
    const near = kinds.map(q => distance(g, q));
    let n = near.length ? near.indexOf(Math.min(...near)) : -1;
    if (n < 0 || near[n] >= 0.8 * usual) n = kinds.push(g) - 1;
    const label = String.fromCharCode(65 + n);
    for (let b = 0; b < size; b++) labels.push(label);
    if (parts.at(-1)?.label !== label) parts.push({ from: k ? edges[size * k] : 0, label });
  });
  parts.forEach((p, k) => (p.to = parts[k + 1]?.from ?? seconds));
  return { parts, labelOf: bar => labels[bar] ?? parts.at(-1).label };
}

// Cuts long sections where the song gets clearly louder or quieter, and joins short ones that make no difference.
// Over a whole song a verse and a chorus with the same chords can sound alike to `sections`.
export function steps(parts, energy, bars) {
  const loud = (a, b) => {
      const x = Math.floor(a * CURVE_RATE);
      return mean(energy, x, Math.max(x + 1, Math.floor(b * CURVE_RATE)));
    },
    phrases = [];
  for (let k = 0; k + 4 < bars.length; k += 4) phrases.push(loud(bars[k], bars[k + 4]));
  const least = phrases.length > 3 ? Math.max(0.05, 0.2 * (percentile(phrases, 90) - percentile(phrases, 10))) : 1,
    out = [];
  const cut = (from, to, label) => {
    const inside = bars.filter(t => from - 0.1 <= t && t < to - 0.1);
    let size = 0,
      place = 0;
    // Never closer than four bars to an end, and compared over up to eight bars on both sides.
    for (let k = 4; k < inside.length - 3; k += 2) {
      const change = Math.abs(loud(inside[Math.max(0, k - 8)], inside[k]) - loud(inside[k], inside[k + 8] ?? to));
      if (change >= size) {
        size = change;
        place = inside[k];
      }
    }
    if (size > least) {
      cut(from, place, label);
      cut(place, to, label);
    } else out.push({ from, to, label });
  };
  for (const p of parts) cut(p.from, p.to, p.label);
  const bar = bars.length > 1 ? median(bars.slice(1).map((b, k) => b - bars[k])) : 2;
  for (let k = 1; k < out.length;) {
    const a = out[k - 1],
      b = out[k],
      short = Math.min(a.to - a.from, b.to - b.from);
    if (short < 0.5 * bar || (short < 3.5 * bar && Math.abs(loud(a.from, a.to) - loud(b.from, b.to)) < 0.04)) {
      const label = a.to - a.from < b.to - b.from ? b.label : a.label;
      out.splice(k - 1, 2, { from: a.from, to: b.to, label });
    } else k++;
  }
  return out.map(p => ({ ...p, energy: loud(p.from, p.to) }));
}

// Pitches from 0 (the layer's lowest) to 1 (its highest), ignoring stray outliers.
function heights(pitches) {
  const low = percentile(pitches, 4),
    high = percentile(pitches, 96);
  return pitches.map(p => clamp((p - low) / Math.max(high - low, 5)));
}

// One pitch per half beat, the smoothest strong path through how strongly every pitch sounds; equal neighbours make
// one note.
function line({ data, count }, slots, step, seconds) {
  const cells = slots.filter((_, k) => k % 2 === 0).map(s => s.t),
    score = cells.map(t =>
      averages(data, count, t > 0 ? Math.floor(t * RATE) : 0, Math.floor(Math.max(0, t + 2 * step) * RATE) + 1),
    ),
    top = Math.max(...score.map(r => Math.max(...r))) + 1e-9,
    from = [];
  for (const row of score) for (let p = 0; p < count; p++) row[p] /= top;
  let best = [...score[0]];
  for (const row of score.slice(1)) {
    const back = row.map((_, p) => most(count, q => best[q] - 0.012 * Math.min(12, Math.abs(q - p))));
    from.push(back);
    best = row.map((v, p) => best[back[p]] - 0.012 * Math.min(12, Math.abs(back[p] - p)) + v);
  }
  const path = [most(count, p => best[p])];
  for (const back of from.reverse()) path.unshift(back[path[0]]);
  const loud = path.map((p, k) => score[k][p]),
    loudest = Math.max(...loud),
    quiet = 0.42 * percentile(loud, 90),
    height = heights(path),
    events = [];
  let previous = null;
  cells.forEach((t, k) => {
    if (loud[k] < quiet) {
      previous = null;
      return;
    }
    // A held pitch that swells again is sung or played again.
    const again = k > 0 && loud[k] > 1.18 * loud[k - 1];
    if (previous === path[k] && !again) events.at(-1).d += 2 * step;
    else events.push(event(Math.max(0, t), 2 * step, 0.3 + (0.7 * loud[k]) / loudest, height[k]));
    previous = path[k];
  });
  const held = new Float64Array(Math.ceil(seconds * CURVE_RATE));
  for (const e of events) held.fill(e.v, Math.floor(e.t * CURVE_RATE), Math.floor((e.t + e.d) * CURVE_RATE));
  return { events, curve: held };
}

// A level curve drawn from the events: up at once, then falling off.
function envelope(events, seconds, tail) {
  const out = new Float64Array(Math.ceil(seconds * CURVE_RATE));
  for (const e of events)
    // After a second there is nothing left to see of a tail of a tenth.
    for (
      let i = Math.max(0, Math.ceil((e.t - 0.005) * CURVE_RATE));
      i < Math.min(out.length, (e.t + 12 * tail) * CURVE_RATE);
      i++
    )
      out[i] = Math.max(out[i], e.v * Math.exp(-Math.max(0, i / CURVE_RATE - e.t) / tail));
  return out;
}

const FIFTHS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Everything that was heard, as the analysis the mappings read (docs/auto-sequences.md).
//   counted  [seconds, number in the bar] per beat     chords   from nameChords()
//   drums    { hits, loudest }, ringing and mel per frame, from separate()
//   bass, tune  from salience()     notes  from chroma()     left, right  the song
export function arrange({ counted, chords, drums, ringing, mel, bass, tune, notes, left, right, title }) {
  if (counted.length < 8) throw new Error('No steady beat found in this song');
  const seconds = left.length / 44100,
    frames = ringing.length,
    rise = rises(drums, frames),
    snap = rise.snare.map((v, f) => v + 0.6 * rise.body[f]),
    snare = robust(snap),
    // A snare also thumps a little; that isn't a kick.
    hits = { pulse: rise.kick.map((v, f) => Math.max(0, v - 0.5 * snare[f])), snap, shimmer: rise.hats },
    kick = robust(hits.pulse),
    attack = kick.map((v, f) => v + snare[f]);
  // The networks mark beats to 10 ms and a little late or early as a whole; line them up with the hits.
  const shift = (most(9, s => sum(counted.map(([t]) => at(attack, t + (s - 4) / 100, 0)))) - 4) / 100;
  let times = counted.map(([t]) => t + shift),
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
  const beats = times.map((t, k) => {
    const n = numbers[k];
    return { t: Math.max(0, t), n, v: n === 1 ? 1 : n === 3 && perBar === 4 ? 0.7 : 0.5 };
  });

  // Sixteenths, with the number of their bar and their place in it.
  const step = period / 4,
    slots = [];
  let bar = 0;
  times.forEach((t, k) => {
    if (numbers[k] === 1 && k) bar++;
    const next = times[k + 1] ?? t + period;
    for (let q = 0; q < 4; q++) slots.push({ t: t + ((next - t) * q) / 4, bar, place: (numbers[k] - 1) * 4 + q });
  });
  while (slots.length && slots[0].t < -0.02) slots.shift();
  while (slots.length && slots.at(-1).t >= seconds) slots.pop();

  const energy = level(left, right),
    { parts, labelOf } = sections(notes.data, timbre(mel, frames), energy, beats, seconds),
    layers = [];
  for (const [role, name, weight] of [
    ['pulse', 'Low drum', 0.9],
    ['snap', 'Backbeat', 0.9],
    ['shimmer', 'Fast drums', 0.6],
  ]) {
    const x = robust(hits[role], 99),
      heard = slots.map(s => at(x, s.t, 2)),
      // What the bars of one section have in common is the pattern. A hit belongs to it when its place is among the
      // strong ones; a single strong hit outside it is a fill.
      usual = new Map(),
      top = new Map();
    slots.forEach((s, k) => {
      const key = labelOf(s.bar) + s.place,
        row = usual.get(key) ?? [];
      row.push(heard[k]);
      usual.set(key, row);
    });
    for (const [key, row] of usual) {
      const v = sum(row) / row.length;
      usual.set(key, v);
      top.set(key[0], Math.max(top.get(key[0]) ?? 0, v));
    }
    const events = [];
    slots.forEach((s, k) => {
      const label = labelOf(s.bar),
        share = usual.get(label + s.place) / Math.max(top.get(label), 0.2);
      if ((share > 0.55 && heard[k] > 0.2) || heard[k] > 0.85)
        events.push(
          event(Math.max(0, s.t), step * 0.9, 0.3 + 0.7 * (0.5 * share + 0.5 * heard[k]), s.place / (4 * perBar - 1)),
        );
    });
    layers.push({ role, name, weight, events, curve: envelope(events, seconds, 0.12) });
  }

  const nearest = t => Math.max(0, times[most(times.length, k => -Math.abs(times[k] - t))]),
    played = [];
  for (const c of chords) {
    const a = nearest(c.from),
      b = nearest(c.to),
      last = played.at(-1),
      label = c.root + (c.minor ? 'm' : '');
    if (b <= a) continue;
    if (last?.label === label && a - (last.t + last.d) < 0.05) {
      last.d = b - last.t;
      continue;
    }
    // Neighbours on the circle of fifths sound alike, so they sit side by side; minor chords stand with their major.
    const fifth = (FIFTHS.indexOf(c.root) * 7 + (c.minor ? 3 : 0)) % 12,
      from = Math.floor(a * CURVE_RATE),
      loud = mean(energy, from, Math.max(from + 1, Math.floor(b * CURVE_RATE)));
    played.push({ ...event(a, b - a, 0.4 + 0.6 * loud, fifth / 11), label });
  }
  layers.push({
    role: 'chords',
    name: 'Chords',
    weight: 0.7,
    events: played,
    curve: toCurve(robust(ringing), RATE, seconds),
  });
  layers.push({ role: 'bass', name: 'Bass line', weight: 0.8, ...line(bass, slots, step, seconds) });
  layers.push({ role: 'voice', name: 'Tune', weight: 1, ...line(tune, slots, step, seconds) });

  const round = (v, digits) => Number(v.toFixed(digits)),
    curve = c => Array.from(c, v => Math.round(100 * clamp(v)));
  return {
    format: 'winterlight-analysis',
    version: 1,
    method: 'grid',
    about: 'Beats, bars, chords and repeats',
    source: { title, start: 0 },
    seconds: round(seconds, 3),
    rate: CURVE_RATE,
    tempo: round(60 / period, 2),
    beats: beats.map(b => [round(b.t, 3), b.n, b.v]),
    sections: steps(parts, energy, barsOf(beats)).map(s => ({
      from: round(s.from, 3),
      to: round(s.to, 3),
      label: s.label,
      energy: round(s.energy, 3),
    })),
    energy: curve(energy),
    layers: layers.map(l => ({
      role: l.role,
      name: l.name,
      weight: l.weight,
      events: l.events
        .filter(e => e.t < seconds)
        .map(e => [round(e.t, 3), round(Math.max(e.d, 0.02), 3), round(e.v, 2), round(e.h, 3)]),
      curve: curve(l.curve),
    })),
  };
}
