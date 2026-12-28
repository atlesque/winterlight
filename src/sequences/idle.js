import { noise, clamp, smooth } from './field.js';
import {
  TAU,
  travel,
  wave,
  twinkle,
  mixed,
  calmLoop,
  LETTER_BASE,
  CALM_SECONDS,
  GOLD,
  AMBER,
  RED,
  ROSE,
  CREAM,
  ICE,
  BLUE,
  PINE,
  GREEN,
  LEAF,
} from './calm.js';
import { PROP_LAYOUT } from '../house.js';

// The idle loop: what the props do between main shows. Calm enough for the
// neighbours, and alive when you stop to look. Every pixel is painted on its
// own: each prop has a painter below with a movement that suits its shape, and
// one slow breeze crosses the whole house and lifts each prop as it passes, so
// they belong together. A prop that isn't connected yet leaves no gap in the rest.
//
// tools/sequences/inspect.mjs draws every prop's pixels over time and measures
// how fast they change; tests/sequences.test.js holds the limits.
// The breeze: broad and slow, about 25 s from one end of the house to the other.
const breeze = (p, t) => noise(p.x * 0.3 - travel(t, 6), p.y * 0.22, travel(t, 4), 6, 4, 1);

// Each painter returns [level, colour a, colour b, share of b].
const tree = PROP_LAYOUT.tree,
  peace = PROP_LAYOUT.peace;
