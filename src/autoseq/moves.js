import { hash } from '../sequences/field.js';
import { clamp, mix, smooth } from './light.js';
import { PLAY, swell } from './players.js';

// How a player moves its light over its props. There are many ways per shape of prop, some for the whole house together,
// and some that only suit drums that race. A move gives how bright a pixel is, from 0 to 1, and gets:
//   p, t   the pixel and the time
//   me     the player: { line, swell, hit, kick }; hit(lag) is the last bass note, seconds later, and kick is
//          { n, since }, the hits of the bass drum so far and the seconds since the last one
//   c      { x, base, steps, flow }: how big a moment it is, what stays lit, and the time in steps. A step is a beat, or
//          two in a calm part, or a part of one where the drums race. steps glide from one beat to the next, and flow
//          goes on evenly. Nearly everything takes four steps to come round.
// Light travels instead of flashing, so it can be fast without flicker.

const TAU = 2 * Math.PI,
  part = v => v - Math.floor(v),
  // How far apart two places are on a ring of length 1.
  apart = (a, b) => Math.abs(part(a - b + 0.5) - 0.5),
  // A soft spot of light around c on such a ring.
  spot = (a, c, width) => smooth(1 - apart(a, c) / width),
  // A light with a tail behind it, going up the ring.
  comet = (a, c, tail) => smooth(1 - part(c - a) / tail) * smooth((1 - part(c - a)) / 0.06),
  // From one end to the other and back.
  swing = v => 1 - Math.abs(1 - 2 * part(v)),
  // Light and dark after each other, a little more dark.
  wave = v => (0.5 + 0.5 * Math.cos(TAU * v)) ** 1.5,
  // The same with more light, for the whole house.
  broad = v => 0.5 + 0.5 * Math.cos(TAU * v),
  across = p => (p.unit.k + p.s) / p.group.count,
  lit = (base, v) => base + (1 - base) * clamp(v),
  // The part that moves with the notes: a move is never quite still.
  lively = (me, share) => 1 - share + share * me.swell.on,
  // Goes over from one step to the next: a(step) and a(step + 1).
  over = (steps, a) => {
    const k = Math.floor(steps);
    return mix(a(k), a(k + 1), smooth((steps - k) / 0.7));
  },
  turn = (n, of) => ((n % of) + of) % of,
  odd = n => turn(n, 2);

// The same list in an order of the song's own, so that every song shows another part of a long list. The first ones may
// keep their place.
export function mixed(list, seed, keep = 0) {
  const rest = list.slice(keep).map((m, k) => ({ m, at: hash(seed, k, 487) }));
  return [...list.slice(0, keep), ...rest.sort((a, b) => a.at - b.at).map(r => r.m)];
}

const play = (id, name) => ({ name, run: (p, t, me, c) => PLAY[id](p, t, me, c) });
const move = (name, share, shape) => ({
  name,
  run: (p, t, me, c) => lit(c.base, shape(p, c.steps, c, t, me) * lively(me, share)),
});
// Light that fills a prop in four steps and then lets go, the other way round each time.
const filling = (a, flow) => {
  const at = part(flow / 4),
    from = odd(Math.floor(flow / 4)) ? 1 - a : a;
  return smooth((at * 1.25 - from) / 0.14) * (1 - smooth((at - 0.93) / 0.07));
};
const twinkle = (p, t) => Math.sin(Math.PI * part(t / (1.8 + 1.4 * p.r1) + p.r2)) ** 4;

