<script setup>
// On the Pi there is only the song page, so there is nothing to choose.
const { public: site, app } = useRuntimeConfig();
</script>

<template>
  <header class="app-header">
    <div class="bar">
      <a class="brand" :href="site.home ? app.baseURL : '/'">
        <span class="mark"><UIcon name="i-lucide-snowflake" /></span>
        <span class="word">Winterlight</span>
      </a>
      <div class="bar-end">
        <slot />
        <SiteMenu v-if="!site.home" />
      </div>
    </div>
    <StringLights class="header-garland" :count="36" />
  </header>
</template>

<style scoped>
/* The header (brand and menu) stays at the top of the window while the page scrolls. */
.app-header {
  position: sticky;
  top: 0;
  z-index: 5;
  flex-shrink: 0;
  background: linear-gradient(180deg, #0b1324f2, #0b1324c4);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid #ffffff0d;
}
.bar {
  height: 68px;
  padding: 0 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.bar-end {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.brand {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 12px;
  color: inherit;
  text-decoration: none;
}
.mark {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  font-size: 21px;
  color: #ffd9a8;
  background: radial-gradient(circle at 30% 25%, #e5484d55, transparent 60%), linear-gradient(145deg, #1c2a44, #121c30);
  border: 1px solid #efc19733;
  box-shadow:
    0 0 18px #efc19722,
    inset 0 1px 0 #ffffff14;
}
.mark :deep(svg) {
  animation: spin 24s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
.word {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 23px;
  letter-spacing: -0.4px;
  color: #f6efe2;
  line-height: 1;
}
.header-garland {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% - 4px);
  z-index: 4;
  height: 22px;
}
@media (max-width: 720px) {
  .bar {
    height: 60px;
    padding: 0 16px;
    gap: 10px;
  }
  .bar-end {
    gap: 8px;
  }
  .word {
    font-size: 20px;
  }
  .mark {
    width: 34px;
    height: 34px;
    font-size: 18px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .mark :deep(svg) {
    animation: none;
  }
}
</style>
