<script setup>
import { createScene } from '~~/src/scene.js';
import { BULBS } from '~~/src/sequences/field.js';
import { makeFromSong, wav } from '~~/src/listen/studio.js';
import { PREFIX, safeName, titleOf } from '~~/src/listen/song-name.js';
import { connect } from '~~/src/listen/falcon-player.js';
import { soundPlayer } from '~~/src/listen/sound-player.js';
import { SHOW_BRIGHTNESS } from '~~/src/software/plan.js';

// Drop in a song: the browser listens to it, makes the light sequence and plays both on the 3D house. Served by the
// Raspberry Pi (tools/pi/), it also puts them on the Falcon Player and lets them play after the current sequence.
const TITLE = 'Winterlight · Songs';
const DESCRIPTION = 'Turn a song into a light sequence for our house.';
usePageMeta({ path: '/songs.html', title: TITLE, description: DESCRIPTION, noindex: true });

const base = useRuntimeConfig().app.baseURL;
const STEPS = { read: 'Reading the song', listen: 'Listening', write: 'Making the lights', send: 'Sending to the Pi' };
const viewport = ref(),
  transport = ref(),
  picker = ref();
const state = reactive({
  able: null, // true with the networks that listen, from tools/autoseq/models.py
  pi: false,
  stage: 'start', // start, busy, ready
  title: '',
  step: '',
  share: 0,
  sent: '', // '', busy, stored, queued
  autoplay: true,
  over: false,
  playing: false,
  volume: 60,
  time: '0:00',
  seconds: 0,
  problem: '',
  sceneError: '',
  songs: [],
  asked: '',
});
let scene = null,
  pi = null,
  music = null,
  modelBuffer = null,
  gone = false;
const made = shallowRef(null);

async function loadModel() {
  try {
    const response = await fetch(`${base}models/listen.bin`);
    // A site without the file may answer with a page.
    if (!response.ok || response.headers.get('content-type')?.includes('html')) throw new Error('no networks here');
    modelBuffer = await response.arrayBuffer();
    state.able = true;
  } catch {
    state.able = false;
  }
}
async function findPi() {
  pi = await connect();
  state.pi = !!pi;
  if (pi) await listSongs();
}
async function listSongs() {
  try {
    state.songs = await pi.songs(PREFIX);
  } catch {
    state.songs = [];
  }
}

async function add(file) {
  if (!file || state.stage === 'busy' || !modelBuffer) return;
  music.pause();
  Object.assign(state, { stage: 'busy', title: titleOf(file.name), problem: '', share: 0, step: 'read', sent: '' });
  const name = safeName(state.title),
    kept = /\.(mp3|m4a|ogg|flac|wav)$/i.exec(file.name),
    media = `${name}.${kept ? kept[1].toLowerCase() : 'wav'}`;
  try {
    const result = await makeFromSong({
      file,
      title: state.title,
      media,
      modelBuffer,
      told: ({ step, share }) => Object.assign(state, { step, share }),
    });
    if (gone) return;
    made.value = { ...result, name, media, audio: kept ? file : wav(result.sound) };
    music.load(result.sound);
    state.seconds = result.sequence.seconds;
    state.stage = 'ready';
    if (state.pi) await send(state.autoplay);
  } catch (error) {
    state.problem = `${error.message.replace(/\.$/, '')}.`;
    state.stage = made.value ? 'ready' : 'start';
  }
}

// Puts the sequence and the song on the Falcon Player, once, and lets them play after the current item if asked.
async function send(next) {
  const song = made.value;
  state.problem = '';
  try {
    if (!song.stored) {
      state.sent = 'busy';
      const all = song.fseq.size + song.audio.size,
        told = before => sent => (state.share = (before + sent) / all);
      state.share = 0;
      await pi.saveSequence(`${song.name}.fseq`, song.fseq, told(0));
      await pi.saveMusic(song.media, song.audio, told(song.fseq.size));
      await pi.savePlaylist(song.name, {
        sequence: `${song.name}.fseq`,
        media: song.media,
        seconds: song.sequence.seconds,
      });
      song.stored = true;
      await listSongs();
    }
    state.sent = 'stored';
    if (next) {
      await pi.playNext(song.name);
      state.sent = 'queued';
    }
  } catch (error) {
    state.problem = `The Falcon Player didn't take it: ${error.message}`;
    if (state.sent === 'busy') state.sent = '';
  }
}
async function playAgain(name) {
  state.problem = '';
  try {
    await pi.playNext(name);
    state.asked = name;
  } catch (error) {
    state.problem = `The Falcon Player didn't take it: ${error.message}`;
  }
}

