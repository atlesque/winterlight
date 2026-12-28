import { eachFrame, fft, hann } from './fft.js';

// Splits a song into what rings (harmonic) and what hits (drums), as librosa.decompose.hpss does: a ringing tone is a
// line along time in the spectrum, a hit a line along pitch, and a running median keeps one or the other.
export const SIZE = 2048,
  HOP = 441,
  RATE = 100,
  BINS = SIZE / 2 + 1;
const REACH = 15, // frames or bins the medians look to either side
  MARGIN = 2, // how much louder than the ringing a hit has to be
  FREQUENCY = k => (k * 44100) / SIZE;
export const PIECE = 1200; // frames for one worker at a time

// The bins between two frequencies, as [first, one past the last].
const span = (low, high) => [Math.ceil((low * SIZE) / 44100), Math.ceil((high * SIZE) / 44100)];
// What each drum is recognised by.
export const HITS = { kick: span(30, 120), body: span(160, 260), snare: span(1200, 5000), hats: span(7000, 15000) };
const RINGING = [Math.floor((200 * SIZE) / 44100) + 1, Math.ceil((2000 * SIZE) / 44100)];

// The running median of 2 * reach + 1 values at x[at + k * step], mirrored at the ends, written to out[k].
export function medians(x, at, step, count, out, reach = REACH) {
  const sorted = new Float32Array(2 * reach + 1),
    wide = sorted.length,
    mirror = k => (k < 0 ? -k - 1 : k >= count ? 2 * count - k - 1 : k),
    value = k => x[at + Math.max(0, Math.min(count - 1, mirror(k))) * step];
  for (let i = 0; i < wide; i++) sorted[i] = value(i - reach);
  sorted.sort();
  out[0] = sorted[reach];
  for (let k = 1; k < count; k++) {
    // One value leaves and one comes in; only what lies between them moves.
    const gone = value(k - reach - 1),
      come = value(k + reach);
    let i = 0,
      top = wide - 1;
    while (i < top) {
      const m = (i + top) >> 1;
      if (sorted[m] < gone) i = m + 1;
      else top = m;
    }
    if (come > gone) for (; i < wide - 1 && sorted[i + 1] < come; i++) sorted[i] = sorted[i + 1];
    else for (; i > 0 && sorted[i - 1] > come; i--) sorted[i] = sorted[i - 1];
    sorted[i] = come;
    out[k] = sorted[reach];
  }
}

// Triangles on the ear's scale, 128 of them, as librosa.filters.mel makes them.
function melBank(count = 128) {
  const knee = 1000 / (200 / 3),
    mel = f => (f < 1000 ? f / (200 / 3) : knee + Math.log(f / 1000) / (Math.log(6.4) / 27)),
    hertz = m => (m < knee ? (m * 200) / 3 : 1000 * Math.exp((m - knee) * (Math.log(6.4) / 27))),
    top = mel(22050),
    edges = Array.from({ length: count + 2 }, (_, k) => hertz((top * k) / (count + 1)));
  return Array.from({ length: count }, (_, b) => {
    const [low, mid, high] = edges.slice(b, b + 3),
      from = Math.ceil((low * SIZE) / 44100),
      to = Math.min(BINS, Math.floor((high * SIZE) / 44100) + 1);
    return {
      from,
      w: Array.from({ length: Math.max(0, to - from) }, (_, k) => {
        const f = FREQUENCY(from + k);
        return (Math.max(0, Math.min((f - low) / (mid - low), (high - f) / (high - mid))) * 2) / (high - low);
      }),
    };
  });
}

// The samples that frames `from` to `to` of a song of `total` frames need, silence around the song included.
export function samplesFor(samples, from, to, total) {
  const at = Math.max(0, from - REACH) * HOP - SIZE / 2,
    piece = new Float32Array(Math.min(total, to + REACH) * HOP + SIZE - HOP - SIZE / 2 - at),
    lead = Math.max(0, -at);
  piece.set(samples.subarray(at + lead, at + piece.length), lead);
  return piece;
}

const bank = melBank(),
  window = hann(SIZE);
