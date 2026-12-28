import { sequence, glow, struck, held, blend, clamp, smooth, WHITE, GREEN, GOLD } from './light.js';

// Mapping "cast": every role in the music gets its own props, like players in
// a band, and each prop only ever plays its own part. Which group suits which
// role follows from its shape and place, so another set of props gets a cast
// of its own. Hits strike a group or hop from unit to unit; melodies pick the
// unit, or the height on a tall one, by pitch.

// What a group is like, each from 0 to 1.
function traits(g, rig) {
  const u = g.units[0];
  return {
    many: Math.min(1, (g.count - 1) / 11),
    single: g.count === 1 ? 1 : 0,
    high: (g.height - rig.box.y) / rig.box.h,
    wide: Math.min(1, g.spread / 5),
    run: u.tall < 0.25 && u.wide > 0.4 ? 1 : 0, // pieces of a level strip
    frame: !g.round && u.tall > 1 ? 1 : 0, // large outlines
    round: g.round ? 1 : 0, // strands round one spot
    upright: !g.round && u.tall > 2 * u.wide ? 1 : 0,
    small: u.tall < 0.35 && u.wide < 0.35 ? 1 : 0,
  };
}
// What each role looks for in a group.
const WANTS = {
  pulse: { run: 1, high: -1.5, single: 0.4 },
  snap: { upright: 1.5, many: 0.3 },
  shimmer: { small: 0.8, high: -1.5, many: 0.5 },
  bass: { frame: 1.5, wide: 0.3 },
  chords: { run: 1, high: 1 },
  lead: { round: 2, high: 0.3 },
  voice: { small: 0.5, high: 1, many: 0.5, round: 0.9, single: 0.4 },
};
export function castRoles(analysis, rig) {
  const roles = analysis.layers.filter(l => l.events.length).map(l => l.role),
    parts = new Map(),
    rows = rig.groups.map(g => traits(g, rig)),
    score = (role, g) => Object.entries(WANTS[role]).reduce((s, [k, w]) => s + w * rows[g.index][k], 0);
  // The best pairs first, until every role has a group; the groups left over join the role they suit best.
  const pairs = roles.flatMap(role => rig.groups.map(g => ({ role, g, s: score(role, g) }))).sort((a, b) => b.s - a.s),
    taken = new Set();
  for (const { role, g } of pairs)
    if (!taken.has(role) && !parts.has(g)) {
      parts.set(g, role);
      taken.add(role);
    }
  for (const { role, g } of pairs) if (!parts.has(g)) parts.set(g, role);
  // A single prop right on top of a group plays along with it, as a star does with its tree.
  const spot = g => ({ x: avg(g.units.map(u => u.x)), z: avg(g.units.map(u => u.z)) });
  for (const g of rig.groups)
    if (g.count === 1) {
      const u = g.units[0],
        away = o => Math.hypot(spot(o).x - u.x, spot(o).z - u.z),
        under = rig.groups
          .filter(o => o !== g && o.count > 1 && o.height < g.height && away(o) < 0.4)
          .sort((a, b) => b.round - a.round || away(a) - away(b))[0];
      if (under) parts.set(g, parts.get(under));
    }
  return parts;
}
const avg = v => v.reduce((s, x) => s + x, 0) / v.length;

export function cast(analysis, rig) {
  const parts = castRoles(analysis, rig);
  return sequence(analysis, rig, t => {
    const now = {},
      beat = { ...analysis.beatAt(t), length: 60 / analysis.tempo };
    for (const l of analysis.layers) {
      const events = l.active(t, 1.2);
      // How present the instrument is right now: its props glow softly while it plays and go dark when it rests.
      const near = l.last(t),
        resting = near ? smooth((t - near.end - 0.8) / 1.2) : 1;
      now[l.role] = { events, there: 1 - resting, level: l.level(t) };
    }
    return (p, out) => {
      const g = p.group,
        role = parts.get(g),
        { events, there, level } = now[role];
      const own = g.round ? blend(GREEN, p.own, 0.35) : p.own;
      glow(out, own, there * ((g.whole ? 0.24 : 0.14) + 0.1 * level));
      PLAY[role](p, out, t, events, own, g, beat);
    };
  });
}