const paint = {
  // HAPPY HOLIDAYS: the words always read. Every pixel of every letter holds
  // the same steady base; only a warmer shade drifting through the strokes, a
  // soft sheen gliding over the words and a few slow glints come on top.
  letter(p, t) {
    const own = [RED, GREEN, GOLD][p.unit % 3],
      second = [AMBER, LEAF, CREAM][p.unit % 3];
    const shade = noise(p.x * 3.2 - travel(t, 16), p.y * 5, travel(t, 8), 16, 8, 2);
    const at = (p.x - 3.2) / 5.2 + (p.y - 2.87) * 0.3,
      off = ((((at - travel(t, 4)) % 1) + 1.5) % 1) - 0.5,
      sheen = Math.exp((-off * off) / 0.007),
      glint = twinkle(p, t, 0.4, 4, 2);
    return [
      LETTER_BASE[p.unit % 3] + 0.11 * sheen + 0.09 * glint,
      own,
      second,
      clamp(0.6 * smooth(shade * 2 - 0.6) + 0.4 * sheen + 0.35 * glint),
    ];
  },
  // The two icicle strips: warm along the top, cold at the tips, with light
  // sinking slowly down the loops and frost glinting here and there.
  upper: icicles,
  lower: icicles,
  // Window and door outlines: candlelight wandering along the string.
  windows(p, t, air) {
    const s = p.k * 0.1,
      slow = noise(s * 0.7 - travel(t, 16), 0, travel(t, 6), 16, 6, 4),
      fine = noise(s * 2.2 + travel(t, 50), 3, travel(t, 12), 50, 12, 5);
    return [
      0.2 + 0.36 * smooth(slow * 1.6 - 0.3) + 0.12 * fine + 0.08 * air,
      AMBER,
      p.k % 2 ? ROSE : GOLD,
      smooth(fine * 1.5 - 0.25),
    ];
  },
  // Ground strip: moonlit water, with pools of lamplight drifting through it.
  fence(p, t, air) {
    const s = p.k * 0.05,
      a = noise(s * 1.5 - travel(t, 10), 0, travel(t, 8), 10, 8, 6),
      b = noise(s * 2.3 + travel(t, 15), 5, travel(t, 9), 15, 9, 7),
      pool = smooth(noise(s * 0.6 - travel(t, 4), 9, travel(t, 5), 4, 5, 8) * 3 - 1.25);
    return [0.16 + 0.5 * a * b + 0.17 * pool + 0.05 * air, mixed(BLUE, ICE, smooth(a * b * 3 - 0.4)), GOLD, pool];
  },
  // Circles: soft light goes round the two rings in opposite directions through
  // leaves of uneven green, berries warm up now and then, the bow breathes.
  wreath(p, t, air) {
    if (p.k >= p.n - 6)
      return [0.36 + 0.16 * wave(travel(t, 6) + p.unit / 2) + 0.06 * (p.k % 3), RED, ROSE, 0.25 * air];
    const c = PROP_LAYOUT.wreaths[p.id],
      angle = Math.atan2(p.y - c.y, p.x - c.x) / TAU,
      outer = p.k >= 14;
    const leaf = noise(p.x * 14, p.y * 14, travel(t, 9), 64, 9, 9),
      round = wave(angle + (outer ? -1 : 1) * travel(t, 4) + p.unit * 0.4) ** 2;
    const berry = twinkle(p, t, 0.4, 5, 1);
    return [
      0.17 + 0.2 * leaf + 0.32 * round + 0.08 * air + 0.12 * berry,
      mixed(PINE, LEAF, 0.6 * round * leaf + 0.25 * leaf),
      p.r1 < 0.5 ? RED : GOLD,
      berry * 0.95,
    ];
  },
  // Peace sign: rings of warmth spread from the middle outward.
  peace(p, t, air) {
    const dx = p.x - peace.x,
      dy = p.y - peace.y,
      r = Math.hypot(dx, dy) / peace.radius,
      angle = Math.atan2(dy, dx) / TAU;
    const turn = noise(angle * 4 + 4, r * 1.5, travel(t, 9), 4, 9, 10),
      ripple = wave(r * 0.7 + (turn - 0.5) * 1.3 + angle - travel(t, 5));
    return [0.22 + 0.26 * ripple + 0.24 * turn + 0.06 * air, GOLD, ROSE, smooth(turn * 1.8 - 0.5) * 0.8];
  },
  // Candy canes: the stripes climb the cane, soft-edged, neighbours out of step.
  cane(p, t, air) {
    const stripe = smooth(wave(p.k / 7 - travel(t, 8) - p.unit * 0.31) * 1.5 - 0.25),
      glow = noise(p.k * 0.22 - travel(t, 8), p.unit * 3.7, travel(t, 8), 8, 8, 11);
    return [0.24 + 0.24 * glow + 0.13 * stripe + 0.1 * air, RED, CREAM, stripe * 0.8];
  },
  // Mini trees: embers. Heat rises from the foot to the tip, each tree at its own pace.
  minitree(p, t, air) {
    const spot = PROP_LAYOUT.minitrees.spots[p.unit],
      h = (p.y - spot.y) / PROP_LAYOUT.minitrees.height;
    const heat = noise(
      h * 1.7 - travel(t, 14),
      (p.x - spot.x) * 9 + p.unit * 5.3,
      ((p.z - spot.z) * 9) / 3 + travel(t, 9),
      14,
      9,
      12,
    );
    return [
      0.17 + 0.4 * smooth(heat * 1.7 - 0.35) + 0.1 * air + 0.1 * twinkle(p, t, 0.3, 3.5, 2),
      RED,
      AMBER,
      smooth(heat * 1.9 - 0.6) * 0.85,
    ];
  },
  // Wireframe tree: two ribbons of candlelight wind slowly up the cone, over a
  // dim green, bending as they go, with a few lights that swell and sink.
  treeStrip(p, t, air) {
    const angle = (p.id.slice(-2) - 1) / 16,
      h = p.y / tree.height;
    const bend = noise(angle * 4, h * 3, travel(t, 4), 4, 4, 13),
      leaf = noise(angle * 16, h * 14, travel(t, 12), 16, 12, 14);
    const ribbon = smooth(wave(2 * angle - h * 1.6 + travel(t, 4) + (bend - 0.5) * 1.1) * 1.45 - 0.42),
      glint = twinkle(p, t, 0.3, 4, 3);
    return [
      0.13 + 0.13 * leaf + 0.32 * ribbon + 0.05 * air + 0.2 * glint * (1 - ribbon * 0.7),
      mixed(PINE, AMBER, ribbon),
      CREAM,
      Math.max(glint * 0.8, ribbon * ribbon * 0.35),
    ];
  },
  // Star: steady, with a shimmer that wanders round its points.
  star(p, t, air) {
    const s = noise((p.k / p.n) * 6 - travel(t, 12), 0, travel(t, 10), 6, 10, 15);
    return [0.36 + 0.24 * s + 0.05 * air, GOLD, CREAM, smooth(s * 1.6 - 0.3)];
  },
};
function icicles(p, t, air) {
  const drop = [0, 0.6, 1, 1, 0.6][p.k % 5],
    wind = noise(p.x * 1.1 - travel(t, 9), p.unit * 4, travel(t, 7), 9, 7, 3),
    fall = noise(p.y * 4 + travel(t, 18), p.x * 2.6, travel(t, 8), 18, 8, 16);
  const frost = twinkle(p, t, 0.35, 3.5, 4);
  return [
    0.13 + 0.24 * smooth(wind * 1.6 - 0.3) + 0.19 * smooth(fall * 1.6 - 0.3) + 0.05 * air + 0.16 * frost,
    mixed(GOLD, AMBER, 1 - wind),
    mixed(ICE, BLUE, 0.25 + (1 - fall) * 0.6),
    clamp(drop * smooth(1.25 - wind * 1.1) + frost * 0.6),
  ];
}

export const idlePixels = calmLoop((p, t) => paint[p.kind](p, t, breeze(p, t)));

export const IDLE = {
  id: 'idle',
  name: 'Idle loop',
  seconds: CALM_SECONDS,
  loop: true,
  summary: 'Slow light through every pixel, between shows',
  about: `A ${CALM_SECONDS} s loop for the hours between shows, painted pixel by pixel. The letters stay evenly lit, with a soft sheen gliding over the words, embers rise in the mini trees, stripes climb the canes, ribbons wind up the tree, the circles turn, the peace sign ripples outward, and the ground strip moves like water. One slow breeze crosses the house and lifts every prop as it passes. Nothing flashes, no prop goes dark, and the end flows into the start.`,
  pixels: idlePixels,
};
