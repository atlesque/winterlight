// The original filmed house, described once in the coordinates of a reference
// still (1295 × 604 px, the all-on final frame). Both the 3D model and the
// video detector (tools/original/detect.py) are derived from these channels,
// so a prop that moves here moves in both.
//
// The reference still is a 2× crop of the video: video960 = ref × 0.5 + (163, 64)
// on a 960 × 540 frame. Checked against the wreath, lettering, cane and tree
// sample points already used by outputs/source-mapping.json.
export const REFERENCE = {
  width: 1295,
  height: 604,
  toVideo960: { scale: 0.5, offset: [163, 64] },
  video: { width: 960, height: 540 },
};
// Facade metres: about 62 px per metre at the house front, origin at the
// front door's ground line.
export const PX_PER_M = 62,
  ORIGIN = [505, 450];
export const toMeters = (x, y) => [(x - ORIGIN[0]) / PX_PER_M, (ORIGIN[1] - y) / PX_PER_M];

// Multicolour strips carry alternating yellow and blue bulbs, so a channel can
// be off, yellow, blue or both. Single-colour props are simply on or off.
export const MULTI = { 1: 'yellow', 2: 'blue', 3: 'both' };
export const COLORS = { yellow: '#ffc860', blue: '#3d6bff', red: '#ff2a1e', green: '#27e06a', warm: '#ffd690' };
// The three house strips (upper floor, lower floor, ground) carry twice the bulbs
// of other props, and bigger ones, so on average they glow brighter than the
// decorations on both houses. Detected levels still scale them, so fades show.
export const HOUSE_STRIPS = new Set(['upper', 'lower', 'fence']);

export const PROPS = [
  { id: 'upper', name: 'Upper floor strip', addressing: 'one channel' },
  { id: 'lower', name: 'Lower floor strip', addressing: 'one channel' },
  { id: 'windows', name: 'Window strips', addressing: 'one group' },
  { id: 'letters', name: 'HAPPY HOLIDAYS letters', addressing: 'per letter' },
  { id: 'wreaths', name: 'Christmas circles', addressing: 'per circle' },
  { id: 'canes', name: 'Candy canes', addressing: 'per cane' },
  { id: 'minitrees', name: 'Mini trees', addressing: 'per tree' },
  { id: 'fence', name: 'Ground strip (30 cm)', addressing: 'one channel' },
  { id: 'peace', name: 'Peace sign', addressing: 'one channel' },
  { id: 'tree', name: 'Wireframe tree', addressing: 'per vertical strip + star' },
];

const LETTERS = 'HAPPY HOLIDAYS',
  LETTER_COLORS = ['red', 'green', 'yellow'];
const CANES = [412, 428, 468, 488, 510, 526, 548, 600];
// Eleven trees about 24 px apart in front of the right ground-floor window,
// placed from frames where alternate trees are lit (0:19.9) and all are (0:29.4).
const MINITREES = [617, 653, 677, 701, 725, 749, 773, 797, 821, 845, 880];
// Measured on a frame with every tree strip lit (frame 4,423 at 2:27.5): the star's
// centre sits about 29 px above the point the strips meet, with a small gap
// between its lower points and the first strip bulbs.
export const TREE = {
  apex: [983, 142],
  base: [992, 452],
  halfWidth: 105,
  star: [981, 113],
  starRadius: 21,
  strips: 16,
  depth: 1.5,
};

