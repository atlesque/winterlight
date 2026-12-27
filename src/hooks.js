import { OWN_CHANNELS } from './props.js';
import { HOUSE, PROP_LAYOUT } from './house.js';

// What holds each facade prop up (Alex, 26 Dec 2026), drilling as few holes as
// possible:
// - The upper strip and the garage eave strip hang on S-hooks over the PVC
//   gutter, one per 50 cm: nothing is drilled into the PVC.
// - The window, door and garage outlines get a stainless screw eye at every
//   corner and open end; the mounting strip keeps them straight in between.
//   A horizontal run longer than LONG_SPAN also gets one in its middle, so the
//   flexible strip doesn't sag or flap there.
// - The letters are zip-tied to two planed spruce laths (LATH), one per word.
//   Each lath is tied to screw eyes in the gaps between letters or at its bare
//   ends: 3 on a short lath, 4 on a long one.
// - The peace sign sits on the front door's glass, which can't be drilled: two
//   outdoor adhesive hooks near the top of its ring.
// - The circles hang outside, in front of the upstairs shutters (Alex, 26 Dec:
//   the shutters run behind the brick, so a lowered shutter passes behind them).
//   Each circle hangs on two 2 mm stainless wires: one from two screw eyes in the
//   brick above the window, one pulled tight to two eyes under the sill, so wind
//   can't swing it. Each wire runs through the openings beside two bridges, so
//   it rides behind the outer band. No eye goes into PVC.
// kind is 'eye' (drilled), 's-hook' or 'adhesive'.
export const LONG_SPAN = 1.2;
// The two laths bought at GAMMA on 23 Dec: 18 × 119 mm, 270 cm long.
export const LATH = { length: 2.7, height: 0.119, thickness: 0.018 };
const GUTTER_SPACING = 0.5,
  LATH_OVERHANG = 0.08,
  EYE_IN = 0.04,
  LONG_LATH = 2.4;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mid = (a, b) => a.map((v, j) => (v + b[j]) / 2);
const lerp = (a, b, t) => a.map((v, j) => v + (b[j] - v) * t);

// Corners and open ends of an outline, plus the middle of each long horizontal run.
function outlineEyes(path) {
  const closed = dist(path[0], path.at(-1)) < 1e-6,
    out = [...(closed ? path.slice(0, -1) : path)];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    if (Math.abs(a[1] - b[1]) < 1e-6 && dist(a, b) > LONG_SPAN) out.push(mid(a, b));
  }
  return out;
}
// S-hooks spread evenly along a straight strip, each covering an equal share, the first and last half a gap in.
function gutterHooks([a, b]) {
  const n = Math.ceil(dist(a, b) / GUTTER_SPACING);
  return Array.from({ length: n }, (_, k) => lerp(a, b, (k + 0.5) / n));
}

// The letters split into words where the gap between two letters is more than
// twice the usual one. Each word gets a lath centred on it: as long as the word
// plus a little at each end, cut down from 270 cm, or the full 270 cm with the
// end letters overhanging it when the word is longer.
function letterLaths() {
  const letters = OWN_CHANNELS.filter(c => c.board)
    .map(c => {
      const xs = c.board.outline.map(p => p[0]),
        ys = c.board.outline.map(p => p[1]);
      return {
        id: c.id,
        l: Math.min(...xs),
        r: Math.max(...xs),
        y: (Math.min(...ys) + Math.max(...ys)) / 2,
        z: c.board.outline[0][2],
      };
    })
    .sort((p, q) => p.l - q.l);
  const gaps = letters.slice(1).map((x, i) => x.l - letters[i].r),
    usual = [...gaps].sort((p, q) => p - q)[Math.floor(gaps.length / 2)],
    words = [[letters[0]]];
  letters.slice(1).forEach((x, i) => {
    if (gaps[i] > usual * 2) words.push([]);
    words.at(-1).push(x);
  });
  return words.map(w => {
    const span = w.at(-1).r - w[0].l,
      length = Math.min(LATH.length, span + 2 * LATH_OVERHANG),
      centre = (w[0].l + w.at(-1).r) / 2,
      l = centre - length / 2,
      r = centre + length / 2;
    const y = w[0].y,
      z = w[0].z - 0.01 - LATH.thickness / 2;
    // Where an eye can go: in a gap between two letters, or near a lath end that no letter covers.
    const spots = w.slice(1).map((x, i) => (w[i].r + x.l) / 2);
    if (l + EYE_IN < w[0].l) spots.unshift(l + EYE_IN);
    if (r - EYE_IN > w.at(-1).r) spots.push(r - EYE_IN);
    const n = length > LONG_LATH ? 4 : 3,
      targets = Array.from({ length: n }, (_, k) => spots[0] + ((spots.at(-1) - spots[0]) * k) / (n - 1)),
      eyes = [];
    for (const t of targets) {
      const free = spots.filter(s => !eyes.includes(s));
      eyes.push(free.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a)));
    }
    return {
      letters: w.map(x => x.id),
      span,
      from: [l, y, z],
      to: [r, y, z],
      length,
      eyes: eyes.sort((a, b) => a - b).map(x => [x, y, z]),
    };
  });
}
export const LETTER_LATHS = letterLaths();

