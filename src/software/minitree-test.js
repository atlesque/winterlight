import { MINITREE_SPOKE, MINITREE_HIDDEN } from '../props.js';

// A one-minute test show for a single mini tree on its own controller port,
// made to loop: it starts and ends dark. Whole-tree colour fades and
// brightness steps, single-channel and pixel-by-pixel checks, then the effects
// (spirals, rings, a rotating beam, twinkles). Pure functions, so the site
// could play it too; tools/fseq/minitree-test.mjs writes the FSEQ.

export const SPOKES = 6,
  LEVELS = MINITREE_SPOKE;
export const TREE_PIXELS = SPOKES * MINITREE_SPOKE + MINITREE_HIDDEN,
  VISIBLE = SPOKES * MINITREE_SPOKE;
export const TEST_FPS = 40,
  TEST_SECONDS = 60,
  TEST_FRAMES = TEST_FPS * TEST_SECONDS;
// Up to this many chained trees the pixel and spoke checks run through the
// whole chain; MAX_TREES is the full chain the test is built for.
export const CHAIN_RUN = 2,
  MAX_TREES = 12;

// Each pixel of the string in data order, as src/props.js wires it: the two
// spares under the base first (data enters at the male plug), then up spoke 1
// (eight pixels, bottom to apex), down spoke 2, up spoke 3, ... level 0 is the lowest pixel, 7 the one at the apex;
// angle is in turns around the tree; hidden pixels have level -1.
// The two spares under the base stay dark the whole minute: only the 48 on
// the spokes are tested.
export const TREE = Array.from({ length: TREE_PIXELS }, (_, i) => {
  if (i < MINITREE_HIDDEN) return { i, spoke: 0, level: -1, angle: 0, hidden: true };
  const j = i - MINITREE_HIDDEN,
    spoke = Math.floor(j / LEVELS),
    k = j % LEVELS,
    level = spoke % 2 ? LEVELS - 1 - k : k;
  return { i, spoke, level, angle: spoke / SPOKES, hidden: false };
});
// Height from 0 (lowest pixel) to 1 (apex); the spares sit just below the bottom.
const height = p => (p.hidden ? -0.1 : p.level / (LEVELS - 1));
// Place along a spiral that circles the tree once per level: spoke 1 to 6 on
// the bottom level, then the same on the next one up, 0 to 47.
const spiralPos = p => (p.hidden ? -1 : p.level * SPOKES + p.spoke);

const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v),
  frac = v => v - Math.floor(v),
  mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const smooth = t => {
  t = clamp(t);
  return t * t * (3 - 2 * t);
};
const scale = (c, v) => c.map(x => x * v),
  add = (a, b) => a.map((v, k) => Math.min(1, v + b[k]));
export function hsv(h, s = 1, v = 1) {
  h = frac(h) * 6;
  const i = Math.floor(h),
    f = h - i,
    p = v * (1 - s),
    q = v * (1 - s * f),
    t = v * (1 - s * (1 - f));
  return [
    [v, t, p],
    [q, v, p],
    [p, v, t],
    [p, q, v],
    [t, p, v],
    [v, p, q],
  ][i % 6];
}
const BLACK = [0, 0, 0],
  WHITE = [1, 1, 1],
  WARM = [1, 0.62, 0.28],
  COOL = [0.72, 0.85, 1],
  GOLD = [1, 0.55, 0.05],
  RED = [1, 0, 0],
  GREEN = [0, 1, 0],
  BLUE = [0, 0, 1];
// Small fixed pseudo-random numbers, so every export is the same file.
const rand = n => frac(Math.sin(n * 12.9898 + 78.233) * 43758.5453);

