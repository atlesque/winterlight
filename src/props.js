import { CHANNELS, COLORS } from './original/layout.js';
import { HOUSE, PROP_LAYOUT } from './house.js';
import { CORO_LETTERS } from './letters.js';
// Our house carries the original filmed house's props one for one: every
// channel in src/original/layout.js has a counterpart here with the same id,
// colours and addressing, so the original's detected timing drives both.
// This file only says where each channel's bulbs sit on our house.
const lerp = (a, b, t) => a.map((v, j) => v + (b[j] - v) * t);
const dist = (a, b) => Math.hypot(...a.map((v, j) => v - b[j]));
// Evenly spaced points along a polyline, ends included (a closed one skips the repeat).
export function along(points, step, closed = false) {
  const pts = closed ? [...points, points[0]] : points,
    out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const n = Math.max(1, Math.round(dist(pts[i], pts[i + 1]) / step));
    for (let k = 0; k < n; k++) out.push(lerp(pts[i], pts[i + 1], k / n));
  }
  if (!closed) out.push(pts.at(-1));
  return out;
}
const circle = (cx, cy, z, r, n) =>
  Array.from({ length: n }, (_, k) => {
    const a = Math.PI / 2 + (2 * Math.PI * k) / n;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z];
  });

// Pixels per letter: one per pre-drilled hole of ProPixeler's 30 cm coro
// letters, counted on the letters themselves (src/letters.js).
export const LETTER_PIXELS = Object.fromEntries(Object.entries(CORO_LETTERS).map(([ch, l]) => [ch, l.holes.length]));
// Where each letter of HAPPY HOLIDAYS sits across the band: their real widths,
// an even gap between letters and three gaps between the words.
function letterSpots() {
  const { text, from, to, height } = L.letters,
    k = height / 30,
    chars = [...text];
  const letters = chars.filter(ch => ch !== ' '),
    spaces = chars.length - letters.length;
  const width = letters.reduce((s, ch) => s + CORO_LETTERS[ch].w * k, 0),
    gap = (to - from - width) / (letters.length - 1 + 2 * spaces),
    spots = [];
  let x = from;
  for (const ch of chars) {
    if (ch === ' ') {
      x += gap * 2;
      continue;
    }
    spots.push({ ch, x });
    x += CORO_LETTERS[ch].w * k + gap;
  }
  return spots;
}

// A bulb: position, base colour, multicolour tone (1 yellow, 2 blue, 0 single
// colour) and relative size. Frames are the wires the scene draws behind them.
const bulb = (pos, color, tone = 0, size = 1) => ({ pos, color, tone, size });
const multi = (pos, i, size) => bulb(pos, i % 2 ? COLORS.blue : COLORS.yellow, i % 2 ? 2 : 1, size);
// A multicolour run with icicle drops under every other bulb, alternating length.
function multiRun(path, step, icicles) {
  const bulbs = [];
  along(path, step).forEach((p, k) => {
    bulbs.push(multi(p, k));
    if (icicles && k % 2 === 0)
      for (let d = 1; d <= (k % 4 ? 2 : 3); d++) bulbs.push(multi([p[0], p[1] - d * 0.08, p[2] + 0.02], k + d, 0.6));
  });
  return bulbs;
}
// Outline just outside an opening; a door or garage leaves the ground side open.
export function outline(o, z, open = false) {
  const w = o.width / 2 + 0.12,
    bottom = open ? 0.05 : o.y - o.height / 2 - 0.1,
    top = open ? o.height + 0.1 : o.y + o.height / 2 + 0.1;
  return open
    ? [
        [o.x - w, bottom, z],
        [o.x - w, top, z],
        [o.x + w, top, z],
        [o.x + w, bottom, z],
      ]
    : [
        [o.x - w, bottom, z],
        [o.x - w, top, z],
        [o.x + w, top, z],
        [o.x + w, bottom, z],
        [o.x - w, bottom, z],
      ];
}

