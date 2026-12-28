import { PROPS } from '../original/layout.js';
import { OWN_CHANNELS } from '../props.js';
import { BULBS, hash } from '../sequences/field.js';

// The other half of a mapping: which lights there are, in terms any set of
// props has. A rig is a list of groups (all candy canes, all letters), each
// with units that can be lit on their own (one cane, one letter, half a metre
// of a long strip), each with pixels that know their place on the unit and on
// the house. The mappings read only this, never a prop's name, so another
// house needs another list of props and nothing else.

const span = v => Math.max(...v) - Math.min(...v),
  mean = v => v.reduce((s, x) => s + x, 0) / v.length;
const PIECE = 0.55; // metres of a long strip that act as one unit

// Cuts one string of pixels into units: at every jump to a new place, and a long level run into pieces.
function pieces(pixels) {
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z),
    steps = pixels.slice(1).map((p, k) => gap(pixels[k], p)),
    usual = [...steps].sort((a, b) => a - b)[steps.length >> 1],
    parts = [[pixels[0]]];
  pixels.slice(1).forEach((p, k) => {
    if (steps[k] > Math.max(0.3, usual * 3)) parts.push([]);
    parts.at(-1).push(p);
  });
  return parts.flatMap(part => {
    const wide = Math.hypot(span(part.map(p => p.x)), span(part.map(p => p.z)));
    if (wide < 1.6 || span(part.map(p => p.y)) > 0.4) return [part];
    const n = Math.round(wide / PIECE);
    return Array.from({ length: n }, (_, k) =>
      part.slice(Math.round((k * part.length) / n), Math.round(((k + 1) * part.length) / n)),
    );
  });
}

// strings: [{ id, group, title, name, whole, pixels: [{ i, x, y, z, own }] }], in metres; i is the
// pixel's place in the output, own its colour when plainly lit, as [r, g, b] from 0 to 1.
// title names the whole group, for people. whole keeps a unit's pixels alike, for props that have to stay readable, such as letters.
export function buildRig(strings, count) {
  const groups = [];
  for (const s of strings) {
    let g = groups.find(x => x.id === s.group);
    if (!g) groups.push((g = { id: s.group, title: s.title ?? s.group, name: s.name, whole: !!s.whole, units: [] }));
    for (const part of pieces(s.pixels)) g.units.push({ string: s.id, pixels: part.map(p => ({ ...p })) });
  }
  const all = groups.flatMap(g => g.units.flatMap(u => u.pixels)),
    low = k => Math.min(...all.map(p => p[k])),
    size = k => span(all.map(p => p[k])) || 1;
  const box = { x: low('x'), y: low('y'), z: low('z'), w: size('x'), h: size('y'), d: size('z') };
  groups.forEach((g, gi) => {
    for (const u of g.units) {
      u.x = mean(u.pixels.map(p => p.x));
      u.y = mean(u.pixels.map(p => p.y));
      u.z = mean(u.pixels.map(p => p.z));
      u.tall = span(u.pixels.map(p => p.y));
      u.wide = Math.hypot(span(u.pixels.map(p => p.x)), span(u.pixels.map(p => p.z)));
    }
    g.spread = Math.hypot(span(g.units.map(u => u.x)), span(g.units.map(u => u.z)));
    // Left to right, so chases run across the house. Units round one spot (the strands of a tree) keep their own order, which goes round it.
    if (g.spread > 1.2) g.units.sort((a, b) => a.x - b.x || a.z - b.z);
    g.round = g.units.length > 4 && g.spread <= 1.2;
    g.index = gi;
    g.count = g.units.length;
    g.pixels = g.units.flatMap(u => u.pixels);
    g.height = mean(g.units.map(u => u.y));
    g.x = mean(g.units.map(u => u.x));
    g.units.forEach((u, k) => {
      const bottom = Math.min(...u.pixels.map(p => p.y)),
        radius = Math.max(...u.pixels.map(p => Math.hypot(p.x - u.x, p.y - u.y, p.z - u.z))) || 1;
      Object.assign(u, { k, group: g, at: g.count > 1 ? k / (g.count - 1) : 0.5 });
      u.pixels.forEach((p, j) =>
        Object.assign(p, {
          unit: u,
          group: g,
          own: p.own ?? [1, 0.95, 0.84],
          // Three fixed random numbers a pixel, for sparks and soft edges.
          r1: hash(p.i, 1, 401),
          r2: hash(p.i, 2, 402),
          r3: hash(p.i, 3, 403),
          k: j,
          n: u.pixels.length,
          s: j / u.pixels.length, // along the string
          up: u.tall > 0.02 ? (p.y - bottom) / u.tall : 0, // up the unit
          out: Math.hypot(p.x - u.x, p.y - u.y, p.z - u.z) / radius, // from its middle
          turn: Math.atan2(p.y - u.y, p.x - u.x) / (2 * Math.PI) + 0.5, // round its middle
          u: (p.x - box.x) / box.w, // across the house
          v: (p.y - box.y) / box.h, // up the house
          w: (p.z - box.z) / box.d, // towards the street
        }),
      );
    });
  });
  return { groups, box, count, pixels: groups.flatMap(g => g.pixels) };
}

const rgb = hex => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16) / 255);

// Our house. Hidden spare pixels aren't in it, so no mapping can light them.
export function ownHouse() {
  const strings = OWN_CHANNELS.map((c, channel) => ({
    id: c.id,
    group: c.kind === 'star' ? 'star' : c.prop,
    title: c.kind === 'star' ? 'Star' : PROPS.find(g => g.id === c.prop).name,
    name: c.kind === 'star' ? 'Star' : c.name,
    whole: c.kind === 'letter',
    pixels: BULBS.filter(b => b.channel === channel && !b.hidden).map(b => ({
      i: b.i,
      x: b.x,
      y: b.y,
      z: b.z,
      own: rgb(b.color),
    })),
  }));
  return buildRig(strings, BULBS.length);
}
