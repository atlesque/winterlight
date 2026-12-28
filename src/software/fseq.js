import { zstdCompressSync, zstdDecompressSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { CONTROLLERS, FSEQ_FPS } from './plan.js';
import { HEADER, framesPerBlock, fseqHeader } from './fseq-format.js';

// Writes and reads Falcon Player files. Node only (zstd and hashing); the site
// imports plan.js, frames.js and fseq-format.js, not this file.
export * from './frames.js';

export function encodeFseq(
  frames,
  { stepMs = 1000 / FSEQ_FPS, media, producer = 'Winterlight tools/fseq/export.mjs', compress = true } = {},
) {
  const blocks = [],
    size = framesPerBlock(frames.length);
  if (compress)
    for (let f = 0; f < frames.length; f += size) {
      const data = zstdCompressSync(Buffer.concat(frames.slice(f, f + size)));
      blocks.push({ frame: f, length: data.length, data });
    }
  const head = fseqHeader({
    channels: frames[0].length,
    count: frames.length,
    stepMs,
    blocks,
    // A fixed id from the frames, so the same show always writes the same header.
    id: createHash('sha256').update(Buffer.concat(frames)).digest(),
    media,
    producer,
  });
  return Buffer.concat([head, ...(compress ? blocks.map(b => b.data) : frames)]);
}

// Reads a file encodeFseq wrote (or any dense v2 file, uncompressed or zstd).
export function decodeFseq(buf) {
  if (buf.toString('ascii', 0, 4) !== 'PSEQ' || buf[7] !== 2) throw new Error('Not an FSEQ v2 file');
  const offset = buf.readUInt16LE(4),
    channels = buf.readUInt32LE(10),
    count = buf.readUInt32LE(14),
    stepMs = buf[18],
    compression = buf[20] & 15,
    nBlocks = buf[21] | ((buf[20] & 0xf0) << 4),
    ranges = buf[22];
  if (ranges) throw new Error('Sparse ranges are not supported here');
  const vars = {};
  for (let at = HEADER + nBlocks * 8; at + 4 < offset;) {
    const len = buf.readUInt16LE(at);
    if (len <= 4) break;
    vars[buf.toString('ascii', at + 2, at + 4)] = buf.toString('utf8', at + 4, at + len).replace(/\0+$/, '');
    at += len;
  }
  let data;
  if (compression === 0) data = buf.subarray(offset);
  else if (compression === 1) {
    const parts = [];
    let pos = offset;
    for (let i = 0; i < nBlocks; i++) {
      const len = buf.readUInt32LE(HEADER + i * 8 + 4);
      if (!len) continue;
      parts.push(zstdDecompressSync(buf.subarray(pos, pos + len)));
      pos += len;
    }
    data = Buffer.concat(parts);
  } else throw new Error(`Compression type ${compression} is not supported here`);
  if (data.length < channels * count) throw new Error('The file is shorter than its header says');
  return { channels, count, stepMs, vars, frame: k => data.subarray(k * channels, (k + 1) * channels) };
}

// FPP's channel outputs (Input/Output Setup → Channel Outputs → E1.31 / ArtNet /
// DDP / KiNet), in the JSON its page posts to api/channel/output/universeOutputs
// and saves as config/co-universes.json. Type 5 is "DDP - One Based": each
// controller gets its own block and sees it from its channel 1.
export const DDP_ONE_BASED = 5;
export function fppOutputs(addresses) {
  return {
    channelOutputs: [
      {
        type: 'universes',
        enabled: 1,
        interface: 'eth0',
        startChannel: 1,
        channelCount: -1,
        universes: CONTROLLERS.map((c, i) => ({
          active: 1,
          description: c.name,
          id: i + 1,
          startChannel: c.start,
          channelCount: c.channels,
          type: DDP_ONE_BASED,
          universeCount: 1,
          address: addresses[c.id],
          priority: 0,
          monitor: 1,
          deDuplicate: 0,
        })),
      },
    ],
  };
}

// The port and prop tables live in plan.js, so the site can show them too.
export { portRows, propRows } from './plan.js';