function choose(e) {
  add(e.target.files[0]);
  e.target.value = '';
}
function drop(e) {
  state.over = false;
  add(e.dataTransfer?.files[0]);
}
function save() {
  const url = URL.createObjectURL(made.value.fseq);
  Object.assign(document.createElement('a'), { href: url, download: `${made.value.name}.fseq` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function togglePlay() {
  if (state.playing) return music.pause();
  try {
    await music.play();
  } catch (error) {
    state.problem = `Playback could not start: ${error.message}`;
  }
}

function seek(t) {
  music.time = t;
}

const pixels = new Float32Array(BULBS.length * 3);
let lastUI = 0,
  shown = null;
useFrameLoop(stamp => {
  const song = made.value,
    t = song ? Math.min(music.time, song.sequence.seconds - 0.01) : 0;
  if (shown?.song !== song || shown.t !== t) {
    shown = { song, t };
    if (song) song.sequence.pixels(t, pixels);
    else pixels.fill(0);
  }
  scene?.drawPixels(pixels, SHOW_BRIGHTNESS / 100);
  if (!state.playing || stamp - lastUI > 80) {
    lastUI = stamp;
    state.time = formatTime(t);
    transport.value?.update(t, state.seconds || 1);
  }
});
usePlayerKeys({ toggle: togglePlay, timeline: () => transport.value?.timeline });
watch(
  () => state.volume,
  v => {
    music.volume = v / 100;
  },
);
const view = name => scene?.view(name);
// Leaving in the middle of the work would lose it.
const stay = e => {
  if (state.stage === 'busy' || state.sent === 'busy') e.preventDefault();
};

onMounted(() => {
  scene = createHouseScene(createScene, viewport.value, message => {
    state.sceneError = message;
  });
  scene?.view('video');
  music = soundPlayer({ changed: playing => (state.playing = playing) });
  music.volume = state.volume / 100;
  addEventListener('beforeunload', stay);
  loadModel();
  findPi();
  // For the browser checks.
  window.winterlightSongs = {
    get status() {
      return {
        ...toRaw(state),
        at: music.time,
        lit: BULBS.filter(b => pixels[b.i * 3] + pixels[b.i * 3 + 1] + pixels[b.i * 3 + 2] > 0).length,
      };
    },
    get made() {
      return made.value;
    },
  };
});
onBeforeUnmount(() => {
  gone = true;
  removeEventListener('beforeunload', stay);
  music?.close();
  scene?.dispose();
  scene = null;
  delete window.winterlightSongs;
});
</script>

<template>
  <div
    id="app"
    class="show-page songs-page"
    @dragover.prevent="state.over = true"
    @dragleave.self="state.over = false"
    @drop.prevent="drop"
  >
    <FestiveSky />
    <AppHeader />

    <main class="show-main">
      <section class="stage" data-mode="ours" aria-label="3D model of our house">
        <div class="panes">
          <section class="pane" data-house="ours">
            <div ref="viewport" class="viewport" />
            <div class="scene-heading">
              <h1 class="eyebrow scene-title"><span class="dot" /> Songs</h1>
              <p v-if="made" id="now-showing">{{ made.analysis.source.title }}</p>
            </div>
          </section>
        </div>
        <SceneViews @view="view" />
        <div class="scene-footer"><span>Drag to orbit · Scroll to zoom · Space plays or pauses</span></div>
        <div v-if="state.sceneError" id="scene-error">{{ state.sceneError }}</div>
      </section>

      <aside class="sidebar">
        <template v-if="state.able === false">
          <h2 class="aside-title">The networks are missing</h2>
          <p class="copy">models/listen.bin isn't next to this page. Build the page again with tools/pi/build.mjs.</p>
        </template>

        <template v-else>
          <!-- Working on a song -->
          <div v-if="state.stage === 'busy'" class="card" aria-live="polite">
            <strong class="song-title">{{ state.title }}</strong>
            <UProgress :model-value="Math.round(state.share * 100)" :aria-label="STEPS[state.step]" />
            <small>{{ STEPS[state.step] }}, {{ Math.round(state.share * 100) }}%</small>
          </div>

          <!-- A song that is ready -->
          <div v-else-if="state.stage === 'ready'" class="card" aria-live="polite">
            <strong class="song-title">{{ state.title }}</strong>
            <template v-if="state.sent === 'busy'">
              <UProgress :model-value="Math.round(state.share * 100)" :aria-label="STEPS.send" />
              <small>{{ STEPS.send }}, {{ Math.round(state.share * 100) }}%</small>
            </template>
            <small v-else-if="state.sent === 'queued'" id="queued" class="good"
              ><UIcon name="i-lucide-circle-check" /> Plays next on the house</small
            >
            <small v-else-if="state.sent === 'stored'">On the Pi</small>
            <small v-else>Ready</small>
            <div class="buttons">
              <UButton
                v-if="state.pi && state.sent !== 'busy' && state.sent !== 'queued'"
                id="play-next"
                icon="i-lucide-house"
                label="Play next on the house"
                @click="send(true)"
              />
              <UButton
                id="save"
                color="neutral"
                variant="subtle"
                icon="i-lucide-download"
                label="Save .fseq"
                @click="save"
              />
            </div>
          </div>

          <button
            v-if="state.stage !== 'busy'"
            id="drop"
            type="button"
            class="drop"
            :class="{ over: state.over, small: state.stage === 'ready' }"
            :disabled="!state.able || state.sent === 'busy'"
            @click="picker.click()"
          >
            <UIcon name="i-lucide-file-music" />
            <strong>{{ state.stage === 'ready' ? 'Add another song' : 'Drop a song here' }}</strong>
            <span>or tap to choose an MP3, M4A, WAV or MP4 file</span>
          </button>
          <input ref="picker" type="file" accept="audio/*,video/mp4,.mp3,.m4a,.wav,.mp4" hidden @change="choose" />

          <p v-if="state.problem" id="problem" class="note problem" role="alert">{{ state.problem }}</p>

          <div v-if="state.pi" class="switch-row">
            <span class="label-with-tip"
              >Play on the house when ready
              <InfoTip
                text="A song that is ready plays once, after the sequence that is playing now. Then the playlist goes on."
                label="About playing on the house"
            /></span>
            <USwitch id="autoplay" v-model="state.autoplay" aria-label="Play on the house when ready" />
          </div>

          <template v-if="state.songs.length">
            <div class="field-title">
              On the Pi
              <InfoTip
                text="Songs made before. Tap one to play it after the sequence that is playing now."
                label="About the songs on the Pi"
              />
            </div>
            <ul class="songs">
              <li v-for="name in state.songs" :key="name">
                <button type="button" class="song" @click="playAgain(name)">
                  <span>{{ name.slice(PREFIX.length) }}</span>
                  <small v-if="state.asked === name" class="good">Plays next</small>
                  <UIcon v-else name="i-lucide-play" />
                </button>
              </li>
            </ul>
          </template>
        </template>
      </aside>
    </main>

    <ShowTransport
      ref="transport"
      v-model:volume="state.volume"
      :playing="state.playing"
      :ready="!!made"
      :max="state.seconds || 1"
      :title="made ? made.analysis.source.title : 'No song yet'"
      :time="state.time"
      :duration="formatTime(state.seconds)"
      end-label="end"
      play-label="Play"
      pause-label="Pause"
      restart-label="Back to the start"
      @toggle="togglePlay"
      @restart="seek(0)"
      @seek="seek"
    />
  </div>
</template>

<style scoped>
.copy {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: #b8c7d3;
}
.card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 12px;
  padding: 14px;
  border-radius: 14px;
  background: linear-gradient(135deg, #1b2a40cc, #142033cc);
  border: 1px solid #ffffff10;
}
.card small {
  font-size: 12px;
  color: #a3b3c3;
  font-variant-numeric: tabular-nums;
}
.song-title {
  font-size: 14px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.card .good,
.song .good {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #a8d8b0;
}
.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.drop {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 34px 16px;
  border-radius: 14px;
  cursor: pointer;
  text-align: center;
  color: inherit;
  background: #ffffff06;
  border: 1.5px dashed #efc19766;
  transition:
    background 0.2s,
    border-color 0.2s;
}
.drop.small {
  padding: 16px;
}
.drop:hover:not(:disabled),
.drop.over {
  background: #efc19714;
  border-color: var(--gold);
}
.drop:disabled {
  cursor: default;
  opacity: 0.6;
}
.drop .iconify {
  width: 26px;
  height: 26px;
  color: var(--gold-soft);
}
.drop strong {
  font-size: 14px;
  font-weight: 600;
}
.drop span:not(.iconify) {
  font-size: 12px;
  color: #a3b3c3;
}
.switch-row {
  margin-top: 16px;
}
.songs {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.song {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  cursor: pointer;
  color: inherit;
  font-size: 13px;
  text-align: left;
  background: #ffffff06;
  border: 1px solid var(--hairline);
}
.song:hover {
  background: #ffffff0d;
}
.song span:first-child {
  overflow-wrap: anywhere;
}
.problem {
  color: #f0b9a5;
}
@media (max-width: 720px) {
  .sidebar {
    order: -1;
  }
}
</style>
