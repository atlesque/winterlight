import { BULBS, noise, hash, clamp, smooth } from './field.js';
import {
  travel,
  wave,
  twinkle,
  mixed,
  calmLoop,
  CALM_SECONDS,
  GOLD,
  AMBER,
  EMBER,
  RED,
  CREAM,
  SNOW,
  ICE,
  BLUE,
  NIGHT,
  PINE,
  GREEN,
  LEAF,
  TEAL,
  VIOLET,
} from './calm.js';
import { PROP_LAYOUT, HOUSE } from '../house.js';

// The second loop between shows. Where the idle loop gives every prop its own
// movement, this one treats the whole house as one picture and lets three
// scenes melt into each other: snow falls, northern lights drift over, and
// candlelight warms the house. Each change has a direction: the northern lights
// rise from the garden, the warmth spreads from the front door, and the cold
// settles from the roof down.
const T = CALM_SECONDS,
  SCENE = T / 3,
  HEIGHT = 5;
const door = HOUSE.door;
// Canes keep their stripes in the snow and by candlelight, climbing very slowly.
const stripe = (p, t) => smooth(wave(p.k / 7 - travel(t, 5) - p.unit * 0.31) * 1.6 - 0.3);
// The star's own shimmer, wandering round its points.
const shimmer = (p, t) => noise((p.k / p.n) * 6 - travel(t, 6), 0, travel(t, 8), 6, 8, 71);

// Snow: soft flakes sink through the whole house, one stream per 40 cm of its
// width, swaying a little, each with a fading trail above it.
const COLUMN = 0.4,
  GAP = 1.7;
const streams = new Map();
function stream(c, layer) {
  const key = c * 2 + layer;
  if (!streams.has(key)) {
    const r = hash(c, layer, 21);
    streams.set(key, {
      r,
      sways: 5 + Math.floor(r * 3),
      falls: 5 + Math.floor(hash(c, layer, 23) * 2),
      x: (c + 0.5) * COLUMN + (hash(c, layer, 22) - 0.5) * 0.2,
    });
  }
  return streams.get(key);
}
function flakes(p, t) {
  // The garden and the facade are different depths, so each has its own snow.
  const layer = p.z > 0.29 ? 1 : 0,
    x = p.x + p.z * 0.8 * layer,
    at = x / COLUMN;
  let most = 0;
  for (let c = Math.floor(at) - 1; c <= Math.floor(at) + 1; c++) {
    const { r, sways, falls, x: middle } = stream(c, layer),
      sway = 0.14 * Math.sin(2 * Math.PI * (travel(t, sways) + r));
    const across = (x - middle - sway) / 0.2;
    if (Math.abs(across) >= 1) continue;
    // Height above the flake, wrapped to the next one up the stream.
    const above = (((p.y + travel(t, falls) * GAP + r * GAP) % GAP) + GAP) % GAP;
    const down = above < 0.8 ? 1 - smooth(above / 0.8) : smooth((above - (GAP - 0.34)) / 0.34);
    most = Math.max(most, down * (1 - across * across) ** 2);
  }
  return most;
}
const SNOW_BASE = { wreath: PINE, minitree: PINE, peace: ICE, treeStrip: BLUE };
function snow(p, t) {
  const flake = flakes(p, t),
    drift = noise(p.x * 0.9 - travel(t, 6), p.y * 0.9, travel(t, 6), 6, 6, 31),
    frost = twinkle(p, t, 0.35, 5, 31);
  if (p.kind === 'letter')
    return [0.47 + 0.11 * flake + 0.1 * frost, mixed(ICE, SNOW, 0.3 + 0.5 * flake + 0.4 * frost)];
  if (p.kind === 'star') {
    const s = shimmer(p, t);
    return [0.38 + 0.2 * s + 0.08 * frost, mixed(ICE, SNOW, s)];
  }
  // Snow lies on the top of the circles.
  const base = p.kind === 'cane' ? mixed(RED, SNOW, stripe(p, t) * 0.8) : (SNOW_BASE[p.kind] ?? NIGHT),
    lies = p.kind === 'wreath' ? smooth((p.y - PROP_LAYOUT.wreaths[p.id].y) / 0.2 - 0.1) * 0.7 : 0;
  const white = clamp(Math.max(flake, frost * 0.8, lies));
  return [0.24 + 0.14 * drift + 0.28 * flake + 0.14 * frost + 0.16 * lies, mixed(base, SNOW, white)];
}

