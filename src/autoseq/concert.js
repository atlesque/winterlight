import { sequence, glow, clamp, smooth, mix, WHITE } from './light.js';
import { castRoles } from './cast.js';
import { lastAt } from './analysis.js';
import { fullness } from './stage.js';
import { DRUMS, colorOf, cross, even, paced, swell, wordsOf } from './players.js';
import { TOGETHER, WORDS, movesFor } from './moves.js';
import { palettes } from './palettes.js';
import { ambient } from './ambient.js';
import { tunes } from './tune.js';

// Mapping "concert": the band members of stage.js for whole songs, with more dark. It follows six things:
//   - Which part it is (the analysis' label). Parts that sound alike share their colours (palettes.js); a part that
//     differs gets others.
//   - How big a moment the part is (the analysis' level). Few props and little light in a verse, one group more at a
//     time while it builds up, and all of it only in the chorus.
//   - The low end. The large outlines jump on every bass note, and the house swells along.
//   - The singing. The circles, the peace sign, the tree and the star swell with every word, everything else a little.
//     The words HAPPY HOLIDAYS are kept for the full parts.
//   - How fast the drums go. The light moves in steps of about a second in a quiet part and half a second in a full one,
//     always in time, and with every hit where the drums race.
//   - Where the whole band holds still. Then the house does too.
// Where the music is soft and hardly has a player to follow, ambient.js adds light of its own.
// Every part has several scenes, each with other moves (moves.js); in some of them the whole house moves as one.
// A player that rests leaves its props dark. For the rest the rules of stage.js hold: soft on the beat, letters
// readable as whole words and little white.
//
// Next to the pixels it gives its plan: which part, colours and moves every player has when, for the timeline.

const SHOWTIME = 0.8, // the level from which a part gets everything
  LIFT = 0.25; // how much more level makes an entrance
// From which level a role plays along, and how much later each next group with the same role does.
const JOINS = { bass: 0, chords: 0, voice: 0, pulse: 0.15, lead: 0.28, snap: 0.5, shimmer: 0.6 },
  LATER = 0.22;
// Which sounds of soft music a role listens to: the low, the middle or the high ones.
const BANDS = { bass: 0, pulse: 0, chords: 1, lead: 1, voice: 1, snap: 2, shimmer: 2 };
const HOLD = { melody: [2, 2, 1], drums: [2, 1, 1] }, // beats
  JUMP = 0.05; // seconds a bass note takes to come up
// The light of a full part, averaged over every pixel, as light.js counts it.
const BRIGHT = 0.24;

// How long a step of the light takes, in seconds: for a quiet, a growing and a full part.
const STEPS = [1.2, 0.95, 0.52],
  // How long a scene lasts, about, and where the drums race.
  SCENES = [16, 12, 8],
  FAST = 6;
// The options nearest to a length.
const nearest = (options, wanted, size = 1) =>
  options.reduce((a, b) => (Math.abs(Math.log((b * size) / wanted)) < Math.abs(Math.log((a * size) / wanted)) ? b : a));

// The parts of the song: how big each is, and how it starts and ends.
function partsOf(analysis, early) {
  const guess = fullness(analysis.sections),
    parts = analysis.sections.map((s, i) => {
      const x = s.level ?? guess[i];
      return { t: s.t, end: s.to, x, label: s.label, alone: s.alone, tier: x < 0.2 ? 0 : x < SHOWTIME ? 1 : 2 };
    });
  parts.forEach((p, i) => {
    p.before = parts[i - 1];
    p.next = parts[i + 1];
    p.rise = i ? p.x - parts[i - 1].x : 0;
    p.enters = p.tier === 2 && p.rise > LIFT;
    // A light that comes up takes a moment, so it starts a little before the change.
    if (i) p.t -= early;
    // A part that leads to a chorus grows towards it.
    p.grows = p.tier === 1 && p.next?.tier === 2 && p.x > 0.45;
  });
  return parts;
}

// Which bars have racing drums. It takes more to start than to go on, and one bar on its own doesn't count.
function racingBars(analysis, parts) {
  const { bars } = analysis;
  let on = false;
  const fast = bars.map(b => {
    let v = 0;
    for (let k = 0; k < 8; k++) v += analysis.race(b.t + ((k + 0.5) * (b.end - b.t)) / 8) / 8;
    on = v > (on ? 0.25 : 0.45) && parts[Math.max(0, lastAt(parts, b.t + 0.05))].tier > 0;
    return on ? v : 0;
  });
  return fast.map((v, k) => (fast[k - 1] || fast[k + 1] ? v : 0));
}

