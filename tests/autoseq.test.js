import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { ANALYSES, CONCERT, MAPPINGS, STAGES, LETTERS, BEATS, makeSequence } from '../src/autoseq/index.js';
import { ROLES, readAnalysis } from '../src/autoseq/analysis.js';
import { buildRig, ownHouse } from '../src/autoseq/rig.js';
import { castRoles } from '../src/autoseq/cast.js';
import { looks, swell } from '../src/autoseq/players.js';
import { THREE, TWO, palettes } from '../src/autoseq/palettes.js';
import { TOGETHER, WORDS, mixed, movesFor } from '../src/autoseq/moves.js';
import { SOFT } from '../src/autoseq/ambient.js';
import { TUNES } from '../src/autoseq/tune.js';
import { packPlan, readPlan } from '../src/autoseq/plan.js';
import { fullness } from '../src/autoseq/stage.js';
import { ROUND, SONG } from '../src/autoseq/round.js';
import {
  allRated,
  byStars,
  entriesOf,
  newTest,
  nextUnrated,
  restoreTest,
  results,
  resultText,
} from '../src/autoseq/blind-test.js';
import { BULBS, hash } from '../src/sequences/field.js';

const file = id => new URL(`../outputs/autoseq/${SONG.id}/${id}.json`, import.meta.url);
const DATA = Object.fromEntries(ANALYSES.map(a => [a.id, JSON.parse(readFileSync(file(a.id), 'utf8'))]));
const rig = ownHouse(),
  channels = BULBS.length * 3,
  mean = v => v.reduce((s, x) => s + x, 0) / v.length;

test('every analysis of the test song is complete, in order and says nothing about props', () => {
  for (const { id } of ANALYSES) {
    const d = DATA[id],
      a = readAnalysis(d);
    assert.equal(d.method, id);
    assert.equal(a.seconds, SONG.seconds);
    assert.equal(new Set(d.layers.map(l => l.role)).size, d.layers.length);
    for (const l of d.layers) {
      assert.ok(ROLES.includes(l.role));
      assert.equal(l.curve.length, d.seconds * d.rate);
      l.events.forEach(([t, length, v, h], k) => {
        assert.ok(t >= (l.events[k - 1]?.[0] ?? 0) && t < d.seconds && length > 0, `${id} ${l.role} event ${k}`);
        assert.ok(v >= 0 && v <= 1 && h >= 0 && h <= 1, `${id} ${l.role} event ${k}`);
      });
    }
    assert.equal(d.sections[0].from, 0);
    d.sections.forEach((s, k) => assert.equal(s.to, d.sections[k + 1]?.from ?? d.seconds));
    assert.doesNotMatch(JSON.stringify(d), /tree|letter|window|cane|wreath|pixel/i);
  }
  assert.throws(() => readAnalysis({ format: 'something else' }));
});

test('the analyses agree on the tempo and on where the band comes in', () => {
  for (const { id } of ANALYSES) {
    assert.ok(Math.abs(DATA[id].tempo - 88) < 2, `${id}: ${DATA[id].tempo} BPM`);
    assert.ok(
      DATA[id].sections.some(s => Math.abs(s.from - 10.98) < 0.4),
      id,
    );
  }
  for (const id of ['grid', 'instruments'])
    assert.ok(
      DATA[id].beats.some(([t, n]) => n === 1 && Math.abs(t - 10.98) < 0.03),
      `${id} starts a bar there`,
    );
});

test('our house as a rig: every visible pixel once, letters kept whole, the tree round', () => {
  assert.equal(rig.pixels.length, BULBS.filter(b => !b.hidden).length);
  assert.equal(new Set(rig.pixels.map(p => p.i)).size, rig.pixels.length);
  const group = id => rig.groups.find(g => g.id === id);
  assert.deepEqual(
    rig.groups.filter(g => g.whole).map(g => [g.id, g.count]),
    [['letters', 13]],
  );
  assert.ok(group('tree').round && group('tree').count === 16);
});

test('casting: every part of the music gets props, and the star plays with its tree', () => {
  for (const { id } of ANALYSES) {
    const analysis = readAnalysis(DATA[id]),
      parts = castRoles(analysis, rig),
      by = name => parts.get(rig.groups.find(g => g.id === name));
    assert.equal(parts.size, rig.groups.length);
    assert.deepEqual(new Set(parts.values()), new Set(analysis.layers.map(l => l.role)));
    assert.equal(by('star'), by('tree'));
  }
});

const SECONDS = SONG.seconds,
  FPS = 20;
const light = new Map();
for (const { id } of ANALYSES)
  for (const m of [...MAPPINGS, ...(id === 'bands' ? [] : [...STAGES, CONCERT])])
    test(`${id} on ${m.id}: hidden pixels dark, letters readable, no fast flashing`, () => {
      const s = makeSequence(DATA[id], m.id),
        rgb = new Float32Array(channels),
        letters = rig.groups.find(g => g.whole).units,
        level = p => Math.max(rgb[p.i * 3], rgb[p.i * 3 + 1], rgb[p.i * 3 + 2]),
        house = [],
        used = [];
      assert.equal(s.seconds, SECONDS);
      for (let k = 0; k < SECONDS * FPS; k++) {
        s.pixels(k / FPS, rgb);
        assert.ok(
          rgb.every(v => v >= 0 && v <= 1),
          `at ${k / FPS} s`,
        );
        for (const b of BULBS) if (b.hidden) assert.equal(level(b), 0);
        for (const u of letters) {
          const all = u.pixels.map(level),
            top = Math.max(...all);
          assert.ok(Math.min(...all) >= top * 0.7, `letter ${u.string} at ${k / FPS} s is half dark`);
        }
        used.push(mean(rig.pixels.map(p => level(p) ** 2.2)));
        house.push(
          mean(
            rig.pixels.map(
              p => 0.2126 * rgb[p.i * 3] ** 2.2 + 0.7152 * rgb[p.i * 3 + 1] ** 2.2 + 0.0722 * rgb[p.i * 3 + 2] ** 2.2,
            ),
          ),
        );
      }
      // A flash is a rise and a fall of the whole house by a tenth of full white (as in WCAG); at most three a second.
      const turns = [];
      let from = house[0],
        way = 0;
      house.forEach((v, k) => {
        if (way >= 0 ? v > from : v < from) from = v;
        else if (Math.abs(v - from) >= 0.1) {
          turns.push(k / FPS);
          way = v > from ? 1 : -1;
          from = v;
        }
      });
      for (const t of turns) assert.ok(turns.filter(x => x >= t && x < t + 1).length <= 6, `flashes after ${t} s`);
      if (m !== CONCERT) light.set(`${id}/${m.id}`, mean(used));
      // The same moment always gives the same frame, however you got there.
      assert.deepEqual(s.pixels(12.3), makeSequence(DATA[id], m.id).pixels(12.3));
    });

