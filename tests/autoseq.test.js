import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { ANALYSES, MAPPINGS, makeSequence } from '../src/autoseq/index.js';
import { ROLES, readAnalysis } from '../src/autoseq/analysis.js';
import { buildRig, ownHouse } from '../src/autoseq/rig.js';
import { castRoles } from '../src/autoseq/cast.js';
import { TEST_SONG } from '../src/autoseq/test-song.js';
import {
  COMBOS,
  allRated,
  byStars,
  comboName,
  newTest,
  nextUnrated,
  restoreTest,
  results,
  resultText,
} from '../src/autoseq/blind-test.js';
import { BULBS, hash } from '../src/sequences/field.js';

const file = id => new URL(`../outputs/autoseq/${TEST_SONG.id}/${id}.json`, import.meta.url);
const DATA = Object.fromEntries(ANALYSES.map(a => [a.id, JSON.parse(readFileSync(file(a.id), 'utf8'))]));
const rig = ownHouse(),
  channels = BULBS.length * 3,
  mean = v => v.reduce((s, x) => s + x, 0) / v.length;

test('every analysis of the test song is complete, in order and says nothing about props', () => {
  for (const { id } of ANALYSES) {
    const d = DATA[id],
      a = readAnalysis(d);
    assert.equal(d.method, id);
    assert.equal(a.seconds, TEST_SONG.seconds);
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

const SECONDS = TEST_SONG.seconds,
  FPS = 20;
const light = new Map();
for (const { id } of ANALYSES)
  for (const m of MAPPINGS)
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
      light.set(`${id}/${m.id}`, mean(used));
      // The same moment always gives the same frame, however you got there.
      assert.deepEqual(s.pixels(12.3), makeSequence(DATA[id], m.id).pixels(12.3));
    });

test('no sequence is much brighter than another, so the blind test is about the light, not its level', () => {
  assert.equal(light.size, COMBOS.length);
  assert.ok(Math.max(...light.values()) / Math.min(...light.values()) < 1.2, JSON.stringify([...light]));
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
  for (const m of MAPPINGS) {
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

test('blind test: a new order each time, with all nine in it once', () => {
  assert.equal(COMBOS.length, 9);
  const orders = [1, 2, 3].map(seed => {
    let k = 0;
    return newTest('x', () => hash(seed, k++)).order;
  });
  for (const o of orders) assert.deepEqual([...o].sort(), [...COMBOS].sort());
  assert.notDeepEqual(orders[0], orders[1]);
  // Every sequence turns up in every place about as often.
  const first = Array.from({ length: 9000 }, () => newTest('x').order[0]);
  for (const c of COMBOS) assert.ok(Math.abs(first.filter(x => x === c).length - 1000) < 200, c);
});

test('blind test: rating, ranking and the result', () => {
  const t = newTest('x', () => 0.999999);
  assert.deepEqual(t.order, COMBOS);
  assert.equal(nextUnrated(t), 1);
  t.stars = [4, 2, 5, 3, 5, 1, 4, 3, 0];
  assert.equal(allRated(t), false);
  assert.equal(nextUnrated(t), 8);
  t.stars[8] = 2;
  assert.equal(nextUnrated(t), -1);
  assert.deepEqual(byStars(t).slice(0, 4), [2, 4, 0, 6]);
  t.favourite = 4;
  const r = results(t);
  assert.equal(r.favourite, 'grid/canvas');
  assert.deepEqual(
    r.ranking.slice(0, 2).map(x => x.id),
    ['grid/canvas', 'bands/director'],
  );
  assert.deepEqual(
    r.table.map(a => a.average.toFixed(2)),
    ['3.67', '3.00', '3.00'],
  );
  assert.deepEqual(
    r.mappings.map(m => m.average.toFixed(2)),
    ['3.67', '3.33', '2.67'],
  );
  const text = resultText(t, 'A song, someone', '1 January 2027');
  assert.match(text, /Favourite: Beat grid \+ One picture \(sequence 5, 5 of 5 stars\)/);
  for (const c of COMBOS) assert.ok(text.includes(comboName(c)));
});

test('blind test: a saved test comes back, anything else starts a new one', () => {
  const t = { ...newTest('x'), stage: 'rate', at: 3 };
  t.stars[0] = 5;
  assert.deepEqual(restoreTest(JSON.stringify(t), 'x'), t);
  assert.equal(restoreTest(JSON.stringify(t), 'another song'), null);
  for (const bad of [
    null,
    '{',
    '[]',
    JSON.stringify({ ...t, stars: [9] }),
    JSON.stringify({ ...t, order: t.order.slice(1) }),
    JSON.stringify({ ...t, stage: 'result' }),
    JSON.stringify({ ...t, stage: 'pick' }),
  ])
    assert.equal(restoreTest(bad, 'x'), null);
});

test('the test song is a 30 second clip with its credit', () => {
  assert.ok(statSync(new URL(`../public${TEST_SONG.audio}`, import.meta.url)).size < 1e6);
  for (const k of ['title', 'artist', 'url', 'licence', 'licenceUrl']) assert.ok(TEST_SONG[k]);
});