// Time in steps: { flow, glide } at t. flow goes on evenly, and glide moves on every step and then waits for the next.
function stepper(analysis, parts, fast) {
  const { beats, bars } = analysis;
  let sum = 0;
  const rows = beats.map((b, k) => {
    const long = (beats[k + 1]?.t ?? analysis.seconds) - b.t,
      { tier } = parts[Math.max(0, lastAt(parts, b.t + 0.05))],
      race = fast[Math.max(0, lastAt(bars, b.t + 0.05))],
      by = race
        ? race > 0.8 && long / b.parts > 0.1
          ? b.parts
          : 2
        : 1 / nearest([0.5, 1, 2, 4], STEPS[tier], Math.max(0.1, long)),
      row = { t: b.t, from: sum, by, long: Math.max(0.05, long) };
    sum += by;
    return row;
  });
  return t => {
    const { t: start, from, by, long } = rows[Math.max(0, lastAt(rows, t))],
      done = clamp((t - start) / long),
      inside = by > 1 ? done * by : done,
      whole = Math.floor(inside),
      size = by > 1 ? 1 : by;
    return { flow: from + by * done, glide: from + size * (whole + smooth((inside - whole) / 0.6)) };
  };
}

// The scenes: each has its own colours, or the same ones the other way round, and its own moves.
function scenesOf(analysis, parts, fast, colours) {
  const { bars } = analysis,
    usual = analysis.seconds / bars.length,
    seen = new Map(),
    scenes = [];
  let together = 0;
  for (const p of parts) {
    const { colors, order } = colours.get(p.label),
      first = Math.max(0, lastAt(bars, p.t + 0.35)),
      length = b => nearest([1, 2, 4, 8, 16], fast[b] ? FAST : SCENES[p.tier], usual),
      starts = [first];
    p.first = first;
    for (let b = first + 1; bars[b]?.t < p.end - 0.7; b++) {
      const from = starts.at(-1),
        turned = !fast[b] !== !fast[from];
      // The last scene of a part isn't a short one.
      if (turned || (b - from >= length(from) && p.end - bars[b].t > 0.5 * length(from) * usual)) starts.push(b);
    }
    starts.forEach((bar, k) => {
      const nth = seen.get(p.label) ?? 0,
        race = fast[bar] > 0,
        every = race ? 3 : p.tier === 2 ? 2 : 4;
      seen.set(p.label, nth + 1);
      scenes.push({
        t: k ? bars[bar].t - 0.07 : p.t,
        // A new part is there at once; within a part the light goes over more slowly.
        fade: k ? (race ? 0.25 : p.tier === 2 ? 0.4 : 0.9) : p.enters ? 0.12 : p.tier === 2 ? 0.25 : 0.4,
        tier: p.tier,
        colors,
        order,
        nth,
        race,
        together: p.tier && nth % every === every - 1 ? TOGETHER[together++ % TOGETHER.length] : null,
        first: bars[bar].first,
        moves: new Map(), // per group
      });
    });
  }
  scenes.forEach((s, k) => (s.until = scenes[k + 1]?.t ?? analysis.seconds));
  return scenes;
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

// The singing: light(t) is from 0 to 1 whether somebody sings, up with the first syllable and down slowly after the
// last. swell(t) is how loud, with a push on every syllable, and falls off between two words.
const STEP = 0.02, // seconds
  AHEAD = 0.06, // it takes a light that long to come up
  WORDY = 0.15; // seconds between two syllables that both get a push
function follow(analysis) {
  const voice = analysis.layer('voice'),
    loud = analysis.singing ?? voice?.level,
    n = Math.ceil(analysis.seconds / STEP) + 1,
    light = new Float32Array(n),
    swell = new Float32Array(n),
    syllables = spaced(voice?.events ?? [], WORDY);
  let now = 0,
    size = 0;
  for (let i = 0; voice && i < n; i++) {
    const t = i * STEP,
      // Averaged over half a second: a chord that changes sounds like a syllable for a moment.
      sung = smooth(([-0.1, 0.1, 0.3, 0.5].reduce((v, d) => v + voice.level(t + d) / 4, 0) - 0.2) / 0.3),
      last = syllables[lastAt(syllables, t + AHEAD)],
      said = last ? (0.4 + 0.6 * last.v) * Math.exp(-(t + AHEAD - last.t) / 0.22) : 0,
      wanted = clamp(0.62 * loud(t + AHEAD) + 0.5 * said);
    now += (sung - now) * (1 - Math.exp(-STEP / (sung > now ? 0.08 : 0.7)));
    size += (wanted - size) * (1 - Math.exp(-STEP / (wanted > size ? 0.035 : 0.13)));
    light[i] = now;
    swell[i] = size;
  }
  const read = values => t => values[clamp(Math.round(t / STEP), 0, n - 1)];
  return { light: read(light), swell: read(swell) };
}

// What a light can't show is left out: hits or syllables closer together than this count as one, as strong as the
// strongest of them.
const GAP = 0.32; // seconds
function spaced(events, gap = GAP) {
  const out = [];
  for (const e of events) {
    const last = out.at(-1);
    if (!last || e.t - last.t >= gap) out.push({ ...e });
    else if (e.v > last.v) Object.assign(last, { v: e.v, h: e.h });
  }
  return out;
}

// The syllables, and the tune where nobody sings.
const sungLine = (analysis, singing, tune) =>
  spaced(
    [
      ...(analysis.layer('voice')?.events ?? []).map(e => ({ ...e, t: e.t - 0.06 })),
      ...tune.filter(e => singing.light(e.t + 0.1) < 0.3),
    ].sort((a, b) => a.t - b.t),
  ).map(({ t, v, h }, i) => ({ t, v, h, i, tier: 2 }));

export function concert(analysis, rig) {
  // A light that comes up takes a moment. It starts that much sooner, so it is there on the note.
  const early = 0.7,
    parts = partsOf(analysis, 0.1 * early),
    fast = racingBars(analysis, parts),
    colours = palettes(parts, SHOWTIME),
    scenes = scenesOf(analysis, parts, fast, colours),
    stepsAt = stepper(analysis, parts, fast),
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
  // Whoever sings also plays the tune where nobody does.
  if (lines.lead && lines.voice) {
    lines.voice = sungLine(analysis, singing, lines.lead);
    playing.voice = spells({ events: lines.voice.map(e => ({ ...e, d: 0.3 })) }, bar);
  }
  const kicks = (analysis.layer('pulse')?.events ?? []).filter(e => e.v > 0.4).map(e => ({ t: e.t - 0.03 }));

  const count = {},
    lists = new Map(), // who shares a list of moves
    infos = new Map(
      rig.groups.map(g => {
        const role = roles.get(g),
          words = g.whole ? wordsOf(g) : null,
          // The words don't take a place in the queue: they are there in a full part.
          rank = words ? 0 : (count[role] = (count[role] ?? -1) + 1),
          moves = movesFor(g, role),
          nth = lists.get(moves.own) ?? 0;
        if (!words) lists.set(moves.own, nth + 1);
        return [
          g,
          {
            role,
            line: lines[role],
            join: words ? 0 : JOINS[role] + LATER * rank,
            // Whoever plays a tune sings along.
            sings: !words && ['voice', 'lead'].includes(role),
            deep: ['pulse', 'bass', 'chords'].includes(role),
            low: role === 'bass' || role === 'pulse',
            moves,
            nth,
            drum: DRUMS.includes(role) ? 1 : 0,
            hits: ['snap', 'shimmer'].includes(role) ? 'snap' : 'low',
            color: colorOf(g),
            words,
            band: BANDS[role],
          },
        ];
      }),
    );

  // The song's own look starts with the plainest move of every player, and every scene goes one move on. Two groups
  // with the same moves make the same one in every other scene, and no group makes one again within four scenes. The
  // bass keeps its outlines, whatever the rest does.
  for (const [g, { moves, nth: mine, role }] of infos) {
    const made = [];
    for (const { order, nth, race, together, moves: chosen } of scenes) {
      const list = race && kicks.length ? moves.race : moves.own,
        first = 2 * order + nth + (nth % 2 ? 3 * mine : 0),
        recent = made.slice(-Math.min(3, list.length - 1)),
        fresh = list.map((_, k) => list[(first + k) % list.length]).find(m => !recent.includes(m)),
        move = together && role !== 'bass' ? together : fresh;
      chosen.set(g, move);
      made.push(move);
    }
  }
  const wordsIn = ({ order, nth }) => (order + nth) % WORDS.length,
    // How the colours of a scene lie on the props: see tint().
    laidIn = ({ nth }) => nth % 4;

  // What everything swells with, once a beat: the low end, or the snare for the high drums.
  const beats = analysis.beats.map(b => ({ t: b.t - JUMP, v: 0.4 + 0.6 * b.v })),
    snares = spaced((analysis.layer('snap')?.events ?? []).filter(e => e.v > 0.55)),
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

  // The letters' colours in a full part, n beats from its start. As in WORDS: two bars of whole words and then two
  // bars in which colours move along, one letter further on every beat; a new colour that runs through the words, two
  // letters a beat; whole words that change with every bar; every other letter, trading places with every bar; or a new
  // colour that opens from the middle of the words.
  const half = Math.max(0, ...rig.groups.filter(g => g.whole).map(g => (g.count - 1) / 2));
  const letterColor = (n, k, word, way) => {
    if (way === 1) return Math.floor((2 * n - k) / 14) + 3;
    if (way === 2) return Math.floor(n / perBar) + word;
    if (way === 3) return Math.floor(n / perBar) + (k % 2);
    if (way === 4) return Math.floor((1.5 * n - Math.abs(k - half)) / 8) + 3;
    const phrase = 2 * perBar,
      block = Math.max(0, Math.floor(n / phrase));
    return block % 2 ? Math.floor((k - (n - block * phrase)) / 3) : block / 2 + word;
  };

  // The level at t: at once into a chorus, slowly otherwise, and growing through a part that leads to one.
  const levelOf = (p, t) => {
    const from = p.before ? (p.before.grows ? SHOWTIME : p.before.x) : p.x,
      top = p.grows ? mix(Math.min(p.x, 0.5), SHOWTIME - 0.02, clamp((t - p.t) / (p.end - p.t))) : p.x;
    return mix(from, top, smooth((t - p.t) / (p.enters ? 0.12 : 0.4)));
  };

  // A group is in or out; only for a moment, while the level moves past it, it is in between.
  const presence = (info, x, t) => smooth((x - info.join + 0.0101) / 0.01) * present(t, playing[info.role]);

  // The tree and the star are in as soon as somebody sings, also in a calm part.
  const SOON = 0.12,
    there = (info, x, t) =>
      Math.max(
        presence(info, x, t),
        info.sings && lines.voice
          ? smooth(singing.light(t) / 0.5) * (x >= Math.min(info.join, SOON * info.nth) ? 1 : 0)
          : 0,
      ),
    // The words are there with the first beat of a full part and gone with its last.
    worded = (part, t) =>
      part.tier === 2
        ? part.before?.tier === 2
          ? 1
          : smooth((t - part.t) / 0.12)
        : part.before?.tier === 2
          ? 1 - smooth((t - part.t) / 0.25)
          : 0;

  // Whether a group has something to play, and the soft light where hardly any of them do.
  const plays = (info, part, t) => (info.words ? part.tier === 2 : there(info, levelOf(part, t), t) > 0.4),
    softly = ambient(analysis, rig, parts, colours, t => {
      const part = parts[Math.max(0, lastAt(parts, t))];
      return [...infos.values()].filter(info => plays(info, part, t)).length;
    });

  // Where a tune plays without a band, its notes are all there is to see.
  const tune = tunes(analysis, rig, parts, scenes);

  // How much light is left where the whole band holds still.
  const { stops, energy } = analysis,
    held = t => {
      const s = stops[lastAt(stops, t)];
      return s && t < s.end ? 1 - 0.93 * smooth((t - s.t) / 0.12) * (1 - smooth((t - s.end + JUMP) / JUMP)) : 1;
    };

  // The band holds its breath for the last two beats before a chorus. Not where somebody sings on into it or the music
  // goes on as loud: there it would look as if the chorus came late, and half a beat is enough.
  const breaths = new Map(
    parts
      .filter(p => p.enters)
      .map(p => {
        const wait = Math.min(2 * beat, 1.1),
          mean = (from, to) =>
            [0, 1, 2, 3, 4, 5, 6, 7].reduce((v, k) => v + energy(mix(from, to, (k + 0.5) / 8)) / 8, 0),
          led = singing.light(p.t - 0.35) > 0.4 || mean(p.t - wait, p.t) > 0.85 * mean(p.t - 4 * wait, p.t - wait);
        return [p, led ? Math.min(0.75 * beat, 0.4) : wait];
      }),
  );

  const loud = parts.filter(p => p.tier === 2);
  const made = sequence(
    analysis,
    rig,
    t => {
      const part = parts[Math.max(0, lastAt(parts, t))],
        x = levelOf(part, t),
        full = smooth((x - 0.7) / 0.2),
        wait = breaths.get(part.next),
        breath = wait ? smooth((t - (part.next.t - wait)) / (wait * 0.5)) : 0,
        // The first beats of a full part are its brightest.
        burst = part.tier === 2 ? (part.enters ? 1 : 0.6) * Math.exp(-Math.max(0, t - part.t) / (2 * bar)) : 0;
      const s = Math.max(0, lastAt(scenes, t)),
        scene = scenes[s],
        old = scenes[s - 1] ?? scene;
      const { flow, glide } = stepsAt(t + 0.05),
        since = ({ t: from }) => {
          const start = stepsAt(Math.max(0, from + 0.12)).flow;
          return { steps: glide - Math.floor(start + 0.01), flow: flow - start, turn: flow / 12 };
        },
        b = Math.max(0, lastAt(analysis.bars, t)),
        n = lastAt(kicks, t),
        kick = { n, since: n < 0 ? 9 : t - kicks[n].t },
        thump = jump(t, hits.low, 0.32 * Math.min(1.2, beat / 0.5)),
        snare = jump(t, hits.snap, 0.3),
        strength = (0.74 + 0.05 * x + 0.13 * full + 0.08 * burst) * (1 - 0.75 * breath) * (part.tier ? held(t) : 1);
      const ways = { now: since(scene), was: since(old) },
        solo = tune(t),
        air = solo?.share > 0.99 ? null : softly(t);
      const now = new Map();
      for (const [g, info] of infos) {
        const on = info.words ? worded(part, t) : there(info, x, t),
          first = info.low && on > 0 ? jump(t, info.line, 0.3) : 0,
          base = info.low ? mix(0.2, 0.26, x) : mix(0.3, info.drum ? 0.4 : 0.34, x);
        now.set(g, {
          ...info,
          on,
          swell: on > 0 ? swell(t, info.line) : null,
          hit: lag => (lag ? jump(t - lag, info.line, 0.3) : first),
          kick,
          move: scene.moves.get(g),
          before: old.moves.get(g),
          at: { x, base, ...ways.now },
          was: { x, base, ...ways.was },
        });
      }

      // The words shine with every syllable, are dim while nobody sings, and take turns for two bars out of eight.
      const sung = singing.light(t),
        said = singing.swell(t),
        inside = b - part.first;
      const wordLight = (word, count) => {
        const mine = count < 2 || inside % count === word ? 1 : 0,
          alternate = part.tier === 2 && inside % 8 >= 4 && inside % 8 < 6 ? 1 - mine : 0;
        return (
          (1 - 0.8 * alternate * smooth((t - analysis.bars[b].t) / 0.2)) *
          mix(0.3 + 0.2 * thump, 0.4 + 0.62 * said, sung)
        );
      };
      // Whoever sings is dim between two words and bright on a loud one. The strips swell along a little.
      const voiced = me =>
        me.sings ? mix(0.62, 0.2 + 0.98 * said, sung) : me.role === 'chords' ? 1 - 0.35 * sung * (1 - said) : 1;

      const tint = (scene, p, me) => {
        const { tier, nth, colors } = scene,
          [low, high] = nth % 2 ? [colors[1], colors[0]] : colors;
        if (me.words) {
          // Before and after a full part they are dark, or fading in its colours.
          if (tier < 2) return null;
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
        // A scene lays its colours in one of four ways: plain, prop by prop, in blocks that move along, or flowing over
        // from one to the other. Plain is one colour in a full part, and otherwise a few pixels of the other between.
        const laid = laidIn(scene),
          own = tier === 2 ? colors[(me.color + 2 * nth) % 3] : me.deep ? low : high,
          other = tier === 2 ? colors[(me.color + 2 * nth + 1) % 3] : me.deep ? high : low,
          { flow } = scene === old ? ways.was : ways.now,
          along = p.group.count > 4 ? (p.unit.k + p.s) / p.group.count : p.s;
        if (laid === 1) return (p.group.count > 1 ? p.unit.k : Math.floor(p.s * 4)) % 2 ? other : own;
        if (laid === 2) return Math.floor(along * 8 - flow / 4 + 64) % 2 ? other : own;
        if (laid === 3) return cross(own, other, smooth(0.5 + 0.9 * Math.cos(2 * Math.PI * (p.u * 1.3 - flow / 16))));
        return tier < 2 && p.k % 4 === 3 ? other : own;
      };

      return (p, out) => {
        const g = p.group,
          me = now.get(g);
        const share = air ? air.of(g) : 0;
        const own = solo && !g.whole ? solo.share : 0;
        if (me.on <= 0.003 && share <= 0.003 && own <= 0.003) return;
        let color = null,
          light = 0;
        if (me.on > 0.003) {
          // New colours and moves open from the middle of the house to its sides.
          const ready = smooth((t - scene.t - Math.abs(p.u - 0.5) * (scene.fade > 0.5 ? 0.7 : 0.2)) / scene.fade);
          let level;
          if (g.whole) {
            const { word, count } = me.words.get(p.unit);
            level = wordLight(word, count);
          } else {
            const same = me.move === me.before;
            level = ready > 0 || same ? me.move.run(p, t, me, me.at) : 0;
            if (ready < 1 && !same) level = mix(me.before.run(p, t, me, me.was), level, ready);
            // Everything swells with the low end, more so as the part is bigger.
            if (!me.low && !scene.race) level *= 1 - mix(0.2, 0.45, x) * (1 - (me.hits === 'low' ? thump : snare));
            level *= voiced(me);
          }
          const next = ready > 0 ? tint(scene, p, me) : null,
            last = ready < 1 ? tint(old, p, me) : null;
          color = next && last ? cross(last, next, ready) : (next ?? last ?? tint(old, p, me) ?? tint(scene, p, me));
          light = Math.min(1, me.on * strength * level * (1 - own));
        }
        for (const [over, much] of [
          [air, share * (1 - own)],
          [solo, own],
        ]) {
          if (much <= 0.003) continue;
          const { level, color: its } = over.light(p, me.band),
            more = much * strength * level;
          color = light > 0.01 ? cross(color, its, more / (more + light)) : its;
          light = Math.max(light, more);
        }
        glow(out, color, light);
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

  // The colours and the move of a group in a scene.
  const shown = (scene, g, info) => {
    const { tier, nth, colors } = scene,
      two = nth % 2 ? [colors[1], colors[0]] : colors,
      own = colors[(info.color + 2 * nth) % 3],
      other = colors[(info.color + 2 * nth + 1) % 3];
    if (info.words) return { colors, move: WORDS[wordsIn(scene)] };
    const { name: move } = scene.moves.get(g);
    if (tier === 2) return { colors: laidIn(scene) ? [own, other] : [own], move };
    return { colors: info.deep ? [two[0], two[1]] : [two[1], two[0]], move };
  };
  // What every player does when, in quarters of a second: where it plays along, with which colours and move.
  const spans = (g, info) => {
    const out = [];
    for (let t = 0; t < analysis.seconds; t += LOOK) {
      const scene = Math.max(0, lastAt(scenes, t)),
        solo = info.words ? null : tune(t),
        busy = !(solo?.share > 0.5) && plays(info, parts[Math.max(0, lastAt(parts, t))], t),
        air = busy ? null : solo?.share > 0.5 ? solo : softly(t);
      if (!busy && air !== solo && !(air?.of(g) > 0.4)) continue;
      if (!busy && !air) continue;
      const last = out.at(-1),
        k = busy ? scene : air.name;
      // Singers come and go with every line; a moment without them isn't a rest.
      if (last?.k === k && t - last.to < (info.sings ? 2 : 1)) {
        last.to = t + LOOK;
        continue;
      }
      out.push({
        k,
        from: last && t - last.to < 0.5 ? last.to : t,
        to: t + LOOK,
        ...(busy ? shown(scenes[scene], g, info) : { colors: air.colors, move: air.name }),
      });
    }
    // What is left of the soft light for a moment when a bigger part starts isn't worth telling.
    return out
      .filter(({ k, from, to }) => typeof k === 'number' || to - from > 1)
      .map(({ from, to, colors, move }) => ({ from, to: Math.min(to, analysis.seconds), colors, move }));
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
const LOOK = 0.25; // seconds
