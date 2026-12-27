import test from 'node:test';
import assert from 'node:assert/strict';
import { estimate, ALL } from '../src/costs/estimate.js';
import { CHAPTERS, PURCHASES, SHOPS, STEP_IDS, SHOW_DATE, PRESET } from '../src/runbook/runbook.js';

test('every to-do has a unique id and every chapter is due before show night', () => {
  assert.equal(new Set(STEP_IDS).size, STEP_IDS.length);
  for (const c of CHAPTERS) {
    assert.ok(c.steps.length, c.id);
    assert.ok(c.due < SHOW_DATE, c.id);
  }
});

test('every purchase is ordered once, links to a shop and has an expense tag', () => {
  const buys = CHAPTERS.flatMap(c => c.steps.filter(s => s.buy).map(s => s.buy));
  assert.deepEqual([...buys].sort(), PURCHASES.map(p => p.id).sort());
  for (const p of PURCHASES) {
    assert.match(p.url, /^https:\/\//, p.id);
    assert.ok(SHOPS[p.shop], p.id);
    assert.ok(['private', 'business'].includes(p.expense), p.id);
    assert.ok(p.qty > 0 && (p.owned ? p.cost === 0 : p.discount ? p.cost < 0 : p.cost > 0), p.id);
  }
});

test('gear already at hand is listed at no cost and starts ticked', () => {
  for (const p of PURCHASES.filter(p => p.owned)) {
    assert.equal(p.cost, 0, p.id);
    assert.ok(PRESET.includes(`buy-${p.id}`), p.id);
  }
  assert.deepEqual(
    PURCHASES.filter(p => p.owned)
      .map(p => p.id)
      .sort(),
    ['parasolBase'],
    'the parasol base is borrowed',
  );
});

test('the shopping list covers the full show in the cost model', () => {
  const e = estimate(ALL),
    get = id => PURCHASES.find(p => p.id === id);
  assert.ok(
    PURCHASES.filter(p => p.pixelsEach && !p.outside).reduce((n, p) => n + p.qty * p.pixelsEach, 0) >= e.pixels,
    'the AliExpress strings cover the show',
  );
  const z = Object.values(e.zones);
  assert.equal(
    get('controller').qty,
    z.reduce((s, x) => s + x.controllers, 0),
  );
  assert.equal(
    get('psu').qty,
    z.reduce((s, x) => s + x.psus, 0),
  );
  assert.equal(get('fittings').qty, z.length, 'one wall board per garage box');
  // The Pi, its kit and the switch are at hand, so they are left off the list.
  const owned = e.infra.filter(l => ['player', 'playerKit', 'switch'].includes(l.item)).reduce((s, l) => s + l.cost, 0);
  const total = PURCHASES.reduce((s, p) => s + p.cost, 0);
  assert.ok(total >= (e.subtotal - owned) * 0.95, 'purchases come close to the cost page before contingency');
  for (const id of ['switch', 'player', 'playerKit']) assert.ok(!get(id), `${id} is at hand`);
  // The garden box stands outdoors: its enclosure, mains and network run are on the list.
  for (const id of ['gardenBox', 'gardenMains', 'gardenNetwork']) assert.ok(get(id), id);
  // What was bought on 6 Nov plus what was added on 10 Nov covers what the model needs.
  assert.ok(
    (get('mountStrip').qty + get('mountStripMore').qty) * 50 >=
      e.groups
        .flatMap(g => g.props.flatMap(p => p.lines))
        .filter(l => l.item === 'mountStrip')
        .reduce((s, l) => s + l.qty, 0),
  );
  const facadeInject = e.groups
    .filter(g => g.zone === 'facade')
    .flatMap(g => g.injectRuns)
    .reduce((s, r) => s + r.m, 0);
  assert.ok(
    get('injectWire').qty / 2 + get('injectCable').qty >= facadeInject,
    'the facade injection runs are covered',
  );
});

test('the runbook links every coro template, and each is made from the model', async () => {
  const { existsSync } = await import('node:fs');
  const { TEMPLATES: made } = await import('../tools/templates/make.mjs');
  const { TEMPLATES } = await import('../src/runbook/runbook.js');
  assert.deepEqual(
    TEMPLATES.map(t => [t.file, t.cut]),
    made.map(t => [t.file, t.cut]),
  );
  for (const t of TEMPLATES)
    for (const ext of ['svg', 'pdf'])
      assert.ok(existsSync(new URL(`../outputs/templates/${t.file}.${ext}`, import.meta.url)), `${t.file}.${ext}`);
});

test('the measuring steps say what the plan gives and what needs a tape', async () => {
  const { MEASURES } = await import('../src/runbook/runbook.js');
  const rows = Object.values(MEASURES).flat();
  for (const r of rows) {
    assert.ok(['plan', 'tape'].includes(r.from), r.what);
    assert.ok(r.value && r.how, r.what);
    assert.doesNotMatch(r.value + r.how, /NaN|undefined/, r.what);
  }
  assert.equal(MEASURES.facade[0].value, '3.93 m');
  assert.ok(
    rows.some(r => r.from === 'tape' && /height/i.test(r.what)),
    'heights are not on the plan',
  );
  const lead = +MEASURES.boxes[0].value.match(/\d+/)[0];
  assert.ok(lead < 15, 'garden lead stays under 15 m');
  const steps = CHAPTERS[0].steps.filter(s => s.measures).map(s => s.id);
  assert.deepEqual(steps, ['measure-facade', 'measure-garden', 'measure-more', 'box-spots']);
});

test('the orders placed on 6 Nov start ticked and add up to what was paid', async () => {
  const { PRESET } = await import('../src/runbook/runbook.js');
  const ordered = PURCHASES.filter(p => p.ordered === '2026-11-06');
  assert.equal(Math.round(ordered.reduce((s, p) => s + p.cost, 0) * 100) / 100, 2133.1);
  const shop = id => Math.round(ordered.filter(p => p.shop === id).reduce((s, p) => s + p.cost, 0) * 100) / 100;
  assert.deepEqual(
    [
      'pixelimperium',
      'ledshows',
      'aliexpress',
      'audiophonics',
      'propixeler',
      'bol',
      'elektramat',
      'bambu',
      'kunststofshop',
    ].map(shop),
    [820.47, 391, 407.46, 140.96, 103, 61.94, 33.58, 62.24, 112.45],
  );
  for (const p of PURCHASES.filter(p => p.ordered)) assert.ok(PRESET.includes(`buy-${p.id}`), p.id);
  for (const id of PRESET) assert.ok(STEP_IDS.includes(id), id);
  assert.ok(PRESET.includes('buy-treeFrame'), 'the tree pole came in the 23 Dec GAMMA order');
  const gamma = PURCHASES.filter(p => p.ordered === '2026-12-23')
    .map(p => p.id)
    .sort();
  assert.deepEqual(gamma, [
    'bricks',
    'caneStiffeners',
    'guyLines',
    'letterLaths',
    'minitreeRods',
    'stake',
    'treeFrame',
  ]);
  for (const id of ['powerconInlet', 'powerconCable'])
    assert.ok(!PRESET.includes(`buy-${id}`), `${id} is not confirmed ordered`);
});

test('the 26 Dec Amazon order is ordered, ticked and adds up to what was paid', () => {
  const amazon = PURCHASES.filter(p => p.shop === 'amazon' && p.ordered === '2026-12-26');
  for (const p of amazon) assert.ok(PRESET.includes(`buy-${p.id}`), p.id);
  for (const p of amazon.filter(p => p.id.startsWith('amz'))) assert.equal(p.expense, 'private', p.id);
  // 25 items for €383.94, less the €11.39 promotion. The facade box (€54.80), the Pi box
  // (€34.99) and the gland set (€10.99) are in the order too, in rows of their own.
  const own = amazon.filter(p => p.id.startsWith('amz'));
  assert.equal(own.filter(p => !p.discount).length, 22);
  assert.equal(
    Math.round(own.reduce((s, p) => s + p.cost, 0) * 100) / 100,
    Math.round((372.55 - 54.8 - 34.99 - 10.99) * 100) / 100,
  );
  assert.ok(
    !PURCHASES.some(p => p.id === 'spadeConnectors'),
    'the spade connectors, M3 screws and hose clamp come in the Amazon order',
  );
});

test('the runbook API needs an Access sign-in, reads defaults and validates changes', async () => {
  const { default: worker, statements } = await import('../worker/index.js');
  const rows = new Map(),
    measured = new Map();
  const select = {
    all: async () => ({
      results: [...rows].map(([k, value]) => {
        const [kind, id] = k.split(':');
        return { kind, id, value };
      }),
    }),
  };
  const mselect = { all: async () => ({ results: [...measured].map(([id, value]) => ({ id, value })) }) };
  const db = {
    prepare: sql =>
      sql.startsWith('SELECT') ? (sql.includes('measurements') ? mselect : select) : { bind: (...a) => ({ sql, a }) },
    batch: async list => {
      for (const { sql, a } of list) {
        if (sql.includes('measurements')) sql.startsWith('DELETE') ? measured.delete(a[0]) : measured.set(a[0], a[1]);
        else if (sql.startsWith('DELETE')) rows.delete(`expense:${a[0]}`);
        else rows.set(`${a[0]}:${a[1]}`, a[2]);
      }
    },
  };
  const env = { RUNBOOK_DB: db };
  const call = (method, body, user) =>
    worker.fetch(
      new Request('https://x/api/runbook', {
        method,
        headers: { 'content-type': 'application/json', ...(user && { 'cf-access-authenticated-user-email': user }) },
        body: body && JSON.stringify(body),
      }),
      env,
    );
  const me = 'alex@example.com';
  assert.equal((await call('GET')).status, 401);
  assert.equal((await call('PATCH', { done: { 'buy-pixels': false } })).status, 401);
  assert.deepEqual(await (await call('GET', null, me)).json(), { done: {}, expense: {}, measures: {} });
  const viaCookie = await worker.fetch(
    new Request('https://x/api/runbook', { headers: { cookie: 'theme=dark; CF_Authorization=abc' } }),
    env,
  );
  assert.equal(viaCookie.status, 200, 'the Access cookie alone is enough');
  const viaJwt = await worker.fetch(
    new Request('https://x/api/runbook', { headers: { 'cf-access-jwt-assertion': 'abc' } }),
    env,
  );
  assert.equal(viaJwt.status, 200, 'the Access JWT header alone is enough');
  assert.equal((await call('PATCH', { done: { 'not-a-step': true } }, me)).status, 400);
  assert.equal((await call('PATCH', { expense: { pixels: 'gift' } }, me)).status, 400);
  const ok = await call('PATCH', { done: { 'buy-pixels': false, rcd: true }, expense: { pixels: 'business' } }, me);
  assert.deepEqual(await ok.json(), {
    done: { 'buy-pixels': false, rcd: true },
    expense: { pixels: 'business' },
    measures: {},
  });
  const back = await call('PATCH', { expense: { pixels: null } }, me);
  assert.deepEqual((await back.json()).expense, {});
  assert.equal((await worker.fetch(new Request('https://x/api/other'), env)).status, 404);
  assert.throws(() => statements(db, { done: { rcd: 'yes' } }));
});

test('measurements are stored, checked against their bounds and tick their measuring step once complete', async () => {
  const { default: worker } = await import('../worker/index.js');
  const { MEASUREMENTS, byStep } = await import('../src/measures/measures.js');
  const rows = new Map(),
    measured = new Map();
  const db = {
    prepare: sql =>
      sql.startsWith('SELECT')
        ? {
            all: async () => ({
              results: sql.includes('measurements')
                ? [...measured].map(([id, value]) => ({ id, value }))
                : [...rows].map(([k, value]) => {
                    const [kind, id] = k.split(':');
                    return { kind, id, value };
                  }),
            }),
          }
        : { bind: (...a) => ({ sql, a }) },
    batch: async list => {
      for (const { sql, a } of list) {
        if (sql.includes('measurements')) sql.startsWith('DELETE') ? measured.delete(a[0]) : measured.set(a[0], a[1]);
        else rows.set(`${a[0]}:${a[1]}`, a[2]);
      }
    },
  };
  const call = body =>
    worker.fetch(
      new Request('https://x/api/runbook', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', 'cf-access-jwt-assertion': 'abc' },
        body: JSON.stringify(body),
      }),
      { RUNBOOK_DB: db },
    );
  assert.equal((await call({ measures: { doorHeight: 12 } })).status, 400, '12 m is no door');
  assert.equal((await call({ measures: { nope: 1 } })).status, 400);
  assert.equal((await call({ measures: { doorHeight: '2.1' } })).status, 400);
  const garden = byStep('measure-garden');
  let s = await (await call({ measures: Object.fromEntries(garden.slice(1).map(m => [m.id, m.guess])) })).json();
  assert.equal(s.done['measure-garden'], undefined, 'not ticked while one value is missing');
  s = await (await call({ measures: { [garden[0].id]: garden[0].guess + 0.1 } })).json();
  assert.equal(s.done['measure-garden'], true, 'ticked with the last value');
  assert.equal(s.measures[garden[0].id], garden[0].guess + 0.1);
  await (await call({ done: { 'measure-garden': false } })).json();
  s = await (await call({ measures: { [garden[1].id]: garden[1].guess + 0.02 } })).json();
  assert.equal(s.done['measure-garden'], false, 'an untick stays when a value is corrected');
  s = await (await call({ measures: { [garden[0].id]: null } })).json();
  assert.equal(s.measures[garden[0].id], undefined, 'null clears a value');
  assert.equal(new Set(MEASUREMENTS.map(m => m.id)).size, MEASUREMENTS.length);
});

