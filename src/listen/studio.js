import { makeSequence } from '../autoseq/index.js';
import { packPlan } from '../autoseq/plan.js';
import { frameCount } from '../software/frames.js';
import { framesPerBlock, fseqHeader } from '../software/fseq-format.js';
import { FSEQ_FPS, TOTAL_CHANNELS } from '../software/plan.js';
import { listen } from './index.js';
import { readModel } from './model.js';

// Makes a light sequence from a song file, in the browser: reads the sound, listens to it, puts it on our house's
// props and writes the Falcon Player file. Workers do the heavy parts, one per processor.
const RATE = 44100;
export const MAPPING = 'concert',
  LONGEST = 15 * 60; // seconds; a longer file is a mix or a recording, and wouldn't fit in memory

// Runs tasks in workers, each on the first one that is free.
function workers(buffer, count) {
  const free = [],
    waiting = [],
    running = new Map();
  let last = 0;
  const next = () => {
    while (free.length && waiting.length) {
      const task = waiting.shift(),
        worker = free.pop();
      running.set(task.id, { ...task, worker });
      worker.postMessage({ id: task.id, name: task.name, args: task.args });
    }
  };
  const all = Array.from({ length: count }, () => {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.postMessage({ buffer });
    worker.onmessage = ({ data: { id, result, error } }) => {
      const task = running.get(id);
      running.delete(id);
      free.push(worker);
      next();
      if (error) task.fail(new Error(error));
      else task.done(result);
    };
    // A worker that can't start or runs out of memory leaves its task unanswered.
    worker.onerror = event => {
      for (const [id, task] of running)
        if (task.worker === worker) {
          running.delete(id);
          task.fail(new Error(event.message || 'The browser ran out of memory'));
        }
    };
    free.push(worker);
    return worker;
  });
  return {
    run: (name, args) =>
      new Promise((done, fail) => {
        waiting.push({ id: ++last, name, args, done, fail });
        next();
      }),
    stop: () => all.forEach(w => w.terminate()),
  };
}

// The sound of any audio or video file the browser can play, at 44.1 kHz.
export async function readSound(file) {
  let sound;
  try {
    sound = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error("This browser can't read the sound in this file. MP3, M4A, WAV and MP4 work.");
  }
  if (sound.duration > LONGEST) throw new Error('This file is longer than 15 minutes.');
  return sound;
}
const sides = sound => ({
  left: sound.getChannelData(0),
  right: sound.getChannelData(sound.numberOfChannels > 1 ? 1 : 0),
});

// Eight bytes that name a sequence, from its compressed blocks (FNV-1a, twice).
function nameOf(blocks) {
  const id = new Uint8Array(8),
    view = new DataView(id.buffer);
  [2166136261, 3421674724].forEach((start, half) => {
    let h = start;
    for (const { data } of blocks) for (let i = 0; i < data.length; i += 7) h = Math.imul(h ^ data[i], 16777619);
    view.setUint32(half * 4, h >>> 0, true);
  });
  return id;
}

// told({ step, share }) hears what it is doing ('read', 'listen' or 'write') and how much of all the work is done.
// Gives { sound, analysis, sequence, plan, fseq }; media is the name of the song's file on the Falcon Player.
export async function makeFromSong({ file, title, media, modelBuffer, told = () => {} }) {
  told({ step: 'read', share: 0 });
  const sound = await readSound(file),
    pool = workers(modelBuffer, Math.max(2, Math.min(12, navigator.hardwareConcurrency || 4)));
  try {
    told({ step: 'listen', share: 0.03 });
    const analysis = await listen({ ...sides(sound), title }, readModel(modelBuffer), {
        run: pool.run,
        told: share => told({ step: 'listen', share: 0.03 + 0.8 * share }),
      }),
      sequence = makeSequence(analysis, MAPPING),
      plan = sequence.plan(),
      count = frameCount(sequence),
      size = framesPerBlock(count),
      text = JSON.stringify(analysis),
      parts = [];
    told({ step: 'write', share: 0.83 });
    let done = 0;
    for (let from = 0; from < count; from += size * 8) {
      const to = Math.min(count, from + size * 8);
      parts.push(
        pool.run('blocks', [text, MAPPING, from, to, size]).then(blocks => {
          done += to - from;
          told({ step: 'write', share: 0.83 + (0.17 * done) / count });
          return blocks;
        }),
      );
    }
    const blocks = (await Promise.all(parts)).flat(),
      head = fseqHeader({
        channels: TOTAL_CHANNELS,
        count,
        stepMs: 1000 / FSEQ_FPS,
        blocks: blocks.map(b => ({ frame: b.frame, length: b.data.length })),
        id: nameOf(blocks),
        media,
        producer: 'Winterlight song page',
        plan: packPlan(plan),
      });
    return { sound, analysis, sequence, plan, fseq: new Blob([head, ...blocks.map(b => b.data)]) };
  } finally {
    pool.stop();
  }
}

// A 16-bit WAV file, for songs in a format the Falcon Player can't play, such as the sound of an MP4 video.
export function wav(sound) {
  const { left, right } = sides(sound),
    head = new DataView(new ArrayBuffer(44)),
    data = new Int16Array(left.length * 2),
    text = (at, s) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  for (let i = 0; i < left.length; i++) {
    data[2 * i] = Math.max(-1, Math.min(1, left[i])) * 32767;
    data[2 * i + 1] = Math.max(-1, Math.min(1, right[i])) * 32767;
  }
  text(0, 'RIFF');
  head.setUint32(4, 36 + data.byteLength, true);
  text(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 2, true);
  head.setUint32(24, RATE, true);
  head.setUint32(28, RATE * 4, true);
  head.setUint16(32, 4, true);
  head.setUint16(34, 16, true);
  text(36, 'data');
  head.setUint32(40, data.byteLength, true);
  return new Blob([head, data], { type: 'audio/wav' });
}