// Long level strips, in pieces from left to right.
const STRIP = [
  play('chords', 'Slow wave'),
  move('Running light', 0.25, (p, s) => spot(across(p), s / 4 + (p.group.index % 2) / 2, 0.24)),
  move('Filling up', 0.35, (p, s, c) => filling(across(p), c.flow)),
  {
    name: 'From both sides',
    run: (p, t, me, c) => lit(c.base, swell(t, me.line, (1 - Math.abs(2 * across(p) - 1)) * mix(0.7, 0.4, c.x)).on),
  },
  move('Every other piece', 0.3, (p, s) => over(s, k => odd(p.unit.k + k))),
  {
    name: 'Twinkling',
    run: (p, t, me, c) => lit(c.base * 0.7, twinkle(p, t) * lively(me, 0.4)),
  },
  move('Comet', 0.2, (p, s) => comet(odd(Math.floor(s / 4)) ? 1 - across(p) : across(p), s / 4, 0.55)),
  move('Ripples from the middle', 0.3, (p, s) => wave(Math.abs(2 * across(p) - 1) - s / 4)),
  move('Pieces at random', 0.25, (p, s) => over(s, k => (hash(p.unit.k, k, 11 + p.group.index) > 0.55 ? 1 : 0.08))),
  move('Two lights that cross', 0.25, (p, s) => {
    const at = swing(s / 8);
    return Math.max(smooth(1 - Math.abs(across(p) - at) / 0.2), smooth(1 - Math.abs(across(p) - 1 + at) / 0.2));
  }),
  move('Marching dots', 0.35, (p, s) => wave(across(p) * 9 - s / 4)),
  move('Tide', 0.2, (p, s) => smooth((0.12 + 0.88 * swing(s / 8) - across(p)) / 0.18)),
  move('Breathing', 0.3, (p, s, c) => 0.5 - 0.5 * Math.cos((TAU * c.flow) / 4)),
  move('There and back', 0.2, (p, s) => smooth(1.2 - Math.abs(across(p) - 0.12 - 0.76 * swing(s / 8)) / 0.18)),
  move('Opening and closing', 0.25, (p, s) => smooth((0.1 + 1.05 * swing(s / 8) - Math.abs(2 * across(p) - 1)) / 0.15)),
  move('Blocks trade places', 0.3, (p, s) => over(s, k => (odd(Math.floor(across(p) * 4) + k) ? 1 : 0.06))),
  move('Three running lights', 0.25, (p, s) => spot(across(p) * 3, s / 4, 0.34)),
  move('Stairs', 0.3, (p, s) => over(s, k => (Math.floor(across(p) * 4) <= turn(k, 4) ? 1 : 0.06))),
  move('Dashes that grow', 0.25, (p, s) => smooth((0.12 + 0.95 * swing(s / 8) - 2 * apart(across(p) * 6, 0)) / 0.2)),
];
// Large outlines and whatever else plays the low notes: always on the note, but not always everywhere at once.
const bass = (name, share) => ({
  name,
  run: (p, t, me, c) => (me.swell.e ? lit(c.base, share(p, me, c)) : c.base),
});
const place = p => (p.group.count > 4 ? across(p) : p.s), // along the row, or along each outline
  // How much a prop has of the light of a note: from the note before to this one.
  turns = (me, mine) => mix(mine(me.swell.e.i - 1), mine(me.swell.e.i), me.swell.move);
