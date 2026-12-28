import { blend, clamp, smooth, mix } from './light.js';
import { GOLD, RED, GREEN } from './light.js';
import { lastAt } from './analysis.js';
import { noise } from '../sequences/field.js';

// What the band members of the "stage" and "concert" mappings share: when a prop takes a note, how its light comes and
// goes, how it moves over the prop, and the colours of a full part.
export const FESTIVE = [RED, GOLD, GREEN];

// How bright a colour looks: between its light and its strongest channel, since a full red
// looks brighter than its light alone says.
export const looks = c => {
  const [r, g, b] = c.map(v => v ** 2.2);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b + Math.max(r, g, b)) / 2;
};
// A colour turned down until it looks as bright as red, the darkest of the three.
export function even(c) {
  const by = Math.min(1, looks(RED) / looks(c)) ** (1 / 2.2);
  return c.map(v => v * by);
}

const LEAST = 0.6; // seconds; in a faster song a prop skips beats instead
// Thins a layer out to one event per hold. Drums keep to one place in the hold, the one they hit
// hardest through the part, so what is left is a steady rhythm; melodies keep the note that counts most.
export const DRUMS = ['pulse', 'snap', 'shimmer'];
// Seconds a light takes to come up, in a calm, a growing and a full part.
export const UP = [0.35, 0.22, 0.09];
export function paced(analysis, layer, parts, hold, early = 0, least = LEAST) {
  const beat = 60 / analysis.tempo,
    drum = DRUMS.includes(layer.role),
    holds = [];
  for (const bar of analysis.bars) {
    const at = Math.max(0, lastAt(parts, bar.t + 0.05));
    let n = hold[parts[at].tier];
    while (n * beat < least) n *= 2;
    for (let k = 0; k < bar.beats; k += n) {
      const from = analysis.beats[bar.first + k].t,
        to = analysis.beats[bar.first + k + n]?.t ?? Math.min(analysis.seconds, from + n * beat);
      holds.push({ at, from, to, heard: layer.events.filter(e => e.t >= from - 0.06 && e.t < to - 0.06) });
    }
  }
  // Half beats from the start of a hold to the drum's own place, per part.
  const step = (e, h) => Math.round((e.t - h.from) / (beat / 2)),
    places = parts.map((_, at) => {
      const sum = new Map();
      for (const h of holds)
        if (h.at === at) for (const e of h.heard) sum.set(step(e, h), (sum.get(step(e, h)) ?? 0) + e.v);
      return [...sum].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0;
    });
  const out = [];
  for (const h of holds) {
    const size = Math.max(0.1, h.to - h.from),
      worth = e =>
        drum
          ? e.v + (step(e, h) === places[h.at] ? 2 : 0)
          : e.v * (0.4 + Math.min(1, e.d / size)) * (1.3 - clamp((e.t - h.from) / size));
    if (!h.heard.length) {
      // A note that rings on through a full part is played again every bar, a little softer.
      const ringing = layer.last(h.from);
      if (parts[h.at].tier === 2 && ringing?.end > h.from + beat && h.from - (out.at(-1)?.t ?? 0) > 3.5 * beat)
        out.push({ t: h.from - early * UP[2], v: ringing.v * 0.75, h: ringing.h, i: out.length, tier: 2 });
      continue;
    }
    const best = h.heard.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    const tier = parts[h.at].tier;
    out.push({ t: best.t - early * UP[tier], v: best.v, h: best.h, i: out.length, tier });
  }
  return out;
}

// Bright when a note starts, easing to rest and on to the next one.
export function swell(t, line, lag = 0) {
  const k = lastAt(line, t - lag);
  if (k < 0) return { e: null, on: 0 };
  const e = line[k],
    since = t - lag - e.t,
    up = UP[e.tier],
    tail = [1.3, 0.9, 0.55][e.tier],
    last = line[k - 1];
  const now = smooth(since / up) * Math.exp(-Math.max(0, since - up) / tail) * (0.55 + 0.45 * e.v);
  // What is left of the one before, so a new note never starts with a dip.
  const left = last
    ? Math.exp(-Math.max(0, since + e.t - last.t - up) / tail) * (0.55 + 0.45 * last.v) * (1 - smooth(since / up))
    : 0;
  return { e, last, on: Math.max(now, left), move: smooth(since / Math.max(0.25, up)) };
}

// From one colour to another without getting darker or turning white on the way.
const PALEST = 0.4;
export function cross(a, b, s) {
  if (s <= 0 || s >= 1) return s <= 0 ? a : b;
  const c = blend(a, b, s),
    top = Math.max(...c),
    pale = Math.min(...c) / top,
    pull = pale > PALEST ? (1 - PALEST) / (1 - pale) : 1,
    by = mix(Math.max(...a), Math.max(...b), s) / top;
  return c.map(v => (top - (top - v) * pull) * by);
}

