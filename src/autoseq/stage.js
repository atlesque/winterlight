import { sequence, glow, blend, clamp, smooth, mix } from './light.js';
import { WHITE, GOLD, AMBER, RED, PINK, ICE, SKY, BLUE, TEAL, GREEN, VIOLET } from './light.js';
import { castRoles } from './cast.js';
import { lastAt } from './analysis.js';
import { noise } from '../sequences/field.js';

// Mappings in the "stage" family: the band members of cast.js, lit like a live
// show. A quiet part has one colour, a few props and slow light; when the song
// opens up every prop joins, the colours change and the light moves with the
// beat. Three rules hold everywhere:
//   - Nothing changes faster than the beat, however fast the notes are. Every
//     change fades in and out over a soft base, so no prop blinks.
//   - Words stay together: letters are readable whenever they are on, and one
//     whole word at a time stands out.
//   - Colours belong to the part of the song, and a part that comes back gets
//     its colours back.

// hold: how many beats a prop holds one light, in a calm, a growing and a full part.
// rest: how much light stays between two notes in a full part.
export const SPEEDS = [
  {
    id: 'half',
    name: 'Every other beat',
    about: 'In the chorus a prop changes at most every second beat, in the verse once a bar.',
    hold: [4, 4, 2],
    rest: 0.3,
  },
  {
    id: 'beat',
    name: 'Every beat',
    about: 'In the chorus a prop changes at most once a beat, in the verse every second beat.',
    hold: [2, 2, 1],
    rest: 0.18,
  },
];
const LEAST = 0.6; // seconds; in a faster song a prop skips beats instead

// How the instruments join as a song grows from its calmest part (0) to its
// fullest (1).
const JOINS = { voice: 0, chords: 0, bass: 0.25, lead: 0.25, pulse: 0.5, snap: 0.5, shimmer: 0.5 };
const LATER = 0.25;

// Pure violet and red are the darkest colours there are; words in them are lifted a little to stay readable.
const LILAC = blend(VIOLET, WHITE, 0.3),
  CORAL = blend(RED, AMBER, 0.35);
const calm = c => ({ low: c, high: c, words: [c, c], spot: WHITE });
// The three styles: which colours a part of the song gets. tier is 0 calm, 1 growing, 2 full;
// turn counts the colour changes inside the part, every `every` bars.
export const STYLES = [
  {
    id: 'build',
    name: 'One colour to all colours',
    about:
      'Blue in the verse. In the chorus every prop gets its own Christmas colours, taking turns with red, gold and green.',
    every: [99, 99, 4],
    scene: (tier, turn) =>
      tier === 0
        ? { ...calm(BLUE), high: SKY, words: [SKY, SKY] }
        : tier === 1
          ? { low: BLUE, high: ICE, words: [ICE, ICE], spot: WHITE }
          : turn % 2
            ? { each: [RED, GOLD, GREEN], words: [GOLD, RED], spot: WHITE }
            : { own: true, words: null, spot: WHITE },
  },
  {
    id: 'spotlight',
    name: 'Spotlight',
    about:
      'Red light over everyone and a white spotlight on one player, who changes every two bars. The chorus turns gold.',
    every: [99, 99, 99],
    follow: 2,
    scene: tier =>
      tier === 0
        ? { ...calm(RED), words: [CORAL, CORAL] }
        : tier === 1
          ? { low: RED, high: AMBER, words: [AMBER, AMBER], spot: WHITE }
          : { low: RED, high: GOLD, words: [GOLD, GOLD], spot: WHITE },
  },
  {
    id: 'scenes',
    name: 'Colour scenes',
    about: 'The whole house in two matching colours. Violet in the verse, a new pair every two bars in the chorus.',
    every: [99, 99, 2],
    scene: (tier, turn) =>
      tier === 0
        ? { ...calm(VIOLET), high: BLUE, words: [LILAC, LILAC] }
        : tier === 1
          ? { low: VIOLET, high: PINK, words: [PINK, PINK], spot: WHITE }
          : [
              { low: RED, high: GOLD, words: [GOLD, GOLD], spot: WHITE },
              { low: GREEN, high: WHITE, words: [WHITE, WHITE], spot: GOLD },
              { low: BLUE, high: TEAL, words: [ICE, ICE], spot: WHITE },
              { low: VIOLET, high: PINK, words: [PINK, PINK], spot: WHITE },
            ][turn % 4],
  },
];

