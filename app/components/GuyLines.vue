<script setup>
// How the wireframe tree's four guy lines go on (3D prints page): where the
// stakes go, seen from above; one line from the side; the top end on the
// crown hub; and the bottom end on a stake. Numbers from src/print/guys.js.
import { HOUSE, PROP_LAYOUT as L } from '~~/src/house.js';
import { GUYS, STAKE, CROSS, RING_TURN, STRAND_ANGLES, ROPE_M, CLAMP_TOP } from '~~/src/print/guys.js';

const T = L.tree,
  P = HOUSE.planters;
const cm = m => `${Math.round(m * 100)} cm`;
const m2 = m => `${(Math.round(m * 100) / 100).toLocaleString('en')} m`;
const r1 = v => Math.round(v * 10) / 10;
const pts = a => a.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ');
const rad = d => (d * Math.PI) / 180;
const run = GUYS.reduce((s, g) => s + g.run, 0) / GUYS.length;
const angle = Math.round(GUYS.reduce((s, g) => s + g.angle, 0) / GUYS.length);
const cut = Math.max(...GUYS.map(g => g.cut));
const cross = cm(CROSS.reduce((a, b) => a + b, 0) / CROSS.length);
const turn = Math.round(RING_TURN);

// 1. From above: the street at the bottom, the house at the top, dx to the right.
const S = 118,
  C = [200, 190];
const at = (dx, dz) => [C[0] + dx * S, C[1] + dz * S];
const tileNames = ['By the house, left', 'By the house, right', 'By the street, left', 'By the street, right'];
const stripNames = { side: 'side strip', front: 'house-side strip', back: 'street-side strip' };
const tiles = P.tiles.map((t, i) => {
  const [x, y] = at(t.x - T.x, t.z - T.z);
  return { i, x, y, size: P.size * S, bush: P.bush * S };
});
// Numbered clockwise round the tree, so opposite lines are 1 and 3, 2 and 4.
const stakes = GUYS.map(g => {
  const [x, y] = at(g.dx, g.dz);
  return { ...g, x, y, a: Math.atan2(g.dz, g.dx) };
})
  .sort((a, b) => a.a - b.a)
  .map((s, i) => ({ ...s, n: i + 1 }));
const strands = STRAND_ANGLES.map((a, i) => {
  const c = Math.cos(rad(a)),
    s = Math.sin(rad(a));
  return {
    i,
    x1: C[0] + c * 0.09 * S,
    y1: C[1] + s * 0.09 * S,
    x2: C[0] + c * T.radius * S,
    y2: C[1] + s * T.radius * S,
    brick: i % 4 === 0,
  };
});
// Label each stake on its outer side.
const tag = s => {
  const k = 1 + 20 / Math.hypot(s.x - C[0], s.y - C[1]);
  return [C[0] + (s.x - C[0]) * k, C[1] + (s.y - C[1]) * k];
};

// 2. From the side, along one line: ground at the bottom, 1 m = SY px.
const SY = 96,
  G = [70, 352];
const side = (d, h) => [G[0] + d * SY, G[1] - h * SY];
const g0 = GUYS[0];
const hubY = side(0, T.height)[1],
  poleY = side(0, T.pole)[1],
  starY = side(0, T.height + T.star.gap + T.star.radius * 0.81)[1];
const starPts = Array.from({ length: 10 }, (_, k) => {
  const a = -Math.PI / 2 + (k * Math.PI) / 5,
    r = (k % 2 ? 0.42 : 1) * T.star.radius * SY;
  return [G[0] + Math.cos(a) * r, starY + Math.sin(a) * r];
});
const stakeTop = side(g0.run, STAKE.length - STAKE.depth),
  stakeTie = side(g0.run, STAKE.tie);

// 3. At the hub: 1 mm = K px, the hub's top face at HY; under its 60 mm
// sleeve the four hitches, then the hose clamp.
const K = 1,
  HX = 135,
  HY = 70;
const pole = (34 * K) / 2,
  sleeveY = HY + 60 * K;
const hitchY = k => sleeveY + (k + 0.5) * 12 * K;
const clampY = sleeveY + 48 * K;
// Lines leave alternately to the left and right, at the real slope.
const lines = [0, 1, 2, 3].map(k => {
  const y = hitchY(k),
    dir = k % 2 ? 1 : -1,
    x = HX + dir * (pole + 4),
    len = 260 - y + 40;
  return {
    k,
    d: `M${r1(x)},${r1(y)} L${r1(x + dir * len * Math.sin(rad(angle)))},${r1(y + len * Math.cos(rad(angle)))}`,
  };
});
const strandSlope = (T.radius - 0.1) / T.height;

