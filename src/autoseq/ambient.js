import { hash, noise } from '../sequences/field.js';
import { clamp, smooth, mix } from './light.js';
import { lastAt } from './analysis.js';
import { cross } from './players.js';
import { related, seedOf } from './palettes.js';
import { mixed } from './moves.js';

// Soft light for music that has no player to follow: no beat, no bass, no tune, as in the opening of an ambient piece.
// Instead of a dark house, the light drifts slowly through a few props, a new prop every few seconds, and it swells
// with the sound itself: the low sounds in the props of the bass and the drum, the high ones in the small props, the
// rest in between. A sound that stands out sends a ring of light over the house. Nothing here follows the beat.

// Green, gold and aqua give far more light than blue and red do. Two colours turned up or down together until they give
// as much light as any other two.
const LIGHT = 0.26,
  fitted = pair => {
    const given = pair.reduce((sum, c) => sum + 0.2126 * c[0] ** 2.2 + 0.7152 * c[1] ** 2.2 + 0.0722 * c[2] ** 2.2, 0),
      by = clamp((LIGHT / (given / pair.length)) ** (1 / 2.2), 0.6, 1.2);
    return pair.map(c => c.map(v => Math.min(1, v * by)));
  };

const TAU = 2 * Math.PI,
  FAR = 4096, // noise that doesn't repeat
  part = v => v - Math.floor(v),
  wave = v => 0.5 - 0.5 * Math.cos(TAU * v);

// How bright a pixel is, from 0 to 1, t seconds into the song. gain makes them all about as bright on the whole.
const soft = (name, gain, shape) => ({ name, gain, shape });
export const SOFT = [
  soft('Northern lights', 0.85, (p, t) => {
    const fold = noise(p.u * 2.2 - t * 0.05, p.v * 0.8, t * 0.06, FAR, FAR, 401) - 0.5,
      curtain = smooth(noise((p.u + 0.5 * fold) * 4 + t * 0.05, p.v * 0.6, t * 0.06, FAR, FAR, 402) * 2.6 - 0.8);
    return curtain * (0.55 + 0.45 * noise(p.u * 16, p.v * 3, t * 0.3, FAR, FAR, 403));
  }),
  soft('Candlelight', 0.75, (p, t) => {
    const flame = noise(p.k * 0.45 + p.unit.k * 7.3 + p.group.index * 41, p.v * 6, t * 0.8, FAR, FAR, 411);
    return smooth(flame * 1.9 - 0.45);
  }),
  soft('Slow tide', 0.91, (p, t) => {
    const edge = noise(p.u * 3, 0, t * 0.1, FAR, FAR, 421) * 0.3 - 0.15;
    return smooth(1.1 - Math.abs(wave(t / 21) * 1.1 - 0.05 - p.v - edge) / 0.3);
  }),
  soft('Stars', 1.03, (p, t) => (p.r3 < 0.5 ? wave(t / (4 + 3 * p.r1) + p.r2) ** 3 : 0.12)),
  soft('Drifting clouds', 0.79, (p, t) =>
    smooth(noise(p.u * 2.6 - t * 0.08, p.v * 1.8 + t * 0.03, t * 0.05, FAR, FAR, 431) * 2.8 - 0.9),
  ),
  soft('Breathing in turn', 0.8, (p, t) => {
    const mine = hash(p.group.index, p.group.count > 4 ? p.unit.k % 4 : p.unit.k, 441);
    return wave(t / 8 + mine) ** 1.5;
  }),
  soft('Snow', 0.88, (p, t) => {
    const column = Math.floor(p.u * 24),
      at = part(p.v * 1.1 + t * (0.13 + 0.06 * hash(column, 1, 451)) + hash(column, 2, 451));
    return at < 0.5 ? 1 - smooth(at / 0.5) : smooth((at - 0.88) / 0.12);
  }),
  soft('Moonlight', 0.85, (p, t) => {
    const u = 0.52 + 0.42 * Math.sin(t * 0.23),
      v = 0.55 + 0.4 * Math.sin(t * 0.14 + 1);
    return smooth(1.15 - Math.hypot(p.u - u, (p.v - v) * 0.8) / 0.4);
  }),
  soft('Slow waves', 0.8, (p, t) => wave(p.u * 1.2 + p.v * 0.4 - t / 9) ** 1.5),
  soft('Embers', 0.97, (p, t) => {
    const column = Math.floor(p.u * 30),
      at = part(p.v * 1.2 - t * (0.08 + 0.05 * hash(column, 1, 541)) + hash(column, 2, 541));
    return (
      smooth(1.1 - Math.abs(at - 0.5) / 0.32) * (0.6 + 0.4 * noise(p.k * 0.7, p.unit.k * 3.1, t * 0.7, FAR, FAR, 542))
    );
  }),
  soft('Two moons', 0.97, (p, t) => {
    const moon = (side, k) =>
      smooth(
        1.15 -
          Math.hypot(p.u - 0.5 - side * 0.42 * Math.cos(t * 0.17), (p.v - 0.5 - 0.35 * Math.sin(t * 0.11 + k)) * 0.8) /
            0.32,
      );
    return Math.max(moon(1, 0), moon(-1, 2));
  }),
  soft('Mist over the ground', 0.71, (p, t) => {
    const top = 0.25 + 0.5 * noise(p.u * 2 - t * 0.07, 0, t * 0.08, FAR, FAR, 551);
    return (
      smooth((top - p.v) / 0.35 + 0.5) * (0.55 + 0.45 * noise(p.u * 5 - t * 0.12, p.v * 3, t * 0.1, FAR, FAR, 552))
    );
  }),
  soft('Sunrise', 0.69, (p, t) =>
    smooth((0.15 + 1.05 * wave(t / 26) - Math.hypot((p.u - 0.6) * 0.8, p.v + 0.1)) / 0.4 + 0.5),
  ),
  soft('Fireflies', 1.2, (p, t) => {
    const near = smooth(noise(p.u * 3 + t * 0.06, p.v * 2, t * 0.09, FAR, FAR, 561) * 3 - 0.9);
    return p.r3 < 0.4 ? near * wave(t / (3 + 3 * p.r1) + p.r2) ** 2 : 0.1;
  }),
  soft('Lanterns', 0.85, (p, t) => wave(t / 11 + hash(p.group.index, p.unit.k, 571)) ** 2),
  soft('Ripples on water', 0.8, (p, t) => wave(Math.hypot(p.u - 0.5, (p.v - 0.15) * 0.8) * 2.2 - t / 8) ** 1.5),
  soft(
    'Slow spiral',
    0.8,
    (p, t) =>
      wave(Math.atan2(p.v - 0.45, p.u - 0.55) / TAU + Math.hypot(p.u - 0.55, (p.v - 0.45) * 0.8) * 0.8 - t / 14) ** 1.5,
  ),
];