// The song as a show plan: how full every part is, and when colours change.
function plan(analysis, style) {
  const { sections, bars } = analysis,
    all = sections.map(s => s.energy),
    low = Math.min(...all),
    range = Math.max(...all) - low;
  const parts = sections.map(s => {
    // A song that stays equally loud is lit as a full one throughout.
    const x = range < 0.1 ? 1 : (s.energy - low) / range;
    return { t: s.t, end: s.to, x, tier: x < 0.2 ? 0 : x < 0.6 ? 1 : 2 };
  });
  parts.forEach((p, i) => {
    p.rise = i ? p.x - parts[i - 1].x : 0;
    // An entrance is on the beat; everything else takes its time.
    p.fade = p.rise > 0.4 ? 0.18 : 1.4;
    p.before = parts[i - 1];
    p.next = parts[i + 1];
  });
  const scenes = [];
  for (const p of parts) {
    const inside = bars.filter(b => b.t >= p.t - 0.3 && b.t < p.end - 0.7),
      every = style.every[p.tier];
    scenes.push({ t: p.t, fade: p.fade, ...style.scene(p.tier, 0) });
    inside.forEach((b, k) => {
      if (k && k % every === 0) scenes.push({ t: b.t, fade: 0.5, ...style.scene(p.tier, k / every) });
    });
  }
  return { parts, scenes };
}

// Thins a layer out to one event per hold. Drums keep to one place in the hold, the one they hit
// hardest through the part, so what is left is a steady rhythm; melodies keep the note that counts most.
const DRUMS = ['pulse', 'snap', 'shimmer'];
function paced(analysis, layer, parts, hold) {
  const beat = 60 / analysis.tempo,
    drum = DRUMS.includes(layer.role),
    holds = [];
  for (const bar of analysis.bars) {
    const at = Math.max(0, lastAt(parts, bar.t + 0.05));
    let n = hold[parts[at].tier];
    while (n * beat < LEAST) n *= 2;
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
        out.push({ t: h.from, v: ringing.v * 0.75, h: ringing.h, i: out.length, tier: 2 });
      continue;
    }
    const best = h.heard.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    out.push({ t: best.t, v: best.v, h: best.h, i: out.length, tier: parts[h.at].tier });
  }
  return out;
}

