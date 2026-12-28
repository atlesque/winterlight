import { clamp, mean, percentile } from './curves.js';
import { CHROMA_RATE } from './pitch.js';
import { SINGING_RATE } from './singing.js';
import { RATE } from './spectra.js';

// The form of a song: where a new part starts, which parts are alike, and how full each of them is. Loudness alone
// can't tell, since a record may be mastered so that its verse is as loud as its chorus. What does change is how much of
// the spectrum is in use: a voice, a second guitar or a tambourine each fill a range that was empty.

// Bands of the 128 on the ear's scale, from the bass drum to the cymbals.
const EDGES = [0, 3, 6, 10, 16, 24, 34, 46, 60, 76, 94, 112],
  BANDS = EDGES.length - 1,
  DEPTH = 18, // dB under a band's own loud moments at which it counts as empty
  SILENCE = 1e-6;
const db = power => 10 * Math.log10(power + SILENCE),
  sum = values => values.reduce((a, b) => a + b, 0),
  average = values => sum(values) / values.length,
  apart = (a, b) => a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0);

// How much every bar uses each band, from 0 to 1, and its notes.
function describe({ mel, notes }, edges) {
  const wide = 128,
    frames = mel.length / wide,
    rows = edges.slice(1).map((to, k) => {
      const a = Math.min(frames - 1, Math.floor(edges[k] * RATE)),
        b = clamp(Math.floor(to * RATE), a + 1, frames),
        power = new Array(BANDS).fill(0);
      for (let f = a; f < b; f++)
        for (let g = 0; g < BANDS; g++) for (let m = EDGES[g]; m < EDGES[g + 1]; m++) power[g] += mel[f * wide + m];
      return power.map(v => db(v / (b - a)));
    }),
    top = EDGES.slice(1).map((_, g) =>
      percentile(
        rows.map(r => r[g]),
        95,
      ),
    ),
    colour = notes.data;
  return rows.map((row, k) => {
    const from = edges[k],
      to = edges[k + 1],
      chroma = Array.from({ length: 12 }, (_, n) => {
        let v = 0,
          c = 0;
        for (let m = Math.floor(from * CHROMA_RATE); m < Math.max(from * CHROMA_RATE + 1, to * CHROMA_RATE); m++, c++)
          v += colour[m * 12 + n] ?? 0;
        return v / c;
      }),
      bands = row.map((v, g) => clamp(1 + (v - top[g]) / DEPTH));
    return {
      bands,
      full: sum(bands) / BANDS,
      chroma,
    };
  });
}

// How clearly there is singing, from 0 to 1, at SINGING_RATE.
export function sungCurve(voice) {
  const level = Float64Array.from(voice, db),
    top = percentile(level, 95);
  return level.map(v => clamp((v - top + 8) / 6));
}

// Cuts the bars where the parts on both sides are most alike within themselves. A part costs something, so small
// differences don't make one, and it costs less when it is 4, 8 or 16 bars long, as most are.
const PRICE = 0.5;
function cuts(rows) {
  const n = rows.length,
    wide = rows[0].length,
    total = [new Float64Array(wide)],
    square = [0];
  rows.forEach((row, k) => {
    total.push(total[k].map((v, c) => v + row[c]));
    square.push(square[k] + sum(row.map(v => v * v)));
  });
  const spread = (a, b) => {
      let s = square[b] - square[a];
      for (let c = 0; c < wide; c++) s -= (total[b][c] - total[a][c]) ** 2 / (b - a);
      return s;
    },
    odd = bars => (bars % 8 === 0 ? 0 : bars % 4 === 0 ? 0.15 : bars % 2 === 0 ? 0.5 : 1),
    best = [0],
    back = [0];
  for (let b = 1; b <= n; b++) {
    best[b] = Infinity;
    for (let a = Math.max(0, b - 64); a < b; a++) {
      // The last bars of a song fade out and the first count in, so those may have any length.
      const v = best[a] + spread(a, b) + PRICE * (1 + (a === 0 || b === n ? 0 : odd(b - a)) + (b - a < 4 ? 1 : 0));
      if (v < best[b]) {
        best[b] = v;
        back[b] = a;
      }
    }
  }
  const out = [];
  for (let b = n; b > 0; b = back[b]) out.unshift(back[b]);
  return out;
}

// Groups parts that sound alike: a part joins the kind it is nearest to, unless it is too far from all of them.
const ALIKE = 0.15;
function sort(parts) {
  const kinds = [];
  for (const p of parts) {
    const near = kinds.map(k => apart(k.about, p.about)),
      best = near.indexOf(Math.min(...near));
    p.kind = near[best] < ALIKE ? kinds[best] : kinds[kinds.push({ id: kinds.length, about: p.about, parts: [] }) - 1];
    p.kind.parts.push(p);
    p.kind.about = p.kind.about.map((_, c) => average(p.kind.parts.map(q => q.about[c])));
  }
  for (const k of kinds) {
    k.time = sum(k.parts.map(p => p.to - p.from));
    k.full = sum(k.parts.map(p => p.full * (p.to - p.from))) / k.time;
  }
  return kinds;
}

// Which parts belong together for whoever listens, as a number per part. This is wider than a kind: a second verse with
// one more guitar is still the verse. The two groups that are most alike join, again and again.
const TOGETHER = 0.22,
  INTRO = 0.35, // an opening is often the first verse before anybody sings
  GROUPS = 7,
  SHORT = 10; // seconds; too little of the song to be a part of its own