test('no sequence is much brighter than another, so the blind test is about the light, not its level', () => {
  assert.equal(light.size, 3 * MAPPINGS.length + 2 * STAGES.length);
  assert.ok(Math.max(...light.values()) / Math.min(...light.values()) < 1.2, JSON.stringify([...light]));
});

// What the lights do between two moments: how many props are used, how much light they give and
// how often one changes (a rise and a fall by a fifth of full) in a second.
function watch(sequence, from, to) {
  const units = rig.groups.flatMap(g => g.units),
    seen = units.map(() => []),
    rgb = new Float32Array(channels);
  for (let t = from; t < to; t += 0.05) {
    sequence.pixels(t, rgb);
    units.forEach((u, j) =>
      seen[j].push(mean(u.pixels.map(p => Math.max(rgb[p.i * 3], rgb[p.i * 3 + 1], rgb[p.i * 3 + 2])))),
    );
  }
  const used = seen.filter(l => Math.max(...l) >= 0.12);
  let turns = 0;
  for (const l of used) {
    let last = l[0],
      way = 0;
    for (const v of l)
      if (way >= 0 ? v > last : v < last) last = v;
      else if (Math.abs(v - last) >= 0.2) {
        turns++;
        way = v > last ? 1 : -1;
        last = v;
      }
  }
  return {
    used: used.length / units.length,
    light: mean(used.map(l => mean(l.map(v => v ** 2.2)))) * (used.length / units.length),
    changes: turns / 2 / used.length / (to - from),
  };
}

test('stage: a slow verse with few props, then every prop in the chorus, slower than round one', () => {
  const before = watch(makeSequence(DATA.grid, 'cast'), 11, 27);
  for (const id of ['grid', 'instruments'])
    for (const m of STAGES) {
      const s = makeSequence(DATA[id], m.id),
        verse = watch(s, 0, 5.2),
        chorus = watch(s, 11.5, 27),
        what = `${id} on ${m.id}: ${JSON.stringify({ verse, chorus })}`;
      assert.ok(verse.used < 0.5 && chorus.used === 1, what);
      assert.ok(chorus.light > 2 * verse.light, what);
      assert.ok(verse.changes < 0.1 && chorus.changes > 0.2 && chorus.changes < 0.7 * before.changes, what);
    }
  for (const l of LETTERS) {
    const [soft, clear] = BEATS.map(b => watch(makeSequence(DATA.grid, `${l.id}-${b.id}`), 11.5, 27).changes);
    assert.ok(clear > 1.2 * soft, `${l.id}: ${soft} and ${clear}`);
  }
});

const letters = rig.groups.find(g => g.whole).units,
  NEW = STAGES.filter(m => m.id !== 'build');

test('stage: in a loud song with a quiet intro and ending, a verse is still calmer than a chorus', () => {
  const verse = 0.76,
    chorus = 0.9,
    parts = [0.2, verse, chorus, verse, chorus, chorus, 0.1],
    lengths = [10, 45, 40, 45, 40, 40, 10];
  let at = 0;
  const sections = parts.map((energy, i) => ({ from: at, to: (at += lengths[i]), energy })),
    full = fullness(sections);
  assert.ok(full[0] < 0.2 && full[6] < 0.2, 'intro and ending are calm');
  assert.equal(full[1], full[3], 'both verses get the same light');
  assert.ok(full[1] > full[0] && full[1] < 0.55, `verse ${full[1]}`);
  for (const i of [2, 4, 5]) assert.ok(full[i] >= 0.55, `chorus ${full[i]}`);
  // As loud throughout as pop gets: one full part.
  assert.deepEqual(fullness(sections.map(s => ({ ...s, energy: 0.9 }))), [1, 1, 1, 1, 1, 1, 1]);
});

test('stage: HAPPY and HOLIDAYS are always lit, and equally bright whatever their colours are', () => {
  const words = [letters.slice(0, 5), letters.slice(5)],
    rgb = new Float32Array(channels);
  for (const m of STAGES) {
    const s = makeSequence(DATA.grid, m.id),
      seen = new Set();
    for (let t = 0.5; t < SONG.seconds; t += 0.1) {
      s.pixels(t, rgb);
      const at = `${m.id} at ${t.toFixed(1)} s`,
        level = u => mean(u.pixels.map(p => Math.max(rgb[p.i * 3], rgb[p.i * 3 + 1], rgb[p.i * 3 + 2]))),
        bright = u => mean(u.pixels.map(p => looks(rgb.slice(p.i * 3, p.i * 3 + 3)))) ** (1 / 2.2);
      for (const word of words) {
        const levels = word.map(level);
        assert.ok(Math.min(...levels) > 0.3 && Math.min(...levels) > 0.6 * Math.max(...levels), `${at}: ${levels}`);
      }
      if (m.id === 'build' || t < 12 || t > 27) continue;
      const all = letters.map(bright);
      assert.ok(Math.min(...all) > 0.8 * Math.max(...all), `${at}: ${all}`);
      seen.add(words[0].map(u => (rgb[u.pixels[0].i * 3] > rgb[u.pixels[0].i * 3 + 1] ? 1 : 0)).join(''));
    }
    // Sometimes a word has one colour, sometimes its letters differ.
    if (m.id !== 'build') assert.ok(seen.has('00000') || seen.has('11111'), m.id);
  }
});

test('stage: white is only a few single pixels', () => {
  const rgb = new Float32Array(channels);
  for (const m of NEW) {
    const s = makeSequence(DATA.grid, m.id);
    for (let t = 0; t < SONG.seconds; t += 0.1) {
      s.pixels(t, rgb);
      const white = p => Math.min(rgb[p.i * 3], rgb[p.i * 3 + 1], rgb[p.i * 3 + 2]) > 0.45,
        share = rig.pixels.filter(white).length / rig.pixels.length;
      assert.ok(share < 0.03, `${m.id} at ${t.toFixed(1)} s: ${share}`);
      assert.ok(!letters.some(u => u.pixels.some(white)), `${m.id} at ${t.toFixed(1)} s: a white letter`);
    }
  }
});