test('measured values flow into the runbook: outlines, ground strip, pixel strings and fit checks', async () => {
  const { applyMeasures, BASELINE, MEASUREMENTS } = await import('../src/measures/measures.js');
  const { MEASURES } = await import('../src/runbook/runbook.js');
  const guesses = Object.fromEntries(MEASUREMENTS.map(m => [m.id, m.guess]));
  const same = applyMeasures(guesses);
  assert.equal(same.windows, BASELINE.windows, "the guesses rebuild the model's outlines");
  assert.equal(same.fence, BASELINE.fence, 'and its ground strip');
  // Since then the mini trees went from 54 to one uncut string of 50 each, and
  // from 11 to 12, three on each bush (21 Dec). The tree's 16 strands went from
  // 21 to an estimated 25 pixels when the hub moved up to 2.72 m (26 Dec).
  assert.equal(same.pixels, BASELINE.pixels - 11 * 4 + 50 + 16 * 4);
  assert.ok(
    PURCHASES.filter(p => p.pixelsEach && !p.outside).reduce((n, p) => n + (p.qty * p.pixelsEach) / 50, 0) >=
      BASELINE.strings,
    'the strings ordered for the show',
  );
  assert.equal(
    BASELINE.rolls,
    PURCHASES.filter(p => p.id.startsWith('mountStrip')).reduce((n, p) => n + p.qty, 0),
    'the rolls bought',
  );
  assert.deepEqual(applyMeasures({}).steps, {}, 'nothing measured, nothing changes');
  // The model now carries the taped values of 8 Nov 2026: entering them changes no count.
  const { MODEL } = await import('../src/measures/measures.js');
  const taped = applyMeasures({
    smallWindowHeight: 0.76,
    doorHeight: 2.1,
    kitchenWindowHeight: 1.21,
    garageDoorHeight: 2.12,
    gardenDepth: 3.91,
  });
  assert.deepEqual(
    [taped.windows, taped.fence, taped.pixels, taped.stripMetres],
    [MODEL.windows, MODEL.fence, MODEL.pixels, MODEL.stripMetres],
  );
  // The taller tree (26 Dec) eats into the 5% spare, but the pixels on hand still cover the show.
  assert.ok(
    taped.pixels <= BASELINE.strings * 50 && taped.rolls <= BASELINE.rolls,
    'the order still covers the measured house',
  );
  const taller = applyMeasures({ doorHeight: 2.5, garageDoorHeight: 2.45 });
  assert.ok(taller.windows > BASELINE.windows, 'taller openings need more outline pixels');
  assert.match(taller.steps['build-windows'].text, new RegExp(String(taller.windows)));
  assert.match(taller.steps['count-pixels'].notes[0].text, /still (cover|reach)/);
  const deep = applyMeasures({ gardenDepth: 6 });
  assert.ok(deep.fence > BASELINE.fence);
  assert.match(deep.steps['build-fence'].text, new RegExp(String(deep.fence)));
  const huge = applyMeasures({
    smallWindowHeight: 2,
    doorHeight: 3,
    kitchenWindowHeight: 2.5,
    garageDoorHeight: 3,
    gardenDepth: 8,
  });
  assert.ok(
    huge.strings > BASELINE.strings && huge.steps['count-pixels'].notes[0].warn,
    'runs past the spare warn to order more strings',
  );
  assert.ok(applyMeasures({ letterBand: 0.35 }).steps['place-letters'].notes[0].warn);
  assert.ok(!applyMeasures({ letterBand: 0.9 }).steps['place-letters'].notes[0].warn);
  assert.ok(applyMeasures({ bushWidth: 0.5 }).steps['place-garden'].notes[0].warn);
  assert.ok(
    !applyMeasures({ kitchenWindowTop: 2.1 }).steps['place-letters'].notes[0].warn,
    'a kitchen window level with the door clears the letters',
  );
  assert.ok(
    applyMeasures({ kitchenWindowTop: 2.7 }).steps['place-letters'].notes[0].warn,
    'a taller one runs into them',
  );
  assert.ok(!applyMeasures({ tileSetback: 0.91 }).steps['place-garden'].notes[0].warn);
  assert.ok(applyMeasures({ tileSetback: 1.6 }).steps['place-garden'].notes[0].warn, 'tiles past the cane line');
  assert.ok(!applyMeasures({ tileGapWidth: 0.62, tileGapDepth: 0.85 }).steps['place-tree'].notes[0].warn);
  for (const step of Object.keys(huge.steps)) assert.ok(STEP_IDS.includes(step), step);
  // Every tape line in the measuring steps points at measurements on the measure page.
  for (const r of Object.values(MEASURES)
    .flat()
    .filter(r => r.from === 'tape'))
    for (const id of r.ids) assert.ok(guesses[id] !== undefined, id);
  for (const m of MEASUREMENTS) {
    assert.ok(m.guess >= m.min && m.guess <= m.max, m.id);
    assert.ok([...m.from, ...m.to].every(Number.isFinite), m.id);
    assert.ok(STEP_IDS.includes(m.step), m.id);
  }
});