function group(parts) {
  const long = parts.filter(p => p.to - p.from >= SHORT),
    groups = (long.length ? long : parts).map(p => [p]),
    away = (a, b) => average(a.flatMap(p => b.map(q => apart(p.about, q.about)))),
    join = (a, b) => groups[a].push(...groups.splice(b, 1)[0]);
  if (groups.length > 1 && away(groups[0], groups[1]) < INTRO) join(0, 1);
  while (groups.length > 1) {
    let best = { far: Infinity };
    for (let a = 0; a < groups.length; a++)
      for (let b = a + 1; b < groups.length; b++) {
        const far = away(groups[a], groups[b]);
        if (far < best.far) best = { far, a, b };
      }
    if (best.far > TOGETHER && groups.length <= GROUPS) break;
    join(best.a, best.b);
  }
  for (const p of parts)
    if (!groups.some(g => g.includes(p))) {
      const near = groups.map(g => away(g, [p]));
      groups[near.indexOf(Math.min(...near))].push(p);
    }
  // Numbered in the order in which they are heard.
  groups.sort((a, b) => Math.min(...a.map(p => p.i)) - Math.min(...b.map(p => p.i)));
  groups.forEach((g, k) => g.forEach(p => (p.group = k)));
}

const MOST = 0.6;
// How big a moment every part is in the song, from 0 to 1: the chorus is 1, whatever builds up to it stays below.
function weigh(parts, kinds) {
  const total = sum(parts.map(p => p.to - p.from)),
    heard = parts.filter(p => p.full > 0.12).sort((a, b) => a.full - b.full),
    playing = sum(heard.map(p => p.to - p.from));
  let time = 0;
  const calm = heard.find(p => (time += p.to - p.from) >= 0.1 * playing)?.full ?? 0,
    fullest = kinds.filter(k => k.time >= 0.06 * total).sort((a, b) => b.full - a.full),
    after = k => k.parts.map(p => parts[p.i + 1]?.kind);
  // The chorus is the fullest part that comes back, unless something that is there once is far fuller.
  let chorus = fullest[0] ?? kinds[0],
    build = null;
  const half = (calm + chorus.full) / 2;
  chorus = fullest.find(k => k.parts.length > 1 && chorus.full - k.full < (chorus.full - calm) / 3) ?? chorus;
  // What comes before the chorus can be even fuller. Then it always leads to the same other part, which has more of the
  // song and never leads back.
  const next = after(chorus)[0];
  if (
    chorus.parts.length > 1 &&
    next &&
    after(chorus).every(k => k === next) &&
    !after(next).includes(chorus) &&
    next.time > chorus.time &&
    next.full > half
  )
    [build, chorus] = [chorus, next];
  const low = Math.min(calm, chorus.full - 0.25),
    share = p => (p.full - low) / (chorus.full - low);
  for (const p of parts) {
    const r = clamp(share(p));
    // Differences between calm parts stay small, those near the chorus are what makes it one.
    p.level = r < 0.7 ? 0.75 * r ** 1.5 : clamp(0.44 + 2.4 * (r - 0.7));
    if (p.kind === chorus && chorus.time < 0.4 * total) p.level = Math.max(p.level, 0.9);
  }
  if (build)
    for (const p of build.parts) {
      p.level = 0.7;
      const before = parts[p.i - 1];
      if (before && before.kind !== chorus) before.level = Math.min(before.level, 0.6);
    }
  // With nearly all of a song as full as its chorus there is nothing left to compare it with, so then the least full
  // parts step back.
  const big = parts.filter(p => p.level > 0.8).sort((a, b) => a.full - b.full);
  let much = sum(big.map(p => p.to - p.from));
  for (const p of big) {
    if (much < MOST * total) break;
    much -= p.to - p.from;
    p.level = 0.7;
  }
  // A few bars in the middle of a chorus that hold back a little are still the chorus.
  for (const p of parts) {
    const near = [parts[p.i - 1], parts[p.i + 1]];
    if (p.to - p.from < 10 && share(p) > 0.6 && near.every(q => q && q.level > 0.9)) p.level = Math.max(p.level, 0.85);
  }
}

// The parts of a song: [{ from, to, kind, group, full, sung, level }]. bars are the moments its bars start.
export function form(heard, bars, seconds) {
  const edges = [...bars.filter(t => t < seconds - 0.5), seconds],
    rows = describe(heard, edges),
    voice = sungCurve(heard.voice),
    sung = (a, b) =>
      mean(voice, Math.floor(a * SINGING_RATE), Math.max(a * SINGING_RATE + 1, Math.floor(b * SINGING_RATE))),
    vectors = rows.map((r, k) => [...r.bands, 1.2 * sung(edges[k], edges[k + 1]), ...r.chroma.map(v => 0.5 * v)]),
    // Two bars at a time: a voice rests between its lines.
    pairs = vectors.map((_, k) => {
      const near = vectors.slice(k - (k % 2), k - (k % 2) + 2);
      return near[0].map((_, c) => average(near.map(r => r[c])));
    }),
    starts = cuts(pairs),
    parts = starts.map((a, i) => {
      const b = starts[i + 1] ?? rows.length,
        inside = vectors.slice(a, b);
      return {
        i,
        from: i ? edges[a] : 0,
        to: b < rows.length ? edges[b] : seconds,
        about: inside[0].map((_, c) => average(inside.map(r => r[c]))),
        full: average(rows.slice(a, b).map(r => r.full)),
        sung: sung(edges[a], edges[b]),
      };
    });
  weigh(parts, sort(parts));
  group(parts);
  return parts.map(({ from, to, kind, group, full, sung, level }) => ({
    from,
    to,
    kind: kind.id,
    group,
    full,
    sung,
    level,
  }));
}
