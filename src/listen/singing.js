import { eachFrame, hann } from './fft.js';
import { halfRate } from './pitch.js';
import { medians } from './spectra.js';

// How loud the singing is, about 21 times a second. A singer stands in the middle of a recording, and guitars and
// keyboards mostly at its sides; an instrument is a steady line in the spectrum, while a voice keeps moving; and a drum
// fills all of it at once. What is left without those three is mostly voice.
const SIZE = 2048,
  HOP = 1024,
  RATE = 22050,
  LOW = Math.round((200 * SIZE) / RATE),
  HIGH = Math.round((5000 * SIZE) / RATE),
  WIDE = HIGH - LOW,
  SIDES = 3, // how much louder than the sides the middle has to be, in power
  STEADY = 0.5, // the share of a steady line that is taken away
  MONO = 0.01; // with less than this at the sides they tell nothing, and all of a steady line goes
export const SINGING_RATE = RATE / HOP;

// left and right are the song at 44.1 kHz.
export function singing(left, right) {
  const middle = new Float32Array(left.length),
    sides = new Float32Array(left.length);
  let inside = 0,
    outside = 0;
  for (let i = 0; i < left.length; i++) {
    middle[i] = (left[i] + right[i]) / 2;
    sides[i] = (left[i] - right[i]) / 2;
    inside += middle[i] ** 2;
    outside += sides[i] ** 2;
  }
  const x = halfRate(middle),
    steady = outside < MONO * inside ? 1 : STEADY,
    frames = 1 + Math.floor(x.length / HOP),
    power = new Float32Array(frames * WIDE), // row by row per bin, as the medians run over time
    each = (sound, share) =>
      eachFrame(sound, { size: SIZE, hop: HOP, to: frames, window: hann(SIZE), lead: SIZE / 2 }, (f, re, im) => {
        for (let k = 0; k < WIDE; k++) power[k * frames + f] += share * (re[LOW + k] ** 2 + im[LOW + k] ** 2);
      });
  each(x, 1);
  each(halfRate(sides), -SIDES);
  const loud = power.map(v => Math.sqrt(Math.max(0, v))),
    line = new Float32Array(frames),
    row = new Float32Array(WIDE),
    hit = new Float32Array(WIDE),
    out = new Float32Array(frames);
  for (let k = 0; k < WIDE; k++) {
    medians(loud, k * frames, 1, frames, line, 8);
    for (let f = 0; f < frames; f++) loud[k * frames + f] = Math.max(0, loud[k * frames + f] - steady * line[f]);
  }
  for (let f = 0; f < frames; f++) {
    for (let k = 0; k < WIDE; k++) row[k] = loud[k * frames + f];
    medians(row, 0, 1, WIDE, hit, 8);
    for (let k = 0; k < WIDE; k++) out[f] += Math.max(0, row[k] - hit[k]) ** 2;
  }
  return out;
}
