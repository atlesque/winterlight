import { hash } from '../sequences/field.js';
import { AMBER, GOLD, GREEN, PINK, RED, TEAL, VIOLET } from './light.js';
import { even } from './players.js';

// The colours of a song's parts: every part that comes back gets its colours back, and parts that differ get other ones.
// A part that is a big moment has three, one per prop; the others have two, one for the deep notes and one for the rest.

// Plain blue is so dark that a quiet part would hardly show on the outlines.
const BLUE = [0.16, 0.46, 1],
  AQUA = [0.1, 0.8, 0.95],
  // A green towards blue, so that it never looks yellow.
  MINT = [0.06, 0.9, 0.48],
  PURPLE = [0.55, 0.2, 1],
  // Deeper than pink and aqua, which together look white.
  MAGENTA = [1, 0.16, 0.62],
  SKY = [0.12, 0.58, 1];
// Gold and blue never come together: side by side they look white. Red never comes with green or yellow: the classic
// Christmas colours turned out not to be liked.
export const TWO = [
  { name: 'Ice', colors: [BLUE, AQUA] },
  { name: 'Berry', colors: [PURPLE, PINK] },
  { name: 'Embers', colors: [RED, AMBER] },
  { name: 'Forest', colors: [GREEN, TEAL] },
  { name: 'Rose', colors: [PINK, RED] },
  { name: 'Lagoon', colors: [TEAL, BLUE] },
  { name: 'Candlelight', colors: [AMBER, even(GOLD)] },
];
export const THREE = [
  { name: 'Sunset', colors: [AMBER, PINK, RED] },
  { name: 'Candy', colors: [MAGENTA, SKY, VIOLET] },
  { name: 'Aurora', colors: [MINT, VIOLET, AQUA] },
  { name: 'Frost', colors: [BLUE, VIOLET, AQUA] },
  { name: 'Ruby', colors: [RED, PINK, PURPLE] },
  { name: 'Ocean', colors: [AQUA, BLUE, MINT] },
];

const apart = (a, b) => {
    const near = (c, all) => Math.min(...all.map(o => Math.hypot(...c.map((v, k) => v - o[k])))),
      far = (x, y) => x.reduce((s, c) => s + near(c, y), 0) / x.length;
    return (far(a.colors, b.colors) + far(b.colors, a.colors)) / 2;
  },
  ENOUGH = 0.55, // further apart than this isn't any better
  CLEAR = 0.3; // and closer than this looks alike

// The two pairs of colours that are closest to a pair, so the light can wander without looking like another part.
export const related = colors =>
  TWO.map(p => ({ colors: p.colors, far: apart(p, { colors }) }))
    .filter(p => p.far > 0.02)
    .sort((a, b) => a.far - b.far)
    .slice(0, 2)
    .map(p => p.colors);

// A number of the song's own, from its length: whatever is picked with it differs per song and stays the same for one.
export const seedOf = parts => Math.round(10 * (parts.at(-1)?.end ?? 0));

// Gives every label its colours. parts: [{ label, x, t, end }], with x from 0 to 1 how big a moment it is. The length of
// the song picks the three colours of its biggest part, so every song has its own and keeps them. The calm part that
// lasts longest is blue, unless the big one beside it already is. Then each next one gets the colours that differ most
// from the parts beside it.
export function palettes(parts, showtime) {
  const kinds = new Map();
  parts.forEach((p, i) => {
    const kind = kinds.get(p.label) ?? { label: p.label, time: 0, top: 0, weight: 0, beside: new Set() };
    kinds.set(p.label, kind);
    kind.time += p.end - p.t;
    kind.weight += (p.end - p.t) * (1.2 - p.x);
    kind.top = Math.max(kind.top, p.x);
    for (const q of [parts[i - 1], parts[i + 1]]) if (q && q.label !== p.label) kind.beside.add(q.label);
  });
  const given = new Map(),
    give = (kinds, list) => {
      let left = [];
      kinds.forEach((kind, order) => {
        if (!left.length) left = [...list];
        const beside = [...kind.beside].map(l => given.get(l)).filter(Boolean),
          score = c => Math.min(ENOUGH, ...beside.map(b => apart(c, b))),
          best =
            order || score(left[0]) < CLEAR ? left.reduce((a, c) => (score(c) > score(a) + 0.01 ? c : a)) : left[0];
        left = left.filter(c => c !== best);
        given.set(kind.label, { ...best, order });
      });
    },
    all = [...kinds.values()],
    mine = Math.floor(hash(seedOf(parts), 1, 482) * THREE.length);
  give(
    all.filter(k => k.top >= showtime).sort((a, b) => b.time * b.top - a.time * a.top),
    [...THREE.slice(mine), ...THREE.slice(0, mine)],
  );
  give(
    all.filter(k => k.top < showtime).sort((a, b) => b.weight - a.weight),
    TWO,
  );
  return given;
}