// How a role is played on whatever group it got.
const PLAY = {
  // The whole group at once, bursting from its middle.
  pulse(p, out, t, events, own, g) {
    const far = g.count > 1 ? Math.abs(p.unit.at - 0.5 + (p.s - 0.5) / g.count) * 2 : p.out;
    for (const e of events) {
      const since = t - e.t - far * 0.09;
      glow(out, blend(own, WHITE, 0.55 * Math.exp(-Math.max(0, since) / 0.05)), e.v * struck(since, 0.17));
    }
  },
  // Every other unit, then the ones between.
  snap(p, out, t, events, own, g) {
    for (const e of events) {
      if (g.count > 1 && (p.unit.k + e.i) % 2) continue;
      const since = t - e.t;
      glow(
        out,
        blend(own, WHITE, (p.k % 4 < 2 ? 0.75 : 0.15) * Math.exp(-Math.max(0, since) / 0.2)),
        e.v * struck(since, 0.24),
      );
    }
  },
  // One unit a hit, hopping along; a long hit (a crash) scatters over all of them.
  shimmer(p, out, t, events, own, g) {
    for (const e of events) {
      const since = t - e.t;
      if (e.d > 0.6) {
        const late = p.r1 * 0.25;
        if (p.r2 < 0.7) glow(out, blend(own, WHITE, 0.6 * p.r3), e.v * struck(since - late, 0.45));
      } else if (e.i % g.count === p.unit.k)
        glow(out, blend(own, WHITE, 0.4 * p.up), (0.45 + 0.55 * e.v) * struck(since, 0.16));
    }
  },
  bass: melody,
  lead: melody,
  voice: melody,
  // A strum runs across the group, from the left and then from the right, and rings on.
  chords(p, out, t, events, own, g, beat) {
    for (const e of events) {
      const across = (p.unit.k + p.s) / g.count,
        since = t - e.t - 0.1 * (e.i % 2 ? 1 - across : across);
      if (since < 0) continue;
      // One that rings longer than a beat or two is struck again, softer, on every beat, always from the other side.
      const again = e.d > 1.5 * beat.length && beat.t > e.t + 0.1 && t < e.end,
        side = (e.i + beat.i) % 2 ? 1 - across : across,
        ring =
          struck(since, 0.2) * 0.55 +
          0.4 * held(t, e, 0.15, 0.5) +
          (again ? 0.5 * struck(t - beat.t - 0.2 * side, 0.16) : 0);
      // The string's own two colours take turns with the height of the chord.
      const lean = p.own[2] > p.own[0] ? e.h : 1 - e.h;
      glow(out, own, e.v * ring * (0.45 + 0.75 * lean));
    }
  },
};

function melody(p, out, t, events, own, g) {
  const u = p.unit;
  for (const e of events) {
    const on = held(t, e, 0.14, 0.7) * (0.45 + 0.55 * e.v);
    if (on < 0.01) continue;
    const since = t - e.t;
    if (g.round) {
      // Strands round one spot: the pitch is a bright ring at that height, and a
      // slice under it moves on with every note.
      const ring = Math.exp(-(((p.up - 0.08 - 0.84 * e.h) / 0.13) ** 2)),
        slice = (((u.k - e.i * 3) % g.count) + g.count) % g.count,
        lit = slice < g.count / 4 || (slice >= g.count / 2 && slice < (3 * g.count) / 4);
      glow(out, blend(GOLD, WHITE, 0.6 * ring), on * ring);
      if (lit && p.up < 0.1 + 0.84 * e.h * clamp(since / 0.09)) glow(out, own, on * 0.75);
    } else if (g.count === 1) {
      glow(out, blend(own, WHITE, 0.35 * e.h), on * (p.out < 0.35 + 0.8 * clamp(since / 0.1) ? 0.9 : 0.2));
    } else if (g.count <= 4) {
      // A few large units: the pitch picks one, and light runs round it while the note lasts.
      const mine = Math.min(g.count - 1, Math.floor(e.h * g.count)) === u.k,
        head = (((p.s - since * 0.9 - e.h) % 1) + 1) % 1;
      glow(out, own, on * (mine ? 0.72 + 0.28 * (1 - head) : 0.12));
      if (mine) glow(out, WHITE, on * 0.5 * smooth(1 - head / 0.12));
    } else {
      // A row: the pitch is a place along it, from left to right, with its neighbours a little.
      const away = Math.abs(u.k - e.h * (g.count - 1));
      glow(out, blend(own, WHITE, 0.35 * smooth(1 - away)), on * Math.exp(-((away / 1.25) ** 2)));
    }
  }
}