// What frames `from` to `to` of a song of `total` frames hold, from samplesFor():
//   hits     per frame the strength of the drums in every bin of HITS, side by side
//   loudest  the strongest drum in any bin
//   ringing  per frame how loud the ringing part is between 200 and 2000 Hz
//   mel      per frame the power in 128 bands
//   sound    the ringing part as sound, to lay over that of the pieces beside it; it starts SIZE / 2 before `from`
export function separate(samples, from, to, total) {
  const first = Math.max(0, from - REACH),
    rows = Math.min(total, to + REACH) - first,
    re = new Float32Array(rows * BINS),
    im = new Float32Array(rows * BINS),
    loud = new Float32Array(rows * BINS),
    ring = new Float32Array(rows * BINS);
  eachFrame(samples, { size: SIZE, hop: HOP, to: rows, window, lead: 0 }, (f, r, q) => {
    for (let k = 0, at = f * BINS; k < BINS; k++, at++) {
      re[at] = r[k];
      im[at] = q[k];
      loud[at] = Math.sqrt(r[k] * r[k] + q[k] * q[k]);
    }
  });
  const line = new Float32Array(rows);
  for (let k = 0; k < BINS; k++) {
    medians(loud, k, BINS, rows, line);
    for (let f = 0; f < rows; f++) ring[f * BINS + k] = line[f];
  }

  const count = to - from,
    ranges = Object.values(HITS),
    wide = ranges.reduce((sum, [a, b]) => sum + b - a, 0),
    out = {
      hits: new Float32Array(count * wide),
      loudest: 0,
      ringing: new Float32Array(count),
      mel: new Float32Array(count * bank.length),
      sound: new Float32Array((count - 1) * HOP + SIZE),
    },
    hit = new Float32Array(BINS),
    drum = new Float32Array(BINS),
    back = fft(SIZE),
    x = new Float64Array(SIZE),
    y = new Float64Array(SIZE);
  for (let f = 0; f < count; f++) {
    const at = (from - first + f) * BINS;
    medians(loud, at, 1, BINS, hit);
    let sum = 0;
    // Two frames go back to sound in one transform: one as its real part, one as its imaginary part.
    const second = f % 2 === 1;
    if (!second) {
      x.fill(0);
      y.fill(0);
    }
    for (let k = 0; k < BINS; k++) {
      const r = ring[at + k],
        h = hit[k],
        all = r * r + h * h,
        share = all > 1e-70 ? (r * r) / all : 0,
        more = MARGIN * r,
        sharp = h * h + more * more;
      drum[k] = sharp > 1e-70 ? (loud[at + k] * h * h) / sharp : 0;
      if (drum[k] > out.loudest) out.loudest = drum[k];
      if (k >= RINGING[0] && k < RINGING[1]) sum += (loud[at + k] * share) ** 2;
      const a = re[at + k] * share,
        b = im[at + k] * share,
        m = SIZE - k;
      if (second) {
        x[k] -= b;
        y[k] += a;
        if (k && k < SIZE / 2) {
          x[m] += b;
          y[m] += a;
        }
      } else {
        x[k] += a;
        y[k] += b;
        if (k && k < SIZE / 2) {
          x[m] += a;
          y[m] -= b;
        }
      }
    }
    out.ringing[f] = Math.sqrt(sum);
    let c = f * wide;
    for (const [a, b] of ranges) for (let k = a; k < b; k++) out.hits[c++] = drum[k];
    bank.forEach((band, b) => {
      let v = 0;
      for (let j = 0; j < band.w.length; j++) v += band.w[j] * loud[at + band.from + j] ** 2;
      out.mel[f * bank.length + b] = v;
    });
    if (second || f === count - 1) {
      // The inverse transform is the forward one with both parts swapped.
      back(y, x);
      const a = (second ? f - 1 : f) * HOP;
      for (let i = 0; i < SIZE; i++) {
        out.sound[a + i] += (x[i] * window[i]) / SIZE;
        if (second) out.sound[a + HOP + i] += (y[i] * window[i]) / SIZE;
      }
    }
  }
  return out;
}

// Lays the pieces' ringing sound together again, at the length of the song.
export function joinSound(pieces, length) {
  const sound = new Float32Array(length),
    weight = new Float32Array(length);
  for (const { from, to, sound: part } of pieces) {
    const at = from * HOP - SIZE / 2;
    for (let i = Math.max(0, -at); i < part.length && at + i < length; i++) sound[at + i] += part[i];
    for (let f = from; f < to; f++)
      for (let i = Math.max(0, SIZE / 2 - f * HOP), a = f * HOP - SIZE / 2; i < SIZE && a + i < length; i++)
        weight[a + i] += window[i] * window[i];
  }
  for (let i = 0; i < length; i++) if (weight[i] > 1e-8) sound[i] /= weight[i];
  return sound;
}
