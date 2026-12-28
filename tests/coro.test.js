import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CORO_PROPS, CORO_SHEETS, CORO_PIECES, CORO_HOLES, SHEET, SHEET_GAP, BAND, coroPlaced } from '../src/coro.js';
import { OWN_CHANNELS } from '../src/props.js';

const byKind = k => CORO_PROPS.find(p => p.kind === k);

test('every coro prop in the model is cut, in the right number', () => {
  const count = k => OWN_CHANNELS.filter(c => c.kind === k).length;
  for (const p of CORO_PROPS) assert.equal(p.cut, count(p.kind), p.kind);
  assert.equal(
    CORO_PIECES,
    CORO_PROPS.reduce((s, p) => s + p.cut, 0),
  );
});

test('each prop carries its full pixel count: holes plus the pixels without one', () => {
  for (const p of CORO_PROPS) assert.equal(p.holes + p.hidden.length, p.pixels, p.kind);
  assert.equal(CORO_HOLES, 2 * 42 + 39 + 8 * 16 + 30);
});

test("wire is soldered in only where the string can't reach", () => {
  assert.deepEqual(
    byKind('wreath').extensions.map(e => [e.from, e.to]),
    [[14, 15]],
  );
  for (const k of ['peace', 'cane', 'star']) assert.deepEqual(byKind(k).extensions, [], k);
});

// Shortest distance between two segments (points are zero-length segments), in mm.
const toSeg = (p, a, b) => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    L = dx * dx + dy * dy,
    t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
const segDist = ([a, b], [c, d]) => Math.min(toSeg(a, c, d), toSeg(b, c, d), toSeg(c, a, b), toSeg(d, a, b));
const segments = pl => [...pl.lines.flatMap(l => l.slice(1).map((q, i) => [l[i], q])), ...pl.bulbs.map(b => [b, b])];

test('the pieces fit the sheets without touching, and the sheets bought cover them', () => {
  const placed = CORO_SHEETS.flatMap(s => s.pieces).reduce((m, p) => ((m[p.kind] = (m[p.kind] || 0) + 1), m), {});
  for (const p of CORO_PROPS) assert.equal(placed[p.kind], p.cut, p.kind);
  assert.ok(CORO_SHEETS.length <= SHEET.bought);
  CORO_SHEETS.forEach((s, si) => {
    const segs = s.pieces.map(p => segments(coroPlaced(p.at)));
    segs.forEach((a, i) => {
      const name = `sheet ${si + 1} piece ${i + 1}`;
      for (const [x, y] of a.flat())
        assert.ok(
          x >= BAND / 2 + 5 && y >= BAND / 2 + 5 && x <= SHEET.w - BAND / 2 - 5 && y <= SHEET.h - BAND / 2 - 5,
          `${name} is off the sheet`,
        );
      for (let j = i + 1; j < segs.length; j++) {
        let d = Infinity;
        for (const p of a) for (const q of segs[j]) d = Math.min(d, segDist(p, q));
        assert.ok(d - BAND >= SHEET_GAP - 2, `${name} is ${Math.round(d - BAND)} mm from piece ${j + 1}`);
      }
    });
  });
});

test('the sheet plan gives four canes hooking each way', () => {
  // Cane 1 is the template (face up, drawn unflipped); even canes are traced face up
  // (drawn as cane 1), odd ones face down (drawn flipped).
  const canes = CORO_SHEETS.flatMap(s => s.pieces).filter(p => p.kind === 'cane');
  canes.forEach((c, i) => assert.equal(c.at.flip, i > 0 && i % 2 === 0, `cane ${i + 1}`));
});

test('every template has its full size and A4 PDF', () => {
  for (const p of CORO_PROPS)
    for (const f of [`${p.file}.svg`, `${p.file}.pdf`, `${p.file}-a4.pdf`])
      assert.ok(existsSync(new URL(`../outputs/templates/${f}`, import.meta.url)), f);
});

test('the step-by-step guide cuts every piece once, and its ticks are accepted by the Worker', async () => {
  const { CUTTING_STEPS, CUTTING_TICK_IDS, CUT_PIECES } = await import('../src/guides/cutting.js');
  const { GUIDE_STEP_IDS } = await import('../src/guides/index.js');
  const { statements } = await import('../worker/index.js');
  assert.equal(new Set(CUTTING_TICK_IDS).size, CUTTING_TICK_IDS.length);
  assert.equal(new Set(GUIDE_STEP_IDS).size, GUIDE_STEP_IDS.length);
  assert.equal(CUT_PIECES.length, CORO_PIECES);
  assert.equal(CUTTING_STEPS.filter(s => s.sheet !== null).length, CORO_PIECES);
  for (const s of CUTTING_STEPS) assert.ok(s.tasks.length > 0, s.id);
  const db = { prepare: () => ({ bind: (...a) => a }) };
  assert.equal(
    statements(db, { done: Object.fromEntries(CUTTING_TICK_IDS.map(id => [id, true])) }).length,
    CUTTING_TICK_IDS.length,
  );
  assert.throws(() => statements(db, { done: { 'cut/nope/x': true } }));
});
