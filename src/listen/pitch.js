// How strongly every note sounds, over time: librosa's constant-Q transform, done on the samples themselves. A low note
// is measured on a copy of the song at a lower sample rate, so each measurement takes about a hundred samples.
const RATE = 44100;

// Kaiser-windowed low-pass filter that halves the sample rate, as scipy.signal.resample_poly makes it.
const TAPS = (() => {
  const reach = 20,
    bessel = x => {
      let sum = 1,
        term = 1;
      for (let k = 1; term > 1e-12 * sum; k++) sum += term *= (x / (2 * k)) ** 2;
      return sum;
    },
    taps = Array.from({ length: 2 * reach + 1 }, (_, i) => {
      const x = (i - reach) / 2,
        sinc = x ? Math.sin(Math.PI * x) / (Math.PI * x) : 1;
      return sinc * bessel(5 * Math.sqrt(1 - ((i - reach) / reach) ** 2));
    }),
    all = taps.reduce((a, b) => a + b);
  return taps.map(t => t / all);
})();
export function halfRate(x) {
  const y = new Float32Array(Math.ceil(x.length / 2)),
    reach = (TAPS.length - 1) / 2,
    // Every other tap next to the middle one is zero.
    used = TAPS.map((w, k) => [k - reach, w]).filter(([, w]) => Math.abs(w) > 1e-9);
  for (let i = 0; i < y.length; i++) {
    let v = 0;
    for (let k = 0; k < used.length; k++) v += (x[2 * i + used[k][0]] ?? 0) * used[k][1];
    y[i] = v;
  }
  return y;
}

// The strength of `count` pitches from `low` hertz up, `perOctave` to the octave, at `perSecond` moments a second: one
// row per moment.
export function pitches(song, { low, count, perOctave = 12, perSecond = 100 }) {
  const moments = 1 + Math.floor((song.length / RATE) * perSecond + 1e-6),
    out = new Float32Array(moments * count),
    wide = 2 ** (2 / perOctave),
    cycles = (wide + 1) / (wide - 1);
  let x = halfRate(song),
    rate = RATE / 2;
  for (let p = count - 1; p >= 0; p--) {
    const f = low * 2 ** (p / perOctave);
    while (rate > 10 * f) {
      x = halfRate(x);
      rate /= 2;
    }
    const length = (cycles * rate) / f,
      reach = Math.floor(length / 2),
      cos = new Float32Array(2 * reach + 1),
      sin = new Float32Array(2 * reach + 1);
    let all = 0;
    for (let i = -reach; i <= reach; i++) {
      const w = 0.5 + 0.5 * Math.cos((2 * Math.PI * i) / length);
      all += w;
      cos[i + reach] = w * Math.cos((2 * Math.PI * f * i) / rate);
      sin[i + reach] = w * Math.sin((2 * Math.PI * f * i) / rate);
    }
    // Long, low notes count a little more, as in librosa.
    const scale = Math.sqrt((cycles * RATE) / 2 / f) / all;
    for (let m = 0; m < moments; m++) {
      const at = Math.round((m / perSecond) * rate) - reach,
        from = Math.max(0, -at),
        to = Math.min(cos.length, x.length - at);
      let a = 0,
        b = 0;
      for (let i = from; i < to; i++) {
        const v = x[at + i];
        a += v * cos[i];
        b += v * sin[i];
      }
      out[m * count + p] = Math.sqrt(a * a + b * b) * scale;
    }
  }
  return { data: out, moments, count };
}

// How strongly each of `notes` semitones sounds as a fundamental: the note itself and, less and less, its overtones.
export function salience(song, { low, notes, weights }) {
  const { data, moments, count } = pitches(song, { low, count: notes + 29 }),
    out = new Float32Array(moments * notes);
  let top = 0;
  for (const v of data) if (v > top) top = v;
  const loud = data.map(v => Math.log1p((30 * v) / (top || 1)));
  weights.forEach((w, k) => {
    const up = Math.round(12 * Math.log2(k + 1));
    for (let m = 0; m < moments; m++)
      for (let n = 0; n < notes; n++) out[m * notes + n] += w * loud[m * count + up + n];
  });
  return { data: out, count: notes };
}

// How strong each of the twelve note names is, whatever the octave, ten times a second; the strongest is 1.
export const CHROMA_RATE = 10;
export function chroma(song) {
  const fine = 36,
    { data, moments, count } = pitches(song, {
      low: 32.70319566257483,
      count: 7 * fine,
      perOctave: fine,
      perSecond: CHROMA_RATE,
    }),
    out = new Float32Array(moments * 12);
  for (let m = 0; m < moments; m++) {
    for (let p = 0; p < count; p++) out[m * 12 + (Math.floor((p + 1) / 3) % 12)] += data[m * count + p];
    const row = out.subarray(m * 12, m * 12 + 12),
      top = Math.max(...row);
    if (top > 0) for (let n = 0; n < 12; n++) row[n] /= top;
  }
  return { data: out, count: 12 };
}
