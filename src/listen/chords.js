import { bands, eachFrame, hann, through } from './fft.js';

// Major and minor chords the way madmom's CNNChordFeatureProcessor and CRFChordRecognitionProcessor find them
// (Korzeniowski and Widmer): a small convolutional network looks at 2.2 s around every tenth of a second, and a
// chain model picks the chords that follow each other best.
const HOP = 4410,
  SIZE = 8192,
  AROUND = 11, // silent frames the network needs before and after the song
  LOSS = AROUND * 2;
export const CHORD_RATE = 10,
  CHORD_PIECE = 200; // frames for one worker at a time; pieces overlap, so the result is the same as in one go

export function chordFeatures(samples, model) {
  const frames = Math.ceil(samples.length / HOP),
    shape = model.shape('chords.bank'),
    bank = bands(shape, model.get('chords.bank')),
    width = bank.length,
    data = new Float32Array((frames + LOSS) * width),
    loud = new Float64Array(SIZE / 2),
    window = hann(SIZE, true).map(v => v / 32767);
  eachFrame(samples, { size: SIZE, hop: HOP, to: frames, window }, (f, re, im) => {
    for (let i = 0; i < SIZE / 2; i++) loud[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
    for (let b = 0; b < width; b++) data[(f + AROUND) * width + b] = Math.log10(1 + through(bank[b], loud));
  });
  return { data, frames, width };
}
// The part of the features that chord frames `from` to `to` depend on.
export const chordPiece = ({ data, width }, from, to) => ({
  data: data.slice(from * width, (to + LOSS) * width),
  frames: to - from,
  width,
});

// One layer: every output is the product of a small patch with the layer's weights, scaled, and never below zero.
function convolve(x, rows, columns, depth, model, k) {
  const [out, high, wide] = model.shape(`chords.${k}.weights`),
    weights = model.get(`chords.${k}.weights`),
    scale = model.get(`chords.${k}.scale`),
    shift = model.get(`chords.${k}.shift`),
    r = rows - high + 1,
    c = columns - wide + 1,
    y = new Float32Array(r * c * out),
    run = wide * depth,
    patch = new Float32Array(high * run);
  for (let i = 0; i < r; i++)
    for (let j = 0; j < c; j++) {
      for (let h = 0; h < high; h++) {
        const at = ((i + h) * columns + j) * depth;
        patch.set(x.subarray(at, at + run), h * run);
      }
      for (let o = 0, w = 0; o < out; o++) {
        let a = 0,
          b = 0,
          d = 0,
          e = 0;
        // Four sums side by side: patches are always a multiple of four, except in the first layer.
        const n = patch.length - (patch.length % 4);
        let p = 0;
        for (; p < n; p += 4, w += 4) {
          a += patch[p] * weights[w];
          b += patch[p + 1] * weights[w + 1];
          d += patch[p + 2] * weights[w + 2];
          e += patch[p + 3] * weights[w + 3];
        }
        for (; p < patch.length; p++, w++) a += patch[p] * weights[w];
        y[(i * c + j) * out + o] = Math.max(0, (a + b + d + e) * scale[o] + shift[o]);
      }
    }
  return [y, r, c, out];
}
// The louder of every two neighbours in pitch.
function halve([x, rows, columns, depth]) {
  const c = columns >> 1,
    y = new Float32Array(rows * c * depth);
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < c; j++)
      for (let d = 0; d < depth; d++) {
        const at = (i * columns + 2 * j) * depth + d;
        y[(i * c + j) * depth + d] = Math.max(x[at], x[at + depth]);
      }
  return [y, rows, c, depth];
}

// 128 numbers per chord frame, from which the chain model reads the chord.
export function hearChords({ data, frames, width }, model) {
  let x = [data, frames + LOSS, width, 1];
  for (let k = 0; k < 7; k++) {
    x = convolve(...x, model, k);
    if (k === 3 || k === 5) x = halve(x);
  }
  const [y, , columns, depth] = x,
    out = new Float32Array(frames * depth);
  for (let f = 0; f < frames; f++)
    for (let i = 0; i < 3 * columns; i++)
      for (let d = 0; d < depth; d++) out[f * depth + d] += y[(f * columns + i) * depth + d] / (3 * columns);
  return out;
}

const NAMES = ['A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#'];
// The chords through the song: { from, to, root, minor }, with the parts without a chord left out.
export function nameChords(features, model) {
  const [depth, states] = model.shape('chords.crf.W'),
    [pi, tau, c, A, W] = ['pi', 'tau', 'c', 'A', 'W'].map(n => model.get(`chords.crf.${n}`)),
    frames = features.length / depth,
    from = new Uint8Array(frames * states);
  let old = Float64Array.from(pi);
  for (let f = 0; f < frames; f++) {
    const now = new Float64Array(states);
    for (let s = 0; s < states; s++) {
      let best = -Infinity;
      for (let q = 0; q < states; q++)
        if (old[q] + A[q * states + s] > best) {
          best = old[q] + A[q * states + s];
          from[f * states + s] = q;
        }
      let v = c[s] + best;
      for (let d = 0; d < depth; d++) v += features[f * depth + d] * W[d * states + s];
      now[s] = v;
    }
    old = now;
  }
  const last = old.map((v, s) => v + tau[s]),
    path = new Uint8Array(frames);
  let s = last.indexOf(Math.max(...last));
  for (let f = frames - 1; f >= 0; f--) {
    path[f] = s;
    s = from[f * states + s];
  }
  const chords = [];
  for (let f = 0; f < frames;) {
    const start = f,
      chord = path[f];
    while (f < frames && path[f] === chord) f++;
    if (chord < 24)
      chords.push({ from: start / CHORD_RATE, to: f / CHORD_RATE, root: NAMES[chord % 12], minor: chord >= 12 });
  }
  return chords;
}
