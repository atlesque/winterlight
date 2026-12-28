import { estimate, ALL, GROUP_LIST, ZONES, DEFAULTS, injectionPoints } from '../costs/estimate.js';
import {
  PRICES as P,
  WATTS_PER_PIXEL,
  PSU_WATTS,
  PSU_LOAD,
  PORT_PIXELS,
  PORTS_PER_CONTROLLER,
  INJECT_EVERY,
} from '../costs/catalog.js';
import { OWN_CHANNELS } from '../props.js';

// The wiring plan: how the full show is connected, read from the cost model
// (src/costs/estimate.js) so the 3D model's wiring layer, the wiring page and
// the shopping list all agree. Each zone has one box with a controller and its
// power supplies; every prop group is one chain on one controller port, wired
// from the box to the first prop and prop to prop; a chain gets power injected
// every INJECT_EVERY pixels. The facade box sits in the garage with the show
// computer and switch, so its chains leave along the floor and out under the
// garage door's rubber flap, then go up the brick pier right of the door; the garden box stands outdoors behind the front-left bush, fed
// with mains and network from the garage, and its chains start there.
const FULL = estimate(ALL, DEFAULTS);
const byId = Object.fromEntries(OWN_CHANNELS.map(c => [c.id, c]));
const round1 = v => Math.round(v * 10) / 10;

// One colour per controller port, shared by the 3D model and the diagram.
export const PORT_COLORS = [
  '#f6c75a',
  '#5ec8f0',
  '#b48cff',
  '#ff8fb1',
  '#7ee081',
  '#ff9d4d',
  '#4fd1c5',
  '#e6e96b',
  '#9fb4ff',
  '#f07167',
];
export const WIRE_COLORS = { power: '#ff4d3d', network: '#4a9dff', mains: '#ff9a2e' };
// Where the cables leave the garage: under the garage door's rubber flap at its
// right-hand end, then onto the foot of the brick pier beside it, the cost
// model's start for every facade chain and for the garden box's feed. No hole is drilled.
export const HUB = {
  name: 'Garage',
  where: 'the facade box, the show computer and the switch',
  exit: ZONES.facade.box,
};

// Cables follow the walls and the ground in straight runs: on the facade they
// go up first, then across; in the garden they drop to the ground, run along
// it and come back up to the prop.
const WALL_Z = 0.03,
  GROUND_Y = 0.04;
const same = (a, b) => a.every((v, j) => Math.abs(v - b[j]) < 1e-6);
const clean = points => points.filter((p, i) => !i || !same(p, points[i - 1]));
export function route(a, b) {
  if (a[2] < 0.5 && b[2] < 0.5) return clean([a, [a[0], a[1], WALL_Z], [a[0], b[1], WALL_Z], [b[0], b[1], WALL_Z], b]);
  return clean([a, [a[0], GROUND_Y, a[2]], [a[0], GROUND_Y, b[2]], [b[0], GROUND_Y, b[2]], b]);
}
// From a zone's box to a point: up the facade from the garage, or along the ground from the garden box.
function fromBox(zone, to, offset = 0) {
  const b = ZONES[zone].box,
    e = ZONES[zone].outdoor ? [b[0] + offset, b[1], b[2]] : [b[0], b[1] + offset, b[2]];
  return route(e, to);
}
// The garden box's mains and network feed from the garage: out under the garage door, up the pier, over the front door and down beside it.
// Which port and power supply each chain gets. The Baldrick's left power input
// feeds ports 1–4 and the right one ports 5–8, and a chain must share a supply
// with its power injections, or the two supplies push current into each other
// through the string. So each supply gets its own bank of ports: on the facade
// PSU 1 (A) feeds ports 1–4 and PSU 2 (B) ports 5–6; in the garden PSU 1 (A)
// feeds the mini trees on port 5 and PSU 2 (B) ports 1, 3 and 4. The Baldrick
// has no per-port start channel: it hands out its DDP block to its ports one
// after another, port 1 first. So the show's channels run in port order too.
export const PORT_PLAN = {
  facade: {
    upper: { port: 1, psu: 1 },
    lower: { port: 2, psu: 1 },
    windows: { port: 3, psu: 1 },
    peace: { port: 4, psu: 1 },
    letters: { port: 5, psu: 2 },
    wreaths: { port: 6, psu: 2 },
  },
  garden: {
    canes: { port: 1, psu: 2 },
    fence: { port: 3, psu: 2 },
    tree: { port: 4, psu: 2 },
    minitrees: { port: 5, psu: 1 },
  },
};

