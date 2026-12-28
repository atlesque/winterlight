#!/usr/bin/env node
// Step 2 of a light sequence from any song, for Falcon Player: puts an analysis on
// our house's props and writes the .fseq.
//
//   node tools/autoseq/sequence.mjs ANALYSIS.json [--mapping concert] [--media song.mp3] [--out song.fseq]
//        [--gamma 2.2] [--brightness 70]
//
// ANALYSIS is a file from tools/autoseq/listen.mjs or analyze.py; the mappings are
// concert, cast, canvas, director, build, blocks-soft, blocks-clear, run-soft and run-clear. --media names the audio
// file Falcon Player plays along. The blind test page plays the same frames on the
// 3D model.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { renderSequence, encodeFseq, DEFAULT_OPTIONS } from '../../src/software/fseq.js';
import { makeSequence } from '../../src/autoseq/index.js';
import { packPlan } from '../../src/autoseq/plan.js';

const { values: a, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    mapping: { type: 'string', default: 'concert' },
    media: { type: 'string' },
    out: { type: 'string' },
    gamma: { type: 'string', default: String(DEFAULT_OPTIONS.gamma) },
    brightness: { type: 'string', default: String(DEFAULT_OPTIONS.brightness) },
  },
});
if (positionals.length !== 1) throw new Error('Give one analysis file, made by tools/autoseq/listen.mjs or analyze.py');
const gamma = Number(a.gamma),
  brightness = Number(a.brightness);
if (!(gamma >= 1 && gamma <= 3)) throw new Error('--gamma takes 1 to 3');
if (!(brightness > 0 && brightness <= 100)) throw new Error('--brightness takes 1 to 100 (percent)');
const file = positionals[0],
  sequence = makeSequence(JSON.parse(readFileSync(file, 'utf8')), a.mapping),
  frames = renderSequence(sequence, { gamma, brightness }),
  fseq = encodeFseq(frames, {
    media: a.media,
    producer: 'Winterlight tools/autoseq/sequence.mjs',
    plan: sequence.plan && packPlan(sequence.plan()),
  }),
  out = a.out ?? file.replace(/(\.json)?$/, `-${a.mapping}.fseq`);
writeFileSync(out, fseq);
console.log(`${out}: ${frames.length} frames, ${sequence.seconds} s, ${(fseq.length / 1e6).toFixed(2)} MB`);
