import { CURVE_RATE, clamp, level, mean, median, percentile, robust, toCurve } from './curves.js';
import { SINGING_RATE } from './singing.js';
import { HITS, RATE } from './spectra.js';
import { form, sungCurve } from './form.js';

// Method "grid", the arranger: how the song is counted, which chords it has and what repeats.
// docs/auto-sequences.md says how it works.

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

const averages = (x, wide, from, to) => {
  const a = Math.min(from, x.length / wide - 1),
    b = clamp(to, a + 1, x.length / wide),
    row = new Array(wide).fill(0);
  for (let f = a; f < b; f++) for (let c = 0; c < wide; c++) row[c] += x[f * wide + c] / (b - a);
  return row;
};

const barsOf = beats => beats.filter(b => b.n === 1).map(b => b.t);

// Pitches from 0 (the layer's lowest) to 1 (its highest), ignoring stray outliers.
function heights(pitches) {
  const low = percentile(pitches, 4),
    high = percentile(pitches, 96);
  return pitches.map(p => clamp((p - low) / Math.max(high - low, 5)));
}

// One pitch per half beat, the smoothest strong path through how strongly every pitch sounds; equal neighbours make
// one note.
function line({ data, count }, slots, step) {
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
  return events;
}

// Everything that thumps: each new low note, of the bass guitar and the bass drum together, as a listener on the street
// feels them. The line says how high the note is; the curve says how much low end there is at all.
const LOW = 8, // of the 128 bands, up to about 280 Hz
  LOWEST = 3; // up to 125 Hz
function lowEnd(mel, notes, slots, seconds) {
  const frames = mel.length / 128,
    power = (from, to) =>
      Float64Array.from({ length: frames }, (_, f) => {
        let v = 0;
        for (let m = from; m < to; m++) v += mel[f * 128 + m];
        return Math.sqrt(v);
      }),
    // How much louder it gets within 30 ms, next to the song's own loud moments.
    rise = x => {
      const top = percentile(x, 95) || 1;
      return x.map((v, f) => Math.max(0, v - (x[f - 3] ?? 0)) / top);
    },
    lowest = rise(power(0, LOWEST)),
    low = rise(power(LOWEST, LOW)),
    all = power(0, LOW),
    loud = percentile(all, 95) || 1,
    hits = slots.map(s => Math.max(at(lowest, s.t, 4), 0.8 * at(low, s.t, 4))),
    strong = percentile(hits, 90) || 1,
    events = [];
  slots.forEach((s, k) => {
    const v = clamp(hits[k] / strong);
    // The same rise can be near two sixteenths; it belongs to the one where it is strongest.
    if (v < 0.4 || hits[k - 1] > hits[k] || hits[k + 1] > hits[k]) return;
    const note = notes.findLast(n => n.t <= s.t + 0.02),
      next = slots[k + 1]?.t ?? seconds;
    events.push({ t: Math.max(0, s.t), d: next - s.t, v, h: note?.h ?? 0.5 });
  });
  events.forEach((e, k) => (e.d = Math.min(1, (events[k + 1]?.t ?? seconds) - e.t)));
  return {
    events,
    curve: toCurve(
      all.map(v => clamp(1 + Math.log10(v / loud + 1e-6))),
      RATE,
      seconds,
    ),
  };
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
//   bass, tune  from salience()     notes  from chroma()     voice  from singing()     left, right  the song
export function arrange({ counted, chords, drums, ringing, mel, bass, tune, notes, voice, left, right, title }) {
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

  // Sixteenths, with their place in the bar.
  const step = period / 4,
    slots = [];
  times.forEach((t, k) => {
    const next = times[k + 1] ?? t + period;
    for (let q = 0; q < 4; q++) slots.push({ t: t + ((next - t) * q) / 4, place: (numbers[k] - 1) * 4 + q });
  });
  while (slots.length && slots[0].t < -0.02) slots.shift();
  while (slots.length && slots.at(-1).t >= seconds) slots.pop();

  const energy = level(left, right),
    parts = form({ mel, voice, notes }, barsOf(beats), seconds),
    partAt = t => parts.findLast(p => p.from <= t + 0.05) ?? parts[0],
    layers = [];
  for (const [role, name, weight] of [
    ['pulse', 'Low drum', 0.9],
    ['snap', 'Backbeat', 0.9],
    ['shimmer', 'Fast drums', 0.6],
  ]) {
    const x = robust(hits[role], 99),
      heard = slots.map(s => at(x, s.t, 2)),
      // What the bars of one kind of part have in common is the pattern. A hit belongs to it when its place is among the
      // strong ones; a single strong hit outside it is a fill.
      usual = new Map(),
      top = new Map();
    slots.forEach((s, k) => {
      const key = `${partAt(s.t).kind} ${s.place}`,
        row = usual.get(key) ?? [];
      row.push(heard[k]);
      usual.set(key, row);
    });
    for (const [key, row] of usual) {
      const v = sum(row) / row.length;
      usual.set(key, v);
      const kind = Number(key.split(' ')[0]);
      top.set(kind, Math.max(top.get(kind) ?? 0, v));
    }
    const events = [];
    slots.forEach((s, k) => {
      const { kind } = partAt(s.t),
        share = usual.get(`${kind} ${s.place}`) / Math.max(top.get(kind), 0.2);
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
  layers.push({ role: 'bass', name: 'Bass', weight: 0.8, ...lowEnd(mel, line(bass, slots, step), slots, seconds) });
  layers.push({
    role: 'voice',
    name: 'Tune',
    weight: 1,
    events: line(tune, slots, step),
    curve: toCurve(sungCurve(voice), SINGING_RATE, seconds),
  });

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
    sections: parts.map(p => ({
      from: round(p.from, 3),
      to: round(p.to, 3),
      label: String.fromCharCode(65 + p.group),
      energy: round(mean(energy, Math.floor(p.from * CURVE_RATE), Math.floor(p.to * CURVE_RATE)), 3),
      level: round(p.level, 2),
      sung: round(p.sung, 2),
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
