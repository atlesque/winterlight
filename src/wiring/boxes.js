// The wiring page's "Inside the boxes" section: the facade board in the garage
// and the garden box, drawn to scale (src/wiring/drawings), with their parts,
// fuses and cut list, and the cable run between them. Drawn on 18 Dec 2026
// from the parts on hand; sizes marked "about" are estimates to check.

import { estimate, ALL, DEFAULTS, ZONES } from '../costs/estimate.js';
import { facadeDrawing } from './drawings/facade.js';
import { piDrawing } from './drawings/pibox.js';

// The facade's power injection runs from the cost model, nearest first. The
// 40 m of red and black 4 mm² (two wires a run) covers the nearest ones, as on
// the runbook; the rest go on the 22 m of H07RN-F 2 × 4 mm² (one cable a run).
const RED_BLACK_M = 40,
  RUBBER_M = 22;
const FULL = estimate(ALL, DEFAULTS);
const RUNS = FULL.groups
  .filter(g => g.zone === 'facade')
  .flatMap(g => g.injectRuns.map(r => ({ ...r, group: g.name })))
  .sort((a, b) => a.m - b.m);
const near = [];
{
  let used = 0;
  for (const r of RUNS) {
    if (used + 2 * r.m > RED_BLACK_M) break;
    near.push(r);
    used += 2 * r.m;
  }
}
const far = RUNS.slice(near.length);
export const INJECT = {
  near,
  far,
  nearM: near.reduce((t, r) => t + 2 * r.m, 0),
  farM: far.reduce((t, r) => t + r.m, 0),
  redBlack: RED_BLACK_M,
  rubber: RUBBER_M,
};

const R = 'red 4 mm²',
  B = 'black 4 mm²',
  P12 = '+12 V',
  Z = '0 V';
const w = (id, route, cable, volts, cut) => ({ id, route, cable, volts, cut });

