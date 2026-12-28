import { WIRING } from './plan.js';
import { OWN_CHANNELS, LOOP, MINITREE_SPOKE, MINITREE_HIDDEN } from '../props.js';

// The pixel order inside every prop: where its string starts (the IN pigtail,
// pixel 1), the path it takes from hole to hole, and where it ends (the OUT
// pigtail, its last pixel), which leads on to the next prop on the same port.
// It reads the bulbs of src/props.js, which are already in data order, so the
// page, the 3D model's wiring layer and the show file all agree.
const byId = Object.fromEntries(OWN_CHANNELS.map(c => [c.id, c]));
const dist = (a, b) => Math.hypot(...a.map((v, j) => v - b[j]));
// The pixel strings have 10 cm between pixels; a wider gap needs an extension
// or a soldered piece of 3-core wire, run behind the prop.
export const STRING_PITCH = 0.1;

// A flat prop (every bulb at one depth) is drawn as seen from the street. A
// prop with depth, such as a tree, gets an oblique view from slightly above,
// so the strands at the back don't hide behind the ones at the front.
// The tree's strands are drawn from above, as spokes from the base ring to the hub.
function projector(points, top = false) {
  if (top) return { flat: false, top: true, to: ([x, , z]) => [x, z] };
  const zs = points.map(p => p[2]),
    zc = (Math.min(...zs) + Math.max(...zs)) / 2,
    flat = Math.max(...zs) - Math.min(...zs) < 0.03;
  return { flat, to: ([x, y, z]) => (flat ? [x, -y] : [x + (z - zc) * 0.32, -(y - (z - zc) * 0.42)]) };
}
const r3 = v => Math.round(v * 1000) / 1000;
// Same shape when every bulb sits at the same offset from the first one.
const sameShape = (a, b) =>
  a.length === b.length &&
  a.every(
    (x, i) =>
      dist(
        x.pos.map((v, j) => v - a[0].pos[j]),
        b[i].pos.map((v, j) => v - b[0].pos[j]),
      ) < 0.01,
  );

// A mini tree unrolled: its six spokes laid side by side, as if the cone were
// cut open down one spoke, so up one and down the next reads at a glance.
// The spare pixels before spoke 1 hang under its base.
const SPOKES = 6,
  UNROLL_GAP = 0.07;
function unroller(c) {
  const per = MINITREE_SPOKE,
    h = MINITREE_HIDDEN,
    y0 = Math.min(...c.bulbs.slice(h).map(b => b.pos[1]));
  return (b, i) => [r3(Math.max(0, Math.floor((i - h) / per)) * UNROLL_GAP), r3(-(b.pos[1] - y0))];
}

// A detail card draws only the first loops of a house strip, close up.
const DETAIL = 3 * LOOP + 1;
function card(port, props, last, mode) {
  const channels = props.map(p => {
      const c = byId[p.id];
      return mode === 'detail' ? { ...c, bulbs: c.bulbs.slice(0, DETAIL) } : c;
    }),
    all = channels.flatMap(c => c.bulbs.map(b => b.pos));
  const view = projector(all, mode === 'top'),
    P = p => view.to(p).map(r3);
  const flatOf = c => (mode === 'unroll' ? c.bulbs.map(unroller(c)) : c.bulbs.map(b => P(b.pos)));
  const pts = [...channels.flatMap(flatOf), ...channels.flatMap(c => (c.board ? c.board.outline.map(P) : []))],
    xs = pts.map(p => p[0]),
    ys = pts.map(p => p[1]);
  const box = {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  };
  const pad = Math.max(box.w, box.h) * 0.12 + 0.025;
  const parts = props.map((p, k) => {
    const c = channels[k],
      flat = flatOf(c);
    const main = c.bulbs.map((b, i) => i),
      pos = main.map(i => c.bulbs[i].pos),
      mainFlat = main.map(i => flat[i]);
    // A gap is a jump when the string can't span it: longer than its 10 cm, and
    // clearly longer than the prop's usual spacing (the tree's model spaces its
    // pixels 12 cm apart where the real strand bunches them up).
    const gaps = pos
        .slice(1)
        .map((p, i) => dist(pos[i], p))
        .sort((a, b) => a - b),
      median = gaps[gaps.length >> 1] || 0;
    // Drawn as a jump when clearly wider than the usual spacing; marked long when the string can't span it.
    const jump = Math.max(0.03, median * 1.6),
      long = Math.max(STRING_PITCH * 1.05, jump);
    // Runs of pixels the string reaches on its own, split where it has to jump.
    const runs = [[0]],
      jumps = [];
    for (let i = 1; i < pos.length; i++) {
      const d = dist(pos[i - 1], pos[i]);
      if (d > jump) {
        jumps.push({
          after: main[i - 1] + 1,
          cm: Math.round(d * 100),
          long: d > long,
          from: mainFlat[i - 1],
          to: mainFlat[i],
        });
        runs.push([i]);
      } else runs.at(-1).push(i);
    }
    return {
      id: p.id,
      name: p.name,
      pixels: p.pixels,
      first: p.first,
      run: p.run,
      points: flat,
      drops: flat.filter((f, i) => !main.includes(i)),
      runs: runs.map(r => r.map(i => mainFlat[i])),
      jumps,
      frames:
        mode === 'unroll'
          ? Array.from({ length: SPOKES }, (_, s) => {
              const q = flat.slice(MINITREE_HIDDEN + s * MINITREE_SPOKE, MINITREE_HIDDEN + (s + 1) * MINITREE_SPOKE);
              return [
                [q[0][0], Math.min(...q.map(f => f[1]))],
                [q[0][0], Math.max(...q.map(f => f[1])) + 0.035],
              ];
            })
          : [...(c.frames || []), ...(c.bridges || [])].map(f => f.map(P)),
      board: c.board ? [c.board.outline, ...c.board.counters].map(r => r.map(P)) : null,
      start: flat[0],
      end: flat.at(-1),
    };
  });
  return {
    parts,
    flat: view.flat && mode !== 'unroll',
    top: Boolean(view.top),
    unroll: mode === 'unroll',
    detail: mode === 'detail',
    box: { x: box.x - pad, y: box.y - pad, w: box.w + 2 * pad, h: box.h + 2 * pad },
    last,
  };
}