const LOW = [
  bass('Jumping with the bass', (p, me) => {
    // All of it at once, and in a group of a few large ones that of its pitch the most.
    const n = p.group.count > 4 ? 1 : p.group.count,
      { e, last, move } = me.swell,
      mine = h => (Math.min(n - 1, Math.floor(h * n)) === p.unit.k ? 1 : 0.7);
    return me.hit(0) * (n > 1 ? mix(mine(last?.h ?? e.h), mine(e.h), move) : 1);
  }),
  bass('Drawn by the bass', (p, me) => me.hit((p.group.count > 4 ? Math.abs(across(p) - 0.5) * 2 : p.s) * 0.28)),
  bass('One by one with the bass', (p, me) => {
    const n = Math.min(4, p.group.count);
    return me.hit(0) * turns(me, i => (Math.floor((p.unit.k * n) / p.group.count) === ((i % n) + n) % n ? 1 : 0.3));
  }),
  bass('Round and round with the bass', (p, me, c) => me.hit(0) * mix(0.4, 1, spot(place(p), c.steps / 4, 0.3))),
  bass(
    'Left and right with the bass',
    (p, me) => me.hit(0) * turns(me, i => (odd(i) === (p.u > middle(p.group) ? 1 : 0) ? 1 : 0.22)),
  ),
  bass('Dashes with the bass', (p, me) => me.hit(0) * turns(me, i => (odd(Math.floor(place(p) * 12) + i) ? 1 : 0.18))),
  bass('Growing with the bass', (p, me) => {
    const n = ((me.swell.e.i % 4) + 4) % 4;
    return Math.max(0.3 * me.hit(0), me.hit(0) * smooth(((n + me.swell.move) / 4 - place(p)) / 0.08 + 0.5));
  }),
  bass('Drawn from both ends', (p, me) => me.hit((1 - Math.abs(2 * place(p) - 1)) * 0.3)),
  bass('Rolling over the front', (p, me) => me.hit(Math.abs(p.u - 0.15) * 0.4)),
  bass('Rolling back over the front', (p, me) => me.hit(Math.abs(p.u - 0.95) * 0.4)),
  bass('Climbing with the bass', (p, me) => me.hit(p.up * 0.12 + p.v * 0.25)),
  bass('Halves with the bass', (p, me) => me.hit(0) * turns(me, i => (odd(i) === (place(p) < 0.5 ? 1 : 0) ? 1 : 0.2))),
  bass(
    'Two turning lights with the bass',
    (p, me, c) => me.hit(0) * mix(0.35, 1, spot(place(p) * 2, -c.steps / 4, 0.36)),
  ),
  bass('Sparks with the bass', (p, me) => me.hit(0) * turns(me, i => (hash(p.i, i, 61) > 0.5 ? 1 : 0.2))),
  bass(
    'Quarters with the bass',
    (p, me) => me.hit(0) * turns(me, i => (Math.floor(place(p) * 4) === turn(i, 4) ? 1 : 0.3)),
  ),
];
const middle = g => g.pixels.reduce((s, p) => s + p.u, 0) / g.pixels.length;
// A row of small props.
const row = first => [
  first,
  move('Rolling wave', 0.3, (p, s) => wave(p.unit.at * 1.25 - s / 4)),
  move('There and back', 0.2, (p, s) => smooth(1.3 - Math.abs(p.unit.k - swing(s / 8) * (p.group.count - 1)) * 0.6)),
  move('Building up', 0.25, (p, s, c) => filling((p.unit.k + 0.5) / p.group.count, c.flow)),
  move('From the middle', 0.2, (p, s) => spot(Math.abs(p.unit.at - 0.5) * 1.5, s / 4, 0.3)),
  move('Every other one', 0.3, (p, s) => over(s, k => odd(p.unit.k + k))),
  move('Any of them', 0.25, (p, s) => over(s, k => (hash(p.unit.k, k, 31 + p.group.index) > 0.6 ? 1 : 0.05))),
  move('Two by two', 0.25, (p, s) => over(s, k => ((Math.floor(p.unit.k / 2) - k) % 3 ? 0.05 : 1))),
  move('From both ends', 0.2, (p, s) => spot(Math.abs(p.unit.at - 0.5) * 1.5, -s / 4, 0.3)),
  move('Comet', 0.2, (p, s) => comet(p.unit.k / p.group.count, s / 4, 0.6)),
  move('Tide', 0.2, (p, s) => smooth((0.1 + 0.9 * swing(s / 8) - p.unit.at) / 0.2)),
  move('One rests', 0.3, (p, s) => over(s, k => (turn(p.unit.k - k, 4) ? 1 : 0.04))),
  move('Halves in turn', 0.3, (p, s) => over(s, k => (odd(k) === (p.unit.at > 0.5 ? 1 : 0) ? 1 : 0.05))),
  move('Climbing light', 0.25, (p, s) => wave(p.up * 0.8 + p.unit.at * 0.5 - s / 4)),
  move('Filling from below', 0.25, (p, s, c) => filling(p.up, c.flow)),
  move('Climbing stripes', 0.3, (p, s) => wave(p.s * 3 - s / 4)),
  move('Two lights that cross', 0.2, (p, s) => {
    const at = swing(s / 8);
    return Math.max(smooth(1.1 - Math.abs(p.unit.at - at) / 0.26), smooth(1.1 - Math.abs(p.unit.at - 1 + at) / 0.26));
  }),
  move('Leapfrog', 0.2, (p, s) => over(s, k => (turn(p.unit.k - 2 * k, 5) ? 0.06 : 1))),
];
// Strands round one spot, such as a tree.
const round = p => p.unit.k / p.group.count;
const ROUND = [
  play('round', 'Turning arms'),
  move('Rising rings', 0.3, (p, s) => wave(p.up * 1.5 - s / 4)),
  move('Spiral', 0.3, (p, s) => smooth(0.5 + 0.9 * Math.cos(TAU * (round(p) + p.up * 1.5 - s / 8)))),
  move('Strands take turns', 0.4, (p, s) => over(s, k => odd(Math.floor(p.unit.k / 2) + k))),
  {
    name: 'As high as the tune',
    run(p, t, me, c) {
      const { e, last, move: gone } = me.swell,
        h = e ? mix(last?.h ?? e.h, e.h, gone) : 0.3;
      return lit(c.base, smooth((0.25 + 0.75 * h - p.up) / 0.12 + 0.5) * lively(me, 0.4));
    },
  },
  move('Snowfall', 0.1, (p, s) => comet(1 - p.up, s / 6 + hash(p.unit.k, 5, 7), 0.4)),
  move('Falling rings', 0.3, (p, s) => wave(p.up * 1.5 + s / 4)),
  move('Fan', 0.25, (p, s) => smooth((0.08 + 0.5 * swing(s / 8) - apart(round(p), 0.25)) / 0.08)),
  move('Double spiral', 0.3, (p, s) =>
    Math.max(
      smooth(0.1 + 1.2 * Math.cos(TAU * (round(p) + p.up - s / 8))),
      smooth(0.1 + 1.2 * Math.cos(TAU * (round(p) - p.up + s / 8))),
    ),
  ),
  move('Lighthouse', 0.15, (p, s) => spot(round(p), s / 8, 0.2)),
  { name: 'Twinkling', run: (p, t, me, c) => lit(c.base * 0.6, twinkle(p, t) * lively(me, 0.4)) },
  move('Filling from below', 0.25, (p, s, c) => filling(p.up, c.flow)),
  move('Candy stripes', 0.3, (p, s) => smooth(0.5 + 0.9 * Math.cos(TAU * (round(p) * 2 + p.up * 1.2 - s / 4)))),
  move('Half the tree turns', 0.25, (p, s) => smooth((0.29 - apart(round(p), s / 8)) / 0.08)),
  move('Rings that meet', 0.3, (p, s) => wave(Math.abs(p.up - 0.5) * 2 + s / 4)),
  move('Zigzag rings', 0.3, (p, s) => wave(p.up * 1.2 + 0.3 * odd(p.unit.k) - s / 4)),
  move('Every third strand', 0.3, (p, s) => over(s, k => (turn(p.unit.k - k, 3) ? 0.05 : 1))),
  move('Checkerboard', 0.3, (p, s) =>
    over(s, k => (odd(Math.floor(p.up * 4) + Math.floor(p.unit.k / 2) + k) ? 1 : 0.05)),
  ),
  move('Fountain', 0.1, (p, s) => comet(p.up, s / 6 + hash(p.unit.k, 6, 7), 0.4)),
];
// One or a few shapes of their own.
const SHAPE = [
  play('voice', 'With the tune'),
  move('Sweeping round', 0.35, (p, s) => spot(p.turn, s / 4, 0.42)),
  {
    name: 'Opening up',
    run: (p, t, me, c) => lit(c.base, swell(t, me.line, (p.group.pixels.length > 1 ? p.out : 0) * 0.35).on),
  },
  move('Two hands', 0.35, (p, s) => spot(p.turn * 2, s / 4, 0.4)),
  move('Half and half', 0.35, (p, s) => over(s / 2, k => (odd(k) === (p.turn > 0.5 ? 1 : 0) ? 1 : 0.1))),
  { name: 'Drawn round', run: (p, t, me, c) => lit(c.base, swell(t, me.line, p.turn * 0.4).on) },
  move('Filling up', 0.35, (p, s, c) => filling(p.group.units[0].tall > 0.1 ? p.up : 0, c.flow)),
  { name: 'Twinkling', run: (p, t, me, c) => lit(c.base * 0.6, twinkle(p, t) * lively(me, 0.5)) },
  move('Three turning lights', 0.3, (p, s) => spot(p.turn * 3, s / 4, 0.42)),
  move('Sweeping back', 0.35, (p, s) => spot(p.turn, -s / 4, 0.42)),
  move('Quarter by quarter', 0.35, (p, s) => over(s, k => (Math.floor(p.turn * 4) === turn(k, 4) ? 1 : 0.08))),
  move('Opposite quarters', 0.35, (p, s) => over(s, k => (odd(Math.floor(p.turn * 4) + k) ? 1 : 0.08))),
  {
    name: 'Closing in',
    run: (p, t, me, c) => lit(c.base, swell(t, me.line, (p.group.pixels.length > 1 ? 1 - p.out : 0) * 0.35).on),
  },
  move('Like a fan', 0.3, (p, s) => smooth((0.06 + 0.5 * swing(s / 8) - apart(p.turn, 0.75)) / 0.08)),
  move('Comet round', 0.3, (p, s) => comet(p.turn, s / 4, 0.75)),
  move('Dots that turn', 0.35, (p, s) => wave(p.turn * 6 - s / 4)),
];