test('stage: the light comes up when the beat falls', () => {
  const beats = readAnalysis(DATA.grid).beats.map(b => b.t),
    half = (beats[1] - beats[0]) / 2,
    hits = beats.flatMap(t => [t, t + half]);
  // How fast light rises within 0.07 s of a beat or half beat, against the time in between.
  const onBeat = id => {
    const s = makeSequence(DATA.grid, id),
      rgb = new Float32Array(channels),
      units = rig.groups.flatMap(g => g.units),
      near = [],
      far = [];
    let last = null;
    for (let t = 11.5; t < 27; t += 0.02) {
      s.pixels(t, rgb);
      const now = units.map(u => mean(u.pixels.map(p => Math.max(...rgb.subarray(p.i * 3, p.i * 3 + 3)))));
      if (last)
        (hits.some(h => Math.abs(t - 0.01 - h) < 0.07) ? near : far).push(
          now.reduce((sum, v, k) => sum + Math.max(0, v - last[k]), 0),
        );
      last = now;
    }
    return mean(near) / mean(far);
  };
  const before = onBeat('build');
  for (const m of NEW) assert.ok(onBeat(m.id) > 1.5 * before, `${m.id}: ${onBeat(m.id)}, before ${before}`);
});

// A made-up song at 120 beats a minute: an intro, a verse that is the intro with singing on top, a part that leads to
// the chorus, and the chorus, all equally loud. Somebody sings every other bar of the verse.
const PARTS = [
    { from: 0, to: 16, label: 'A', energy: 0.8, level: 0.32 },
    { from: 16, to: 48, label: 'A', energy: 0.8, level: 0.32 },
    { from: 48, to: 64, label: 'B', energy: 0.8, level: 0.7 },
    { from: 64, to: 96, label: 'C', energy: 0.8, level: 1 },
    { from: 96, to: 112, label: 'A', energy: 0.8, level: 0.32 },
  ],
  sings = t => (t < 16 || t >= 96 ? 0 : t < 48 ? (t % 4 < 2 ? 1 : 0) : 1),
  LONG = 112,
  every = (step, from = 0) => Array.from({ length: Math.floor((LONG - from) / step) }, (_, k) => from + k * step),
  CURVE = f => Array.from({ length: LONG * 50 }, (_, i) => 100 * f(i / 50)),
  drum = (role, step, from) => ({
    role,
    name: role,
    weight: 1,
    events: every(step, from).map(t => [t, 0.1, 1, 0.5]),
    curve: CURVE(() => 0.5),
  }),
  WHOLE = {
    format: 'winterlight-analysis',
    version: 1,
    method: 'grid',
    source: { title: 'Made up' },
    seconds: LONG,
    rate: 50,
    tempo: 120,
    beats: every(0.5).map((t, k) => [t, (k % 4) + 1, k % 4 ? 0.5 : 1]),
    sections: PARTS,
    energy: CURVE(() => 0.8),
    layers: [
      drum('pulse', 1),
      drum('snap', 1, 0.5),
      drum('shimmer', 0.25),
      { ...drum('chords', 2), events: every(2).map((t, k) => [t, 2, 0.8, (k % 3) / 2]) },
      { ...drum('bass', 1), events: every(1).map((t, k) => [t, 0.4, 1, (k % 4) / 3]) },
      {
        ...drum('voice', 0.5),
        events: every(0.5)
          .filter(sings)
          .map((t, k) => [t, 0.5, 0.8, (k % 5) / 4]),
        curve: CURVE(sings),
      },
    ],
  },
  // The same song with nobody singing in the first half of the chorus, two bass drums in the second half, and a moment
  // in between in which everybody holds still.
  RACES = [80, 96],
  FAST = {
    ...WHOLE,
    stops: [[78, 79]],
    race: CURVE(t => (t >= RACES[0] && t < RACES[1] ? 1 : 0)),
    layers: WHOLE.layers.map(l =>
      l.role === 'pulse'
        ? {
            ...l,
            events: every(0.125).flatMap(t => (t % 1 && (t < RACES[0] || t >= RACES[1]) ? [] : [[t, 0.1, 1, 0.5]])),
          }
        : l.role === 'voice'
          ? {
              ...l,
              events: l.events.filter(([t]) => t < 64 || t >= 72),
              curve: CURVE(t => (t >= 64 && t < 72 ? 0 : sings(t))),
            }
          : l,
    ),
  };

test('concert: a verse looks like its intro with singers on top, words are for the chorus, and the chorus is far fuller than both', () => {
  const s = makeSequence(WHOLE, 'concert'),
    rgb = new Float32Array(channels),
    words = [letters.slice(0, 5), letters.slice(5)],
    others = rig.groups.filter(g => !g.whole),
    level = p => Math.max(rgb[p.i * 3], rgb[p.i * 3 + 1], rgb[p.i * 3 + 2]),
    look = (from, to) => {
      const light = [],
        lit = new Set(),
        shown = [];
      for (let t = from; t < to; t += 0.1) {
        s.pixels(t, rgb);
        light.push(mean(rig.pixels.map(p => level(p) ** 2.2)));
        for (const g of others) if (mean(g.pixels.map(level)) > 0.1) lit.add(g.id);
        shown.push(words.map(w => mean(w.map(u => mean(u.pixels.map(level))))));
      }
      return { light: mean(light), lit, shown };
    },
    intro = look(4, 15.5),
    verse = look(18, 47),
    early = look(49.5, 52),
    late = look(60, 62.5),
    chorus = look(64.2, 95),
    after = look(98, 111);
  const plays = castRoles(readAnalysis(WHOLE), rig),
    singers = others.filter(g => plays.get(g) === 'voice').map(g => g.id);
  assert.ok(
    [...intro.lit].every(id => verse.lit.has(id)),
    'the same props',
  );
  const more = [...verse.lit].filter(id => !intro.lit.has(id));
  assert.ok(more.length > 0 && more.every(id => singers.includes(id)), `and ones that sing: ${more}`);
  assert.ok(verse.lit.size < others.length && chorus.lit.size === others.length);
  assert.ok(
    chorus.light > 2.5 * verse.light && chorus.light > 3.5 * intro.light,
    `chorus ${chorus.light}, verse ${verse.light}, intro ${intro.light}`,
  );
  assert.ok(late.light > 1.2 * early.light && late.light < chorus.light, `${early.light}, ${late.light}`);
  // The words are for the chorus only, however much somebody sings before it. There both are lit most of the time.
  for (const part of [intro, verse, early, late, after]) assert.ok(part.shown.every(w => Math.max(...w) < 0.01));
  const both = chorus.shown.filter(w => Math.min(...w) > 0.3).length / chorus.shown.length;
  assert.ok(both > 0.6 && both < 0.95, `both words ${both} of the chorus`);
});

