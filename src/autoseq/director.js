import { sequence, looksFor, glow, struck, blend, clamp } from './light.js';
import { WHITE, GOLD, RED, PINK, ICE, SKY, BLUE, TEAL, GREEN, LIME, VIOLET } from './light.js';
import { hash } from '../sequences/field.js';
import { lastAt } from './analysis.js';

// Mapping "director": a choreographer who plans the song before the first
// light. Every bar gets a strength, every kind of section a look (colours and
// two steps) that comes back when the section does. Steps repeat for three
// bars and break in the fourth; quiet bars use a few groups and loud ones all
// of them; the house goes dark for the last beat before a change and comes
// back on the first beat after it. The notes themselves only set the rhythm.
const LOOKS = [
  { main: ICE, second: BLUE, spark: WHITE },
  { main: TEAL, second: VIOLET, spark: WHITE },
  { main: LIME, second: GREEN, spark: GOLD },
  { main: PINK, second: SKY, spark: WHITE },
  { main: GOLD, second: RED, spark: WHITE },
];
// Steps: is unit k of n lit on step i of m? 0 to 1. side is where the group is, left or right.
const STEPS = {
  alternate: (k, n, i) => ((k + i) % 2 ? 0 : 1),
  chase: (k, n, i, m) =>
    clamp(1.4 - Math.abs(k / Math.max(1, n - 1) - (i % m) / Math.max(1, m - 1)) * Math.min(n, 8) * 0.7),
  meet: (k, n, i, m) =>
    clamp(1.4 - Math.abs(Math.abs((2 * k) / Math.max(1, n - 1) - 1) - (1 - (i % m) / Math.max(1, m - 1))) * 3.2),
  build: (k, n, i, m) => (k / n < (i + 1) / m ? 1 : 0),
  thirds: (k, n, i) => ((k + i) % 3 ? 0 : 1),
  answer: (k, n, i, m, side) => (i % 4 < 2 === side < 0.5 ? 1 : 0),
};
const NAMES = Object.keys(STEPS);

