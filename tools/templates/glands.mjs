// A4 drilling templates for the gland holes in the bottom of the facade box
// and the Pi box, drawn from the gland lists in src/wiring/drawings, so the
// template, the wiring page and the drawings agree.
// Usage: node tools/templates/glands.mjs → outputs/templates/<box>-glands-a4.pdf
// Tape the sheet to the box bottom, wall side to the wall-side edge, and
// centre-punch each cross. Needs Playwright with Chromium.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { FACADE_GLANDS, FACADE_ROWS } from '../../src/wiring/drawings/facade.js';
import { PI_GLANDS, PI_ROWS } from '../../src/wiring/drawings/pibox.js';
import { GARDEN_GLANDS, GARDEN_ROWS, GARDEN_USES } from '../../src/wiring/drawings/garden.js';

const out = fileURLToPath(new URL('../../outputs/templates/', import.meta.url));
export const BOXES = [
  {
    file: 'garden-box-glands-a4',
    title: 'Garden box bottom as drilled, box upside down',
    w: 300,
    d: 170,
    rows: GARDEN_ROWS,
    // Like the photo of 26 Dec: box upside down on its top, door towards you,
    // so the box left (mains side) is on your right.
    mirror: true,
    glands: GARDEN_GLANDS.map(([g, x, r]) => ({ g, x, r, size: 20, use: GARDEN_USES[g] })),
  },
  {
    file: 'facade-box-glands-a4',
    title: 'Facade box bottom, seen from below',
    w: 300,
    d: 170,
    rows: FACADE_ROWS,
    glands: FACADE_GLANDS.map(([g, x, r]) => ({ g, x, r, size: g === 'LAN' ? 25 : 20 })),
  },
  {
    file: 'pi-box-glands-a4',
    title: 'Pi and switch box bottom, seen from below',
    w: 200,
    d: 160,
    rows: PI_ROWS,
    glands: PI_GLANDS.map(([g, x, r, size]) => ({ g, x, r, size: size === 'M25' ? 25 : 20 })),
  },
];

// One box bottom on an A4 page, landscape, at 1:1 (mm).
export function sheet(b) {
  const ox = (297 - b.w) / 2,
    oy = 30;
  const holes = b.glands
    .map(({ g, x, r, size, use }) => {
      const cx = ox + (b.mirror ? b.w - x : x),
        cy = oy + b.rows[r];
      if (g === 'pilot')
        return `<circle cx="${cx}" cy="${cy}" r="1.75" fill="#888"/><text x="${cx}" y="${cy + 6}" font-size="3" fill="#888" text-anchor="middle">pilot hole only: seal</text>`;
      if (g === 'blank')
        return `<circle cx="${cx}" cy="${cy}" r="${size / 2}" fill="none" stroke="#888" stroke-width=".3" stroke-dasharray="1.5 1"/><path d="M${cx - 6} ${cy - 6}l12 12M${cx - 6} ${cy + 6}l12 -12" stroke="#888" stroke-width=".3"/><text x="${cx}" y="${cy + size / 2 + 4}" font-size="3" fill="#888" text-anchor="middle">blank: seal</text>`;
      const cross = `<path d="M${cx - 4} ${cy}h8M${cx} ${cy - 4}v8" stroke="#000" stroke-width=".3"/>`;
      if (use)
        return `<circle cx="${cx}" cy="${cy}" r="${size / 2}" fill="none" stroke="#000" stroke-width=".4"/>${cross}<text x="${cx}" y="${cy - 5}" font-size="3.5" font-weight="bold" text-anchor="middle">${g}</text><text x="${cx}" y="${cy + 7.5}" font-size="2.4" text-anchor="middle">${use}</text>`;
      return `<circle cx="${cx}" cy="${cy}" r="${size / 2}" fill="none" stroke="#000" stroke-width=".4"/>${cross}<text x="${cx}" y="${cy + size / 2 + 4}" font-size="3.5" text-anchor="middle">${g} · M${size}</text>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 297 210" font-family="sans-serif">
<rect width="297" height="210" fill="#fff"/>
<text x="10" y="10" font-size="5" font-weight="bold">${b.title} · ${b.glands.filter(({ g }) => g !== 'blank' && g !== 'pilot').length} glands · print at 100%, the bar must measure 100 mm</text>
<text x="10" y="16" font-size="3.5">${b.mirror ? `Box upside down on its top, door towards you (box left on your right). Outline: box bottom, ${b.w} × ${b.d} mm; centre to the middle, wall side to the back.` : `Dashed outline: the outside of the box bottom, ${b.w} × ${b.d} mm. Line up the centre line with the middle of the box and the wall-side edge with its back.`}</text>
${b.mirror ? `<text x="${ox + 2}" y="${oy + b.d / 2}" font-size="3.5">box RIGHT</text><text x="${ox + b.w - 2}" y="${oy + b.d / 2}" font-size="3.5" text-anchor="end">box LEFT (mains side)</text>` : ''}
<text x="10" y="21" font-size="3.5">Check the ribs and corners inside first: a locknut needs about 13 mm (M20) or 16 mm (M25) of flat round its hole.</text>
<path d="M${ox + b.w / 2} ${oy - 3}V${oy + b.d + 1}" stroke="#e33" stroke-width=".3" stroke-dasharray="2 1.5"/><text x="${ox + b.w / 2 + 1.5}" y="${oy + b.d - 2}" font-size="3.5" fill="#e33">centre</text>
<rect x="${ox}" y="${oy}" width="${b.w}" height="${b.d}" rx="6" fill="none" stroke="#888" stroke-width=".4" stroke-dasharray="3 2"/>
<text x="${Math.max(ox, 4) + 2}" y="${oy - 2}" font-size="3.5">wall side</text><text x="${ox + b.w / 2}" y="${oy + b.d + 5}" font-size="3.5" text-anchor="middle">door side</text>
${holes}
<rect x="10" y="203" width="100" height="3" fill="#000"/><text x="114" y="206" font-size="3.5">100 mm</text>
</svg>`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(out, { recursive: true });
  const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)('playwright'));
  const browser = await chromium.launch(),
    page = await browser.newPage();
  for (const b of BOXES) {
    await page.setContent(`<style>@page{size:297mm 210mm;margin:0}html,body{margin:0}</style>${sheet(b)}`);
    await page.pdf({ path: `${out}${b.file}.pdf`, width: '297mm', height: '210mm', printBackground: true });
  }
  await browser.close();
}