// Each section: its name (shown on the preview), length in seconds, a
// crossfade in from the one before (0 = hard cut), and its colour per pixel
// for t seconds into the section. Colours are 0–1 screen values and get the
// gamma curve; `raw` sections are PWM levels sent as they are.
export const SECTIONS = [
  {
    name: 'Wake up, bottom to top',
    seconds: 3,
    fade: 0,
    color: (t, p) => scale(WARM, smooth(t / 2.2 - height(p) * 0.35)),
  },
  { name: 'Colour wheel, whole tree', seconds: 5, fade: 0.6, color: t => hsv(t / 5) },
  {
    name: 'Pastels to white, cool to warm',
    seconds: 3,
    fade: 0.4,
    color: t => (t < 1.8 ? hsv((t / 1.8) * 0.6, 1 - smooth(t / 1.8)) : mix(COOL, WARM, smooth((t - 1.8) / 1.2))),
  },
  // Halving PWM steps down to the very bottom, where cheap pixels flicker or tint.
  {
    name: 'Brightness steps 100% to 0.4%',
    seconds: 4,
    fade: 0.3,
    raw: true,
    color: t => {
      const n = Math.floor(t / 0.4);
      return n > 8 ? BLACK : scale(WHITE, 1 / 2 ** n);
    },
  },
  {
    name: 'Red, green, blue, white',
    seconds: 2,
    fade: 0,
    color: t => [RED, GREEN, BLUE, WHITE][Math.min(3, Math.floor(t / 0.5))],
  },
  // One pixel at a time in data order, the ones already passed left glowing.
  // With up to CHAIN_RUN chained trees these two run through every tree in data
  // order. More trees would make a pixel shorter than two frames, so then every
  // tree runs its own pixels at once and the spoke check becomes tree by tree.
  {
    name: 'Pixel by pixel, in data order',
    seconds: 6,
    fade: 0,
    color: (t, p, trees) => {
      const chain = trees <= CHAIN_RUN,
        all = chain ? trees * VISIBLE : VISIBLE,
        n = Math.floor(t / (6 / all)),
        v = (chain ? p.tree * VISIBLE : 0) + p.i - MINITREE_HIDDEN;
      return v === n ? WHITE : v < n ? hsv(v / all, 1, 0.25) : BLACK;
    },
  },
  {
    name: 'Spoke by spoke',
    seconds: 3,
    fade: 0,
    color: (t, p, trees) => {
      if (trees > CHAIN_RUN) {
        const n = Math.floor(t / (3 / trees));
        return p.tree === n ? hsv(n / trees) : BLACK;
      }
      const all = trees * SPOKES,
        n = Math.floor(t / (3 / all));
      return p.tree * SPOKES + p.spoke === n ? hsv(n / all) : BLACK;
    },
  },
  {
    name: 'Rings up and down',
    seconds: 3,
    fade: 0,
    color: (t, p) => {
      const n = Math.floor(t / (3 / 16)),
        l = n < 8 ? n : 15 - n;
      return p.level === l ? hsv((l / LEVELS) * 0.8 + 0.55) : BLACK;
    },
  },
  // A comet circles up the tree, once per level, then a second one lays a garland behind it.
  {
    name: 'Spiral up: comet',
    seconds: 3,
    fade: 0,
    color: (t, p) => {
      const d = (t / 2.6) * (SPOKES * LEVELS + 8) - spiralPos(p);
      return p.hidden || d < 0 || d > 8
        ? BLACK
        : mix(WHITE, hsv(0.08 - d / 40), clamp(d / 2)).map(v => v * (1 - d / 8) ** 1.5);
    },
  },
  {
    name: 'Spiral up: garland',
    seconds: 3,
    fade: 0.2,
    color: (t, p) => {
      const d = (t / 2.6) * (SPOKES * LEVELS + 2) - spiralPos(p);
      return p.hidden || d < 0
        ? BLACK
        : d < 1
          ? WHITE
          : d < 3
            ? mix(WHITE, GREEN, (d - 1) / 2)
            : mix(GREEN, [0, 0.35, 0.05], clamp((d - 3) / 10));
    },
  },
  {
    name: 'Candy cane spiral',
    seconds: 3,
    fade: 0.5,
    color: (t, p) => (frac(p.angle + height(p) * 1.5 - t * (0.4 + t * 0.2)) < 0.5 ? RED : scale(WHITE, 0.85)),
  },
  {
    name: 'Rainbow spiral',
    seconds: 3,
    fade: 0.5,
    color: (t, p) => hsv(p.angle + height(p) * 0.9 - t * (0.6 + t * 0.25)),
  },
  // A beam turning around the tree, speeding up, over a deep blue.
  {
    name: 'Lighthouse',
    seconds: 4,
    fade: 0.4,
    color: (t, p) => {
      const turn = t * 0.35 + t * t * 0.14,
        d = Math.abs(frac(p.angle - turn + 0.5) - 0.5) * SPOKES;
      return add(scale(BLUE, 0.18), scale(mix(WHITE, [0, 0.8, 1], clamp(d * 0.8)), clamp(1 - d / 2.4) ** 1.5));
    },
  },
  {
    name: 'Twinkle',
    seconds: 4,
    fade: 0.4,
    color: (t, p) => {
      let s = 0;
      for (let k = 0; k < 5; k++) {
        const period = 0.55 + rand(p.i * 7 + k) * 0.9,
          ph = frac(t / period + rand(p.i * 13 + k * 3)),
          cyc = Math.floor(t / period + rand(p.i * 13 + k * 3));
        if (rand(p.i * 31 + cyc * 17 + k) < 0.35) s = Math.max(s, ph < 0.06 ? ph / 0.06 : (1 - ph) ** 3);
      }
      const base = p.level === LEVELS - 1 ? GOLD : scale([0, 0.6, 0.12], 0.3);
      return add(base, scale(WHITE, s));
    },
  },
  {
    name: 'Rising rainbow waves',
    seconds: 4,
    fade: 0.5,
    color: (t, p) =>
      scale(hsv(height(p) * 0.35 - t * 0.5), 0.35 + 0.65 * (0.5 + 0.5 * Math.sin((height(p) - t * 1.1) * 2 * Math.PI))),
  },
  {
    name: 'Red and green, gold star',
    seconds: 3,
    fade: 0.5,
    color: (t, p) => {
      if (p.level === LEVELS - 1) return GOLD;
      const w = smooth((Math.sin((t / 1.5) * 2 * Math.PI) + 1) / 2);
      return p.spoke % 2 ? mix(RED, GREEN, w) : mix(GREEN, RED, w);
    },
  },
  {
    name: 'Flashes',
    seconds: 1.2,
    fade: 0,
    color: t => (frac(t / 0.3) < 0.1 && t < 0.9 ? WHITE : scale(GOLD, clamp((t - 0.9) / 0.3))),
  },
  // All gold, then the spiral runs back down and leaves the tree dark for the loop.
  {
    name: 'Spiral down to dark',
    seconds: 2.8,
    fade: 0,
    color: (t, p) => {
      const d = SPOKES * LEVELS - (t / 2.3) * (SPOKES * LEVELS + 3) - spiralPos(p);
      return d >= 0 ? GOLD : d > -3 ? scale(mix(GOLD, WHITE, 0.6), 1 + d / 3) : BLACK;
    },
  },
];
let at = 0;
for (const s of SECTIONS) {
  s.start = at;
  at += s.seconds;
}
if (Math.abs(at - TEST_SECONDS) > 1e-9) throw new Error(`Mini tree test sections add up to ${at} s`);

