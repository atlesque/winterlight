// The FSEQ v2.0 file format, in blocks of frames compressed with zstd, as FPP's own
// FSEQFile.cpp reads it (docs/FSEQ_Sequence_File_Format.txt in the FPP repo): a
// 32-byte header, the block index (first frame and compressed length of each
// block), no sparse ranges, then variable headers ('mf' media file, 'sp'
// producer, 'wp' our own: the plan of a song's lights), padded to a multiple of 4, then the blocks. Works in Node and in
// the browser; whoever calls it does the compressing.
export const HEADER = 32;
const FRAMES_PER_BLOCK = 30,
  MOST_BLOCKS = 255; // the header counts them in one byte, so a song over 3:11 gets longer blocks
export const framesPerBlock = count => Math.max(FRAMES_PER_BLOCK, Math.ceil(count / MOST_BLOCKS));

const varHeader = (code, text) => {
  const data = new TextEncoder().encode(`${text}\0`),
    b = new Uint8Array(4 + data.length);
  new DataView(b.buffer).setUint16(0, b.length, true);
  b.set([code.charCodeAt(0), code.charCodeAt(1)], 2);
  b.set(data, 4);
  return b;
};

// Everything before the channel data. blocks: [{ frame, length }], the first frame and compressed length of each;
// none for a file that isn't compressed. id: eight bytes that name this sequence. plan: text from src/autoseq/plan.js.
export function fseqHeader({ channels, count, stepMs, blocks = [], id, media, producer, plan }) {
  if (!Number.isInteger(stepMs) || stepMs < 1 || stepMs > 255)
    throw new Error('FSEQ frame times are whole milliseconds');
  const vars = [
      ...(media ? [varHeader('mf', media)] : []),
      varHeader('sp', producer),
      ...(plan ? [varHeader('wp', plan)] : []),
    ],
    indexEnd = HEADER + blocks.length * 8,
    offset = Math.ceil((indexEnd + vars.reduce((s, b) => s + b.length, 0)) / 4) * 4,
    head = new Uint8Array(offset),
    view = new DataView(head.buffer);
  head.set([0x50, 0x53, 0x45, 0x51]); // PSEQ
  view.setUint16(4, offset, true);
  head[6] = 0;
  head[7] = 2;
  view.setUint16(8, indexEnd, true);
  view.setUint32(10, channels, true);
  view.setUint32(14, count, true);
  head[18] = stepMs;
  head[20] = blocks.length ? 1 : 0;
  head[21] = blocks.length;
  head.set(id.subarray(0, 8), 24);
  blocks.forEach((b, i) => {
    view.setUint32(HEADER + i * 8, b.frame, true);
    view.setUint32(HEADER + i * 8 + 4, b.length, true);
  });
  let at = indexEnd;
  for (const v of vars) {
    head.set(v, at);
    at += v.length;
  }
  return head;
}

// What a dense v2 file (a Uint8Array) says about itself: { channels, count, stepMs, vars, compressed, blocks }, where a
// block is { frame, at, length }. A file that isn't compressed is one block.
export function readHeader(file) {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength),
    text = (from, to) => new TextDecoder().decode(file.subarray(from, to));
  if (file.length < HEADER || text(0, 4) !== 'PSEQ' || file[7] !== 2) throw new Error('Not an FSEQ v2 file');
  const offset = view.getUint16(4, true),
    channels = view.getUint32(10, true),
    count = view.getUint32(14, true),
    compression = file[20] & 15,
    slots = file[21] | ((file[20] & 0xf0) << 4),
    vars = {},
    blocks = [];
  if (file[22]) throw new Error('Sparse ranges are not supported here');
  if (compression > 1) throw new Error(`Compression type ${compression} is not supported here`);
  for (let at = HEADER + slots * 8; at + 4 < offset;) {
    const length = view.getUint16(at, true);
    if (length <= 4) break;
    vars[text(at + 2, at + 4)] = text(at + 4, at + length).replace(/\0+$/, '');
    at += length;
  }
  if (!compression) blocks.push({ frame: 0, at: offset, length: channels * count });
  else
    for (let i = 0, at = offset; i < slots; i++) {
      const length = view.getUint32(HEADER + i * 8 + 4, true);
      if (!length) continue;
      blocks.push({ frame: view.getUint32(HEADER + i * 8, true), at, length });
      at += length;
    }
  const last = blocks.at(-1);
  if (!last || last.at + last.length > file.length) throw new Error('The file is shorter than its header says');
  return { channels, count, stepMs: file[18], vars, compressed: compression === 1, blocks };
}
