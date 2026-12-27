import { sequence, looksFor, glow, cover, struck, held, blend, clamp, smooth } from './light.js';
import { WHITE, GOLD, AMBER, RED, PINK, ICE, SKY, BLUE, TEAL, GREEN, LIME, VIOLET } from './light.js';
import { noise, hash } from '../sequences/field.js';

// Mapping "canvas": the house is one picture and the props are only where it
// shows. The music moves large shapes through space: low hits send rings out
// from the ground, the answering hits close in from both sides, the bass
// fills the picture from below, chords wash a new colour across it, and
// melodies fly through as glowing spots, high notes high up. A prop needs a place and nothing more.
const PALETTES = [
  { deep: BLUE, wash: SKY, bright: ICE, tune: GOLD },
  { deep: GREEN, wash: TEAL, bright: LIME, tune: PINK },
  { deep: VIOLET, wash: PINK, bright: WHITE, tune: SKY },
  { deep: RED, wash: AMBER, bright: GOLD, tune: WHITE },
];

export function canvas(analysis, rig) {
  const { box } = rig,
    layer = role => analysis.layer(role) ?? { active: () => [], level: () => 0, last: () => null, events: [] };
  const [pulse, snap, shimmer, bass, chords, lead, voice] = [
    'pulse',
    'snap',
    'shimmer',
    'bass',
    'chords',
    'lead',
    'voice',
  ].map(layer);
  const palettes = looksFor(analysis, PALETTES),
    palette = s => palettes.get(s.label);
  // Colour washes: a chord that differs from the last one, at most one every beat and a half.
  const washes = [{ t: -9, h: 0.5 }],
    least = 90 / analysis.tempo;
  for (const e of chords.events)
    if (e.t - washes.at(-1).t >= least && (Math.abs(e.h - washes.at(-1).h) > 0.1 || e.t - washes.at(-1).t > 4 * least))
      washes.push(e);
  // Where a pixel is in the picture, in metres from the middle of the ground line; things nearer the street count as lower.
  const middle = box.x + box.w / 2;
  const places = new Map(
    rig.pixels.map(p => {
      const x = p.x - middle,
        y = p.y - box.y;
      return [p, { x, y, far: Math.hypot(x, y, (p.z - box.z) * 0.5), side: Math.abs(x) / (box.w / 2) }];
    }),
  );
  return sequence(analysis, rig, t => {
    const section = analysis.sectionAt(t),
      before = analysis.sections[section.i - 1],
      energy = analysis.energy(t),
      low = bass.active(t, 0.5),
      rings = pulse.active(t, 1.2),
      closes = snap.active(t, 0.8),
      sparks = shimmer.active(t, 0.9),
      flights = [
        ...lead.active(t, 0.7).map(e => ({ e, size: 0.75, solo: true })),
        ...voice.active(t, 0.7).map(e => ({ e, size: 1.25, solo: false })),
      ];
    let k = washes.length - 1;
    while (k > 0 && washes[k].t > t) k--;
    const wash = washes[k],
      last = washes[Math.max(0, k - 1)];
    // Bass: how high the picture is filled, a mix of the notes sounding.
    let fill = 0;
    for (const e of low) fill = Math.max(fill, held(t, e, 0.2, 0.6) * (0.35 + 0.65 * e.v) * (0.75 + 0.5 * e.h));
    const spots = flights.map(({ e, size, solo }) => {
      // A melody crosses the house in about two bars and turns back, so its notes trace a path.
      const lap = (e.t + Math.min(t - e.t, e.d) * 0.5) / ((8 * 60) / analysis.tempo) + (solo ? 0.25 : 0),
        at = 1 - Math.abs((((lap % 1) + 1) % 1) * 2 - 1);
      return {
        x: (at - 0.5) * box.w * 0.92,
        y: (0.12 + 0.8 * e.h) * box.h,
        size,
        solo,
        on: held(t, e, solo ? 0.22 : 0.3, 0.75) * (0.4 + 0.6 * e.v),
      };
    });
    const turn = smooth((t - section.t) / 0.6);
    return (p, out) => {
      const at = places.get(p);
      let colors = palette(section);
      // A new section's colours open from the middle of the ground outward.
      if (before && turn < 1 && at.far > turn * 7) colors = palette(before);
      const passed = t - wash.t > (k % 2 ? 1 - p.u : p.u) * 0.5,
        h = passed ? wash.h : last.h;
      const drift = noise(p.u * 2.2 + t * 0.12, p.v * 1.8 - t * 0.05, t * 0.15, 4096, 4096, 81),
        base = blend(colors.deep, colors.wash, clamp(0.25 + 0.6 * h + 0.9 * (drift - 0.5)));
      glow(out, base, (0.09 + 0.16 * energy) * smooth(drift * 2.2 - 0.45) + 0.05);
      const front = Math.abs((k % 2 ? 1 - p.u : p.u) * 0.5 - (t - wash.t));
      if (k && front < 0.07) glow(out, colors.wash, 0.55 * (1 - front / 0.07));
      const surface = fill * box.h * 0.62;
      if (fill > 0.02) {
        // Full below the surface, brightest right at it.
        const under = surface - at.y;
        glow(
          out,
          colors.deep,
          fill ** 0.5 * (0.34 + 0.45 * Math.exp(-(((under - 0.1) / 0.22) ** 2))) * smooth(under / 0.25 + 0.5),
        );
      }
      for (const e of rings) {
        const since = t - e.t,
          reach = 0.4 + since * 9,
          behind = reach - at.far;
        if (behind > 0) cover(out, colors.bright, e.v * 0.95 * Math.exp(-behind / 0.75) * Math.exp(-since / 0.4));
      }
      for (const e of closes) {
        // From the edges to the middle, and the next one from the middle to the edges.
        const since = t - e.t,
          way = e.i % 2 ? at.side : 1 - at.side,
          behind = since / 0.24 - way;
        if (behind > 0) cover(out, colors.wash, e.v * 0.95 * Math.exp(-behind / 0.28) * Math.exp(-since / 0.35));
      }
      for (const e of sparks) {
        const long = e.d > 0.6;
        if (hash(p.i, e.i, 91) < (long ? 0.35 : 0.07))
          glow(out, WHITE, e.v * struck(t - e.t - (long ? hash(p.i, e.i, 92) * 0.3 : 0), long ? 0.4 : 0.13));
      }
      for (const s of spots) {
        const away = Math.hypot(at.x - s.x, at.y - s.y) / s.size;
        if (away > 1.6) continue;
        // Its edge is a scatter of pixels, not a blend: two colours mixed on a string only turn grey.
        const near = smooth(1.55 - away - 0.75 * p.r2);
        cover(out, s.solo ? WHITE : colors.tune, s.on * near);
      }
    };
  });
}