test('concert: the outlines jump on every bass note, and the house is dark just before the chorus', () => {
  const s = makeSequence(WHOLE, 'concert'),
    rgb = new Float32Array(channels),
    windows = rig.groups.find(g => castRoles(readAnalysis(WHOLE), rig).get(g) === 'bass'),
    light = (t, pixels = windows.pixels) => {
      s.pixels(t, rgb);
      return mean(pixels.map(p => Math.max(...rgb.subarray(p.i * 3, p.i * 3 + 3)) ** 2.2));
    };
  for (const from of [8, 20, 80])
    for (let t = from; t < from + 8; t++) {
      const hit = light(t + 0.02);
      assert.ok(hit > 2 * light(t - 0.1) && hit > 0.05, `note at ${t} s: ${light(t - 0.1)} to ${hit}`);
    }
  assert.ok(light(63.8, rig.pixels) < 0.1 * light(64.1, rig.pixels));
});

test('concert: a part that comes back has its colours back, and parts beside each other differ', () => {
  const parts = [...'ABBCDDEFEFGGB'].map((label, i) => ({
      label,
      x: { A: 0, B: 0.6, C: 0, D: 0.05, E: 0.6, F: 0.5, G: 1 }[label],
      t: i * 20,
      end: (i + 1) * 20,
    })),
    given = palettes(parts, 0.8);
  assert.equal(given.size, 7);
  assert.equal(new Set([...given.values()].map(p => p.name)).size, 7, 'seven parts, seven looks');
  assert.ok(THREE.some(p => p.name === given.get('G').name));
  for (const label of 'ABCDEF') assert.ok(TWO.some(p => p.name === given.get(label).name));
  // More parts than there are colours still gives each of them some.
  assert.equal(
    palettes(
      [...'ABCDEFGHIJK'].map((label, i) => ({ label, x: 0.3, t: i, end: i + 1 })),
      0.8,
    ).size,
    11,
  );
});

test('concert: red never comes with green or yellow, and songs get different colours', () => {
  const hue = ([r, g, b]) => {
    const most = Math.max(r, g, b),
      size = most - Math.min(r, g, b),
      h = most === r ? (g - b) / size : most === g ? 2 + (b - r) / size : 4 + (r - g) / size;
    return (60 * h + 360) % 360;
  };
  for (const { name, colors } of [...TWO, ...THREE]) {
    const hues = colors.map(hue),
      some = (from, to) => hues.some(h => h >= from && h < to);
    // Between 35 and 95 degrees it is yellow, from there to 165 green.
    if (some(0, 20) || some(345, 360)) assert.ok(!some(35, 165), `${name}: ${hues.map(Math.round)}`);
    if (some(95, 165)) assert.ok(!some(20, 95), `${name}: ${hues.map(Math.round)}`);
    // Two of them side by side don't add up to white.
    for (const a of colors)
      for (const b of colors) {
        const sum = a.map((v, k) => v ** 2.2 + b[k] ** 2.2);
        assert.ok(Math.min(...sum) < 0.3 * Math.max(...sum), `${name}: ${sum}`);
      }
  }
  const song = seconds =>
      palettes(
        [
          { label: 'A', x: 0, t: 0, end: 60 },
          { label: 'B', x: 1, t: 60, end: seconds },
        ],
        0.8,
      ),
    songs = Array.from({ length: 60 }, (_, k) => song(180 + 3.7 * k)),
    big = songs.map(s => s.get('B').name);
  assert.equal(new Set(big).size, THREE.length);
  for (const { name } of THREE) assert.ok(big.filter(n => n === name).length < 0.35 * big.length, name);
  assert.deepEqual(song(200).get('B'), song(200).get('B'));
  // The calm part is blue, and something else beside a blue chorus.
  songs.forEach((s, k) =>
    assert.equal(s.get('A').name === 'Ice', !['Aurora', 'Frost', 'Ocean'].includes(big[k]), big[k]),
  );
});

test('concert: every move stays between dark and full, and moves', () => {
  const plays = castRoles(readAnalysis(WHOLE), rig),
    line = Array.from({ length: 9 }, (_, i) => ({ t: i, tier: 1, v: 1, h: (i % 3) / 2, i })),
    seen = new Set();
  for (const g of rig.groups.filter(g => !g.whole)) {
    const { own, race } = movesFor(g, plays.get(g)),
      moves = [...own, ...race];
    assert.ok(own.length >= 15 && race.length >= 7);
    assert.equal(new Set(moves.map(m => m.name)).size, moves.length);
    for (const move of moves) {
      seen.add(move.name);
      const values = [];
      for (let t = 0; t < 8; t += 0.125) {
        const kick = { n: Math.floor(t * 8), since: (t % 0.125) + 0.01 },
          me = { line, swell: swell(t, line), hit: lag => Math.exp(-3 * ((t + 1 - lag) % 1)), kick },
          c = { x: 0.6, base: 0.1, turn: t / 8, steps: 2 * t, flow: 2 * t };
        for (const p of g.pixels) values.push(move.run(p, t, me, c));
      }
      const least = Math.min(...values),
        most = Math.max(...values);
      assert.ok(least >= 0 && most <= 1.001 && most - least > 0.3, `${g.title}, ${move.name}: ${least} to ${most}`);
    }
  }
  assert.ok(seen.size > 100, `${seen.size} moves`);
  // The ones for the whole house: never all of it dark, and never still.
  for (const move of TOGETHER) {
    const me = { swell: { on: 1 } },
      shown = Array.from({ length: 32 }, (_, k) =>
        rig.pixels.map(p => move.run(p, 0, me, { x: 1, base: 0.3, steps: k / 2, flow: k / 2 })),
      );
    assert.ok(
      shown.every(v => Math.min(...v) >= 0 && Math.max(...v) <= 1.001 && mean(v) > 0.33),
      move.name,
    );
    for (const k of [4, 9, 18])
      assert.ok(mean(shown[k].map((v, i) => Math.abs(v - shown[k + 2][i]))) > 0.05, `${move.name} moves`);
  }
});

