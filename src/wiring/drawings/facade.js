// The facade box in the garage drawn to scale (wiring.html, "Inside the
// boxes"). The same 400 × 300 × 170 mm box and layout as the garden box:
// millimetres on the mounting plate, drawn at 2.4 px per mm. Wire numbers
// match src/wiring/boxes.js, and the wire table's cut lengths are measured
// along the routes drawn here (`k.lengths`, in mm).
import { drawing, PORT_COLOURS as PC } from './kit.js';

// Glands in the box bottom, box coordinates seen from the front: x from the
// left outside edge, row 0 nearest the wall. Three rows at a 32 mm pitch, the
// middle row staggered, the row ends left out (too close to the inner wall for
// a locknut, as found on the garden box). LAN is an M25, so a patch cable's
// plug goes through; the rest are M20.
export const FACADE_ROWS = [34, 62, 90];
export const FACADE_GLANDS = [
  ['M', 86, 0],
  ['D-1', 118, 0],
  ['D-3', 150, 0],
  ['D-5', 182, 0],
  ['LAN', 214, 0],
  ['FM', 102, 1],
  ['D-2', 134, 1],
  ['D-4', 166, 1],
  ['D-6', 198, 1],
  ['IU', 86, 2],
  ['IW', 118, 2],
  ['IP', 150, 2],
  ['IL', 182, 2],
  ['IS', 214, 2],
];

