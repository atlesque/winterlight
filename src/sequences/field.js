import { OWN_CHANNELS } from '../props.js';

// What generated sequences are built from: every pixel of our house with its
// place on its prop, and noise that repeats, so motion can wander like
// something alive and still loop without a seam.
//
// Colours are screen values from 0 to 1, as in a photo of the house. The 3D
// scene and the Falcon Player export both put them through SCREEN_GAMMA, so
// what you see on the page is what the pixels do.
export const SCREEN_GAMMA = 2.2;

// A repeatable random number from 0 to 1 for a whole-number key.
export function hash(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Every pixel in OWN_CHANNELS order, which is also the 3D scene's bulb order.
// k and n are its number on the prop and the prop's pixel count, unit is the
// prop's number among its kind.
const units = {};
export const BULBS = OWN_CHANNELS.flatMap((c, channel) => {
  const unit = (units[c.kind] = (units[c.kind] ?? -1) + 1);
  return c.bulbs.map((b, k) => ({
    channel,
    id: c.id,
    kind: c.kind === 'strip' ? c.id : c.kind,
    unit,
    k,
    n: c.bulbs.length,
    x: b.pos[0],
    y: b.pos[1],
    z: b.pos[2],
    color: b.color,
    hidden: !!b.hidden,
  }));
}).map((b, i) => ({ ...b, i, r1: hash(i, 1), r2: hash(i, 2), r3: hash(i, 3) }));

const mod = (a, n) => ((a % n) + n) % n;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = x => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};
export const mix = (a, b, t) => a + (b - a) * t;

// Smooth 3D noise from 0 to 1, averaging about a half. x repeats every px
// cells and z every pz cells, both whole numbers. To let it drift, move x by a
// multiple of px over the loop; to let it change in place, move z by pz.
const GX = [1, -1, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0],
  GY = [1, 1, -1, -1, 0, 0, 0, 0, 1, -1, 1, -1],
  GZ = [0, 0, 0, 0, 1, 1, -1, -1, 1, 1, -1, -1];
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const corner = (X, Y, Z, x, y, z) => {
  const g = Math.floor(hash(X, Y, Z) * 12);
  return GX[g] * x + GY[g] * y + GZ[g] * z;
};
export function noise(x, y, z, px, pz, seed = 0) {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z),
    fx = x - X,
    fy = y - Y,
    fz = z - Z,
    u = fade(fx),
    v = fade(fy),
    w = fade(fz);
  const X0 = mod(X, px) + seed * 131,
    X1 = mod(X + 1, px) + seed * 131,
    Z0 = mod(Z, pz),
    Z1 = mod(Z + 1, pz);
  const low = mix(
    mix(corner(X0, Y, Z0, fx, fy, fz), corner(X1, Y, Z0, fx - 1, fy, fz), u),
    mix(corner(X0, Y + 1, Z0, fx, fy - 1, fz), corner(X1, Y + 1, Z0, fx - 1, fy - 1, fz), u),
    v,
  );
  const high = mix(
    mix(corner(X0, Y, Z1, fx, fy, fz - 1), corner(X1, Y, Z1, fx - 1, fy, fz - 1), u),
    mix(corner(X0, Y + 1, Z1, fx, fy - 1, fz - 1), corner(X1, Y + 1, Z1, fx - 1, fy - 1, fz - 1), u),
    v,
  );
  return clamp(0.5 + 0.62 * mix(low, high, w));
}
