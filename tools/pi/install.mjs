// Puts the built song page (tools/pi/build.mjs) on the Raspberry Pi, through the Falcon Player's own web API: uploads
// the page and a small script, and runs the script. That unpacks the page into the folder of its web server, and makes it
// come back by itself when an upgrade of the Pi's system has removed it.
//
//   node tools/pi/install.mjs [--pi http://fpp.local]
//
// Run it again after a change to the page.
import { readFileSync } from 'node:fs';

const arg = process.argv.indexOf('--pi'),
  pi = (arg > 0 ? process.argv[arg + 1] : 'http://fpp.local').replace(/\/$/, ''),
  page = readFileSync(new URL('../../work/pi/winterlight.tgz', import.meta.url)),
  index = readFileSync(new URL('../../work/pi/winterlight/index.html', import.meta.url), 'utf8'),
  script = readFileSync(new URL('./winterlight-page.sh', import.meta.url)),
  CHUNK = 4 * 1024 * 1024;

async function ask(path, options) {
  const response = await fetch(pi + path, options),
    text = await response.text();
  if (!response.ok) throw new Error(`${path} gave ${response.status}: ${text.slice(0, 300)}`);
  return text;
}
async function upload(folder, name, data) {
  for (let at = 0; at < data.length; at += CHUNK)
    await ask(`/api/file/${folder}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/offset+octet-stream',
        'Upload-Offset': String(at),
        'Upload-Length': String(data.length),
        'Upload-Name': name,
      },
      body: data.subarray(at, at + CHUNK),
    });
  console.log(`Uploaded ${name}`);
}

const status = JSON.parse(await ask('/api/system/status'));
if (status.status_name !== 'idle') {
  console.error(`The Falcon Player is ${status.status_name}. Install the page when nothing plays.`);
  process.exit(1);
}
await upload('uploads', 'winterlight.tgz', page);
await upload('scripts', 'winterlight-page.sh', script);
await ask('/api/scripts/winterlight-page.sh/run', { method: 'POST' });
// The Falcon Player runs it in the background. Wait until this very page is there, not one from before.
const shows = async () => {
  const response = await fetch(`${pi}/winterlight/`, { cache: 'no-store' });
  return response.ok && (await response.text()) === index;
};
for (let tries = 0; !(await shows()); tries++) {
  if (tries === 30) {
    console.error(`${pi}/winterlight/ still doesn't show the new page. The script said:`);
    console.error(await ask('/api/file/logs/winterlight-page.log').catch(error => error.message));
    process.exit(1);
  }
  await new Promise(done => setTimeout(done, 1000));
}
console.log((await ask('/api/file/logs/winterlight-page.log')).trim());
console.log(`The song page is at ${pi}/winterlight/`);
