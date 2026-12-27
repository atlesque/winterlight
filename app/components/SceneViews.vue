<script setup>
// The camera buttons over a 3D house: street (or video/front) view, garden and
// yard; a page adds its own extra views in the slot.
defineProps({ streetLabel: { type: String, default: 'Street view' } });
const emit = defineEmits(['view']);
</script>

<template>
  <div class="scene-controls">
    <UButton
      id="view-video"
      size="xs"
      color="neutral"
      variant="soft"
      icon="i-lucide-scan-eye"
      :label="streetLabel"
      @click="emit('view', 'video')"
    />
    <UButton
      id="view-orbit"
      size="xs"
      color="neutral"
      variant="soft"
      icon="i-lucide-trees"
      label="Garden view"
      @click="emit('view', 'orbit')"
    />
    <UButton
      id="view-yard"
      size="xs"
      color="neutral"
      variant="soft"
      icon="i-lucide-footprints"
      label="Yard view"
      @click="emit('view', 'yard')"
    />
    <slot />
  </div>
</template>
