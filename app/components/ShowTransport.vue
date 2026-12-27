<script setup>
// The play bar both show pages share: play/pause, back to the start, optional
// frame stepping, the timeline and the volume. The page's animation loop calls
// update() with the time; the bar moves the slider itself (straight on the DOM,
// so the loop never goes through Vue) and leaves it alone while it is dragged.
defineProps({
  playing: Boolean,
  ready: { type: Boolean, default: true },
  title: { type: String, default: '' },
  time: { type: String, default: '0:00' },
  duration: { type: String, default: '0:00' },
  startLabel: { type: String, default: '0:00' },
  endLabel: { type: String, default: '' },
  max: { type: Number, default: 185 },
  // A frame number shows the frame-step buttons; null hides them.
  frame: { type: String, default: null },
  showVolume: { type: Boolean, default: true },
  playLabel: { type: String, default: 'Play show' },
  pauseLabel: { type: String, default: 'Pause show' },
  restartLabel: { type: String, default: 'Restart show' },
});
const volume = defineModel('volume', { type: Number, default: 35 });
const emit = defineEmits(['toggle', 'restart', 'step', 'seek']);
const timeline = ref();
let scrubbing = false;
const scrubStart = () => {
    scrubbing = true;
  },
  scrubEnd = () => {
    scrubbing = false;
  };

function update(t, d) {
  const el = timeline.value;
  if (!el) return;
  el.max = d;
  if (!scrubbing) el.value = t;
  el.style.setProperty('--progress', `${Math.min(100, (t / d) * 100)}%`);
}
const onInput = e => {
  scrubbing = true;
  emit('seek', +e.target.value);
};
const onChange = e => {
  emit('seek', +e.target.value);
  scrubbing = false;
};

// A drag that ends off the slider still ends the scrub.
onMounted(() => {
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, scrubEnd);
});
onBeforeUnmount(() => {
  for (const type of ['pointerup', 'pointercancel']) removeEventListener(type, scrubEnd);
});
defineExpose({ update, timeline });
</script>

<template>
  <footer class="transport">
    <button
      id="play"
      class="play-button"
      :class="{ playing }"
      :aria-label="playing ? pauseLabel : playLabel"
      :disabled="!ready"
      @click="emit('toggle')"
    >
      <UIcon :name="playing ? 'i-lucide-pause' : 'i-lucide-play'" />
    </button>
    <UButton
      id="restart"
      icon="i-lucide-rotate-ccw"
      color="neutral"
      variant="ghost"
      size="lg"
      :aria-label="restartLabel"
      @click="emit('restart')"
    />
    <div v-if="frame !== null" class="frame-step">
      <UButton
        id="frame-back"
        icon="i-lucide-chevron-left"
        color="neutral"
        variant="soft"
        size="xs"
        aria-label="Back one frame"
        title="Back one frame (←)"
        @click="emit('step', -1)"
      />
      <span id="frame-number" class="frame-number" title="Video frame">{{ frame }}</span>
      <UButton
        id="frame-forward"
        icon="i-lucide-chevron-right"
        color="neutral"
        variant="soft"
        size="xs"
        aria-label="Forward one frame"
        title="Forward one frame (→)"
        @click="emit('step', 1)"
      />
    </div>
    <div class="timeline-wrap">
      <div class="timeline-top">
        <strong id="range-name">{{ title }}</strong
        ><span
          ><b id="time">{{ time }}</b> / <span id="duration">{{ duration }}</span></span
        >
      </div>
      <input
        id="timeline"
        ref="timeline"
        class="timeline"
        type="range"
        aria-label="Show position"
        min="0"
        :max="max"
        step="0.01"
        value="0"
        @pointerdown="scrubStart"
        @input="onInput"
        @change="onChange"
      />
      <div class="timeline-labels">
        <span id="range-start">{{ startLabel }}</span
        ><span id="range-end">{{ endLabel }}</span>
      </div>
    </div>
    <label v-show="showVolume" class="volume" aria-label="Volume"
      ><UIcon name="i-lucide-volume-2" /><USlider
        id="volume"
        v-model="volume"
        :min="0"
        :max="100"
        size="xs"
        aria-label="Volume"
    /></label>
  </footer>
</template>