test('concert: a new part is there within a third of a second, and a moment of silence is dark', () => {
  const s = makeSequence(FAST, 'concert'),
    rgb = new Float32Array(channels),
    house = t => {
      s.pixels(t, rgb);
      return mean([...rgb].map(v => v ** 2.2));
    },
    at = (...times) => mean(times.map(house));
  // From the breath before the chorus to all of it, and out of it into the verse.
  assert.ok(at(64.05, 64.1, 64.2) > 0.7 * at(65, 66, 67) && at(63.85, 63.9) < 0.3 * at(65, 66, 67));
  assert.ok(at(96.4, 96.5) < 0.5 * at(93, 94, 95), `${at(96.4, 96.5)} after ${at(93, 94, 95)}`);
  assert.ok(at(78.3, 78.6, 78.9) < 0.1 * at(77, 77.5) && at(79.05, 79.1) > 0.5 * at(77, 77.5));
});

test('concert: the words follow every syllable of a chorus, and step back when nobody sings', () => {
  const s = makeSequence(FAST, 'concert'),
    rgb = new Float32Array(channels),
    words = t => {
      s.pixels(t, rgb);
      // As bright as it looks, whatever its colour is.
      return mean(letters.flatMap(u => u.pixels.map(p => looks([...rgb.subarray(p.i * 3, p.i * 3 + 3)]) ** (1 / 2.2))));
    },
    from = (a, b, offset) => mean(every(0.5).flatMap(t => (t >= a && t < b ? [words(t + offset)] : [])));
  assert.ok(from(72.5, 76, 0.02) > 1.15 * from(72.5, 76, -0.1), `${from(72.5, 76, 0.02)}, ${from(72.5, 76, -0.1)}`);
  assert.ok(from(66, 71, 0) < 0.65 * from(73, 77, 0), `${from(66, 71, 0)} and ${from(73, 77, 0)}`);
  assert.ok(from(66, 71, 0) > 0.2, 'readable all the same');
});

test('concert: racing drums make the lights race, without the house flashing', () => {
  const s = makeSequence(FAST, 'concert'),
    rgb = new Float32Array(channels),
    others = rig.groups.filter(g => !g.whole).flatMap(g => g.units),
    // How often a prop turns from lighter to darker or back, a second, and the same for the whole house.
    turns = values => {
      let from = values[0],
        way = 0,
        n = 0;
      for (const v of values)
        if (way >= 0 ? v > from : v < from) from = v;
        else if (Math.abs(v - from) > 0.1) {
          way = v > from ? 1 : -1;
          from = v;
          n++;
        }
      return n;
    },
    look = (from, to) => {
      const rows = [];
      for (let t = from; t < to; t += 0.025) {
        s.pixels(t, rgb);
        rows.push(others.map(u => mean(u.pixels.map(p => Math.max(...rgb.subarray(p.i * 3, p.i * 3 + 3)) ** 2.2))));
      }
      return {
        units: mean(others.map((_, k) => turns(rows.map(r => r[k])))) / (to - from),
        house: turns(rows.map(mean)) / 2 / (to - from),
      };
    },
    [usual, fast] = [look(66, 77), look(81, 95)];
  assert.ok(fast.units > 1.4 * usual.units, `${fast.units} against ${usual.units}`);
  assert.ok(fast.house <= 3 && usual.house <= 3, `${fast.house} and ${usual.house}`);
});

test('concert: every way to colour the words uses all colours, and never leaves them still', () => {
  const g = rig.groups.find(g => g.whole),
    row = { bar: 4, count: g.count, half: (g.count - 1) / 2 },
    word = k => (k < 5 ? 0 : 1);
  assert.ok(WORDS.length >= 10);
  for (const { name, color } of WORDS) {
    const shown = Array.from({ length: 64 }, (_, n) =>
      g.units.map((_, k) => {
        const c = color(n, k, word(k), row);
        assert.ok(Number.isInteger(c), `${name}: ${c}`);
        return ((c % 3) + 3) % 3;
      }),
    );
    assert.equal(new Set(shown.flat()).size, 3, name);
    for (let n = 0; n + 16 < 64; n++) assert.notDeepEqual(new Set(shown.slice(n, n + 17).map(String)).size, 1, name);
  }
});

test('concert: songs differ in their moves, and a song keeps its own', () => {
  const list = Array.from({ length: 15 }, (_, k) => k),
    order = mixed(list, 2245, 1);
  assert.deepEqual(
    [...order].sort((a, b) => a - b),
    list,
  );
  assert.equal(order[0], 0);
  assert.deepEqual(mixed(list, 2245, 1), order);
  assert.notDeepEqual(mixed(list, 2246, 1), order);
  const names = song =>
      makeSequence(song, 'concert')
        .plan()
        .players.map(p => p.spans.map(s => s.move)),
    longer = { ...WHOLE, sections: PARTS.map((p, i) => (i === PARTS.length - 1 ? { ...p, to: p.to + 1 } : p)) };
  assert.deepEqual(names(WHOLE), names(WHOLE));
  assert.notDeepEqual(names(WHOLE), names(longer));
});

test('concert: every way to play a tune shows each note, and each in another place', () => {
  const pixels = rig.pixels.filter(p => !p.group.whole),
    order = new Map(
      rig.groups
        .filter(g => !g.whole)
        .flatMap(g => g.units)
        .map((u, k) => [u, k]),
    );
  assert.ok(TUNES.length >= 10);
  for (const { name, light } of TUNES) {
    const look = (h, i) => pixels.map(p => light(p, { h, i, age: 0.1 }, order)),
      notes = [0.05, 0.3, 0.5, 0.7, 0.95].map((h, i) => look(h, i));
    for (const note of notes) {
      assert.ok(Math.min(...note) >= 0 && Math.max(...note) <= 1, name);
      assert.ok(note.filter(v => v > 0.4).length > 0.01 * pixels.length, `${name} shows every note`);
    }
    assert.ok(mean(notes[0].map((v, k) => Math.abs(v - notes[3][k]))) > 0.05, name);
  }
});

