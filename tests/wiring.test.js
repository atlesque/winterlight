import test from 'node:test';
import assert from 'node:assert/strict';
import { estimate, ALL } from '../src/costs/estimate.js';
import { PSU_WATTS, PSU_LOAD, PORT_PIXELS, PORTS_PER_CONTROLLER } from '../src/costs/catalog.js';
import { WIRING } from '../src/wiring/plan.js';
import { INJECT, RUN, RUN_SLACK } from '../src/wiring/boxes.js';

const e = estimate(ALL);
test('the wiring plan wires every prop of the cost model once', () => {
  const wired = WIRING.zones.flatMap(z => z.ports.flatMap(p => p.props.map(x => x.id)));
  assert.deepEqual([...wired].sort(), [...ALL].sort());
  assert.equal(
    WIRING.zones.reduce((s, z) => s + z.pixels, 0),
    e.pixels,
  );
});
test('ports, power supplies and injections match the cost model', () => {
  for (const z of WIRING.zones) {
    const m = e.zones[z.id];
    assert.equal(z.ports.length, m.ports, z.id);
    assert.ok(z.ports.length <= m.controllers * PORTS_PER_CONTROLLER);
    assert.equal(z.psus.length, m.psus, z.id);
    for (const p of z.ports) {
      assert.ok(p.pixels <= PORT_PIXELS, p.name);
      assert.ok(z.psus.some(s => s.n === p.psu));
    }
    for (const s of z.psus) assert.ok(s.watts <= PSU_WATTS * PSU_LOAD, `${z.id} PSU ${s.n}`);
    // Each supply feeds one of the Baldrick's two banks of ports (1–4 or 5–8), so a chain shares a supply with its injections.
    for (const s of z.psus)
      assert.equal(new Set(s.ports.map(n => n <= 4)).size, 1, `${z.id} PSU ${s.n} spans both banks`);
    assert.deepEqual(
      z.ports.map(p => p.n),
      [...new Set(z.ports.map(p => p.n))].sort((a, b) => a - b),
    );
    const inj = z.ports.reduce((s, p) => s + p.injections.length, 0),
      splitters = e.groups
        .filter(g => g.zone === z.id)
        .flatMap(g => g.extras)
        .filter(l => l.item === 'tSplitter')
        .reduce((s, l) => s + l.qty, 0);
    assert.equal(inj, splitters, z.id);
  }
});
test('every chain leaves its box and every route ends at a bulb', () => {
  for (const z of WIRING.zones)
    for (const p of z.ports) {
      assert.ok(Math.hypot(...p.segments[0][0].map((v, j) => v - z.box[j])) < 0.5, p.name);
      for (const seg of p.segments) assert.ok(seg.length >= 2 && seg.every(pt => pt.every(Number.isFinite)));
      for (const j of p.injections) assert.ok(j.pos && j.path.at(-1) === j.pos);
    }
});
test('the pixel order page draws every wired prop once, with its exact pixel count', async () => {
  const { PIXEL_ORDER } = await import('../src/wiring/order.js');
  const drawn = PIXEL_ORDER.flatMap(z =>
    z.ports.flatMap(p => p.cards.filter(c => !c.detail).flatMap(c => c.props.map(x => x.id))),
  );
  const wired = WIRING.zones.flatMap(z => z.ports.flatMap(p => p.props.map(x => x.id)));
  assert.deepEqual([...drawn].sort(), [...wired].sort());
  for (const z of PIXEL_ORDER)
    for (const p of z.ports) {
      for (const c of p.cards.filter(c => !c.detail))
        for (const part of c.parts) assert.equal(part.points.length, part.pixels, part.name);
      assert.equal(p.chain.at(-1).range[1], p.pixels, p.name);
    }
});
test('the house strips hang in loops every pixel can reach, and the circles never wire across an opening', async () => {
  const { OWN_CHANNELS, LOOP } = await import('../src/props.js');
  const d = (a, b) => Math.hypot(...a.map((v, j) => v - b[j]));
  for (const id of ['upper', 'lower']) {
    const c = OWN_CHANNELS.find(x => x.id === id),
      y = c.bulbs[0].pos[1];
    c.bulbs.forEach((b, i) => i && assert.ok(d(c.bulbs[i - 1].pos, b.pos) <= 0.1, `${id} ${i}`));
    c.bulbs.forEach((b, i) =>
      assert.equal(Math.abs(b.pos[1] - y) < 1e-9, i % LOOP === 0, `${id} pixel ${i + 1} clipped every ${LOOP}th`),
    );
  }
  const w = OWN_CHANNELS.find(x => x.id === 'wreath-left'),
    { x, y } = { x: 4.1, y: 4.4 };
  const r = p => Math.hypot(p[0] - x, p[1] - y);
  // Inner ring first, then the outer ring, then the bow: one hop between the rings.
  const ring = w.bulbs.map(b => (b.size < 1 ? 'bow' : r(b.pos) < 0.2 ? 'inner' : 'outer'));
  assert.deepEqual([...new Set(ring)], ['inner', 'outer', 'bow']);
});
test('every letter is wired from its left half, so the lead from the previous letter stays short', async () => {
  const { OWN_CHANNELS } = await import('../src/props.js');
  for (const c of OWN_CHANNELS.filter(c => c.kind === 'letter')) {
    const xs = c.bulbs.map(b => b.pos[0]),
      mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    assert.ok(c.bulbs[0].pos[0] <= mid + 1e-9, c.name);
  }
});

test('the facade power injection fits the cable on hand, with every cable out under the garage door', () => {
  // Two wires a run on the red and black, one two-core cable a run on the rubber cable.
  assert.ok(INJECT.nearM <= INJECT.redBlack, `red and black: ${INJECT.nearM} of ${INJECT.redBlack} m`);
  assert.ok(INJECT.farM <= INJECT.rubber, `2 × 4 mm² rubber cable: ${INJECT.farM} of ${INJECT.rubber} m`);
  assert.ok(INJECT.near.length + INJECT.far.length > 0);
  // The garden feed still fits the 15 m of mains cable.
  assert.ok(Math.ceil(RUN.reduce((s, r) => s + r.m, 0) + RUN_SLACK) <= 15);
});

test('every power injection lands on a plug joint, at most 200 pixels after the last feed', async () => {
  const { injectionPoints } = await import('../src/costs/estimate.js');
  const { PIXEL_ORDER } = await import('../src/wiring/order.js');
  assert.deepEqual(injectionPoints([{ pixels: 180 }]), [150]);
  assert.deepEqual(injectionPoints([{ pixels: 40 }, { pixels: 40 }, { pixels: 40 }, { pixels: 40 }]), [120]);
  for (const z of WIRING.zones)
    for (const port of z.ports) {
      let fed = 0;
      for (const j of port.injections) {
        const prop = port.props.find(p => p.id === j.propId);
        assert.ok(j.local === 0 || j.local % 50 === 0, `${port.name}: ${j.prop} pixel ${j.local} is not a joint`);
        assert.equal(prop.first + j.local, j.at);
        assert.ok(j.at - fed <= 200, `${port.name}: ${j.at - fed} pixels between feeds`);
        fed = j.at;
      }
      // Each injection is drawn on exactly one pixel order card.
      const p = PIXEL_ORDER.find(x => x.id === z.id).ports.find(x => x.n === port.n);
      assert.equal(
        p.cards.reduce((n, c) => n + c.injections.length, 0),
        port.injections.length,
      );
    }
});
