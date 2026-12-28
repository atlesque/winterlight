import { beatFeatures, countBeats, hearBeats, NETWORKS } from './beats.js';
import { CHORD_PIECE, chordFeatures, chordPiece, hearChords, nameChords } from './chords.js';
import { arrange } from './grid.js';
import { chroma, salience } from './pitch.js';
import { singing } from './singing.js';
import { HOP, PIECE, joinSound, samplesFor, separate } from './spectra.js';

// Listens to a song and writes down what it does: step 1 of a light sequence from any song, method "grid". It runs in
// the browser, and in Node with tools/autoseq/listen.mjs. The heavy steps are tasks that can run in workers.
const TASKS = {
  beatFeatures: ([samples], model) => beatFeatures(samples, model),
  hearBeats: ([features, n], model) => hearBeats(features, n, model),
  countBeats: ([heard]) => countBeats(heard),
  chordFeatures: ([samples], model) => chordFeatures(samples, model),
  hearChords: ([piece], model) => hearChords(piece, model),
  separate: ([samples, from, to, total]) => separate(samples, from, to, total),
  salience: ([sound, what]) => salience(sound, what),
  chroma: ([sound]) => chroma(sound),
  singing: ([left, right]) => singing(left, right),
};
export const runTask = (name, args, model) => TASKS[name](args, model);

const BASS = { low: 41.20344461410875, notes: 24, weights: [1, 0.6, 0.3] }, // from E1
  TUNE = { low: 195.99771799087463, notes: 29, weights: [1, 0.8, 0.6, 0.4] }; // from G3

// left and right are the song at 44.1 kHz. run(name, args) does a task, here or in a worker, and gives a promise;
// told(share) hears how far it is, from 0 to 1.
export async function listen(
  { left, right, title },
  model,
  { run = async (...task) => runTask(...task, model), told } = {},
) {
  const length = left.length,
    mono = new Float32Array(length),
    whole = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    mono[i] = (left[i] + right[i]) / 2;
    whole[i] = Math.max(-1, Math.min(1, mono[i])) * 32767;
  }
  const total = 1 + Math.floor(length / HOP),
    pieces = [];
  for (let a = 0; a < total; a += PIECE) pieces.push([a, Math.min(total, a + PIECE)]);
  // A last piece of one frame has no sound of its own.
  if (pieces.length > 1 && pieces.at(-1)[1] - pieces.at(-1)[0] < 2) pieces.at(-2)[1] = pieces.pop()[1];

  // What share of the work every task is, about.
  const chordPieces = Math.ceil(length / 4410 / CHORD_PIECE);
  let done = 0;
  const share = (part, task) =>
    task.then(result => {
      done += part;
      told?.(Math.min(1, done));
      return result;
    });

  const beats = async () => {
      const features = await share(0.05, run('beatFeatures', [whole])),
        rows = await Promise.all(
          Array.from({ length: NETWORKS }, (_, n) => share(0.35 / NETWORKS, run('hearBeats', [features, n]))),
        ),
        heard = rows[0].map((_, i) => rows.reduce((v, r) => v + r[i], 0) / NETWORKS);
      return share(0.05, run('countBeats', [heard]));
    },
    chords = async () => {
      const features = await share(0.01, run('chordFeatures', [whole])),
        parts = [];
      for (let a = 0; a < features.frames; a += CHORD_PIECE)
        parts.push(
          share(
            0.4 / chordPieces,
            run('hearChords', [chordPiece(features, a, Math.min(features.frames, a + CHORD_PIECE))]),
          ),
        );
      return nameChords(join(await Promise.all(parts)), model);
    },
    sounds = async () => {
      const parts = await Promise.all(
          pieces.map(([from, to]) =>
            share(0.1 / pieces.length, run('separate', [samplesFor(mono, from, to, total), from, to, total])).then(
              part => ({ from, to, ...part }),
            ),
          ),
        ),
        ringing = joinSound(parts, length),
        [bass, tune, notes] = await Promise.all([
          share(0.01, run('salience', [mono, BASS])),
          share(0.01, run('salience', [ringing, TUNE])),
          share(0.02, run('chroma', [ringing])),
        ]);
      return {
        drums: { hits: join(parts.map(p => p.hits)), loudest: Math.max(...parts.map(p => p.loudest)) },
        ringing: join(parts.map(p => p.ringing)),
        mel: join(parts.map(p => p.mel)),
        bass,
        tune,
        notes,
      };
    };
  const [counted, named, voice, heard] = await Promise.all([
    beats(),
    chords(),
    share(0.01, run('singing', [left, right])),
    sounds(),
  ]);
  return arrange({ counted, chords: named, voice, ...heard, left, right, title });
}

function join(rows) {
  const out = new Float32Array(rows.reduce((n, r) => n + r.length, 0));
  let at = 0;
  for (const r of rows) {
    out.set(r, at);
    at += r.length;
  }
  return out;
}
