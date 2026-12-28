import { sequence, glow, clamp, smooth, mix } from './light.js';
import { WHITE } from './light.js';
import { castRoles } from './cast.js';
import { lastAt } from './analysis.js';
import { fullness } from './stage.js';
import { DRUMS, colorOf, cross, even, looks, paced, swell, wordsOf } from './players.js';
import { CALM_WORDS, FULL_WORDS, movesFor } from './moves.js';
import { palettes } from './palettes.js';

// Mapping "concert": the band members of stage.js for whole songs, with more dark. It follows four things:
//   - Which part it is (the analysis' label). Parts that sound alike share their colours (palettes.js) and the way every
//     player moves its light (moves.js); a part that differs gets others.
//   - How big a moment the part is (the analysis' level). Few props and little light in a verse, one group more at a
//     time while it builds up, and all of it only in the chorus. A verse that is its intro with singing on top looks
//     like that intro, with the words on top.
//   - The low end. The large outlines jump on every bass note, and the house swells along.
//   - The singing. The words light up while somebody sings and go dark when nobody does.
// A player that rests leaves its props dark. For the rest the rules of stage.js hold: soft on the beat, letters
// readable as whole words and little white.
//
// Next to the pixels it gives its plan: which part, colours and moves every player has when, for the timeline.

const SHOWTIME = 0.8, // the level from which a part gets everything
  LIFT = 0.25; // how much more level makes an entrance
// From which level a role plays along, and how much later each next group with the same role does.
const JOINS = { bass: 0, chords: 0, pulse: 0.15, lead: 0.28, voice: 0.28, snap: 0.5, shimmer: 0.6 },
  LATER = 0.22;
const HOLD = { melody: [4, 4, 2], drums: [2, 1, 1] }, // beats
  JUMP = 0.05; // seconds a bass note takes to come up
// The light of a full part, averaged over every pixel, as light.js counts it.
const BRIGHT = 0.24;

