<script setup>
// The menu button at the top right of every page: opens a small list of the site's pages,
// after the show itself and the runbook in the order the build works through them.
const PAGES = [
  {
    label: 'Light show',
    description: 'The 3D show on both houses',
    icon: 'i-lucide-sparkles',
    to: '/',
    paths: ['/', '/index.html'],
  },
  {
    label: 'Sequences',
    description: 'Idle loop and playlist on our house',
    icon: 'i-lucide-list-music',
    to: '/sequences.html',
    paths: ['/sequences', '/sequences.html'],
  },
  {
    label: 'Blind test',
    description: 'Rate generated sequences',
    icon: 'i-lucide-star',
    to: '/blindtest.html',
    paths: ['/blindtest', '/blindtest.html'],
  },
  {
    label: 'Build runbook',
    description: 'From ordering to the first test run',
    icon: 'i-lucide-list-checks',
    to: '/runbook.html',
    paths: ['/runbook', '/runbook.html'],
  },
  {
    label: 'Measure the house',
    description: 'What to measure, on the 3D model',
    icon: 'i-lucide-ruler',
    to: '/measure.html',
    paths: ['/measure', '/measure.html'],
  },
  {
    label: 'LED cost estimate',
    description: 'LEDs and euro costs per prop',
    icon: 'i-lucide-gift',
    to: '/costs.html',
    paths: ['/costs', '/costs.html'],
  },
  {
    label: 'Wiring plan',
    description: 'Boxes, power and pixel runs',
    icon: 'i-lucide-cable',
    to: '/wiring.html',
    paths: ['/wiring', '/wiring.html'],
  },
  {
    label: 'Pi and controller setup',
    description: 'Falcon Player and the controllers',
    icon: 'i-lucide-cpu',
    to: '/setup.html',
    paths: ['/setup', '/setup.html'],
  },
  {
    label: 'Bench test',
    description: 'Every string through one controller',
    icon: 'i-lucide-plug-zap',
    to: '/bench.html',
    paths: ['/bench', '/bench.html'],
  },
  {
    label: '3D prints',
    description: 'PETG parts for the A1',
    icon: 'i-lucide-printer',
    to: '/print.html',
    paths: ['/print', '/print.html'],
  },
  {
    label: 'Cutting the coro',
    description: 'Templates and how to cut the props',
    icon: 'i-lucide-scissors',
    to: '/cutting.html',
    paths: ['/cutting', '/cutting.html'],
  },
  {
    label: 'Pixel order',
    description: "Where each prop's string starts and ends",
    icon: 'i-lucide-route',
    to: '/pixels.html',
    paths: ['/pixels', '/pixels.html'],
  },
  {
    label: 'Show software',
    description: 'Data, services and the show file',
    icon: 'i-lucide-network',
    to: '/software.html',
    paths: ['/software', '/software.html'],
  },
];
// The song page stands alone on the Pi, where the other pages are links to the public site.
const { public: site, app } = useRuntimeConfig();
const SONGS = {
  label: 'Songs',
  description: 'Turn a song into a light sequence',
  icon: 'i-lucide-music',
  to: app.baseURL,
  current: true,
};
const route = useRoute();
const open = ref(false);
const items = computed(() => [
  (site.home
    ? [SONGS, ...PAGES.map(p => ({ ...p, to: SITE + p.to, current: false }))]
    : PAGES.map(p => ({ ...p, current: p.paths.includes(route.path) }))
  ).map(p => ({ ...p, external: true, class: p.current ? 'is-current' : '' })),
]);
</script>

<template>
  <UDropdownMenu
    v-model:open="open"
    :items="items"
    :content="{ align: 'end', sideOffset: 10 }"
    :external-icon="false"
    :modal="false"
    :ui="{
      content: 'site-menu w-72 p-1.5',
      group: 'p-0',
      item: 'site-menu-item',
      itemLeadingIcon: 'site-menu-icon',
      itemLabel: 'site-menu-label',
      itemDescription: 'site-menu-desc',
    }"
  >
    <button class="menu-button" :class="{ open }" type="button" aria-label="Menu">
      <UIcon :name="open ? 'i-lucide-x' : 'i-lucide-menu'" class="menu-icon" />
      <span class="menu-word">Menu</span>
    </button>
  </UDropdownMenu>
</template>

<style scoped>
.menu-button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
  height: 38px;
  padding: 0 14px 0 12px;
  border-radius: 999px;
  cursor: pointer;
  font-size: 12px;
  color: var(--gold-soft);
  background: linear-gradient(90deg, #f43f4514, #efc19714);
  border: 1px solid #efc19733;
  transition:
    color 0.2s,
    border-color 0.2s,
    box-shadow 0.2s;
}
.menu-button:hover,
.menu-button.open {
  color: var(--gold);
  border-color: #efc19777;
  box-shadow: 0 0 18px #efc19733;
}
.menu-icon {
  width: 17px;
  height: 17px;
}
@media (max-width: 720px) {
  .menu-button {
    height: 34px;
    padding: 0 9px;
  }
  .menu-word {
    display: none;
  }
}
</style>
