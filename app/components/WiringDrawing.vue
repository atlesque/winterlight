<script setup>
// An interactive wiring drawing (src/wiring/drawings). Point at, tap or tab to
// a wire, port, fuse or part to light up its whole trace and dim the rest; tap
// again or press Escape to let go. `focus` lights traces from outside, for
// example from a hovered row in a wire table. What is pointed at shows in a
// tip next to the pointer, so a long or wrapping label never moves the page.
// The legend, a one-line summary with its notes in an info popover, and any
// port or fuse lists are HTML around the drawing, at the page's type size, so
// the SVG holds only the drawing and can take the full width.
import { computed, nextTick, ref, watch } from 'vue';

const props = defineProps({
  drawing: { type: Object, required: true },
  focus: { type: Array, default: null },
  label: { type: String, default: '' },
});
const items = props.drawing.items;
const hover = ref(-1),
  pinned = ref(-1),
  rowNets = ref(null);
const netsOf = i => (i < 0 ? null : items[i].hl || items[i].nets);
const active = computed(() => {
  const n = netsOf(pinned.value) || netsOf(hover.value) || rowNets.value || (props.focus?.length ? props.focus : null);
  return n ? new Set(n) : null;
});
const lit = it => it.nets?.some(n => active.value.has(n));
const cls = it => {
  const c = [it.cls];
  if (it.nets) c.push('hot');
  if (active.value && it.nets) c.push(lit(it) ? 'on' : 'off');
  else if (active.value) c.push('rest');
  return c;
};
// The tip's anchor, in px from the stage's top left; null puts it at the top.
const stage = ref(null),
  tip = ref(null),
  at = ref(null),
  pinAt = ref(null);
const pointAt = (x, y) => {
  const r = stage.value?.getBoundingClientRect();
  return r ? { x: x - r.left, y: y - r.top } : null;
};
const elAt = el => {
  const b = el.getBoundingClientRect();
  return pointAt(b.left + b.width / 2, b.top + b.height / 2);
};
const indexOf = e => {
  const el = e.target.closest?.('[data-i]');
  return el ? Number(el.dataset.i) : -1;
};
const onOver = e => {
  hover.value = indexOf(e);
};
const onMove = e => {
  if (e.pointerType === 'mouse' || e.pointerType === 'pen') at.value = pointAt(e.clientX, e.clientY);
};
const onLeave = () => {
  hover.value = -1;
};
const onClick = e => {
  const i = indexOf(e);
  pinned.value = i < 0 || i === pinned.value ? -1 : i;
  pinAt.value = pinned.value < 0 ? null : pointAt(e.clientX, e.clientY);
};
const onKey = (e, i) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    pinned.value = pinned.value === i ? -1 : i;
    pinAt.value = pinned.value < 0 ? null : elAt(e.currentTarget);
  }
};
const onFocus = (e, i) => {
  hover.value = i;
  at.value = elAt(e.currentTarget);
};
const clear = () => {
  pinned.value = -1;
  hover.value = -1;
  pinAt.value = null;
};
// Keep the tip inside the stage: right of and below the anchor, flipped left
// or above when it would run off the edge.
const tipStyle = ref({});
const place = async () => {
  await nextTick();
  const a = pinned.value >= 0 ? pinAt.value : hover.value >= 0 ? at.value : null;
  const s = stage.value,
    t = tip.value;
  if (!s || !t) return;
  const W = s.clientWidth,
    H = s.clientHeight,
    w = t.offsetWidth,
    h = t.offsetHeight,
    gap = 14;
  if (!a) {
    tipStyle.value = { left: '8px', top: '8px' };
    return;
  }
  let x = a.x + gap,
    y = a.y + gap;
  if (x + w > W - 8) x = Math.max(8, a.x - gap - w);
  if (y + h > H - 8) y = Math.max(8, a.y - gap - h);
  tipStyle.value = { left: `${x}px`, top: `${y}px` };
};
watch([hover, pinned, at, pinAt], place);
const rowOn = r => {
  rowNets.value = r.hl || r.nets;
};
const rowOff = () => {
  rowNets.value = null;
};
// The info line: what is pointed at, and the traces it lights.
const info = computed(() => {
  const i = pinned.value >= 0 ? pinned.value : hover.value;
  if (i < 0 && !props.focus?.length) return null;
  const nets = i >= 0 ? netsOf(i) : props.focus;
  const label = i >= 0 ? items[i].label || '' : '';
  const traces = nets.map(n => props.drawing.traces[n]).filter(Boolean);
  return { label, traces: label && traces.length === 1 && label === traces[0] ? [] : traces };
});
</script>

