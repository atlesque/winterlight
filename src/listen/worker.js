import { Zstd } from '@hpcc-js/wasm-zstd';
import { makeSequence } from '../autoseq/index.js';
import { renderSequence } from '../software/frames.js';
import { readModel } from './model.js';
import { runTask } from './index.js';

// One of the studio's workers (studio.js): listens to parts of a song and writes parts of its Falcon Player file.
let model = null,
  zstd = null;
const made = { analysis: '', sequence: null };

// Blocks of `size` frames, from frame `from` up to `to`, compressed.
async function blocks([analysis, mapping, from, to, size]) {
  zstd ??= await Zstd.load();
  // The analysis comes as text, so the same song is easy to recognise.
  if (made.analysis !== analysis + mapping) {
    made.sequence = makeSequence(JSON.parse(analysis), mapping);
    made.analysis = analysis + mapping;
  }
  const out = [];
  for (let frame = from; frame < to; frame += size) {
    const frames = renderSequence(made.sequence, { from: frame, to: Math.min(to, frame + size) }),
      raw = new Uint8Array(frames.length * frames[0].length);
    frames.forEach((f, k) => raw.set(f, k * f.length));
    out.push({ frame, data: zstd.compress(raw).slice() });
  }
  return out;
}

onmessage = async ({ data: { id, name, args, buffer } }) => {
  if (buffer) {
    model = readModel(buffer);
    return;
  }
  try {
    postMessage({ id, result: name === 'blocks' ? await blocks(args) : runTask(name, args, model) });
  } catch (error) {
    postMessage({ id, error: error.message });
  }
};