export const BOXES = [
  {
    id: 'facade',
    name: 'Facade box in the garage',
    alt: 'Facade box drawn to scale with its door open, laid out like the garden box: two LRS-350-12 supplies lying flat across the top, an SD-6 fuse holder upright under each, the Baldrick 8 at the bottom with its ports facing the cable glands, and two stacked WAGO gel boxes for the mains joint in the bottom-left corner. Each injection leaves as a red and a black wire through its own gland. Below it, the box bottom seen from underneath, to scale, with 14 glands in three rows.',
    lead: "A second 400 × 300 × 170 mm box, the same size as the garden box, low on the garage's right-hand wall beside the garage door, with the facade controller (192.168.1.201), its two supplies and their fuses. Every cable comes out of the bottom through a gland, drops to the floor and runs the half metre to the door, where it goes out under the door's rubber flap. The Pi and the switch sit in their own small box beside it. Ordered 26 Dec, due 29 Dec. The plate is drawn as 250 × 350 mm, as in the garden box, so measure the real one and lay the parts out before drilling.",
    parts: [
      {
        part: 'Box, 400 × 300 × 170 mm, with mounting plate',
        size: '400 × 300 × 170',
        where: 'Garage wall beside the door, bottom about 30 cm off the floor',
      },
      { part: 'PSU A (LRS-350-12)', size: '215 × 115 × 30', where: 'Top left, terminals pointing down' },
      { part: 'PSU B (LRS-350-12)', size: '215 × 115 × 30', where: 'Top right, 14 mm from PSU A' },
      {
        part: 'SD-6 fuse holder, PSU A',
        size: 'about 38 × 92',
        where: 'Left, upright: feeds in on the left, outputs on the right towards the Baldrick',
      },
      {
        part: 'SD-6 fuse holder, PSU B',
        size: 'about 38 × 92',
        where: 'Right, upright: feeds in on the right, outputs on the left towards the Baldrick',
      },
      { part: 'Baldrick 8', size: '117 × 74', where: 'Bottom centre, pixel ports facing the glands' },
      {
        part: '2 WAGO gel boxes, stacked: L and N Wagos in one, the ⏚ Wago in the other',
        size: 'about 60 × 30',
        where: 'Bottom-left corner, under fuse holder A; the mains lead comes up into them from gland M',
      },
      {
        part: 'Wagos W+A, W−A, W−A2, W+B, W−B, W−B2',
        size: '221-413',
        where:
          "W+A and W+B beside the holders' outer sides, W−A and W−A2 between holder A and the Baldrick, W−B and W−B2 under holder B",
      },
    ],
    fuses:
      'F1 20 A to the Baldrick input for ports 1–4, F2 5 A injection windows, F3 5 A FM transmitter lead, F4 5 A injection upper strip. F5 10 A to the Baldrick input for ports 5–8, F6 7.5 A injection letter P, F7 7.5 A injection letter L, F8 5 A injection letter S. Nine Wago 221-413: L and N in one gel box, ⏚ in a second gel box on top (three do not fit in one), plus W+A, W−A, W−A2, W+B, W−B and W−B2.',
    regroup:
      'PSU A: port 1 upper strip, 2 lower strip, 3 windows, 4 peace sign, with the upper strip and windows injections and the FM lead. PSU B: port 5 letters, 6 circles, with the injections at letters P, L and S.',
    glands: `14 in the bottom, at a 32 mm pitch in three rows, the middle row staggered and the row ends left out, as on the garden box. Back row, left to right: mains M, data ports 1, 3 and 5, then LAN (an M25, so the patch cable goes through with its plug on). Middle row: FM lead, data ports 2, 4 and 6. Front row: injections upper strip, windows, letters P, L and S, each a red and a black wire (the upper strip and the S on H07RN-F 2 × 4 mm²). 13 × M20 and 1 × M25.`,
    glandsPdf: '/outputs/templates/facade-box-glands-a4.pdf',
    copper: '',
    wires: [],
  },
  {
    id: 'pi',
    name: 'Pi and switch box in the garage',
    alt: 'Pi and switch box drawn to scale with its door open: the 5-port switch at the top with its ports facing down, the Pi 4 in its FLIRC case under it with its network end facing the switch and the USB sound card in a USB port. The power, audio and network leads come up from six glands in the bottom. Below it, the box bottom from underneath with the glands in two rows.',
    lead: "An EYPINS IP67 box, 300 × 200 × 160 mm, on the wall beside the facade box, with the Pi 4 (Falcon Player) and the 5-port switch. Only low-voltage leads go in: the Pi's USB-C supply and the switch's adapter stay plugged into the power strip. Ordered 26 Dec, due 29 Dec. The plate is drawn as 160 × 260 mm, so measure the real one.",
    parts: [
      {
        part: 'EYPINS IP67 box with mounting plate',
        size: '300 × 200 × 160',
        where: 'Garage wall, beside the facade box',
      },
      {
        part: '5-port switch',
        size: 'depends on the model',
        where: 'Top, ports facing down, DC socket on the back edge',
      },
      {
        part: 'Pi 4 in the FLIRC case',
        size: '92 × 66',
        where: 'Under the switch, network and USB end facing up, USB-C on the left',
      },
      { part: 'USB sound card', size: 'about 14 × 22', where: "In the Pi's USB port next to the network socket" },
    ],
    fuses: 'None in this box: the Pi and the switch run from their own plug-in supplies in the power strip.',
    regroup: 'Switch port 2 the Pi, 3 the garden box, 4 the home router, 5 the facade box. Port 1 is free.',
    glands:
      "6 in the bottom, in two rows of three, 40 mm apart. Back row: Pi power (M20), Cat6 to the garden box (M20), patch cable to the facade box (M25). Front row: audio (M20), patch cable to the router (M25), switch power (M20). The Caianwin set's M20s and M25s or the glands that come with the box will do.",
    glandsPdf: '/outputs/templates/pi-box-glands-a4.pdf',
    copper:
      "No wire to cut: patch cables, the USB-C lead and the adapters' own leads as they come. Only the garden Cat6 gets a field plug inside.",
    wires: [],
  },
  {
    id: 'garden',
    name: 'Garden box',
    alt: 'Garden box drawn to scale with its door open: two LRS-350-12 supplies lying flat across the top, an SD-6 fuse holder upright under each, the Baldrick 8 at the bottom with its ports facing the cable glands, and two stacked WAGO gel boxes for the mains joint in the bottom-left corner. Below it, the box bottom as on the as-drilled template (box upside down, door towards you), to scale, with the 11 M20 glands named LAN, D1 to D5, I1 to I5 and M, and the sealed holes at the row ends.',
    lead: 'A Boxexpert Fleet, 300 × 400 × 170 mm outside, behind the front-left bush, with the garden controller (192.168.1.202). The supplies lie flat across the top, a fuse holder upright under each, and the Baldrick sits at the bottom facing the glands so the 50 cm pigtail tails reach it. The plate is drawn as 250 × 350 mm: measure the real one and lay the parts out before drilling.',
    parts: [
      { part: 'PSU A (LRS-350-12)', size: '215 × 115 × 30', where: 'Top left, terminals pointing down' },
      { part: 'PSU B (LRS-350-12)', size: '215 × 115 × 30', where: 'Top right, 14 mm from PSU A' },
      {
        part: 'SD-6 fuse holder, PSU A',
        size: 'about 38 × 92',
        where: 'Bottom left, upright: feeds in on the left, outputs on the right towards the Baldrick',
      },
      {
        part: 'SD-6 fuse holder, PSU B',
        size: 'about 38 × 92',
        where: 'Bottom right, upright: feeds in on the right, outputs on the left towards the Baldrick',
      },
      { part: 'Baldrick 8', size: '117 × 74', where: 'Bottom centre, pixel ports facing the glands' },
      {
        part: '2 WAGO gel boxes, stacked: L and N Wagos in one, the ⏚ Wago in the other',
        size: 'about 60 × 30',
        where: 'Bottom-left corner, under fuse holder A; the mains feed comes in from their side',
      },
    ],
    fuses:
      'F1 10 A, F2–F4 7.5 A, F5 20 A, F6 7.5 A, F7 5 A (tree strip 13 feeds only 130 pixels). Seven Wago 221-413: L and N in one gel box, ⏚ in a second gel box on top (three do not fit in one), plus W+A, W−A, W−A2 and W−B.',
    regroup:
      'PSU A: port 5 mini trees (600 pixels, 12 trees), with their injections. PSU B: ports 1 canes, 3 ground strip and 4 tree. Port 2 stays free.',
    glands:
      '11 × M20 as drilled, at a 32 mm pitch, named as on the A4 template and drawn the same way: box upside down, door towards you, so the mains side is on the right. Back row, left to right: LAN (network), D5, D4, D3, D1 (data ports 5, 4, 3, 1). Middle row: I4 (tree strip 7), I3, I2, I1 (mini trees 10, 7, 4). Front row: M (mains, in the hole drilled larger on 30 Dec), then I5 (tree strip 13). The row ends sat too close to the inner wall for a locknut: three are closed with printed push-in plugs and one pilot hole with silicone.',
    glandsPdf: '/outputs/templates/garden-box-glands-a4.pdf',
    copper:
      '2.1 m of red and 1.6 m of black 4 mm² and 60 cm of 3G1.5, measured along the drawn routes plus 8 cm of slack each. Cut, offer each wire up, then trim and fit the ferrule or spade.',
    wires: [
      w(
        'M1',
        'Mains feed from the garage → gel box Wagos',
        'H07RN-F 3G2.5: brown L, blue N, green/yellow ⏚',
        '230 V AC',
        '25 cm inside, 12 cm of sheath off',
      ),
      w('M2', 'Gel box → PSU A L, N, ⏚', 'H07RN-F 3G1.5, same colours', '230 V AC', '25 cm'),
      w('M3', 'Gel box → PSU B L, N, ⏚', 'H07RN-F 3G1.5, same colours', '230 V AC', '35 cm'),
      w('D1', 'PSU A +V → F1', R, P12, '20 cm'),
      w('D2', 'F1 → Baldrick input for ports 5–8, +', R, '+12 V, fused 10 A', '25 cm'),
      w('D3', 'PSU A −V → Baldrick input for ports 5–8, −', B, Z, '30 cm'),
      w('D4', 'PSU A +V → F2', R, P12, '25 cm'),
      w('D5', 'PSU A +V → Wago W+A', R, P12, '25 cm'),
      w('D6', 'W+A → F3', R, P12, '15 cm'),
      w('D7', 'W+A → F4', R, P12, '15 cm'),
      w('D8', 'PSU B +V → F5', R, P12, '20 cm'),
      w('D9', 'F5 → Baldrick input for ports 1–4, +', R, '+12 V, fused 20 A', '25 cm'),
      w('D10', 'PSU B −V → Baldrick input for ports 1–4, −', B, Z, '25 cm'),
      w('D11', 'PSU B +V → F6', R, P12, '20 cm'),
      w('D12', 'PSU B +V → F7', R, P12, '20 cm'),
      w('D13', 'PSU A −V ↔ PSU B −V (0 V tie)', B, Z, '25 cm'),
      w('D14', 'PSU A −V → Wago W−A', B, Z, '20 cm'),
      w('D15', 'PSU B −V → Wago W−B', B, Z, '20 cm'),
      w('D16', 'W−A → W−A2 (link for the third ground)', B, Z, '10 cm'),
      w(
        'I1–I3',
        'Injection tails for mini trees 4, 7, 10: + core → F2, F3, F4; ground core → W−A2, W−A2, W−A',
        'xConnect pigtail, 18 AWG',
        '+12 V and 0 V',
        '15–20 cm outside',
      ),
      w(
        'I4, I5',
        'Injection tails for tree strips 7, 13: + core → F6, F7; ground core → W−B',
        'xConnect pigtail, 18 AWG',
        '+12 V and 0 V',
        '15–20 cm outside',
      ),
      w(
        'P1, P3, P4, P5',
        'Data tails: G, D, + into the plugs of ports 1, 3, 4 and 5',
        'xConnect pigtail, 18 AWG',
        'data and +12 V from the port',
        '15–20 cm outside',
      ),
      w('LAN', 'Cat6 burial cable → Baldrick LAN', 'F/UTP Cat6, field plug fitted inside', 'network', '20 cm inside'),
    ],
  },
];

