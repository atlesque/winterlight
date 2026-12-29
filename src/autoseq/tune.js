import { clamp, smooth } from './light.js';
import { lastAt } from './analysis.js';
import { cross, even } from './players.js';
import { mixed } from './moves.js';
import { seedOf } from './palettes.js';

// A tune without a band around it, such as a synthesizer that opens a song (docs/auto-sequences.md, "A tune on its own").
// The whole house plays it: every note lights one place, and how high the note is says where.

// How much of a note a pixel gets, from 0 to 1. The note is { h, i, age }: how high it is, from 0 to 1, its number, and
// the seconds since it began. order numbers the units of all props.
const near = (at, h, wide) => {
    const off = Math.abs(at - h) / wide;
    return off < 1 ? 1 - off * off : 0;
  },
  upTo = (at, h) => smooth((h - at) / 0.08 + 0.5),
  // A place along every prop: from piece to piece, or up a single one.
  along = p => (p.group.count > 2 ? p.unit.at : p.unit.tall > 0.1 ? p.up : p.s);
export const TUNES = [
  { name: 'Low notes left, high notes right', light: (p, { h }) => near(p.u, h, 0.17) },
  { name: 'High notes at the top', light: (p, { h }) => near(p.v, h, 0.2) },
  { name: 'High notes at the sides', light: (p, { h }) => near(Math.abs(p.u - 0.5) * 2, h, 0.2) },
  // Whole props, seven notes to a scale and then the first ones again.
  { name: 'Every note its own props', light: (p, { h }, order) => near(((order.get(p.unit) * 3) % 7) / 6, h, 0.25) },
  { name: 'Low notes right, high notes left', light: (p, { h }) => near(1 - p.u, h, 0.17) },
  { name: 'High notes in the middle', light: (p, { h }) => near(1 - Math.abs(p.u - 0.5) * 2, h, 0.2) },
  { name: 'From corner to corner', light: (p, { h }) => near((0.6 * p.u + 0.4 * p.v - 0.24) * 1.6, h, 0.2) },
  { name: 'Filled as high as the note', light: (p, { h }) => 0.65 * upTo(p.v, h) },
  { name: 'Filled from the left', light: (p, { h }) => 0.75 * upTo(p.u, h) },
  {
    name: 'Rings from every note',
    light(p, { h, age }) {
      const far = Math.hypot(p.u - h, (p.v - 0.45) * 0.7);
      return Math.max(near(far, 0, 0.14), 0.6 * near(far, 0.1 + age * 0.9, 0.14) * smooth(1.3 - age));
    },
  },
  { name: 'The scale on every prop', light: (p, { h }) => near(along(p), h, 0.24) },
  {
    name: 'Prop after prop',
    light: (p, { i }) => (p.group.index % 4 === i % 4 ? 0.9 : 0),
  },
  {
    name: 'Left and right in turn',
    light: (p, { h, i }) => ((p.u > 0.55 ? 1 : 0) === i % 2 ? near(p.v, h, 0.45) : 0),
  },
];
const EARLY = 0.03, // it takes a light that long to come up
  FALL = 0.45, // seconds in which a note that is held gets softer
  GONE = 0.16, // and in which it goes once the next one plays
  REST = 0.2, // what is left of every prop between the notes
  EDGE = 0.15; // seconds from and to the players around it

// parts and scenes are those of the concert. Gives at(t): null, or { share, name, colors, light(p) }, with share how
// much of the light is the tune's.
export function tunes(analysis, rig, parts, scenes) {
  const lead = analysis.layer('lead'),
    alone = lead ? parts.filter(p => p.alone && p.tier < 2) : [];
  if (!alone.length) return () => null;
  // Parts in a row are one passage.
  const runs = [];
  for (const p of alone) {
    const end = p.next?.t ?? analysis.seconds;
    if (runs.at(-1)?.end === p.t) runs.at(-1).end = end;
    else runs.push({ t: p.t, end });
  }
  const moves = mixed(TUNES, seedOf(parts), 1);
  let nth = 0;
  for (const r of runs) {
    const events = lead.events.filter(e => e.t >= r.t - 0.05 && e.t < r.end - 0.1),
      heights = events.map(e => e.h).sort((a, b) => a - b),
      low = heights[Math.floor(0.08 * heights.length)] ?? 0,
      high = heights.at(-1) ?? 1;
    r.notes = events.map((e, k) => ({
      i: k,
      t: e.t - EARLY,
      until: Math.min(e.t + e.d, events[k + 1]?.t ?? r.end) - EARLY,
      v: 0.75 + 0.25 * e.v,
      // The lowest and the highest note are on the first and the last props, not beside them.
      h: 0.05 + 0.9 * (high > low ? clamp((e.h - low) / (high - low)) : 0.5),
    }));
    r.scenes = scenes.filter(s => s.t >= r.t - 0.05 && s.t < r.end - 0.1).map(s => ({ ...s, move: nth++ }));
  }
  const order = new Map(
    rig.groups
      .filter(g => !g.whole)
      .flatMap(g => g.units)
      .map((u, k) => [u, k]),
  );

  return t => {
    const run = runs[lastAt(runs, t)];
    if (!run || t > run.end + EDGE) return null;
    const share = (run.t > EDGE ? smooth((t - run.t) / EDGE) : 1) * (1 - smooth((t - run.end) / EDGE)),
      sceneAt = when => run.scenes[Math.max(0, lastAt(run.scenes, when + 0.1))],
      now = sceneAt(t),
      lit = [];
    for (let i = lastAt(run.notes, t); i >= 0 && t - run.notes[i].t < 3; i--) {
      const n = run.notes[i],
        held = Math.min(t, n.until) - n.t,
        light = n.v * smooth((t - n.t) / 0.05) * (0.6 + 0.4 * Math.exp(-held / FALL)),
        left = light * Math.exp(-Math.max(0, t - n.until) / GONE);
      if (left < 0.01) continue;
      // A note stays where it began, also when the next scene starts.
      const { move, colors } = sceneAt(n.t);
      lit.push({
        ...n,
        age: t - n.t,
        move: moves[move % moves.length],
        left,
        color: even(cross(colors[0], colors[1], n.h)),
      });
    }
    return {
      share,
      name: moves[now.move % moves.length].name,
      colors: now.colors.slice(0, 2),
      light(p) {
        let level = REST,
          color = null,
          most = 0;
        for (const n of lit) {
          const v = n.left * n.move.light(p, n, order);
          level = Math.max(level, REST + (1 - REST) * v);
          if (v > most) [most, color] = [v, n.color];
        }
        return { level, color: color ?? now.colors[0] };
      },
    };
  };
}
