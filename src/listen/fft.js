// A fast Fourier transform for power-of-two sizes, in place on two arrays.
export function fft(size) {
  const half = size / 2,
    cos = new Float64Array(half),
    sin = new Float64Array(half),
    place = new Uint32Array(size),
    bits = Math.log2(size);
  if (!Number.isInteger(bits)) throw new Error('An FFT size has to be a power of two');
  for (let i = 0; i < half; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / size);
    sin[i] = -Math.sin((2 * Math.PI * i) / size);
  }
  for (let i = 0; i < size; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    place[i] = r;
  }
  return (re, im) => {
    for (let i = 0; i < size; i++) {
      const j = place[i];
      if (j > i) {
        const r = re[i],
          q = im[i];
        re[i] = re[j];
        im[i] = im[j];
        re[j] = r;
        im[j] = q;
      }
    }
    for (let span = 2; span <= size; span *= 2) {
      const mid = span / 2,
        step = size / span;
      for (let i = 0; i < size; i += span)
        for (let a = i, k = 0; k < half; a++, k += step) {
          const b = a + mid,
            x = re[b] * cos[k] - im[b] * sin[k],
            y = re[b] * sin[k] + im[b] * cos[k];
          re[b] = re[a] - x;
          im[b] = im[a] - y;
          re[a] += x;
          im[a] += y;
        }
    }
  };
}

// Transforms windowed frames of a real signal two at a time, which costs one transform instead of two.
// each(k, re, im) gets frame k's bins 0 to size / 2; the arrays are used again for the next frame. Frame 0 starts `lead`
// samples before the first one, so by default frames are centred on their moment.
export function eachFrame(samples, { size, hop, to, window, lead = size / 2 }, each) {
  const run = fft(size),
    half = size / 2,
    re = new Float64Array(size),
    im = new Float64Array(size),
    a = [new Float64Array(half + 1), new Float64Array(half + 1)],
    b = [new Float64Array(half + 1), new Float64Array(half + 1)];
  for (let f = 0; f < to; f += 2) {
    const first = f * hop - lead;
    for (let i = 0; i < size; i++) {
      // Before and after the song there is silence.
      re[i] = (samples[first + i] ?? 0) * window[i];
      im[i] = (samples[first + hop + i] ?? 0) * window[i];
    }
    run(re, im);
    for (let k = 0; k <= half; k++) {
      const m = (size - k) % size;
      a[0][k] = (re[k] + re[m]) / 2;
      a[1][k] = (im[k] - im[m]) / 2;
      b[0][k] = (im[k] + im[m]) / 2;
      b[1][k] = (re[m] - re[k]) / 2;
    }
    each(f, a[0], a[1]);
    if (f + 1 < to) each(f + 1, b[0], b[1]);
  }
}

// Bell-shaped windows: `whole` counts both zero ends, as numpy does; otherwise it repeats without a double zero.
export const hann = (size, whole = false) =>
  Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (whole ? size - 1 : size)));

// Filters as rows that only cover the bins they hear.
export function bands([bins, count], weights) {
  return Array.from({ length: count }, (_, b) => {
    let from = 0,
      to = bins;
    while (from < bins && !weights[from * count + b]) from++;
    while (to > from && !weights[(to - 1) * count + b]) to--;
    return { from, to, w: Float32Array.from({ length: to - from }, (_, k) => weights[(from + k) * count + b]) };
  });
}
export function through(band, size) {
  let v = 0;
  for (let k = band.from, j = 0; k < band.to; k++, j++) v += size[k] * band.w[j];
  return v;
}