const feed = (dy = 0) => ZONES.garden.feed.map(([x, y, z], i, a) => [x, i && i < a.length - 1 ? y + dy : y, z]);

function buildZone(id, firstColor) {
  const z = FULL.zones[id];
  const groups = FULL.groups.filter(g => g.zone === id && g.props.length);
  // Each group is one chain on its own port, in the order the cost page lists them.
  const ports = groups.map((g, i) => {
    const meta = GROUP_LIST.find(x => x.id === g.id);
    let from = null,
      index = 0;
    const segments = [],
      props = [];
    for (const p of g.props) {
      const c = byId[p.id],
        seg = from ? route(from, c.bulbs[0].pos) : fromBox(id, c.bulbs[0].pos, i * 0.035);
      segments.push(seg);
      from = c.bulbs.at(-1).pos;
      props.push({ id: p.id, name: p.name, pixels: p.pixels, run: p.run, first: index });
      index += p.pixels;
    }
    // Power is injected about every INJECT_EVERY pixels, at a plug joint (injectionPoints).
    const bulbs = g.props.flatMap(p => byId[p.id].bulbs.map(b => b.pos));
    const injections = injectionPoints(g.props).map(at => {
      const prop = props.findLast(p => p.first <= at);
      return { at, local: at - prop.first, pos: bulbs[at], prop: prop.name, propId: prop.id };
    });
    const plan = PORT_PLAN[id][g.id];
    return {
      n: plan.port,
      psu: plan.psu,
      group: g.id,
      name: meta.name,
      color: PORT_COLORS[(firstColor + i) % PORT_COLORS.length],
      pixels: g.pixels,
      load: g.pixels / PORT_PIXELS,
      cable: props.reduce((s, p) => s + p.run, 0),
      props,
      segments,
      injections,
      watts: round1(g.pixels * WATTS_PER_PIXEL),
    };
  });
  // Each supply feeds its own bank of ports (PORT_PLAN).
  const psus = Array.from({ length: z.psus }, (_, i) => ({ n: i + 1, ports: [], pixels: 0 }));
  for (const port of ports) {
    const psu = psus[port.psu - 1];
    psu.ports.push(port.n);
    psu.pixels += port.pixels;
  }
  for (const s of psus) {
    s.ports.sort((a, b) => a - b);
    s.watts = round1(s.pixels * WATTS_PER_PIXEL);
    s.load = s.watts / PSU_WATTS;
  }
  // Injection runs come from the box's supplies along the same way out.
  for (const port of ports)
    for (const inj of port.injections) {
      inj.psu = port.psu;
      inj.path = fromBox(id, inj.pos, -0.04);
    }
  const zone = ZONES[id],
    sorted = [...ports].sort((a, b) => a.n - b.n);
  return {
    id,
    name: id === 'facade' ? 'Facade controller' : 'Garden controller',
    feeds: id === 'facade' ? 'the facade props' : 'the garden props',
    box: zone.box,
    outdoor: Boolean(zone.outdoor),
    where: zone.where,
    feed: zone.outdoor ? { mains: feed(0.03), network: feed(-0.03) } : null,
    pixels: z.pixels,
    watts: round1(z.pixels * WATTS_PER_PIXEL),
    controllers: z.controllers,
    portsFree: z.controllers * PORTS_PER_CONTROLLER - ports.length,
    ports: sorted,
    channelOrder: sorted,
    psus,
  };
}

const facade = buildZone('facade', 0);
export const WIRING = {
  hub: HUB,
  zones: [facade, buildZone('garden', facade.ports.length)],
  pixels: FULL.pixels,
  watts: FULL.watts,
  parts: {
    controller: P.controller.name,
    psu: P.psu.name,
    psuWatts: PSU_WATTS,
    psuLoad: PSU_LOAD,
    portPixels: PORT_PIXELS,
    injectEvery: INJECT_EVERY,
    player: P.player.name,
    enclosure: P.enclosure.name,
  },
};
export const LONGEST_RUN = Math.max(...WIRING.zones.flatMap(z => z.ports.flatMap(p => p.props.map(x => x.run))));
