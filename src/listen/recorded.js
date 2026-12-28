import { Zstd } from '@hpcc-js/wasm-zstd';
import { frameToScreen } from '../software/frames.js';
import { readHeader } from '../software/fseq-format.js';
import { TOTAL_CHANNELS } from '../software/plan.js';
import { readPlan } from '../autoseq/plan.js';

// A sequence from a Falcon Player file, to watch on the 3D house: { seconds, media, plan, pixels(t, rgb) }, as
// src/sequences/ has them; plan is null in a file without one. It unpacks the file block by block while it plays.
export async function recorded(buffer) {
  const file = new Uint8Array(buffer),
    { channels, count, stepMs, vars, compressed, blocks } = readHeader(file);
  if (channels !== TOTAL_CHANNELS) throw new Error("This sequence isn't for all our lights");
  const zstd = compressed ? await Zstd.load() : null;
  let open = null,
    data = null;
  return {
    seconds: (count * stepMs) / 1000,
    media: vars.mf ?? '',
    plan: readPlan(vars.wp),
    pixels(t, rgb) {
      const k = Math.max(0, Math.min(count - 1, Math.floor((t * 1000) / stepMs))),
        block = blocks.findLast(b => b.frame <= k);
      if (block !== open) {
        const part = file.subarray(block.at, block.at + block.length);
        data = zstd ? zstd.decompress(part).slice() : part;
        open = block;
      }
      const at = (k - block.frame) * channels;
      return frameToScreen(data.subarray(at, at + channels), rgb);
    },
  };
}
