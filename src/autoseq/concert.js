import { sequence, glow, clamp, smooth, mix } from './light.js';
import { WHITE, SKY } from './light.js';
import { castRoles } from './cast.js';
import { lastAt } from './analysis.js';
import { fullness } from './stage.js';
import { DRUMS, FESTIVE, PLAY, colorOf, cross, even, paced, swell, wordsOf } from './players.js';

// Mapping "concert": the band members of stage.js for whole songs, with more dark. It follows three things:
//   - How big a moment the part is (the analysis' level). Few props and little light in a verse, one group more at a
//     time while it builds up, and all of it only in the chorus. A verse that is its intro with singing on top looks
//     like that intro, with the words on top.
//   - The low end. The large outlines jump on every bass note, and the house swells along.
//   - The singing. The words light up while somebody sings and go dark when nobody does.
// A player that rests leaves its props dark. For the rest the rules of stage.js hold: soft on the beat, letters
// readable as whole words, little white, and colours that belong to the part.

// Plain blue is so dark that a quiet part would hardly show on the outlines.
const BLUE = [0.16, 0.46, 1],
  AQUA = [0.1, 0.8, 0.95],
  SHOWTIME = 0.8, // the level from which a part gets everything
  LIFT = 0.25; // how much more level makes an entrance
// From which level a role plays along, and how much later each next group with the same role does.
const JOINS = { bass: 0, chords: 0, pulse: 0.15, lead: 0.28, voice: 0.28, snap: 0.5, shimmer: 0.6 },
  LATER = 0.22;
const HOLD = { melody: [4, 4, 2], drums: [2, 1, 1] }, // beats
  JUMP = 0.05; // seconds a bass note takes to come up
// The light of a full part, averaged over every pixel, as light.js counts it.
const BRIGHT = 0.24;

const scene = (tier, turn) =>
  tier === 2
    ? { each: FESTIVE, turn, letters: FESTIVE.map(even) }
    : tier === 1
      ? { low: BLUE, high: AQUA, words: [AQUA, AQUA] }
      : { low: BLUE, high: SKY, words: [SKY, SKY] };

// The plan: what every part gets, when the level moves, and when colours change.
function plan(analysis, early) {
  const { sections, bars } = analysis,
    guess = fullness(sections);
  const parts = sections.map((s, i) => {
    const x = s.level ?? guess[i];
    return { t: s.t, end: s.to, x, tier: x < 0.2 ? 0 : x < SHOWTIME ? 1 : 2 };
  });
  parts.forEach((p, i) => {
    p.before = parts[i - 1];
    p.next = parts[i + 1];
    p.rise = i ? p.x - parts[i - 1].x : 0;
    // The chorus is there at once; anything smaller takes its time.
    p.enters = p.tier === 2 && p.rise > LIFT;
    if (p.enters) p.t -= early;
    // A part that leads to a chorus grows towards it.
    p.grows = p.tier === 1 && p.next?.tier === 2 && p.x > 0.45;
  });
  // Parts of the same tier in a row keep their colours, and a full stretch changes them every four bars.
  const scenes = [],
    stretches = parts.filter(p => p.before?.tier !== p.tier);
  stretches.forEach((p, i) => {
    const end = stretches[i + 1]?.t ?? analysis.seconds,
      first = Math.max(0, lastAt(bars, p.t + 0.35)),
      colours = turn => ({ ...scene(p.tier, turn), first: bars[first].first, until: end });
    for (const q of parts) if (q.t >= p.t && q.t < end) q.first = first;
    scenes.push({ t: p.t, fade: p.enters ? 0.18 : p.before?.tier === 2 ? 0.7 : 1.4, ...colours(0) });
    if (p.tier === 2)
      for (let k = first + 4; bars[k]?.t < end - 0.7; k += 4)
        scenes.push({ t: bars[k].t - early, fade: 0.5, ...colours((k - first) / 4) });
  });
  return { parts, scenes };
}