// The whole house as one picture, every prop showing its piece of it.
const whole = (name, shape) => ({
  name,
  run: (p, t, me, c) => lit(c.base * mix(0.6, 1.1, c.x), shape(p, c.steps, c) * lively(me, 0.2)),
});
export const TOGETHER = [
  whole('House: wave from left to right', (p, s) => broad(p.u * 1.2 - s / 4)),
  whole('House: rings from the middle', (p, s) => broad(Math.hypot(p.u - 0.55, (p.v - 0.45) * 0.7) * 1.7 - s / 4)),
  whole('House: left answers right', (p, s) => over(s / 2, k => (odd(k) === (p.u > 0.62 ? 1 : 0) ? 1 : 0.12))),
  whole('House: falling light', (p, s) => broad(p.v * 1.1 + s / 4)),
  whole('House: curtain', (p, s) => smooth((0.2 + swing(s / 8) * 0.95 - Math.abs(p.u - 0.55) * 1.9) / 0.15)),
  whole('House: fireworks', (p, s) => {
    // A burst every two steps, each somewhere else, that opens and fades.
    const burst = k => {
      const age = s / 2 - k;
      if (age < 0 || age > 2) return 0;
      const far = Math.hypot(p.u - 0.1 - 0.85 * hash(k, 1, 77), (p.v - 0.15 - 0.75 * hash(k, 2, 77)) * 0.7);
      return smooth((0.7 * age ** 0.6 - far) / 0.15 + 0.3) * smooth(1.15 - age / 2);
    };
    return Math.max(burst(Math.floor(s / 2)), burst(Math.floor(s / 2) - 1));
  }),
  whole('House: rising light', (p, s) => broad(p.v * 1.1 - s / 4)),
  whole('House: searchlights', (p, s) => {
    const at = swing(s / 8);
    return Math.max(smooth(1 - Math.abs(p.u - at) / 0.22), smooth(1 - Math.abs(p.u - 1 + at) / 0.22));
  }),
  whole('House: patchwork', (p, s) => over(s, k => (hash(p.unit.k + 40 * p.group.index, k, 53) > 0.55 ? 1 : 0.04))),
  whole('House: slanting wave', (p, s) => broad((p.u + p.v) * 0.9 - s / 4)),
  whole('House: high answers low', (p, s) => over(s / 2, k => (odd(k) === (p.v > 0.4 ? 1 : 0) ? 1 : 0.12))),
  whole('House: wave from right to left', (p, s) => broad(p.u * 1.2 + s / 4)),
  whole('House: rings that close in', (p, s) => broad(Math.hypot(p.u - 0.55, (p.v - 0.45) * 0.7) * 1.7 + s / 4)),
  whole('House: layers take turns', (p, s) => over(s, k => (turn(Math.floor(p.v * 2.99) - k, 3) ? 0.15 : 1))),
  whole('House: big spiral', (p, s) =>
    broad(Math.atan2(p.v - 0.45, p.u - 0.55) / TAU + Math.hypot(p.u - 0.55, (p.v - 0.45) * 0.7) * 1.2 - s / 4),
  ),
  whole('House: opposite corners', (p, s) =>
    over(s / 2, k => (odd((p.u > 0.55 ? 1 : 0) + (p.v > 0.4 ? 1 : 0) + k) ? 1 : 0.12)),
  ),
  whole('House: passing shadow', (p, s) => 1 - 0.92 * smooth(1.2 - Math.abs(p.u - swing(s / 8)) / 0.28)),
  whole('House: columns', (p, s) => over(s, k => (turn(Math.floor(p.u * 8) - k, 4) < 2 ? 1 : 0.08))),
  whole('House: big fan', (p, s) =>
    spot(Math.atan2(p.v * 0.8 + 0.05, p.u - 0.55) / Math.PI, 0.15 + 0.7 * swing(s / 8), 0.42),
  ),
];

