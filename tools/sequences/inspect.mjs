#!/usr/bin/env node
// Shows what each prop's pixels do in a generated sequence, which is hard to
// judge from the whole house:
//
//   node tools/sequences/inspect.mjs [--id idle] [--from 0] [--step 2.5] [--out /tmp/sequence-inspect]
//
// For every prop, <prop>.png holds eight close-ups --step seconds apart and
// under them the pixel map: one column per pixel in data order, time running
// down over the whole loop. Diagonal streaks are movement, flat bars a prop
// acting as one lamp. The table lists per prop how bright it is, how much its
// pixels differ at one moment (spread), how much one pixel varies over the
// loop (motion), its fastest change per second, and how much the prop's
// total light sways.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync, crc32 } from 'node:zlib';
import { parseArgs } from 'node:util';
import { SEQUENCES } from '../../src/sequences/index.js';
import { BULBS } from '../../src/sequences/field.js';

const { values: a } = parseArgs({
  options: {
    id: { type: 'string', default: 'idle' },
    from: { type: 'string', default: '0' },
    step: { type: 'string', default: '2.5' },
    out: { type: 'string', default: '/tmp/sequence-inspect' },
  },
});
const seq = SEQUENCES.find(s => s.id === a.id && s.pixels);
if (!seq) throw new Error(`No generated sequence ${a.id}`);
const out = resolve(a.out);
mkdirSync(out, { recursive: true });

function png(file, w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  const chunk = (type, data) => {
    const b = Buffer.alloc(data.length + 12);
    b.writeUInt32BE(data.length);
    b.write(type, 4, 'ascii');
    data.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length);
    return b;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = 2;
  writeFileSync(
    file,
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', head),
      chunk('IDAT', deflateSync(raw)),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  );
}

const RATE = 8,
  rows = seq.seconds * RATE,
  all = Array.from({ length: rows }, (_, k) => seq.pixels(k / RATE, new Float32Array(BULBS.length * 3)));
const groups = {};
for (const b of BULBS) if (!b.hidden) (groups[b.kind] ??= []).push(b);
const table = [];
for (const [name, bulbs] of Object.entries(groups)) {
  // Seen from the front and slightly to the side, so the garden's rows don't hide each other.
  const at = bulbs.map(b => [b.x - b.z * 0.35, b.y - b.z * 0.25]),
    xs = at.map(p => p[0]),
    ys = at.map(p => p[1]),
    x0 = Math.min(...xs),
    y1 = Math.max(...ys),
    bw = Math.max(...xs) - x0,
    bh = y1 - Math.min(...ys);
  const wide = bw > bh * 2,
    cols = wide ? 1 : 4,
    W = 1600,
    pad = 16,
    cw = W / cols,
    scale = Math.min((cw - 2 * pad) / bw, 420 / bh),
    ch = Math.ceil(bh * scale + 2 * pad),
    lines = 8 / cols,
    mapY = ch * lines + 10,
    H = mapY + rows,
    img = new Uint8Array(W * H * 3);
  const near = Math.max(2.2, Math.min(9, scale * (name === 'treeStrip' ? 0.02 : 0.013)));
  for (let f = 0; f < 8; f++) {
    const rgb = seq.pixels(+a.from + f * +a.step, new Float32Array(BULBS.length * 3)),
      ox = (f % cols) * cw + (cw - bw * scale) / 2,
      oy = Math.floor(f / cols) * ch + pad;
    bulbs.forEach((b, j) => {
      const cx = ox + (at[j][0] - x0) * scale,
        cy = oy + (y1 - at[j][1]) * scale,
        R = near * 2.2;
      for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(H - 1, cy + R); y++)
        for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(W - 1, cx + R); x++) {
          const d = Math.hypot(x - cx, y - cy),
            g = d < near ? 1 : Math.max(0, 1 - (d - near) / (R - near)) ** 2 * 0.45;
          for (let c = 0; c < 3; c++) {
            const o = (y * W + x) * 3 + c;
            img[o] = Math.max(img[o], 255 * rgb[b.i * 3 + c] * g);
          }
        }
    });
  }
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < W; x++) {
      const b = bulbs[Math.floor((x * bulbs.length) / W)];
      for (let c = 0; c < 3; c++) img[((mapY + y) * W + x) * 3 + c] = 255 * all[y][b.i * 3 + c];
    }
  png(resolve(out, `${name}.png`), W, H, img);

  const lum = (f, b) => Math.max(f[b.i * 3], f[b.i * 3 + 1], f[b.i * 3 + 2]),
    mean = v => v.reduce((s, x) => s + x, 0) / v.length,
    sd = v => {
      const m = mean(v);
      return Math.sqrt(mean(v.map(x => (x - m) ** 2)));
    };
  const total = all.map(f => mean(bulbs.map(b => lum(f, b) ** 2.2)));
  let fastest = 0;
  for (let k = 0; k < rows; k++)
    for (const b of bulbs)
      for (let c = 0; c < 3; c++)
        fastest = Math.max(fastest, Math.abs(all[k][b.i * 3 + c] - all[(k + 1) % rows][b.i * 3 + c]) * RATE);
  table.push({
    prop: name,
    pixels: bulbs.length,
    brightness: mean(all.map(f => mean(bulbs.map(b => lum(f, b))))),
    spread: mean(all.map(f => sd(bulbs.map(b => lum(f, b))))),
    motion: mean(bulbs.map(b => sd(all.map(f => lum(f, b))))),
    fastest,
    sway: sd(total) / mean(total),
  });
}
console.table(
  table.map(r =>
    Object.fromEntries(
      Object.entries(r).map(([k, v]) => [k, typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(3) : v]),
    ),
  ),
);
console.log(`Close-ups and pixel maps in ${out}`);
