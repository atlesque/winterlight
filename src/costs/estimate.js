import { OWN_CHANNELS } from '../props.js';
import { HOUSE } from '../house.js';
import { PROPS } from '../original/layout.js';
import {
  PRICES as P,
  WATTS_PER_PIXEL,
  PSU_LOAD,
  PSU_WATTS,
  PORT_PIXELS,
  PORTS_PER_CONTROLLER,
  INJECT_EVERY,
} from './catalog.js';

// The cost model: every prop on our house (one per channel of the original),
// with its real pixel count and frame length from src/props.js, priced as
// 12 V WS2811 pixels on the mounts below. The facade's controller box sits on
// a box low on the wall inside the garage, beside the door. Every cable leaves the garage along the floor
// and out under the garage door's rubber flap at its right-hand end, with no
// hole drilled; outside it turns onto the brick pier right of the door and goes
// up from the ground (`box`), where every facade chain starts. The
// garden's controller box stands outside in an IP65 box just inside the ground
// strip, behind the front-left bush, so the garden chains start there; only a
// mains and a network cable run to it from the garage, out under the garage
// door, up the pier, over the front door and down beside it (`feed`), so the
// front door and the path stay clear. Props of a
// group are wired in a chain, from where one prop's data ends to where the next
// one's starts.
const EXIT = [HOUSE.garageWidth - 0.15, 0.04, 0.03],
  OVER_DOOR = 2.55,
  GARDEN_X = HOUSE.entry.maxX + 0.1;
// Metres of cable inside the garage: the facade box hangs low on the right-hand
// wall, its front edge at the corner beside the garage door, so a lead drops
// about 40 cm to the floor and runs about 20 cm to the door. This keeps the
// facade's power injection runs within the 40 m of red and black 4 mm² and the
// 22 m of 2 × 4 mm² rubber cable on hand (src/wiring/boxes.js INJECT).
export const INDOOR = 0.6;
export const GARDEN_BOX = [5.75, 0.3, 2.2];
export const ZONES = {
  facade: {
    name: 'Facade box',
    where: 'in the garage, on the wall beside the door',
    box: EXIT,
    via: [],
    indoor: INDOOR,
  },
  garden: {
    name: 'Garden box',
    where: 'outside, in an IP65 box behind the front-left bush',
    box: GARDEN_BOX,
    via: [],
    indoor: 0,
    outdoor: true,
    feed: [
      EXIT,
      [EXIT[0], OVER_DOOR, EXIT[2]],
      [GARDEN_X, OVER_DOOR, EXIT[2]],
      [GARDEN_X, 0.04, EXIT[2]],
      [GARDEN_X, 0.04, GARDEN_BOX[2]],
      GARDEN_BOX,
    ],
  },
};
// A gap between two pixels of one prop longer than this needs an extension cable
// (the outlines' hops from one opening to the next); shorter ones are soldered.
const JUMP = 0.5;
const dist = (a, b) => Math.hypot(...a.map((v, j) => v - b[j]));
const walk = (a, b) => a.reduce((s, v, j) => s + Math.abs(v - b[j]), 0);
const length = frames => frames.reduce((s, f) => s + f.slice(1).reduce((t, p, i) => t + dist(f[i], p), 0), 0);
const round = v => Math.round(v * 100) / 100;
// Coro board a little larger than the prop's own outline.
function boardArea(bulbs, margin = 0.05) {
  const xs = bulbs.map(b => b.pos[0]),
    ys = bulbs.map(b => b.pos[1]);
  return (Math.max(...xs) - Math.min(...xs) + 2 * margin) * (Math.max(...ys) - Math.min(...ys) + 2 * margin);
}
const line = (item, qty, unit = P[item].price) => ({
  item,
  name: P[item].name,
  qty: round(qty),
  unit,
  cost: round(qty * unit),
});
const strip = c => [line('mountStrip', Math.ceil(length(c.frames))), line('stake', Math.ceil(length(c.frames) / 0.5))];
const coro = c => [line('coro', round(boardArea(c.bulbs))), line('stake', 2)];

