import { sequence, glow, blend, clamp, smooth, mix } from './light.js';
import { WHITE, GOLD, RED, ICE, SKY, BLUE, GREEN } from './light.js';
import { castRoles } from './cast.js';
import { lastAt } from './analysis.js';
import { noise } from '../sequences/field.js';

// Mappings in the "stage" family: the band members of cast.js, lit like a live
// show. A quiet part has one colour, a few props and slow light; when the song
// opens up every prop joins, the colours change and the light moves with the
// beat. These rules hold everywhere:
//   - Slow, but on the beat. A prop keeps its light for some beats, however fast
//     the notes are, and fades over a soft base instead of blinking. Whatever
//     does change is there when the beat falls, not after it.
//   - Letters are always readable and equally bright. They change colour as
//     whole words, and in turns one by one.
//   - White is rare: a few single pixels that glint. It takes all three colours
//     of a pixel at once, so a white prop is much brighter than any other.
//   - Colours belong to the part of the song, and a part that comes back gets
//     its colours back.

// What the letters do in a full part, in turns with whole words in one colour.
export const LETTERS = [
  {
    id: 'blocks',
    name: 'Colours move along',
    about: 'In the chorus, colours move along the letters, one letter further on every beat.',
  },
  {
    id: 'run',
    name: 'Colours run through',
    about: 'In the chorus, a new colour runs through the words, letter by letter on the beat.',
  },
];
// How clearly a full part shows the beat.
//   hold: how many beats a melody or chord keeps its light, in a calm, a growing and a full part; drums: the same for drums.
//   rest: how much light stays between two notes in a full part, for others and for drums.
//   lift: how much everything brightens on the beat, in a calm and in a full part.
//   step: how long a move to the next place takes, in beats; turn: turns of the tree per bar.
export const BEATS = [
  {
    id: 'soft',
    name: 'Soft beat',
    about: 'The house breathes gently with the beat.',
    hold: [4, 4, 2],
    drums: [4, 2, 2],
    rest: [0.34, 0.34],
    lift: [0.05, 0.09],
    step: 0.5,
    turn: 0.25,
  },
  {
    id: 'clear',
    name: 'Clear beat',
    about: 'Kick and snare each light their own props on every hit.',
    hold: [4, 4, 2],
    drums: [4, 2, 1],
    rest: [0.34, 0.45],
    lift: [0.08, 0.18],
    step: 0.25,
    turn: 0.5,
  },
];
// The favourite of the second blind test, to measure new ones against.
const BEFORE = { hold: [4, 4, 2], drums: [4, 4, 2], rest: [0.3, 0.3], turn: 0.25 };
const LEAST = 0.6; // seconds; in a faster song a prop skips beats instead

// How the instruments join as a song grows from its calmest part (0) to its
// fullest (1).
const JOINS = { voice: 0, chords: 0, bass: 0.25, lead: 0.25, pulse: 0.5, snap: 0.5, shimmer: 0.5 };
const LATER = 0.25;

// Which colours a part of the song gets. tier is 0 calm, 1 growing, 2 full; turn counts the
// colour changes inside a full part, every four bars.
const AQUA = [0.1, 0.8, 0.95],
  FESTIVE = [RED, GOLD, GREEN],
  EVERY = [99, 99, 4];
const scene = (tier, turn) =>
  tier === 0
    ? { low: BLUE, high: SKY, words: [SKY, SKY] }
    : tier === 1
      ? { low: BLUE, high: AQUA, words: [AQUA, AQUA] }
      : { each: FESTIVE, turn, letters: FESTIVE.map(even) };
const sceneBefore = (tier, turn) =>
  tier === 0
    ? { low: BLUE, high: SKY, words: [SKY, SKY] }
    : tier === 1
      ? { low: BLUE, high: ICE, words: [ICE, ICE] }
      : turn % 2
        ? { each: FESTIVE, turn: 0, pairs: true, words: [GOLD, RED] }
        : { own: true };

// How bright a colour looks: between its light and its strongest channel, since a full red
// looks brighter than its light alone says.
export const looks = c => {
  const [r, g, b] = c.map(v => v ** 2.2);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b + Math.max(r, g, b)) / 2;
};
// A colour turned down until it looks as bright as red, the darkest of the three.
function even(c) {
  const by = Math.min(1, looks(RED) / looks(c)) ** (1 / 2.2);
  return c.map(v => v * by);
}