export function direct(analysis, rig) {
  const { bars, beats, sections } = analysis,
    voice = analysis.layer('voice'),
    lead = analysis.layer('lead'),
    hits = [...(analysis.layer('pulse')?.events ?? []), ...(analysis.layer('snap')?.events ?? [])]
      .filter(e => e.v > 0.4)
      .sort((a, b) => a.t - b.t);
  const mean = (f, a, b) => {
    let s = 0;
    for (let k = 0; k < 12; k++) s += f(a + ((b - a) * (k + 0.5)) / 12);
    return s / 12;
  };
  // Strength of each bar, 1 to 4, against the rest of the song.
  const force = bars.map(
      b => mean(analysis.energy, b.t, b.end) + 0.03 * Math.min(12, hits.filter(e => e.t >= b.t && e.t < b.end).length),
    ),
    ranked = [...force].sort((a, b) => a - b),
    flat = ranked.at(-1) - ranked[0] < 0.08;
  // Groups in the order they join: large and lively ones first, single props last.
  const order = [...rig.groups].sort((a, b) => weightOf(b) - weightOf(a));
  const letters = [...new Set(sections.map(s => s.label))],
    looks = looksFor(analysis, LOOKS);
  // Which section a bar mostly lies in.
  const home = bars.map(b => analysis.sectionAt((b.t + b.end) / 2));
  const plan = bars.map((b, i) => {
    const place = flat
        ? 0.7
        : (lastIndex(ranked, force[i]) / Math.max(1, ranked.length - 1) +
            (force[i] - ranked[0]) / (ranked.at(-1) - ranked[0])) /
          2,
      strength = 1 + Math.min(3, Math.floor(place * 4)),
      section = home[i],
      nth = i - home.indexOf(section),
      last = i + 1 < bars.length && home[i + 1] !== section,
      kind = letters.indexOf(section.label);
    // The rhythm: the drums' own hits when there is a pattern, else the beats.
    const inside = hits
        .filter(e => e.t >= b.t - 0.03 && e.t < b.end - 0.03)
        .reduce((v, e) => (v.length && e.t - v.at(-1) < 0.09 ? v : [...v, e.t]), []),
      own = beats.filter(x => x.t >= b.t - 0.001 && x.t < b.end - 0.001).map(x => x.t),
      even = strength > 2 ? own.flatMap((x, k) => [x, (x + (own[k + 1] ?? b.end)) / 2]) : own;
    const steps = inside.length >= 3 && inside.length <= 10 ? inside : even;
    return {
      ...b,
      strength,
      kind,
      section,
      nth,
      last,
      fill: last || nth % 4 === 3,
      look: looks.get(section.label),
      phrase: Math.floor(nth / 4),
      steps: steps.map(x => ({ t: x })),
    };
  });
  // The steps of each group in a kind of section: a new one every four bars, and one to break it with.
  const pick = (kind, g, turn) => NAMES[Math.floor(hash(kind * 7 + 3, g.index, turn + 17) * NAMES.length)];
  // Section starts, and how much of an entrance each is: full when the song gets louder there.
  const starts = sections
    .slice(1)
    .map((s, k) => ({ t: s.t, size: clamp(0.35 + 4 * (s.energy - sections[k].energy), 0.25, 1) }));

  return sequence(analysis, rig, t => {
    const bar = plan[Math.max(0, lastAt(plan, t))],
      i = Math.max(0, lastAt(bar.steps, t)),
      step = bar.steps[i],
      m = bar.steps.length,
      next = bar.steps[i + 1]?.t ?? bar.end,
      since = Math.max(0, t - step.t),
      active = new Set(order.slice(0, Math.ceil(rig.groups.length * [0.4, 0.6, 0.8, 1][bar.strength - 1]))),
      sung = voice ? voice.level(t) : 0,
      soloing = lead ? lead.level(t) : 0,
      into = (t - bar.t) / (bar.end - bar.t);
    // Dark on the last beat before a change, all in on the first beat after it.
    const change = starts.find(s => s.t > t - 1.4 && s.t < t + 1),
      beat = 60 / analysis.tempo,
      dark = change && change.t > t && change.t - t < Math.min(0.7, beat * 0.95) ? 0.12 : 1,
      drop = change && t >= change.t ? change.size * struck(t - change.t, 0.5) : 0;
    const length = next - step.t,
      shape = Math.min(1, since / 0.012 + 0.4) * (0.42 + 0.58 * Math.exp(-since / Math.max(0.12, length * 0.55)));
    return (p, out) => {
      const g = p.group,
        u = p.unit,
        first = (g.index + bar.kind + bar.phrase) % 2 === 0,
        color = first ? bar.look.main : bar.look.second,
        other = first ? bar.look.second : bar.look.main;
      if (!active.has(g)) {
        glow(out, other, 0.14 * dark);
        glow(out, WHITE, drop * 0.7);
        return;
      }
      let on;
      if (bar.fill && bar.strength > 1 && into > 0.5) {
        // The break: one run over the whole house in the second half of the bar, faster and faster.
        const run = ((into - 0.5) * 2) ** 1.4 * 1.15,
          x = bar.i % 2 ? 1 - p.u : p.u;
        on = x < run ? 0.45 + 0.55 * Math.exp(-(run - x) / 0.12) : 0.1;
      } else if (g.round) {
        // Strands round one spot turn: two arms, or four when it gets loud, a turn in two bars.
        const arms = bar.strength > 2 ? 4 : 2,
          turn = ((bar.i % 2) + into) / 2 + (bar.kind % 2 ? 0.125 : 0),
          a = ((((u.k / g.count - (bar.kind % 2 ? -turn : turn)) * arms) % 1) + 1) % 1;
        on = Math.max(0.1, a < 0.5 ? 0.95 - 0.5 * a : 0.1) * (0.75 + 0.25 * shape);
        if (soloing > 0.05) on = Math.max(on, p.up < soloing ? 0.9 : 0);
      } else if (g.whole && sung > 0.25) {
        // Words stand still and shine while someone sings.
        on = 0.5 + 0.35 * sung + 0.15 * shape * STEPS.alternate(u.k, g.count, i);
      } else {
        const name = pick(bar.kind, g, bar.fill ? 9 : bar.phrase);
        on = g.count > 1 ? STEPS[name](u.k, g.count, i, m, p.u) : i % 2 === g.index % 2 || bar.strength > 2 ? 1 : 0.25;
        on = 0.1 + 0.9 * on * shape;
      }
      // Every third pixel of a long string takes the second colour, so it isn't one flat bar.
      const two = p.k % 3 === 2 ? 1 : 0;
      glow(
        out,
        blend(color, other, g.count > 1 && u.wide > 0.4 ? two : 0.12 * p.up),
        on * dark * (0.62 + 0.095 * bar.strength),
      );
      if (on > 0.5) glow(out, bar.look.spark, 0.45 * dark * Math.exp(-since / 0.06) * (p.r1 < 0.4 ? 1 : 0.3));
      glow(out, WHITE, drop * 0.85);
    };
  });
}
const weightOf = g => Math.min(1, g.count / 8) + 0.3 * g.spread + (g.round ? 1.5 : 0) + g.pixels.length / 400;
const lastIndex = (sorted, v) => sorted.filter(x => x < v).length;