const SCENE = 20, // seconds a scene lasts, about
  MELT = 4, // and it takes to go over into the next
  TURN = 1.2, // or into the first one of a new part, which has to be seen at once
  LONG = 8, // a softer moment than this is only a rest
  FIRST = 3, // props that begin
  EACH = 5, // seconds until the next one joins
  RING = { fast: 0.3, wide: 0.16, long: 1.1 }, // houses a second, houses, and seconds until it has faded
  STEP = 0.25;

// parts are those of the concert. players(t) is how many groups of props have something to play. Gives at(t): null, or
// the soft light of that moment: { of, light, name, colors }, with of(group) how much a group takes part, from 0 to 1.
export function ambient(analysis, rig, parts, colours, players) {
  const { air } = analysis;
  if (!air) return () => null;

  // Every row of calm parts is one long breath.
  const calm = [];
  for (const p of parts) {
    if (p.tier) continue;
    if (calm.at(-1)?.end === p.t) calm.at(-1).end = p.next?.t ?? analysis.seconds;
    else calm.push({ t: p.t, end: p.next?.t ?? analysis.seconds });
  }
  const long = calm.filter(c => c.end - c.t > LONG);

  // How much of it is needed: where the music is soft, where hardly anybody plays, and in a calm part that goes on.
  const inside = (t, c) => {
      // At the end of a song soft can mean that it fades out, and then so does this.
      const last = c.end >= analysis.seconds,
        alone = [1, 0.3][players(t)] ?? 0,
        needed = Math.max(last ? 0 : air.soft(t), alone, c.end - c.t > 20 ? smooth((t - c.t - 6) / 8) : 0);
      return last ? needed * smooth((analysis.seconds - t) / 12) : needed;
    },
    n = Math.ceil(analysis.seconds / STEP) + 1,
    wanted = Float32Array.from({ length: n }, (_, i) => {
      const t = i * STEP,
        c = long[lastAt(long, t)],
        p = parts[Math.max(0, lastAt(parts, t))];
      if (c && t < c.end) return inside(t, c);
      if (!p.tier) return 0;
      // Where the players start one by one it makes room for them; where all of them do it is gone at once.
      const after = c && p.tier < 2 && p.t < c.end + 0.1 ? inside(c.end - 0.5, c) * (1 - smooth((t - c.end) / 14)) : 0;
      return players(t) ? after : 1;
    }),
    // It comes and goes slowly, and is gone when a bigger part starts.
    amount = wanted.map((_, i) => {
      let v = 0;
      for (let k = -4; k <= 4; k++) v += wanted[clamp(i + k, 0, n - 1)] / 9;
      return v;
    });

  const scenes = [];
  for (const p of parts) {
    const end = p.next?.t ?? analysis.seconds,
      count = Math.max(1, Math.round((end - p.t) / SCENE)),
      own = colours.get(p.label).colors.slice(0, 2),
      looks = [own, ...related(own)].map(fitted);
    for (let k = 0; k < count; k++)
      scenes.push({
        t: p.t + ((end - p.t) * k) / count,
        melt: k ? MELT : TURN,
        // The colours of the part, and in every second scene ones that are close to them.
        colors: (k % 2 && looks[(k + 1) / 2]) || looks[0],
      });
  }
  // A new part of a few seconds doesn't change the scene.
  const moves = mixed(SOFT, seedOf(parts));
  let move = -1;
  scenes.forEach((s, k) => {
    const until = scenes[k + 1]?.t ?? analysis.seconds;
    if (k === 0 || until - s.t > LONG) move++;
    s.move = moves[Math.max(0, move) % moves.length];
  });

  // Who begins differs per calm part; the tallest and the longest props are the first.
  const size = g => Math.max(...g.units.map(u => u.tall)) + 0.2 * g.count * Math.max(...g.units.map(u => u.wide)),
    order = new Map(
      rig.groups
        .filter(g => !g.whole)
        .sort((a, b) => size(b) - size(a))
        .map((g, k) => [g, k]),
    ),
    others = order.size;

  return t => {
    const at = t / STEP,
      k = Math.min(n - 2, Math.floor(at)),
      much = mix(amount[k], amount[k + 1], at - k);
    if (much < 0.01) return null;
    const c = Math.max(0, lastAt(long, t)),
      joined = FIRST + (t - (long[c]?.t ?? 0)) / EACH,
      s = Math.max(0, lastAt(scenes, t)),
      scene = scenes[s],
      old = scenes[s - 1] ?? scene,
      ready = smooth((t - scene.t) / scene.melt),
      bands = [air.low(t), air.mid(t), air.high(t)],
      rings = [];
    for (let i = lastAt(air.events, t); i >= 0 && t - air.events[i].t < 3 * RING.long; i--) {
      const e = air.events[i],
        age = t - e.t;
      rings.push({
        // From somewhere across the house, as high up as the sound is.
        u: 0.1 + 0.8 * hash(e.i, 1, 461),
        v: e.h,
        far: age * RING.fast,
        light: e.v * smooth(age / 0.15) * Math.exp(-age / RING.long),
      });
    }
    const ring = p =>
        rings.reduce((most, r) => {
          const off = Math.abs(Math.hypot(p.u - r.u, (p.v - r.v) * 0.7) - r.far) / RING.wide;
          return off < 1 ? Math.max(most, r.light * (1 - off * off)) : most;
        }, 0),
      wander = p => smooth(noise(p.u * 1.7 + t * 0.03, p.v * 1.4, t * 0.05, FAR, FAR, 471) * 2.4 - 0.7);
    return {
      name: scene.move.name,
      colors: scene.colors,
      // The words are for the full parts.
      of: g => (g.whole ? 0 : much * smooth(joined - ((order.get(g) + 4 * c) % others))),
      // band says which of the three sounds a prop follows.
      light(p, band) {
        const { shape } = scene.move,
          drift = ready >= 1 || scene.move === old.move ? shape(p, t) : mix(old.move.shape(p, t), shape(p, t), ready),
          gain = mix(old.move.gain, scene.move.gain, ready),
          crest = ring(p),
          share = wander(p),
          mine = colors => cross(colors[0], colors[1], share);
        return {
          level: gain * (0.32 + 0.85 * drift * (0.55 + 0.45 * bands[band])) + 0.4 * crest,
          color: ready >= 1 ? mine(scene.colors) : cross(mine(old.colors), mine(scene.colors), ready),
        };
      },
    };
  };
}