test('concert: the lights keep changing their moves', () => {
  const { players } = makeSequence(FAST, 'concert').plan(),
    names = new Set(players.flatMap(p => p.spans.map(s => s.move)));
  assert.ok(names.size > 35, `${names.size} moves`);
  assert.ok([...names].some(n => n.startsWith('House:')));
  for (const { name, spans } of players)
    spans.forEach((s, k) => {
      const last = spans[k - 1];
      if (last?.to === s.from && s.to - s.from > 3) assert.notEqual(s.move, last.move, `${name} at ${s.from} s`);
    });
});

test('concert: whoever sings is bright on every syllable and dim between them, in a verse and in a chorus', () => {
  // One syllable a second, half a second long.
  const loud = t => (t >= 16 && t < 96 && t % 1 < 0.5 ? 1 : 0),
    song = {
      ...WHOLE,
      singing: CURVE(loud),
      layers: WHOLE.layers.map(l =>
        l.role === 'voice'
          ? {
              ...l,
              events: every(1)
                .filter(loud)
                .map(t => [t, 0.5, 0.8, 0.5]),
              curve: CURVE(t => (t >= 16 && t < 96 ? 1 : 0)),
            }
          : l,
      ),
    },
    s = makeSequence(song, 'concert'),
    rgb = new Float32Array(channels),
    roles = castRoles(readAnalysis(song), rig),
    bright = (g, t) => {
      s.pixels(t, rgb);
      return mean(g.pixels.map(p => Math.max(...rgb.subarray(p.i * 3, p.i * 3 + 3))));
    },
    at = (g, from, offset) => mean(Array.from({ length: 12 }, (_, k) => bright(g, from + k + offset))),
    singers = rig.groups.filter(g => !g.whole && ['voice', 'lead'].includes(roles.get(g)));
  assert.ok(singers.length > 1);
  for (const g of singers)
    assert.ok(at(g, 70, 0.12) > 1.6 * at(g, 70, 0.9), `${g.title}: ${at(g, 70, 0.12)}, ${at(g, 70, 0.9)}`);
  const first = singers.find(g => at(g, 20, 0.12) > 0.1);
  assert.ok(first && at(first, 20, 0.12) > 1.6 * at(first, 20, 0.9), 'also in the verse');
});

test('concert: the house goes dark for two beats before a chorus, but not where the song goes straight on into it', () => {
  const ends = { ...WHOLE.layers.find(l => l.role === 'voice') },
    // Nobody sings in the last bar before the chorus, and the band gets quieter.
    pause = {
      ...WHOLE,
      energy: CURVE(t => (t >= 62.8 && t < 64 ? 0.3 : 0.8)),
      layers: WHOLE.layers.map(l =>
        l.role === 'voice'
          ? {
              ...ends,
              events: ends.events.filter(([t]) => t < 61 || t >= 64),
              curve: CURVE(t => (t >= 61 && t < 64 ? 0 : sings(t))),
            }
          : l,
      ),
    },
    rgb = new Float32Array(channels),
    house = (data, ...times) => {
      const s = makeSequence(data, 'concert');
      return mean(
        times.map(t => {
          s.pixels(t, rgb);
          return mean([...rgb].map(v => v ** 2.2));
        }),
      );
    };
  assert.ok(house(pause, 63.5, 63.6) < 0.2 * house(pause, 62.5, 62.6), 'dark in a pause');
  assert.ok(house(WHOLE, 63.5, 63.6) > 0.7 * house(WHOLE, 62.5, 62.6), 'the singing leads into the chorus');
});

test('concert: a tune without a band is played by the whole house, note by note', () => {
  // For 24 seconds only a tune, two notes a second up and down, and then the song as it was.
  const UNTIL = 24,
    tune = every(0.5).map((t, k) => [t, 0.5, 0.9, [0, 2, 4, 6, 5, 3, 1][k % 7] / 6]),
    song = {
      ...WHOLE,
      sections: [{ from: 0, to: UNTIL, label: 'A', energy: 0.4, level: 0, alone: true }, ...PARTS.slice(1)].map(
        (p, i) => (i === 1 ? { ...p, from: UNTIL, label: 'D' } : p),
      ),
      layers: [
        ...WHOLE.layers.map(l => ({ ...l, events: l.events.filter(([t]) => t >= UNTIL) })),
        { role: 'lead', name: 'Tune', weight: 1, events: tune, curve: CURVE(() => 0.6) },
      ],
    },
    s = makeSequence(song, 'concert'),
    rgb = new Float32Array(channels),
    pixels = rig.pixels.filter(p => !p.group.whole),
    look = t => {
      s.pixels(t, rgb);
      return pixels.map(p => Math.max(...rgb.subarray(p.i * 3, p.i * 3 + 3)) ** 2.2);
    },
    differ = (a, b) => mean(a.map((v, i) => Math.abs(v - b[i])));
  // The light changes with every note, and hardly in the middle of one.
  for (let t = 2; t < UNTIL - 1; t += 0.5) {
    const note = differ(look(t - 0.06), look(t + 0.06)),
      held = differ(look(t + 0.3), look(t + 0.42));
    assert.ok(note > 2.5 * held && note > 0.02, `note at ${t} s: ${note}, ${held}`);
  }
  // In the first scene a higher note is further to the right.
  const middle = t => {
      const light = look(t);
      return light.reduce((v, x, i) => v + x * pixels[i].u, 0) / light.reduce((v, x) => v + x, 0);
    },
    places = tune.slice(1, 15).map(([t, , , h]) => ({ h, u: middle(t + 0.15) }));
  for (const a of places) for (const b of places) if (a.h > b.h + 0.3) assert.ok(a.u > b.u, JSON.stringify([a, b]));
  // The words stay dark, and the timeline names the moves.
  assert.ok(letters.every(u => u.pixels.every(p => Math.max(...rgb.subarray(p.i * 3, p.i * 3 + 3)) < 0.01)));
  const names = new Set(TUNES.map(m => m.name)),
    { players } = s.plan();
  players.forEach(({ name, spans }, k) => {
    const early = spans.filter(p => p.from < UNTIL - 1);
    assert.ok(rig.groups[k].whole ? !early.length : early.length && early.every(p => names.has(p.move)), name);
  });
  assert.ok(!players.some(p => p.spans.some(q => q.from > UNTIL && names.has(q.move))));
});

