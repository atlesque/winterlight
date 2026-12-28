<script setup>
// What a song's lights do when (src/autoseq/plan.js): a row with the parts of the song, and one for every player with
// its colours and moves. Click to go there. The page's animation loop calls update() with the time.
const props = defineProps({ plan: { type: Object, required: true } });
const emit = defineEmits(['seek']);
const open = ref(true),
  scroller = ref(),
  names = ref(),
  tracks = ref(),
  head = ref();

const css = ([r, g, b]) => `rgb(${[r, g, b].map(v => Math.round(255 * v)).join(' ')})`,
  // Two colours as they are on a prop: mostly the first. The three of the words share the height.
  paint = colors => {
    if (colors.length === 1) return css(colors[0]);
    const edges = colors.length === 2 ? [0, 72, 100] : colors.map((_, k) => (100 * k) / colors.length).concat(100);
    return `linear-gradient(${colors.map((c, k) => `${css(c)} ${edges[k]}% ${edges[k + 1]}%`).join(', ')})`;
  },
  place = ({ from, to }) => ({
    left: `${(100 * from) / props.plan.seconds}%`,
    width: `${(100 * (to - from)) / props.plan.seconds}%`,
  }),
  WIDE = 0.035; // of the song: enough room for a name

// The time in which a player keeps the same move, over changes of colour and short rests.
const movesOf = spans => {
  const out = [];
  for (const s of spans) {
    const last = out.at(-1);
    if (last?.move === s.move && s.from - last.to < 3) last.to = s.to;
    else out.push({ from: s.from, to: s.to, move: s.move });
  }
  return out;
};
const rows = computed(() =>
  props.plan.players
    .filter(p => p.spans.length)
    .map(p => ({
      ...p,
      blocks: p.spans.map(s => ({ ...place(s), background: paint(s.colors) })),
      moves: movesOf(p.spans).map(m => ({
        style: place(m),
        text: (m.to - m.from) / props.plan.seconds > WIDE ? m.move : '',
        title: `${p.name}, ${p.plays.toLowerCase()}: ${m.move.toLowerCase()}, ${formatTime(m.from)} to ${formatTime(m.to)}`,
      })),
    })),
);
const parts = computed(() =>
  props.plan.parts.map(p => ({
    label: p.label,
    style: place(p),
    // How big a moment it is, as height.
    fill: { height: `${Math.round(30 + 70 * p.level)}%`, background: paint(p.colors) },
    title: `Part ${p.label}, ${formatTime(p.from)} to ${formatTime(p.to)}`,
  })),
);

// A finger that moves scrolls the timeline, so there only a tap counts.
function seek(e) {
  if (e.type !== 'click' && (e.pointerType === 'touch' || !(e.buttons & 1))) return;
  const { left, width } = tracks.value.getBoundingClientRect();
  emit('seek', Math.max(0, Math.min(0.9999, (e.clientX - left) / width)) * props.plan.seconds);
}
// On a narrow screen the timeline scrolls along when the playhead leaves the view, unless somebody scrolled it away.
let inView = true,
  scrolled = 0;
function update(t) {
  if (!head.value) return;
  const part = Math.min(1, t / props.plan.seconds),
    box = scroller.value,
    room = box.clientWidth - names.value.offsetWidth,
    x = part * tracks.value.offsetWidth - box.scrollLeft,
    now = x >= 0 && x <= room;
  head.value.style.left = `${100 * part}%`;
  if (inView && !now && box.scrollLeft === scrolled) box.scrollLeft += x;
  else inView = now;
  scrolled = box.scrollLeft;
}
defineExpose({ update });
</script>

<template>
  <section class="song-timeline" aria-label="Timeline">
    <div class="top">
      <button type="button" class="fold" :aria-expanded="open" @click="open = !open">
        <UIcon :name="open ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'" /> Timeline
      </button>
      <InfoTip
        text="Parts with the same letter sound alike and share their colours and animations. The higher a part, the more props play. Each row below is an instrument with its props. Click to go to a moment."
        label="About the timeline"
      />
    </div>
    <div v-if="open" ref="scroller" class="scroll">
      <div ref="names" class="names">
        <div class="name part">Parts</div>
        <div v-for="row in rows" :key="row.name" class="name">
          <b>{{ row.name }}</b> <span>{{ row.plays }}</span>
        </div>
      </div>
      <div ref="tracks" class="tracks" @pointerdown="seek" @pointermove="seek" @click="seek">
        <div class="track part">
          <div v-for="(p, i) in parts" :key="i" class="block" :style="p.style" :title="p.title">
            <i :style="p.fill" /><b>{{ p.label }}</b>
          </div>
        </div>
        <div v-for="row in rows" :key="row.name" class="track">
          <i v-for="(b, i) in row.blocks" :key="i" :style="b" />
          <span v-for="(m, i) in row.moves" :key="`m${i}`" :style="m.style" :title="m.title"
            ><b v-if="m.text">{{ m.text }}</b></span
          >
        </div>
        <div ref="head" class="head" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.song-timeline {
  flex-shrink: 0;
  margin: 0 16px 12px;
  padding: 6px 16px 8px;
  border-radius: 14px;
  background: var(--glass-strong);
  border: 1px solid var(--hairline);
}
.top {
  display: flex;
  align-items: center;
  gap: 6px;
}
.fold {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 0;
  font-size: 12px;
  color: #b8c7d3;
  cursor: pointer;
}
.scroll {
  display: flex;
  margin-top: 4px;
  overflow-x: auto;
}
.names {
  flex: none;
  position: sticky;
  left: 0;
  z-index: 2;
  width: 190px;
  background: #101a29;
}
.name,
.track {
  height: 17px;
  margin-bottom: 2px;
}
.name {
  display: flex;
  gap: 6px;
  align-items: center;
  padding-right: 10px;
  font-size: 10.5px;
  white-space: nowrap;
  color: #8397a7;
}
.name b {
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 500;
  color: #d7e1ea;
}
.name span {
  margin-left: auto;
}
.part {
  height: 24px;
  margin-bottom: 4px;
}
.tracks {
  position: relative;
  flex: 1;
  min-width: 0;
  cursor: pointer;
  touch-action: pan-x pan-y;
  user-select: none;
}
.track {
  position: relative;
  border-radius: 4px;
  overflow: hidden;
  background: #ffffff08;
}
.track > * {
  position: absolute;
  top: 0;
  bottom: 0;
}
.track > i {
  border-left: 1px solid #0c1521;
}
.track > span {
  display: flex;
  align-items: center;
  padding: 0 2px;
}
.track > span b {
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 0 5px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 500;
  line-height: 13px;
  white-space: nowrap;
  color: #fff;
  background: #0c1521c4;
}
.block {
  border-left: 1px solid #0c1521;
}
.block i {
  position: absolute;
  inset: auto 0 0;
  opacity: 0.85;
}
.block b {
  position: absolute;
  left: 5px;
  bottom: 3px;
  font-size: 11px;
  line-height: 1;
  color: #fff;
  text-shadow: 0 0 3px #000;
}
.head {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 2px;
  margin-left: -1px;
  pointer-events: none;
  background: #fff3e0;
  box-shadow: 0 0 6px #000;
}
@media (max-width: 720px) {
  .song-timeline {
    margin: 0 10px 10px;
    padding: 6px 12px 8px;
  }
  .names {
    width: 118px;
  }
  .name span {
    display: none;
  }
  .tracks {
    flex: none;
    width: 1600px;
  }
}
</style>