// Which of the festive colours a prop has when the song opens up: the one nearest its own. Strings
// that mix two colours take turns; gold and blue side by side look white.
export function colorOf(g) {
  const count = [0, 0, 0];
  for (const { own } of g.pixels) {
    const far = FESTIVE.map(c => Math.hypot(...c.map((v, k) => v - own[k])));
    if (Math.min(...far) < 0.3) count[far.indexOf(Math.min(...far))]++;
  }
  const most = Math.max(...count);
  return most > 0.7 * g.pixels.length ? count.indexOf(most) : g.index % 3;
}

// A row of letters falls apart into words where the gap between two of them is wider than usual.
export function wordsOf(g) {
  const gaps = g.units.slice(1).map((u, k) => u.x - g.units[k].x),
    usual = [...gaps].sort((a, b) => a - b)[gaps.length >> 1] ?? 1,
    words = new Map();
  let word = 0;
  g.units.forEach((u, k) => {
    if (k && gaps[k - 1] > usual * 1.45) word++;
    const before = words.get(g.units[k - 1]);
    words.set(u, { word, place: before?.word === word ? before.place + 1 : 0 });
  });
  for (const w of words.values()) w.count = word + 1;
  return words;
}

// How bright a pixel is, from 0 to 1, for each kind of player. All of them keep a base while they are on.
export const PLAY = {
  // One word at a time steps forward, for a bar; in a full part both shine and breathe with the singing.
  words(p, t, me, { full, bar, since, apart, aside }) {
    const { word, place, count } = me.words.get(p.unit),
      opened = smooth((since - place * apart) / 0.6),
      sung = swell(t, me.line).on,
      mine = i => (i % count === word ? 1 : 0),
      front = count < 2 ? 1 : mix(mine(bar + count - 1), mine(bar), opened);
    return mix(mix(aside, 0.86 + 0.14 * sung, front), 0.78 + 0.22 * sung, full);
  },
  // Strands round one spot: two soft arms go round, filled up to the height of the melody.
  round(p, t, me, { x, base, turn }) {
    const { e, last, on, move } = me.swell,
      h = e ? mix(last?.h ?? e.h, e.h, move) : 0.4,
      arm = smooth(0.5 + 0.8 * Math.cos(2 * Math.PI * ((p.unit.k / p.group.count - turn) * 2 + p.up * 0.35))),
      fill = smooth((0.42 + 0.58 * h - p.up) / 0.16 + 0.5);
    return base + (1 - base) * ((0.25 + 0.35 * x) * arm * (0.4 + 0.6 * fill) + 0.4 * on * fill);
  },
  // The whole strip swells from its middle.
  pulse(p, t, me, { base }) {
    const g = p.group,
      far = g.count > 1 ? Math.abs((p.unit.k + p.s) / g.count - 0.5) * 2 : p.out;
    return base + (1 - base) * swell(t, me.line, far * 0.22).on;
  },
  // The odd ones and the even ones take turns, crossing over.
  snap(p, t, me, { base }) {
    const { e, on, move } = me.swell;
    if (!e) return base;
    return base + (1 - base) * ((p.unit.k + e.i) % 2 ? 1 - move : move) * (0.35 + 0.65 * on);
  },
  // A few lit at a time, one place further with every hit.
  shimmer(p, t, me, { base }) {
    const { e, on, move } = me.swell;
    if (!e) return base;
    const lit = i => ((p.unit.k - i) % 4 ? 0 : 1),
      mine = p.group.count > 3 ? mix(lit(e.i - 1), lit(e.i), move) : 1;
    return base + (1 - base) * mine * (0.4 + 0.6 * on);
  },
  // The pitch picks the outline; the light goes over from one to the next.
  bass(p, t, me, { base }) {
    const { e, last, on, move } = me.swell,
      n = p.group.count;
    if (!e) return base;
    const mine = h => (Math.min(n - 1, Math.floor(h * n)) === p.unit.k ? 1 : 0),
      here = n > 1 ? mix(mine(last?.h ?? e.h), mine(e.h), move) : 1;
    return base + (1 - base) * (0.12 + 0.88 * here * (0.4 + 0.6 * on));
  },
  // A chord rolls across the strip like a slow wave, from the side the last one ended on.
  chords(p, t, me, { x, base }) {
    const across = (p.unit.k + p.s) / p.group.count,
      k = me.swell.e?.i ?? 0,
      wave = swell(t, me.line, (k % 2 ? 1 - across : across) * mix(0.9, 0.45, x)).on,
      drift = noise(p.u * 3 + t * 0.15, p.v * 2, t * 0.22, 4096, 4096, 57);
    return base + (1 - base) * Math.min(1, 0.3 * drift + 0.75 * wave);
  },
  voice: melody,
  lead: melody,
};
function melody(p, t, me, { base }) {
  return base + (1 - base) * me.swell.on * (0.75 + 0.25 * p.out);
}