// The circles' wires: per circle a top wire (eye, upper bridges, eye) and a
// bottom one (eye, lower bridges, eye). The eyes sit CIRCLE_EYE.above over the
// window opening and CIRCLE_EYE.below under the sill, CIRCLE_EYE.dx either side
// of the circle's centre, straight above and below the 45° bridges where the
// wire rides the outer band, so each wire hangs plumb.
const BAND = 0.025,
  BRIDGE = Math.PI / 4;
export const CIRCLE_EYE = {
  above: 0.15,
  below: 0.1,
  band: BAND,
  loop: 0.15,
  dx: +((PROP_LAYOUT.wreaths['wreath-left'].radius + BAND) * Math.cos(BRIDGE)).toFixed(3),
};
export const CIRCLE_WIRES = Object.entries(PROP_LAYOUT.wreaths).flatMap(([id, { x, y, radius, z }]) => {
  const win = HOUSE.windows.find(w => Math.abs(w.x - x) < w.width / 2),
    top = win.y + win.height / 2,
    sill = win.y - win.height / 2,
    R = radius + CIRCLE_EYE.band;
  const at = d => [x + Math.cos((d * Math.PI) / 180) * R, y + Math.sin((d * Math.PI) / 180) * R, z];
  return [
    ['top', top + CIRCLE_EYE.above, [135, 45]],
    ['bottom', sill - CIRCLE_EYE.below, [225, 315]],
  ].map(([side, ey, [a, b]]) => {
    const path = [[x - CIRCLE_EYE.dx, ey, 0], at(a), at(b), [x + CIRCLE_EYE.dx, ey, 0]];
    const length = path.slice(1).reduce((t, p, i) => t + dist(p, path[i]), 0) + 2 * CIRCLE_EYE.loop;
    return { prop: id, side, path, length };
  });
});

const STRIPS = new Set(['upper', 'lower']);
export const HOOKS = [
  ...OWN_CHANNELS.flatMap(c => {
    if (STRIPS.has(c.prop))
      return c.frames.flatMap(f => gutterHooks(f).map(pos => ({ prop: c.id, kind: 's-hook', pos })));
    if (c.prop === 'windows')
      return c.frames.flatMap(f => outlineEyes(f).map(pos => ({ prop: c.id, kind: 'eye', pos })));
    if (c.kind === 'peace') {
      const ring = c.frames[0],
        xs = ring.map(p => p[0]),
        ys = ring.map(p => p[1]),
        x = (Math.min(...xs) + Math.max(...xs)) / 2,
        r = (Math.max(...ys) - Math.min(...ys)) / 2,
        y = Math.max(...ys) - r,
        z = ring[0][2];
      return [60, 120].map(d => ({
        prop: c.id,
        kind: 'adhesive',
        pos: [x + Math.cos((d * Math.PI) / 180) * r, y + Math.sin((d * Math.PI) / 180) * r, z],
      }));
    }
    return [];
  }),
  ...LETTER_LATHS.flatMap((b, i) => b.eyes.map(pos => ({ prop: `letter-lath-${i + 1}`, kind: 'eye', pos }))),
  ...CIRCLE_WIRES.flatMap(w => [w.path[0], w.path.at(-1)].map(pos => ({ prop: w.prop, kind: 'eye', pos }))),
];
export const EYES = HOOKS.filter(h => h.kind === 'eye');
export const S_HOOKS = HOOKS.filter(h => h.kind === 's-hook');
export const ADHESIVE = HOOKS.filter(h => h.kind === 'adhesive');