// How full every section is, from 0 to 1: half its loudness between the song's quiet and loud
// parts, half how much of the song is quieter. Loudness alone would light nearly all of a pop
// song as a chorus, since its intro and ending are so much quieter than the rest.
const ALIKE = 0.08; // sections this close in loudness count as partly quieter, so two verses get the same light
export function fullness(sections) {
  const length = s => s.to - s.from,
    total = sections.reduce((sum, s) => sum + length(s), 0),
    share = test => sections.reduce((sum, s) => sum + length(s) * test(s), 0) / total,
    order = sections.map(s => s.energy).sort((a, b) => a - b),
    level = part => order.find(e => share(s => (s.energy <= e ? 1 : 0)) >= part - 1e-9),
    low = level(0.1),
    range = level(0.9) - low;
  // A song that stays equally loud is lit as a full one throughout.
  if (range < 0.1) return sections.map(() => 1);
  return sections.map(({ energy }) => {
    const quieter = share(s => clamp(0.5 + (energy - s.energy) / ALIKE));
    return (clamp((energy - low) / range) + quieter) / 2;
  });
}

// The song as a show plan: how full every part is, and when colours change.
function plan(analysis, scene, early) {
  const { sections, bars } = analysis,
    full = fullness(sections);
  const parts = sections.map((s, i) => ({
    t: s.t,
    end: s.to,
    x: full[i],
    tier: full[i] < 0.2 ? 0 : full[i] < 0.55 ? 1 : 2,
  }));
  parts.forEach((p, i) => {
    p.rise = i ? p.x - parts[i - 1].x : 0;
    // An entrance is on the beat; everything else takes its time.
    p.fade = p.rise > 0.4 ? 0.18 : 1.4;
    if (p.rise > 0.4) p.t -= early;
    p.before = parts[i - 1];
    p.next = parts[i + 1];
  });
  const scenes = [];
  parts.forEach((p, at) => {
    const inside = bars.filter(b => b.t >= p.t - 0.3 && b.t < p.end - 0.7),
      every = EVERY[p.tier];
    p.first = Math.max(0, lastAt(bars, p.t + 0.35));
    scenes.push({ at, t: p.t, fade: p.fade, ...scene(p.tier, 0) });
    inside.forEach((b, k) => {
      if (k && k % every === 0) scenes.push({ at, t: b.t - early, fade: 0.5, ...scene(p.tier, k / every) });
    });
  });
  return { parts, scenes };
}