// The bass, thinned out to its strongest note per beat, or per half beat in a full part that isn't fast.
function bassLine(analysis, parts, halves = true) {
  const out = [];
  let k = -1;
  for (const e of analysis.layer('bass')?.events ?? []) {
    const t = e.t + 0.03,
      { tier } = parts[Math.max(0, lastAt(parts, t))],
      quick = halves && tier === 2 && 60 / analysis.tempo > 0.48,
      place = lastAt(analysis.beats, t) + (quick && analysis.phase(t) >= 0.45 ? 0.5 : 0),
      note = { t: e.t - JUMP, v: 0.45 + 0.55 * e.v, h: e.h, tier };
    if (place !== k) out.push(note);
    else if (note.v > out.at(-1).v + 0.1) out[out.length - 1] = note;
    k = place;
  }
  return out.map((e, i) => ({ ...e, i }));
}

// When a layer plays: from the first to the last of the hits or notes that follow each other within a bar and a half.
// One or two on their own are a mistake of the analysis more often than a player.
function spells(layer, bar) {
  const out = [];
  for (const e of layer?.events ?? []) {
    const last = out.at(-1);
    if (last && e.t - last.to < 1.5 * bar) {
      last.to = Math.max(last.to, e.t + e.d);
      last.count++;
    } else out.push({ t: e.t, to: e.t + e.d, count: 1 });
  }
  return out.filter(s => s.count > 2);
}
const present = (t, line) => {
  const s = line[lastAt(line, t + 0.15)];
  return s ? smooth((t + 0.15 - s.t) / 0.15) * (1 - smooth((t - s.to - 0.2) / 0.9)) : 0;
};

// How much light the words get from the singing, from 0 to 1: up with the first syllable, down slowly after the last,
// and whose turn it is. A new line of the song goes to the next word.
const STEP = 0.04; // seconds
function follow(analysis) {
  const voice = analysis.layer('voice'),
    n = Math.ceil(analysis.seconds / STEP) + 1,
    light = new Float32Array(n),
    turns = [{ t: 0, k: 0 }];
  let now = 0,
    quiet = 0;
  for (let i = 0; i < n; i++) {
    const t = i * STEP,
      // Averaged over half a second: a chord that changes sounds like a syllable for a moment.
      sung = voice ? smooth(([-0.1, 0.1, 0.3, 0.5].reduce((v, d) => v + voice.level(t + d) / 4, 0) - 0.3) / 0.3) : 0;
    if (sung > 0.5 && quiet > 0.35 && t - turns.at(-1).t > 1.2) turns.push({ t: t - 0.1, k: turns.length });
    quiet = sung < 0.3 ? quiet + STEP : sung > 0.5 ? 0 : quiet;
    now += (sung - now) * (1 - Math.exp(-STEP / (sung > now ? 0.1 : 0.7)));
    light[i] = now;
  }
  // Somebody who sings on without a breath changes word every two bars.
  const all = [];
  turns.forEach((s, k) => {
    all.push(s);
    const end = turns[k + 1]?.t ?? analysis.seconds;
    let last = s.t;
    for (const b of analysis.bars)
      if (b.t > last + 1.8 * (b.end - b.t) && b.t < end - 1 && light[Math.floor(b.t / STEP)] > 0.4) {
        all.push({ t: b.t });
        last = b.t;
      }
  });
  return {
    light: t => light[clamp(Math.round(t / STEP), 0, n - 1)],
    turn: t => {
      const k = Math.max(0, lastAt(all, t));
      return { k, since: t - all[k].t };
    },
  };
}