test('the LEDshows and Elektramat parcels arrived on 9 Nov, the Bambu Lab PETG and the rest of bol.com on 12 Nov, the Elektramat reorder, ProPixeler and Audiophonics on 13 Nov, the AliExpress pigtails on 16 Nov, the second LEDshows order and the Kiwi order on 17 Nov, the second AliExpress pigtails order on 21 Nov, the kunststofshop.nl coro sheets on 19 Nov, the Elektramat installation parts on 23 Nov, the Zelektro RCD adapter and plugs on 24 Nov, the Conrad fuse holders, garden box, RJ45 plugs and solder sleeves on 25 Nov, and start ticked', async () => {
  const { PRESET } = await import('../src/runbook/runbook.js');
  const steps = CHAPTERS.find(c => c.id === 'deliveries').steps;
  const arrived = steps.filter(s => s.arrived).map(s => [s.id, s.arrived]);
  assert.deepEqual(arrived.sort(), [
    ['arrive-aliexpress-1', '2026-11-16'],
    ['arrive-aliexpress-2', '2026-11-21'],
    ['arrive-aliexpress-cables', '2026-12-18'],
    ['arrive-aliexpress-pixels', '2026-12-18'],
    ['arrive-audiophonics-1', '2026-11-13'],
    ['arrive-bambu-1', '2026-11-12'],
    ['arrive-bol-1', '2026-11-12'],
    ['arrive-conrad-2', '2026-11-25'],
    ['arrive-elektramat-1', '2026-11-09'],
    ['arrive-elektramat-2', '2026-11-23'],
    ['arrive-elektramat-reorder', '2026-11-13'],
    ['arrive-kiwi-2', '2026-11-17'],
    ['arrive-kunststofshop-1', '2026-11-19'],
    ['arrive-ledshows-1', '2026-11-09'],
    ['arrive-ledshows-2', '2026-11-17'],
    ['arrive-propixeler-1', '2026-11-13'],
    ['arrive-zelektro-2', '2026-11-24'],
  ]);
  for (const [id] of arrived) assert.ok(PRESET.includes(id), id);
  assert.ok(!PRESET.includes('arrive-pixelimperium-1'), 'the pixels are still on their way');
  const pixels = steps.find(s => s.id === 'arrive-pixelimperium-1');
  assert.equal(pixels.due, '2026-11-16', 'PostNL moved the pixels to Monday 16 Nov');
  assert.match(pixels.tip, /PostNL/);
  const pigtails = steps.find(s => s.id === 'arrive-aliexpress-1'),
    cables = steps.find(s => s.id === 'arrive-aliexpress-cables');
  assert.deepEqual(pigtails.buys, ['buy-pigtail'], 'AliExpress split the 6 Nov order: the pigtails came on their own');
  assert.deepEqual(cables.buys, ['buy-cable']);
  assert.ok(cables.arrived && PRESET.includes(cables.id), 'all 8 packs of extension cables arrived');
  assert.equal(cables.due, '2026-11-23', 'no Sunday delivery, so Monday 23 Nov');
  assert.match(cables.text, /extension cables/);
});