// The plan: what every part gets, when the level moves, and when colours change.
function plan(analysis, early) {
  const { sections, bars } = analysis,
    guess = fullness(sections);
  const parts = sections.map((s, i) => {
    const x = s.level ?? guess[i];
    return { t: s.t, end: s.to, x, label: s.label, tier: x < 0.2 ? 0 : x < SHOWTIME ? 1 : 2 };
  });
  const colours = palettes(parts, SHOWTIME);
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
  // Every four bars the props of a full part change colours with each other, and every eight bars those of a calm one.
  // A long part also goes on to other moves after eight bars.
  const scenes = [],
    stretches = parts.filter(p => p.before?.tier !== p.tier || p.before.label !== p.label);
  stretches.forEach((p, i) => {
    const end = stretches[i + 1]?.t ?? analysis.seconds,
      first = Math.max(0, lastAt(bars, p.t + 0.35)),
      long = Math.max(0, lastAt(bars, end - 0.35)) - first + 1,
      last = long < 16 ? 0 : Math.round(long / 8) - 1,
      { colors, order } = colours.get(p.label),
      scene = k => ({
        tier: p.tier,
        colors,
        order,
        turn: Math.floor(k / (p.tier === 2 ? 4 : 8)),
        step: Math.min(last, Math.floor(k / 8)),
        bar: first,
        first: bars[first].first,
        until: end,
      });
    for (const q of parts) if (q.t >= p.t && q.t < end) q.first = first;
    scenes.push({
      t: p.t,
      fade: p.enters ? 0.18 : p.before?.tier === 2 ? 0.7 : p.tier === 2 ? 0.5 : 1.4,
      ...scene(0),
    });
    const every = p.tier === 2 ? 4 : 8;
    for (let k = every; bars[first + k]?.t < end - 0.7; k += every)
      scenes.push({ t: bars[first + k].t - early, fade: p.tier === 2 ? 0.5 : 1.4, ...scene(k) });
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
    choices = new Map(), // the roles that share a list of moves
    infos = new Map(
      rig.groups.map(g => {
        const role = roles.get(g),
          words = g.whole ? wordsOf(g) : null,
          // The words don't take a place in the queue: they come and go with the singing.
          rank = words ? 0 : (count[role] = (count[role] ?? -1) + 1),
          moves = movesFor(g, role),
          sharing = choices.get(moves) ?? new Set();
        choices.set(moves, sharing.add(role));
        return [
          g,
          {
            role,
            line: lines[role],
            join: words ? 0 : JOINS[role] + LATER * (role === 'voice' ? Math.max(0, rank - 1) : rank),
            deep: ['pulse', 'bass', 'chords'].includes(role),
            low: role === 'bass' || role === 'pulse',
            moves,
            place: [...sharing].indexOf(role),
            drum: DRUMS.includes(role) ? 1 : 0,
            hits: ['snap', 'shimmer'].includes(role) ? 'snap' : 'low',
            color: colorOf(g),
            words,
          },
        ];
      }),
    );

  // The song's own look is the plainest move of every player; each next look has others. The
  // low notes and the singing are what holds a part together, so those stay when a long part goes on to other moves.
  const moveIn = ({ order, step }, { moves, place, low }) =>
      moves[(order ? order + place + (low ? 0 : step) : low ? 0 : step) % moves.length],
    wordsIn = ({ tier, order, step }) => (tier === 2 ? (order + step) % FULL_WORDS.length : order % CALM_WORDS.length);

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

  // The letters' colours in a full part, n beats from its start. As in FULL_WORDS: two bars of whole words and then two
  // bars in which colours move along, one letter further on every beat; a new colour that runs through the words, two
  // letters a beat; or whole words that change with every bar.
  const letterColor = (n, k, word, way) => {
    if (way === 1) return Math.floor((2 * n - k) / 14) + 3;
    if (way === 2) return Math.floor(n / perBar) + word;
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

  // A group is in or out; only for a moment, while the level moves past it, it is in between.
  const presence = (info, x, t) => smooth((x - info.join + 0.0101) / 0.01) * present(t, playing[info.role]),
    barIn = (scene, b, t) => {
      const { t: from, end } = analysis.bars[b];
      return { k: Math.max(0, b - scene.bar), at: clamp((t - from) / (end - from)) };
    };

  const loud = parts.filter(p => p.tier === 2);
  const made = sequence(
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
        k = Math.max(0, lastAt(analysis.beats, t)),
        steps = k + smooth((t - analysis.beats[k].t) / (0.6 * beat)),
        thump = jump(t, hits.low, 0.32 * Math.min(1.2, beat / 0.5)),
        snare = jump(t, hits.snap, 0.3),
        strength = (0.74 + 0.05 * x + 0.13 * full + 0.08 * burst) * (1 - 0.75 * breath);
      const now = new Map();
      for (const [g, info] of infos) {
        const on = info.words ? 1 : presence(info, x, t),
          first = info.low && on > 0 ? jump(t, info.line, 0.3) : 0,
          base = info.low ? mix(0.2, 0.26, x) : mix(0.3, info.drum ? 0.4 : 0.34, x);
        now.set(g, {
          ...info,
          on,
          swell: on > 0 ? swell(t, info.line) : null,
          hit: lag => (lag ? jump(t - lag, info.line, 0.3) : first),
          move: moveIn(scene, info),
          before: moveIn(old, info),
          at: { x, base, full, turn, steps, bar: barIn(scene, b, t) },
          was: { x, base, full, turn, steps, bar: barIn(old, b, t) },
        });
      }

      // The words. In a quiet part one of them lights up with a line of the song and the other waits, dim; when
      // nobody sings both go dark. While a part builds up they come together, and in a full one they stay, taking
      // turns for two bars out of eight.
      const sung = singing.light(t),
        { k: line, since } = singing.turn(t),
        inside = b - part.first,
        way = part.tier === 2 ? 0 : wordsIn(scene);
      const wordLight = (word, place, count, letter) => {
        const mine = k => (count < 2 || k % count === word ? 1 : 0),
          opened = smooth((since - place * 0.05) / 0.25),
          front =
            way === 0
              ? mix(mine(line + count - 1), mine(line), opened)
              : way === 1
                ? 1
                : 0.8 + 0.2 * Math.cos(2 * Math.PI * (letter / 7 - steps / 4)),
          quiet = sung * mix(0.8, 0.9, x) * mix(0.2, 1, front),
          both = mix(quiet, Math.max(quiet, 0.35 + 0.55 * sung), smooth((x - 0.5) / 0.25)),
          alternate = part.tier === 2 && inside % 8 >= 4 && inside % 8 < 6 ? 1 - mine(inside) : 0,
          bold = (1 - 0.8 * alternate * smooth((t - analysis.bars[b].t) / 0.2)) * (0.68 + 0.32 * thump);
        return mix(both, bold, full);
      };

      const tint = (scene, p, me) => {
        const { tier, turn, colors } = scene,
          [low, high] = turn % 2 ? [colors[1], colors[0]] : colors;
        if (me.words && tier < 2) return lighter(colors);
        if (me.words) {
          const { first } = scene,
            way = wordsIn(scene),
            until = Math.min(t, scene.until - 0.1) + 0.06,
            k = Math.max(first, lastAt(analysis.beats, until)),
            { word } = me.words.get(p.unit),
            color = n => even(colors[((letterColor(n, p.unit.k, word, way) % 3) + 3) % 3]);
          return cross(
            color(Math.max(0, k - first - 1)),
            color(k - first),
            smooth((until - analysis.beats[k].t) / (0.25 * beat)),
          );
        }
        if (tier === 2) return colors[(me.color + 2 * turn) % 3];
        // Long strings carry both colours, a few pixels of the other between their own.
        const main = me.deep ? low : high,
          other = me.deep ? high : low;
        return p.k % 4 === 3 ? other : main;
      };

      return (p, out) => {
        const g = p.group,
          me = now.get(g);
        if (me.on <= 0.003) return;
        // New colours and moves open from the middle of the house to its sides.
        const ready = smooth((t - scene.t - Math.abs(p.u - 0.5) * (scene.fade > 1 ? 1 : 0.7)) / scene.fade);
        let level;
        if (g.whole) {
          const { word, place, count } = me.words.get(p.unit);
          level = wordLight(word, place, count, p.unit.k);
        } else {
          const same = me.move === me.before;
          level = ready > 0 || same ? me.move.run(p, t, me, me.at) : 0;
          if (ready < 1 && !same) level = mix(me.before.run(p, t, me, me.was), level, ready);
          // Everything swells with the low end, more so as the part is bigger.
          if (!me.low) level *= 1 - mix(0.2, 0.45, x) * (1 - (me.hits === 'low' ? thump : snare));
        }
        const color =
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

  // What every player does when, in quarters of a second: where it plays along, with which colours and move.
  const spans = (g, info) => {
    const out = [];
    for (let t = 0; t < analysis.seconds; t += LOOK) {
      const part = parts[Math.max(0, lastAt(parts, t))],
        k = Math.max(0, lastAt(scenes, t)),
        scene = scenes[k],
        there = info.words ? part.tier === 2 || singing.light(t) > 0.3 : presence(info, levelOf(part, t), t) > 0.4;
      if (!there) continue;
      const last = out.at(-1);
      // The words come and go with every line; a moment without them isn't a rest.
      if (last?.k === k && t - last.to < (info.words ? 2 : 1)) {
        last.to = t + LOOK;
        continue;
      }
      const { tier, turn, colors } = scene,
        two = turn % 2 ? [colors[1], colors[0]] : colors;
      out.push({
        k,
        from: last && t - last.to < 0.5 ? last.to : t,
        to: t + LOOK,
        colors: info.words
          ? tier === 2
            ? colors
            : [lighter(colors)]
          : tier === 2
            ? [colors[(info.color + 2 * turn) % 3]]
            : info.deep
              ? [two[0], two[1]]
              : [two[1], two[0]],
        move: info.words ? (tier === 2 ? FULL_WORDS : CALM_WORDS)[wordsIn(scene)] : moveIn(scene, info).name,
      });
    }
    return out.map(({ from, to, colors, move }) => ({ from, to: Math.min(to, analysis.seconds), colors, move }));
  };
  made.plan = () => ({
    seconds: analysis.seconds,
    parts: parts.map((p, i) => {
      const { colors, tier } = scenes[Math.max(0, lastAt(scenes, p.t + 0.01))];
      return {
        from: analysis.sections[i].t,
        to: p.end,
        label: p.label,
        level: p.x,
        colors: tier === 2 ? colors : colors.slice(0, 2),
      };
    }),
    players: [...infos].map(([g, info]) => ({
      name: g.title,
      plays: info.words ? 'Singing' : analysis.layer(info.role).name,
      spans: spans(g, info),
    })),
  });
  return made;
}
const LOOK = 0.25, // seconds
  // The words have to be readable, so in a calm part they have the lighter of its colours.
  lighter = ([a, b]) => (looks(b) > looks(a) - 0.01 ? b : a);