// The house strips' real string has 10 cm between pixels, so it can't drop
// and come straight back up. It hangs as a festoon instead: every LOOP-th
// pixel is clipped to the straight mounting strip and the ones between hang
// in a U below it, down and back up. Same pixels, same colours, same order as
// the original's icicles; only where they hang changes.
export const LOOP = 5;
function festoon(bulbs, [a, b]) {
  const clips = Math.ceil(bulbs.length / LOOP),
    span = dist(a, b) / clips,
    dir = b.map((v, j) => (v - a[j]) / dist(a, b)),
    depth = 0.16;
  return bulbs.map((x, i) => {
    const loop = Math.floor(i / LOOP),
      j = i % LOOP,
      n = Math.min(LOOP, bulbs.length - loop * LOOP),
      t = j / LOOP;
    const along = (loop + t) * span,
      drop = j ? depth * Math.sin((Math.PI * j) / n) * (n / LOOP) : 0;
    return {
      ...x,
      size: 1,
      pos: [a[0] + dir[0] * along, a[1] + dir[1] * along - drop, a[2] + dir[2] * along + (j ? 0.02 : 0)],
    };
  });
}

// Window outlines keep the 10 cm pitch; the three house strips are twice as dense.
export const STRIP = 0.1,
  DENSE = 0.05;
// Mini trees: pixels on each of the six spokes, and spare pixels hidden under the base.
// The spares are real pixels in the chain, so the next tree's data starts after
// them, but they are marked hidden and the show keeps them dark.
export const MINITREE_SPOKE = 8,
  MINITREE_HIDDEN = 2;