// Thins a layer out to one event per hold. Drums keep to one place in the hold, the one they hit
// hardest through the part, so what is left is a steady rhythm; melodies keep the note that counts most.
const DRUMS = ['pulse', 'snap', 'shimmer'];
// Seconds a light takes to come up, in a calm, a growing and a full part.
const UP = [0.35, 0.22, 0.09];
function paced(analysis, layer, parts, hold, early = 0, least = LEAST) {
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

// Without letters and pace it is the favourite of the second blind test.
export const stage = (letters, pace) => (analysis, rig) => {
  const look = pace ?? BEFORE,
    // A light that comes up takes a moment. It starts that much sooner, so it is there on the note.
    early = pace ? 0.7 : 0,
    { parts, scenes } = plan(analysis, pace ? scene : sceneBefore, 0.1 * early),
    beat = 60 / analysis.tempo,
    roles = castRoles(analysis, rig),
    lines = Object.fromEntries(
      analysis.layers.map(l => [
        l.role,
        paced(analysis, l, parts, DRUMS.includes(l.role) ? look.drums : look.hold, early),
      ]),
    ),
    tierAt = t => parts[Math.max(0, lastAt(parts, t + 0.05))].tier;

  // Per group: who plays it, when it joins, and where its words are.
  const infos = new Map(
    rig.groups.map(g => {
      const role = roles.get(g);
      return [
        g,
        {
          role,
          line: lines[role],
          // The words are there from the start; whatever else sings along with them joins later.
          join: g.whole ? 0 : role === 'voice' ? LATER : JOINS[role],
          deep: ['pulse', 'bass', 'chords'].includes(role),
          drum: DRUMS.includes(role) ? 1 : 0,
          // On stage the kick moves what is low, the snare what is high.
          hits: ['snap', 'shimmer', 'chords'].includes(role) ? 'snap' : 'pulse',
          color: colorOf(g),
          words: g.whole ? wordsOf(g) : null,
        },
      ];
    }),
  );
  // What everything brightens to: kick and snare in a full part, the counted beat in a quieter one.
  const hits = Object.fromEntries(
    ['pulse', 'snap'].map(role => {
      const drum = analysis.layer(role),
        played = drum ? paced(analysis, drum, parts, [1, 1, 1], 0, 0.4) : [],
        counted = analysis.beats.filter(b => tierAt(b.t) < 2 || !drum);
      return [
        role,
        [
          ...played.filter(e => e.tier === 2).map(e => ({ t: e.t - 0.06, v: 0.5 + 0.5 * e.v })),
          ...counted.map(b => ({ t: b.t - 0.06, v: b.n === 1 ? 1 : 0.6 })),
        ].sort((a, b) => a.t - b.t),
      ];
    }),
  );
  const lift = (t, line) => {
    const at = e => (e ? e.v * smooth((t - e.t) / 0.1) * Math.exp(-Math.max(0, t - e.t - 0.1) / (0.4 * beat)) : 0),
      k = lastAt(line, t);
    return k < 0 ? 0 : Math.max(at(line[k]), at(line[k - 1]));
  };
  // The turning of round props: a step on every beat, small in a calm part and larger in a full one.
  let turned = 0;
  const turns = analysis.beats.map((b, k) => {
    const tier = tierAt(b.t),
      by = [0.06, 0.125, look.turn][tier] / analysis.barAt(b.t + 0.01).beats,
      from = turned,
      next = analysis.beats[k + 1]?.t ?? analysis.seconds;
    turned += by;
    return { t: b.t, from, by, long: (next - b.t) * (pace && tier === 2 ? look.step : 1) };
  });

  // The letters' colours in a full part, in half beats from its start. Two bars of whole words, then
  // two bars in which letters change one by one.
  const changes = (part, t) => {
    const first = analysis.bars[part.first].first,
      k = Math.max(first, lastAt(analysis.beats, t + 0.06)),
      from = analysis.beats[k].t,
      half = t + 0.06 >= from + beat / 2 ? 1 : 0;
    return { half: 2 * (k - first) + half, since: t + 0.06 - from - (half * beat) / 2 };
  };
  const phrase = 4 * analysis.bars[0].beats;
  const letterColor = (half, k, word) => {
    const n = Math.max(0, Math.floor(half / phrase)),
      within = half - n * phrase;
    if (letters.id === 'run') return (n && within < k ? n - 1 : n) + word;
    return n % 2 ? Math.floor((k - Math.floor(within / 2)) / 3) : n / 2 + word;
  };

  // Bright when a note starts, easing to rest and on to the next one.
  const swell = (t, line, lag = 0) => {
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
  };

  return sequence(analysis, rig, t => {
    const part = parts[Math.max(0, lastAt(parts, t))],
      into = part.before ? smooth((t - part.t) / part.fade) : 1,
      x = mix(part.before?.x ?? part.x, part.x, into),
      was = part.before?.x ?? part.x;
    // Before the song opens up the band holds its breath for a bar and only the words stay.
    const next = part.next,
      wait = Math.min(4 * beat, 2.8),
      breath = next?.rise > 0.4 ? smooth((t - (next.t - wait)) / (wait * 0.6)) : 0;
    const s = Math.max(0, lastAt(scenes, t)),
      scene = scenes[s],
      old = scenes[s - 1] ?? scene;
    const at = turns[Math.max(0, lastAt(turns, t + 0.06))],
      turn = at.from + at.by * (pace ? smooth((t + 0.06 - at.t) / at.long) : clamp((t - at.t) / at.long)),
      b = Math.max(0, lastAt(analysis.bars, t));
    const strength = pace ? 0.74 + 0.26 * x : 0.85 + 0.15 * x,
      full = smooth((x - 0.45) / 0.4),
      up = pace && { pulse: lift(t, hits.pulse), snap: lift(t, hits.snap) },
      more = pace ? mix(...look.lift, full) : 0;
    const now = new Map();
    for (const [g, info] of infos) {
      const here = info.join <= part.x + 0.01 ? 1 : 0,
        there = info.join <= was + 0.01 ? 1 : 0,
        on = mix(there, here, into) * (g.whole ? 1 : 1 - 0.85 * breath);
      now.set(g, { ...info, on, swell: on > 0 ? swell(t, info.line) : null });
    }
    // Where the letters are in their colours, for this scene and the one it comes from.
    const spelled = [old, scene].map(s => s.letters && changes(parts[s.at], Math.min(t, parts[s.at].end - 0.1)));
    const tint = (scene, p, me, spell) => {
      if (scene.words && me.words) return scene.words[me.words.get(p.unit).word % scene.words.length];
      if (scene.letters && me.words) {
        const { half, since } = spell,
          { word } = me.words.get(p.unit),
          color = h => scene.letters[((letterColor(h, p.unit.k, word) % 3) + 3) % 3];
        return cross(color(Math.max(0, half - 1)), color(half), smooth(since / (look.step * beat)));
      }
      if (scene.own) return p.own;
      if (scene.pairs) return scene.each[(p.group.index + (p.group.round && p.unit.k % 2 ? 1 : 0)) % 3];
      if (scene.each) return scene.each[(me.color + 2 * scene.turn) % 3];
      // Long strings carry both colours, a few pixels of the other between their own.
      const main = me.deep ? scene.low : scene.high,
        other = me.deep ? scene.high : scene.low;
      return p.k % 4 === 3 ? other : main;
    };

    return (p, out) => {
      const g = p.group,
        me = now.get(g);
      if (me.on <= 0.003) return;
      let level = PLAY[g.whole ? 'words' : g.round ? 'round' : me.role](p, t, me, {
        x,
        base: mix(0.42, look.rest[me.drum], x),
        full,
        turn,
        bar: b,
        since: t - analysis.bars[b].t,
        // In a quiet part the light goes over from word to word letter by letter.
        apart: pace ? beat / 4 : 0,
        aside: pace ? 0.72 : 0.62,
        swell,
      });
      if (pace) level *= 1 - more * (g.whole ? 0.5 : 1) * (1 - up[me.hits]);
      // New colours open from the middle of the house to its sides.
      const ready = smooth((t - scene.t - Math.abs(p.u - 0.5) * (scene.fade > 1 ? 1 : 0.7)) / scene.fade);
      let color =
        ready >= 1
          ? tint(scene, p, me, spelled[1])
          : ready <= 0
            ? tint(old, p, me, spelled[0])
            : (pace ? cross : blend)(tint(old, p, me, spelled[0]), tint(scene, p, me, spelled[1]), ready);
      if (!pace) color = blend(color, WHITE, 0.3 * clamp((level - 0.75) * 4));
      glow(out, color, Math.min(1, me.on * strength * level));
      // In a full part single pixels glint now and then, each in its own time.
      if (full > 0 && !g.whole && p.r3 < (pace ? 0.05 : 0.3)) {
        const own = (t / (2.4 + 1.6 * p.r1) + p.r2) % 1;
        glow(out, WHITE, 0.75 * full * me.on * Math.sin(Math.PI * clamp(own / 0.22)) ** 2);
      }
    };
  });
};

// From one colour to another without getting darker or turning white on the way.
const PALEST = 0.4;
function cross(a, b, s) {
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
function colorOf(g) {
  const count = [0, 0, 0];
  for (const { own } of g.pixels) {
    const far = FESTIVE.map(c => Math.hypot(...c.map((v, k) => v - own[k])));
    if (Math.min(...far) < 0.3) count[far.indexOf(Math.min(...far))]++;
  }
  const most = Math.max(...count);
  return most > 0.7 * g.pixels.length ? count.indexOf(most) : g.index % 3;
}

// A row of letters falls apart into words where the gap between two of them is wider than usual.
function wordsOf(g) {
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
const PLAY = {
  // One word at a time steps forward, for a bar; in a full part both shine and breathe with the singing.
  words(p, t, me, { full, bar, since, apart, aside, swell }) {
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
  pulse(p, t, me, { base, swell }) {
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
  chords(p, t, me, { x, base, swell }) {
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
