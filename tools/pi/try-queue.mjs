// Checks on the real Falcon Player that songs play in the order they were added (src/listen/falcon-player.js), with
// dark, silent songs of 8 seconds. It takes a minute and a half, only runs when nothing plays, and removes all it made.
// Run it after an update of the Falcon Player.
//
//   node tools/pi/try-queue.mjs [--pi http://fpp.local]
import { connect } from '../../src/listen/falcon-player.js';
import { encodeFseq } from '../../src/software/fseq.js';
import { FSEQ_FPS, TOTAL_CHANNELS } from '../../src/software/plan.js';

const arg = process.argv.indexOf('--pi'),
  root = `${(arg > 0 ? process.argv[arg + 1] : 'http://fpp.local').replace(/\/$/, '')}/api`,
  SECONDS = 8,
  LOOP = 'Winterlight test loop',
  SONGS = ['a', 'b', 'c', 'd'].map(n => `Winterlight test song ${n}`),
  wait = ms => new Promise(done => setTimeout(done, ms));

async function ask(path, method = 'GET', body, type = 'application/json') {
  const response = await fetch(root + path, { method, body, ...(body ? { headers: { 'Content-Type': type } } : {}) });
  if (!response.ok) throw new Error(`${method} ${path} gave ${response.status}`);
  const text = await response.text();
  return /^\s*[[{]/.test(text) ? JSON.parse(text) : text;
}
const command = (name, ...args) => ask('/command', 'POST', JSON.stringify({ command: name, args })),
  status = () => ask('/fppd/status');

const pi = await connect(root);
if (!pi) throw new Error(`No Falcon Player at ${root}`);
if ((await status()).status_name !== 'idle') throw new Error('Something is playing. Try again when nothing does.');
const before = await ask('/playlists');

// What has played since the last look, as "loop" or a song's letter.
const played = [];
let begun = Date.now();
async function look() {
  const now = await status(),
    list = now.current_playlist?.playlist,
    what = now.status_name === 'idle' ? 'idle' : list === LOOP ? 'loop' : (now.current_sequence ?? '').slice(-6, -5);
  if (what && what !== played.at(-1)) {
    played.push(what);
    console.log(`${((Date.now() - begun) / 1000).toFixed(1).padStart(6)} s  ${what}  (${list || '-'})`);
  }
  return what;
}
async function until(what) {
  for (const end = Date.now() + 5 * SECONDS * 1000; Date.now() < end; await wait(200))
    if ((await look()) === what) return;
  throw new Error(`${what} never came`);
}
async function add(letter) {
  const place = await pi.enqueue(SONGS['abcd'.indexOf(letter)]),
    { playing, next } = await pi.queue(),
    short = name => name.slice(-1);
  console.log(
    `          added ${letter}, ${place} before it; plays: ${short(playing) || '-'}, waits: ${next.map(short)}`,
  );
}
function check(expected) {
  const fine = played.join(' ') === expected;
  console.log(fine ? `Right: ${expected}` : `WRONG: ${played.join(' ')} instead of ${expected}`);
  if (!fine) process.exitCode = 1;
  played.length = 0;
}

try {
  const dark = Array.from({ length: SECONDS * FSEQ_FPS }, () => new Uint8Array(TOTAL_CHANNELS)),
    sound = Buffer.alloc(44 + SECONDS * 44100 * 4);
  sound.write('RIFF', 0);
  sound.writeUInt32LE(sound.length - 8, 4);
  sound.write('WAVEfmt ', 8);
  [16, 0x20001, 44100, 176400, 0x100004].forEach((v, i) => sound.writeUInt32LE(v, 16 + 4 * i));
  sound.write('data', 36);
  sound.writeUInt32LE(sound.length - 44, 40);
  for (const name of SONGS) {
    const media = `${name}.wav`,
      sequence = `${name}.fseq`;
    await ask(`/sequence/${encodeURIComponent(sequence)}`, 'POST', encodeFseq(dark, { media }), 'text/plain');
    await pi.saveMusic(media, new Blob([sound]));
    await pi.saveSong(name, { sequence, media, seconds: SECONDS });
  }
  await ask(
    `/playlist/${encodeURIComponent(LOOP)}`,
    'POST',
    JSON.stringify({ ...(await ask(`/playlist/${encodeURIComponent(SONGS[0])}`)), name: LOOP }),
  );

  console.log('1. Nothing plays');
  begun = Date.now();
  await add('a');
  await look();
  await add('b');
  await add('c');
  await until('c');
  await until('idle');
  check('a b c idle');

  console.log('2. During a playlist that repeats');
  begun = Date.now();
  await command('Start Playlist', LOOP, 'true', 'false');
  await until('loop');
  await add('a');
  await add('b');
  await until('a');
  await add('c');
  await until('c');
  await add('d');
  await until('d');
  await until('loop');
  check('loop a b c d loop');
} finally {
  await command('Stop Now');
  await wait(1500);
  const made = (await ask('/playlists')).filter(n => !before.includes(n) && /^Winterlight (test|queue) /.test(n));
  for (const n of made) await ask(`/playlist/${encodeURIComponent(n)}`, 'DELETE');
  for (const n of SONGS) {
    await ask(`/sequence/${encodeURIComponent(`${n}.fseq`)}`, 'DELETE');
    await ask(`/file/music/${encodeURIComponent(`${n}.wav`)}`, 'DELETE');
  }
  const after = await ask('/playlists');
  console.log(`Cleaned up; ${(await status()).status_name}, ${after.length} playlists, ${before.length} before`);
}