// Per group: the LED pick and why, how it is mounted, and the mounting parts per prop.
export const GROUPS = {
  upper: {
    zone: 'facade',
    led: '12 mm bullet pixels, icicle drops tied on below the run',
    why: 'One RGB pixel shows yellow, blue or both, so the multicolour strip needs one run instead of two coloured strings on two channels.',
    mount: strip,
  },
  lower: {
    zone: 'facade',
    led: '12 mm bullet pixels, icicle drops tied on below the run',
    why: 'Same as the upper strip, under the garage eave.',
    mount: strip,
  },
  windows: {
    zone: 'facade',
    led: '12 mm bullet pixels at 10 cm',
    why: "The string's own 10 cm pitch matches the outlines, so no slack to hide.",
    mount: strip,
  },
  letters: {
    zone: 'facade',
    led: '12 mm bullet pixels in ready-made 30 cm coro letters',
    why: "ProPixeler's 30 cm letters come pre-drilled for the pixels, so the fiddliest props need no cutting; the spare wire runs behind them.",
    mount: () => [line('letter30', 1), line('stake', 2)],
  },
  wreaths: {
    zone: 'facade',
    led: '12 mm bullet pixels in a coro ring',
    why: 'Green rings and the red bow come from the same pixels, so no separate bow string.',
    mount: coro,
  },
  peace: {
    zone: 'facade',
    led: '12 mm bullet pixels in a coro sign',
    why: 'A coro board holds the circle and the three strokes on the door glass.',
    mount: coro,
  },
  canes: {
    zone: 'garden',
    led: '12 mm bullet pixels in coro canes',
    why: 'Coro canes stand on two stakes in the snow and survive wind better than tubes.',
    mount: coro,
  },
  minitrees: {
    zone: 'garden',
    led: '12 mm bullet pixels up six spokes, wired up one and down the next',
    why: 'Pixels instead of red mini-lights let each tree fade on its own channel like the original.',
    mount: c => [line('minitreeFrame', 1), line('mountStrip', Math.ceil(length(c.frames) * 10) / 10)],
  },
  fence: {
    zone: 'garden',
    led: '12 mm bullet pixels on a staked rail, 30 cm up',
    why: 'Multicolour, so pixels again; a mounting strip on stakes keeps it straight.',
    mount: strip,
  },
  tree: {
    zone: 'garden',
    led: '12 mm bullet pixels on 16 strands and a coro star',
    why: 'Each strand is its own channel, so the circular chases and sweeps of the original play as they do in the model.',
    mount: c =>
      c.kind === 'star' ? coro(c) : [line('mountStrip', Math.ceil(length(c.frames) * 10) / 10), line('stake', 1)],
    fixed: [['treeFrame', 1]],
  },
};

// Extension cable inside a prop: one per gap longer than JUMP, each rounded up to the metre with 50 cm slack.
const jumps = c =>
  c.bulbs
    .slice(1)
    .map((b, i) => walk(c.bulbs[i].pos, b.pos))
    .filter((d, i) => dist(c.bulbs[i].pos, c.bulbs[i + 1].pos) > JUMP)
    .map(d => Math.ceil(d + 0.5));
export const PROP_LIST = OWN_CHANNELS.map(c => ({
  id: c.id,
  group: c.prop,
  name: c.name,
  pixels: c.bulbs.length,
  start: c.bulbs[0].pos,
  end: c.bulbs.at(-1).pos,
  jumps: jumps(c),
  mount: GROUPS[c.prop].mount(c),
}));
export const GROUP_LIST = PROPS.map(g => ({ ...g, ...GROUPS[g.id], props: PROP_LIST.filter(p => p.group === g.id) }));
export const DEFAULTS = { pixelPrice: P.pixels50.price, spare: 5, contingency: 10, audio: true };