<template>
  <div class="wd" :class="{ pinned: pinned >= 0 }" @keydown.esc="clear">
    <ul v-if="drawing.key?.length" class="wd-key" aria-label="Wire colours and voltages">
      <li v-for="r in drawing.key" :key="r.text">
        <svg class="wd-swatch" viewBox="0 0 40 12" width="40" height="12" aria-hidden="true">
          <path
            :class="['wire', r.cls]"
            d="M3,6 L37,6"
            :stroke-width="r.sw"
            :stroke="r.stroke"
            :stroke-dasharray="r.dash"
          />
        </svg>
        <span>{{ r.text }}</span>
      </li>
    </ul>
    <p v-if="drawing.about" class="wd-about">
      <span>{{ drawing.about }}</span>
      <InfoTip v-if="drawing.notes?.length" :label="`About the ${drawing.title.toLowerCase()} layout`">
        <div class="wd-notes">
          <section v-for="n in drawing.notes" :key="n.title" :class="n.tone">
            <h4>{{ n.title }}</h4>
            <p>{{ n.text }}</p>
          </section>
        </div>
      </InfoTip>
    </p>
    <div ref="stage" class="wd-stage">
      <div v-if="info" ref="tip" class="wd-tip" :class="{ pinned: pinned >= 0 }" :style="tipStyle" aria-live="polite">
        <b v-if="info.label">{{ info.label }}</b>
        <span v-for="t in info.traces" :key="t" class="wd-trace">{{ t }}</span>
        <button v-if="pinned >= 0" type="button" class="wd-clear" @click="clear">Clear</button>
      </div>
      <div class="wd-scroll" tabindex="-1">
        <svg
          :viewBox="`0 0 ${drawing.width} ${drawing.height}`"
          :width="drawing.width"
          :height="drawing.height"
          role="group"
          :aria-label="label || drawing.title"
          font-family="DM Sans Variable, ui-sans-serif, system-ui, sans-serif"
          @pointerover="onOver"
          @pointermove="onMove"
          @pointerleave="onLeave"
          @click="onClick"
        >
          <component
            :is="it.tag"
            v-for="(it, i) in items"
            :key="i"
            v-bind="it.attrs"
            :class="cls(it)"
            :data-i="it.nets ? i : undefined"
            :tabindex="it.nets && it.label ? 0 : undefined"
            :role="it.nets && it.label ? 'button' : undefined"
            :aria-label="it.nets && it.label ? it.label : undefined"
            :aria-pressed="it.nets && it.label ? pinned === i : undefined"
            @focus="it.nets ? onFocus($event, i) : null"
            @blur="it.nets ? (hover = -1) : null"
            @keydown="it.nets ? onKey($event, i) : null"
          >
            {{ it.text }}
          </component>
        </svg>
      </div>
    </div>
    <div v-if="drawing.lists?.length" class="wd-lists">
      <section v-for="l in drawing.lists" :key="l.title">
        <h4>
          {{ l.title }}<small v-if="l.sub">{{ l.sub }}</small>
        </h4>
        <ul>
          <li
            v-for="r in l.rows"
            :key="r.text"
            tabindex="0"
            :aria-label="r.label"
            @mouseenter="rowOn(r)"
            @mouseleave="rowOff"
            @focus="rowOn(r)"
            @blur="rowOff"
          >
            <i v-if="r.swatch" class="wd-dot" :style="{ background: r.swatch }" />{{ r.text }}
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped>
.wd {
  --d-text: #e6edf3;
  --d-muted: #8ea0b4;
  --d-warn: #ff8a8f;
  --d-panel: #101a2b;
  --d-panel-line: rgb(255 255 255 / 0.12);
  --d-psu: #2b3a4f;
  --d-psu-line: #5b7088;
  --d-vent: #38495f;
  --d-plate: #1b2838;
  --d-plate-line: #3a4d63;
  --d-grid: #24344a;
  --d-shell: #0b0f16;
  --d-shell-in: #141c28;
  --d-wood: #3a2e1d;
  --d-wood-line: #6b5532;
  --d-wood-grid: #4a3b25;
  --d-holder: #3a3118;
  --d-holder-line: #c9a227;
  --d-fuse: #f2c94c;
  --d-fuse-empty: #2a3242;
  --d-board: #1f6f43;
  --d-board-line: #0d3d24;
  --d-jack: #2e7d32;
  --d-ac: #5a3f22;
  --d-pe: #24502b;
  --d-neg: #323b48;
  --d-pos: #5a2427;
  --w-mains: #b07a43;
  --w-brown: #a0703f;
  --w-blue: #3b82f6;
  --w-pe: #4ade80;
  --w-pos: #f04438;
  --w-neg: #0a0d12;
  --w-neg-halo: #c9d4df;
  --w-net: #4a9dff;
  --w-data: #b48cff;
  --w-audio: #9aa5b1;
  --d-carried: #1f4d33;
  --d-new: #1b2433;
  margin: 4px 0 14px;
}
:root:not(.dark) .wd {
  --d-text: #111827;
  --d-muted: #556170;
  --d-warn: #b42318;
  --d-panel: #f6f7f9;
  --d-panel-line: #d9dee4;
  --d-psu: #c3c9cf;
  --d-psu-line: #555;
  --d-vent: #adb4bb;
  --d-plate: #dfe3e7;
  --d-plate-line: #9aa3ab;
  --d-grid: #cdd3d8;
  --d-shell: #2b2b2b;
  --d-shell-in: #3a3a3a;
  --d-wood: #e9d8b4;
  --d-wood-line: #a88a55;
  --d-wood-grid: #dcc79c;
  --d-holder: #fffbe6;
  --d-fuse-empty: #eee;
  --d-ac: #fde7c8;
  --d-pe: #e3f3dc;
  --d-neg: #e5e7eb;
  --d-pos: #fde2e0;
  --w-neg: #111;
  --w-neg-halo: transparent;
  --d-carried: #c7f0d0;
  --d-new: #fff;
}
.wd-key {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 22px;
  margin: 0 0 10px;
  padding: 0;
  list-style: none;
  font-size: 13px;
  line-height: 1.5;
  color: var(--d-text);
}
.wd-key li {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.wd-swatch {
  display: block;
  width: 40px;
  min-width: 0;
  height: 12px;
  flex-shrink: 0;
  overflow: visible;
}
.wd-about {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--d-muted);
}
.wd-notes {
  max-width: 380px;
  padding: 12px 14px;
  display: grid;
  gap: 10px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--ui-text-toned);
}
.wd-notes h4 {
  margin: 0 0 2px;
  font-size: 13px;
  font-weight: 650;
  color: var(--ui-text-highlighted);
}
.wd-notes p {
  margin: 0;
}
.wd-notes .warn h4 {
  color: var(--d-warn);
}
.wd-notes .muted {
  opacity: 0.8;
}
.wd-lists {
  display: flex;
  flex-wrap: wrap;
  gap: 14px 40px;
  margin-top: 12px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--d-text);
}
.wd-lists h4 {
  margin: 0 0 4px;
  font-size: 13px;
  font-weight: 650;
}
.wd-lists h4 small {
  margin-left: 8px;
  font-weight: 400;
  color: var(--d-muted);
}
.wd-lists ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.wd-lists li {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 6px;
  margin: 0 -6px;
  border-radius: 6px;
  cursor: default;
}
.wd-lists li:hover,
.wd-lists li:focus-visible {
  background: var(--d-panel);
  outline: none;
}
.wd-dot {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  flex-shrink: 0;
}
/* Floats over the drawing, so its size never moves the page. */
.wd-stage {
  position: relative;
}
.wd-tip {
  position: absolute;
  z-index: 2;
  max-width: min(360px, calc(100% - 16px));
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--d-panel);
  border: 1px solid var(--d-panel-line);
  box-shadow: 0 6px 24px rgb(0 0 0 / 0.35);
  font-size: 13px;
  line-height: 1.45;
  color: var(--d-text);
  pointer-events: none;
}
.wd-tip.pinned {
  pointer-events: auto;
}
.wd-tip b {
  font-weight: 650;
}
.wd-trace {
  color: var(--d-muted);
}
.wd-clear {
  margin-top: 6px;
  font-size: 12px;
  padding: 4px 10px;
  min-height: 30px;
  border-radius: 8px;
  border: 1px solid var(--d-panel-line);
  background: transparent;
  color: var(--d-text);
}
.wd-clear:focus-visible {
  outline: 2px solid var(--gold, #efc197);
  outline-offset: 2px;
}
.wd-scroll {
  overflow-x: auto;
  border-radius: 12px;
  scrollbar-width: thin;
  background: var(--d-panel);
  border: 1px solid var(--d-panel-line);
}
.wd-scroll > svg {
  display: block;
  width: 100%;
  min-width: 760px;
  height: auto;
}
.wd-scroll > svg :deep(*) {
  transition: opacity 0.15s ease;
}
.hot {
  cursor: pointer;
}
/* Plain labels let the pointer through to the part under them. */
text:not(.hot) {
  pointer-events: none;
}
.hot:focus {
  outline: none;
}
.hot:focus-visible {
  outline: 2px solid var(--gold, #efc197);
  outline-offset: 2px;
}
.off {
  opacity: 0.12;
}
.rest {
  opacity: 0.45;
}
.on.wire {
  filter: drop-shadow(0 0 3px rgb(255 255 255 / 0.45));
}
text.on {
  font-weight: 700;
}

/* text */
.tx {
  fill: var(--d-text);
}
.muted {
  fill: var(--d-muted);
}
.warn {
  fill: var(--d-warn);
}
.on-board {
  fill: #fff;
}
.on-board-muted {
  fill: #d7f5e3;
}
.on-fuse,
.on-port,
.on-wago,
.on-chain {
  fill: #111;
}
.tag-tx {
  fill: var(--d-text);
}
.edge-tx {
  fill: var(--d-wood-line);
}
/* parts */
.blk {
  fill: var(--d-panel);
  stroke-width: 2;
}
.mains-blk {
  stroke: #ff9a2e;
}
.net-blk {
  stroke: var(--w-net);
}
.legend {
  fill: transparent;
  stroke: var(--d-panel-line);
}
.psu {
  fill: var(--d-psu);
  stroke: var(--d-psu-line);
  stroke-width: 2;
}
.vent {
  stroke: var(--d-vent);
  stroke-width: 5;
  stroke-linecap: round;
}
.term {
  stroke: var(--d-psu-line);
}
.term-ac {
  fill: var(--d-ac);
}
.term-pe {
  fill: var(--d-pe);
}
.term-neg {
  fill: var(--d-neg);
}
.term-pos {
  fill: var(--d-pos);
}
.holder {
  fill: var(--d-holder);
  stroke: var(--d-holder-line);
  stroke-width: 2;
}
.fuse {
  fill: var(--d-fuse);
  stroke: #333;
}
.fuse-empty {
  fill: var(--d-fuse-empty);
  stroke: var(--d-psu-line);
}
.baldrick {
  fill: var(--d-board);
  stroke: var(--d-board-line);
  stroke-width: 2;
}
.jack {
  fill: var(--d-jack);
  stroke: #fff;
}
.lan-sock {
  fill: #cfe3ff;
  stroke: #fff;
}
.port {
  fill: var(--d-panel);
  stroke: var(--d-text);
}
.port-used {
  stroke: #fff;
}
.port-free {
  fill: #3d8b5f;
  stroke: #fff;
}
.plug {
  fill: var(--w-data);
}
.chain {
  stroke: var(--d-muted);
}
.chain.carried {
  fill: var(--d-carried);
}
.chain.new {
  fill: var(--d-new);
}
.chain + text,
.on-chain {
  fill: var(--d-text);
}
.bracket {
  fill: none;
  stroke: #5ec8f0;
  stroke-width: 2;
}
.shell {
  fill: var(--d-shell);
  stroke: #000;
  stroke-width: 3;
}
.shell-in {
  fill: var(--d-shell-in);
}
.plate {
  fill: var(--d-plate);
  stroke: var(--d-plate-line);
  stroke-width: 2;
}
.grid {
  stroke: var(--d-grid);
}
.dim {
  stroke: var(--d-muted);
}
.wood {
  fill: var(--d-wood);
  stroke: var(--d-wood-line);
  stroke-width: 3;
}
.grid-wood {
  stroke: var(--d-wood-grid);
}
.edge {
  fill: var(--d-wood-line);
}
.gelbox {
  fill: #8f969c;
  stroke: #444;
  stroke-width: 2;
}
.gelbox-top {
  fill: #a9b0b5;
  stroke-dasharray: 5 3;
}
.wago {
  fill: #f4f4f4;
  stroke-width: 3;
}
.wago.w-brown {
  stroke: var(--w-brown);
}
.wago.w-blue {
  stroke: var(--w-blue);
}
.wago.w-pe {
  stroke: var(--w-pe);
}
.wago-tag {
  fill: #fff;
  stroke-width: 2;
}
.core-dot {
  fill: #1b1f24;
  stroke: #fff;
  stroke-width: 1;
}
.on-gel {
  fill: #1b1f24;
}
.wago-tag.pos {
  stroke: var(--w-pos);
}
.wago-tag.neg {
  stroke: #111;
}
.gland {
  fill: #555;
}
.gland-blank {
  fill: none;
  stroke: var(--d-muted);
  stroke-width: 2;
  stroke-dasharray: 5 4;
}
.gland-pilot {
  fill: var(--d-muted);
}
.pi {
  fill: #333;
  stroke: #111;
  stroke-width: 2;
}
.sound {
  fill: #777;
  stroke: #333;
}
.socket {
  fill: var(--d-panel);
  stroke: var(--d-muted);
}
.swatch {
  stroke: none;
}
.tag {
  fill: var(--d-panel);
  stroke-width: 1.5;
  stroke: var(--d-muted);
}
.tag.w-pos {
  stroke: var(--w-pos);
}
.tag.w-mains {
  stroke: var(--w-mains);
}
.tag.w-neg {
  stroke: var(--w-neg-halo);
}
/* wires */
.wire {
  fill: none;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.w-mains {
  stroke: var(--w-mains);
}
.w-brown {
  stroke: var(--w-brown);
}
.w-blue {
  stroke: var(--w-blue);
}
.w-pe {
  stroke: var(--w-pe);
  stroke-dasharray: 10 6;
}
.w-pos {
  stroke: var(--w-pos);
}
.w-neg {
  stroke: var(--w-neg);
  paint-order: stroke;
  filter: drop-shadow(0 0 1.2px var(--w-neg-halo)) drop-shadow(0 0 0.6px var(--w-neg-halo));
}
.w-net {
  stroke: var(--w-net);
}
.w-data:not([stroke]) {
  stroke: var(--w-data);
}
.w-inj {
  stroke: var(--w-pos);
  stroke-dasharray: 7 3;
}
.w-audio {
  stroke: var(--w-audio);
}
.w-thin {
  stroke: var(--d-muted);
}
.w-arrow {
  stroke: var(--d-muted);
  stroke-width: 2;
}
</style>