export function sectionAt(t) {
  let k = SECTIONS.length - 1;
  while (k > 0 && SECTIONS[k].start > t + 1e-9) k--;
  return k;
}

// One frame: TREE_PIXELS × [r,g,b] bytes per tree, gamma applied (except raw
// sections), the hidden spares always black. `trees` chained trees play the
// same show side by side, except the pixel and spoke checks, which run
// through all of them in data order.
export function testFrame(
  k,
  { gamma = 2.2, brightness = 100, trees = 1 } = {},
  out = new Uint8Array(trees * TREE_PIXELS * 3),
) {
  const t = k / TEST_FPS,
    n = sectionAt(t),
    s = SECTIONS[n],
    prev = SECTIONS[n - 1],
    local = t - s.start,
    fade = s.fade && prev ? smooth(local / s.fade) : 1;
  const byte = (v, raw) => Math.round((255 * (raw ? v : Math.pow(clamp(v), gamma)) * brightness) / 100);
  for (let tree = 0; tree < trees; tree++)
    for (const q of TREE) {
      const p = { ...q, tree },
        o = tree * TREE_PIXELS + q.i;
      if (p.hidden) {
        out.fill(0, o * 3, o * 3 + 3);
        continue;
      }
      let c = s.color(local, p, trees);
      // Crossfades mix screen values; a raw section next to a gamma one mixes in PWM.
      if (fade < 1) {
        const pc = prev.color(t - prev.start, p, trees);
        c =
          s.raw || prev.raw
            ? mix(
                prev.raw ? pc : pc.map(v => Math.pow(clamp(v), gamma)),
                s.raw ? c : c.map(v => Math.pow(clamp(v), gamma)),
                fade,
              )
            : mix(pc, c, fade);
        for (let j = 0; j < 3; j++) out[o * 3 + j] = byte(c[j], s.raw || prev.raw);
        continue;
      }
      for (let j = 0; j < 3; j++) out[o * 3 + j] = byte(c[j], s.raw);
    }
  return out;
}

// The whole test for `trees` chained trees, placed at a port's first channel in a sequence of `channels`
// channels (every other channel black), one Uint8Array per frame.
export function renderTreeTest({ trees = 1, channels = trees * TREE_PIXELS * 3, start = 1, ...options } = {}) {
  const len = trees * TREE_PIXELS * 3;
  if (start < 1 || start - 1 + len > channels) throw new Error('The trees do not fit in the sequence');
  return Array.from({ length: TEST_FRAMES }, (_, k) => {
    const f = new Uint8Array(channels);
    testFrame(k, { ...options, trees }, f.subarray(start - 1, start - 1 + len));
    return f;
  });
}