// A short name for a prop inside its chain: the letter, the strand, the cane.
export function shortName(p) {
  if (p.name.includes('·')) return p.name.split('·').pop().trim();
  if (p.id === 'tree-star') return 'Star';
  return p.name;
}

// Numbers as a reader says them: 1–11, or 1, 3, 5 and 7.
function list(ns) {
  if (ns.length > 2 && ns.every((n, i) => !i || n === ns[i - 1] + 1)) return `${ns[0]}–${ns.at(-1)}`;
  return ns.length > 1 ? `${ns.slice(0, -1).join(', ')} and ${ns.at(-1)}` : `${ns[0]}`;
}
// A card's title: the prop, or the copies it stands for.
function title(props) {
  if (props.length === 1) return props[0].name;
  if (props[0].name.includes('·'))
    return `${shortName(props[0])} · letters ${list(props.map(p => +p.name.match(/\d+/)[0]))}`;
  if (!props.every(p => /\d+$/.test(p.name))) return list(props.map(p => p.name));
  const ns = props.map(p => +p.name.match(/\d+$/)[0]);
  return `${props[0].name.replace(/\s*\d+$/, '')}s ${list(ns)}`;
}

// Every port, its chain of props and one card per distinct prop shape. Props
// that are copies of each other (the mini trees, every second candy cane, the
// two Ps) share a card; the tree's strands and star are drawn as one card,
// since they only make sense together.
export const PIXEL_ORDER = WIRING.zones.map(z => ({
  id: z.id,
  name: z.name,
  outdoor: z.outdoor,
  ports: z.ports.map(port => {
    const chain = port.props.map((p, i) => ({
      ...p,
      short: shortName(p),
      from: i ? shortName(port.props[i - 1]) : 'box',
      to: i < port.props.length - 1 ? shortName(port.props[i + 1]) : null,
      range: [p.first + 1, p.first + p.pixels],
    }));
    let cards;
    if (port.group === 'tree') {
      const strands = chain.filter(p => p.id !== 'tree-star'),
        star = chain.filter(p => p.id === 'tree-star');
      cards = [
        {
          ...card(port, strands, false, 'top'),
          title: `Wireframe tree: the ${strands.length} strands, seen from above`,
          props: strands,
        },
        { ...card(port, star, true), title: 'Tree star', props: star },
      ];
    } else {
      const groups = [];
      for (const p of chain) {
        const g = groups.find(x => sameShape(byId[x.props[0].id].bulbs, byId[p.id].bulbs));
        if (g) g.props.push(p);
        else groups.push({ props: [p] });
      }
      cards = groups.map(g => ({
        ...card(port, [g.props[0]], g.props.at(-1) === chain.at(-1), port.group === 'minitrees' ? 'unroll' : undefined),
        props: g.props,
        title: title(g.props),
      }));
      // The house strips hang in loops too small to read at full length: add a close-up of the first three.
      if (port.group === 'upper' || port.group === 'lower')
        cards.push({
          ...card(port, chain, false, 'detail'),
          props: chain,
          title: `${chain[0].name}: the first three loops, close up`,
        });
    }
    // Power injection: which card and which pixel of its prop each T-splitter lands on.
    const injections = port.injections.map(j => {
      const p = chain.find(x => x.id === j.propId);
      return { ...j, short: p.short, pixel: j.at + 1, supply: 'AB'[j.psu - 1] };
    });
    for (const c of cards) {
      c.injections = injections.flatMap(j => {
        if (c.detail) return [];
        if (c.parts.length > 1) {
          const k = c.props.findIndex(x => x.id === j.propId);
          return k < 0 ? [] : [{ ...j, part: k }];
        }
        return c.props.some(x => x.id === j.propId) ? [{ ...j, part: 0 }] : [];
      });
    }
    for (const p of chain) p.injections = injections.filter(j => j.propId === p.id);
    return { n: port.n, name: port.name, color: port.color, pixels: port.pixels, chain, cards, injections };
  }),
}));