export const stage = (style, speed) => (analysis, rig) => {
  const { parts, scenes } = plan(analysis, style),
    beat = 60 / analysis.tempo,
    roles = castRoles(analysis, rig),
    lines = Object.fromEntries(analysis.layers.map(l => [l.role, paced(analysis, l, parts, speed.hold)]));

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
          words: g.whole ? wordsOf(g) : null,
        },
      ];
    }),
  );
  // The turning of round props, in turns: slow in a calm part, a turn every four bars in a full one.
  let turned = 0;
  const turns = analysis.bars.map(b => {
    const tier = parts[Math.max(0, lastAt(parts, b.t + 0.05))].tier,
      by = [0.06, 0.125, 0.25][tier],
      from = turned;
    turned += by;
    return { t: b.t, end: b.end, from, by };
  });
  // Who the spotlight is on: whoever stands out most against their own average, but never the same one twice.
  const spots = [];
  if (style.follow)
    for (let k = 0; k < analysis.bars.length; k += style.follow) {
      const a = analysis.bars[k].t,
        b = analysis.bars[Math.min(analysis.bars.length, k + style.follow) - 1].end,
        part = parts[Math.max(0, lastAt(parts, a + 0.05))],
        there = [...new Set([...infos.values()].filter(i => i.join <= part.x + 0.01).map(i => i.role))];
      const share = role => {
        const l = analysis.layer(role);
        let here = 0,
          all = 0;
        for (let j = 0; j < 16; j++) {
          here += l.level(a + ((b - a) * (j + 0.5)) / 16) / 16;
          all += l.level((analysis.seconds * (j + 0.5)) / 16) / 16;
        }
        return here / (all + 0.05) + (['voice', 'lead'].includes(role) ? 0.25 : 0);
      };
      const free = there.filter(r => r !== spots.at(-1)?.role);
      spots.push({ t: a, role: (free.length ? free : there).sort((x, y) => share(y) - share(x))[0] });
    }

  // Bright when a note starts, easing to rest and on to the next one.
  const swell = (t, line, lag = 0) => {
    const k = lastAt(line, t - lag);
    if (k < 0) return { e: null, on: 0 };
    const e = line[k],
      since = t - lag - e.t,
      up = [0.35, 0.22, 0.09][e.tier],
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
    const b = Math.max(0, lastAt(turns, t)),
      turn = turns[b].from + turns[b].by * clamp((t - turns[b].t) / (turns[b].end - turns[b].t)),
      sp = Math.max(0, lastAt(spots, t)),
      spot = spots[sp],
      moved = spot ? smooth((t - spot.t) / 0.6) : 0;
    const now = new Map();
    for (const [g, info] of infos) {
      const here = info.join <= part.x + 0.01 ? 1 : 0,
        there = info.join <= was + 0.01 ? 1 : 0,
        on = mix(there, here, into) * (g.whole ? 1 : 1 - 0.85 * breath);
      const lit = spot ? (spot.role === info.role ? moved : spots[sp - 1]?.role === info.role ? 1 - moved : 0) : 0;
      now.set(g, { ...info, on, lit, swell: on > 0 ? swell(t, info.line) : null });
    }
    const strength = 0.85 + 0.15 * x,
      base = mix(0.42, speed.rest, x),
      full = smooth((x - 0.45) / 0.4);

    return (p, out) => {
      const g = p.group,
        me = now.get(g);
      if (me.on <= 0.003) return;
      const level = PLAY[g.whole ? 'words' : g.round ? 'round' : me.role](p, t, me, {
        x,
        base,
        full,
        turn,
        bar: b,
        opened: smooth((t - turns[b].t) / 0.6),
        swell,
      });
      // New colours open from the middle of the house to its sides.
      const ready = smooth((t - scene.t - Math.abs(p.u - 0.5) * (scene.fade > 1 ? 1 : 0.7)) / scene.fade);
      let color =
        ready >= 1
          ? tint(scene, p, me)
          : ready <= 0
            ? tint(old, p, me)
            : blend(tint(old, p, me), tint(scene, p, me), ready);
      let power = me.on * strength * level;
      if (style.follow) {
        color = blend(color, scene.spot, 0.85 * me.lit);
        power *= mix(g.whole ? 0.85 : 0.65, 0.8, full) + (g.whole ? 0.35 * full : 0.35) * me.lit;
      } else color = blend(color, WHITE, 0.3 * clamp((level - 0.75) * 4));
      glow(out, color, Math.min(1, power));
      // In a full part single pixels glint now and then, each in its own time.
      if (full > 0 && !g.whole) {
        const own = (t / (2.4 + 1.6 * p.r1) + p.r2) % 1;
        if (p.r3 < 0.3) glow(out, WHITE, 0.75 * full * me.on * Math.sin(Math.PI * clamp(own / 0.22)) ** 2);
      }
    };
  });
};

// The colour a pixel has in a scene.
function tint(scene, p, me) {
  if (scene.words && me.words) return scene.words[me.words.get(p.unit).word % scene.words.length];
  if (scene.own) return p.own;
  if (scene.each) return scene.each[(p.group.index + (p.group.round && p.unit.k % 2 ? 1 : 0)) % scene.each.length];
  // Long strings carry both colours, a few pixels of the other between their own.
  const main = me.deep ? scene.low : scene.high,
    other = me.deep ? scene.high : scene.low;
  return p.k % 4 === 3 ? other : main;
}

// A row of letters falls apart into words where the gap between two of them is wider than usual.
function wordsOf(g) {
  const gaps = g.units.slice(1).map((u, k) => u.x - g.units[k].x),
    usual = [...gaps].sort((a, b) => a - b)[gaps.length >> 1] ?? 1,
    words = new Map();
  let word = 0;
  g.units.forEach((u, k) => {
    if (k && gaps[k - 1] > usual * 1.45) word++;
    words.set(u, { word });
  });
  for (const w of words.values()) w.count = word + 1;
  return words;
}

// How bright a pixel is, from 0 to 1, for each kind of player. All of them keep a base while they are on.
const PLAY = {
  // One word at a time steps forward, for a bar; in a full part both shine and breathe with the singing.
  words(p, t, me, { full, bar, opened, swell }) {
    const { word, count } = me.words.get(p.unit),
      sung = swell(t, me.line).on,
      mine = i => (i % count === word ? 1 : 0),
      front = count < 2 ? 1 : mix(mine(bar + count - 1), mine(bar), opened);
    return mix(mix(0.62, 0.86 + 0.14 * sung, front), 0.78 + 0.22 * sung, full);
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
