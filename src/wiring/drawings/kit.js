// A tiny drawing kit for the interactive wiring drawings (WiringDrawing.vue).
// A drawing is a flat list of SVG items. Colours are CSS classes, so the
// component themes them; `nets` says which electrical traces an item belongs
// to, `hl` which traces light up when it is pointed at (defaults to `nets`),
// and `label` names it for the info line and for screen readers.
// What reads as text rather than drawing sits beside the SVG in HTML, at the
// page's own type size: `key` (the wire colour legend), `about` (a one-line
// summary, with `notes` opening from an info button) and `lists` (pointable
// rows, such as ports and fuses, that light their traces).

export function drawing(width, height, title) {
  const items = [],
    traces = {},
    wires = {},
    key = [],
    notes = [],
    lists = [];
  const push = (tag, attrs, o = {}) => {
    const it = { tag, attrs };
    if (o.cls) it.cls = o.cls;
    if (o.text != null) it.text = String(o.text);
    if (o.nets?.length) it.nets = o.nets;
    if (o.hl?.length) it.hl = o.hl;
    if (o.label) it.label = o.label;
    if (o.wire) {
      it.wire = o.wire;
      wires[o.wire] = [...new Set([...(wires[o.wire] || []), ...(o.nets || [])])];
    }
    items.push(it);
    return it;
  };
  const r1 = v => Math.round(v * 10) / 10;
  const k = {
    width,
    height,
    title,
    items,
    traces,
    wires,
    key,
    notes,
    lists,
    about: '',
    // A legend row: a short wire sample in class `cls`, `sw` wide, and its text.
    keyRow(cls, sw, text, stroke, dash) {
      key.push({ cls, sw, text, ...(stroke ? { stroke } : {}), ...(dash ? { dash } : {}) });
    },
    // A note for the info popover: a heading, its lines, and an optional tone.
    note(title, text, tone) {
      notes.push({ title, text, ...(tone ? { tone } : {}) });
    },
    // A list of pointable rows: [{text, nets, hl, swatch}].
    list(title, rows, sub) {
      lists.push({ title, rows, ...(sub ? { sub } : {}) });
    },
    trace(id, name) {
      traces[id] = name;
    },
    rect(x, y, w, h, o = {}) {
      return push(
        'rect',
        {
          x: r1(x),
          y: r1(y),
          width: r1(w),
          height: r1(h),
          ...(o.rx ? { rx: o.rx } : {}),
          ...(o.fill ? { fill: o.fill } : {}),
          ...(o.stroke ? { stroke: o.stroke } : {}),
          ...(o.sw ? { 'stroke-width': o.sw } : {}),
        },
        o,
      );
    },
    circle(cx, cy, r, o = {}) {
      return push(
        'circle',
        {
          cx: r1(cx),
          cy: r1(cy),
          r: r1(r),
          ...(o.fill ? { fill: o.fill } : {}),
          ...(o.stroke ? { stroke: o.stroke } : {}),
          ...(o.sw ? { 'stroke-width': o.sw } : {}),
        },
        o,
      );
    },
    line(x1, y1, x2, y2, o = {}) {
      return push(
        'line',
        {
          x1: r1(x1),
          y1: r1(y1),
          x2: r1(x2),
          y2: r1(y2),
          ...(o.stroke ? { stroke: o.stroke } : {}),
          ...(o.sw ? { 'stroke-width': o.sw } : {}),
          ...(o.dash ? { 'stroke-dasharray': o.dash } : {}),
        },
        o,
      );
    },
    // A polyline through points, for wires.
    path(points, o = {}) {
      const d = typeof points === 'string' ? points : 'M' + points.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' L');
      return push(
        'path',
        {
          d,
          ...(o.stroke ? { stroke: o.stroke } : {}),
          ...(o.sw ? { 'stroke-width': o.sw } : {}),
          ...(o.dash ? { 'stroke-dasharray': o.dash } : {}),
        },
        { ...o, cls: ['wire', o.cls].filter(Boolean).join(' ') },
      );
    },
    text(x, y, str, o = {}) {
      const a = { x: r1(x), y: r1(y) };
      if (o.size) a['font-size'] = o.size;
      if (o.weight) a['font-weight'] = o.weight;
      if (o.anchor) a['text-anchor'] = o.anchor;
      if (o.rotate) a.transform = `rotate(${o.rotate} ${r1(x)} ${r1(y)})`;
      return push('text', a, { ...o, cls: o.cls || 'tx', text: str });
    },
    // A wire tag: a small box with its number, part of the wire's traces.
    tag(x, y, id, o = {}) {
      const w = id.length * 8 + 8;
      k.rect(x - 3, y - 13, w, 18, { rx: 4, cls: `tag ${o.tone || ''}`, nets: o.nets, hl: o.hl, label: o.label });
      k.text(x + 1, y + 1, id, { size: 12, weight: 700, cls: 'tx tag-tx', nets: o.nets, hl: o.hl });
    },
  };
  return k;
}

// Shared palette for things whose colour is data, not theme (port colours).
export const PORT_COLOURS = ['#f6c75a', '#5ec8f0', '#b48cff', '#ff9d4d', '#ff8fb1', '#7ee081', '#4fd1c5', '#e6e96b'];
