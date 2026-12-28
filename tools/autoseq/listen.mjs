#!/usr/bin/env node
// Step 1 of a light sequence from any song, method "grid": what the song page does in the browser, on the command line.
//
//   node tools/autoseq/listen.mjs SONG [--out song.json] [--title "Name"]
//
// SONG is any audio or video file ffmpeg reads. It needs the networks in work/models/listen.bin (tools/autoseq/models.py)
// and prints the parts of the song: how big a moment each is, and how much of it is sung.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { basename, extname } from 'node:path';
import { parseArgs } from 'node:util';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { listen, runTask } from '../../src/listen/index.js';
import { readModel } from '../../src/listen/model.js';

if (isMainThread) await main();
else {
  const model = readModel(workerData);
  parentPort.on('message', ({ id, name, args }) => parentPort.postMessage({ id, result: runTask(name, args, model) }));
}

async function main() {
  const { values: a, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: { type: 'string' }, title: { type: 'string' } },
  });
  if (positionals.length !== 1) throw new Error('Give one song');
  const [song] = positionals,
    file = readFileSync(new URL('../../work/models/listen.bin', import.meta.url)),
    networks = file.buffer.slice(file.byteOffset, file.byteOffset + file.length),
    raw = execFileSync('ffmpeg', ['-v', 'error', '-i', song, '-ac', '2', '-ar', '44100', '-f', 'f32le', '-'], {
      maxBuffer: 2 ** 31 - 1,
    }),
    both = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)),
    side = k => Float32Array.from({ length: both.length / 2 }, (_, i) => both[2 * i + k]);

  const free = Array.from({ length: Math.max(2, Math.min(12, cpus().length)) }, () => {
      const worker = new Worker(new URL(import.meta.url), { workerData: networks });
      worker.on('error', error => {
        throw error;
      });
      return worker;
    }),
    all = [...free],
    waiting = [],
    next = () => {
      while (free.length && waiting.length) {
        const worker = free.pop(),
          { task, done } = waiting.shift();
        worker.once('message', ({ result }) => {
          free.push(worker);
          done(result);
          next();
        });
        worker.postMessage(task);
      }
    },
    run = (name, args) =>
      new Promise(done => {
        waiting.push({ task: { name, args }, done });
        next();
      });
  const title = a.title ?? basename(song, extname(song)),
    analysis = await listen({ left: side(0), right: side(1), title }, readModel(networks), { run }),
    out = a.out ?? song.replace(/\.\w+$/, '.json');
  writeFileSync(out, JSON.stringify(analysis));
  all.forEach(w => w.terminate());
  console.log(`${out}: ${analysis.seconds} s, ${analysis.tempo} beats a minute`);
  for (const s of analysis.sections)
    console.log(
      `${s.from.toFixed(1).padStart(7)} s  ${s.label}  level ${s.level.toFixed(2)}  sung ${s.sung.toFixed(2)}  ${'#'.repeat(Math.round(30 * s.level))}`,
    );
}
