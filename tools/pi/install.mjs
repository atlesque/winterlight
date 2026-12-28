// Puts the built song page (tools/pi/build.mjs) on the Raspberry Pi, through the Falcon Player's own web API: uploads
// the page and a small script, and runs the script, which unpacks the page into the folder of its web server.
//
//   node tools/pi/install.mjs [--pi http://fpp.local]
//
// Run it again after a change to the page, or when an update of the Falcon Player has removed it.
import { readFileSync } from 'node:fs';

const arg = process.argv.indexOf('--pi'),
  pi = (arg > 0 ? process.argv[arg + 1] : 'http://fpp.local').replace(/\/$/, ''),
  page = readFileSync(new URL('../../work/pi/winterlight.tgz', import.meta.url)),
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
console.log((await ask('/api/scripts/winterlight-page.sh/run', { method: 'POST' })).trim());
if (!(await ask('/winterlight/')).includes('Winterlight')) throw new Error(`${pi}/winterlight/ shows something else`);
console.log(`The song page is at ${pi}/winterlight/`);