// Prices the selected props. `selected` is a Set of prop ids; options as DEFAULTS.
// Where a chain gets its power injections, as chain pixel indexes: a T-splitter
// goes in at pixel i means between pixel i and pixel i + 1, counted from 1. It
// can only go in at a plug joint: where one prop ends and the next begins, or,
// inside a prop longer than one string, where one 50-pixel string length ends
// (build the strip from whole strings from its IN end). So every INJECT_EVERY
// pixels the splitter moves back to the last joint at or before that pixel.
export function injectionPoints(props) {
  const joints = [];
  let first = 0;
  for (const p of props) {
    for (let i = 0; i < p.pixels; i += 50) joints.push(first + i);
    first += p.pixels;
  }
  const out = [];
  for (let k = 1; k * INJECT_EVERY < first; k++) {
    const j = joints.findLast(x => x <= k * INJECT_EVERY);
    if (j > 0 && !out.includes(j)) out.push(j);
  }
  return out;
}

export function estimate(selected, options = {}) {
  const o = { ...DEFAULTS, ...options },
    pixelUnit = o.pixelPrice / 50;
  const groups = [],
    zones = {};
  for (const g of GROUP_LIST) {
    const zone = ZONES[g.zone];
    let from = null;
    const props = [];
    const lead = (zone.indoor || 0) + zone.via.reduce((s, v, i) => s + walk(i ? zone.via[i - 1] : zone.box, v), 0),
      leadEnd = zone.via.at(-1) || zone.box;
    for (const p of g.props) {
      if (!selected.has(p.id)) continue;
      // A chain runs from the box to the first prop, then from where each prop's data ends to the next one's start, plus slack.
      const run = Math.ceil((from ? walk(from, p.start) : lead + walk(leadEnd, p.start)) + 0.5);
      from = p.end;
      const inside = p.jumps.reduce((s, d) => s + d, 0);
      const lines = [
        { item: 'pixels', name: 'Pixels', qty: p.pixels, unit: pixelUnit, cost: round(p.pixels * pixelUnit) },
        ...p.mount,
        line('cable', run + inside),
        line('pigtail', 1),
        line('zipTies', p.pixels / 1000),
      ];
      props.push({ ...p, run, lines, total: round(lines.reduce((s, l) => s + l.cost, 0)) });
    }
    const pixels = props.reduce((s, p) => s + p.pixels, 0),
      extras = [];
    let injectRuns = [];
    if (props.length) {
      // Power goes in every INJECT_EVERY pixels, on a run from the box's supplies to that
      // pixel: red and black 4 mm² from the garage, a short xConnect extension from the garden box.
      const at = injectionPoints(props),
        bulbs = props.flatMap(p => OWN_CHANNELS.find(c => c.id === p.id).bulbs.map(b => b.pos));
      const runs = at.map(i => Math.ceil(lead + walk(leadEnd, bulbs[i]) + 0.5));
      let first = 0;
      const owner = props.map(p => {
        const f = first;
        first += p.pixels;
        return { name: p.name, f };
      });
      injectRuns = at.map((i, k) => ({ at: i, prop: owner.findLast(o => o.f <= i).name, m: runs[k] }));
      if (runs.length)
        extras.push(
          line('tSplitter', runs.length),
          zone.outdoor
            ? {
                ...line(
                  'cable',
                  runs.reduce((s, r) => s + r, 0),
                ),
                inject: true,
              }
            : line('injectWire', 2 * runs.reduce((s, r) => s + r, 0)),
        );
      for (const [item, qty] of g.fixed || []) extras.push(line(item, qty));
      const z = (zones[g.zone] ||= { pixels: 0, ports: 0 });
      z.pixels += pixels;
      z.ports += Math.ceil(pixels / PORT_PIXELS);
    }
    const total = round(props.reduce((s, p) => s + p.total, 0) + extras.reduce((s, l) => s + l.cost, 0));
    groups.push({
      id: g.id,
      name: g.name,
      zone: g.zone,
      props,
      extras,
      injectRuns,
      pixels,
      total,
      count: props.length,
      of: g.props.length,
    });
  }
  // Controllers, power and a fused board per zone, an enclosure with mains and
  // network runs for the box outdoors, then the show computer and spares.
  const infra = [];
  for (const [id, z] of Object.entries(zones)) {
    const name = ZONES[id].name,
      controllers = Math.ceil(z.ports / PORTS_PER_CONTROLLER),
      psus = Math.ceil((z.pixels * WATTS_PER_PIXEL) / (PSU_WATTS * PSU_LOAD)),
      boxes = Math.ceil((controllers + psus) / 2);
    Object.assign(z, { controllers, psus, boxes });
    infra.push(
      { zone: id, ...line('controller', controllers), name: `${name}: ${P.controller.name}` },
      { zone: id, ...line('psu', psus), name: `${name}: ${P.psu.name}` },
      { zone: id, ...line('fittings', 1), name: `${name}: ${P.fittings.name}` },
    );
    // A box outdoors needs its enclosure and its own mains and network runs from the garage.
    if (ZONES[id].outdoor)
      for (const item of ['enclosure', 'mains', 'network'])
        infra.push({ zone: id, ...line(item, 1), name: `${name}: ${P[item].name}` });
  }
  const pixels = groups.reduce((s, g) => s + g.pixels, 0);
  if (pixels) {
    infra.push(line('player', 1), line('playerKit', 1), line('switch', 1));
    if (o.audio) infra.push(line('soundCard', 1), line('fm', 1));
    // Pixels come in strings of 50: the spare share plus rounding up to whole strings.
    const strings = Math.ceil((pixels * (1 + o.spare / 100)) / 50),
      extra = strings * 50 - pixels;
    if (extra)
      infra.push({
        item: 'spares',
        name: `Spare pixels and rounding to whole strings (${strings} strings of 50)`,
        qty: extra,
        unit: pixelUnit,
        cost: round(extra * pixelUnit),
      });
  }
  const direct = round(groups.reduce((s, g) => s + g.total, 0)),
    infraTotal = round(infra.reduce((s, l) => s + l.cost, 0));
  const subtotal = round(direct + infraTotal),
    contingency = round((subtotal * o.contingency) / 100),
    total = round(subtotal + contingency);
  // What the money goes on, for the breakdown chart.
  const sum = f =>
    round(
      groups.reduce(
        (s, g) => s + g.props.reduce((t, p) => t + p.lines.filter(f).reduce((u, l) => u + l.cost, 0), 0),
        0,
      ),
    );
  const inf = items => round(infra.filter(l => items.includes(l.item)).reduce((s, l) => s + l.cost, 0));
  const ext = items =>
    round(groups.reduce((s, g) => s + g.extras.filter(l => items.includes(l.item)).reduce((t, l) => t + l.cost, 0), 0));
  const categories = [
    { id: 'leds', name: 'Pixels', cost: round(sum(l => l.item === 'pixels') + inf(['spares'])) },
    {
      id: 'mounts',
      name: 'Prop frames and mounts',
      cost: round(
        sum(l => ['mountStrip', 'stake', 'coro', 'letter30', 'minitreeFrame'].includes(l.item)) + ext(['treeFrame']),
      ),
    },
    {
      id: 'wiring',
      name: 'Wiring and power injection',
      cost: round(
        sum(l => ['cable', 'pigtail', 'zipTies'].includes(l.item)) + ext(['tSplitter', 'injectWire', 'cable']),
      ),
    },
    { id: 'control', name: 'Controllers', cost: inf(['controller']) },
    { id: 'power', name: 'Power supplies, fuses and boxes', cost: inf(['psu', 'fittings', 'enclosure', 'mains']) },
    {
      id: 'show',
      name: 'Show computer, switch and audio',
      cost: inf(['player', 'playerKit', 'switch', 'soundCard', 'fm', 'network']),
    },
    { id: 'contingency', name: `Contingency (${o.contingency}%)`, cost: contingency },
  ];
  return {
    groups,
    infra,
    zones,
    pixels,
    watts: Math.round(pixels * WATTS_PER_PIXEL),
    direct,
    infraTotal,
    subtotal,
    contingency,
    total,
    categories,
  };
}
export const ALL = new Set(PROP_LIST.map(p => p.id));
