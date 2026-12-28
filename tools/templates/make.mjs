// Full-size cutting templates for the coro props (circles, peace sign, candy
// cane, tree star), drawn from the same bulbs and frames as the 3D model.
// Usage: node tools/templates/make.mjs  → outputs/templates/<prop>.svg and .pdf,
// plus <prop>-a4.pdf, the same template tiled on A4 pages for a home printer.
// The grey band is the piece to cut out; each ring marks a 12 mm pixel hole.
// PDFs need Playwright with Chromium; SVGs are written without it.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { CORO_TEMPLATES, coroShape, BAND, HOLE } from '../../src/coro.js';

const out = fileURLToPath(new URL('../../outputs/templates/', import.meta.url));
export const TEMPLATES = CORO_TEMPLATES;
const MARGIN = 20,
  HEADER = 32;
// A4 tiles: the printable area of a portrait page and how much the pages overlap (mm).
export const A4 = { w: 190, h: 277, overlap: 10 };
// Raster step (mm) used to find which parts of the page grid the band touches.
const STEP = 2;

export function template(t) {
  const { bulbs, frames, spots, x0, x1, y0, y1 } = coroShape(t);
  const pad = BAND / 2 + MARGIN,
    w = Math.max(300, Math.ceil((x1 - x0) * 1000 + 2 * pad)),
    h = Math.ceil((y1 - y0) * 1000 + 2 * pad) + HEADER + 30;
  // Model metres to template millimetres, y pointing down.
  const X = p => ((p[0] - x0) * 1000 + pad).toFixed(1),
    Y = p => ((y1 - p[1]) * 1000 + pad + HEADER).toFixed(1);
  const band = [
    ...frames.map(f => `<polyline points="${f.map(p => `${X(p)},${Y(p)}`).join(' ')}"/>`),
    ...bulbs.map(p => `<circle cx="${X(p)}" cy="${Y(p)}" r="${BAND / 2}" stroke="none" fill="#d9d9d9"/>`),
  ].join('');
  const segs = frames.flatMap(f => f.slice(1).map((p, i) => [+X(f[i]), +Y(f[i]), +X(p), +Y(p)]));
  const dots = bulbs.map(p => [+X(p), +Y(p)]);
  const holes = spots
    .map(p => {
      const x = +X(p),
        y = +Y(p);
      return `<circle cx="${x}" cy="${y}" r="${HOLE / 2}"/><path d="M${x - 3} ${y}h6M${x} ${y - 3}v6"/>`;
    })
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" font-family="sans-serif">
<rect width="${w}" height="${h}" fill="#fff"/>
<text x="${MARGIN}" y="14" font-size="9" font-weight="bold">${t.title} · cut ${t.cut} · ${spots.length} holes of ${HOLE} mm</text>
<text x="${MARGIN}" y="21" font-size="5">Cut along the edge of the grey band. Print at 100% (actual size).</text>
<text x="${MARGIN}" y="27" font-size="5">${t.note ?? 'The bar at the bottom must measure 100 mm.'}</text>
<g fill="none" stroke="#d9d9d9" stroke-width="${BAND}" stroke-linecap="round" stroke-linejoin="round">${band}</g>
<g fill="none" stroke="#000" stroke-width=".6">${holes}</g>
<g><rect x="${MARGIN}" y="${h - 16}" width="100" height="4" fill="#000"/><text x="${MARGIN + 104}" y="${h - 12}" font-size="5">100 mm</text></g>
</svg>`;
  const shape = `<g fill="none" stroke="#d9d9d9" stroke-width="${BAND}" stroke-linecap="round" stroke-linejoin="round">${band}</g>
<g fill="none" stroke="#000" stroke-width=".6">${holes}</g>`;
  return { svg, w, h, holes: spots.length, shape, segs, dots };
}

// Where the grey band is, on a STEP mm raster of the template, as a summed-area
// table so the band inside any rectangle is counted in constant time.
function bandTable({ w, h, segs, dots }) {
  const nx = Math.ceil(w / STEP),
    ny = Math.ceil(h / STEP),
    m = new Uint8Array(nx * ny),
    r = BAND / 2;
  const paint = (x0, y0, x1, y1, inside) => {
    for (let j = Math.max(0, Math.floor(y0 / STEP)); j <= Math.min(ny - 1, Math.ceil(y1 / STEP)); j++)
      for (let i = Math.max(0, Math.floor(x0 / STEP)); i <= Math.min(nx - 1, Math.ceil(x1 / STEP)); i++)
        if (!m[j * nx + i] && inside((i + 0.5) * STEP, (j + 0.5) * STEP)) m[j * nx + i] = 1;
  };
  for (const [ax, ay, bx, by] of segs) {
    const dx = bx - ax,
      dy = by - ay,
      l2 = dx * dx + dy * dy || 1;
    paint(Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.max(ax, bx) + r, Math.max(ay, by) + r, (x, y) => {
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      return Math.hypot(x - ax - t * dx, y - ay - t * dy) <= r;
    });
  }
  for (const [cx, cy] of dots) paint(cx - r, cy - r, cx + r, cy + r, (x, y) => Math.hypot(x - cx, y - cy) <= r);
  const sat = new Uint32Array((nx + 1) * (ny + 1));
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      sat[(j + 1) * (nx + 1) + i + 1] =
        m[j * nx + i] + sat[j * (nx + 1) + i + 1] + sat[(j + 1) * (nx + 1) + i] - sat[j * (nx + 1) + i];
  const at = (i, j) => sat[Math.max(0, Math.min(ny, j)) * (nx + 1) + Math.max(0, Math.min(nx, i))];
  // Band cells inside the rectangle x0..x1, y0..y1 (mm).
  const count = (x0, y0, x1, y1) => {
    const i0 = Math.round(x0 / STEP),
      i1 = Math.round(x1 / STEP),
      j0 = Math.round(y0 / STEP),
      j1 = Math.round(y1 / STEP);
    return i1 <= i0 || j1 <= j0 ? 0 : at(i1, j1) - at(i0, j1) - at(i1, j0) + at(i0, j0);
  };
  let bx0 = w,
    by0 = h,
    bx1 = 0,
    by1 = 0;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      if (m[j * nx + i]) {
        bx0 = Math.min(bx0, i * STEP);
        bx1 = Math.max(bx1, (i + 1) * STEP);
        by0 = Math.min(by0, j * STEP);
        by1 = Math.max(by1, (j + 1) * STEP);
      }
  return { count, box: [bx0, by0, bx1, by1] };
}

// One way to lay a grid of pages (W × H mm, overlapping by A4.overlap) over the
// band, starting at gx, gy: keep only the pages the band needs, dropping any page
// whose band is all printed on its kept neighbours already.
function layout(count, box, W, H, gx, gy) {
  const ov = A4.overlap,
    sw = W - ov,
    sh = H - ov,
    [, , bx1, by1] = box;
  const cols = Math.ceil((bx1 - gx - ov) / sw),
    rows = Math.ceil((by1 - gy - ov) / sh);
  const rect = (r, c) => [gx + c * sw, gy + r * sh, gx + c * sw + W, gy + r * sh + H];
  const keep = new Set(),
    key = (r, c) => r * 100 + c;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (count(...rect(r, c))) keep.add(key(r, c));
  // The band a page alone carries: its own rectangle less the strips its kept neighbours print.
  const own = (r, c) => {
    const [x0, y0, x1, y1] = rect(r, c),
      k = (a, b) => keep.has(key(a, b));
    return count(
      x0 + (k(r, c - 1) ? ov : 0),
      y0 + (k(r - 1, c) ? ov : 0),
      x1 - (k(r, c + 1) ? ov : 0),
      y1 - (k(r + 1, c) ? ov : 0),
    );
  };
  for (let changed = true; changed;) {
    changed = false;
    for (const k of [...keep].sort((a, b) => own(Math.floor(a / 100), a % 100) - own(Math.floor(b / 100), b % 100)))
      if (!own(Math.floor(k / 100), k % 100)) {
        keep.delete(k);
        changed = true;
        break;
      }
  }
  const pages = [...keep]
    .sort((a, b) => a - b)
    .map(k => ({ r: Math.floor(k / 100), c: k % 100, rect: rect(Math.floor(k / 100), k % 100) }));
  const least = Math.min(...pages.map(p => own(p.r, p.c))) * STEP * STEP;
  return { W, H, rows, cols, pages, least };
}

// The fewest A4 pages that carry the whole band, in portrait or landscape, with the
// grid shifted so no page is left with only a sliver of the band on it.
export function plan(t) {
  const { count, box } = bandTable(t),
    [bx0, by0] = box;
  let best;
  for (const [W, H] of [
    [A4.w, A4.h],
    [A4.h, A4.w],
  ])
    for (let dx = 0; dx < W - A4.overlap; dx += STEP)
      for (let dy = 0; dy < H - A4.overlap; dy += STEP) {
        const l = layout(count, box, W, H, bx0 - dx, by0 - dy);
        if (
          !best ||
          l.pages.length < best.pages.length ||
          (l.pages.length === best.pages.length && l.least > best.least)
        )
          best = l;
      }
  return best;
}

// A small map of the page grid for the bottom margin: kept pages outlined, this one filled.
function pageMap(p, { rows, cols, pages }) {
  const s = 2;
  return `<svg width="${cols * s + 0.4}mm" height="${rows * s + 0.4}mm" viewBox="-.2 -.2 ${cols * s + 0.4} ${rows * s + 0.4}">${pages
    .map(
      q =>
        `<rect x="${q.c * s}" y="${q.r * s}" width="${s}" height="${s}" fill="${q === p ? '#000' : '#fff'}" stroke="#000" stroke-width=".2"/>`,
    )
    .join('')}</svg>`;
}

// The template's band and holes cut into A4 pages that each overlap the next by
// A4.overlap mm, marked with a red dashed line to lay the neighbouring page's edge on.
// Pages with no band are left out; the title goes in the top margin and a 100 mm
// bar in the bottom margin of every page, so any page can be checked for scale.
export function tiles(t, r) {
  const p = plan({ ...t, ...r }),
    { W, H } = p,
    ov = A4.overlap,
    land = W > H,
    PW = land ? 297 : 210,
    PH = land ? 210 : 297;
  const name = q => `${String.fromCharCode(65 + q.r)}${q.c + 1}`,
    has = (a, b) => p.pages.some(q => q.r === a && q.c === b);
  const all = p.pages.map(name).join(', ');
  const pages = p.pages.map(q => {
    const [x, y] = q.rect,
      left = has(q.r, q.c - 1),
      top = has(q.r - 1, q.c);
    return `<div class="p"><svg style="position:absolute;left:10mm;top:10mm" width="${W}mm" height="${H}mm" viewBox="${x} ${y} ${W} ${H}" font-family="sans-serif">${r.shape}
<g stroke="#e33" stroke-width=".3" stroke-dasharray="2 2" fill="none">${left ? `<line x1="${x + ov}" y1="${y}" x2="${x + ov}" y2="${y + H}"/>` : ''}${top ? `<line x1="${x}" y1="${y + ov}" x2="${x + W}" y2="${y + ov}"/>` : ''}</g>
<rect x="${x}" y="${y}" width="${W}" height="${H}" fill="none" stroke="#999" stroke-width=".3"/></svg>
<div class="l"><b>${t.title}</b> · cut ${t.cut} · ${r.holes} holes of ${HOLE} mm · page ${name(q)} (row ${String.fromCharCode(65 + q.r)}, column ${q.c + 1}) · ${p.pages.length} pages: ${all}<br>Print at 100%. Trim on the grey frame and lay the edge on the next page's red dashed line. Cut along the edge of the grey band.${t.note ? ` ${t.note}` : ''}</div>
<div class="b"><span class="bar"></span>100 mm ${pageMap(q, p)}</div></div>`;
  });
  return {
    html: `<style>@page{size:${PW}mm ${PH}mm;margin:0}html,body{margin:0}.p{width:${PW}mm;height:${PH}mm;position:relative;page-break-after:always;overflow:hidden}.l{position:absolute;left:10mm;top:3mm;font:6pt/1.25 sans-serif}.b{position:absolute;left:10mm;top:${PH - 9}mm;height:6mm;display:flex;align-items:center;gap:2mm;font:6pt sans-serif}.bar{display:inline-block;width:100mm;height:3mm;background:#000}.b svg{margin-left:4mm}</style>${pages.join('')}`,
    pages: pages.length,
    width: PW,
    height: PH,
    landscape: land,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(out, { recursive: true });
  const made = TEMPLATES.map(t => {
    const r = template(t);
    writeFileSync(`${out}${t.file}.svg`, r.svg);
    return { ...t, ...r, tiled: tiles(t, r) };
  });
  try {
    const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)('playwright'));
    const browser = await chromium.launch();
    const page = await browser.newPage();
    for (const t of made) {
      await page.setContent(`<style>@page{size:${t.w}mm ${t.h}mm;margin:0}html,body{margin:0}</style>${t.svg}`);
      await page.pdf({ path: `${out}${t.file}.pdf`, width: `${t.w}mm`, height: `${t.h}mm`, printBackground: true });
      await page.setContent(t.tiled.html);
      await page.pdf({
        path: `${out}${t.file}-a4.pdf`,
        width: `${t.tiled.width}mm`,
        height: `${t.tiled.height}mm`,
        printBackground: true,
      });
    }
    await browser.close();
  } catch (e) {
    console.warn(`PDFs skipped: ${e.message}`);
  }
  for (const t of made)
    console.log(
      `${t.file}: ${t.w} × ${t.h} mm, ${t.holes} holes, cut ${t.cut}, ${t.tiled.pages} A4 pages${t.tiled.landscape ? ' (landscape)' : ''}`,
    );
}