// For drums that race, such as two bass drums: the light goes one place on with every hit.
const hop = (name, on) => ({
  name,
  run(p, t, me, c) {
    const { n, since } = me.kick,
      now = Math.exp(-Math.max(0, since) / 0.2);
    return lit(c.base * 0.7, Math.max(on(p, n) * (0.6 + 0.4 * now), on(p, n - 1) * 0.7 * now));
  },
});
// The same with an even light: it only moves from place to place.
const step = (name, on) => ({
  name,
  run(p, t, me, c) {
    const { n, since } = me.kick;
    return lit(c.base * 0.7, 0.9 * mix(on(p, n - 1), on(p, n), smooth(since / 0.08)));
  },
});
// Pixels that are on or off for four hits, each lot of them from another hit on.
const sparks = (p, n, seed) => (hash(p.i, Math.floor((n + (p.i % 4)) / 4), seed) > 0.58 ? 1 : 0);
// Light on a low player that goes on with the kicks, over what is left of the last bass note.
const drummed = (name, on) => bass(name, (p, me) => Math.max(0.35 * me.hit(0), on(p, me.kick.n, me.kick.since)));
const third = (k, n) => ((((k - n) % 3) + 3) % 3 ? 0 : 1),
  RACE = {
    strip: [
      hop('Racing with the drums', (p, n) => third(p.unit.k, n)),
      hop('A piece for every kick', (p, n) => (hash(p.unit.k, n, 91 + p.group.index) > 0.62 ? 1 : 0)),
      move('Fast comet', 0.1, (p, s) => comet(across(p), s / 4, 0.5)),
      hop('Kicks from the middle', (p, n) => third(Math.round(Math.abs(p.unit.k - (p.group.count - 1) / 2)), n)),
      step('Fast stairs', (p, n) => (Math.floor(across(p) * 4) === turn(n, 4) ? 1 : 0)),
      step('Two by two with the kicks', (p, n) => third(Math.floor(p.unit.k / 2), n)),
      step('Kicks from the sides', (p, n) => third(-Math.round(Math.abs(p.unit.k - (p.group.count - 1) / 2)), n)),
      move('Two fast lights', 0.1, (p, s) => spot(across(p) * 2, s / 4, 0.36)),
      move('Fast and back', 0.1, (p, s) => smooth(1.2 - Math.abs(across(p) - swing(s / 8)) / 0.24)),
    ],
    low: [
      bass('Racing round with the drums', (p, me) => {
        const { n, since } = me.kick,
          at = (n + smooth(since / 0.12)) / 10;
        return Math.max(0.35 * me.hit(0), spot(place(p) * 2, at, 0.34));
      }),
      bass('Dashes with the drums', (p, me) => {
        const now = Math.exp(-me.kick.since / 0.2);
        return Math.max(0.4 * me.hit(0), (Math.floor(place(p) * 12) - me.kick.n) % 3 ? 0 : 0.35 + 0.65 * now);
      }),
      drummed('Racing back with the drums', (p, n, since) =>
        spot(place(p) * 2, -(n + smooth(since / 0.12)) / 10, 0.34),
      ),
      drummed('Quarters with the drums', (p, n) => (Math.floor(place(p) * 4) === turn(n, 4) ? 0.9 : 0)),
      drummed('Sparks with the drums', (p, n) => 0.8 * sparks(p, n, 67)),
      drummed(
        'Filling with the drums',
        (p, n, since) => smooth(((turn(n, 8) + smooth(since / 0.1)) / 8 - place(p)) / 0.08 + 0.5) * 0.9,
      ),
      drummed('Out from the middle with the drums', (p, n, since) =>
        spot(Math.abs(2 * place(p) - 1), (n + smooth(since / 0.12)) / 8, 0.3),
      ),
    ],
    row: [
      hop('Racing with the drums', (p, n) => third(p.unit.k, n)),
      hop('One for every kick', (p, n) => (hash(p.unit.k, n, 131 + p.group.index) > 0.65 ? 1 : 0)),
      hop('Kicks from both ends', (p, n) => third(-Math.round(Math.abs(p.unit.k - (p.group.count - 1) / 2)), n)),
      move('Fast wave', 0.1, (p, s) => wave(p.unit.at * 1.5 - s / 4)),
      step('Two by two with the kicks', (p, n) => third(Math.floor(p.unit.k / 2), n)),
      step('Leaping with the kicks', (p, n) => (turn(p.unit.k - 2 * n, p.group.count) < p.group.count / 3 ? 1 : 0)),
      hop('Kicks from the middle', (p, n) => third(Math.round(Math.abs(p.unit.k - (p.group.count - 1) / 2)), n)),
      move('Fast comet', 0.1, (p, s) => comet(p.unit.k / p.group.count, s / 4, 0.6)),
      move('Fast and back', 0.1, (p, s) => smooth(1.2 - Math.abs(p.unit.at - swing(s / 8)) / 0.3)),
    ],
    round: [
      move('Spinning', 0.1, (p, s) => spot(round(p) * 2 + p.up * 0.6, s / 4, 0.32)),
      hop('Strands race', (p, n) => third(p.unit.k, n)),
      move('Rings shoot up', 0.1, (p, s) => comet(p.up, s / 4, 0.5)),
      move('Rings rush down', 0.1, (p, s) => comet(1 - p.up, s / 4, 0.5)),
      move('Fast spiral', 0.1, (p, s) => smooth(0.4 + 0.9 * Math.cos(TAU * (round(p) + p.up * 1.5 - s / 4)))),
      step('Strands race back', (p, n) => third(-p.unit.k, n)),
      move('Two fast beams', 0.1, (p, s) => spot(round(p) * 2, s / 4, 0.32)),
      step('Sparks with the kicks', (p, n) => sparks(p, n, 71)),
    ],
    shape: [
      move('Spinning', 0.25, (p, s) => spot(p.turn, s / 4, 0.36)),
      move('Two fast hands', 0.25, (p, s) => spot(p.turn * 2, s / 4, 0.4)),
      move('Three fast hands', 0.25, (p, s) => spot(p.turn * 3, s / 4, 0.42)),
      move('Spinning back', 0.25, (p, s) => spot(p.turn, -s / 4, 0.36)),
      move('Fast comet round', 0.2, (p, s) => comet(p.turn, s / 4, 0.7)),
      step('Quarters with the kicks', (p, n) => (Math.floor(p.turn * 4) === turn(n, 4) ? 1 : 0)),
      step('Sparks with the kicks', (p, n) => sparks(p, n, 73)),
    ],
  };

