// Builds the song page (app/pages/songs.vue) for the Raspberry Pi: one folder of files that its web server shows
// next to the Falcon Player, at http://fpp.local/winterlight/. See docs/song-page.md.
//
//   node tools/pi/build.mjs && node tools/pi/install.mjs
//
// It takes the networks that listen to a song from work/models/listen.bin (tools/autoseq/models.py).
import { cpSync, existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url)),
  site = join(root, 'work/pi/site'),
  out = join(root, 'work/pi/winterlight');

if (!existsSync(join(root, 'work/models/listen.bin'))) {
  console.error('work/models/listen.bin is missing. Make it with: python tools/autoseq/models.py');
  process.exit(1);
}
execFileSync('npx', ['nuxt', 'generate'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, WINTERLIGHT_HOME: '1', NUXT_APP_BASE_URL: '/winterlight/' },
});
rmSync(out, { recursive: true, force: true });
// Only what the page needs; the site's other files, such as its videos, stay off the Pi.
for (const name of ['index.html', '_nuxt', '_payload.json', 'models', 'favicon.svg', 'apple-touch-icon.png'])
  if (existsSync(join(site, name))) cpSync(join(site, name), join(out, name), { recursive: true });
const size = readdirSync(out, { recursive: true }).reduce((n, f) => n + statSync(join(out, f)).size, 0);
// macOS would add its own ._ files.
execFileSync('tar', ['--no-xattrs', '-czf', 'winterlight.tgz', 'winterlight'], {
  cwd: join(root, 'work/pi'),
  env: { ...process.env, COPYFILE_DISABLE: '1' },
});
console.log(`work/pi/winterlight is ready: ${(size / 1e6).toFixed(1)} MB`);
