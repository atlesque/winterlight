import test from 'node:test';
import assert from 'node:assert/strict';
import { HOOKS, EYES, S_HOOKS, LETTER_LATHS, LATH, LONG_SPAN, CIRCLE_WIRES } from '../src/hooks.js';
import { HOUSE, PROP_LAYOUT } from '../src/house.js';
import { OWN_CHANNELS } from '../src/props.js';

test('upper strips hang on gutter S-hooks, nothing drilled', () => {
  assert.ok(S_HOOKS.length > 0);
  assert.ok(S_HOOKS.every(h => h.prop === 'upper' || h.prop === 'lower'));
  assert.ok(!EYES.some(h => h.prop === 'upper' || h.prop === 'lower'));
});

test('outlines: an eye at every corner and end, plus the middle of long horizontal runs', () => {
  const windows = OWN_CHANNELS.find(c => c.prop === 'windows');
  let expected = 0;
  for (const f of windows.frames) {
    const closed = Math.hypot(...f[0].map((v, j) => v - f.at(-1)[j])) < 1e-6;
    expected += closed ? f.length - 1 : f.length;
    for (let i = 1; i < f.length; i++)
      if (Math.abs(f[i][1] - f[i - 1][1]) < 1e-6 && Math.abs(f[i][0] - f[i - 1][0]) > LONG_SPAN) expected++;
  }
  assert.equal(EYES.filter(h => h.prop === windows.id).length, expected);
});

test('letters hang on two laths no longer than the ones bought', () => {
  assert.equal(LETTER_LATHS.length, 2);
  assert.equal(
    LETTER_LATHS.reduce((n, l) => n + l.letters.length, 0),
    [...'HAPPYHOLIDAYS'].length,
  );
  for (const l of LETTER_LATHS) {
    assert.ok(l.length <= LATH.length + 1e-9);
    assert.equal(l.eyes.length, new Set(l.eyes.map(e => e[0])).size);
  }
  assert.equal(
    HOOKS.filter(h => h.prop === 'peace' && h.kind === 'adhesive').length,
    2,
    'the peace sign is on the door glass: adhesive hooks, never drilled',
  );
  assert.ok(!EYES.some(h => h.prop === 'peace'));
});

test('each circle hangs outside on a top and a bottom wire, from four eyes in the brick', () => {
  for (const id of ['wreath-left', 'wreath-right']) {
    const eyes = EYES.filter(h => h.prop === id),
      win = HOUSE.windows.find(w => Math.abs(w.x - PROP_LAYOUT.wreaths[id].x) < w.width / 2);
    assert.equal(eyes.length, 4);
    assert.equal(eyes.filter(e => e.pos[1] > win.y + win.height / 2).length, 2, 'two above the window opening');
    assert.equal(eyes.filter(e => e.pos[1] < win.y - win.height / 2).length, 2, 'two under the sill');
    assert.ok(
      eyes.every(e => e.pos[1] < PROP_LAYOUT.upper.y),
      'below the upper strip, clear of the gutter and its PVC',
    );
    assert.equal(CIRCLE_WIRES.filter(w => w.prop === id).length, 2);
  }
  assert.ok(CIRCLE_WIRES.every(w => w.length > 0.5 && w.length < 2.5));
  for (const w of CIRCLE_WIRES) {
    assert.ok(Math.abs(w.path[0][0] - w.path[1][0]) < 0.005, 'the wire hangs plumb from the eye to the bridge');
    assert.ok(Math.abs(w.path[3][0] - w.path[2][0]) < 0.005);
  }
});
