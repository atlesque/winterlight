#!/usr/bin/env node
// Writes the one-minute mini tree test (src/software/minitree-test.js) for
// Falcon Player, laid out like the show so the same channel outputs play it:
//
//   node tools/fseq/minitree-test.mjs [--trees 1] [--port 1] [--gamma 2.2] [--brightness 100] [--out outputs/fpp]
//
// The tree sits on the facade controller's port --port (port 1 by default,
// show channels 1–150) and every other channel stays black. --trees 2 chains a
// second tree behind it (port pixels 51–100) and writes minitree-test-2.fseq. No audio: loop it
// in a playlist. docs/falcon-player.md says how.
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { encodeFseq } from '../../src/software/fseq.js';
import { CONTROLLERS, TOTAL_CHANNELS } from '../../src/software/plan.js';
import {
  renderTreeTest,
  TREE_PIXELS,
  TEST_FPS,
  TEST_FRAMES,
  TEST_SECONDS,
  MAX_TREES,
} from '../../src/software/minitree-test.js';

const { values: a } = parseArgs({
  options: {
    port: { type: 'string', default: '1' },
    trees: { type: 'string', default: '1' },
    gamma: { type: 'string', default: '2.2' },
    brightness: { type: 'string', default: '100' },
    out: { type: 'string', default: 'outputs/fpp' },
  },
});
const trees = Number(a.trees),
  gamma = Number(a.gamma),
  brightness = Number(a.brightness),
  facade = CONTROLLERS[0],
  port = facade.ports.find(p => p.n === Number(a.port));
if (!port) throw new Error(`The facade controller has no port ${a.port} in the wiring plan`);
if (!(Number.isInteger(trees) && trees >= 1 && trees <= MAX_TREES)) throw new Error(`--trees takes 1 to ${MAX_TREES}`);
// The sequence keeps the show's layout, so trees past the port's own pixels
// run into the next port's channels; the Baldrick port must be set to cover them.
if (trees * TREE_PIXELS > port.pixels)
  console.warn(
    `${trees} trees are ${trees * TREE_PIXELS} pixels: set port ${port.n} on the Baldrick to at least that many (the show has it at ${port.pixels}).`,
  );
if (!(gamma >= 1 && gamma <= 3)) throw new Error('--gamma takes 1 to 3');
if (!(brightness > 0 && brightness <= 100)) throw new Error('--brightness takes 1 to 100 (percent)');
const out = resolve(a.out);
mkdirSync(out, { recursive: true });
const file = resolve(out, trees > 1 ? `minitree-test-${trees}.fseq` : 'minitree-test.fseq');
const frames = renderTreeTest({ trees, channels: TOTAL_CHANNELS, start: port.start, gamma, brightness });
writeFileSync(file, encodeFseq(frames, { producer: 'Winterlight tools/fseq/minitree-test.mjs' }));
console.log(
  `${relative(process.cwd(), file)}: ${trees} mini tree${trees > 1 ? 's' : ''} (${trees * TREE_PIXELS} pixels) on ${facade.name.toLowerCase()} port ${port.n}, show channels ${port.start}–${port.start + trees * TREE_PIXELS * 3 - 1} of ${TOTAL_CHANNELS}, ${TEST_FRAMES} frames at ${TEST_FPS} fps (${TEST_SECONDS} s), gamma ${gamma}, brightness ${brightness}%`,
);