test('the pixel order shows what each pixel cost, with and without shipping', async () => {
  const { PER_PIXEL } = await import('../src/runbook/runbook.js');
  const r = v => Math.round(v * 1000) / 1000;
  assert.equal(PER_PIXEL.pixelShipping.pixels, 2550);
  assert.equal(PER_PIXEL.pixelShipping.total, 820.47);
  assert.equal(r(PER_PIXEL.pixelShipping.each), 0.322);
  assert.equal(r(PER_PIXEL.pixels.each), 0.244);
  assert.equal(r(PER_PIXEL.pixelsRegulated.each), 0.344);
  // Shipping split by pixel: the rows add back up to the whole order.
  const sum = ['pixels', 'pixelsRegulated'].reduce((t, id) => {
    const p = PURCHASES.find(x => x.id === id);
    return t + PER_PIXEL[id].withShipping * p.qty * 50;
  }, 0);
  assert.equal(Math.round(sum * 100) / 100, 820.47);
});

test('bol.com came in part on 10 Nov and the rest on 12 Nov: the Wago gel boxes went back and four were reordered from Elektramat', async () => {
  const { PRESET } = await import('../src/runbook/runbook.js');
  const steps = CHAPTERS.find(c => c.id === 'deliveries').steps,
    byId = Object.fromEntries(PURCHASES.map(p => [p.id, p]));
  assert.equal(byId.gelbox.returned, '2026-11-10');
  const reorder = byId.gelboxReorder;
  assert.deepEqual(
    [reorder.shop, reorder.qty, reorder.ordered, reorder.cost, reorder.expense],
    ['elektramat', 4, '2026-11-10', 23.9, 'business'],
  );
  assert.ok(PRESET.includes('buy-gelboxReorder'), 'the reorder was placed on 10 Nov');
  const bol = steps.find(s => s.id === 'arrive-bol-1');
  assert.equal(bol.arrived, '2026-11-12', 'the FM transmitter, the last part, came on 12 Nov');
  assert.ok(PRESET.includes(bol.id));
  assert.match(bol.tip, /FM transmitter/);
  assert.doesNotMatch(bol.tip, /1 pack WAGO/, 'the returned pack is not awaited');
  const again = steps.find(s => s.id === 'arrive-elektramat-reorder');
  assert.deepEqual([again.due, again.arrived], ['2026-11-13', '2026-11-13']);
  assert.match(
    steps.find(s => s.id === 'arrive-elektramat-1').tip,
    /^6 ×/,
    'the first Elektramat parcel holds only the six',
  );
});

