<template>
  <!-- The frame every content page shares: the night sky behind, the sticky header on top. -->
  <div class="page-shell">
    <FestiveSky />
    <AppHeader />
    <slot />
  </div>
</template>
