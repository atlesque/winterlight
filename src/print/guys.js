import { HOUSE, PROP_LAYOUT as L } from '../house.js';
// The wireframe tree's four guy lines: from the pole just under the crown hub
// down to hardwood stakes in the planting tiles' soil. Metres, measured from
// the pole: dx along the facade (positive to the right, seen from the street),
// dz out towards the street.
//
// Each tile is filled by a 60 cm cube bush, which leaves a strip of soil about
// 10 cm wide round it. A stake on the diagonal would land in the bush, so each
// one goes in the soil strip along one of the tile's two sides that face the
// pole, at the far end of that strip. The line then runs past the bush instead
// of over it. Going round, the stakes alternate between the side and the front
// or back strip, so the four lines form a pinwheel about 90° apart.
const P = HOUSE.planters,
  T = L.tree;
const STRIP = (P.size - P.bush) / 2; // soil strip round the bush
const IN = P.size / 2 - STRIP / 2; // tile centre to the middle of its strip
export const STAKE = { length: 0.5, depth: 0.4, lean: 15, size: 0.06, tie: 0.07 }; // tie: rope height above the soil, under the screw eye
// At the pole, top down: the crown hub (its top face at the tree's height and
// its sleeve 60 mm below), the four clove hitches stacked under the sleeve, and
// a hose clamp under the hitches that holds the lot up.
export const SLEEVE = 0.06;
export const HITCH = 0.012; // each clove hitch of 6 mm rope stacks about 12 mm
export const hitchZ = i => T.height - SLEEVE - HITCH * (i + 0.5);
export const CLAMP_TOP = +(T.height - SLEEVE - 4 * HITCH).toFixed(3);

export const GUYS = P.tiles.map((t, i) => {
  const tx = t.x - T.x,
    tz = t.z - T.z,
    sx = Math.sign(tx),
    sz = Math.sign(tz),
    side = sx * sz > 0;
  // side: the strip along the tile's side facing the pole (fixed dx), out to its front or back end.
  const dx = side ? tx - sx * IN : tx + sx * IN,
    dz = side ? tz + sz * IN : tz - sz * IN;
  const run = Math.hypot(dx, dz),
    rise = hitchZ(i) - STAKE.tie;
  const length = Math.hypot(run, rise);
  return {
    tile: i,
    dx: +dx.toFixed(3),
    dz: +dz.toFixed(3),
    strip: side ? 'side' : sz < 0 ? 'front' : 'back',
    run,
    rise,
    length,
    cut: Math.ceil((length + 0.6) * 10) / 10,
    angle: (Math.atan2(run, rise) * 180) / Math.PI,
  };
});
// Where each line meets the cone of strands, measured down from the hub, and how
// far to turn the base ring so every line leaves midway between two strands.
// The ring's segments are 22.5° apart; the page's 3D model and drawing use the
// same angles (seen from above, dx to the right and dz towards the street).
const STRANDS = 16,
  PITCH = 360 / STRANDS;
const hubR = 0.09;
export const CROSS = GUYS.map((g, i) => {
  const k = g.run / g.rise,
    c = (T.radius - hubR) / T.height;
  return (hubR + k * (T.height - hitchZ(i))) / (k - c);
});
const planDeg = g => (Math.atan2(g.dz, g.dx) * 180) / Math.PI;
const wrap = (a, m) => ((a % m) + m) % m;
const offsets = GUYS.map(g => wrap(planDeg(g) - PITCH / 2, PITCH));
export const RING_TURN = +(offsets.reduce((a, b) => a + b, 0) / offsets.length).toFixed(1);
export const STRAND_ANGLES = Array.from({ length: STRANDS }, (_, i) => wrap(RING_TURN + i * PITCH, 360));
export const ROPE_M = Math.ceil(GUYS.reduce((s, g) => s + g.cut, 0));
export const plan = planDeg;
