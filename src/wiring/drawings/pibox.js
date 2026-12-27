// The Pi and switch box in the garage, beside the facade box (wiring.html,
// "Inside the boxes"). An EYPINS IP67 box, 300 × 200 × 160 mm outside, drawn
// at 2.4 px per mm like the other two boxes, so they compare at a glance.
// Indoors it only has to keep fingers and dust out: the power supplies stay
// outside in the power strip and only their low-voltage leads come in.
import { drawing } from './kit.js';

// Glands in the box bottom, box coordinates seen from the front, row 0
// nearest the wall. The two patch cables keep their plugs, so they need M25.
export const PI_ROWS = [34, 80];
export const PI_GLANDS = [
  ['PI', 60, 0, 'M20', 'Pi power, USB-C'],
  ['GDN', 100, 0, 'M20', 'Cat6 to the garden box, field plug fitted inside'],
  ['FAC', 140, 0, 'M25', 'patch cable to the facade box'],
  ['AUD', 60, 1, 'M20', 'audio to the FM transmitter'],
  ['RTR', 100, 1, 'M25', 'patch cable to the home router'],
  ['DC', 140, 1, 'M20', 'switch power'],
];

export function piDrawing() {
  const S = 2.4,
    BW = 200,
    BH = 300,
    OX = (835 - BW * S) / 2,
    OY = 70;
  const k = drawing(835, 1250, 'Pi and switch box');
  const X = mm => OX + mm * S,
    Y = mm => OY + mm * S,
    P = [20, 20];
  const px = x => X(P[0] + x),
    py = y => Y(P[1] + y),
    pts = a => a.map(([x, y]) => [px(x), py(y)]);
  k.lengths = {};
  const W = (id, points, cls, sw, nets, label) => {
    let l = 0;
    for (let i = 1; i < points.length; i++)
      l += Math.abs(points[i][0] - points[i - 1][0]) + Math.abs(points[i][1] - points[i - 1][1]);
    k.lengths[id] = (k.lengths[id] || 0) + l;
    k.path(pts(points), { cls, sw, nets, label: `${id}: ${label}`, wire: id });
  };
  k.trace('lan', 'Network: the switch, the Pi, both controllers and the home router');
  k.trace('pipwr', 'Pi power: its USB-C supply in the power strip, lead in through gland PI');
  k.trace('swpwr', 'Switch power: its adapter in the power strip, lead in through gland DC');
  k.trace('audio', "Audio: the Pi's USB sound card to the FM transmitter");
  // Box and plate (drawn as 160 × 260 mm: measure the real one)
  k.rect(X(0), Y(0), BW * S, BH * S, { rx: 14, cls: 'shell' });
  k.rect(X(6), Y(6), (BW - 12) * S, (BH - 12) * S, { rx: 10, cls: 'shell-in' });
  k.rect(px(0), py(0), 160 * S, 260 * S, { cls: 'plate' });
  for (let g = 50; g < 160; g += 50) k.line(px(g), py(0), px(g), py(260), { cls: 'grid' });
  for (let g = 50; g < 260; g += 50) k.line(px(0), py(g), px(160), py(g), { cls: 'grid' });
  k.line(X(0), Y(-9), X(BW), Y(-9), { cls: 'dim' });
  k.text(X(BW / 2), Y(-12), '200 mm', { anchor: 'middle', size: 14, cls: 'tx muted' });
  k.line(X(-9), Y(0), X(-9), Y(BH), { cls: 'dim' });
  k.text(X(-13), Y(BH / 2), '300 mm', { anchor: 'middle', size: 14, cls: 'tx muted', rotate: -90 });
  // Switch at the top, ports facing down towards the Pi; its DC socket is on the back edge.
  const sw = { x: 30, y: 15, w: 100, h: 65 },
    sb = sw.y + sw.h;
  k.rect(px(sw.x), py(sw.y), sw.w * S, sw.h * S, { rx: 6, cls: 'blk net-blk', nets: ['lan'], label: '5-port switch' });
  k.text(px(sw.x + sw.w / 2), py(sw.y + 28), '5-port switch', {
    anchor: 'middle',
    size: 15,
    weight: 700,
    nets: ['lan'],
  });
  k.text(px(sw.x + sw.w / 2), py(sw.y + 38), 'size depends on the model', {
    anchor: 'middle',
    size: 11,
    cls: 'tx muted',
  });
  const SP = Array.from({ length: 5 }, (_, i) => sw.x + 12 + i * 15),
    USE = { 2: 'the Pi', 3: 'the garden box', 4: 'the home router', 5: 'the facade box' };
  SP.forEach((x, i) => {
    const u = USE[i + 1];
    k.rect(px(x - 5), py(sb - 10), 10 * S, 9 * S, {
      cls: u ? 'lan-sock' : 'port-free',
      nets: u ? ['lan'] : undefined,
      label: `Switch port ${i + 1}${u ? `, to ${u}` : ', free'}`,
    });
    k.text(px(x), py(sb - 12), i + 1, { anchor: 'middle', size: 10, cls: 'tx muted' });
  });
  const dcx = sw.x + sw.w - 10;
  k.rect(px(dcx - 4), py(sw.y - 1), 8 * S, 8 * S, {
    rx: 4,
    cls: 'lan-sock',
    nets: ['swpwr'],
    label: 'Switch DC power socket',
  });
  k.text(px(dcx - 6), py(sw.y + 6), 'DC', { anchor: 'end', size: 10, cls: 'tx muted' });
  // Pi 4 in its FLIRC case, its network and USB end facing the switch; the
  // USB-C power socket is on its left side, near the far end.
  const pi = { x: 20, y: 110, w: 66, h: 92 };
  k.rect(px(pi.x), py(pi.y), pi.w * S, pi.h * S, {
    rx: 8,
    cls: 'pi',
    hl: ['lan', 'audio', 'pipwr'],
    label: 'Pi 4 with Falcon Player, in the FLIRC case',
  });
  k.text(px(pi.x + pi.w / 2), py(pi.y + 48), 'Pi 4 · FPP', {
    anchor: 'middle',
    size: 16,
    weight: 700,
    cls: 'tx on-board',
  });
  k.text(px(pi.x + pi.w / 2), py(pi.y + 56), 'FLIRC case · 92 × 66', {
    anchor: 'middle',
    size: 11,
    cls: 'tx on-board-muted',
  });
  k.rect(px(pi.x - 3), py(pi.y + 70), 5 * S, 10 * S, {
    rx: 2,
    cls: 'lan-sock',
    nets: ['pipwr'],
    label: 'Pi USB-C power socket',
  });
  k.rect(px(49), py(pi.y - 3), 16 * S, 6 * S, { cls: 'lan-sock', nets: ['lan'], label: 'Pi network socket' });
  k.rect(px(24), py(pi.y - 22), 14 * S, 22 * S, {
    rx: 3,
    cls: 'sound',
    nets: ['audio'],
    label: 'USB sound card in a USB port',
  });
  k.text(px(31), py(pi.y - 10), 'USB', { anchor: 'middle', size: 9, cls: 'tx on-board' });
  // Glands, front view (GY): back-row leads run 4 mm left of the centre, front-row ones 4 mm right.
  const BK = Object.fromEntries(PI_GLANDS.map(([g, x, r]) => [g, x - P[0] + (r === 0 ? -4 : 4)])),
    GY = BH - P[1] - 3;
  W(
    'Pi LAN',
    [
      [57, pi.y - 3],
      [57, sb],
    ],
    'w-net',
    4,
    ['lan'],
    'Short patch cable, Pi to switch port 2',
  );
  W(
    'AUD',
    [
      [31, pi.y - 22],
      [31, 84],
      [6, 84],
      [6, 212],
      [BK.AUD, 212],
      [BK.AUD, GY],
    ],
    'w-audio',
    2.5,
    ['audio'],
    '3.5 mm audio lead from the USB sound card out to the FM transmitter',
  );
  W(
    'PI',
    [
      [BK.PI, GY],
      [BK.PI, 208],
      [13, 208],
      [13, pi.y + 75],
      [pi.x - 3, pi.y + 75],
    ],
    'w-thin',
    3,
    ['pipwr'],
    "USB-C lead from the Pi's power supply in the power strip",
  );
  // The network leads come up the gap right of the Pi, nested so none crosses another.
  W(
    'GDN',
    [
      [BK.GDN, GY],
      [BK.GDN, 214],
      [92, 214],
      [92, 98],
      [SP[2], 98],
      [SP[2], sb],
    ],
    'w-net',
    4,
    ['lan'],
    'Cat6 from the garden box, field plug fitted inside, into switch port 3',
  );
  W(
    'RTR',
    [
      [BK.RTR, GY],
      [BK.RTR, 218],
      [99, 218],
      [99, 92],
      [SP[3], 92],
      [SP[3], sb],
    ],
    'w-net',
    4,
    ['lan'],
    'Patch cable to the home router, from switch port 4',
  );
  W(
    'FAC',
    [
      [BK.FAC, GY],
      [BK.FAC, 222],
      [110, 222],
      [110, 86],
      [SP[4], 86],
      [SP[4], sb],
    ],
    'w-net',
    4,
    ['lan'],
    "Patch cable to the facade box's Baldrick, from switch port 5",
  );
  W(
    'DC',
    [
      [BK.DC, GY],
      [BK.DC, 226],
      [150, 226],
      [150, 6],
      [dcx, 6],
      [dcx, sw.y - 1],
    ],
    'w-thin',
    3,
    ['swpwr'],
    "DC lead from the switch's power adapter in the power strip",
  );
  // Box bottom from below
  const gyb = BH + 18,
    DEPTH = 160;
  k.text(X(0), Y(gyb) - 10, 'Box bottom from below: 6 glands', { size: 16, weight: 700 });
  k.rect(X(0), Y(gyb), BW * S, DEPTH * S, { rx: 10, cls: 'shell' });
  k.text(X(BW / 2), Y(gyb + DEPTH) - 10, 'door side', { anchor: 'middle', size: 13, cls: 'tx muted' });
  k.text(X(4), Y(gyb) + 18, 'wall side', { size: 13, cls: 'tx muted' });
  const NETS = {
    PI: ['pipwr', '#9aa5b1'],
    GDN: ['lan', '#4a9dff'],
    FAC: ['lan', '#4a9dff'],
    AUD: ['audio', '#9aa5b1'],
    RTR: ['lan', '#4a9dff'],
    DC: ['swpwr', '#9aa5b1'],
  };
  for (const [g, cx, r, size, what] of PI_GLANDS) {
    const [n, c] = NETS[g],
      o = { nets: [n], label: `Gland ${g} (${size}): ${what}` };
    k.circle(X(cx), Y(gyb + PI_ROWS[r]), (size === 'M25' ? 13.5 : 11) * S, { cls: 'gland', stroke: c, sw: 4, ...o });
    k.text(X(cx), Y(gyb + PI_ROWS[r]) + 5, g, { anchor: 'middle', size: 13, weight: 700, cls: 'tx on-board', ...o });
  }
  [
    ['w-net', 4, 'network'],
    ['w-thin', 3, 'low-voltage power lead from a plug-in supply'],
    ['w-audio', 2.5, 'audio, 3.5 mm'],
  ].forEach(([c, w, t]) => k.keyRow(c, w, t));
  k.about =
    'The switch at the top, the Pi under it with its network end facing the switch; both power supplies stay in the power strip.';
  k.note(
    'Fixing',
    "The FLIRC case has no screw holes: stick it to the plate with Velcro or Dual Lock, and the switch too if it has no wall-mount slots. Leave the Pi's SD card slot reachable.",
  );
  k.note(
    'Leads in',
    "The USB-C plug, the switch's DC plug, the audio plug and a bare Cat6 go through an M20 gland. A patch cable's RJ45 plug needs an M25: wrap the cable with tape where the seal grips so it clamps. Fit the garden Cat6's field plug once it is through.",
  );
  k.note(
    'Estimates to check',
    "The plate size (drawn 160 × 260 mm) and the switch's size and port side. How far the glands sit from the walls depends on the box's ribs: check inside before drilling.",
    'muted',
  );
  return k;
}