test('every installation part links to a product page, not a shop homepage or search', () => {
  for (const p of PURCHASES.filter(p => p.wave === 2)) {
    for (const u of [p.url, ...(p.more || []).map(m => m.url)]) {
      const url = new URL(u);
      assert.ok(url.pathname.length > 1, `${p.id}: ${u} is a homepage`);
      assert.ok(!/search|wholesale|catalogsearch|\/s\//.test(u), `${p.id}: ${u} is a search page`);
    }
  }
});

test('a delivery is only expected once every order in it is placed: most installation parts are not ordered yet', async () => {
  const { PRESET } = await import('../src/runbook/runbook.js');
  const steps = CHAPTERS.find(c => c.id === 'deliveries').steps.filter(s => s.buys);
  const placed = s => s.buys.every(id => PRESET.includes(id));
  const expected = steps
      .filter(placed)
      .map(s => s.id)
      .sort(),
    waiting = steps
      .filter(s => !placed(s))
      .map(s => s.id)
      .sort();
  assert.deepEqual(
    expected,
    [
      'arrive-aliexpress-1',
      'arrive-aliexpress-cables',
      'arrive-bambu-1',
      'arrive-bol-1',
      'arrive-elektramat-1',
      'arrive-elektramat-reorder',
      'arrive-kunststofshop-1',
      'arrive-ledshows-1',
      'arrive-pixelimperium-1',
      'arrive-propixeler-1',
      'arrive-audiophonics-1',
      'arrive-aliexpress-2',
      'arrive-ledshows-2',
      'arrive-kiwi-2',
      'arrive-aliexpress-pixels',
      'arrive-zelektro-2',
      'arrive-elektramat-2',
      'arrive-conrad-2',
      'arrive-amazon-2',
    ].sort(),
  );
  assert.deepEqual(waiting, ['arrive-thomann-2'], 'only the powerCON connector is still to order');
  for (const s of steps.filter(s => !placed(s))) assert.ok(!PRESET.includes(s.id), `${s.id} has not arrived`);
});
test("the 14 Nov Kiwi order is business gear, ordered, and kept out of the show's spend", async () => {
  const { PURCHASES, PRESET } = await import('../src/runbook/runbook.js');
  const kiwi = PURCHASES.filter(p => p.shop === 'kiwi');
  assert.equal(Math.round(kiwi.reduce((t, p) => t + p.cost, 0) * 100) / 100, 378.11);
  for (const p of kiwi) {
    assert.equal(p.expense, 'business');
    assert.ok(p.outside, p.id);
    assert.equal(p.ordered, '2026-11-14');
    assert.ok(PRESET.includes(`buy-${p.id}`));
  }
});
test('every Zelektro and Elektramat part is a business expense', async () => {
  const { PURCHASES } = await import('../src/runbook/runbook.js');
  const rows = PURCHASES.filter(p => ['zelektro', 'elektramat'].includes(p.shop));
  assert.ok(rows.length);
  for (const p of rows) assert.equal(p.expense, 'business', p.id);
});

test("the show's pixels were reordered from AliExpress on 21 Nov; the Pixel-Imperium strings go to another project", async () => {
  const { PER_PIXEL } = await import('../src/runbook/runbook.js');
  const byId = Object.fromEntries(PURCHASES.map(p => [p.id, p]));
  for (const id of ['pixels', 'pixelsRegulated', 'pixelShipping']) assert.ok(byId[id].outside, id);
  const ali = ['pixelsAli50', 'pixelsAli100', 'pixelShippingAli'].map(id => byId[id]);
  for (const p of ali) {
    assert.equal(p.shop, 'aliexpress');
    assert.equal(p.ordered, '2026-11-21');
    assert.ok(PRESET.includes(`buy-${p.id}`), p.id);
  }
  assert.equal(Math.round(ali.reduce((t, p) => t + p.cost, 0) * 100) / 100, 884.38, 'what was paid at checkout');
  assert.equal(byId.pixelsAli50.qty * 50 + byId.pixelsAli100.qty * 100, 2600);
  assert.equal(PER_PIXEL.pixelShippingAli.pixels, 2600);
  const d = CHAPTERS.find(c => c.id === 'deliveries').steps.find(s => s.id === 'arrive-aliexpress-pixels');
  assert.equal(d.due, '2026-12-02');
  assert.match(d.tip, /28 Nov to 2 Dec/);
  assert.deepEqual(d.buys, ['buy-pixelsAli50', 'buy-pixelsAli100', 'buy-pixelShippingAli']);
});
