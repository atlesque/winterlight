import { fileURLToPath } from 'node:url';

const at = path => fileURLToPath(new URL(path, import.meta.url));
// tools/pi/build.mjs builds the song page (app/pages/songs.vue) on its own, for the Raspberry Pi on the home network.
// The public site leaves that page out: its networks may not be published. `npm run dev` has everything.
const HOME = process.env.WINTERLIGHT_HOME === '1',
  DEV = process.env.NODE_ENV === 'development',
  BASE = process.env.NUXT_APP_BASE_URL ?? '/';

// The site is generated as static files (nuxt generate) into dist/, which
// wrangler.jsonc serves as Cloudflare Workers Static Assets, as before.
export default defineNuxtConfig({
  compatibilityDate: '2026-10-09',
  modules: ['@nuxt/ui'],
  css: ['~/assets/css/main.css'],
  devtools: { enabled: false },
  telemetry: false,
  app: {
    head: {
      htmlAttrs: { lang: 'en', class: 'dark' },
      // viewport-fit=cover exposes the safe-area insets the floating play bar uses on phones.
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
      meta: [{ name: 'theme-color', content: '#0a1120' }],
      link: [
        { rel: 'icon', href: `${BASE}favicon.svg`, type: 'image/svg+xml' },
        { rel: 'apple-touch-icon', href: `${BASE}apple-touch-icon.png` },
      ],
      script: HOME ? [] : [{ src: 'https://tools.atlesque.dev/consent.js', defer: true }],
    },
  },
  runtimeConfig: { public: { home: HOME } },
  hooks: {
    'pages:extend'(pages) {
      if (DEV) return;
      const songs = pages.findIndex(p => p.name === 'songs');
      if (HOME) pages.splice(0, pages.length, { ...pages[songs], path: '/', alias: ['/index.html'] });
      else pages.splice(songs, 1);
    },
  },
  colorMode: { preference: 'dark', fallback: 'dark' },
  // Fonts are self-hosted from @fontsource packages (main.css), so builds need no font API.
  ui: { fonts: false, theme: { colors: ['primary', 'secondary', 'success', 'info', 'warning', 'error', 'neutral'] } },
  // Icons are bundled into the client, so the static site never asks an icon API.
  // The runbook's chapter icons (src/runbook/runbook.js), the 3D prints page's prop
  // icons (src/print/parts.js) and the cutting page's prop icons (src/coro.js) live
  // outside app/, which the scan doesn't see.
  icon: {
    provider: 'none',
    clientBundle: {
      scan: true,
      icons: [
        'lucide:play',
        'lucide:pause',
        'lucide:ruler',
        'lucide:shopping-cart',
        'lucide:package-plus',
        'lucide:truck',
        'lucide:cpu',
        'lucide:hammer',
        'lucide:map-pin',
        'lucide:monitor-cog',
        'lucide:circle-check',
        'lucide:warehouse',
        'lucide:triangle-alert',
        'lucide:house',
        'lucide:tree-pine',
        'lucide:triangle',
        'lucide:candy-cane',
        'lucide:fence',
        'lucide:printer',
        'lucide:circle-dot',
        'lucide:heart-handshake',
        'lucide:star',
      ],
    },
  },
  nitro: {
    preset: 'static',
    output: { publicDir: at(HOME ? './work/pi/site' : './dist') },
    publicAssets: [
      // The detected cue file and the project guides are served from /outputs, as before.
      ...(HOME ? [] : [{ dir: at('./outputs'), baseURL: '/outputs', maxAge: 0 }]),
      ...(HOME || DEV ? [{ dir: at('./work/models'), baseURL: '/models', maxAge: 0 }] : []),
    ],
    prerender: {
      routes: [
        '/',
        '/costs',
        '/runbook',
        '/wiring',
        '/software',
        '/measure',
        '/print',
        '/cutting',
        '/setup',
        '/bench',
        '/pixels',
        '/sequences',
        '/blindtest',
      ].slice(0, HOME ? 1 : undefined),
      autoSubfolderIndex: false,
      crawlLinks: false,
    },
  },
  vite: {
    build: {
      chunkSizeWarningLimit: 900,
    },
  },
});
