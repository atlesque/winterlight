import { clamp, smooth } from './light.js';
import { lastAt } from './analysis.js';
import { cross, even } from './players.js';

// A tune without a band around it, such as a synthesizer that opens a song (docs/auto-sequences.md, "A tune on its own").
// The whole house plays it: every note lights one place, and how high the note is says where.

// where(p, order) is how high a note a pixel stands for, from 0 to 1, and wide how much of the scale it takes part in.
export const TUNES = [
  { name: 'Low notes left, high notes right', wide: 0.17, where: p => p.u },
  { name: 'High notes at the top', wide: 0.2, where: p => p.v },
  { name: 'High notes at the sides', wide: 0.2, where: p => Math.abs(p.u - 0.5) * 2 },
  // Whole props, seven notes to a scale and then the first ones again.
  { name: 'Every note its own props', wide: 0.25, where: (p, order) => ((order.get(p.unit) * 3) % 7) / 6 },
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
  let nth = 0;
  for (const r of runs) {
    const events = lead.events.filter(e => e.t >= r.t - 0.05 && e.t < r.end - 0.1),
      heights = events.map(e => e.h).sort((a, b) => a - b),
      low = heights[Math.floor(0.08 * heights.length)] ?? 0,
      high = heights.at(-1) ?? 1;
    r.notes = events.map((e, k) => ({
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
      lit.push({ ...TUNES[move % TUNES.length], h: n.h, left, color: even(cross(colors[0], colors[1], n.h)) });
    }
    return {
      share,
      name: TUNES[now.move % TUNES.length].name,
      colors: now.colors.slice(0, 2),
      light(p) {
        let level = REST,
          color = null,
          most = 0;
        for (const n of lit) {
          const off = Math.abs(n.where(p, order) - n.h) / n.wide,
            v = off < 1 ? n.left * (1 - off * off) : 0;
          level = Math.max(level, REST + (1 - REST) * v);
          if (v > most) [most, color] = [v, n.color];
        }
        return { level, color: color ?? now.colors[0] };
      },
    };
  };
}
