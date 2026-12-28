import { clamp, mix, smooth } from './light.js';
import { PLAY, swell } from './players.js';

// How a player moves its light over its props. There are several ways per shape of prop, and each kind of part in a song
// has its own. A move gives how bright a pixel is, from 0 to 1, and gets:
//   p, t   the pixel and the time
//   me     the player: { line, swell, hit }; hit(lag) is the last bass note, seconds later
//   c      { x, base, full, turn, steps, bar }: how big a moment it is, what stays lit, the tree's turn, the beats so
//          far as steps that glide, and { k, at }: which bar this is and how far it is
// Whatever travels takes a bar or more to cross a prop, so nothing flashes.

const TAU = 2 * Math.PI,
  part = v => v - Math.floor(v),
  // A soft spot of light around c on a ring of length 1.
  spot = (a, c, width) => {
    const far = Math.abs(part(a - c + 0.5) - 0.5);
    return smooth(1 - far / width);
  },
  // From one end to the other and back.
  swing = v => 1 - Math.abs(1 - 2 * part(v)),
  across = p => (p.unit.k + p.s) / p.group.count,
  // The calm parts take two bars for what a full one does in one.
  slowly = c => (c.full > 0.5 ? 1 : 0.5),
  lit = (base, v) => base + (1 - base) * clamp(v),
  // How far a prop has filled up at the start of this beat, over one bar or two.
  filled = c => {
    const long = c.full > 0.5 ? 1 : 2;
    return { k: Math.floor(c.bar.k / long), at: ((c.bar.k % long) + c.bar.at) / long };
  };
const play = (id, name) => ({ name, run: (p, t, me, c) => PLAY[id](p, t, me, c) });

