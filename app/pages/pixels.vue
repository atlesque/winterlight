<script setup>
import { PIXEL_ORDER, STRING_PITCH } from '~~/src/wiring/order.js';
import { LOOP, MINITREE_SPOKE, MINITREE_HIDDEN } from '~~/src/props.js';

// The pixel order page: for every prop, where its string starts (the IN
// pigtail, pixel 1), the path it takes and where it ends (the OUT pigtail),
// with the chain from prop to prop on each port. Everything comes from
// src/wiring/order.js, which reads the model's bulbs in data order.
definePageMeta({ layout: 'page', alias: ['/pixels.html'] });
const IN = '#5fe08a',
  OUT = '#ff6b6b',
  JUMP = '#ff9a2e',
  POWER = '#ffe14d';
const fmt = v => Math.round(v * 10) / 10;

// Lay a card out in pixels: small props in a fixed box, long strips across the page.
function layout(card) {
  const { box } = card,
    aspect = box.w / box.h,
    wide = aspect > 2.6,
    big =
      !wide &&
      (Math.max(box.w, box.h) > 1.2 || card.top || card.unroll || card.detail || card.props[0].id.startsWith('wreath'));
  const size = big ? 480 : 250,
    s = wide ? Math.min(1100 / box.w, 150 / box.h) : Math.min(size / box.w, size / box.h);
  const px = ([x, y]) => [fmt((x - box.x) * s), fmt((y - box.y) * s)];
  const many = card.parts.length > 1,
    total = card.parts.reduce((n, p) => n + p.pixels, 0);
  const parts = card.parts.map((p, k) => {
    const pts = p.points.map(px),
      runs = p.runs.map(r => r.map(px).join(' '));
    // Arrows along the string, so its direction reads without the numbers.
    const every = Math.max(4, Math.round(p.pixels / (wide ? 14 : 6))),
      arrows = [];
    for (const r of p.runs)
      for (let i = Math.floor(every / 2); i < r.length - 1; i += every) {
        const a = px(r[i]),
          b = px(r[i + 1]),
          ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
        arrows.push({ x: fmt((a[0] + b[0]) / 2), y: fmt((a[1] + b[1]) / 2), ang: fmt(ang) });
      }
    // Pixel numbers every tenth pixel on a single prop; on the tree, the strand numbers.
    const cx = box.x + box.w / 2,
      cy = box.y + box.h / 2,
      outer = [p.points[0], p.points.at(-1)].sort(
        (a, b) => Math.hypot(b[0] - cx, b[1] - cy) - Math.hypot(a[0] - cx, a[1] - cy),
      )[0],
      o = px(outer),
      oc = px([cx, cy]),
      len = Math.hypot(o[0] - oc[0], o[1] - oc[1]) || 1;
    const labels = card.detail
      ? pts.map((q, i) => ({ x: q[0], y: q[1], text: String(i + 1) })).filter((q, i) => i % LOOP === 0)
      : many
        ? [
            {
              x: fmt(o[0] + ((o[0] - oc[0]) / len) * 12),
              y: fmt(o[1] + ((o[1] - oc[1]) / len) * 12 - 10),
              text: String(k + 1),
              strand: true,
            },
          ]
        : pts
            .map((q, i) => ({ x: q[0], y: q[1], text: String(i + 1) }))
            .filter((q, i) => i && i < pts.length - 1 && (i + 1) % 10 === 0);
    return {
      ...p,
      pts,
      drops: p.drops.map(px),
      runs,
      arrows,
      labels,
      jumps: p.jumps.map(j => {
        const a = px(j.from),
          b = px(j.to);
        return { ...j, a, b, mid: [fmt((a[0] + b[0]) / 2), fmt((a[1] + b[1]) / 2)] };
      }),
      frames: p.frames.map(f => f.map(px).join(' ')),
      board: p.board ? p.board.map(r => 'M' + r.map(px).join(' L') + ' Z').join(' ') : null,
    };
  });
  // An unrolled mini tree: the spoke numbers over the tips.
  if (card.unroll) {
    const q = parts[0].pts,
      per = MINITREE_SPOKE;
    for (let k = 0; k < 6; k++) {
      const col = q.slice(k * per, (k + 1) * per),
        top = Math.min(...col.map(c => c[1]));
      parts[0].labels.push({ x: col[0][0], y: top - 26, text: String(k + 1), strand: true });
    }
  }
  // Power injection: a T-splitter at the plug joint before the pixel, or at the IN plug.
  const injections = [];
  for (const j of card.injections || []) {
    const q = parts[j.part].pts,
      at = j.local
        ? [fmt((q[j.local - 1][0] + q[j.local][0]) / 2), fmt((q[j.local - 1][1] + q[j.local][1]) / 2)]
        : q[0];
    const prev = injections.find(x => x.x === at[0] && x.y === at[1]);
    if (prev) {
      prev.items.push(j);
      continue;
    }
    injections.push({ x: at[0], y: at[1], atIn: !j.local && !j.part, items: [j] });
  }
  for (const m of injections) {
    const j = m.items[0];
    m.label = j.local ? `+12 V after ${j.local}` : j.part ? `+12 V · strand ${j.part + 1} IN` : '+12 V at IN';
  }
  const first = parts[0],
    last = parts.at(-1);
  return {
    injections,
    unroll: card.unroll,
    wide,
    big,
    w: fmt(box.w * s),
    h: fmt(box.h * s),
    parts,
    total,
    dot: many ? 2 : total > 100 ? 2 : 2.6,
    band: !card.flat || wide ? 2 : Math.max(4, 0.045 * s),
    start: first.pts[0],
    end: last.pts.at(-1),
    endLabel: card.last && card.props.length === 1 ? 'END' : 'OUT',
    many,
  };
}
const ZONES = PIXEL_ORDER.map(z => ({
  ...z,
  ports: z.ports.map(p => ({ ...p, cards: p.cards.map(c => ({ ...c, view: layout(c) })) })),
}));
const props = PIXEL_ORDER.reduce((n, z) => n + z.ports.reduce((m, p) => m + p.chain.length, 0), 0);
const longJumps = c => c.parts.reduce((n, x) => n + x.jumps.filter(j => j.long).length, 0);
// One sentence per injection marker; copies that share a card and a marker are named together.
const names = items =>
  items.length > 1
    ? `${items
        .slice(0, -1)
        .map(j => j.prop)
        .join(', ')} and ${items.at(-1).prop}`
    : items[0].prop;
