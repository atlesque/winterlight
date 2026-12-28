import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDLE } from '../src/sequences/idle.js';
import { WINTER } from '../src/sequences/winter.js';
import { LETTER_BASE, CALM_SECONDS, CALM_MAX, CALM_MIN, CALM_RATE } from '../src/sequences/calm.js';
import { BULBS, SCREEN_GAMMA } from '../src/sequences/field.js';
import { SEQUENCES } from '../src/sequences/index.js';
import { OWN_CHANNELS, BULB_COUNT } from '../src/props.js';
import { PIXELS, renderSequence, decodeFseq } from '../src/software/fseq.js';
import { SHOW_BRIGHTNESS, FSEQ_FPS, TOTAL_CHANNELS } from '../src/software/plan.js';

const FPS = 10;
const seen = BULBS.filter(b => !b.hidden),
  level = (f, b) => Math.max(f[b.i * 3], f[b.i * 3 + 1], f[b.i * 3 + 2]);
const mean = v => v.reduce((s, x) => s + x, 0) / v.length,
  spread = v => {
    const m = mean(v);
    return Math.sqrt(mean(v.map(x => (x - m) ** 2)));
  };

test('the two loops between shows come first and last at most a minute', () => {
  assert.deepEqual(SEQUENCES.slice(0, 2), [IDLE, WINTER]);
  assert.ok(CALM_SECONDS >= 30 && CALM_SECONDS <= 60);
  assert.equal(BULBS.length, BULB_COUNT);
});

for (const sequence of [IDLE, WINTER]) {
  const frames = Array.from({ length: CALM_SECONDS * FPS }, (_, k) => sequence.pixels(k / FPS));

  test(`${sequence.name}: every pixel stays softly lit; the hidden spares stay dark`, () => {
    for (const f of frames)
      for (const b of BULBS) {
        if (b.hidden) assert.equal(level(f, b), 0);
        else
          assert.ok(
            level(f, b) >= CALM_MIN * 0.75 && level(f, b) <= CALM_MAX + 1e-6,
            `${b.id} pixel ${b.k} at ${level(f, b)}`,
          );
      }
  });

  test(`${sequence.name}: nothing flashes: every colour changes slowly, also from the end to the start`, () => {
    frames.forEach((a, k) => {
      const b = frames[(k + 1) % frames.length];
      for (let i = 0; i < a.length; i++)
        assert.ok(
          Math.abs(a[i] - b[i]) * FPS <= CALM_RATE * 1.1,
          `${BULBS[Math.floor(i / 3)].id} at ${k / FPS} s changes ${Math.abs(a[i] - b[i]) * FPS} a second`,
        );
    });
    const total = frames.map(f => mean(seen.map(b => level(f, b) ** SCREEN_GAMMA)));
    assert.ok(
      Math.max(...total) / Math.min(...total) < (sequence === IDLE ? 1.3 : 1.9),
      'the house as a whole keeps an even brightness',
    );
  });

  test(`${sequence.name}: the letters can always be read: no part of one ever goes dark`, () => {
    OWN_CHANNELS.forEach((c, ch) => {
      if (c.kind !== 'letter') return;
      const own = seen.filter(b => b.channel === ch),
        floor = Math.min(...LETTER_BASE) * 0.9;
      for (const f of frames) {
        const l = own.map(b => level(f, b)),
          low = Math.min(...l),
          high = Math.max(...l);
        assert.ok(low >= floor && low / high > 0.65, `${c.id}: ${low} to ${high}`);
      }
    });
  });

  test(`${sequence.name}: every prop moves, pixel by pixel: no letter, cane or tree acts as one lamp`, () => {
    const some = frames.filter((_, k) => k % 10 === 0);
    OWN_CHANNELS.forEach((c, ch) => {
      const own = seen.filter(b => b.channel === ch),
        level = (f, b) =>
          Math.max(...[0, 1, 2].map(k => f[b.i * 3 + k])) +
          Math.min(...[0, 1, 2].map(k => f[b.i * 3 + k])) +
          f[b.i * 3 + 1]; // brightness and colour
      assert.ok(mean(own.map(b => spread(some.map(f => level(f, b))))) > 0.03, `${c.id} barely moves`);
      assert.ok(mean(some.map(f => spread(own.map(b => level(f, b))))) > 0.025, `${c.id}'s pixels move as one`);
    });
  });

  test(`${sequence.name}: the committed file holds the sequence, every wired pixel in its place`, () => {
    const file = decodeFseq(readFileSync(new URL(`../outputs/fpp/${sequence.id}.fseq`, import.meta.url)));
    assert.equal(file.channels, TOTAL_CHANNELS);
    assert.equal(file.count, CALM_SECONDS * FSEQ_FPS);
    const next = {};
    const bulbs = PIXELS.map(p => {
      const k = (next[p.channel] = (next[p.channel] ?? -1) + 1);
      return BULBS.find(b => b.channel === p.channel && b.k === k);
    });
    for (const k of [0, 317, 960, 2399]) {
      const rgb = sequence.pixels(k / FSEQ_FPS),
        got = file.frame(k);
      bulbs.forEach((b, i) => {
        for (let c = 0; c < 3; c++)
          assert.ok(
            Math.abs(got[i * 3 + c] - (255 * rgb[b.i * 3 + c] ** SCREEN_GAMMA * SHOW_BRIGHTNESS) / 100) <= 1,
            `frame ${k}, ${b.id} pixel ${b.k}`,
          );
      });
    }
    assert.equal(renderSequence({ seconds: 0.05, pixels: sequence.pixels }).length, 2);
  });
}
