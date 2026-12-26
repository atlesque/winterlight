import test from 'node:test';
import assert from 'node:assert/strict';
import {HOOKS} from '../src/hooks.js';

test('hook positions follow the runbook rule', () => {
  const count = id => HOOKS.filter(h => h.prop === id).length;
  assert.equal(count('peace'), 2);
  for (const h of HOOKS.filter(h => h.prop.startsWith('letter-'))) assert.ok(h.pos.every(Number.isFinite));
  assert.equal(HOOKS.filter(h => h.prop.startsWith('letter-')).length, 2 * [...'HAPPYHOLIDAYS'].length);
  assert.ok(!HOOKS.some(h => h.prop.startsWith('wreath')), 'the circles hang indoors and need none');
  // No more than 50 cm between neighbouring eyes on the upper strip.
  const xs = HOOKS.filter(h => h.prop === 'upper').map(h => h.pos[0]).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] <= .5 + 1e-9);
});