const injText = (items, copies = false) => {
  const j = items[0],
    many = items.length > 1;
  return `${j.local ? `Between pixels ${j.local} and ${j.local + 1} of ${names(items)}` : `At the IN plug of ${names(items)}`}, before port pixel${many ? 's' : ''} ${items.map(x => x.at + 1).join(', ')}: ${many ? 'a T-splitter each' : 'a T-splitter'}, fed from PSU ${j.supply}.${copies ? ` The other ${many ? 'copies plug' : 'copy plugs'} straight in.` : ''}`;
};
const lead = p => (p.from === 'box' ? `from the box, ${p.run} m extension` : `from ${p.from}, ${p.run} m extension`);

const TITLE = 'Winterlight · Pixel order';
const DESCRIPTION =
  "Where every prop's pixel string starts and ends: the first pixel and IN pigtail, the path through the holes, the last pixel and OUT pigtail, and the chain from prop to prop on each controller port.";
usePageMeta({ path: '/pixels.html', title: TITLE, description: DESCRIPTION, bodyClass: 'pixels-page' });
</script>

<template>
  <div class="page-body">
    <main class="costs pixels">
      <section class="intro">
        <h1>Pixel order</h1>
        <p>
          Where each of the {{ props }} props starts and ends: pixel 1 with its IN pigtail, the path the string takes
          through the holes, and the last pixel with its OUT pigtail, which leads on to the next prop on the same port.
          Every prop is drawn as seen from the street; the mini trees and the ground strip from slightly above, and the
          big tree's strands from straight above. <a href="/?wiring=1">See the same order in the 3D model</a>, or the
          boxes and ports on the <a href="/wiring.html">wiring plan</a>.
        </p>
      </section>

      <section class="rules glass" aria-label="How to read the drawings">
        <div class="legend">
          <span
            ><i class="dot" :style="{ background: IN }" /> IN: pixel 1, the string's male plug, which plugs into the
            female socket from the box or the previous prop</span
          >
          <span
            ><i class="dot" :style="{ background: OUT }" /> OUT: the last pixel, the string's female socket, on to the
            next prop</span
          >
          <span><i class="line" /> The string, with arrows the way the data runs</span>
          <span><i class="line dashed" style="color: #8fa3b5" /> The string runs behind the prop to the next hole</span>
          <span
            ><i class="line dashed" :style="{ color: JUMP }" /> A jump longer than the string reaches: add an
            extension</span
          >
          <span
            ><i class="bolt" :style="{ color: POWER }">⚡</i> Power injection: a T-splitter at this plug joint, fed with
            +12 V and 0 V from the box</span
          >
        </div>
        <ul>
          <li>
            <b>Data runs one way.</b> The arrows on the pixel string's wire point from IN to OUT. Hold the string so
            they point the same way as on the drawing, with the box end at pixel 1.
          </li>
          <li>
            <b>Count exactly.</b> Every prop must carry exactly its pixel count. One pixel too many or too few and every
            prop after it on the port lights the wrong pixels.
          </li>
          <li>
            <b>Jumps go behind.</b> Where the drawing jumps, the string runs behind the coro to the next hole. Up to
            {{ STRING_PITCH * 100 }} cm the wire between two pixels reaches; a longer jump needs a short xConnect
            extension or a soldered piece of 3-core wire.
          </li>
          <li>
            <b>Power goes in at a plug.</b> About every 150 pixels a chain gets a T-splitter, fed from the same supply
            as its port (<a href="/wiring.html#boxes">fuses on the wiring plan</a>). It can only go between two plugs,
            so a strip longer than one string is built from whole 50-pixel lengths from its IN end, with the last one
            cut, and the splitter moves back to the last prop or string joint before pixel 150, 300 or 450.
          </li>
          <li>
            <b>Letters and canes each light as one colour,</b> so a different path through a letter's holes still works
            in the show, as long as the count and the IN and OUT ends stay as drawn.
          </li>
        </ul>
      </section>

      <template v-for="z in ZONES" :key="z.id">
        <h2 :id="z.id" class="zone-head">{{ z.name }}</h2>
        <section
          v-for="p in z.ports"
          :id="`${z.id}-${p.n}`"
          :key="p.n"
          class="glass port-card"
          :aria-labelledby="`h-${z.id}-${p.n}`"
        >
          <h3 :id="`h-${z.id}-${p.n}`">
            <i class="port-dot" :style="{ background: p.color }" /> Port {{ p.n }} · {{ p.name }}
            <span class="dim">{{ p.pixels }} pixels</span>
          </h3>
          <ol class="chain" :aria-label="`${p.name}, in data order`">
            <li class="box">Box</li>
            <template v-for="c in p.chain" :key="c.id">
              <li class="hop">{{ c.run }} m</li>
              <li
                v-if="c.injections.some(j => !j.local)"
                class="inj"
                :title="injText(c.injections.filter(j => !j.local))"
              >
                ⚡
              </li>
              <li :title="`${c.name}: pixels ${c.range[0]}–${c.range[1]} on port ${p.n}`">
                {{ c.short
                }}<span v-for="j in c.injections.filter(j => j.local)" :key="j.at" class="inj-in" :title="injText([j])">
                  ⚡ after {{ j.local }}</span
                >
              </li>
            </template>
          </ol>
          <div class="cards">
            <figure v-for="(c, ci) in p.cards" :key="ci" class="pcard" :class="{ wide: c.view.wide, big: c.view.big }">
              <div class="svg-scroll">
                <svg
                  :viewBox="`-14 -14 ${c.view.w + 28} ${c.view.h + 28}`"
                  :width="c.view.w + 28"
                  :height="c.view.h + 28"
                  role="img"
                  :aria-label="`${c.title}: pixel order from IN to ${c.view.endLabel}`"
                >
                  <defs>
                    <marker
                      :id="`a-${z.id}-${p.n}-${ci}`"
                      viewBox="0 0 10 10"
                      refX="5"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto"
                    >
                      <path d="M0,1 L9,5 L0,9 z" :fill="p.color" />
                    </marker>
                  </defs>
                  <g v-for="(part, k) in c.view.parts" :key="k">
                    <path v-if="part.board" :d="part.board" class="board" fill-rule="evenodd" />
                    <polyline
                      v-for="(f, i) in part.frames"
                      :key="`f${i}`"
                      :points="f"
                      class="frame"
                      :stroke-width="c.view.band"
                    />
                    <polyline
                      v-for="(r, i) in part.runs"
                      :key="`r${i}`"
                      :points="r"
                      fill="none"
                      :stroke="p.color"
                      stroke-width="1.6"
                      stroke-linejoin="round"
                    />
                    <g v-for="(j, i) in part.jumps" :key="`j${i}`">
                      <line
                        :x1="j.a[0]"
                        :y1="j.a[1]"
                        :x2="j.b[0]"
                        :y2="j.b[1]"
                        :stroke="j.long ? JUMP : c.unroll ? p.color : '#8fa3b5'"
                        :stroke-width="c.unroll && !j.long ? 1.6 : 1.4"
                        :stroke-dasharray="c.unroll && !j.long ? null : '3 3'"
                      />
                      <text v-if="j.long" :x="j.mid[0] + 4" :y="j.mid[1] - 3" class="t-jump" :fill="JUMP">
                        {{ j.cm }} cm
                      </text>
                    </g>
                    <circle v-for="(q, i) in part.drops" :key="`d${i}`" :cx="q[0]" :cy="q[1]" r="1.3" class="drop" />
                    <circle
                      v-for="(q, i) in part.pts"
                      :key="`b${i}`"
                      :cx="q[0]"
                      :cy="q[1]"
                      :r="c.view.dot"
                      class="bulb"
                    />
                    <path
                      v-for="(a, i) in part.arrows"
                      :key="`a${i}`"
                      d="M-4,-3.2 L4,0 L-4,3.2 z"
                      :fill="p.color"
                      :transform="`translate(${a.x} ${a.y}) rotate(${a.ang})`"
                    />
                    <text
                      v-for="(l, i) in part.labels"
                      :key="`l${i}`"
                      :x="l.x + (l.strand ? 0 : 5)"
                      :y="l.y + (l.strand ? 14 : -4)"
                      :class="l.strand ? 't-strand' : 't-num'"
                      :text-anchor="l.strand ? 'middle' : 'start'"
                    >
                      {{ l.text }}
                    </text>
                  </g>
                  <circle :cx="c.view.start[0]" :cy="c.view.start[1]" r="6" :fill="IN" class="end-dot" />
                  <text
                    :x="c.view.start[0]"
                    :y="c.view.start[1] + (c.view.unroll ? 18 : -10)"
                    class="t-end"
                    :fill="IN"
                    text-anchor="middle"
                  >
                    IN · 1
                  </text>
                  <circle v-if="!c.detail" :cx="c.view.end[0]" :cy="c.view.end[1]" r="6" :fill="OUT" class="end-dot" />
                  <text
                    v-if="!c.detail"
                    :x="c.view.end[0]"
                    :y="c.view.end[1] + 18"
                    class="t-end"
                    :fill="OUT"
                    text-anchor="middle"
                  >
                    {{ c.view.endLabel }} · {{ c.view.many ? c.view.total : c.parts[0].pixels }}
                  </text>
                  <g v-for="(m, i) in c.view.injections" :key="`inj${i}`" class="inj-mark">
                    <title>{{ injText(m.items) }}</title>
                    <circle :cx="m.x" :cy="m.y" r="9" fill="none" :stroke="POWER" stroke-width="2" />
                    <text
                      :x="m.x"
                      :y="m.y + (m.atIn ? (c.view.unroll ? 32 : -24) : -13)"
                      class="t-inj"
                      :fill="POWER"
                      text-anchor="middle"
                    >
                      ⚡ {{ m.label }}
                    </text>
                  </g>
                </svg>
              </div>
              <figcaption>
                <strong>{{ c.title }}</strong>
                <template v-if="c.detail">
                  <p class="ends">
                    The strip itself stays straight; the string hangs below it. Clip pixel 1 to the mounting strip, then
                    every {{ LOOP }}th pixel after it ({{ [1, 2, 3].map(k => k * LOOP + 1).join(', ') }} and so on),
                    about 11 cm apart. The {{ LOOP - 1 }} pixels between each pair of clips hang free in a U, two going
                    down and two coming back up, about 15 cm deep. Keep going to the end of the strip:
                    {{ c.props[0].pixels }} pixels make {{ Math.ceil(c.props[0].pixels / LOOP) }} clips.
                  </p>
                </template>
                <template v-else>
                  <span class="dim"
                    >{{
                      c.view.many
                        ? `${c.parts[0].pixels} pixels a strand, ${c.view.total} in all`
                        : `${c.parts[0].pixels} pixels${c.props.length > 1 ? ' each' : ''}`
                    }}<template v-if="longJumps(c)">
                      · {{ longJumps(c) }} {{ longJumps(c) === 1 ? 'jump needs' : 'jumps need' }} an extension</template
                    ></span
                  >
                  <ul v-if="c.props.length <= 4 && !c.view.many" class="ends">
                    <li v-for="x in c.props" :key="x.id">
                      <template v-if="c.props.length > 1">{{ x.name.split('·')[0].trim() }}: </template>IN
                      {{ lead(x) }}; OUT {{ x.to ? `to ${x.to}` : 'is the end of the port, cap its female socket' }}.
                      Port pixels {{ x.range[0] }}–{{ x.range[1] }}.
                    </li>
                  </ul>
                  <p v-else-if="!c.view.many" class="ends">
                    All {{ c.props.length }} are wired the same way, one after the other in the order of the chain
                    above, with the extension lengths shown there. The first takes its IN from the box; the last one's
                    OUT
                    {{ c.last ? 'is the end of the port, cap its female socket' : `goes on to ${c.props.at(-1).to}` }}.
                  </p>
                  <p v-for="(m, i) in c.view.injections" :key="`ji${i}`" class="ends inj-note">
                    <span :style="{ color: POWER }">⚡ Power injection.</span>
                    {{ injText(m.items, c.props.length > 1 && !c.view.many) }}
                  </p>
                  <p v-if="c.unroll" class="ends">
                    Drawn as if the cone were cut open down one spoke and laid flat: each column is one of the six
                    spokes, base at the bottom, tip at the top. Each spoke has nine spots; fill the top eight and leave
                    the bottom spot empty. Data enters at the string's male plug. Its first {{ MINITREE_HIDDEN }} pixels
                    tuck in under the base, out of sight, and stay dark in the show. Pixel
                    {{ MINITREE_HIDDEN + 1 }} goes in the lowest filled spot of spoke 1, the string runs up to the tip,
                    across the top to spoke 2 and down it, up spoke 3, and so on round the tree. Spoke 6 ends at its
                    lowest filled spot, so each tree takes one uncut string of {{ c.parts[0].pixels }} and its OUT
                    pigtail goes on to the next tree.
                  </p>
                  <p v-if="c.view.many" class="ends">
                    Strand 1's IN comes from the box on a {{ c.props[0].run }} m extension. The odd strands run up from
                    the base ring to the hub and the even strands back down, so each 1 m extension to the next strand
                    stays at the ring or the hub. Strand {{ c.props.length }}'s OUT goes on to the star.
                  </p>
                  <p v-if="c.props[0].id === 'wreath-left'" class="ends">
                    No wire crosses an opening. The IN lead comes up behind the lower-left bridge to pixel 1 on the
                    inner ring, the hop from the inner ring to the outer one (pixel 14 to 15) rides behind the same
                    bridge, and the outer ring ends at the bottom, next to the bow. The bow's two inner pixels stay
                    behind the board: their holes hold ring pixels.
                  </p>
                </template>
              </figcaption>
            </figure>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>