export function concert(analysis, rig) {
  // A light that comes up takes a moment. It starts that much sooner, so it is there on the note.
  const early = 0.7,
    { parts, scenes } = plan(analysis, 0.1 * early),
    beat = 60 / analysis.tempo,
    // The first bar of a song can be a short one.
    perBar = Math.max(...analysis.bars.map(b => b.beats)),
    bar = beat * perBar,
    roles = castRoles(analysis, rig),
    singing = follow(analysis),
    lines = Object.fromEntries(
      analysis.layers.map(l => [
        l.role,
        l.role === 'bass'
          ? bassLine(analysis, parts)
          : paced(analysis, l, parts, DRUMS.includes(l.role) ? HOLD.drums : HOLD.melody, early, 0.4),
      ]),
    ),
    playing = Object.fromEntries(analysis.layers.map(l => [l.role, spells(l, bar)]));

  const count = {},
    infos = new Map(
      rig.groups.map(g => {
        const role = roles.get(g),
          words = g.whole ? wordsOf(g) : null,
          // The words don't take a place in the queue: they come and go with the singing.
          rank = words ? 0 : (count[role] = (count[role] ?? -1) + 1);
        return [
          g,
          {
            role,
            line: lines[role],
            join: words ? 0 : JOINS[role] + LATER * (role === 'voice' ? Math.max(0, rank - 1) : rank),
            deep: ['pulse', 'bass', 'chords'].includes(role),
            drum: DRUMS.includes(role) ? 1 : 0,
            hits: ['snap', 'shimmer'].includes(role) ? 'snap' : 'low',
            color: colorOf(g),
            words,
          },
        ];
      }),
    );

  // What everything swells with, once a beat: the low end, or the snare for the high drums.
  const beats = analysis.beats.map(b => ({ t: b.t - JUMP, v: 0.4 + 0.6 * b.v })),
    snares = (analysis.layer('snap')?.events ?? []).filter(e => e.v > 0.55),
    hits = {
      low: analysis.layer('bass') ? bassLine(analysis, parts, false) : beats,
      snap: snares.length ? snares.map(e => ({ t: e.t - JUMP, v: 0.4 + 0.6 * e.v })) : beats,
    };
  const jump = (t, line, tail) => {
    const k = lastAt(line, t);
    let v = 0;
    for (let i = k; i >= 0 && i > k - 4; i--) {
      const since = t - line[i].t;
      v = Math.max(v, line[i].v * smooth(since / JUMP) * Math.exp(-Math.max(0, since - JUMP) / tail));
    }
    return v;
  };

  // The turning of round props: a step on every beat, small in a calm part and larger in a full one.
  let turned = 0;
  const turns = analysis.beats.map((b, k) => {
    const tier = parts[Math.max(0, lastAt(parts, b.t + 0.05))].tier,
      by = [0.06, 0.125, 0.5][tier] / analysis.barAt(b.t + 0.01).beats,
      from = turned,
      next = analysis.beats[k + 1]?.t ?? analysis.seconds;
    turned += by;
    return { t: b.t, from, by, long: (next - b.t) * (tier === 2 ? 0.25 : 1) };
  });

  // The letters' colours in a full part, in beats from its start: two bars of whole words, then two bars in which
  // colours move along, one letter further on every beat.
  const letterColor = (n, k, word) => {
    const phrase = 2 * perBar,
      block = Math.max(0, Math.floor(n / phrase));
    return block % 2 ? Math.floor((k - (n - block * phrase)) / 3) : block / 2 + word;
  };

  // The level at t: at once into a chorus, slowly otherwise, and growing through a part that leads to one.
  const levelOf = (p, t) => {
    const from = p.before ? (p.before.grows ? SHOWTIME : p.before.x) : p.x,
      top = p.grows ? mix(Math.min(p.x, 0.5), SHOWTIME - 0.02, clamp((t - p.t) / (p.end - p.t))) : p.x;
    return mix(from, top, smooth((t - p.t) / (p.enters ? 0.15 : p.before?.tier === 2 ? 0.7 : 1.4)));
  };

  const loud = parts.filter(p => p.tier === 2);
  return sequence(
    analysis,
    rig,
    t => {
      const part = parts[Math.max(0, lastAt(parts, t))],
        x = levelOf(part, t),
        full = smooth((x - 0.7) / 0.2),
        // The band holds its breath for the last beats before a chorus, words and all.
        wait = Math.min(2 * beat, 1.4),
        breath = part.next?.enters ? smooth((t - (part.next.t - wait)) / (wait * 0.5)) : 0,
        // The first beats of a chorus are its brightest.
        burst = part.enters ? Math.exp(-Math.max(0, t - part.t) / (2 * bar)) : 0;
      const s = Math.max(0, lastAt(scenes, t)),
        scene = scenes[s],
        old = scenes[s - 1] ?? scene;
      const at = turns[Math.max(0, lastAt(turns, t + 0.06))],
        turn = at.from + at.by * smooth((t + 0.06 - at.t) / at.long),
        b = Math.max(0, lastAt(analysis.bars, t)),
        thump = jump(t, hits.low, 0.32 * Math.min(1.2, beat / 0.5)),
        snare = jump(t, hits.snap, 0.3),
        strength = (0.74 + 0.05 * x + 0.13 * full + 0.08 * burst) * (1 - 0.75 * breath);
      const now = new Map();
      for (const [g, info] of infos) {
        const on = info.words ? 1 : smooth((x - info.join + 0.06) / 0.08) * present(t, playing[info.role]);
        now.set(g, { ...info, on, swell: on > 0 ? swell(t, info.line) : null });
      }

      // The words. In a quiet part one of them lights up with a line of the song and the other waits, dim; when
      // nobody sings both go dark. While a part builds up they come together, and in a full one they stay, taking
      // turns for two bars out of eight.
      const sung = singing.light(t),
        { k: line, since } = singing.turn(t),
        inside = b - part.first;
      const wordLight = (word, place, count) => {
        const mine = k => (count < 2 || k % count === word ? 1 : 0),
          opened = smooth((since - place * 0.05) / 0.25),
          front = mix(mine(line + count - 1), mine(line), opened),
          quiet = sung * mix(0.8, 0.9, x) * mix(0.2, 1, front),
          both = mix(quiet, Math.max(quiet, 0.35 + 0.55 * sung), smooth((x - 0.5) / 0.25)),
          alternate = part.tier === 2 && inside % 8 >= 4 && inside % 8 < 6 ? 1 - mine(inside) : 0,
          bold = (1 - 0.8 * alternate * smooth((t - analysis.bars[b].t) / 0.2)) * (0.68 + 0.32 * thump);
        return mix(both, bold, full);
      };

      const tint = (scene, p, me) => {
        if (scene.words && me.words) return scene.words[me.words.get(p.unit).word % scene.words.length];
        if (scene.letters && me.words) {
          const { first } = scene,
            until = Math.min(t, scene.until - 0.1) + 0.06,
            k = Math.max(first, lastAt(analysis.beats, until)),
            { word } = me.words.get(p.unit),
            color = n => scene.letters[((letterColor(n, p.unit.k, word) % 3) + 3) % 3];
          return cross(
            color(Math.max(0, k - first - 1)),
            color(k - first),
            smooth((until - analysis.beats[k].t) / (0.25 * beat)),
          );
        }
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
        let level;
        if (g.whole) {
          const { word, place, count } = me.words.get(p.unit);
          level = wordLight(word, place, count);
        } else {
          const low = me.role === 'bass' || me.role === 'pulse',
            base = low ? mix(0.2, 0.26, x) : mix(0.3, me.drum ? 0.4 : 0.34, x);
          level = low
            ? base + (1 - base) * outline(p, me, jump(t, me.line, 0.3))
            : PLAY[g.round ? 'round' : me.role](p, t, me, { x, base, full, turn });
          // Everything swells with the low end, more so as the part is bigger.
          if (!low) level *= 1 - mix(0.2, 0.45, x) * (1 - (me.hits === 'low' ? thump : snare));
        }
        // New colours open from the middle of the house to its sides.
        const ready = smooth((t - scene.t - Math.abs(p.u - 0.5) * (scene.fade > 1 ? 1 : 0.7)) / scene.fade),
          color =
            ready >= 1
              ? tint(scene, p, me)
              : ready <= 0
                ? tint(old, p, me)
                : cross(tint(old, p, me), tint(scene, p, me), ready);
        glow(out, color, Math.min(1, me.on * strength * level));
        // In a full part single pixels glint now and then, each in its own time.
        if (full > 0 && !g.whole && p.r3 < 0.05) {
          const own = (t / (2.4 + 1.6 * p.r1) + p.r2) % 1;
          glow(out, WHITE, 0.75 * full * me.on * Math.sin(Math.PI * clamp(own / 0.22)) ** 2);
        }
      };
    },
    // Quiet parts are meant to be darker, so only the full ones count for how bright the whole is.
    loud.length ? { even: BRIGHT, during: loud } : {},
  );
}

// A low note lights all its props at once, and in a group of a few large ones that of its pitch the most.
function outline(p, me, hit) {
  const n = p.group.count > 4 ? 1 : p.group.count,
    { e, last, move } = me.swell;
  if (!e) return 0;
  const mine = h => (Math.min(n - 1, Math.floor(h * n)) === p.unit.k ? 1 : 0.7);
  return hit * (n > 1 ? mix(mine(last?.h ?? e.h), mine(e.h), move) : 1);
}