// Northern lights: curtains fold slowly along the house, green low down,
// turning teal and violet towards the roof, with fine rays in them.
function aurora(p, t) {
  const x = p.x + p.z * 0.25,
    fold = noise(x * 0.45 - travel(t, 5), p.y * 0.25, travel(t, 6), 5, 6, 41),
    bend = x + 1.7 * (fold - 0.5);
  const curtain = smooth(noise(bend * 0.8 + travel(t, 4), p.y * 0.25 + p.z * 0.2, travel(t, 5), 4, 5, 42) * 2 - 0.5),
    rays = noise(bend * 4 + travel(t, 8), p.y * 2.5 + p.z * 3, travel(t, 10), 8, 10, 43);
  const high = clamp(p.y / HEIGHT + 1.3 * (fold - 0.5) + 0.2),
    sky = high < 0.5 ? mixed(GREEN, TEAL, smooth(high * 2)) : mixed(TEAL, VIOLET, smooth(high * 2 - 1));
  if (p.kind === 'letter') return [0.5 + 0.08 * curtain + 0.06 * rays, mixed(sky, SNOW, 0.35 + 0.25 * high)];
  if (p.kind === 'star') {
    const s = shimmer(p, t);
    return [0.38 + 0.2 * s + 0.05 * curtain, mixed(sky, SNOW, 0.45 + 0.5 * s)];
  }
  // Green looks brightest to the eye, so the garden gets a little less.
  return [
    (0.16 + 0.24 * curtain + 0.22 * rays * (0.5 + 0.5 * curtain)) * (0.74 + 0.36 * high),
    mixed(sky, p.y < 1.2 ? LEAF : SNOW, 0.35 * rays * curtain),
  ];
}

// Candlelight: the whole house breathes out from the front door, and every few
// pixels burn as their own small flame.
const CANDLE_BASE = { wreath: PINE, minitree: EMBER };
function candle(p, t) {
  const far = Math.hypot(p.x - door.x, p.y - 1.1, p.z * 0.6),
    breath = wave(far * 0.2 - travel(t, 5)),
    flame = noise(p.k * 0.45 + p.unit * 7.3, p.y * 2, travel(t, 18), 4096, 18, 51);
  const warm = smooth(0.55 * breath + 0.75 * flame - 0.15);
  if (p.kind === 'letter') return [0.49 + 0.07 * breath + 0.06 * flame, mixed(AMBER, CREAM, 0.35 + 0.5 * warm)];
  if (p.kind === 'star') {
    const s = shimmer(p, t);
    return [0.36 + 0.1 * breath + 0.18 * s, mixed(GOLD, CREAM, s)];
  }
  const level = 0.2 + 0.11 * breath + 0.21 * flame;
  if (p.kind === 'cane') return [level, mixed(RED, CREAM, stripe(p, t) * 0.75)];
  return [level, mixed(CANDLE_BASE[p.kind] ?? AMBER, p.kind === 'wreath' ? LEAF : GOLD, warm * 0.9)];
}

// When each pixel starts to change into each scene, in seconds. A change takes
// TURN seconds to cross the house and MELT seconds at one pixel.
const TURN = 4.5,
  MELT = 5;
const PLACE = BULBS.map(p => {
  const ragged = (noise(p.x * 1.3, p.y * 1.3 + p.z, 0, 4096, 4096, 61) - 0.5) * 2.5;
  // Into the snow from the roof down (this one runs over the seam), into the
  // northern lights from the garden up, into the candlelight from the front door out.
  return [1 - p.y / HEIGHT, p.y / HEIGHT, clamp(Math.hypot(p.x - door.x, p.y - 1.1, p.z * 0.7) / 5.5)].map(
    (late, k) => k * SCENE - 1 + late * TURN + ragged,
  );
});
const changed = (t, own) => smooth((((t - own + T * 1.5) % T) - T / 2) / MELT);
const SCENES = [snow, aurora, candle];
function paint(p, t) {
  // A scene is there from its own change until the next one's.
  const into = PLACE[p.i].map(own => changed(t, own));
  const share = into.map((v, k) => v * (1 - into[(k + 1) % 3]));
  let level = 0;
  const color = [0, 0, 0];
  share.forEach((s, k) => {
    if (s <= 0) return;
    const [l, c] = SCENES[k](p, t);
    level += s * l;
    for (let j = 0; j < 3; j++) color[j] += s * l * c[j];
  });
  for (let j = 0; j < 3; j++) color[j] /= level;
  // Two different colours halfway mixed look dimmer than either, so lift them a little.
  return [level * (1 + 0.25 * (1 - Math.max(...share))), color, color, 0];
}

export const winterPixels = calmLoop(paint);
export const WINTER = {
  id: 'winter',
  name: 'Winter night',
  seconds: T,
  loop: true,
  summary: 'Snow, northern lights and candlelight in turn',
  about: `A second ${T} s loop for between shows. The whole house is one picture with three scenes of about ${SCENE} s: snow sinks through every prop, northern lights drift over in green, teal and violet, and candlelight breathes out from the front door. The northern lights rise from the garden, the warmth spreads from the door and the cold settles from the roof down. The letters stay evenly lit throughout.`,
  pixels: winterPixels,
};