<style scoped>
.rules {
  padding: 18px 22px;
  margin: 26px 0 8px;
}
.rules ul {
  margin: 10px 0 0;
  padding-left: 18px;
  color: #a3b3c3;
  font-size: 13px;
  line-height: 1.65;
}
.rules b {
  color: #dbe3ea;
  font-weight: 500;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  font-size: 12px;
  color: #a3b3c3;
}
.legend span {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.legend .dot {
  display: inline-block;
  width: 11px;
  height: 11px;
  border-radius: 50%;
}
.legend .line {
  display: inline-block;
  width: 22px;
  height: 2px;
  background: #f6c75a;
}
.legend .line.dashed {
  height: 0;
  background: none;
  border-top: 2px dashed currentColor;
}
.zone-head {
  margin: 34px 0 12px;
}
.port-card {
  padding: 18px 20px;
  margin-bottom: 14px;
}
.port-card h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.port-dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
.dim {
  color: #8397a9;
  font-weight: 400;
  font-size: 12px;
}
.chain {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  list-style: none;
  padding: 0;
  margin: 4px 0 14px;
  font-size: 12px;
}
.chain li {
  padding: 3px 8px;
  border-radius: 6px;
  background: #ffffff0d;
  color: #dbe3ea;
}
.chain li.box {
  background: #efc19722;
  color: var(--gold-soft);
}
.chain li.hop {
  background: none;
  color: #6f8597;
  padding: 0 2px;
  font-size: 10px;
}
.chain li.hop::before {
  content: '→ ';
}
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
  gap: 12px;
}
.pcard {
  margin: 0;
  padding: 12px;
  border-radius: 12px;
  background: #0b132466;
  border: 1px solid #ffffff0d;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pcard.wide {
  grid-column: 1/-1;
}
.pcard.big {
  grid-column: span 2;
}
.svg-scroll {
  overflow-x: auto;
  display: flex;
  justify-content: center;
}
.pcard.wide .svg-scroll {
  justify-content: flex-start;
}
svg {
  display: block;
  max-width: none;
}
.pcard:not(.wide) svg {
  max-width: 100%;
  height: auto;
}
.board {
  fill: #ffffff17;
  stroke: #ffffff30;
  stroke-width: 1;
}
.frame {
  fill: none;
  stroke: #ffffff1c;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.bulb {
  fill: #f6efe2;
}
.drop {
  fill: #f6efe288;
}
.end-dot {
  stroke: #0b1324;
  stroke-width: 2;
}
.t-end {
  font-size: 11px;
  font-weight: 700;
  paint-order: stroke;
  stroke: #0b1324;
  stroke-width: 3px;
}
.t-num {
  font-size: 8px;
  fill: #8fa3b5;
  paint-order: stroke;
  stroke: #0b1324;
  stroke-width: 2px;
}
.t-strand {
  font-size: 9px;
  font-weight: 600;
  fill: #dbe3ea;
  paint-order: stroke;
  stroke: #0b1324;
  stroke-width: 2.5px;
}
.t-inj {
  font-size: 10px;
  font-weight: 700;
  paint-order: stroke;
  stroke: #0b1324;
  stroke-width: 3px;
}
.legend .bolt {
  font-style: normal;
}
.chain li.inj {
  background: #ffe14d22;
  color: #ffe14d;
  padding: 3px 5px;
}
.chain .inj-in {
  color: #ffe14d;
  font-weight: 700;
}
.inj-note {
  margin: 0;
}
.t-jump {
  font-size: 9px;
  paint-order: stroke;
  stroke: #0b1324;
  stroke-width: 2px;
}
figcaption {
  font-size: 12px;
  color: #cbd6df;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
figcaption strong {
  font-weight: 600;
  color: #f1f4f7;
  font-size: 13px;
}
.ends {
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
  color: #a3b3c3;
  line-height: 1.55;
}
.ends li + li {
  margin-top: 3px;
}
@media (max-width: 720px) {
  .cards {
    grid-template-columns: 1fr;
  }
  .pcard.big {
    grid-column: auto;
  }
  .rules {
    padding: 16px;
  }
}
</style>
