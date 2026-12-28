// The interactive drawings, by id, and how a wire table row (src/wiring/boxes.js)
// finds its traces: "D4", "M1, M2", "I1–I3" or a named group row.
import { benchDrawing } from './bench.js';
import { gardenDrawing } from './garden.js';
import { facadeDrawing } from './facade.js';
import { piDrawing } from './pibox.js';

export const DRAWINGS = { bench: benchDrawing, garden: gardenDrawing, facade: facadeDrawing, pi: piDrawing };

export function rowNets(drawing, id) {
  if (drawing.wires[id]) return drawing.wires[id];
  const ids = id.split(/,\s*/).flatMap(part => {
    const m = part.match(/^([A-Z]+)(\d+)[–-]\1?(\d+)$/);
    return m ? Array.from({ length: Number(m[3]) - Number(m[2]) + 1 }, (_, i) => `${m[1]}${Number(m[2]) + i}`) : [part];
  });
  return [...new Set(ids.flatMap(x => drawing.wires[x] || []))];
}