test('concert: soft music without players gets slow light of its own', () => {
  // 40 seconds in which nobody plays, then the part that leads to the chorus, and the chorus.
  const FROM = 40,
    quiet = {
      ...WHOLE,
      sections: [
        { from: 0, to: FROM, label: 'A', energy: 0.3, level: 0 },
        { from: FROM, to: 64, label: 'B', energy: 0.8, level: 0.7 },
        { from: 64, to: LONG, label: 'C', energy: 0.8, level: 1 },
      ],
      layers: WHOLE.layers.map(l => ({
        ...l,
        events: l.events.filter(([t]) => t >= FROM),
        curve: l.role === 'voice' ? CURVE(t => (t < 64 ? 0 : 1)) : l.curve,
      })),
    },
    swells = k => CURVE(t => 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / (7 + 2 * k))),
    air = {
      low: swells(0),
      mid: swells(1),
      high: swells(2),
      soft: CURVE(t => (t < FROM ? 1 : 0)),
      events: every(4, 2).map((t, k) => [t, 0.9, (k % 3) / 2]),
    },
    before = makeSequence(quiet, 'concert'),
    s = makeSequence({ ...quiet, air }, 'concert'),
    rgb = new Float32Array(channels),
    other = new Float32Array(channels),
    level = p => Math.max(rgb[p.i * 3], rgb[p.i * 3 + 1], rgb[p.i * 3 + 2]),
    light = (sequence, from, to) => {
      const all = [];
      for (let t = from; t < to; t += 0.25) {
        sequence.pixels(t, rgb);
        all.push(mean(rig.pixels.map(p => level(p) ** 2.2)));
      }
      return { mean: mean(all), least: Math.min(...all) };
    },
    lit = t => {
      s.pixels(t, rgb);
      return rig.groups.filter(g => mean(g.pixels.map(level)) > 0.05).length;
    };
  // It used to be dark. Now there is light from the first seconds, and never the light of a chorus.
  assert.ok(light(before, 2, 38).mean < 0.001);
  const opening = light(s, 3, 38),
    chorus = light(s, 66, 94);
  assert.ok(opening.least > 0.004 && chorus.mean > 2.5 * opening.mean, `${JSON.stringify(opening)}, ${chorus.mean}`);
  // One prop after the other joins.
  assert.ok(lit(3) >= 2 && lit(3) < 0.5 * rig.groups.length && lit(37) > 1.5 * lit(3), `${lit(3)} to ${lit(37)}`);
  // Nothing in it is quick, and the words stay dark.
  let last = null;
  for (let t = 1; t < 38; t += 0.1) {
    s.pixels(t, rgb);
    const now = rig.groups.map(g => mean(g.pixels.map(level)));
    if (last) now.forEach((v, k) => assert.ok(Math.abs(v - last[k]) < 0.14, `${rig.groups[k].title} at ${t} s`));
    last = now;
    assert.ok(
      letters.every(u => u.pixels.every(p => level(p) < 0.01)),
      `the words at ${t} s`,
    );
  }
  // Where everybody plays nothing changes.
  for (let t = 66; t < 94; t += 1.7) {
    s.pixels(t, rgb);
    before.pixels(t, other);
    assert.deepEqual(rgb, other);
  }
  const { players } = s.plan(),
    soft = new Set(SOFT.map(m => m.name)),
    names = from => new Set(players.flatMap(p => p.spans.filter(q => q.from >= from).map(q => q.move)));
  assert.ok(players.flatMap(p => p.spans.filter(q => q.to <= FROM)).every(q => soft.has(q.move)));
  assert.ok([...names(0)].filter(n => soft.has(n)).length >= 2);
  assert.ok(![...names(64)].some(n => soft.has(n)));
});

test('concert: the plan says what the lights do, also after a trip through a file', () => {
  const s = makeSequence(WHOLE, 'concert'),
    plan = s.plan(),
    rgb = new Float32Array(channels);
  assert.deepEqual(
    plan.parts.map(p => [p.from, p.to, p.label]),
    PARTS.map(p => [p.from, p.to, p.label]),
  );
  assert.deepEqual(plan.parts[0].colors, plan.parts[4].colors);
  for (const [a, b] of [
    [0, 2],
    [2, 3],
    [0, 3],
  ])
    assert.notDeepEqual(plan.parts[a].colors, plan.parts[b].colors);
  assert.equal(plan.players.length, rig.groups.length);
  plan.players.forEach(({ name, spans }, k) => {
    const pixels = rig.groups[k].pixels;
    assert.equal(name, rig.groups[k].title);
    spans.forEach((span, i) => {
      assert.ok(span.to > span.from && span.from >= (spans[i - 1]?.to ?? 0) && span.to <= LONG && span.move);
      if (span.to - span.from < 4) return;
      // In the middle of a span the prop has light, in the colours of the span.
      const sum = [0, 0, 0];
      for (let t = span.from + 1.5; t < span.to - 1.5; t += 0.1) {
        s.pixels(t, rgb);
        for (const p of pixels) for (let c = 0; c < 3; c++) sum[c] += rgb[p.i * 3 + c] ** 2.2;
      }
      const top = Math.max(...sum);
      assert.ok(top > 0, `${name} at ${span.from} s`);
      const strongest = sum.indexOf(top);
      assert.ok(
        span.colors.some(c => c[strongest] > 0.6),
        `${name} from ${span.from} to ${span.to} s: ${sum.map(v => (v / top).toFixed(2))}`,
      );
    });
  });
  // The words only have something to do in the chorus.
  const words = plan.players[rig.groups.findIndex(g => g.whole)];
  assert.ok(words.spans.every(p => p.from >= 63.5 && p.to <= 96.5) && words.spans.length > 1);

  const back = readPlan(packPlan(plan)),
    near = (a, b) => a.length === b.length && a.every((v, k) => v.every((x, c) => Math.abs(x - b[k][c]) < 0.003));
  assert.equal(back.seconds, plan.seconds);
  back.parts.forEach((p, i) => {
    const { colors, ...rest } = plan.parts[i];
    assert.ok(near(p.colors, colors));
    assert.deepEqual({ ...p, colors: 0 }, { ...rest, colors: 0 });
  });
  back.players.forEach(({ name, plays, spans }, i) => {
    const was = plan.players[i];
    assert.deepEqual([name, plays, spans.length], [was.name, was.plays, was.spans.length]);
    spans.forEach((p, k) => {
      const q = was.spans[k];
      assert.deepEqual([p.from, p.to, p.move], [q.from, q.to, q.move]);
      assert.ok(near(p.colors, q.colors));
    });
  });
  for (const text of ['', undefined, 'no plan', "{'v':2}", "{'v':1}"]) assert.equal(readPlan(text), null);
});