// Long level strips, in pieces from left to right.
const STRIP = [
  play('chords', 'Slow wave'),
  {
    name: 'Running light',
    run: (p, t, me, c) =>
      lit(c.base, 0.2 * me.swell.on + 0.8 * spot(across(p), (c.steps * slowly(c)) / 4 + (p.group.index % 2) / 2, 0.24)),
  },
  {
    name: 'Filling up',
    run(p, t, me, c) {
      const { k, at } = filled(c),
        a = k % 2 ? 1 - across(p) : across(p);
      // Full just before the end of the bar, and then it lets go.
      return lit(
        c.base,
        smooth((at * 1.25 - a) / 0.14) * (1 - smooth((at - 0.93) / 0.07)) * (0.65 + 0.35 * me.swell.on),
      );
    },
  },
  {
    name: 'From both sides',
    run: (p, t, me, c) => lit(c.base, swell(t, me.line, (1 - Math.abs(2 * across(p) - 1)) * mix(0.7, 0.4, c.x)).on),
  },
  {
    name: 'Twinkling',
    run(p, t, me, c) {
      const own = Math.sin(Math.PI * part(t / (1.8 + 1.4 * p.r1) + p.r2)) ** 4;
      return lit(c.base * 0.7, own * (0.6 + 0.4 * me.swell.on));
    },
  },
];
// Large outlines and whatever else plays the low notes: always on the note, but not always everywhere at once.
const LOW = [
  {
    name: 'Jumping with the bass',
    // All of it at once, and in a group of a few large ones that of its pitch the most.
    run(p, t, me, c) {
      const n = p.group.count > 4 ? 1 : p.group.count,
        { e, last, move } = me.swell,
        mine = h => (Math.min(n - 1, Math.floor(h * n)) === p.unit.k ? 1 : 0.7);
      if (!e) return c.base;
      return lit(c.base, me.hit(0) * (n > 1 ? mix(mine(last?.h ?? e.h), mine(e.h), move) : 1));
    },
  },
  {
    name: 'Drawn by the bass',
    run: (p, t, me, c) => lit(c.base, me.hit((p.group.count > 4 ? Math.abs(across(p) - 0.5) * 2 : p.s) * 0.28)),
  },
  {
    name: 'One by one with the bass',
    run(p, t, me, c) {
      const { e, move } = me.swell,
        n = Math.min(4, p.group.count),
        mine = i => (Math.floor((p.unit.k * n) / p.group.count) === ((i % n) + n) % n ? 1 : 0.3);
      return e ? lit(c.base, me.hit(0) * mix(mine(e.i - 1), mine(e.i), move)) : c.base;
    },
  },
  {
    name: 'Round and round with the bass',
    run(p, t, me, c) {
      const a = p.group.count > 4 ? across(p) : p.s;
      return lit(c.base, me.hit(0) * mix(0.4, 1, spot(a, (c.steps * slowly(c)) / 4, 0.3)));
    },
  },
];
// A row of small props.
const row = first => [
  first,
  {
    name: 'Rolling wave',
    run: (p, t, me, c) =>
      lit(
        c.base,
        (0.5 + 0.5 * Math.cos(TAU * (p.unit.at * 1.25 - (c.steps * slowly(c)) / 4))) ** 1.5 * (0.7 + 0.3 * me.swell.on),
      ),
  },
  {
    name: 'There and back',
    run(p, t, me, c) {
      const at = swing((c.steps * slowly(c)) / 8) * (p.group.count - 1);
      return lit(c.base, smooth(1.3 - Math.abs(p.unit.k - at) * 0.6) * (0.8 + 0.2 * me.swell.on));
    },
  },
  {
    name: 'Building up',
    run(p, t, me, c) {
      const { k, at } = filled(c),
        place = k % 2 ? p.group.count - 1 - p.unit.k : p.unit.k;
      return lit(
        c.base,
        smooth(at * (p.group.count + 1) - place) * (1 - smooth((at - 0.93) / 0.07)) * (0.75 + 0.25 * me.swell.on),
      );
    },
  },
  {
    name: 'From the middle',
    run(p, t, me, c) {
      const far = Math.abs(p.unit.at - 0.5) * 2;
      return lit(c.base, spot(far * 0.75, (c.steps * slowly(c)) / 4, 0.3) * (0.8 + 0.2 * me.swell.on));
    },
  },
];
// Strands round one spot, such as a tree.
const ROUND = [
  play('round', 'Turning arms'),
  {
    name: 'Rising rings',
    run: (p, t, me, c) =>
      lit(
        c.base,
        (0.5 + 0.5 * Math.cos(TAU * (p.up * 1.5 - (c.steps * slowly(c)) / 4))) ** 1.5 * (0.7 + 0.3 * me.swell.on),
      ),
  },
  {
    name: 'Spiral',
    run: (p, t, me, c) =>
      lit(
        c.base,
        smooth(0.5 + 0.9 * Math.cos(TAU * (p.unit.k / p.group.count + p.up * 1.5 - c.turn))) *
          (0.65 + 0.35 * me.swell.on),
      ),
  },
  {
    name: 'Strands take turns',
    run(p, t, me, c) {
      const side = 0.5 + 0.5 * Math.cos(Math.PI * c.steps * slowly(c)),
        mine = p.unit.k % 4 < 2 ? side : 1 - side;
      return lit(c.base, smooth(mine) * (0.6 + 0.4 * me.swell.on));
    },
  },
];
// One or a few shapes of their own.
const SHAPE = [
  play('voice', 'With the tune'),
  {
    name: 'Sweeping round',
    run: (p, t, me, c) => lit(c.base, spot(p.turn, (c.steps * slowly(c)) / 4, 0.42) * (0.75 + 0.25 * me.swell.on)),
  },
  {
    name: 'Opening up',
    run: (p, t, me, c) => lit(c.base, swell(t, me.line, (p.group.pixels.length > 1 ? p.out : 0) * 0.35).on),
  },
];
// Words, while somebody sings and in a full part. They are played by the mapping itself, as they have to stay readable.
export const CALM_WORDS = ['A word per line', 'Both words sing', 'Rolling letters'],
  FULL_WORDS = ['Colours move along', 'Colours run through', 'Whole words change'];

// The moves a group of props can make, from its shape and what it plays. The first one is the plainest.
export function movesFor(g, role) {
  if (role === 'bass' || role === 'pulse') return LOW;
  if (g.round) return ROUND;
  if (g.count > 4 && g.units[0].wide > 2 * g.units[0].tall) return STRIP;
  if (g.count > 4) return row(role === 'shimmer' ? play('shimmer', 'A few at a time') : play('snap', 'Taking turns'));
  return SHAPE;
}
