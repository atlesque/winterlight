<script setup>
import { CORO_SHEETS, SHEET, BAND, HOLE, coroPlaced } from '~~/src/coro.js';

// One coro sheet with its pieces drawn at their real outlines, laid side by
// where the sheet plan puts them (src/coro.js), turned and flipped to nest. The step-by-step guide passes the
// piece being cut (focus, its slot on the sheet) and the pieces already cut.
const props = defineProps({
  sheet: { type: Number, required: true },
  focus: { type: Number, default: null },
  cut: { type: Array, default: () => [] },
  holes: { type: Boolean, default: false },
});
const placed = computed(() => CORO_SHEETS[props.sheet].pieces.map((p, i) => ({ i, ...coroPlaced(p.at) })));
const state = i => (props.focus === i ? 'focus' : props.cut.includes(i) ? 'cut' : props.focus === null ? '' : 'later');
</script>

<template>
  <svg
    class="coro-sheet"
    :viewBox="`-20 -20 ${SHEET.w + 40} ${SHEET.h + 40}`"
    role="img"
    :aria-label="`Sheet ${sheet + 1}`"
  >
    <rect class="board" :width="SHEET.w" :height="SHEET.h" rx="6" />
    <g class="flutes"><line v-for="x in SHEET.w / 50 - 1" :key="x" :x1="x * 50" :x2="x * 50" y1="0" :y2="SHEET.h" /></g>
    <g v-for="a in placed" :key="a.i" :class="['piece', state(a.i)]">
      <g class="band" :stroke-width="BAND">
        <polyline v-for="(l, k) in a.lines" :key="k" :points="l.map(q => q.join(',')).join(' ')" />
      </g>
      <circle v-for="(b, k) in a.bulbs" :key="`b${k}`" class="band-dot" :cx="b[0]" :cy="b[1]" :r="BAND / 2" />
      <template v-if="holes && focus === a.i">
        <circle v-for="(s, k) in a.spots" :key="`s${k}`" class="hole" :cx="s[0]" :cy="s[1]" :r="HOLE / 2 + 3" />
      </template>
    </g>
  </svg>
</template>

<style scoped>
.coro-sheet {
  width: 100%;
  height: auto;
  display: block;
}
.board {
  fill: #ffffff08;
  stroke: #ffffff30;
  stroke-width: 3;
}
.flutes line {
  stroke: #ffffff0c;
  stroke-width: 2;
}
.band {
  fill: none;
  stroke: #e8e6dfcc;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.band-dot {
  fill: #e8e6dfcc;
}
.piece {
  transition: opacity 0.3s;
}
.piece.later {
  opacity: 0.28;
}
.piece.cut {
  opacity: 0.5;
}
.piece.cut .band {
  stroke: #7fd0a0;
}
.piece.cut .band-dot {
  fill: #7fd0a0;
}
.piece.focus .band {
  stroke: #f0c49a;
}
.piece.focus .band-dot {
  fill: #f0c49a;
}
.hole {
  fill: #0d1626;
  stroke: #fbf4e8;
  stroke-width: 4;
}
</style>
