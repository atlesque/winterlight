import { OWN_CHANNELS } from '../props.js';
import { BULBS, SCREEN_GAMMA } from '../sequences/field.js';
import { SHOW_BRIGHTNESS, FSEQ_FPS, FSEQ_FRAMES, TOTAL_CHANNELS, cueFrameAt } from './plan.js';
import { WIRING } from '../wiring/plan.js';
import { prepareOriginalCues } from '../original/cues.js';

// The show as Falcon Player plays it: the detected cue file or a generated
// sequence turned into one RGB value per pixel per 25 ms frame. fseq.js writes
// them to a file with Node, src/listen/worker.js in the browser.

// Every pixel in sequence order: the facade controller's ports, then the garden
// one's, each chain in data order, each prop's bulbs in the order src/props.js
// wires them. So pixel i owns channels 3i+1..3i+3, as on the software page.
const byId = Object.fromEntries(OWN_CHANNELS.map((c, i) => [c.id, { ...c, index: i }]));
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const PIXELS = WIRING.zones.flatMap(z =>
  z.channelOrder.flatMap(p =>
    p.props.flatMap(prop => {
      const c = byId[prop.id];
      return c.bulbs.map(b => ({ channel: c.index, rgb: hex(b.color), tone: b.tone, hidden: !!b.hidden }));
    }),
  ),
);

// What the camera saw becomes what the pixels show: a bulb is lit when its
// channel is on (and, on the two-colour strips, when the channel's colour
// includes the bulb's yellow or blue); its colour is scaled by the channel's
// detected level, then by an overall brightness, and made linear for the
// LEDs with a gamma curve (the colours and levels are screen values, a
// WS2811's PWM is linear). Off is black: real pixels have no faint glow.
// Hidden pixels (each mini tree's two spares under its base) are always black:
// they hold their place in the chain, so every tree after them stays aligned.
export const DEFAULT_OPTIONS = { gamma: 2.2, brightness: SHOW_BRIGHTNESS };
export function lookup({ gamma, brightness }) {
  // One table per colour value and level: table[level*256+value] = output byte.
  const table = new Uint8Array(101 * 256);
  for (let l = 0; l <= 100; l++)
    for (let v = 0; v < 256; v++)
      table[l * 256 + v] = Math.round((255 * Math.pow(((v / 255) * l) / 100, gamma) * brightness) / 100);
  return table;
}

// Fills `out` (TOTAL_CHANNELS bytes) for one cue frame's states and levels.
export function renderFrame(states, levels, table, out = new Uint8Array(TOTAL_CHANNELS)) {
  PIXELS.forEach((p, i) => {
    const v = states[p.channel],
      lit = !p.hidden && v && (!p.tone || v & p.tone),
      row = lit ? levels[p.channel] * 256 : 0;
    out[i * 3] = table[row + p.rgb[0]];
    out[i * 3 + 1] = table[row + p.rgb[1]];
    out[i * 3 + 2] = table[row + p.rgb[2]];
  });
  return out;
}

// All FSEQ_FRAMES frames, one Uint8Array of TOTAL_CHANNELS bytes per frame.
export function renderShow(cueData, options = {}) {
  const o = { ...DEFAULT_OPTIONS, ...options },
    cues = prepareOriginalCues(cueData, OWN_CHANNELS),
    table = lookup(o);
  const frames = [];
  for (let k = 0; k < FSEQ_FRAMES; k++) {
    const f = cueFrameAt(k),
      at = f * cues.count;
    frames.push(
      renderFrame(cues.states.subarray(at, at + cues.count), cues.levels.subarray(at, at + cues.count), table),
    );
  }
  return frames;
}

// A generated sequence (src/sequences/) at FSEQ_FPS: its pixels(t) gives every
// bulb a colour in screen values, put through the same gamma as the 3D page.
// Near black one step of a pixel's 255 is a visible jump, so each pixel rounds
// at its own point: in a slow fade neighbours step at different moments.
const firstBulb = {};
BULBS.forEach(b => {
  firstBulb[b.channel] ??= b.i;
});
const BULB_OF = (() => {
  const seen = {};
  return PIXELS.map(p => {
    seen[p.channel] ??= 0;
    return firstBulb[p.channel] + seen[p.channel]++;
  });
})();
export const frameCount = sequence => Math.round(sequence.seconds * FSEQ_FPS);
// All its frames, or those from `from` up to `to`.
export function renderSequence(
  sequence,
  { gamma = SCREEN_GAMMA, brightness = SHOW_BRIGHTNESS, from = 0, to = frameCount(sequence) } = {},
) {
  const rgb = new Float32Array(BULBS.length * 3),
    frames = [];
  for (let k = from; k < to; k++) {
    sequence.pixels(k / FSEQ_FPS, rgb);
    const out = new Uint8Array(TOTAL_CHANNELS);
    PIXELS.forEach((p, i) => {
      if (p.hidden) return;
      const b = BULB_OF[i],
        at = 0.25 + BULBS[b].r1 * 0.5;
      for (let c = 0; c < 3; c++)
        out[i * 3 + c] = Math.min(255, Math.floor((255 * rgb[b * 3 + c] ** gamma * brightness) / 100 + at));
    });
    frames.push(out);
  }
  return frames;
}

// The other way round: a frame of a Falcon Player file as colours for the 3D page, in `rgb` (every bulb's three
// screen values).
const SCREEN = Float32Array.from({ length: 256 }, (_, v) =>
  Math.min(1, ((v / 255) * (100 / SHOW_BRIGHTNESS)) ** (1 / SCREEN_GAMMA)),
);
export function frameToScreen(frame, rgb) {
  PIXELS.forEach((p, i) => {
    if (!p.hidden) for (let c = 0; c < 3; c++) rgb[BULB_OF[i] * 3 + c] = SCREEN[frame[i * 3 + c]];
  });
  return rgb;
}
