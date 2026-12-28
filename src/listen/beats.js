import { bands, eachFrame, hann, through } from './fft.js';

// Beats and downbeats the way madmom's RNNDownBeatProcessor and DBNDownBeatTrackingProcessor find them (Böck, Krebs and
// Widmer): spectrograms at three window lengths go into eight small recurrent networks, and a model of bars turns
// what they hear into a steady count.
const HOP = 441,
  RATE = 100;
export const NETWORKS = 8;

// 16-bit samples in, one row of 314 numbers per 10 ms out: three spectrograms and how much each rose.
export function beatFeatures(samples, model) {
  const frames = Math.ceil(samples.length / HOP),
    banks = [0, 1, 2].map(k => bands(model.shape(`beats.bank${k}`), model.get(`beats.bank${k}`))),
    width = banks.reduce((sum, b) => sum + 2 * b.length, 0),
    data = new Float32Array(frames * width);
  let column = 0;
  banks.forEach((bank, k) => {
    const size = 1024 << k,
      back = k < 2 ? 1 : 2, // frames between a spectrum and the one it is compared with
      window = hann(size, true).map(v => v / 32767),
      loud = new Float64Array(size / 2),
      n = bank.length;
    eachFrame(samples, { size, hop: HOP, to: frames, window }, (f, re, im) => {
      for (let i = 0; i < size / 2; i++) loud[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
      for (let b = 0; b < n; b++) data[f * width + column + b] = Math.log10(1 + through(bank[b], loud));
    });
    for (let f = back; f < frames; f++)
      for (let b = 0; b < n; b++) {
        const at = f * width + column + b;
        data[at + n] = Math.max(0, data[at] - data[at - back * width]);
      }
    column += 2 * n;
  });
  return { data, frames, width };
}

// One direction of a layer of LSTM cells, written into columns `offset` and up of `out`.
function lstm(model, key, x, width, frames, reverse, out, stride, offset) {
  const weights = model.get(`${key}.in`),
    again = model.get(`${key}.back`),
    bias = model.get(`${key}.bias`),
    peep = model.get(`${key}.peep`),
    gates = bias.length,
    n = gates / 4,
    sum = new Float32Array(gates),
    before = new Float32Array(n),
    state = new Float32Array(n);
  for (let f = 0; f < frames; f++) {
    const t = reverse ? frames - 1 - f : f;
    sum.set(bias);
    for (let i = 0; i < width; i++) {
      const v = x[t * width + i];
      if (v !== 0) for (let g = 0, at = i * gates; g < gates; g++) sum[g] += v * weights[at + g];
    }
    for (let i = 0; i < n; i++) {
      const v = before[i];
      for (let g = 0, at = i * gates; g < gates; g++) sum[g] += v * again[at + g];
    }
    for (let h = 0; h < n; h++) {
      const old = state[h],
        take = 1 / (1 + Math.exp(-(sum[h] + old * peep[h]))),
        keep = 1 / (1 + Math.exp(-(sum[n + h] + old * peep[n + h]))),
        cell = Math.tanh(sum[2 * n + h]) * take + old * keep;
      state[h] = cell;
      before[h] = Math.tanh(cell) / (1 + Math.exp(-(sum[3 * n + h] + cell * peep[2 * n + h])));
      out[t * stride + offset + h] = before[h];
    }
  }
}

// What network n hears: per frame how sure it is of a beat and of a downbeat.
export function hearBeats({ data, frames, width }, n, model) {
  let x = data;
  for (let l = 0; l < 3; l++) {
    const cells = model.get(`beats.${n}.${l}.forward.bias`).length / 4,
      out = new Float32Array(frames * 2 * cells);
    lstm(model, `beats.${n}.${l}.forward`, x, width, frames, false, out, 2 * cells, 0);
    lstm(model, `beats.${n}.${l}.backward`, x, width, frames, true, out, 2 * cells, cells);
    x = out;
    width = 2 * cells;
  }
  const weights = model.get(`beats.${n}.out`),
    bias = model.get(`beats.${n}.outbias`),
    out = new Float32Array(frames * 2),
    e = [0, 0, 0];
  for (let f = 0; f < frames; f++) {
    for (let c = 0; c < 3; c++) {
      e[c] = bias[c];
      for (let i = 0; i < width; i++) e[c] += x[f * width + i] * weights[i * 3 + c];
    }
    const top = Math.max(...e),
      [none, beat, down] = e.map(v => Math.exp(v - top)),
      all = none + beat + down;
    out[2 * f] = beat / all;
    out[2 * f + 1] = down / all;
  }
  return out;
}

const roundEven = v => {
  const low = Math.floor(v),
    rest = v - low;
  return rest > 0.5 || (rest === 0.5 && low % 2) ? low + 1 : low;
};
// The beat lengths the bar model knows, in frames: 60 of them, evenly spread over the tempos.
function beatLengths(slowest, fastest, count) {
  const from = (60 * RATE) / fastest,
    to = (60 * RATE) / slowest;
  for (let n = count; ; n++) {
    // The ends as they are: a rounding error in them would shift the whole row.
    const row = Array.from({ length: n }, (_, k) =>
        k === 0 ? from : k === n - 1 ? to : from * (to / from) ** (k / (n - 1)),
      ),
      found = [...new Set(row.map(roundEven))];
    if (found.length >= count) return found;
  }
}

// The most likely count through the song, in bars of 3 or 4 beats: [seconds, number in the bar] per beat.
// Within a beat the count can only move on; from one beat to the next the tempo may change a little.
export function countBeats(
  heard,
  { slowest = 55, fastest = 160, tempos = 60, steady = 100, part = 16, least = 0.05 } = {},
) {
  const frames = heard.length / 2;
  let first = frames,
    last = 0;
  for (let f = 0; f < frames; f++)
    if (heard[2 * f] >= least || heard[2 * f + 1] >= least) {
      first = Math.min(first, f);
      last = f + 1;
    }
  if (first >= last) return [];
  const length = last - first,
    beat = beatLengths(slowest, fastest, tempos),
    n = beat.length,
    starts = [],
    change = new Float64Array(n * n);
  let size = 0;
  for (const b of beat) {
    starts.push(size);
    size += b;
  }
  for (let i = 0; i < n; i++) {
    const p = beat.map(b => Math.exp(-steady * Math.abs(b / beat[i] - 1))).map(v => (v <= Number.EPSILON ? 0 : v)),
      all = p.reduce((a, b) => a + b);
    p.forEach((v, j) => (change[i * n + j] = Math.log(v / all)));
  }

  const { fround, log } = Math;
  const follow = perBar => {
    const states = size * perBar,
      // Per state what it expects to hear: nothing, a beat or a downbeat.
      expects = new Uint8Array(states),
      from = new Uint8Array(length * perBar * n),
      sure = [0, 0, 0],
      start = new Int16Array(states).fill(-1);
    for (let b = 0; b < perBar; b++)
      for (let k = 0; k < n; k++) {
        start[b * size + starts[k]] = b * n + k;
        for (let q = 0; q < beat[k]; q++) expects[b * size + starts[k] + q] = q / beat[k] < 1 / part ? (b ? 1 : 2) : 0;
      }
    let old = new Float64Array(states).fill(-log(states)),
      now = new Float64Array(states);
    for (let f = 0; f < length; f++) {
      const a = heard[2 * (f + first)],
        d = heard[2 * (f + first) + 1];
      // In 32 bits, as madmom does, so that ties fall the same way.
      sure[0] = fround(log(fround(fround(1 - fround(a + d)) / (part - 1))));
      sure[1] = fround(log(a));
      sure[2] = fround(log(d));
      for (let s = 1; s < states; s++) now[s] = old[s - 1] + sure[expects[s]];
      for (let b = 0; b < perBar; b++) {
        const ends = ((b + perBar - 1) % perBar) * size - 1;
        for (let j = 0; j < n; j++) {
          let best = -Infinity,
            which = 0;
          for (let i = 0; i < n; i++) {
            const v = old[ends + starts[i] + beat[i]] + change[i * n + j];
            if (v > best) {
              best = v;
              which = i;
            }
          }
          const s = b * size + starts[j];
          now[s] = best + sure[expects[s]];
          from[(f * perBar + b) * n + j] = which;
        }
      }
      [old, now] = [now, old];
    }
    let s = 0;
    for (let i = 1; i < states; i++) if (old[i] > old[s]) s = i;
    const likely = old[s],
      path = new Int32Array(length);
    for (let f = length - 1; f >= 0; f--) {
      path[f] = s;
      if (start[s] < 0) s--;
      else {
        const b = Math.floor(start[s] / n),
          k = from[f * perBar * n + start[s]];
        s = ((b + perBar - 1) % perBar) * size + starts[k] + beat[k] - 1;
      }
    }
    return { likely, path, expects };
  };
  const three = follow(3),
    four = follow(4),
    { path, expects } = four.likely > three.likely ? four : three,
    beats = [];
  // Each beat is where the networks were surest while the count expected one.
  for (let f = 0; f < length; f++) {
    if (!expects[path[f]]) continue;
    let at = f,
      top = -1;
    for (; f < length && expects[path[f]]; f++) {
      const v = Math.max(heard[2 * (f + first)], heard[2 * (f + first) + 1]);
      if (v > top) {
        top = v;
        at = f;
      }
    }
    beats.push([(at + first) / RATE, Math.floor(path[at] / size) + 1]);
  }
  return beats;
}
