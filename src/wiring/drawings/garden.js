// The garden box drawn to scale (wiring.html, "Inside the boxes"). Millimetres
// on the mounting plate, drawn at 2.4 px per mm. Wire numbers match
// src/wiring/boxes.js.
import { drawing, PORT_COLOURS } from './kit.js';

// Glands as drilled (box coordinates, seen from the front): the first drilling
// template's 7 + 6 slots at a 32 mm pitch with the row ends blank, plus a third
// row of two. Rows 34, 62 and 90 mm from the outside back edge. On 30 Dec the
// front row's right hole (seen from the front) was drilled larger, so mains M
// moved there and tree strip 13's injection I5 took M's old hole.
export const GARDEN_ROWS = [34, 62, 90];
export const GARDEN_GLANDS = [
  ['blank', 246, 0],
  ['LAN', 214, 0],
  ['D5', 182, 0],
  ['D4', 150, 0],
  ['D3', 118, 0],
  ['D1', 86, 0],
  ['pilot', 54, 0],
  ['blank', 230, 1],
  ['I4', 198, 1],
  ['I3', 166, 1],
  ['I2', 134, 1],
  ['I1', 102, 1],
  ['blank', 70, 1],
  ['I5', 118, 2],
  ['M', 182, 2],
];
// What each gland carries, as printed on the A4 template.
export const GARDEN_USES = {
  LAN: 'network',
  D5: 'data port 5',
  D4: 'data port 4',
  D3: 'data port 3',
  D1: 'data port 1',
  I4: 'inj. tree strip 7',
  I3: 'inj. mini tree 10',
  I2: 'inj. mini tree 7',
  I1: 'inj. mini tree 4',
  I5: 'inj. tree strip 13',
  M: 'mains, larger hole',
};

