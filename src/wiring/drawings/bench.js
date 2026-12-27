// The bench: one LRS-350-12, one Baldrick 8 and eight test leads (bench.html).
import { drawing } from './kit.js';

export function benchDrawing() {
  const k = drawing(1600, 1000, 'Bench wiring');
  const PORTS = [1, 2, 3, 4, 5, 6, 7, 8];
  const bank = p => (p <= 4 ? 'f1' : 'f2');
  k.trace('mains', '230 V: socket, RCD, power strip and the supply lead');
  k.trace('f1', "+12 V through F1 to the Baldrick's left input, which powers ports 1–4");
  k.trace('f2', "+12 V through F2 to the Baldrick's right input, which powers ports 5–8");
  k.trace('lan', 'Network: Baldrick, switch, Pi 4 and router');
  for (const p of PORTS)
    k.trace(
      `p${p}`,
      `Port ${p}: test lead T${p} and its chain, powered through ${p <= 4 ? 'F1 and the left input' : 'F2 and the right input'}`,
    );
  const M = { nets: ['mains'], label: 'Mains' };
  // Mains column
  const box = (x, y, w, h, title, sub, o) => {
    k.rect(x, y, w, h, { rx: 8, cls: 'blk mains-blk', ...o });
    k.text(x + w / 2, y + 28, title, { anchor: 'middle', size: 15, weight: 700, ...o });
    sub.forEach((s, i) => k.text(x + w / 2, y + 48 + i * 19, s, { anchor: 'middle', size: 14, cls: 'tx muted', ...o }));
  };
  box(40, 70, 150, 70, 'Garage socket', ['230 V'], { ...M, label: 'Garage socket, 230 V' });
  box(40, 180, 150, 80, 'Plug-in RCD', ['30 mA, press TEST', 'first'], { ...M, label: 'Plug-in 30 mA RCD' });
  box(40, 300, 150, 70, 'Power strip', ['with switch'], { ...M, label: 'Power strip' });
  k.path(
    [
      [115, 140],
      [115, 178],
    ],
    { cls: 'w-arrow', ...M },
  );
  k.path(
    [
      [115, 260],
      [115, 298],
    ],
    { cls: 'w-arrow', ...M },
  );
  k.path(
    [
      [190, 335],
      [250, 335],
      [250, 287],
      [300, 287],
    ],
    { cls: 'w-mains', sw: 7, ...M, label: 'Supply lead: 1.5 m H07RN-F 3G1.5 with a Keraf plug' },
  );
  k.text(196, 365, 'Keraf plug +', { size: 13, cls: 'tx muted' });
  k.text(196, 382, '1.5 m H07RN-F', { size: 13, cls: 'tx muted' });
  k.text(196, 399, '3G1.5, ferrules', { size: 13, cls: 'tx muted' });
  // PSU
  k.rect(300, 190, 330, 345, { rx: 10, cls: 'psu', hl: ['mains', 'f1', 'f2'], label: 'Mean Well LRS-350-12' });
  k.text(465, 360, 'Mean Well LRS-350-12', { anchor: 'middle', size: 20, weight: 700 });
  k.text(465, 382, '12 V, 29 A. Input switch on 230 V!', { anchor: 'middle', size: 14, weight: 700, cls: 'tx warn' });
  const T = ['L', 'N', '⏚', '−V', '−V', '−V', '+V', '+V', '+V'],
    TC = ['term-ac', 'term-ac', 'term-pe', 'term-neg', 'term-neg', 'term-neg', 'term-pos', 'term-pos', 'term-pos'];
  const tNets = [['mains'], ['mains'], ['mains'], ['f1'], ['f2'], [], ['f1'], ['f2'], []];
  T.forEach((t, i) => {
    const x = 320 + i * 32;
    k.rect(x, 210, i === 8 ? 34 : 32, 40, { cls: `term ${TC[i]}`, nets: tNets[i], label: `Supply terminal ${t}` });
    k.text(x + 16, 235, t, { anchor: 'middle', size: 14, nets: tNets[i] });
  });
  k.path(
    [
      [300, 277],
      [336, 277],
      [336, 250],
    ],
    { cls: 'w-brown', sw: 4, ...M },
  );
  k.path(
    [
      [300, 287],
      [368, 287],
      [368, 250],
    ],
    { cls: 'w-blue', sw: 4, ...M },
  );
  k.path(
    [
      [300, 297],
      [400, 297],
      [400, 250],
    ],
    { cls: 'w-pe', sw: 4, ...M },
  );
  k.text(318, 418, 'brown → L', { size: 13 });
  k.text(318, 436, 'blue → N', { size: 13 });
  k.text(318, 454, 'green/yellow → ⏚ (always)', { size: 13 });
  k.text(318, 480, 'Close the terminal cover.', { size: 13, cls: 'tx muted' });
  k.text(318, 498, 'Meter on +V/−V: 12.0–12.3 V', { size: 13, cls: 'tx muted' });
  k.text(318, 516, '(V.ADJ pot) before the Baldrick.', { size: 13, cls: 'tx muted' });
  // DC
  const F1 = { nets: ['f1'], hl: ['f1', 'p1', 'p2', 'p3', 'p4'] },
    F2 = { nets: ['f2'], hl: ['f2', 'p5', 'p6', 'p7', 'p8'] };
  k.path(
    [
      [528, 210],
      [528, 160],
      [700, 160],
    ],
    { cls: 'w-pos', sw: 5, ...F1, label: '+V to fuse F1, red 4 mm²', wire: '+F1' },
  );
  k.path(
    [
      [560, 210],
      [560, 180],
      [700, 180],
    ],
    { cls: 'w-pos', sw: 5, ...F2, label: '+V to fuse F2, red 4 mm²' },
  );
  k.path(
    [
      [432, 210],
      [432, 90],
      [1018, 90],
      [1018, 172],
    ],
    { cls: 'w-neg', sw: 5, ...F1, label: '−V to the left input, black 4 mm²' },
  );
  k.path(
    [
      [464, 210],
      [464, 110],
      [990, 110],
      [990, 502],
      [1005, 502],
    ],
    { cls: 'w-neg', sw: 5, ...F2, label: '−V to the right input, black 4 mm²' },
  );
  k.rect(700, 135, 170, 70, { rx: 8, cls: 'holder', hl: ['f1', 'f2'], label: 'ESKA SD-6 fuse holder' });
  k.text(785, 130, 'ESKA SD-6 fuse holder', { anchor: 'middle', size: 14, weight: 700 });
  k.rect(745, 148, 80, 18, { cls: 'fuse', ...F1, label: 'Fuse F1, 20 A' });
  k.text(785, 162, 'F1 20 A', { anchor: 'middle', size: 12, cls: 'tx on-fuse', ...F1 });
  k.rect(745, 172, 80, 18, { cls: 'fuse', ...F2, label: 'Fuse F2, 20 A' });
  k.text(785, 186, 'F2 20 A', { anchor: 'middle', size: 12, cls: 'tx on-fuse', ...F2 });
  k.text(785, 225, '6.3 mm spade crimps', { anchor: 'middle', size: 12, cls: 'tx muted' });
  k.path(
    [
      [870, 157],
      [1042, 157],
      [1042, 172],
    ],
    { cls: 'w-pos', sw: 5, ...F1, label: 'F1 to the left input +, red 4 mm²' },
  );
  k.path(
    [
      [870, 181],
      [960, 181],
      [960, 540],
      [1042, 540],
      [1042, 519],
    ],
    { cls: 'w-pos', sw: 5, ...F2, label: 'F2 to the right input +, red 4 mm²' },
  );
  k.text(640, 75, '4 mm² red and black, about 1 m each, ferrules on every end', { size: 13 });
  // Baldrick
  k.rect(1000, 170, 230, 420, {
    rx: 10,
    cls: 'baldrick',
    hl: ['f1', 'f2', 'lan', ...PORTS.map(p => `p${p}`)],
    label: 'Baldrick 8',
  });
  k.text(1115, 240, 'Baldrick 8', { anchor: 'middle', size: 20, weight: 700, cls: 'tx on-board' });
  k.rect(1005, 172, 50, 34, { cls: 'jack', ...F1, label: 'Left power input, ports 1–4' });
  k.text(1018, 194, '−', { anchor: 'middle', size: 13, cls: 'tx on-board' });
  k.text(1042, 194, '+', { anchor: 'middle', size: 13, cls: 'tx on-board' });
  k.text(1120, 194, 'Left power in', { anchor: 'middle', size: 13, cls: 'tx on-board', ...F1 });
  k.text(1120, 212, 'feeds ports 1–4', { anchor: 'middle', size: 12, cls: 'tx on-board-muted', ...F1 });
  k.rect(1005, 485, 50, 34, { cls: 'jack', ...F2, label: 'Right power input, ports 5–8' });
  k.text(1018, 507, '−', { anchor: 'middle', size: 13, cls: 'tx on-board' });
  k.text(1042, 507, '+', { anchor: 'middle', size: 13, cls: 'tx on-board' });
  k.text(1125, 507, 'Right power in', { anchor: 'middle', size: 13, cls: 'tx on-board', ...F2 });
  k.text(1125, 525, 'feeds ports 5–8', { anchor: 'middle', size: 12, cls: 'tx on-board-muted', ...F2 });
  k.text(1115, 270, "Match − and + to the board's", { anchor: 'middle', size: 12, cls: 'tx on-board-muted' });
  k.text(1115, 286, 'print, not to this sketch', { anchor: 'middle', size: 12, cls: 'tx on-board-muted' });
  k.text(1115, 335, 'Each port has its own 7.5 A fuse:', { anchor: 'middle', size: 12, cls: 'tx on-board-muted' });
  k.text(1115, 351, "pull it to swap that port's string", { anchor: 'middle', size: 12, cls: 'tx on-board-muted' });
  const L = { nets: ['lan'] };
  k.rect(1035, 552, 40, 28, { cls: 'lan-sock', ...L, label: 'Baldrick LAN socket' });
  k.text(1090, 572, 'LAN', { size: 12, cls: 'tx on-board', ...L });
  k.path(
    [
      [1055, 580],
      [1055, 700],
    ],
    { cls: 'w-net', sw: 5, ...L, label: 'Patch cable' },
  );
  // Ports and chains
  k.text(1240, 68, 'Ports: G · D · + (Phoenix plugs)', { size: 15, weight: 700 });
  k.text(1240, 88, "Each with a pigtail test lead, its socket mating the string's input", {
    size: 12,
    cls: 'tx muted',
  });
  PORTS.forEach((p, i) => {
    const y = 115 + i * 62,
      o = { nets: [`p${p}`], hl: [`p${p}`, bank(p)] };
    k.rect(1230, y - 14, 56, 28, { cls: 'port', ...o, label: `Port ${p}` });
    k.text(1258, y + 5, `P${p}`, { anchor: 'middle', size: 13, ...o });
    k.path(
      [
        [1286, y],
        [1330, y],
      ],
      { cls: 'w-data', sw: 4, ...o, label: `Test lead T${p}` },
    );
    k.circle(1332, y, 6, { cls: 'plug', ...o });
    k.text(1290, y - 10, `T${p}`, { size: 10, cls: 'tx muted' });
    [
      ['carried', 'carried'],
      ['new', 'new'],
      ['new', 'new'],
    ].forEach(([lab, c], j) => {
      const x = 1340 + j * 80;
      k.rect(x, y - 14, 66, 28, {
        rx: 5,
        cls: `chain ${c}`,
        ...o,
        label: j ? `String under test on port ${p}` : `String carried over on port ${p}`,
      });
      k.text(x + 33, y + 5, lab, { anchor: 'middle', size: 12, ...o, cls: 'tx on-chain' });
      if (j < 2)
        k.path(
          [
            [x + 66, y],
            [x + 80, y],
          ],
          { cls: 'w-data', sw: 4, ...o },
        );
    });
    k.text(1576, y + 5, 'end', { size: 11, cls: 'tx muted' });
  });
  k.path(
    [
      [1225, 105],
      [1218, 105],
      [1218, 310],
      [1225, 310],
    ],
    { cls: 'bracket', ...F1, hl: ['f1', 'p1', 'p2', 'p3', 'p4'], label: 'Ports 1–4, left input' },
  );
  k.path(
    [
      [1225, 353],
      [1218, 353],
      [1218, 558],
      [1225, 558],
    ],
    { cls: 'bracket', ...F2, hl: ['f2', 'p5', 'p6', 'p7', 'p8'], label: 'Ports 5–8, right input' },
  );
  [
    'Round 1 has no carried string. From round 2 on, the',
    'last string of each chain moves to the front of the next',
    "round, so every string's output is checked too.",
  ].forEach((t, i) => k.text(1240, 600 + i * 18, t, { size: 13 }));
  k.text(1240, 660, 'Test at 50% for red, green, blue; 25% for white.', { size: 13 });
  // Network
  const net = (x, title, sub, label) => {
    k.rect(x, 700, x === 980 ? 160 : 200, 70, { rx: 8, cls: 'blk net-blk', ...L, label });
    k.text(x + (x === 980 ? 80 : 100), 730, title, { anchor: 'middle', size: 16, weight: 700, ...L });
    k.text(x + (x === 980 ? 80 : 100), 751, sub, { anchor: 'middle', size: 13, cls: 'tx muted', ...L });
  };
  net(700, 'Pi 4 · Falcon Player', 'already running, fpp.local', 'Pi 4 with Falcon Player');
  net(980, 'Network switch', 'patch cables', 'Network switch');
  net(1220, 'Home router', 'laptop or phone on Wi-Fi', 'Home router');
  k.path(
    [
      [900, 735],
      [980, 735],
    ],
    { cls: 'w-net', sw: 5, ...L },
  );
  k.path(
    [
      [1140, 735],
      [1220, 735],
    ],
    { cls: 'w-net', sw: 5, ...L },
  );
  k.text(
    700,
    800,
    'Baldrick starts on DHCP: open http://baldrickboard.local, then set static 192.168.1.201 (second board: .202).',
    { size: 13 },
  );
  k.text(700, 820, 'Pi 4 and the switch plug into the same power strip, behind the RCD.', { size: 13 });
  // Legend
  k.rect(40, 840, 600, 130, { rx: 8, cls: 'legend' });
  const lg = [
    [60, 870, 'w-mains', 6, '230 V mains (plug out while wiring)'],
    [60, 900, 'w-pos', 5, '+12 V, 4 mm², fused'],
    [60, 930, 'w-neg', 5, '0 V (−V), 4 mm²'],
    [350, 870, 'w-net', 5, 'Ethernet'],
    [350, 900, 'w-data', 4, 'xConnect 3-core: +, data, ground'],
  ];
  lg.forEach(([x, y, c, w, t]) => {
    k.path(
      [
        [x, y],
        [x + 50, y],
      ],
      { cls: c, sw: w },
    );
    k.text(x + 60, y + 5, t, { size: 14 });
  });
  k.rect(350, 920, 40, 18, { cls: 'chain carried' });
  k.text(410, 935, 'string already passed (carried over)', { size: 14 });
  k.rect(60, 945, 40, 18, { cls: 'chain new' });
  k.text(120, 960, 'string under test', { size: 14 });
  return k;
}
