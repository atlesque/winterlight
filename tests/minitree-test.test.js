import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  TREE,
  TREE_PIXELS,
  SECTIONS,
  TEST_FRAMES,
  TEST_FPS,
  TEST_SECONDS,
  testFrame,
  renderTreeTest,
  sectionAt,
} from '../src/software/minitree-test.js';
import { decodeFseq } from '../src/software/fseq.js';
import { CONTROLLERS, TOTAL_CHANNELS } from '../src/software/plan.js';
import { OWN_CHANNELS } from '../src/props.js';

const frames = Array.from({ length: TEST_FRAMES }, (_, k) => testFrame(k));
const px = (f, i) => [...f.subarray(i * 3, i * 3 + 3)];

test('the test knows the tree as src/props.js wires it', () => {
  const tree = OWN_CHANNELS.find(c => c.id === 'minitree-1');
  assert.equal(TREE_PIXELS, tree.bulbs.length);
  // Same heights: up spoke 1, down spoke 2, ... spares last, lowest of all.
  const ys = tree.bulbs.map(b => b.pos[1]),
    levels = [...new Set(ys.filter((_, i) => !tree.bulbs[i].hidden).map(y => +y.toFixed(4)))].sort((a, b) => a - b);
  TREE.forEach((p, i) =>
    p.hidden
      ? assert.ok(ys[i] <= levels[0])
      : assert.equal(levels.indexOf(+ys[i].toFixed(4)), p.level, `pixel ${i + 1}`),
  );
});

test('one minute that starts and ends dark, so it loops without a jump', () => {
  assert.equal(
    SECTIONS.reduce((s, x) => s + x.seconds, 0),
    TEST_SECONDS,
  );
  assert.equal(TEST_FRAMES, TEST_SECONDS * TEST_FPS);
  assert.ok(frames[0].every(v => v === 0));
  assert.ok(frames.at(-1).every(v => v < 4));
});

test('every spoke pixel gets lit on its own, in data order, and in pure red, green and blue', () => {
  const pbp = SECTIONS.findIndex(s => s.name.startsWith('Pixel by pixel'));
  const seen = new Set();
  frames.forEach((f, k) => {
    if (sectionAt(k / TEST_FPS) !== pbp) return;
    const full = TREE.filter(p => px(f, p.i).every(v => v === 255)).map(p => p.i);
    assert.equal(full.length, 1, `frame ${k}`);
    seen.add(full[0]);
  });
  assert.deepEqual(
    [...seen],
    TREE.filter(p => !p.hidden).map(p => p.i),
  );
  for (const [c, want] of [
    [0, [255, 0, 0]],
    [1, [0, 255, 0]],
    [2, [0, 0, 255]],
    [3, [255, 255, 255]],
  ]) {
    const s = SECTIONS.find(x => x.name.startsWith('Red, green')),
      k = Math.round((s.start + c * 0.5 + 0.25) * TEST_FPS);
    TREE.forEach(p => assert.deepEqual(px(frames[k], p.i), p.hidden ? [0, 0, 0] : want));
  }
});

test('the two spares under the base never light', () => {
  frames.forEach((f, k) =>
    TREE.filter(p => p.hidden).forEach(p => assert.deepEqual(px(f, p.i), [0, 0, 0], `frame ${k}, pixel ${p.i + 1}`)),
  );
});

test('the brightness steps halve the PWM down to 1', () => {
  const s = SECTIONS.find(x => x.raw);
  const steps = Array.from(
    { length: 9 },
    (_, n) => frames[Math.round((s.start + n * 0.4 + 0.2) * TEST_FPS)][TREE.find(p => !p.hidden).i * 3],
  );
  assert.deepEqual(steps, [255, 128, 64, 32, 16, 8, 4, 2, 1]);
});

test('the spiral climbs one turn per level', () => {
  const s = SECTIONS.find(x => x.name === 'Spiral up: comet');
  // The brightest pixel only moves up, and visits every visible pixel.
  let last = -1;
  const order = [];
  for (let k = Math.ceil((s.start + s.fade) * TEST_FPS); k < (s.start + s.seconds) * TEST_FPS; k++) {
    const f = frames[k],
      sum = p => px(f, p.i).reduce((a, b) => a + b, 0),
      top = TREE.filter(p => !p.hidden).reduce((a, b) => (sum(b) > sum(a) ? b : a));
    if (!sum(top)) continue;
    const pos = top.level * 6 + top.spoke;
    assert.ok(pos >= last, `frame ${k}`);
    if (pos !== last) order.push(pos);
    last = pos;
  }
  assert.deepEqual(
    order,
    Array.from({ length: 48 }, (_, i) => i),
  );
});