test('the same analysis plays on other props', () => {
  const line = (id, group, n, at) => ({
    id,
    group,
    name: group,
    pixels: Array.from({ length: n }, (_, k) => ({ ...at(k), i: 0 })),
  });
  const strings = [
    line('roof', 'roof', 60, k => ({ x: k * 0.05, y: 3, z: 0 })),
    ...[0, 1, 2].map(j => line(`pole${j}`, 'poles', 20, k => ({ x: j * 1.5, y: k * 0.06, z: 2 }))),
    line('ball', 'ball', 12, k => ({ x: 1.5 + 0.2 * Math.cos(k / 2), y: 2 + 0.2 * Math.sin(k / 2), z: 1 })),
  ];
  let i = 0;
  for (const s of strings) for (const p of s.pixels) p.i = i++;
  const other = buildRig(strings, i);
  for (const m of [...MAPPINGS, ...STAGES]) {
    const s = makeSequence(DATA.instruments, m.id, other),
      frames = Array.from({ length: 60 }, (_, k) => s.pixels(k / 2));
    assert.equal(frames[0].length, i * 3);
    for (const g of other.groups)
      assert.ok(
        frames.some(f => g.pixels.some(p => f[p.i * 3] > 0.2)),
        `${m.id} uses the ${g.id}`,
      );
  }
});

const items = (...names) => names.map(name => ({ id: name.toLowerCase(), name, about: `About ${name}` })),
  round = {
    id: 'x',
    name: 'round 9',
    song: { title: 'A song', artist: 'someone' },
    rows: { name: 'style', items: items('One', 'Two', 'Three') },
    columns: { name: 'speed', items: items('Slow', 'Fast') },
    extras: items('Old'),
    make: (data, row, column) => [data, row.id, column.id],
  },
  ids = entriesOf(round).map(e => e.id);

test('blind test: every row with every column and the extras, in a new order each time', () => {
  assert.deepEqual(ids, ['one/slow', 'one/fast', 'two/slow', 'two/fast', 'three/slow', 'three/fast', 'old']);
  assert.deepEqual(entriesOf(round)[3].make('song'), ['song', 'two', 'fast']);
  const orders = [1, 2, 3].map(seed => {
    let k = 0;
    return newTest(round, () => hash(seed, k++)).order;
  });
  for (const o of orders) assert.deepEqual([...o].sort(), [...ids].sort());
  assert.notDeepEqual(orders[0], orders[1]);
  // Every sequence turns up in every place about as often.
  const first = Array.from({ length: 7000 }, () => newTest(round).order[0]);
  for (const id of ids) assert.ok(Math.abs(first.filter(x => x === id).length - 1000) < 200, id);
});

test('blind test: rating, ranking and the result', () => {
  const t = newTest(round, () => 0.999999);
  assert.deepEqual(t.order, ids);
  assert.equal(nextUnrated(t), 1);
  t.stars = [4, 2, 5, 3, 5, 1, 0];
  assert.equal(allRated(t), false);
  assert.equal(nextUnrated(t), 6);
  t.stars[6] = 2;
  assert.equal(nextUnrated(t), -1);
  assert.deepEqual(byStars(t).slice(0, 4), [2, 4, 0, 3]);
  t.favourite = 4;
  const r = results(t, round);
  assert.equal(r.favourite.name, 'Three + Slow');
  assert.deepEqual(r.favourite.about, ['About Three', 'About Slow']);
  assert.deepEqual(
    r.ranking.slice(0, 2).map(x => x.id),
    ['three/slow', 'two/slow'],
  );
  assert.deepEqual(
    r.rows.map(x => x.average.toFixed(2)),
    ['3.00', '4.00', '3.00'],
  );
  assert.deepEqual(
    r.columns.map(x => x.average.toFixed(2)),
    ['4.67', '2.00'],
  );
  assert.deepEqual(
    r.extras.map(x => [x.name, x.stars, x.place]),
    [['Old', 2, 6]],
  );
  const text = resultText(t, round, '1 January 2027');
  assert.match(text, /blind test, round 9, 1 January 2027\nSong: A song, someone/);
  assert.match(text, /Favourite: Three \+ Slow \(sequence 5, 5 of 5 stars\)/);
  for (const e of entriesOf(round)) assert.ok(text.includes(`  ${e.name} (sequence`));
});

test('blind test: a saved test comes back, anything else starts a new one', () => {
  const t = { ...newTest(round), stage: 'rate', at: 3 };
  t.stars[0] = 5;
  assert.deepEqual(restoreTest(JSON.stringify(t), round), t);
  assert.equal(restoreTest(JSON.stringify(t), { ...round, id: 'another' }), null);
  for (const bad of [
    null,
    '{',
    '[]',
    JSON.stringify({ ...t, stars: [9] }),
    JSON.stringify({ ...t, order: t.order.slice(1) }),
    JSON.stringify({ ...t, stage: 'result' }),
    JSON.stringify({ ...t, stage: 'pick' }),
  ])
    assert.equal(restoreTest(bad, round), null);
});

test('the round on the blind test page: its sequences differ from each other', () => {
  const entries = entriesOf(ROUND),
    data = Object.fromEntries(ROUND.analyses.map(id => [id, DATA[id]]));
  assert.equal(new Set(entries.map(e => e.name)).size, entries.length);
  const shows = entries.map(e => {
    const made = e.make(data);
    return [6.5, 12.4, 17.9, 24.1].flatMap(t => [...made.pixels(t)]);
  });
  shows.forEach((a, i) =>
    shows.slice(i + 1).forEach((b, j) => {
      const far = mean(a.map((v, k) => Math.abs(v - b[k])));
      assert.ok(far > 0.01, `${entries[i].name} and ${entries[i + 1 + j].name}: ${far}`);
    }),
  );
});

test('the test song is a 30 second clip with its credit', () => {
  assert.ok(statSync(new URL(`../public${SONG.audio}`, import.meta.url)).size < 1e6);
  for (const k of ['title', 'artist', 'url', 'licence', 'licenceUrl']) assert.ok(SONG[k]);
});