// 4. At a stake: soil at SOIL, 1 mm = Q px, the tree to the left.
const Q = 0.5,
  SX = 210,
  SOIL = 190,
  lean = rad(STAKE.lean);
const along = v => [SX + Math.sin(lean) * v * Q, SOIL - Math.cos(lean) * v * Q];
const out = (p, v) => [p[0] + Math.cos(lean) * v * Q, p[1] + Math.sin(lean) * v * Q];
const w = (STAKE.size * 1000) / 2;
const top = (STAKE.length - STAKE.depth) * 1000,
  bottom = -STAKE.depth * 1000;
const stakePoly = [
  out(along(top), -w),
  out(along(top), w),
  out(along(bottom + 40), w),
  along(bottom),
  out(along(bottom + 40), -w),
];
const eye = out(along(top - 20), -w),
  tie = out(along(STAKE.tie * 1000), -w);
const lineFrom = [tie[0] - Math.sin(rad(angle)) * 190, tie[1] - Math.cos(rad(angle)) * 190];
// The taut-line hitch: three turns round the standing part, a little up the line.
const onLine = t => [tie[0] + (lineFrom[0] - tie[0]) * t, tie[1] + (lineFrom[1] - tie[1]) * t];
const wraps = [0.2, 0.27, 0.34, 0.5].map(onLine);
</script>

