import { clamp, smooth, mix } from '../sequences/field.js';
export { clamp, smooth, mix };

// Colours and envelopes the three mappings share, and the frame around each.
// Colours are screen values from 0 to 1, like every generated sequence here.
export const GOLD = [1, 0.74, 0.3],
  AMBER = [1, 0.5, 0.12],
  RED = [1, 0.12, 0.09],
  ROSE = [1, 0.36, 0.42],
  WHITE = [1, 0.95, 0.84],
  ICE = [0.62, 0.84, 1],
  BLUE = [0.16, 0.34, 1],
  TEAL = [0.08, 0.86, 0.72],
  GREEN = [0.1, 0.88, 0.32],
  VIOLET = [0.5, 0.14, 1],
  PINK = [1, 0.3, 0.75],
  LIME = [0.62, 1, 0.16],
  SKY = [0.2, 0.62, 1];

// Which of a list of looks each section gets, by its letter, so a part that comes back
// looks the same again. The list runs from calm to lively, as the sections do in loudness.
export function looksFor(analysis, looks) {
  const loud = new Map();
  for (const s of analysis.sections) loud.set(s.label, Math.max(loud.get(s.label) ?? 0, s.energy));
  const labels = [...loud.keys()].sort((a, b) => loud.get(a) - loud.get(b)),
    spread = Math.max(1, labels.length - 1);
  return new Map(
    labels.map((l, k) => [
      l,
      looks[labels.length > looks.length ? k % looks.length : Math.round((k / spread) * (looks.length - 1))],
    ]),
  );
}

export const blend = (a, b, s) => [mix(a[0], b[0], s), mix(a[1], b[1], s), mix(a[2], b[2], s)];
// Lays light of one colour over what is there; it saturates softly and never dims.
export function glow(out, color, level) {
  if (level <= 0) return;
  for (let c = 0; c < 3; c++) out[c] = 1 - (1 - out[c]) * (1 - Math.min(1, color[c] * level));
}
// Puts a colour in front of what is there, so it keeps its own hue instead of mixing.
export function cover(out, color, level) {
  if (level <= 0) return;
  const keep = 1 - 0.85 * Math.min(1, level);
  for (let c = 0; c < 3; c++) out[c] *= keep;
  glow(out, color, level);
}
// A struck light: up within a frame, then dying away; tail is the time to about a third.
export const struck = (since, tail) => (since < 0 ? 0 : Math.min(1, since / 0.012 + 0.4) * Math.exp(-since / tail));
// A held one: up at once, easing to `rest` while the note lasts, then let go.
export function held(t, e, release = 0.12, rest = 0.75) {
  const since = t - e.t;
  if (since < 0) return 0;
  const sung = Math.min(since, e.d);
  return (
    Math.min(1, since / 0.015 + 0.4) *
    (rest + (1 - rest) * Math.exp(-sung / 0.12)) *
    (t < e.end ? 1 : Math.exp(-(t - e.end) / release))
  );
}

// Makes a sequence of a mapping: moment(t) prepares one instant and returns
// paint(p, out), which adds light to out for one pixel. Units that must stay
// readable keep all their pixels near their brightest one, so a letter is
// lit or unlit as a whole but never half dark.
//
// Every sequence is also brought to about the same amount of light over the
// song, or over the parts in `during`, so one mapping doesn't win or lose on
// brightness; its own loud and quiet moments stay as they are.
const READABLE = 0.72,
  EVEN = 0.17,
  GAMMA = 2.2;
export function sequence(analysis, rig, moment, { even = EVEN, during = [{ t: 0, end: analysis.seconds }] } = {}) {
  let gain = 1;
  const whole = rig.groups.filter(g => g.whole).flatMap(g => g.units),
    level = (rgb, p) => Math.max(rgb[p.i * 3], rgb[p.i * 3 + 1], rgb[p.i * 3 + 2]);
  const made = {
    seconds: analysis.seconds,
    pixels(t, rgb = new Float32Array(rig.count * 3)) {
      rgb.fill(0);
      if (t < 0 || t >= analysis.seconds) return rgb;
      const paint = moment(t),
        out = [0, 0, 0];
      for (const p of rig.pixels) {
        out[0] = out[1] = out[2] = 0;
        paint(p, out);
        for (let c = 0; c < 3; c++) rgb[p.i * 3 + c] = clamp(out[c] * gain);
      }
      for (const u of whole) {
        let top = 0,
          from = u.pixels[0];
        for (const p of u.pixels)
          if (level(rgb, p) > top) {
            top = level(rgb, p);
            from = p;
          }
        const color = [0, 1, 2].map(c => rgb[from.i * 3 + c] / (top || 1));
        for (const p of u.pixels) {
          const own = level(rgb, p);
          if (own >= top * READABLE) continue;
          // Halfway between its own colour and that of the brightest pixel, at the least level allowed.
          const lifted = [0, 1, 2].map(c => (own > 0.02 ? mix(rgb[p.i * 3 + c] / own, color[c], 0.5) : color[c])),
            scale = (top * READABLE) / Math.max(...lifted);
          for (let c = 0; c < 3; c++) rgb[p.i * 3 + c] = lifted[c] * scale;
        }
      }
      return rgb;
    },
  };
  const rgb = new Float32Array(rig.count * 3),
    looks = 97,
    total = during.reduce((sum, d) => sum + d.end - d.t, 0);
  let light = 0;
  for (let k = 0; k < looks; k++) {
    let at = ((k + 0.37) * total) / looks;
    const inside = during.find(d => at < d.end - d.t || ((at -= d.end - d.t), false)) ?? during[0];
    made.pixels(inside.t + at, rgb);
    for (const p of rig.pixels) light += level(rgb, p) ** GAMMA;
  }
  light /= looks * rig.pixels.length;
  if (light > 0) gain = clamp((even / light) ** (1 / GAMMA), 0.6, 1.5);
  return made;
}
