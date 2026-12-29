import { clamp, mean, percentile } from './curves.js';
import { CHROMA_RATE } from './pitch.js';
import { SINGING_RATE } from './singing.js';
import { RATE } from './spectra.js';

const WIDE = 128; // bands in a row of mel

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
  const frames = mel.length / WIDE,
    rows = edges.slice(1).map((to, k) => {
      // The first beat can be just before the first sample.
      const a = clamp(Math.floor(edges[k] * RATE), 0, frames - 1),
        b = clamp(Math.floor(to * RATE), a + 1, frames),
        power = new Array(BANDS).fill(0);
      for (let f = a; f < b; f++)
        for (let g = 0; g < BANDS; g++) for (let m = EDGES[g]; m < EDGES[g + 1]; m++) power[g] += mel[f * WIDE + m];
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
  return level.map(v => clamp((v - top + 11) / 6));
}
// How loud the singing is, from 0 to 1: soft words count too, and loud ones stand out.
export function singingCurve(voice) {
  const level = Float64Array.from(voice, db),
    top = percentile(level, 95);
  // In music that nobody sings in, the last bits of other sounds aren't singing.
  return level.map(v => (top > -20 ? clamp((v - top + 14) / 14) : 0));
}

// Cuts the bars where the parts on both sides are most alike within themselves. A part costs something, so small
// differences don't make one, and it costs less when it is 4, 8 or 16 bars long, as most are.
const PRICE = 0.5,
  USUAL = 2.2; // seconds a bar takes; with shorter ones there are more of them to differ
function cuts(rows, bar) {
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
    price = PRICE * Math.max(1, USUAL / bar),
    best = [0],
    back = [0];
  for (let b = 1; b <= n; b++) {
    best[b] = Infinity;
    for (let a = Math.max(0, b - 64); a < b; a++) {
      // The last bars of a song fade out and the first count in, so those may have any length.
      const v = best[a] + spread(a, b) + price * (1 + (a === 0 || b === n ? 0 : odd(b - a)) + (b - a < 4 ? 1 : 0));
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

// How much the sound changes at a moment, between low and high: how much a few seconds before and after it differ, and
// how sudden that is. reaches says how many seconds are compared, and how much that counts.
const REACH = 3, // seconds before and after that are compared
  FINE = 20; // times a second
function changes({ mel }) {
  const step = RATE / FINE,
    n = Math.floor(mel.length / WIDE / step),
    rows = Array.from({ length: n }, (_, f) => {
      const row = new Array(BANDS).fill(0);
      for (let g = 0; g < BANDS; g++)
        for (let q = f * step; q < (f + 1) * step; q++)
          for (let m = EDGES[g]; m < EDGES[g + 1]; m++) row[g] += mel[q * WIDE + m] / step;
      return row.map(db);
    }),
    top = EDGES.slice(1).map((_, g) =>
      percentile(
        rows.map(r => r[g]),
        95,
      ),
    ),
    total = [new Float64Array(BANDS)];
  rows.forEach((row, f) => total.push(total[f].map((v, g) => v + clamp(1 + (row[g] - top[g]) / DEPTH))));
  const between = (from, to) => {
      const a = clamp(Math.round(from * FINE), 0, n - 1),
        b = clamp(Math.round(to * FINE), a + 1, n);
      return Array.from(total[b], (v, g) => (v - total[a][g]) / (b - a));
    },
    full = row => sum(row) / BANDS;
  return (t, low, high, reaches = { [REACH]: 1 }) => {
    const sudden = full(between(t, t + 0.5)) - full(between(t - 0.5, t)),
      near = reach => apart(between(Math.max(low, t - reach), t), between(t, Math.min(high, t + reach)));
    return Object.entries(reaches).reduce((v, [reach, share]) => v + share * near(Number(reach)), 6 * sudden ** 2);
  };
}

// A part starts on the very beat on which the music changes, also when that is in the middle of a bar. starts and edges
// are bars, and beats are [{ t, n }]. Gives the moments.
const DOWNBEAT = 1.7; // how much more likely a change is at the start of a bar
function onTheBeat(change, starts, edges, beats) {
  const strongest = (from, to, low, high) =>
      beats
        .filter(b => b.t >= from && b.t <= to)
        .map(b => ({ t: b.t, by: change(b.t, low, high) * (b.n === 1 ? DOWNBEAT : 1) }))
        .reduce((a, b) => (b.by > a.by ? b : a), { by: 0 }),
    end = edges.length - 1;

  // Where the change comes halfway a bar, the two bars around it can look like a part of their own.
  const places = [];
  for (let i = 1; i < starts.length; i++) {
    const [a, b] = [starts[i], starts[i + 1] ?? end],
      low = edges[starts[i - 1]],
      high = edges[starts[i + 2] ?? end];
    if (b - a <= 2 && b < end) {
      const inside = strongest(edges[a] + 0.1, edges[b] - 0.1, low, high);
      if (inside.by > 1.5 * DOWNBEAT * Math.max(change(edges[a], low, high), change(edges[b], low, high))) {
        places.push({ t: inside.t, bar: edges[a + 1] - edges[a] });
        i++;
        continue;
      }
    }
    places.push({ t: edges[a], bar: edges[a + 1] - edges[a] });
  }

  const out = [0];
  places.forEach(({ t, bar }, i) => {
    const low = out.at(-1),
      high = places[i + 1]?.t ?? edges[end],
      reach = clamp(2.1 * bar, 2.4, 4.5),
      best = strongest(Math.max(t - reach, low + 1.51), Math.min(t + reach, high - 1.51), low, high);
    // A change that creeps in stays where the bars say.
    out.push(best.by > 0.2 ? best.t : t);
  });
  return out;
}

// Which parts are of the same kind: the two kinds that are most alike join, again and again. A second verse with one more
// guitar is still the verse.
const TOGETHER = 0.22,
  INTRO = 0.35, // an opening is often the first verse before anybody sings
  GROUPS = 7,
  SHORT = 10; // seconds; too little of the song to be a part of its own
function sort(parts) {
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
  return groups.map((g, id) => {
    const time = sum(g.map(p => p.to - p.from)),
      kind = { id, parts: g, time, full: sum(g.map(p => p.full * (p.to - p.from))) / time };
    for (const p of g) p.kind = kind;
    g.sort((a, b) => a.i - b.i);
    return kind;
  });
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
    // The kinds that come after a kind, every time it ends.
    after = k => k.parts.map(p => parts[p.i + 1]?.kind).filter(next => next && next !== k);
  // The chorus is the fullest part that comes back, unless something that is there once is far fuller.
  let chorus = fullest[0] ?? kinds[0],
    build = null;
  const half = (calm + chorus.full) / 2;
  chorus = fullest.find(k => k.parts.length > 1 && chorus.full - k.full < (chorus.full - calm) / 3) ?? chorus;
  // What comes before the chorus can be even fuller. Then it always leads to the same other part, which has more of the
  // song and hardly ever leads back.
  const next = after(chorus)[0];
  if (
    chorus.parts.length > 1 &&
    next &&
    after(chorus).every(k => k === next) &&
    after(next).filter(k => k === chorus).length < after(next).length / 3 &&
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

// The parts of a song: [{ from, to, kind, full, sung, level }]. beats are [{ t, n }], with n the number in the bar.
export function form(heard, beats, seconds) {
  const edges = [...beats.filter(b => b.n === 1 && b.t < seconds - 0.5).map(b => b.t), seconds],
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
    moments = onTheBeat(changes(heard), cuts(pairs, seconds / rows.length), edges, beats),
    parts = moments.map((from, i) => {
      const to = moments[i + 1] ?? seconds,
        bars = rows.map((_, k) => k).filter(k => edges[k] > from - 0.3 && edges[k + 1] < to + 0.3),
        // A part without a whole bar has the one it is in.
        inside = bars.length
          ? bars
          : [
              Math.max(
                0,
                edges.findLastIndex(t => t <= from + 0.05),
              ),
            ];
      return {
        i,
        from,
        to,
        about: vectors[0].map((_, c) => average(inside.map(k => vectors[k][c]))),
        full: average(inside.map(k => rows[k].full)),
        sung: sung(from, to),
      };
    });
  weigh(parts, sort(parts));
  return parts.map(({ from, to, kind, full, sung, level }) => ({ from, to, kind: kind.id, full, sung, level }));
}

// How much louder than anything in the seconds before it the sound gets at a moment: { low, all } in dB, for the bass and
// the bass drum, and for everything.
const DROP = { low: 6, all: 4 }, // dB from which it is the moment everybody waits for
  CLEARER = 4, // dB, both together, by which it has to beat the part's own start
  AWAIT = 3, // seconds before it
  BIG = 0.6; // the level from which a part can start with one
function arrivals({ mel }) {
  const frames = mel.length / WIDE,
    loudness = to => {
      const total = new Float64Array(frames + 1);
      for (let f = 0; f < frames; f++) {
        let v = 0;
        for (let m = 0; m < to; m++) v += mel[f * WIDE + m];
        total[f + 1] = total[f] + v;
      }
      return t => {
        const a = clamp(Math.round(t * RATE), 0, frames - 1),
          b = clamp(Math.round((t + 0.4) * RATE), a + 1, frames);
        return db((total[b] - total[a]) / (b - a));
      };
    },
    louder = heard => t => {
      let before = db(0);
      for (let q = Math.max(0, t - AWAIT); q < t - 0.44; q += 0.05) before = Math.max(before, heard(q));
      return heard(t - 0.03) - before;
    },
    low = louder(loudness(EDGES[2])),
    all = louder(loudness(WIDE));
  return t => ({ low: low(t), all: all(t) });
}

// The count of the bars can be off by a beat or two, and then the look above picks the start of a bar over the beat on
// which the music really changes, up to two bars late. This last look doesn't care about bars. It leaves the parts as
// they are and only moves where they start, if another beat is clearly better. Lights that come late are worse than lights
// that come early, so it takes more to move a start back.
// When a bigger part begins with the bass and the bass drum coming back after a breath, that beat is its start. The seconds
// before and after such a moment hardly differ from those of the next beats, so it is looked for on its own.
const BETTER = [1.15, 1.8];
export function settle(heard, parts, beats, seconds) {
  const change = changes(heard),
    arrival = arrivals(heard),
    out = parts.map(p => ({ ...p }));
  for (let i = 1; i < out.length; i++) {
    const { from } = out[i],
      low = out[i - 1].from,
      high = parts[i + 1]?.from ?? seconds,
      by = t => change(t, low, high, { 1: 0.4, 3: 1, 5: 0.8 }),
      reach = Math.min(4.5, (from - low) / 2, (high - from) / 2),
      near = beats.filter(b => Math.abs(b.t - from) <= reach),
      best = near
        // Far away it is more likely to be something else.
        .map(b => ({ t: b.t, by: by(b.t) * (1 - 0.06 * Math.abs(b.t - from)) }))
        .reduce((a, b) => (b.by > a.by ? b : a), { by: 0 }),
      isDrop = d => d.low >= DROP.low && d.all >= DROP.all,
      own = { t: from, ...arrival(from) },
      drop = near
        .map(b => ({ t: b.t, ...arrival(b.t) }))
        .filter(d => isDrop(d) && d.low + d.all > own.low + own.all + CLEARER)
        .reduce((a, b) => (b.low + b.all > a.low + a.all ? b : a), own);
    if (out[i].level >= BIG && out[i].level > out[i - 1].level && isDrop(drop)) out[i].from = out[i - 1].to = drop.t;
    else if (best.by > 0.4 && best.by > BETTER[best.t < from ? 0 : 1] * by(from)) out[i].from = out[i - 1].to = best.t;
  }
  return out;
}