export function facadeDrawing() {
  const S = 2.4,
    OX = 80,
    OY = 70;
  const k = drawing(835, 1500, 'Facade box');
  const X = mm => OX + mm * S,
    Y = mm => OY + mm * S,
    P = [25, 25];
  const px = x => X(P[0] + x),
    py = y => Y(P[1] + y);
  const pts = a => a.map(([x, y]) => [px(x), py(y)]);
  k.lengths = {};
  const measure = (id, points) => {
    let l = 0;
    for (let i = 1; i < points.length; i++)
      l += Math.abs(points[i][0] - points[i - 1][0]) + Math.abs(points[i][1] - points[i - 1][1]);
    k.lengths[id] = (k.lengths[id] || 0) + l;
  };
  // Traces
  const T = (id, n) => k.trace(id, n);
  T('mains', '230 V: the lead from the power strip, the two gel boxes and both supply tails');
  T('a14', "PSU A → F1 (20 A) → the Baldrick's left input, ports 1–4");
  T('b58', "PSU B → F5 (10 A) → the Baldrick's right input, ports 5–8");
  T('tie', '0 V tie between the two supplies');
  T('lan', 'Network: patch cable from the switch in the Pi box to the Baldrick');
  const INJ = {
    iw: ['windows', 'F2', 'PSU A', 'W−A2', 'IW'],
    fm: ['the FM transmitter', 'F3', 'PSU A', 'W−A2', 'FM'],
    iu: ['upper strip', 'F4', 'PSU A', 'W−A', 'IU'],
    iP: ['letter P', 'F6', 'PSU B', 'W−B', 'IP'],
    iL: ['letter L', 'F7', 'PSU B', 'W−B2', 'IL'],
    iS: ['letter S', 'F8', 'PSU B', 'W−B2', 'IS'],
  };
  for (const [id, [n, f, s, w]] of Object.entries(INJ))
    T(
      id,
      id === 'fm'
        ? `FM transmitter lead: ${s} +V → ${f} → + wire; 0 V wire → ${w} → ${s} −V`
        : `Power injection at ${n}: ${s} +V → ${f} → red +12 V; black 0 V → ${w} → ${s} −V; both out through gland ${INJ[id][4]}`,
    );
  const PORT = {
    1: ['upper strip', 'a14'],
    2: ['lower strip', 'a14'],
    3: ['windows', 'a14'],
    4: ['peace sign', 'a14'],
    5: ['HAPPY HOLIDAYS letters', 'b58'],
    6: ['Christmas circles', 'b58'],
  };
  for (const [p, [n, b]] of Object.entries(PORT))
    T(
      `p${p}`,
      `Port ${p} (${n}): data tail from its gland, powered from ${b === 'a14' ? 'PSU A through F1' : 'PSU B through F5'}`,
    );
  // Box, plate, grid, dimensions
  k.rect(X(0), Y(0), 300 * S, 400 * S, { rx: 16, cls: 'shell' });
  k.rect(X(6), Y(6), 288 * S, 388 * S, { rx: 12, cls: 'shell-in' });
  k.rect(px(0), py(0), 250 * S, 350 * S, { cls: 'plate' });
  for (let g = 50; g < 250; g += 50) k.line(px(g), py(0), px(g), py(350), { cls: 'grid' });
  for (let g = 50; g < 350; g += 50) k.line(px(0), py(g), px(250), py(g), { cls: 'grid' });
  k.line(X(0), Y(-9), X(300), Y(-9), { cls: 'dim' });
  k.text(X(150), Y(-12), '300 mm', { anchor: 'middle', size: 14, cls: 'tx muted' });
  k.line(X(-9), Y(0), X(-9), Y(400), { cls: 'dim' });
  k.text(X(-13), Y(200), '400 mm', { anchor: 'middle', size: 14, cls: 'tx muted', rotate: -90 });
  const TY = 196,
    BOT = TY + 14;
  const psu = (x0, name, lines, o, tnets) => {
    k.rect(px(x0), py(5), 115 * S, 205 * S, { rx: 5, cls: 'psu', ...o });
    for (let i = 0; i < 7; i++) k.line(px(x0 + 14), py(22 + i * 15), px(x0 + 101), py(22 + i * 15), { cls: 'vent' });
    k.text(px(x0 + 57.5), py(138), name, { anchor: 'middle', size: 22, weight: 700 });
    k.text(px(x0 + 57.5), py(147), 'LRS-350-12 · 215 × 115 × 30', { anchor: 'middle', size: 13, cls: 'tx muted' });
    lines.forEach((l, i) => k.text(px(x0 + 57.5), py(158 + i * 8), l, { anchor: 'middle', size: 13 }));
    const labs = ['L', 'N', '⏚', '−V', '−V', '−V', '+V', '+V', '+V'],
      cl = ['term-ac', 'term-ac', 'term-pe', 'term-neg', 'term-neg', 'term-neg', 'term-pos', 'term-pos', 'term-pos'];
    return labs.map((l, i) => {
      const tx = x0 + 14.5 + (i * 86) / 9;
      k.rect(px(tx), py(TY), (86 / 9) * S, 14 * S, {
        cls: `term ${cl[i]}`,
        nets: tnets[i],
        label: `${name} terminal ${l}`,
      });
      k.text(px(tx + 86 / 18), py(TY + 9), l, { anchor: 'middle', size: 12, nets: tnets[i] });
      return tx + 86 / 18;
    });
  };
  // Terminal order: −V 1 to W−A or W−B, −V 2 the tie, −V 3 to the Baldrick;
  // +V 1 to the controller fuse, +V 2 to the first injection fuse, +V 3 to W+.
  const TA = psu(
    3,
    'PSU A',
    ['ports 1–4: upper strip, lower strip,', 'windows, peace sign + 2 injections, FM', '595 px · 179 W max (51%)'],
    { hl: ['mains', 'a14', 'iu', 'iw', 'fm', 'tie'], label: 'PSU A' },
    [['mains'], ['mains'], ['mains'], ['iu', 'iw', 'fm'], ['tie'], ['a14'], ['a14'], ['iw'], ['fm', 'iu']],
  );
  const TB = psu(
    132,
    'PSU B',
    ['ports 5–6: letters, circles', '+ injections at letters P, L and S', '576 px · 173 W max (50%)'],
    { hl: ['mains', 'b58', 'iP', 'iL', 'iS', 'tie'], label: 'PSU B' },
    [['mains'], ['mains'], ['mains'], ['b58'], ['tie'], ['iP', 'iL', 'iS'], ['b58'], ['iP'], ['iL', 'iS']],
  );
  // Fuse holders, upright
  const holder = (x0, y0, fuses, title, hl) => {
    k.rect(px(x0), py(y0), 38 * S, 92 * S, { rx: 4, cls: 'holder', hl, label: title });
    k.text(px(x0 + 19), py(y0 - 2), title, { anchor: 'middle', size: 12, weight: 700 });
    const pos = {};
    for (let i = 0; i < 6; i++) {
      const fy = y0 + 5 + i * 14.2,
        f = fuses[i];
      k.rect(px(x0 + 9), py(fy), 20 * S, 11 * S, {
        cls: f ? 'fuse' : 'fuse-empty',
        nets: f?.[2],
        label: f && `Fuse ${f[0]}, ${f[1]}`,
      });
      if (f) {
        k.text(px(x0 + 19), py(fy + 7.6), `${f[0]} ${f[1]}`, {
          anchor: 'middle',
          size: 12,
          weight: 700,
          cls: 'tx on-fuse',
          nets: f[2],
        });
        pos[f[0]] = [x0, x0 + 38, fy + 5.5];
      }
    }
    return pos;
  };
  const HA = holder(
    4,
    236,
    [
      ['F1', '20A', ['a14']],
      ['F2', '5A', ['iw']],
      ['F3', '5A', ['fm']],
      ['F4', '5A', ['iu']],
    ],
    'SD-6 · PSU A',
    ['a14', 'iw', 'fm', 'iu'],
  );
  const HB = holder(
    208,
    236,
    [
      ['F5', '10A', ['b58']],
      ['F6', '7.5', ['iP']],
      ['F7', '7.5', ['iL']],
      ['F8', '5A', ['iS']],
    ],
    'SD-6 · PSU B',
    ['b58', 'iP', 'iL', 'iS'],
  );
  // Baldrick
  const bx = 67,
    by = 258,
    allPorts = Object.keys(PORT).map(p => `p${p}`);
  k.rect(px(bx), py(by), 117 * S, 74 * S, {
    rx: 6,
    cls: 'baldrick',
    hl: ['a14', 'b58', 'lan', ...allPorts],
    label: 'Baldrick 8, facade controller',
  });
  k.text(px(bx + 58.5), py(by + 34), 'Baldrick 8', { anchor: 'middle', size: 20, weight: 700, cls: 'tx on-board' });
  k.text(px(bx + 58.5), py(by + 43), '117 × 74 mm · 192.168.1.201', {
    anchor: 'middle',
    size: 12,
    cls: 'tx on-board-muted',
  });
  const JL = [bx + 12, by],
    JR = [bx + 105, by];
  [
    [JL, 'IN ports 1–4', { nets: ['a14'], hl: ['a14', 'p1', 'p2', 'p3', 'p4'] }],
    [JR, 'IN ports 5–8', { nets: ['b58'], hl: ['b58', 'p5', 'p6'] }],
  ].forEach(([[jx, jy], t, o]) => {
    k.rect(px(jx - 9), py(jy + 2), 18 * S, 9 * S, { cls: 'jack', ...o, label: `Baldrick input, ${t.slice(3)}` });
    k.text(px(jx), py(jy + 17), t, { anchor: 'middle', size: 10, cls: 'tx on-board', ...o });
  });
  const PORTX = Array.from({ length: 8 }, (_, i) => bx + 8 + i * 14.4);
  PORTX.forEach((qx, i) => {
    const p = i + 1,
      o = PORT[p] ? { nets: [`p${p}`], hl: [`p${p}`, PORT[p][1]], label: `Port ${p}, ${PORT[p][0]}` } : {};
    k.rect(px(qx - 5), py(by + 62), 10 * S, 10 * S, {
      cls: PORT[p] ? 'port-used' : 'port-free',
      fill: PORT[p] ? PC[i] : undefined,
      ...o,
    });
    k.text(px(qx), py(by + 69.5), p, { anchor: 'middle', size: 11, cls: 'tx on-port', ...o });
  });
  k.rect(px(bx + 117 - 12), py(by + 40), 12 * S, 14 * S, {
    cls: 'lan-sock',
    nets: ['lan'],
    label: 'Baldrick LAN socket',
  });
  k.text(px(bx + 117 - 14), py(by + 49), 'LAN', { anchor: 'end', size: 10, cls: 'tx on-board' });
  // Wires: id, points (mm), class, width, nets, label
  const W = (id, points, cls, sw, nets, label, tag, hl) => {
    measure(id, points);
    k.path(pts(points), { cls, sw, nets, hl, label: `${id}: ${label}`, wire: id });
    if (tag) k.tag(px(tag[0]), py(tag[1]), id, { nets, hl, label: `${id}: ${label}`, tone: cls });
  };
  // Current runs through each fuse from one side to the other: holder A takes
  // its feeds on the left and sends out on the right, towards the Baldrick;
  // holder B takes its feeds on the right and sends out on the left.
  const fin = (H, f) => [H === HA ? H[f][0] : H[f][1], H[f][2]],
    fout = (H, f) => [H === HA ? H[f][1] : H[f][0], H[f][2] + (H === HA ? -1.5 : 1.5)];
  const gx = -18,
    gy = 334;
  // Mains: one lead from the power strip comes up through gland M into the
  // gel box; the two supply tails climb the box's left edge and cross the 12 V
  // side only in the band under the supplies. Each cable splits into brown L,
  // blue N and green/yellow ⏚ where its cores land.
  const CORES = [
    ['w-brown', 'L'],
    ['w-blue', 'N'],
    ['w-pe', '⏚'],
  ];
  const core = (cls, points, lab) => k.path(pts(points), { cls, sw: 2.5, nets: ['mains'], label: lab });
  const dot = (x, y) => k.circle(px(x), py(y), 1.3 * S, { cls: 'core-dot', nets: ['mains'] });
  const tail = (id, T, cy, ys, path, tag, psu) => {
    const sx = T[0] - 4;
    W(id, [...path, [sx, cy]], 'w-mains', 7, ['mains'], `gel box → ${psu} L, N, ⏚, H07RN-F 3G1.5, 230 V`, tag);
    CORES.forEach(([c, n], i) =>
      core(
        c,
        [
          [sx, ys[i]],
          [T[i], ys[i]],
          [T[i], BOT],
        ],
        `${id} ${n} core → ${psu} terminal ${n}`,
      ),
    );
  };
  const BARS = [342, 348, 354],
    BX0 = 0,
    BX1 = 36;
  // Two gel boxes: three 221-413s don't fit in one 207-1332, so L and N go in
  // gel box 1 and the earth Wago in gel box 2, stacked on top of it (there is
  // no room for it beside box 1 on the plate). Box 2 is drawn peeking out
  // behind box 1; in plan its ⏚ Wago lies over box 1's.
  k.rect(px(gx + 2.5), py(gy - 3), 56 * S, 30 * S, {
    rx: 7,
    cls: 'gelbox gelbox-top',
    nets: ['mains'],
    label: 'WAGO gel box 2, on top of gel box 1: the earth Wago (⏚)',
  });
  tail(
    'M2',
    TA,
    219.5,
    [218, 219.5, 221],
    [
      [20, gy + 2],
      [20, 330],
      [-14, 330],
      [-14, 219.5],
    ],
    [-17, 326],
    'PSU A',
  );
  tail(
    'M3',
    TB,
    216.5,
    [215, 216.5, 218],
    [
      [4, gy + 2],
      [4, 332.5],
      [-17.5, 332.5],
      [-17.5, 216.5],
    ],
    [96, 219],
    'PSU B',
  );
  k.rect(px(gx), py(gy), 56 * S, 30 * S, {
    rx: 7,
    cls: 'gelbox',
    nets: ['mains'],
    label: 'WAGO gel box 1: the mains joint for L and N, one Wago each; the earth Wago is in gel box 2 on top',
  });
  CORES.forEach(([c, n], i) => {
    k.rect(px(BX0), py(BARS[i] - 1.75), (BX1 - BX0) * S, 3.5 * S, {
      rx: 3,
      cls: `wago ${c}`,
      nets: ['mains'],
      label: `Wago ${n}${n === '⏚' ? ' (in gel box 2, on top)' : ' (in gel box 1)'}: ${n} of the lead M1 and of both supply tails`,
    });
    k.text(px(BX0 - 2), py(BARS[i] + 1.4), n, { anchor: 'end', size: 11, weight: 700, cls: 'tx on-gel' });
  });
  [
    ['M2', 20],
    ['M3', 4],
  ].forEach(([id, x0]) =>
    CORES.forEach(([c, n], i) => {
      const x = x0 - 2 + i * 2;
      core(
        c,
        [
          [x, gy + 2],
          [x, BARS[i]],
        ],
        `${id} ${n} core → Wago ${n}`,
      );
      dot(x, BARS[i]);
    }),
  );
  CORES.forEach(([c, n], i) => {
    const x = 29 + i * 2.5;
    core(
      c,
      [
        [x, gy + 30],
        [x, BARS[i]],
      ],
      `M1 ${n} core → Wago ${n}`,
    );
    dot(x, BARS[i]);
  });
  k.text(px(gx + 2), py(gy + 28), '2 gel boxes · ⏚ on top', { size: 10, cls: 'tx on-gel' });
  // PSU A: each +V goes left under the terminals and down the holder's left
  // side, nested so none crosses another: F1 and F2 straight, the third +V to
  // W+A beside the holder, which feeds F3 and F4.
  const WPA = [-11, 238],
    WMA = [TA[3], 318];
  W(
    'D1',
    [[TA[6], BOT], [TA[6], 228], [2, 228], [2, fin(HA, 'F1')[1]], fin(HA, 'F1')],
    'w-pos',
    4,
    ['a14'],
    'PSU A +V → F1, red 4 mm²',
    [38, 229.5],
    ['a14', 'p1', 'p2', 'p3', 'p4'],
  );
  W(
    'D4',
    [[TA[7], BOT], [TA[7], 225], [0, 225], [0, fin(HA, 'F2')[1]], fin(HA, 'F2')],
    'w-pos',
    4,
    ['iw'],
    'PSU A +V → F2, red 4 mm²',
  );
  W(
    'D5',
    [
      [TA[8], BOT],
      [TA[8], 222],
      [WPA[0] + 5, 222],
      [WPA[0] + 5, WPA[1]],
    ],
    'w-pos',
    4,
    ['fm', 'iu'],
    'PSU A +V → Wago W+A, red 4 mm²',
  );
  k.rect(px(WPA[0]), py(WPA[1]), 10 * S, 9 * S, { cls: 'wago-tag pos', nets: ['fm', 'iu'], label: 'Wago W+A' });
  k.text(px(WPA[0] + 5), py(WPA[1] + 6.5), 'W+A', {
    anchor: 'middle',
    size: 10,
    weight: 700,
    cls: 'tx on-wago',
    nets: ['fm', 'iu'],
    label: 'Wago W+A',
  });
  W(
    'D6',
    [[WPA[0] + 8, WPA[1] + 9], [WPA[0] + 8, fin(HA, 'F3')[1]], fin(HA, 'F3')],
    'w-pos',
    3,
    ['fm'],
    'W+A → F3, red 4 mm²',
  );
  W(
    'D7',
    [[WPA[0] + 3, WPA[1] + 9], [WPA[0] + 3, fin(HA, 'F4')[1]], fin(HA, 'F4')],
    'w-pos',
    3,
    ['iu'],
    'W+A → F4, red 4 mm²',
  );
  // F1 out to the Baldrick's left input; PSU A −V to the same input, above it.
  W(
    'D2',
    [fout(HA, 'F1'), [JL[0] - 4, fout(HA, 'F1')[1]], [JL[0] - 4, by + 2]],
    'w-pos',
    4,
    ['a14'],
    'F1 → Baldrick input for ports 1–4, +12 V fused 20 A',
    [57, fout(HA, 'F1')[1] - 1],
    ['a14', 'p1', 'p2', 'p3', 'p4'],
  );
  W(
    'D3',
    [
      [TA[5], BOT],
      [TA[5], 233],
      [JL[0] + 4, 233],
      [JL[0] + 4, by + 2],
    ],
    'w-neg',
    4,
    ['a14'],
    'PSU A −V → Baldrick input for ports 1–4, 0 V',
    [84, 236],
    ['a14', 'p1', 'p2', 'p3', 'p4'],
  );
  W(
    'D13',
    [
      [TA[4], BOT],
      [TA[4], 213],
      [TB[4], 213],
      [TB[4], BOT],
    ],
    'w-neg',
    4,
    ['tie'],
    '0 V tie between PSU A and PSU B, black 4 mm²',
    [128, 212],
  );
  W('D14', [[TA[3], BOT], WMA], 'w-neg', 3, ['iu', 'iw', 'fm'], 'PSU A −V → Wago W−A, the injection and FM returns');
  const wtag = (x, y, w, t, nets, label) => {
    k.rect(px(x - w / 2), py(y), w * S, 9 * S, { cls: 'wago-tag neg', nets, label });
    k.text(px(x), py(y + 6.5), t, { anchor: 'middle', size: 10, weight: 700, cls: 'tx on-wago', nets, label });
  };
  wtag(
    WMA[0],
    WMA[1],
    10,
    'W−A',
    ['iu', 'iw', 'fm'],
    "Wago W−A: PSU A −V, the upper strip's 0 V wire, and the link to W−A2",
  );
  const WMA2 = [WMA[0] - 3, WMA[1] + 15];
  W(
    'D16',
    [
      [WMA[0], WMA[1] + 9],
      [WMA[0], WMA2[1]],
    ],
    'w-neg',
    3,
    ['iw', 'fm'],
    'W−A → Wago W−A2, link for the windows and FM returns',
  );
  wtag(
    WMA2[0],
    WMA2[1],
    14,
    'W−A2',
    ['iw', 'fm'],
    'Wago W−A2: the 0 V wires of the windows injection and the FM lead, and the link from W−A',
  );
  // PSU B: each +V goes right under the terminals and down the holder's right
  // side: F5 and F6 straight, the third +V to W+B beside the holder, which
  // feeds F7 and F8.
  const WPB = [256, 238];
  W(
    'D8',
    [[TB[6], BOT], [TB[6], 228], [250, 228], [250, fin(HB, 'F5')[1]], fin(HB, 'F5')],
    'w-pos',
    4,
    ['b58'],
    'PSU B +V → F5, red 4 mm²',
    [234, 227],
    ['b58', 'p5', 'p6'],
  );
  W(
    'D10',
    [[TB[7], BOT], [TB[7], 225], [252.5, 225], [252.5, fin(HB, 'F6')[1]], fin(HB, 'F6')],
    'w-pos',
    4,
    ['iP'],
    'PSU B +V → F6, red 4 mm²',
  );
  W(
    'D11',
    [
      [TB[8], BOT],
      [TB[8], 222],
      [WPB[0] + 5, 222],
      [WPB[0] + 5, WPB[1]],
    ],
    'w-pos',
    4,
    ['iL', 'iS'],
    'PSU B +V → Wago W+B, red 4 mm²',
  );
  k.rect(px(WPB[0]), py(WPB[1]), 10 * S, 9 * S, { cls: 'wago-tag pos', nets: ['iL', 'iS'], label: 'Wago W+B' });
  k.text(px(WPB[0] + 5), py(WPB[1] + 6.5), 'W+B', {
    anchor: 'middle',
    size: 10,
    weight: 700,
    cls: 'tx on-wago',
    nets: ['iL', 'iS'],
    label: 'Wago W+B',
  });
  W(
    'D12',
    [[WPB[0] + 2, WPB[1] + 9], [WPB[0] + 2, fin(HB, 'F7')[1]], fin(HB, 'F7')],
    'w-pos',
    3,
    ['iL'],
    'W+B → F7, red 4 mm²',
  );
  W(
    'D18',
    [[WPB[0] + 7, WPB[1] + 9], [WPB[0] + 7, fin(HB, 'F8')[1]], fin(HB, 'F8')],
    'w-pos',
    3,
    ['iS'],
    'W+B → F8, red 4 mm²',
  );
  W(
    'D9',
    [fout(HB, 'F5'), [JR[0] + 4, fout(HB, 'F5')[1]], [JR[0] + 4, by + 2]],
    'w-pos',
    4,
    ['b58'],
    'F5 → Baldrick input for ports 5–8, +12 V fused 10 A',
    [190, fout(HB, 'F5')[1] - 2],
    ['b58', 'p5', 'p6'],
  );
  W(
    'D19',
    [
      [TB[3], BOT],
      [TB[3], 233],
      [JR[0] - 4, 233],
      [JR[0] - 4, by + 2],
    ],
    'w-neg',
    4,
    ['b58'],
    'PSU B −V → Baldrick input for ports 5–8, 0 V',
    [150, 236],
    ['b58', 'p5', 'p6'],
  );
  // W−B and W−B2 sit side by side under holder B, out of the injection lanes.
  const WMB = [219, 333],
    WMB2 = [236, 333];
  W(
    'D15',
    [
      [TB[5], BOT],
      [TB[5], 230],
      [203, 230],
      [203, WMB[1] + 4.5],
      [WMB[0] - 5, WMB[1] + 4.5],
    ],
    'w-neg',
    3,
    ['iP', 'iL', 'iS'],
    'PSU B −V → Wago W−B, the letter returns',
  );
  wtag(WMB[0], WMB[1], 10, 'W−B', ['iP', 'iL', 'iS'], "Wago W−B: PSU B −V, letter P's 0 V wire, and the link to W−B2");
  W(
    'D17',
    [
      [WMB[0] + 5, WMB[1] + 4.5],
      [WMB2[0] - 7, WMB2[1] + 4.5],
    ],
    'w-neg',
    3,
    ['iL', 'iS'],
    'W−B → Wago W−B2, link for the returns of letters L and S',
  );
  wtag(
    WMB2[0],
    WMB2[1],
    14,
    'W−B2',
    ['iL', 'iS'],
    'Wago W−B2: the 0 V wires of letters L and S, and the link from W−B',
  );
  // Glands, front view: where each lead meets the box bottom (GY). Rows 0 and
  // 2 share x positions, so a lead to the back row runs 4 mm left of the gland
  // centre and an injection pair straddles it.
  const BK = Object.fromEntries(FACADE_GLANDS.map(([g, x, r]) => [g, { x: x - 25, r }]));
  const GY = 372;
  // Data tails: down from the port, across, down into the gland. Each port's
  // gland lies right of it, so the lanes step up from port 1 to port 6 and
  // none crosses another.
  [1, 2, 3, 4, 5, 6].forEach((p, i) => {
    const g = BK[`D-${p}`],
      x = g.x - (g.r === 0 ? 4 : 0),
      lane = 345 - i * 2.2;
    W(
      `P${p}`,
      [
        [PORTX[i], by + 72],
        [PORTX[i], lane],
        [x, lane],
        [x, GY],
      ],
      'w-data',
      5,
      [`p${p}`],
      `Data tail, port ${p} (${PORT[p][0]}): xConnect 18 AWG, G · D · + into the port plug`,
      null,
      [`p${p}`, PORT[p][1]],
    );
    k.items.at(-1).attrs.stroke = PC[i];
  });
  // Injection pairs and the FM lead: the red + wire from its fuse and the
  // black 0 V wire from its Wago run side by side, 3 mm apart, down the gap
  // beside the Baldrick and across under it into their own gland.
  const pair = (id, f, H, lane, y, wago, glandX) => {
    const o = fout(H, f),
      side = H === HA ? 1 : -1,
      label = INJ[id];
    const name = id === 'fm' ? 'FM lead' : `Injection ${label[0]}`,
      own = id === 'fm' ? "the lead's own cable" : null;
    const gp = glandX + 1.5 * side,
      gn = glandX - 1.5 * side,
      tag = id === 'fm' ? 'FM' : label[4];
    W(
      `${tag}+`,
      [o, [lane, o[1]], [lane, y], [gp, y], [gp, GY]],
      'w-pos',
      3,
      [id],
      `${name}: + from ${f}, ${own || 'red 4 mm²'}`,
    );
    W(
      `${tag}−`,
      [wago, [wago[0], y + 3], [gn, y + 3], [gn, GY]],
      'w-neg',
      3,
      [id],
      `${name}: 0 V from ${label[3]}, ${own || 'black 4 mm²'}`,
    );
  };
  // Left: lanes down the gap between the Wagos and the Baldrick.
  pair('iw', 'F2', HA, 64, 350, [WMA2[0] + 4, WMA2[1] + 9], BK.IW.x);
  pair('fm', 'F3', HA, 60, 356, [WMA2[0] - 4, WMA2[1] + 9], BK.FM.x);
  pair('iu', 'F4', HA, 56, 362, [WMA[0] + 3.5, WMA[1] + 9], BK.IU.x);
  // Right: lanes down the gap between the Baldrick and holder B; the 0 V
  // wires come from the Wagos under the holder.
  pair('iP', 'F6', HB, 187, 350, [WMB[0], WMB[1] + 9], BK.IP.x);
  pair('iL', 'F7', HB, 192, 356, [WMB2[0] - 4, WMB2[1] + 9], BK.IL.x);
  pair('iS', 'F8', HB, 197, 362, [WMB2[0] + 4, WMB2[1] + 9], BK.IS.x);
  // Network: out of the LAN socket and straight down to its gland.
  const lx = BK.LAN.x - 4;
  W(
    'LAN',
    [
      [bx + 117, by + 47],
      [lx, by + 47],
      [lx, GY],
    ],
    'w-net',
    5,
    ['lan'],
    'Patch cable from the switch in the Pi box, through the M25 gland with its plug on',
  );
  // Mains lead: up from gland M into the gel box's side.
  // It rises at the gland's left edge, under the injection wires, and
  // enters the gel box from below.
  const GLM = BK.M.x - 10;
  W(
    'M1',
    [
      [GLM, GY],
      [GLM, 368],
      [31.5, 368],
      [31.5, gy + 30],
    ],
    'w-mains',
    10,
    ['mains'],
    'Lead from the power strip, H07RN-F 3G1.5 with a Keraf plug, 230 V',
  );
  // Box bottom from below, to scale
  const gyb = 418,
    DEPTH = 170;
  k.text(X(0), Y(gyb) - 10, 'Box bottom from below: 14 glands (back row nearest the wall)', { size: 16, weight: 700 });
  k.rect(X(0), Y(gyb), 300 * S, DEPTH * S, { rx: 10, cls: 'shell' });
  k.text(X(150), Y(gyb + DEPTH) - 10, 'door side', { anchor: 'middle', size: 13, cls: 'tx muted' });
  k.text(X(4), Y(gyb) + 18, 'wall side', { size: 13, cls: 'tx muted' });
  const INJC = '#ff6b5e';
  const G = {
    M: ['mains lead, 3G1.5', '#ff9a2e', ['mains']],
    LAN: ['network, patch cable (M25)', '#4a9dff', ['lan']],
    FM: ['FM transmitter lead', '#c9a0ff', ['fm']],
    IU: ['injection upper strip, H07RN-F 2 × 4 mm²', INJC, ['iu']],
    IW: ['injection windows, red and black 4 mm²', INJC, ['iw']],
    IP: ['injection letter P, red and black 4 mm²', INJC, ['iP']],
    IL: ['injection letter L, red and black 4 mm²', INJC, ['iL']],
    IS: ['injection letter S, H07RN-F 2 × 4 mm²', INJC, ['iS']],
    ...Object.fromEntries(
      [1, 2, 3, 4, 5, 6].map(p => [`D-${p}`, [`data port ${p}, ${PORT[p][0]}`, PC[p - 1], [`p${p}`]]]),
    ),
  };
  for (const [g, cx, r] of FACADE_GLANDS) {
    const yy = gyb + FACADE_ROWS[r],
      [lab, c, nets] = G[g],
      o = {
        nets,
        hl: nets[0].startsWith('p') ? [nets[0], PORT[nets[0].slice(1)][1]] : nets,
        label: `Gland ${g}: ${lab}`,
      };
    k.circle(X(cx), Y(yy), (g === 'LAN' ? 13.5 : 11) * S, { cls: 'gland', stroke: c, sw: 4, ...o });
    k.text(X(cx), Y(yy) + 5, g, { anchor: 'middle', size: 13, weight: 700, cls: 'tx on-board', ...o });
  }
  // Which rows of the wire table light which traces.
  Object.assign(k.wires, { IU: ['iu'], IW: ['iw'], IP: ['iP'], IL: ['iL'], IS: ['iS'], FM: ['fm'] });
  // Legend and notes, shown beside the drawing in HTML
  [
    ['w-mains', 7, '230 V AC · H07RN-F rubber cable: brown L, blue N, green/yellow earth'],
    ['w-pos', 4, '+12 V DC · red 4 mm² wire (brown core on the 2 × 4 mm² rubber cable)'],
    ['w-neg', 4, '0 V · black 4 mm² wire (blue core on the rubber cable)'],
    ['w-data', 5, 'Data tails: xConnect 18 AWG, G · D · + into the port plug (colour = port)', PC[0]],
    ['w-net', 5, 'Network: patch cable from the Pi box'],
  ].forEach(([c, w, t, st, d]) => k.keyRow(c, w, t, st, d));
  k.about =
    "The garden box's layout: supplies at the top, a fuse holder under each, the Baldrick at the bottom facing the glands.";
  k.note(
    'Layout',
    'Same as the garden box. Supplies flat at the top, terminals down, 14 mm apart. Fuse holders upright below each supply: feeds in on the outer side, outputs on the side facing the Baldrick. Baldrick at the bottom, ports facing the glands. Mains joint in two spare WAGO gel boxes under fuse holder A, as three Wagos do not fit in one: L and N in the bottom one, the earth Wago in a second one cable-tied on top; the lead from the power strip comes in through gland M. Each injection leaves as a pair, red + from its fuse and black 0 V from its Wago, through one gland.',
  );
  k.note(
    'Pi and switch',
    'They sit in their own box beside this one. One patch cable comes in through the M25 gland, with its plug on.',
    'muted',
  );
  k.note(
    'Estimates to check on the real parts',
    "The plate size (drawn 250 × 350 mm, as in the garden box), the SD-6 size and where the Baldrick's power inputs, ports and LAN socket sit. Lay the parts out on the plate before drilling; the wiring order stays the same.",
    'muted',
  );
  k.list(
    'Ports',
    [
      ['1', 'Upper floor strip', '180', '1', 'A'],
      ['2', 'Lower floor strip', '148', '541', 'A'],
      ['3', 'Window strips', '222', '985', 'A'],
      ['4', 'Peace sign', '45', '3379', 'A'],
      ['5', 'HAPPY HOLIDAYS', '488', '1651', 'B'],
      ['6', 'Christmas circles', '88', '3115', 'B'],
    ].map(([p, n, x, st, s], i) => ({
      text: `${p} · ${n} · ${x} px · ch. ${st} · PSU ${s}`,
      swatch: PC[i],
      nets: [`p${p}`],
      hl: [`p${p}`, PORT[p][1]],
      label: `Port ${p}: ${n}, ${x} pixels, start channel ${st}, PSU ${s}`,
    })),
    'port · chain · pixels · start channel · supply',
  );
  k.list(
    'Fuses',
    [
      ['F1 20 A → Baldrick input, ports 1–4', ['a14']],
      ['F2 5 A → injection windows', ['iw']],
      ['F3 5 A → FM transmitter lead', ['fm']],
      ['F4 5 A → injection upper strip', ['iu']],
      ['F5 10 A → Baldrick input, ports 5–8', ['b58']],
      ['F6 7.5 A → injection letter P', ['iP']],
      ['F7 7.5 A → injection letter L', ['iL']],
      ['F8 5 A → injection letter S', ['iS']],
    ].map(([t, n]) => ({ text: t, nets: n, label: t })),
  );
  return k;
}