test('the committed minitree-test.fseq is the current export, on facade port 1', () => {
  const back = decodeFseq(readFileSync(new URL('../outputs/fpp/minitree-test.fseq', import.meta.url)));
  const port1 = CONTROLLERS[0].ports.find(p => p.n === 1);
  assert.equal(port1.start, 1);
  assert.deepEqual(
    { channels: back.channels, count: back.count, stepMs: back.stepMs },
    { channels: TOTAL_CHANNELS, count: TEST_FRAMES, stepMs: 25 },
  );
  assert.equal(back.vars.mf, undefined);
  const want = renderTreeTest({ channels: TOTAL_CHANNELS, start: port1.start });
  for (let k = 0; k < TEST_FRAMES; k++) {
    const f = back.frame(k);
    if (!Buffer.from(want[k]).equals(f)) assert.fail(`frame ${k} differs: run node tools/fseq/minitree-test.mjs`);
  }
  assert.ok(
    want.every(f => f.subarray(TREE_PIXELS * 3).every(v => v === 0)),
    'nothing outside the tree lights',
  );
});

test('two chained trees: same show on both, the pixel and spoke checks run through both, spares 1–2 and 51–52 dark', () => {
  const two = Array.from({ length: TEST_FRAMES }, (_, k) => testFrame(k, { trees: 2 }));
  const own = new Set(['Pixel by pixel, in data order', 'Spoke by spoke']);
  const seen = [];
  two.forEach((f, k) => {
    for (const i of [0, 1, 50, 51]) assert.deepEqual(px(f, i), [0, 0, 0], `frame ${k}, pixel ${i + 1}`);
    const s = SECTIONS[sectionAt(k / TEST_FPS)];
    if (s.name === 'Pixel by pixel, in data order') {
      const full = [...Array(100).keys()].filter(i => px(f, i).every(v => v === 255));
      assert.equal(full.length, 1);
      if (seen.at(-1) !== full[0]) seen.push(full[0]);
    } else if (!own.has(s.name) && !own.has(SECTIONS[sectionAt(k / TEST_FPS) - 1]?.name))
      assert.deepEqual(f.subarray(150), f.subarray(0, 150), `frame ${k}`);
  });
  assert.deepEqual(
    seen,
    [...Array(100).keys()].filter(i => i % 50 >= 2),
  );
  const back = decodeFseq(readFileSync(new URL('../outputs/fpp/minitree-test-2.fseq', import.meta.url)));
  const want = renderTreeTest({ trees: 2, channels: TOTAL_CHANNELS, start: 1 });
  assert.equal(back.count, TEST_FRAMES);
  for (let k = 0; k < TEST_FRAMES; k++)
    if (!Buffer.from(want[k]).equals(back.frame(k)))
      assert.fail(`frame ${k} differs: run node tools/fseq/minitree-test.mjs --trees 2`);
});

test('a chain of twelve: every spare dark, each tree lit on its own, one pixel at a time per tree', () => {
  const n = 12,
    frames12 = Array.from({ length: TEST_FRAMES }, (_, k) => testFrame(k, { trees: n }));
  frames12.forEach((f, k) => {
    for (let t = 0; t < n; t++) for (const i of [0, 1]) assert.deepEqual(px(f, t * 50 + i), [0, 0, 0], `frame ${k}`);
  });
  const spokes = SECTIONS.find(s => s.name === 'Spoke by spoke'),
    lit = [];
  for (let k = Math.round(spokes.start * TEST_FPS); k < (spokes.start + spokes.seconds) * TEST_FPS; k++) {
    const on = [...Array(n).keys()].filter(t => frames12[k].subarray(t * 150, t * 150 + 150).some(v => v));
    assert.equal(on.length, 1, `frame ${k}`);
    if (lit.at(-1) !== on[0]) lit.push(on[0]);
  }
  assert.deepEqual(lit, [...Array(n).keys()]);
  const pbp = SECTIONS.find(s => s.name.startsWith('Pixel by pixel')),
    k = Math.round((pbp.start + 1) * TEST_FPS);
  for (let t = 0; t < n; t++)
    assert.equal([...Array(50).keys()].filter(i => px(frames12[k], t * 50 + i).every(v => v === 255)).length, 1);
});