// The words, in a full part. They have to stay readable, so these only say which of the part's three colours a letter
// has: n beats into the scene, for letter k in word `word` (from 0), with g = { bar, half, count }: the beats in a bar,
// the middle letter and how many letters there are. The numbers are counted round.
export const WORDS = [
  {
    // Two bars of whole words and then two bars in which colours move along, one letter further on every beat.
    name: 'Colours move along',
    color(n, k, word, { bar }) {
      const phrase = 2 * bar,
        block = Math.max(0, Math.floor(n / phrase));
      return block % 2 ? Math.floor((k - (n - block * phrase)) / 3) : block / 2 + word;
    },
  },
  // A new colour, two letters a beat, from the left, from the middle, or from the other sides.
  { name: 'Colours run through', color: (n, k, word, g) => Math.floor((2 * n - k) / (g.count + 1)) },
  { name: 'Colours from the middle', color: (n, k, word, g) => Math.floor((1.5 * n - Math.abs(k - g.half)) / 8) },
  { name: 'Colours run back', color: (n, k, word, g) => Math.floor((2 * n - (g.count - 1 - k)) / (g.count + 1)) },
  { name: 'Colours close in', color: (n, k, word, g) => Math.floor((1.5 * n - g.half + Math.abs(k - g.half)) / 8) },
  { name: 'Whole words change', color: (n, k, word, { bar }) => Math.floor(n / bar) + word },
  { name: 'One word at a time', color: (n, k, word, { bar }) => Math.floor((Math.floor(n / bar) + word) / 2) },
  { name: 'Every other letter', color: (n, k, word, { bar }) => Math.floor(n / bar) + (k % 2) },
  { name: 'Three colours take turns', color: (n, k, word, { bar }) => Math.floor(n / bar) + k },
  { name: 'Pairs of letters', color: (n, k, word, { bar }) => Math.floor(n / bar) + Math.floor(k / 2) },
  // One letter has another colour, and on every beat it is the next one.
  {
    name: 'One letter ahead',
    color: (n, k, word, g) => Math.floor(n / (4 * g.bar)) + (turn(n, g.count) === k ? 1 : 0),
  },
  // Letters get the new colour in no order, one or two a beat.
  {
    name: 'Letter after letter',
    color: (n, k, word, g) => Math.floor((1.5 * n - g.count * hash(k, 3, 91)) / (g.count + 2)),
  },
];

// The moves a group of props can make, from its shape and what it plays: { own, race }. The first own one is the plainest.
export function movesFor(g, role) {
  if (role === 'bass' || role === 'pulse')
    return { own: LOW, race: role === 'pulse' && g.count > 4 ? [...RACE.low, ...RACE.row] : RACE.low };
  if (g.round) return { own: ROUND, race: RACE.round };
  if (g.count > 4 && g.units[0].wide > 2 * g.units[0].tall) return { own: STRIP, race: RACE.strip };
  if (g.count > 4) return { own: role === 'shimmer' ? SHIMMER : SNAP, race: RACE.row };
  return { own: SHAPE, race: RACE.shape };
}
const SHIMMER = row(play('shimmer', 'A few at a time')),
  SNAP = row(play('snap', 'Taking turns'));