// The facade and Pi box wire tables, with cut lengths measured along the
// routes drawn in src/wiring/drawings (mm), plus 8 cm of slack, rounded up to 5 cm.
const cm = mm => Math.ceil((mm + 80) / 50) * 5,
  cut = mm => `${cm(mm)} cm`;
{
  const L = facadeDrawing().lengths,
    box = BOXES.find(b => b.id === 'facade');
  const runOf = re => RUNS.find(r => re.test(r.prop)),
    isNear = r => near.includes(r);
  const inj = (id, re, f, wago, what) => {
    const r = runOf(re),
      inside = cm(Math.max(L[`${id}+`], L[`${id}−`]));
    return w(
      id,
      `+ from ${f} and 0 V from ${wago} → gland ${id} → down to the floor and out under the garage door to the T-splitter at ${what}`,
      isNear(r) ? 'red and black 4 mm², one of each' : 'H07RN-F 2 × 4 mm²: brown +12 V, blue 0 V',
      '+12 V and 0 V',
      `${r.m} m run, of which about ${inside} cm inside the box`,
    );
  };
  box.wires = [
    w(
      'M1',
      'Power strip → gland M → gel box Wagos',
      'H07RN-F 3G1.5 with a Keraf plug: brown L, blue N, green/yellow ⏚',
      '230 V AC',
      'about 1.5 m: measure from the power strip; 12 cm of sheath off inside',
    ),
    w('M2', 'Gel box → PSU A L, N, ⏚', 'H07RN-F 3G1.5, same colours', '230 V AC', cut(L.M2)),
    w('M3', 'Gel box → PSU B L, N, ⏚', 'H07RN-F 3G1.5, same colours', '230 V AC', cut(L.M3)),
    w('D1', 'PSU A +V → F1', R, P12, cut(L.D1)),
    w('D2', 'F1 → Baldrick input for ports 1–4, +', R, '+12 V, fused 20 A', cut(L.D2)),
    w('D3', 'PSU A −V → Baldrick input for ports 1–4, −', B, Z, cut(L.D3)),
    w('D4', 'PSU A +V → F2', R, P12, cut(L.D4)),
    w('D5', 'PSU A +V → Wago W+A', R, P12, cut(L.D5)),
    w('D6', 'W+A → F3', R, P12, cut(L.D6)),
    w('D7', 'W+A → F4', R, P12, cut(L.D7)),
    w('D8', 'PSU B +V → F5', R, P12, cut(L.D8)),
    w('D9', 'F5 → Baldrick input for ports 5–8, +', R, '+12 V, fused 10 A', cut(L.D9)),
    w('D19', 'PSU B −V → Baldrick input for ports 5–8, −', B, Z, cut(L.D19)),
    w('D10', 'PSU B +V → F6', R, P12, cut(L.D10)),
    w('D11', 'PSU B +V → Wago W+B', R, P12, cut(L.D11)),
    w('D12', 'W+B → F7', R, P12, cut(L.D12)),
    w('D18', 'W+B → F8', R, P12, cut(L.D18)),
    w('D13', 'PSU A −V ↔ PSU B −V (0 V tie)', B, Z, cut(L.D13)),
    w('D14', 'PSU A −V → Wago W−A', B, Z, cut(L.D14)),
    w('D16', 'W−A → W−A2 (link for the windows and FM returns)', B, Z, cut(L.D16)),
    w('D15', 'PSU B −V → Wago W−B', B, Z, cut(L.D15)),
    w('D17', 'W−B → W−B2 (link for the returns of letters L and S)', B, Z, cut(L.D17)),
    inj('IU', /^Upper/, 'F4', 'W−A', 'the upper strip'),
    inj('IW', /^Window/, 'F2', 'W−A2', 'the windows'),
    inj('IP', /· P$/, 'F6', 'W−B', 'letter P'),
    inj('IL', /· L$/, 'F7', 'W−B2', 'letter L'),
    inj('IS', /· S$/, 'F8', 'W−B2', 'letter S'),
    w(
      'FM',
      '+ from F3 and 0 V from W−A2 → gland FM → 12 V socket lead to the transmitter',
      "the socket lead's own cable",
      '+12 V, fused 5 A',
      'as it comes',
    ),
    w(
      'P1–P6',
      'Data tails: G, D, + into the plugs of ports 1–6 → glands D-1 to D-6 → xConnect extensions outside',
      'xConnect pigtail, 18 AWG',
      'data and +12 V from the port',
      `pigtail as is: ${Math.max(...[1, 2, 3, 4, 5, 6].map(p => cm(L[`P${p}`])))} cm at most inside`,
    ),
    w(
      'LAN',
      'Switch port 5 in the Pi box → gland LAN → Baldrick LAN',
      'patch cable, plug on, through the M25',
      'network',
      '1 m patch cable',
    ),
  ];
  const sum = ids => ids.reduce((t, id) => t + cm(L[id]), 0) / 100;
  box.copper = `${sum(['D1', 'D2', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10', 'D11', 'D12', 'D18']).toFixed(1)} m of red and ${sum(['D3', 'D13', 'D14', 'D15', 'D16', 'D17', 'D19']).toFixed(1)} m of black 4 mm² and ${((cm(L.M2) + cm(L.M3)) / 100 + 1.5).toFixed(1)} m of 3G1.5, measured along the drawn routes plus 8 cm of slack each, on top of the injection runs. Cut, offer each wire up, then trim and fit the ferrule or spade.`;
}
{
  const L = piDrawing().lengths,
    box = BOXES.find(b => b.id === 'pi');
  box.wires = [
    w(
      'PI',
      "Pi's USB-C supply in the power strip → gland PI → Pi USB-C",
      "the supply's own lead",
      '5 V DC',
      'as it comes',
    ),
    w(
      'DC',
      'Switch adapter in the power strip → gland DC → switch DC socket',
      "the adapter's own lead",
      'low-voltage DC',
      'as it comes',
    ),
    w('Pi LAN', 'Pi → switch port 2', 'short patch cable', 'network', '25 cm or more'),
    w(
      'GDN',
      'Cat6 from the garden box → gland GDN → field plug → switch port 3',
      'F/UTP Cat6 burial cable',
      'network',
      `${cut(L.GDN)} inside`,
    ),
    w(
      'RTR',
      'Switch port 4 → gland RTR → home router',
      'patch cable, plug on, through the M25',
      'network',
      'long enough to reach the router',
    ),
    w(
      'FAC',
      'Switch port 5 → gland FAC → facade box gland LAN → Baldrick LAN',
      'patch cable, plug on, through an M25 at each end',
      'network',
      '1 m patch cable',
    ),
    w(
      'AUD',
      "USB sound card → gland AUD → FM transmitter's 3.5 mm input",
      '3.5 mm audio lead',
      'line audio',
      'long enough to reach the transmitter',
    ),
  ];
}

// The two cables from the garage to the garden box, from the 3D model.
export const RUN = [
  { stretch: 'Power strip down to the floor and along it to the garage door, inside', m: ZONES.facade.indoor },
  { stretch: "Out under the garage door's rubber flap to the foot of the pier", m: 0.2 },
  { stretch: 'Up the pier from the ground to 2.55 m', m: 2.5 },
  { stretch: 'Across, over the front door', m: 2.7 },
  { stretch: 'Down beside the door to the ground', m: 2.5 },
  { stretch: 'Along the ground to the box behind the front-left bush', m: 2.2 },
  { stretch: 'Up into the box bottom', m: 0.3 },
];
export const RUN_SLACK = 0.7;

export const ENDS =
  "Ferrules on every end that goes under a screw. Yellow 6.3 mm female spades (4–6 mm²) on the 4 mm² wires at the fuse holders, red ones (0.5–1.5 mm²) on the 18 AWG tail cores. On injection tails the data core isn't used: cut it back and cover it with heat shrink.";
