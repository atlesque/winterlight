// Checks on the real Falcon Player that songs play in the order they were added, and can leave the queue and the Pi
// (src/listen/falcon-player.js), with dark, silent songs of 8 seconds that carry a long plan (src/autoseq/plan.js). It takes two and a half minutes, only runs when
// nothing plays, and removes all it made.
// Run it after an update of the Falcon Player.
//
//   node tools/pi/try-queue.mjs [--pi http://fpp.local]
import { connect } from '../../src/listen/falcon-player.js';
import { packPlan } from '../../src/autoseq/plan.js';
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
  status = () => ask('/fppd/status'),
  // Whether something plays that this test didn't start.
  foreign = ({ current_playlist: list, current_sequence: sequence }) =>
    !!sequence && list?.playlist !== LOOP && !SONGS.includes(sequence.replace(/\.fseq$/, ''));

const pi = await connect(root);
if (!pi) throw new Error(`No Falcon Player at ${root}`);
if ((await status()).status_name !== 'idle') throw new Error('Something is playing. Try again when nothing does.');
const before = await ask('/playlists');

// What has played since the last check, as "loop" or a song's letter, and which songs took too long: played twice.
const played = [],
  long = [];
let begun = Date.now(),
  since = 0;
async function look() {
  const now = await status();
  if (foreign(now)) throw new Error(`Somebody started ${now.current_sequence}`);
  const list = now.current_playlist?.playlist,
    what = now.status_name === 'idle' ? 'idle' : list === LOOP ? 'loop' : (now.current_sequence ?? '').slice(-6, -5);
  if (what && what !== played.at(-1)) {
    if (/^[a-d]$/.test(played.at(-1)) && Date.now() - since > 1.5 * SECONDS * 1000) long.push(played.at(-1));
    since = Date.now();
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
const called = letter => SONGS['abcd'.indexOf(letter)];
async function tell(done) {
  const { playing, next } = await pi.queue(),
    short = name => name.slice(-1);
  console.log(`          ${done}; plays: ${short(playing) || '-'}, waits: ${next.map(short).join(' ') || '-'}`);
}
const add = async letter => tell(`added ${letter}, ${await pi.enqueue(called(letter))} before it`);
async function leave(letter) {
  if (!(await pi.dequeue(called(letter), 9))) throw new Error(`${letter} didn't wait`);
  await tell(`${letter} left`);
}
function check(expected) {
  const fine = played.join(' ') === expected && !long.length;
  console.log(
    fine
      ? `Right: ${expected}`
      : `WRONG: ${played.join(' ')} instead of ${expected}; too long: ${long.join(' ') || '-'}`,
  );
  if (!fine) process.exitCode = 1;
  played.length = long.length = 0;
}

try {
  const dark = Array.from({ length: SECONDS * FSEQ_FPS }, () => new Uint8Array(TOTAL_CHANNELS)),
    spans = Array.from({ length: 1000 }, (_, k) => ({
      from: k,
      to: k + 1,
      colors: [[(k % 9) / 9, 0, 1]],
      move: `Move ${k % 9}`,
    })),
    plan = packPlan({ seconds: 1000, parts: [], players: [{ name: 'Test', plays: 'Nothing', spans }] }),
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
    await ask(`/sequence/${encodeURIComponent(sequence)}`, 'POST', encodeFseq(dark, { media, plan }), 'text/plain');
    const { NumFrames } = await ask(`/sequence/${encodeURIComponent(sequence)}/meta`);
    if (NumFrames !== dark.length) throw new Error(`The Falcon Player reads ${NumFrames} frames of ${sequence}`);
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

  console.log('3. Songs that leave the queue');
  begun = Date.now();
  await until('loop');
  await add('a');
  await leave('a');
  await add('a');
  await add('b');
  await until('a');
  await leave('b');
  await until('loop');
  // The queue takes a song that is over within 10 seconds of its start for one that still waits.
  await wait(3000);
  await add('a');
  await add('b');
  await until('a');
  await leave('b');
  await add('c');
  await until('c');
  await add('d');
  await leave('d');
  await until('loop');
  check('loop a loop a c loop');

  console.log('4. The same when nothing else plays');
  await command('Stop Now');
  await until('idle');
  played.length = 0;
  begun = Date.now();
  await add('a');
  await add('b');
  await leave('b');
  await until('a');
  await until('idle');
  check('a idle');

  console.log('5. A song that leaves the Pi');
  await pi.deleteSong(called('d'));
  const left = [
    ...(await ask('/playlists')),
    ...(await ask('/sequence')),
    ...(await ask('/files/music')).files.map(f => f.name),
  ].filter(n => n.startsWith(called('d')));
  console.log(left.length ? `WRONG: still there: ${left.join(', ')}` : 'Right: gone');
  if (left.length) process.exitCode = 1;
} finally {
  const others = foreign(await status());
  if (!others) await command('Stop Now');
  await wait(1500);
  // Also a playlist of an earlier queue that this test has used again.
  for (const n of (await ask('/playlists')).filter(n => /^Winterlight (test|queue) /.test(n))) {
    const path = `/playlist/${encodeURIComponent(n)}`,
      mine = JSON.stringify(await ask(path)).includes('"Winterlight test ');
    if (mine || (!others && !before.includes(n))) await ask(path, 'DELETE');
  }
  const sequences = await ask('/sequence');
  for (const n of SONGS.filter(n => sequences.some(s => s.replace(/\.fseq$/, '') === n))) {
    await ask(`/sequence/${encodeURIComponent(`${n}.fseq`)}`, 'DELETE');
    await ask(`/file/music/${encodeURIComponent(`${n}.wav`)}`, 'DELETE');
  }
  const after = await ask('/playlists');
  console.log(`Cleaned up; ${(await status()).status_name}, ${after.length} playlists, ${before.length} before`);
}