<template>
  <div class="guys">
    <div class="guys-head">
      <h3><UIcon name="i-lucide-tent" class="card-icon" /> Guy lines</h3>
      <p>
        Four lines from the pole, just under the crown hub, to hardwood stakes in the planting tiles' soil. They only
        keep the pole upright in a gust; the base and bricks still carry the tree. You need about {{ ROPE_M }} m of the
        6 mm rope (four lengths of {{ cut.toLocaleString('en') }} m), four {{ cm(STAKE.length) }} stakes, four screw
        eyes and one stainless hose clamp of 32–50 mm.
      </p>
    </div>
    <div class="guys-grid">
      <figure class="glass">
        <svg
          viewBox="0 0 400 380"
          role="img"
          aria-label="Plan from above: the four planting tiles round the tree, with a stake in each tile's soil strip and a line from the pole to each stake, all four about 90 degrees apart"
        >
          <text x="200" y="18" class="t mu" text-anchor="middle">House</text>
          <text x="200" y="374" class="t mu" text-anchor="middle">Street</text>
          <g v-for="t in tiles" :key="t.i">
            <rect :x="t.x - t.size / 2" :y="t.y - t.size / 2" :width="t.size" :height="t.size" class="soil" />
            <rect :x="t.x - t.bush / 2" :y="t.y - t.bush / 2" :width="t.bush" :height="t.bush" rx="6" class="bush" />
          </g>
          <circle :cx="C[0]" :cy="C[1]" :r="T.radius * S" class="ring" />
          <line v-for="s in strands" :key="s.i" :x1="s.x1" :y1="s.y1" :x2="s.x2" :y2="s.y2" class="strand" />
          <circle
            v-for="s in strands.filter(s => s.brick)"
            :key="`b${s.i}`"
            :cx="s.x2 + (s.x2 - C[0]) * 0.16"
            :cy="s.y2 + (s.y2 - C[1]) * 0.16"
            r="4"
            class="brick"
          />
          <line v-for="s in stakes" :key="`l${s.n}`" :x1="C[0]" :y1="C[1]" :x2="s.x" :y2="s.y" class="rope" />
          <circle :cx="C[0]" :cy="C[1]" r="5" class="pole" />
          <g v-for="s in stakes" :key="`s${s.n}`">
            <rect :x="s.x - 4" :y="s.y - 4" width="8" height="8" class="stake" />
            <circle :cx="tag(s)[0]" :cy="tag(s)[1]" r="9" class="num" />
            <text :x="tag(s)[0]" :y="tag(s)[1] + 4" class="t num-t" text-anchor="middle">{{ s.n }}</text>
          </g>
        </svg>
        <figcaption>
          <b>From above.</b> Each stake goes in the {{ cm((P.size - P.bush) / 2) }} soil strip on a side of its tile
          that faces the tree, right at the far end, about {{ m2(run) }} from the pole. That way the line runs past the
          bush, not over it, and the four lines end up a quarter turn apart.
          <ol class="stake-list">
            <li v-for="s in stakes" :key="s.n">
              <b>{{ tileNames[s.tile] }}:</b> {{ stripNames[s.strip] }},
              {{ s.strip === 'side' ? (s.dz < 0 ? 'house end' : 'street end') : s.dx < 0 ? 'left end' : 'right end' }}
            </li>
          </ol>
          Turn the base ring about {{ turn }}° clockwise from square (a little over half a segment) so each line leaves
          the cone midway between two strands, about {{ cross }} under the hub.
        </figcaption>
      </figure>

      <figure class="glass">
        <svg
          viewBox="0 0 400 380"
          role="img"
          :aria-label="`Side view of one line: the pole is ${T.pole} m with the hub at ${T.height} m, the line goes ${m2(g0.run)} out to a stake, about ${angle} degrees from upright`"
        >
          <line x1="20" :y1="G[1]" x2="390" :y2="G[1]" class="ground" />
          <rect :x="G[0] - 22" :y="G[1] - 7" width="44" height="7" class="base" />
          <line :x1="G[0]" :y1="G[1]" :x2="G[0]" :y2="poleY" class="pole-l" />
          <polygon
            :points="
              pts([
                [G[0] - T.radius * SY, G[1]],
                [G[0] - 0.1 * SY, hubY],
                [G[0] + 0.1 * SY, hubY],
                [G[0] + T.radius * SY, G[1]],
              ])
            "
            class="cone"
          />
          <rect :x="G[0] - 0.1 * SY" :y="hubY - 2" :width="0.2 * SY" height="5" class="printed" />
          <polygon :points="pts(starPts)" class="star" />
          <line :x1="G[0] + 2" :y1="side(0, T.height - 0.08)[1]" :x2="stakeTie[0] - 3" :y2="stakeTie[1]" class="rope" />
          <line
            :x1="side(g0.run, -STAKE.depth)[0] - 6"
            :y1="side(g0.run, -STAKE.depth)[1]"
            :x2="stakeTop[0] + 3"
            :y2="stakeTop[1]"
            class="stake-l"
          />
          <text :x="G[0] + 10" :y="poleY + 4" class="t sm">pole top {{ m2(T.pole) }}</text>
          <text :x="G[0] - 12" :y="hubY + 4" class="t sm" text-anchor="end">hub {{ m2(T.height) }}</text>
          <text :x="(G[0] + stakeTie[0]) / 2 + 14" :y="(hubY + stakeTie[1]) / 2" class="t sm rope-t">
            {{ m2(g0.length) }} + knots
          </text>
          <text :x="G[0] + 24" :y="hubY + 60" class="t sm mu">{{ angle }}°</text>
          <path
            :d="`M${G[0]},${hubY + 38} A30,30 0 0 0 ${r1(G[0] + 30 * Math.sin(rad(angle)))},${r1(hubY + 8 + 30 * Math.cos(rad(angle)))}`"
            class="dim"
          />
          <line :x1="G[0]" :y1="G[1] + 14" :x2="stakeTie[0]" :y2="G[1] + 14" class="dim" />
          <text :x="(G[0] + stakeTie[0]) / 2" :y="G[1] + 26" class="t sm" text-anchor="middle">
            {{ m2(g0.run) }} out
          </text>
        </svg>
        <figcaption>
          <b>From the side.</b> The hub stays at {{ m2(T.height) }}; the rest of the {{ T.pole }} m pole carries the
          star holder, so the star sits about {{ cm(T.star.gap) }} above the hub. Each line is about
          {{ m2(g0.length) }} from hub to stake, so cut {{ cut.toLocaleString('en') }} m to leave rope for the knots.
        </figcaption>
      </figure>

      <figure class="glass">
        <svg
          viewBox="0 0 400 300"
          role="img"
          aria-label="Close-up at the hub: the crown hub on the pole, the four lines tied round the pole with clove hitches stacked right under the hub's sleeve, and a hose clamp under the hitches holding them and the hub up"
        >
          <rect :x="HX - pole" y="0" :width="pole * 2" height="300" class="pole-f" />
          <rect :x="HX - (17 + 5) * K" y="0" :width="44 * K" height="16" class="printed dimmed" />
          <!-- crown hub: plate on top, sleeve below, channels round the rim with the strands in them -->
          <line
            v-for="d in [-1, 1]"
            :key="`s${d}`"
            :x1="HX + d * 101 * K"
            :y1="HY + 10 * K"
            :x2="HX + d * (101 + strandSlope * 230) * K"
            :y2="300"
            class="strand-f"
          />
          <rect :x="HX - 101 * K" :y="HY" :width="202 * K" :height="5 * K" class="printed" />
          <rect :x="HX - (17 + 6) * K" :y="HY" :width="46 * K" :height="60 * K" class="printed" />
          <polygon
            v-for="d in [-1, 1]"
            :key="`c${d}`"
            :points="
              pts([
                [HX + d * 85 * K, HY + 5 * K],
                [HX + d * 112 * K, HY + 5 * K],
                [HX + d * 116 * K, HY + 40 * K],
                [HX + d * 89 * K, HY + 40 * K],
              ])
            "
            class="printed"
          />
          <!-- four clove hitches stacked under the sleeve, on the hose clamp -->
          <path v-for="l in lines" :key="`l${l.k}`" :d="l.d" class="rope" />
          <g v-for="k in 4" :key="`h${k}`">
            <rect
              :x="HX - pole - 4"
              :y="hitchY(k - 1) - 6 * K"
              :width="pole * 2 + 8"
              :height="12 * K - 1"
              rx="5"
              class="hitch"
            />
            <line
              :x1="HX - pole - 2"
              :y1="hitchY(k - 1) + 5 * K"
              :x2="HX + pole + 2"
              :y2="hitchY(k - 1) - 5 * K"
              class="hitch-x"
            />
          </g>
          <rect :x="HX - pole - 3" :y="clampY" :width="pole * 2 + 6" :height="10 * K" rx="2" class="clamp" />
          <rect :x="HX + pole + 1" :y="clampY - 2" width="13" :height="10 * K + 4" rx="2" class="clamp" />
          <text :x="HX + pole + 12" y="12" class="t sm mu">star holder, {{ cm(T.star.gap) }} higher</text>
          <text :x="HX + 122 * K" :y="HY + 8" class="t sm">crown hub, top at {{ m2(T.height) }}</text>
          <text :x="HX + 122 * K" :y="HY + 40" class="t sm mu">its sleeve</text>
          <line :x1="HX + 118 * K" :y1="HY + 36" :x2="HX + 26 * K" :y2="HY + 36" class="lead-l" />
          <text :x="HX + 122 * K" :y="hitchY(1) + 4" class="t sm">4 clove hitches,</text>
          <text :x="HX + 122 * K" :y="hitchY(1) + 18" class="t sm">one per line</text>
          <line :x1="HX + 118 * K" :y1="hitchY(1)" :x2="HX + pole + 8" :y2="hitchY(1)" class="lead-l" />
          <text :x="HX + 122 * K" :y="clampY + 9" class="t sm">hose clamp at {{ m2(CLAMP_TOP) }}</text>
          <line :x1="HX + 118 * K" :y1="clampY + 5" :x2="HX + pole + 16" :y2="clampY + 5" class="lead-l" />
          <text :x="HX - 118 * K" :y="HY + 60" class="t sm mu">strand</text>
        </svg>
        <figcaption>
          <b>At the hub.</b> A stainless hose clamp tightened round the pole at {{ m2(CLAMP_TOP) }} carries everything,
          without drilling the pipe. On it go the four lines, each a clove hitch round the pole pulled tight and pushed
          down onto the one below, with a half hitch round its own line to lock it. The hub's sleeve then rests on the
          top hitch. The lines leave under the hub's channels and run inside the cone until they pass out between two
          strands. The M5 hole stays free if you'd rather bolt the hub too.
        </figcaption>
      </figure>

      <figure class="glass">
        <svg
          viewBox="0 0 400 300"
          role="img"
          :aria-label="`Close-up at a stake: ${cm(STAKE.length)} hardwood stake driven ${cm(STAKE.depth)} into the soil, leaning ${STAKE.lean} degrees away from the tree, a screw eye near the top on the tree side and the line tied just under it with a taut-line hitch`"
        >
          <rect x="0" :y="SOIL" width="400" :height="300 - SOIL" class="soil" />
          <line x1="0" :y1="SOIL" x2="400" :y2="SOIL" class="ground" />
          <polygon :points="pts(stakePoly)" class="stake" />
          <circle :cx="eye[0] - 7" :cy="eye[1]" r="6" class="eye" />
          <line :x1="eye[0] - 1" :y1="eye[1]" :x2="eye[0] + 5" :y2="eye[1] + 1" class="eye-l" />
          <path :d="`M${r1(lineFrom[0])},${r1(lineFrom[1])} L${r1(tie[0])},${r1(tie[1])}`" class="rope" />
          <ellipse
            :cx="(tie[0] + out(along(STAKE.tie * 1000), w)[0]) / 2"
            :cy="tie[1] + 2"
            :rx="w * Q + 4"
            ry="5"
            class="rope-ring"
          />
          <path
            :d="`M${r1(out(along(STAKE.tie * 1000), w)[0])},${r1(tie[1] + 4)} Q${r1(tie[0] - 30)},${r1(tie[1] + 6)} ${r1(wraps[0][0])},${r1(wraps[0][1])}`"
            class="rope tail"
          />
          <ellipse
            v-for="(p, i) in wraps"
            :key="i"
            :cx="p[0]"
            :cy="p[1]"
            rx="7"
            ry="3.5"
            :transform="`rotate(${-90 + angle} ${r1(p[0])} ${r1(p[1])})`"
            class="rope-ring"
          />
          <text x="22" y="34" class="t sm mu">to the hub</text>
          <text :x="eye[0] + 22" :y="eye[1] - 26" class="t sm">screw eye: stops</text>
          <text :x="eye[0] + 22" :y="eye[1] - 12" class="t sm">the knot riding up</text>
          <text :x="tie[0] + 50" :y="tie[1] + 22" class="t sm">round turn under the eye</text>
          <text :x="wraps[2][0] - 14" :y="wraps[2][1] - 2" class="t sm" text-anchor="end">taut-line hitch</text>
          <text :x="along(bottom / 2)[0] + 26" :y="along(bottom / 2)[1]" class="t sm mu">
            {{ cm(STAKE.depth) }} in the soil
          </text>
          <text x="392" :y="SOIL + 50" class="t sm mu" text-anchor="end">top leans {{ STAKE.lean }}°</text>
          <text x="392" :y="SOIL + 64" class="t sm mu" text-anchor="end">away from the tree</text>
        </svg>
        <figcaption>
          <b>At a stake.</b> Saw the hardwood stakes to {{ cm(STAKE.length) }} and drive each {{ cm(STAKE.depth) }} in,
          its top leaning about {{ STAKE.lean }}° away from the tree, with a screw eye on the tree side just below the
          top. Take a round turn round the stake under the eye, then tie a taut-line hitch back on the line: slide it up
          to tighten, down to slacken.
        </figcaption>
      </figure>
    </div>

    <ol class="guy-steps">
      <li>
        <b>With the pole lying down</b>, mark {{ m2(CLAMP_TOP) }} from its foot (if the pole will stand higher than the
        floor of the base's tube, take that off). Tighten the hose clamp with its top edge on the mark.
      </li>
      <li>
        <b>Tie the four lines on the clamp</b>, a clove hitch each round the pole, pushed down tight onto the clamp or
        the hitch below and finished with a half hitch. Coil the loose ends.
      </li>
      <li>
        <b>Slide the crown hub on</b> from the top, channels down, until its sleeve sits on the top hitch: its top is
        now at about {{ m2(T.height) }}. Push the star holder onto the pole top.
      </li>
      <li>
        <b>Stand the pole in the parasol base</b> and lay the ring round it, turned about {{ turn }}° from square as in
        the plan, so no line touches a strand.
      </li>
      <li>
        <b>Drive the four stakes</b> where the plan shows, each {{ cm(STAKE.depth) }} deep and leaning away from the
        tree, screw eye towards it.
      </li>
      <li>
        <b>Tie off and tension in opposite pairs</b> (1 with 3, then 2 with 4), hand-tight only, with a spirit level on
        the pole from two sides until it's plumb. Check them again after the first night of rain or wind.
      </li>
    </ol>
  </div>
</template>

<style scoped>
.guys {
  margin: 18px 0 0;
}
.guys-head h3 {
  display: flex;
  align-items: center;
  gap: 10px;
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 500;
  color: #fbf4e8;
  margin: 0 0 6px;
}
.guys-head p {
  color: #a3b3c3;
  font-size: 13.5px;
  line-height: 1.6;
  max-width: 820px;
  margin: 0 0 14px;
}
.guys-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
figure {
  margin: 0;
  padding: 12px 14px 14px;
}
svg {
  width: 100%;
  height: auto;
  display: block;
}
figcaption {
  color: #a3b3c3;
  font-size: 12.5px;
  line-height: 1.6;
  margin-top: 6px;
}
figcaption b {
  color: #e3e9ee;
  font-weight: 600;
}
.stake-list {
  margin: 6px 0;
  padding-left: 20px;
  list-style: decimal;
}
.stake-list li::marker {
  color: #5fd0ff;
  font-weight: 700;
}
.guy-steps {
  margin: 14px 0 0;
  padding-left: 20px;
  list-style: decimal;
  color: #a3b3c3;
  font-size: 13.5px;
  line-height: 1.6;
  max-width: 820px;
}
.guy-steps li {
  margin: 5px 0;
}
.guy-steps li::marker {
  color: var(--gold-soft);
}
.guy-steps b {
  color: #e3e9ee;
  font-weight: 600;
}
.lead-l {
  stroke: #8ea0b4;
  stroke-width: 1;
}
.t {
  fill: #e6edf3;
  font-size: 13px;
  font-family: inherit;
}
.t.sm {
  font-size: 11.5px;
}
.t.mu {
  fill: #8ea0b4;
}
.rope-t {
  fill: #5fd0ff;
}
.num {
  fill: #5fd0ff;
}
.num-t {
  fill: #08111c;
  font-size: 11.5px;
  font-weight: 700;
}
.soil {
  fill: #3a2a1c;
}
.bush {
  fill: #3d6b3c;
  fill-opacity: 0.75;
}
.bush.ghost {
  fill-opacity: 0.25;
  stroke: #5f9a5d;
  stroke-dasharray: 4 3;
}
.ring {
  fill: none;
  stroke: #f0c49a;
  stroke-width: 3;
}
.strand {
  stroke: #ffc94a;
  stroke-width: 2;
  stroke-opacity: 0.75;
}
.brick {
  fill: #7c8288;
}
.pole {
  fill: #9a7b55;
  stroke: #e6edf3;
  stroke-width: 1.5;
}
.rope {
  stroke: #5fd0ff;
  stroke-width: 2.5;
  fill: none;
  stroke-linecap: round;
}
.rope.tail {
  stroke-width: 2;
}
.rope-ring {
  fill: none;
  stroke: #5fd0ff;
  stroke-width: 2.2;
}
.stake {
  fill: #a77b4f;
  stroke: #e0b88a;
  stroke-width: 1;
}
.stake-l {
  stroke: #a77b4f;
  stroke-width: 5;
  stroke-linecap: round;
}
.ground {
  stroke: #8ea0b4;
  stroke-width: 1.5;
}
.base {
  fill: #6d7178;
}
.pole-l {
  stroke: #9a7b55;
  stroke-width: 4;
}
.pole-f {
  fill: #9a7b55;
  fill-opacity: 0.85;
}
.cone {
  fill: #ffc94a;
  fill-opacity: 0.06;
  stroke: #ffc94a;
  stroke-opacity: 0.5;
  stroke-dasharray: 5 4;
}
.printed {
  fill: #f0c49a;
}
.printed.dimmed {
  fill-opacity: 0.45;
}
.star {
  fill: none;
  stroke: #f2f2ee;
  stroke-width: 3;
}
.strand-f {
  stroke: #16181d;
  stroke-width: 7;
}
.clamp {
  fill: #c9ced6;
  stroke: #7c8288;
}
.hitch {
  fill: #5fd0ff;
  fill-opacity: 0.85;
}
.hitch-x {
  stroke: #0e3a52;
  stroke-width: 1.5;
}
.eye {
  fill: none;
  stroke: #c9ced6;
  stroke-width: 2.5;
}
.eye-l {
  stroke: #c9ced6;
  stroke-width: 2.5;
}
.dim {
  stroke: #8ea0b4;
  stroke-width: 1;
  fill: none;
}
@media (max-width: 760px) {
  .guys-grid {
    grid-template-columns: 1fr;
  }
}
</style>