// Pixels on each tree strand. An estimate for the 2.72 m hub (about 2.7 m of strip
// at the string's 10 cm pitch, bottom 20 cm bare) until a mounted strand is counted.
export const TREE_STRAND = 25;
const L = PROP_LAYOUT;
const geometry = {
  upper() {
    const { from, to, y, z } = L.upper,
      path = [
        [from, y, z],
        [to, y, z],
      ];
    return {
      bulbs: festoon(multiRun(path, DENSE, true), path),
      frames: [
        [
          [from, y, z - 0.02],
          [to, y, z - 0.02],
        ],
      ],
    };
  },
  // Wired from its right end, next to where the cables leave the garage.
  lower() {
    const { from, to, y } = L.eaves.garage,
      path = [
        [to, y, L.eaves.z],
        [from, y, L.eaves.z],
      ];
    return {
      bulbs: festoon(multiRun(path, DENSE, true), path),
      frames: [
        [
          [to, y, L.eaves.z - 0.02],
          [from, y, L.eaves.z - 0.02],
        ],
      ],
    };
  },
  // In data order: the garage door (next to where the cables leave the garage),
  // the small left window, the door frame and the kitchen window, so each hop
  // to the next opening is short.
  windows() {
    const z = L.outlines.z,
      paths = [
        outline({ ...HOUSE.garage, y: 0 }, z, true),
        outline(HOUSE.windows[3], z),
        outline({ ...HOUSE.door, y: 0 }, z, true),
        outline(HOUSE.windows[2], z),
      ];
    return { bulbs: paths.flatMap(p => multiRun(p, STRIP, false)), frames: paths };
  },
  fence() {
    const path = L.fence.path;
    return { bulbs: multiRun(path, DENSE, false), frames: [path.map(p => [p[0], p[1] - 0.01, p[2]])], posts: path };
  },
  // The pixels sit in the letter's real holes, in wiring order; the coro board
  // itself is drawn as a flat shape behind them.
  letter(channel, index) {
    const { y, height, z } = L.letters,
      k = height / 30,
      { ch, x } = letterSpots()[index],
      l = CORO_LETTERS[channel.model.char];
    if (ch !== channel.model.char) throw new Error(`Letter ${index + 1} is ${ch}, not ${channel.model.char}`);
    const P = ([u, v], dz = 0) => [+(x + u * k).toFixed(4), +(y - height / 2 + v * k).toFixed(4), z + dz];
    return {
      bulbs: l.holes.map(h => bulb(P(h), COLORS[channel.palette])),
      frames: [],
      board: { outline: l.outline.map(p => P(p, -0.01)), counters: l.counters.map(c => c.map(p => P(p, -0.01))) },
    };
  },
  // Two rings of green with a red bow at the bottom, as on the original.
  // Wired so no wire crosses an opening; every link runs behind the coro.
  // The IN lead comes up the lower-left bridge (225°) to the inner ring, which
  // runs anticlockwise from just right of that bridge round to it; the hop to
  // the outer ring rides the same bridge. The outer ring runs clockwise from
  // 225° back round to the bottom, then the bow: left lobe, right lobe, OUT.
  wreath(channel) {
    const { x, y, radius: r, z } = L.wreaths[channel.id],
      k = r / 0.3,
      outer = circle(x, y, z, r, 24),
      inner = circle(x, y, z, r * 0.6, 14);
    const ring = (pts, from, step) =>
      pts.map((p, i) => pts[(((from + i * step) % pts.length) + pts.length) % pts.length]);
    const bulbs = [...ring(inner, 6, 1), ...ring(outer, 9, -1)].map(p => bulb(p, COLORS.green));
    // Bow: left lobe top, bottom, inside; then right lobe inside, bottom, top.
    for (const [dx, dy] of [
      [-0.1, 0.03],
      [-0.1, -0.03],
      [-0.06, 0],
      [0.06, 0],
      [0.1, -0.03],
      [0.1, 0.03],
    ])
      bulbs.push(bulb([x + dx * k, y - r + dy * k, z + 0.02], COLORS.red, 0, 0.9));
    const closed = pts => [...pts, pts[0]].map(p => [p[0], p[1], z - 0.01]);
    const bridges = [45, 135, 225, 315].map(d => {
      const a = (d * Math.PI) / 180;
      return [0.6, 1].map(f => [x + Math.cos(a) * r * f, y + Math.sin(a) * r * f, z - 0.01]);
    });
    return { bulbs, frames: [closed(outer), closed(inner)], bridges };
  },
  peace() {
    const { x, y, radius: r, z } = L.peace,
      c = [x, y, z],
      spoke = a => [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
    const strokes = [
      [
        [x, y + r, z],
        [x, y - r, z],
      ],
      [c, spoke(Math.PI * 1.25)],
      [c, spoke(Math.PI * 1.75)],
    ];
    const bulbs = [...circle(x, y, z, r, 26), ...strokes.flatMap(s => along(s, 0.06))].map(p => bulb(p, COLORS.yellow));
    return {
      bulbs,
      frames: [
        [...circle(x, y, z - 0.01, r, 26), circle(x, y, z - 0.01, r, 26)[0]],
        ...strokes.map(s => s.map(p => [p[0], p[1], z - 0.01])),
      ],
    };
  },
  cane(channel, index) {
    const { xs, z, height: h, hook: w } = L.canes,
      x = xs[index],
      hook = index % 2 ? -1 : 1,
      path = [
        [x, 0.03, z],
        [x, h * 0.78, z],
      ];
    for (let k = 1; k <= 6; k++) {
      const a = (Math.PI * k) / 6;
      path.push([x + hook * (w / 2 - (Math.cos(a) * w) / 2), h * 0.78 + Math.sin(a) * w * 0.6, z]);
    }
    return { bulbs: along(path, 0.05).map(p => bulb(p, COLORS.red, 0, 0.8)), frames: [path], cane: true };
  },
  minitree(channel, index) {
    const { spots, height, radius: r } = L.minitrees,
      { x, y, z } = spots[index],
      top = [x, y + height, z],
      bulbs = [],
      frames = [];
    // Up one spoke and down the next, so the string never doubles back.
    // One uncut string of 50 a tree. The spokes are cut with nine spots, about
    // 3 cm apart; the eight from the top down take pixels and the bottom spot
    // stays empty. Data enters at the string's male plug, and its first two
    // pixels tuck under the base before spoke 1 (as built, 21 Dec 2026).
    // The spares tuck in under the base, from the centre rod out to spoke 1's foot.
    for (let k = 1; k <= MINITREE_HIDDEN; k++) {
      const t = k / (MINITREE_HIDDEN + 1);
      bulbs.push({ ...bulb([x + r * t, y, z], COLORS.red, 0, 0.4), hidden: true });
    }
    for (let s = 0; s < 6; s++) {
      const a = (2 * Math.PI * s) / 6,
        base = [x + Math.cos(a) * r, y, z + Math.sin(a) * r],
        spoke = along([base, top], dist(base, top) / MINITREE_SPOKE).slice(1);
      bulbs.push(...(s % 2 ? spoke.reverse() : spoke).map(p => bulb(p, COLORS.red, 0, 0.75)));
      frames.push([base, top]);
    }
    return { bulbs, frames };
  },
  // Strip at angle θ around the cone, from the ground ring to the apex under the star.
  // Odd strands are wired top down, so the data goes up one strand and down the next.
  treeStrip(channel, index) {
    const { x, z, radius: R, height } = L.tree,
      theta = channel.model.theta,
      base = [x + Math.sin(theta) * R, 0.03, z + Math.cos(theta) * R],
      apex = [x, height, z];
    const pts = Array.from({ length: TREE_STRAND }, (_, k) => lerp(base, apex, k / TREE_STRAND));
    return {
      bulbs: (index % 2 ? pts.reverse() : pts).map(p => bulb(p, COLORS.yellow, 0, 0.85)),
      frames: [[base, apex]],
    };
  },
  star() {
    const {
        x,
        z,
        height,
        star: { radius: R, gap },
      } = L.tree,
      cy = height + gap + R * 0.81;
    const outline = Array.from({ length: 11 }, (_, k) => {
      const a = Math.PI / 2 + (k * Math.PI) / 5,
        r = k % 2 ? R * 0.42 : R;
      return [x + Math.cos(a) * r, cy + Math.sin(a) * r, z];
    });
    return {
      bulbs: along(outline, 0.05, false)
        .slice(0, -1)
        .map(p => bulb(p, COLORS.yellow, 0, 1.1)),
      frames: [
        outline,
        [
          [x, height, z],
          [x, cy - R * 0.81, z],
        ],
      ],
    };
  },
};

function build(channel, index) {
  const kind = channel.kind === 'strip' ? channel.id : channel.kind;
  if (!geometry[kind]) throw new Error(`No place on our house for ${channel.id}`);
  return geometry[kind](channel, index);
}
// Props our house has and the original doesn't: each plays an original
// channel's cues (`cue`). The original has 11 mini trees; we stand 3 on each
// of the 4 bushes, and the 12th, behind tree 11 on the back right bush,
// follows tree 11.
const EXTRA = [{ like: 'minitree-11', id: 'minitree-12', name: 'Mini tree 12' }];
const ALL = [
  ...CHANNELS,
  ...EXTRA.map(e => {
    const c = CHANNELS.find(x => x.id === e.like);
    return { ...c, id: e.id, name: e.name, cue: e.like };
  }),
];
// Each channel's bulbs and frames, in the original's channel order, then the extras.
// cueIndex is the original channel whose cues a prop plays (its own, except for the extras).
export const OWN_CHANNELS = ALL.map(channel => {
  const index = ALL.filter(c => c.kind === channel.kind).indexOf(channel);
  return {
    ...channel,
    ...build(channel, index),
    cueIndex: CHANNELS.findIndex(c => c.id === (channel.cue || channel.id)),
  };
});
export const BULB_COUNT = OWN_CHANNELS.reduce((n, c) => n + c.bulbs.length, 0);