function build() {
  const list = [];
  // Spill floors as fractions between a channel's off and brightest levels:
  // below its floor a channel counts as off. The letters catch icicle spill up
  // to ~0.46. The floor strips keep fades down to 10%.
  // The mini trees stand closer together than their own glow is wide, so each is
  // watched along its centre line by mean brightness: a dark tree between two
  // lit ones reads about a third of lit, so its floor sits above that.
  // Canes and circles glow 15–20% when a neighbour flashes; their real fades
  // decay through 40% to off within a frame or two, so little is lost.
  // The wireframe tree's strips and star never fade: they are on or off, so they
  // are stored at full level. A strip's usual on level is about half the brightest
  // frames (2:27, when the camera saturates), hence its lower cut.
  const FLOORS = {
    strip: { floor: 0.1 },
    letter: { floor: 0.5 },
    minitree: { floor: 0.45, stat: 'mean' },
    cane: { floor: 0.25 },
    wreath: { floor: 0.25 },
    peace: { floor: 0.3 },
    treeStrip: { floor: 0.2, onOff: true, stat: 'mean', group: 'tree', ratio: 0.6 },
    star: { floor: 0.5, onOff: true },
  };
  const add = (prop, id, name, kind, palette, roi, model = {}) =>
    list.push({ id, prop, name, kind, palette, roi, model, detect: FLOORS[kind] || { floor: 0.2 } });
  // Each floor has bulbs along its edges and icicle lights hanging below them;
  // the icicles carry most of the colour (all blue at 1:48), so the regions
  // also cover a band about 20 px under each icicled eave.
  const below = (lines, dy) => lines.map(line => line.map(([x, y]) => [x, y + dy]));
  const UPPER = [
    [
      [128, 150],
      [245, 72],
      [385, 128],
    ],
    [
      [385, 128],
      [655, 128],
    ],
    [
      [655, 125],
      [790, 52],
      [925, 122],
    ],
    [
      [250, 66],
      [785, 55],
    ],
  ];
  const LOWER = [
    [
      [85, 265],
      [690, 265],
    ],
    [
      [150, 232],
      [690, 232],
    ],
    [
      [690, 272],
      [905, 272],
    ],
  ];
  add(
    'upper',
    'upper',
    'Upper floor strip',
    'strip',
    'multi',
    { lines: [...UPPER, ...below(UPPER.slice(0, 3), 20)], width: 12 },
    { lines: UPPER, icicles: [1, 1, 1, 0], lineZ: [-0.9, -0.9, -0.9, -5.4] },
  );
  add(
    'lower',
    'lower',
    'Lower floor strip',
    'strip',
    'multi',
    { lines: [...LOWER, ...below(LOWER.slice(0, 1), 22)], width: 12 },
    { lines: LOWER, icicles: [1, 0, 1], lineZ: [0.15, -0.95, 0.15] },
  );
  add(
    'windows',
    'windows',
    'Window strips',
    'strip',
    'multi',
    {
      lines: [
        [
          [157, 185],
          [157, 228],
        ],
        [
          [358, 185],
          [358, 228],
        ],
        [
          [686, 180],
          [686, 240],
        ],
        [
          [893, 180],
          [893, 240],
        ],
        [
          [95, 320],
          [95, 430],
        ],
        [
          [462, 320],
          [462, 390],
        ],
        [
          [680, 320],
          [680, 380],
        ],
        [
          [905, 320],
          [905, 430],
        ],
      ],
      width: 8,
    },
    {
      lineZ: [-0.9, -0.9, -0.9, -0.9, 0.15, 0.15, 0.15, 0.15],
      lines: [
        [
          [157, 150],
          [157, 240],
        ],
        [
          [358, 132],
          [358, 240],
        ],
        [
          [686, 150],
          [686, 250],
        ],
        [
          [893, 135],
          [893, 250],
        ],
        [
          [95, 275],
          [95, 440],
        ],
        [
          [462, 300],
          [462, 392],
        ],
        [
          [680, 285],
          [680, 382],
        ],
        [
          [905, 282],
          [905, 440],
        ],
      ],
    },
  );
  // Whole-house flashes lift the window regions to ~20% though no window strip is lit.
  list.at(-1).detect = { floor: 0.25 };
  // Letters hang under the middle eave; 13 letters plus one gap across 405–650 px.
  const slot = (650 - 405) / LETTERS.length;
  let n = 0;
  [...LETTERS].forEach((ch, i) => {
    if (ch === ' ') return;
    const x = 405 + slot * (i + 0.5);
    n++;
    add(
      'letters',
      `letter-${String(n).padStart(2, '0')}`,
      `Letter ${n} · ${ch}`,
      'letter',
      LETTER_COLORS[(n - 1) % 3],
      { box: [x - slot * 0.42, 186, x + slot * 0.42, 216] },
      { char: ch, x, y: 201, w: slot * 0.84, h: 30 },
    );
  });
  add(
    'wreaths',
    'wreath-left',
    'Left circle',
    'wreath',
    'green',
    { ring: [260, 183, 30], width: 10 },
    { bow: [260, 215] },
  );
  add(
    'wreaths',
    'wreath-right',
    'Right circle',
    'wreath',
    'green',
    { ring: [791, 167, 30], width: 10 },
    { bow: [791, 199] },
  );
  CANES.forEach((x, i) => {
    const hook = i % 2 ? -1 : 1;
    add(
      'canes',
      `cane-${i + 1}`,
      `Candy cane ${i + 1}`,
      'cane',
      'red',
      {
        lines: [
          [
            [x, 450],
            [x, 412],
            [x + hook * 5, 404],
            [x + hook * 10, 410],
          ],
        ],
        width: 6,
      },
      { x, hook, z: 2.6, height: 0.75 },
    );
  });
  MINITREES.forEach((x, i) =>
    add(
      'minitrees',
      `minitree-${i + 1}`,
      `Mini tree ${i + 1}`,
      'minitree',
      'red',
      {
        lines: [
          [
            [x, 392],
            [x, 456],
          ],
        ],
        width: 6,
      },
      { x, z: 3.1, height: 0.8, radius: 0.22 },
    ),
  );
  add(
    'fence',
    'fence',
    'Ground strip',
    'strip',
    'multi',
    {
      lines: [
        [
          [314, 445],
          [397, 425],
        ],
        [
          [320, 478],
          [450, 478],
        ],
        [
          [1107, 445],
          [1247, 462],
        ],
      ],
      width: 16,
    },
    {
      path3d: [
        [-3, 0.4, 0.6],
        [-3, 0.4, 4.6],
        [12, 0.4, 4.6],
        [12, 0.4, 1],
      ],
    },
  );
  // The ground strip sits in snow lit by the icicles and the mini trees, so it is
  // watched only away from the trees and its floor is higher.
  list.at(-1).detect = { floor: 0.45 };
  // The mini-tree tops reach into the lower half of the peace sign, so only its
  // upper arc and stroke are watched; the model still draws the whole sign.
  const PEACE = [788, 368, 36],
    arc = [];
  for (let k = 0; k <= 12; k++) {
    const a = Math.PI * (1.1 + (0.8 * k) / 12);
    arc.push([PEACE[0] + Math.cos(a) * PEACE[2], PEACE[1] + Math.sin(a) * PEACE[2]]);
  }
  add(
    'peace',
    'peace',
    'Peace sign',
    'peace',
    'yellow',
    {
      lines: [
        arc,
        [
          [788, 334],
          [788, 360],
        ],
      ],
      width: 7,
    },
    {
      z: 0.7,
      ring: PEACE,
      lines: [
        [
          [788, 332],
          [788, 404],
        ],
        [
          [788, 368],
          [763, 393],
        ],
        [
          [788, 368],
          [813, 393],
        ],
      ],
    },
  );
  // Strip k sits at angle θ around the cone and is seen at sin θ across it. θ and
  // π−θ project onto the same line, and the outermost lines (sin θ of .92 and 1)
  // lie closer together than a strip's own width, so the strips are watched in
  // seven wedges from the apex. Each wedge reaches halfway to its neighbours and
  // runs from a third of the way down to just above the mini trees.
  const WEDGES = [-1, -0.71, -0.38, 0, 0.38, 0.71, 1],
    round = s => WEDGES.reduce((a, b) => (Math.abs(b - s) < Math.abs(a - s) ? b : a));
  const edge = i => (i < 0 ? -1 : i >= WEDGES.length - 1 ? 1 : (WEDGES[i] + WEDGES[i + 1]) / 2);
  const at = (s, f) => [
    TREE.apex[0] + (TREE.base[0] + TREE.halfWidth * s - TREE.apex[0]) * f,
    TREE.apex[1] + (TREE.base[1] - TREE.apex[1]) * f,
  ];
  for (let k = 0; k < TREE.strips; k++) {
    const theta = (2 * Math.PI * k) / TREE.strips,
      w = WEDGES.indexOf(round(Math.sin(theta))),
      a = edge(w - 1),
      b = edge(w);
    add(
      'tree',
      `tree-${String(k + 1).padStart(2, '0')}`,
      `Tree strip ${k + 1}`,
      'treeStrip',
      'yellow',
      { poly: [at(a, 0.33), at(b, 0.33), at(b, 0.78), at(a, 0.78)] },
      { theta },
    );
  }
  add('tree', 'tree-star', 'Tree star', 'star', 'yellow', { ring: [...TREE.star, TREE.starRadius * 0.7], width: 12 });
  return list;
}
export const CHANNELS = build();
export const CHANNEL_INDEX = new Map(CHANNELS.map((c, i) => [c.id, i]));
