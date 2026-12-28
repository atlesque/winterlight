import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUSE, PROP_LAYOUT as L } from '../src/house.js';
import { GUYS, STRAND_ANGLES, ROPE_M } from '../src/print/guys.js';

const P = HOUSE.planters,
  T = L.tree;
const inBush = (x, z) => P.tiles.some(t => Math.abs(x - t.x) < P.bush / 2 && Math.abs(z - t.z) < P.bush / 2);

test("each guy stake is in a tile's soil strip, not in its bush", () => {
  for (const g of GUYS) {
    const x = T.x + g.dx,
      z = T.z + g.dz,
      t = P.tiles[g.tile];
    assert.ok(Math.abs(x - t.x) < P.size / 2 && Math.abs(z - t.z) < P.size / 2, 'on its tile');
    assert.ok(!inBush(x, z), 'clear of the bush');
  }
});

test('no guy line passes over a bush, seen from above', () => {
  for (const g of GUYS)
    for (let k = 1; k < 100; k++) {
      const t = k / 100;
      assert.ok(!inBush(T.x + g.dx * t, T.z + g.dz * t));
    }
});

test('the guy lines are about a quarter turn apart and leave between strands', () => {
  const a = GUYS.map(g => (Math.atan2(g.dz, g.dx) * 180) / Math.PI).sort((x, y) => x - y);
  for (let i = 0; i < 4; i++) {
    const d = (a[(i + 1) % 4] - a[i] + 360) % 360;
    assert.ok(Math.abs(d - 90) < 10);
  }
  for (const x of a)
    for (const s of STRAND_ANGLES) {
      const d = Math.abs(((((x - s) % 360) + 540) % 360) - 180);
      assert.ok(d > 8, `line ${x.toFixed(1)}° clear of strand ${s.toFixed(1)}°`);
    }
});

test('the 20 m of rope covers the four lines', () => {
  assert.ok(ROPE_M <= 20);
  for (const g of GUYS) assert.ok(g.angle > 20 && g.angle < 35);
});
