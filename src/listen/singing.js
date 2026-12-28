import { eachFrame, hann } from './fft.js';
import { halfRate } from './pitch.js';
import { medians } from './spectra.js';

// How loud the singing is, about eleven times a second. Over a long window an instrument is a steady line in the
// spectrum, while a voice keeps moving, so what differs from the usual of the second and a half around it is mostly voice.
const SIZE = 4096,
  HOP = 1024,
  RATE = 11025,
  LOW = Math.round((200 * SIZE) / RATE),
  HIGH = Math.round((4000 * SIZE) / RATE);
export const SINGING_RATE = RATE / HOP;

// sound is the ringing part of the song at 44.1 kHz.
export function singing(sound) {
  const x = halfRate(halfRate(sound)),
    frames = 1 + Math.floor(x.length / HOP),
    wide = HIGH - LOW,
    loud = new Float32Array(frames * wide), // row by row per bin, as the medians run over time
    out = new Float32Array(frames),
    line = new Float32Array(frames);
  eachFrame(x, { size: SIZE, hop: HOP, to: frames, window: hann(SIZE), lead: SIZE / 2 }, (f, re, im) => {
    for (let k = 0; k < wide; k++) loud[k * frames + f] = Math.sqrt(re[LOW + k] ** 2 + im[LOW + k] ** 2);
  });
  for (let k = 0; k < wide; k++) {
    medians(loud, k * frames, 1, frames, line, 8);
    for (let f = 0; f < frames; f++) out[f] += Math.max(0, loud[k * frames + f] ** 2 - line[f] ** 2);
  }
  return out;
}
