import { BULBS, hash, clamp, mix } from './field.js';

// What the loops between shows share: one length, one set of limits and
// colours, and the small movements they are made of.
export const CALM_SECONDS = 60;
// Brightest and dimmest a pixel gets, and the most a colour may change in a second (screen values).
export const CALM_MAX = 0.78,
  CALM_MIN = 0.1,
  CALM_RATE = 0.6;
// What every pixel of a letter holds at least, so the words can always be read:
// red, green and gold letters. Red looks darker to the eye, so it gets more.
export const LETTER_BASE = [0.63, 0.44, 0.47];

export const GOLD = [1, 0.74, 0.34],
  AMBER = [1, 0.52, 0.15],
  EMBER = [1, 0.27, 0.08],
  RED = [1, 0.13, 0.1],
  ROSE = [1, 0.42, 0.34],
  CREAM = [1, 0.88, 0.66],
  SNOW = [0.86, 0.93, 1],
  ICE = [0.6, 0.8, 1],
  BLUE = [0.22, 0.4, 1],
  NIGHT = [0.17, 0.32, 0.95],
  PINE = [0.08, 0.62, 0.26],
  GREEN = [0.1, 0.95, 0.36],
  LEAF = [0.45, 1, 0.42],
  TEAL = [0.1, 0.9, 0.75],
  VIOLET = [0.6, 0.3, 1];

export const TAU = 2 * Math.PI;
const T = CALM_SECONDS;
// Moves through whole noise cells a loop, so it ends where it began.
export const travel = (t, cells) => (cells * t) / T;
// A soft cosine wave, 0 to 1; phase in turns.
export const wave = phase => 0.5 + 0.5 * Math.cos(TAU * phase);
export const mixed = (a, b, s) => [mix(a[0], b[0], s), mix(a[1], b[1], s), mix(a[2], b[2], s)];
// Some pixels swell up and sink back over a few seconds, each at its own moment.
export function twinkle(p, t, share, length = 4, seed = 0) {
  const at = hash(p.i, seed, 7),
    own = length * (0.75 + 0.5 * p.r3);
  if (at >= share) return 0;
  const since = (((t - p.r2 * T) % T) + T) % T;
  return since < own ? Math.sin((Math.PI * since) / own) ** 2 : 0;
}

// Turns a painter into a sequence's pixels(t, rgb): paint(p, t) returns
// [level, colour a, colour b, share of b] for one pixel at t seconds, and
// pixels() fills rgb with three screen values a bulb, in BULBS order, looped.
export const calmLoop =
  paint =>
  (t, rgb = new Float32Array(BULBS.length * 3)) => {
    t = ((t % T) + T) % T;
    for (const p of BULBS) {
      const o = p.i * 3;
      if (p.hidden) {
        rgb[o] = rgb[o + 1] = rgb[o + 2] = 0;
        continue;
      }
      const [level, a, b, s] = paint(p, t),
        l = clamp(level, CALM_MIN, CALM_MAX);
      for (let c = 0; c < 3; c++) rgb[o + c] = l * mix(a[c], b[c], s);
    }
    return rgb;
  };