export function gardenDrawing() {
  const S = 2.4,
    OX = 80,
    OY = 70;
  const k = drawing(835, 1500, 'Garden box');
  const X = mm => OX + mm * S,
    Y = mm => OY + mm * S,
    P = [25, 25];
  const px = x => X(P[0] + x),
    py = y => Y(P[1] + y);
  const pts = a => a.map(([x, y]) => [px(x), py(y)]);
  // Traces
  const T = (id, n) => k.trace(id, n);
  T('mains', '230 V: the feed from the garage, the two gel boxes and both supply tails');
  T('a58', "PSU A → F1 (10 A) → the Baldrick's right input, ports 5–8");
  T('b14', "PSU B → F5 (20 A) → the Baldrick's left input, ports 1–4");
  T('tie', '0 V tie between the two supplies');
  T('lan', 'Network: Cat6 from the garage to the Baldrick');
  const INJ = {
    i1: ['mini tree 4', 'F2', 'PSU A', 'W−A2'],
    i2: ['mini tree 7', 'F3', 'PSU A', 'W−A2'],
    i3: ['mini tree 10', 'F4', 'PSU A', 'W−A'],
    i4: ['tree strip 7', 'F6', 'PSU B', 'W−B'],
    i5: ['tree strip 13', 'F7', 'PSU B', 'W−B'],
  };
  for (const [id, [n, f, s, w]] of Object.entries(INJ))
    T(id, `Power injection at ${n}: ${s} +V → ${f} → tail's + core; back on its ground core → ${w} → ${s} −V`);
  const PORT = { 1: ['canes', 'b14'], 3: ['ground strip', 'b14'], 4: ['tree', 'b14'], 5: ['mini trees', 'a58'] };
  for (const [p, [n, b]] of Object.entries(PORT))
    T(
      `p${p}`,
      `Port ${p} (${n}): data tail from its gland, powered from ${b === 'a58' ? 'PSU A through F1' : 'PSU B through F5'}`,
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
  const TA = psu(
    3,
    'PSU A',
    ['port 5: mini trees', '+ injections at mini trees 4, 7, 10', '600 px · 180 W max (52%)'],
    { hl: ['mains', 'a58', 'i1', 'i2', 'i3', 'tie'], label: 'PSU A' },
    [['mains'], ['mains'], ['mains'], ['a58'], ['tie'], ['i1', 'i2', 'i3'], ['a58'], ['i1'], ['i2', 'i3']],
  );
  const TB = psu(
    132,
    'PSU B',
    ['ports 1, 3, 4: canes, ground strip, tree', '+ injections at tree strips 7, 13', '684 px · 205 W max (59%)'],
    { hl: ['mains', 'b14', 'i4', 'i5', 'tie'], label: 'PSU B' },
    [['mains'], ['mains'], ['mains'], ['b14'], ['tie'], ['i4', 'i5'], ['b14'], ['i4'], ['i5']],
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
      ['F1', '10A', ['a58']],
      ['F2', '7.5', ['i1']],
      ['F3', '7.5', ['i2']],
      ['F4', '7.5', ['i3']],
    ],
    'SD-6 · PSU A',
    ['a58', 'i1', 'i2', 'i3'],
  );
  const HB = holder(
    208,
    236,
    [
      ['F5', '20A', ['b14']],
      ['F6', '7.5', ['i4']],
      ['F7', '5A', ['i5']],
    ],
    'SD-6 · PSU B',
    ['b14', 'i4', 'i5'],
  );
  // Baldrick
  const bx = 67,
    by = 272,
    ports = ['p1', 'p3', 'p4', 'p5'];
  k.rect(px(bx), py(by), 117 * S, 74 * S, {
    rx: 6,
    cls: 'baldrick',
    hl: ['a58', 'b14', 'lan', ...ports],
    label: 'Baldrick 8, garden controller',
  });
  k.text(px(bx + 58.5), py(by + 34), 'Baldrick 8', { anchor: 'middle', size: 20, weight: 700, cls: 'tx on-board' });
  k.text(px(bx + 58.5), py(by + 43), '117 × 74 mm · 192.168.1.202', {
    anchor: 'middle',
    size: 12,
    cls: 'tx on-board-muted',
  });
  const JL = [bx + 12, by],
    JR = [bx + 105, by];
  [
    [JL, 'IN ports 1–4', { nets: ['b14'], hl: ['b14', 'p1', 'p3', 'p4'] }],
    [JR, 'IN ports 5–8', { nets: ['a58'], hl: ['a58', 'p5'] }],
  ].forEach(([[jx, jy], t, o]) => {
    k.rect(px(jx - 9), py(jy + 2), 18 * S, 9 * S, { cls: 'jack', ...o, label: `Baldrick input, ${t.slice(3)}` });
    k.text(px(jx), py(jy + 17), t, { anchor: 'middle', size: 10, cls: 'tx on-board', ...o });
  });
  const PORTX = Array.from({ length: 8 }, (_, i) => bx + 8 + i * 14.4);
  const used = { 0: PORT_COLOURS[1], 2: PORT_COLOURS[5], 3: '#f07167', 4: '#e6e96b' };
  PORTX.forEach((qx, i) => {
    const p = i + 1,
      o = used[i] ? { nets: [`p${p}`], hl: [`p${p}`, PORT[p][1]], label: `Port ${p}, ${PORT[p][0]}` } : {};
    k.rect(px(qx - 5), py(by + 62), 10 * S, 10 * S, { cls: used[i] ? 'port-used' : 'port-free', fill: used[i], ...o });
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
    k.path(pts(points), { cls, sw, nets, hl, label: `${id}: ${label}`, wire: id });
    if (tag) k.tag(px(tag[0]), py(tag[1]), id, { nets, hl, label: `${id}: ${label}`, tone: cls });
  };
  // Wiring, routed for the fewest bends and the shortest runs. Current runs
  // through each fuse from one side to the other: holder A takes its feeds on
  // the left and sends out on the right, towards the Baldrick; holder B takes
  // its feeds on the right and sends out on the left. Wires that share a
  // stretch run a few mm apart.
  const fin = (H, f) => [H === HA ? H[f][0] : H[f][1], H[f][2]],
    fout = (H, f) => [H === HA ? H[f][1] : H[f][0], H[f][2] + (H === HA ? -1.5 : 1.5)];
  const gx = -18,
    gy = 334,
    gxm = b => b - 25;
  // Mains: the feed comes up from gland M into the gel box's side; the two
  // supply tails climb the box's left edge and cross the 12 V side only in the
  // band under the supplies.
  const GLM = gxm(182) - 3;
  // Each mains cable is drawn as its sheath, splitting into its three cores
  // (brown L, blue N, green/yellow ⏚) where they land: on the supply's
  // terminals, and in the gel box on the three Wagos, drawn as bars so every
  // core can reach its Wago. A dot marks where a core lands; a core crossing
  // another Wago's bar without a dot does not touch it.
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
  // PSU A's tail leaves the gel box at x 20, PSU B's at x 4; both climb the left edge.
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
    [118, 218],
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
      label: `Wago ${n}${n === '⏚' ? ' (in gel box 2, on top)' : ' (in gel box 1)'}: ${n} of the feed M1 and of both supply tails`,
    });
    k.text(px(BX0 - 2), py(BARS[i] + 1.4), n, { anchor: 'end', size: 11, weight: 700, cls: 'tx on-gel' });
  });
  // Supply tail cores drop from the top, the feed's come up from the right.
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
    const x = 29 + i * 2.5,
      y = 362 - i * 2;
    core(
      c,
      [
        [gx + 56, y],
        [x, y],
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
    ['a58'],
    'PSU A +V → F1, red 4 mm²',
    [38, 229.5],
    ['a58', 'p5'],
  );
  W(
    'D4',
    [[TA[7], BOT], [TA[7], 225], [0, 225], [0, fin(HA, 'F2')[1]], fin(HA, 'F2')],
    'w-pos',
    4,
    ['i1'],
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
    ['i2', 'i3'],
    'PSU A +V → Wago W+A, red 4 mm²',
  );
  k.rect(px(WPA[0]), py(WPA[1]), 10 * S, 9 * S, { cls: 'wago-tag pos', nets: ['i2', 'i3'], label: 'Wago W+A' });
  k.text(px(WPA[0] + 5), py(WPA[1] + 6.5), 'W+A', {
    anchor: 'middle',
    size: 10,
    weight: 700,
    cls: 'tx on-wago',
    nets: ['i2', 'i3'],
    label: 'Wago W+A',
  });
  W(
    'D6',
    [[WPA[0] + 8, WPA[1] + 9], [WPA[0] + 8, fin(HA, 'F3')[1]], fin(HA, 'F3')],
    'w-pos',
    3,
    ['i2'],
    'W+A → F3, red 4 mm²',
  );
  W(
    'D7',
    [[WPA[0] + 3, WPA[1] + 9], [WPA[0] + 3, fin(HA, 'F4')[1]], fin(HA, 'F4')],
    'w-pos',
    3,
    ['i3'],
    'W+A → F4, red 4 mm²',
  );
  // F1 out to the Baldrick's right input; PSU A −V to the same input, one level up.
  W(
    'D2',
    [fout(HA, 'F1'), [JR[0] - 4, fout(HA, 'F1')[1]], [JR[0] - 4, by + 2]],
    'w-pos',
    4,
    ['a58'],
    'F1 → Baldrick input for ports 5–8, +12 V fused 10 A',
    [140, fout(HA, 'F1')[1] + 1.5],
    ['a58', 'p5'],
  );
  W(
    'D3',
    [
      [TA[5], BOT],
      [TA[5], 233],
      [JR[0] + 5, 233],
      [JR[0] + 5, by + 2],
    ],
    'w-neg',
    4,
    ['a58'],
    'PSU A −V → Baldrick input for ports 5–8, 0 V',
    [130, 234.5],
    ['a58', 'p5'],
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
    [120, 214.5],
  );
  W('D14', [[TA[3], BOT], WMA], 'w-neg', 3, ['i1', 'i2', 'i3'], 'PSU A −V → Wago W−A, the injection returns');
  k.rect(px(WMA[0] - 5), py(WMA[1]), 10 * S, 9 * S, {
    cls: 'wago-tag neg',
    nets: ['i1', 'i2', 'i3'],
    label: "Wago W−A: PSU A −V, the ground core of mini tree 10's tail, and the link to W−A2",
  });
  k.text(px(WMA[0]), py(WMA[1] + 6.5), 'W−A', {
    anchor: 'middle',
    size: 10,
    weight: 700,
    cls: 'tx on-wago',
    nets: ['i1', 'i2', 'i3'],
    label: "Wago W−A: PSU A −V, the ground core of mini tree 10's tail, and the link to W−A2",
  });
  // W−A2 under W−A, linked by D16: a Wago has three slots, and W−A's are full.
  const WMA2 = [WMA[0] - 3, WMA[1] + 15];
  W(
    'D16',
    [
      [WMA[0], WMA[1] + 9],
      [WMA[0], WMA2[1]],
    ],
    'w-neg',
    3,
    ['i1', 'i2'],
    'W−A → Wago W−A2, link for the injection returns of mini trees 4 and 7',
  );
  k.rect(px(WMA2[0] - 7), py(WMA2[1]), 14 * S, 9 * S, {
    cls: 'wago-tag neg',
    nets: ['i1', 'i2'],
    label: "Wago W−A2: the ground cores of mini trees 4 and 7's tails, and the link from W−A",
  });
  k.text(px(WMA2[0]), py(WMA2[1] + 6.5), 'W−A2', {
    anchor: 'middle',
    size: 10,
    weight: 700,
    cls: 'tx on-wago',
    nets: ['i1', 'i2'],
    label: "Wago W−A2: the ground cores of mini trees 4 and 7's tails, and the link from W−A",
  });
  // PSU B: each +V goes right under the terminals and down the holder's right
  // side, nested the same way.
  const WMB = [TB[5] + 3, 318];
  W(
    'D8',
    [[TB[6], BOT], [TB[6], 228], [250, 228], [250, fin(HB, 'F5')[1]], fin(HB, 'F5')],
    'w-pos',
    4,
    ['b14'],
    'PSU B +V → F5, red 4 mm²',
    [251, 240],
    ['b14', 'p1', 'p3', 'p4'],
  );
  W(
    'D11',
    [[TB[7], BOT], [TB[7], 225], [252.5, 225], [252.5, fin(HB, 'F6')[1]], fin(HB, 'F6')],
    'w-pos',
    4,
    ['i4'],
    'PSU B +V → F6, red 4 mm²',
  );
  W(
    'D12',
    [[TB[8], BOT], [TB[8], 222], [255, 222], [255, fin(HB, 'F7')[1]], fin(HB, 'F7')],
    'w-pos',
    4,
    ['i5'],
    'PSU B +V → F7, red 4 mm²',
  );
  W(
    'D9',
    [fout(HB, 'F5'), [JL[0] + 4, fout(HB, 'F5')[1]], [JL[0] + 4, by + 2]],
    'w-pos',
    4,
    ['b14'],
    'F5 → Baldrick input for ports 1–4, +12 V fused 20 A',
    [95, fout(HB, 'F5')[1] + 1.5],
    ['b14', 'p1', 'p3', 'p4'],
  );
  W(
    'D10',
    [
      [TB[3], BOT],
      [TB[3], 237],
      [JL[0] - 5, 237],
      [JL[0] - 5, by + 2],
    ],
    'w-neg',
    4,
    ['b14'],
    'PSU B −V → Baldrick input for ports 1–4, 0 V',
    [150, 238.5],
    ['b14', 'p1', 'p3', 'p4'],
  );
  W(
    'D15',
    [
      [TB[5], BOT],
      [TB[5], WMB[1]],
    ],
    'w-neg',
    3,
    ['i4', 'i5'],
    'PSU B −V → Wago W−B, the injection returns',
  );
  k.rect(px(WMB[0] - 5), py(WMB[1]), 10 * S, 9 * S, {
    cls: 'wago-tag neg',
    nets: ['i4', 'i5'],
    label: 'Wago W−B: injection returns for tree strips 7 and 13',
  });
  k.text(px(WMB[0]), py(WMB[1] + 6.5), 'W−B', {
    anchor: 'middle',
    size: 10,
    weight: 700,
    cls: 'tx on-wago',
    nets: ['i4', 'i5'],
    label: 'Wago W−B: injection returns for tree strips 7 and 13',
  });
  const ROWS = GARDEN_ROWS,
    GL = GARDEN_GLANDS;
  const BK = Object.fromEntries(GL.map(([g, x]) => [g, x]));
  const GY = 372;
  // Data tails: up from the gland, one step across to the port, up into it.
  [
    ['D1', 0],
    ['D3', 2],
    ['D4', 3],
    ['D5', 4],
  ].forEach(([g, i]) => {
    const p = i + 1,
      x = gxm(BK[g]) + (g === 'D3' || g === 'D5' ? 3 : 0);
    k.path(
      pts([
        [x, GY],
        [x, 351],
        [PORTX[i], 351],
        [PORTX[i], by + 72],
      ]),
      {
        cls: 'w-data',
        sw: 5,
        stroke: used[i],
        nets: [`p${p}`],
        hl: [`p${p}`, PORT[p][1]],
        label: `Data tail, port ${p} (${PORT[p][0]}): xConnect 18 AWG, G · D · + into the port plug`,
        wire: `P${p}`,
      },
    );
  });
  // Injection tails: out of the fuse, down the gap beside the Baldrick (or
  // beside holder B), across under the Baldrick and down into the gland. Each
  // has its own lane, so none lies on another.
  const inj = (id, gl, f, H, lane, y) => {
    const o = fout(H, f),
      x = gxm(BK[gl]) + (gl === 'I5' ? -3 : 0);
    k.path(pts([o, [lane, o[1]], [lane, y], [x, y], [x, GY]]), {
      cls: 'w-inj',
      sw: 3,
      nets: [id],
      label: `Injection tail ${INJ[id][0]}: + core → ${f}, ground core → ${INJ[id][3]}`,
      wire: id.toUpperCase(),
    });
  };
  inj('i1', 'I1', 'F2', HA, 65, 356);
  inj('i2', 'I2', 'F3', HA, 62, 357.5);
  inj('i3', 'I3', 'F4', HA, 59, 363.5);
  inj('i4', 'I4', 'F6', HB, 193, 359);
  inj('i5', 'I5', 'F7', HB, 196, 355);
  // Each tail is a two-core pigtail: the + core (red dashed) runs to its
  // fuse, the ground core (black dashed) beside it from the same gland to its
  // Wago. Routed so no ground core crosses another.
  const gnd = (id, wago, pts2) =>
    k.path(pts(pts2), {
      cls: 'w-neg',
      sw: 3,
      dash: '7,3',
      nets: [id],
      label: `Injection tail ${INJ[id][0]}: ground core → ${wago}`,
      wire: id.toUpperCase(),
    });
  const gx2 = g => gxm(BK[g]) + (g === 'I5' ? -3 : 0),
    wa2b = WMA2[1] + 9;
  gnd('i1', 'W−A2', [
    [gx2('I1') - 1.5, GY],
    [gx2('I1') - 1.5, 367.5],
    [WMA2[0] - 3, 367.5],
    [WMA2[0] - 3, wa2b],
  ]);
  gnd('i2', 'W−A2', [
    [gx2('I2') - 1.5, GY],
    [gx2('I2') - 1.5, 366],
    [WMA2[0] + 2, 366],
    [WMA2[0] + 2, wa2b],
  ]);
  gnd('i3', 'W−A', [
    [gx2('I3') - 1.5, GY],
    [gx2('I3') - 1.5, 364.5],
    [57.5, 364.5],
    [57.5, WMA[1] + 4.5],
    [WMA[0] + 5, WMA[1] + 4.5],
  ]);
  const wbb = WMB[1] + 9;
  gnd('i4', 'W−B', [
    [gx2('I4') + 1.5, GY],
    [gx2('I4') + 1.5, 367.5],
    [WMB[0] + 2, 367.5],
    [WMB[0] + 2, wbb],
  ]);
  gnd('i5', 'W−B', [
    [gx2('I5') + 1.5, GY],
    [gx2('I5') + 1.5, 353.5],
    [WMB[0] - 2, 353.5],
    [WMB[0] - 2, wbb],
  ]);
  // Network: straight up from its gland and across into the LAN socket.
  const lx = gxm(BK.LAN);
  k.path(
    pts([
      [lx, GY],
      [lx, by + 47],
      [bx + 117, by + 47],
    ]),
    {
      cls: 'w-net',
      sw: 5,
      nets: ['lan'],
      label: 'Cat6 from the garage, field plug fitted inside the box',
      wire: 'LAN',
    },
  );
  k.path(
    pts([
      [GLM, GY],
      [GLM, 360.5],
      [gx + 56, 360.5],
    ]),
    {
      cls: 'w-mains',
      sw: 10,
      nets: ['mains'],
      label: 'M1: mains feed from the garage, H07RN-F 3G2.5, 230 V',
      wire: 'M1',
    },
  );
  // Box bottom from below, to scale
  const gyb = 418,
    DEPTH = 170;
  // Drawn like the as-drilled A4 template: box upside down on its top, door
  // towards you, so the box's left (mains side) is on the right.
  const MX = x => X(300 - x);
  k.text(X(0), Y(gyb) - 10, 'Box bottom as drilled, box upside down, door towards you: 11 M20 glands', {
    size: 16,
    weight: 700,
  });
  k.rect(X(0), Y(gyb), 300 * S, DEPTH * S, { rx: 10, cls: 'shell' });
  k.text(X(150), Y(gyb + DEPTH) - 10, 'door side, towards you', { anchor: 'middle', size: 13, cls: 'tx muted' });
  k.text(X(4), Y(gyb) + 18, 'back, wall side', { size: 13, cls: 'tx muted' });
  k.text(X(4), Y(gyb + DEPTH) - 10, 'box right', { size: 13, cls: 'tx muted' });
  k.text(X(296), Y(gyb + DEPTH) - 10, 'box left (mains side)', { anchor: 'end', size: 13, cls: 'tx muted' });
  // Name, what it carries (hover), short line in the circle, colour, traces
  const G = {
    M: ['mains 3G2.5, larger hole', 'mains', '#ff9a2e', ['mains']],
    I1: ['injection mini tree 4', 'mini 4', '#e6e96b', ['i1']],
    I2: ['injection mini tree 7', 'mini 7', '#e6e96b', ['i2']],
    I3: ['injection mini tree 10', 'mini 10', '#e6e96b', ['i3']],
    I4: ['injection tree strip 7', 'strip 7', '#f07167', ['i4']],
    I5: ['injection tree strip 13', 'strip 13', '#f07167', ['i5']],
    D1: ['data port 1, canes', 'port 1', PORT_COLOURS[1], ['p1']],
    D3: ['data port 3, ground strip', 'port 3', PORT_COLOURS[5], ['p3']],
    D4: ['data port 4, tree', 'port 4', '#f07167', ['p4']],
    D5: ['data port 5, mini trees', 'port 5', '#e6e96b', ['p5']],
    LAN: ['network, Cat6', 'network', '#4a9dff', ['lan']],
  };
  for (const [g, cx, r] of GL) {
    const yy = gyb + ROWS[r];
    if (g === 'pilot') {
      k.circle(MX(cx), Y(yy), 1.75 * S, { cls: 'gland-pilot', label: 'Pilot hole only, sealed with silicone' });
      continue;
    }
    if (g === 'blank') {
      k.circle(MX(cx), Y(yy), 10 * S, {
        cls: 'gland-blank',
        label: 'Blank hole: too close to the inner wall for a locknut, closed with a printed push-in plug',
      });
      k.line(MX(cx - 6), Y(yy - 6), MX(cx + 6), Y(yy + 6), { cls: 'gland-blank' });
      k.line(MX(cx - 6), Y(yy + 6), MX(cx + 6), Y(yy - 6), { cls: 'gland-blank' });
      continue;
    }
    const [lab, sub, c, nets] = G[g],
      o = {
        nets,
        hl: nets[0].startsWith('p') ? [nets[0], PORT[nets[0].slice(1)][1]] : nets,
        label: `Gland ${g}: ${lab}`,
      };
    k.circle(MX(cx), Y(yy), 11 * S, { cls: 'gland', stroke: c, sw: 4, ...o });
    k.text(MX(cx), Y(yy) - 2, g, { anchor: 'middle', size: 13, weight: 700, cls: 'tx on-board', ...o });
    k.text(MX(cx), Y(yy) + 13, sub, { anchor: 'middle', size: 9, cls: 'tx on-board', ...o });
  }
  k.line(X(150), Y(gyb + ROWS[0] - 17), X(150), Y(gyb + ROWS[2] + 17), { cls: 'dim' });
  // Legend and notes, shown beside the drawing in HTML
  [
    ['w-mains', 7, '230 V AC · H07RN-F rubber cable: brown L, blue N, green/yellow earth'],
    ['w-pos', 4, '+12 V DC · red 4 mm² wire'],
    ['w-neg', 4, '0 V · black 4 mm² wire'],
    ['w-inj', 3, 'Injection tail, + core: xConnect 18 AWG, from its gland to the fuse'],
    ['w-neg', 3, 'Injection tail, ground core: same pigtail, from its gland to W−A, W−A2 or W−B', null, '7,3'],
    ['w-data', 5, 'Data tails: xConnect 18 AWG, G · D · + into the port plug (colour = port)', '#e6e96b'],
    ['w-net', 5, 'Network: Cat6 burial cable, field plug fitted inside the box'],
  ].forEach(([c, w, t, st, d]) => k.keyRow(c, w, t, st, d));
  k.about = 'Supplies at the top, a fuse holder under each, the Baldrick at the bottom facing the glands.';
  k.note(
    'Layout',
    'Supplies flat at the top, terminals down, 14 mm apart. Fuse holders upright below each supply: feeds in on the outer side, outputs on the side facing the Baldrick. Baldrick at the bottom, ports facing the glands, so the 50 cm pigtail tails reach with slack. Mains joint in two spare WAGO gel boxes under fuse holder A, as three Wagos do not fit in one: L and N in the bottom one, the earth Wago in a second one cable-tied on top; the feed comes in from gland M. Mains crosses the 12 V wires only in the band under the supplies; keep the rubber sheath on up to 3 cm from the terminals.',
  );
  k.note(
    'One chain, one supply',
    "The Baldrick's left input feeds ports 1–4, the right one ports 5–8. Each chain and its injections must sit on the same supply, so the mini trees move from port 2 to port 5: 600 pixels, start channel 2053. The show file stays as it is. D13 ties the two 0 V sides together.",
    'warn',
  );
  k.note(
    'Estimates to check on the real parts',
    "SD-6 size (drawn 38 × 92 mm), where the Baldrick's power inputs, ports and LAN socket sit, and the plate size. Lay the parts out on the plate before drilling; the wiring order stays the same.",
    'muted',
  );
  return k;
}
