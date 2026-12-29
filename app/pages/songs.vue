<script setup>
import { createScene } from '~~/src/scene.js';
import { BULBS } from '~~/src/sequences/field.js';
import { makeFromSong, readSound, wav } from '~~/src/listen/studio.js';
import { PREFIX, safeName, titleOf } from '~~/src/listen/song-name.js';
import { connect } from '~~/src/listen/falcon-player.js';
import { recorded } from '~~/src/listen/recorded.js';
import { silence, soundPlayer } from '~~/src/listen/sound-player.js';
import { SHOW_BRIGHTNESS } from '~~/src/software/plan.js';

// Drop in a song: the browser listens to it, makes the light sequence and plays both on the 3D house. Served by the
// Raspberry Pi (tools/pi/), it also puts them on the Falcon Player, lets them play after the current sequence, and
// shows every sequence that is there.
const TITLE = 'Winterlight · Songs';
const DESCRIPTION = 'Turn a song into a light sequence for our house.';
usePageMeta({ path: '/songs.html', title: TITLE, description: DESCRIPTION, noindex: true });

const base = useRuntimeConfig().app.baseURL;
const STEPS = { read: 'Reading the song', listen: 'Listening', write: 'Making the lights', send: 'Sending to the Pi' };
const viewport = ref(),
  transport = ref(),
  timeline = ref(),
  picker = ref();
const state = reactive({
  able: null, // true with the networks that listen, from tools/autoseq/models.py
  pi: false,
  busy: '', // a step, while a song is being made or sent
  title: '', // of the song that is being made or was made last
  share: 0,
  sent: '', // '', stored, queued
  autoplay: false,
  over: false,
  problem: '',
  sceneError: '',
  // On the Pi
  songs: [],
  sequences: [],
  queue: { playing: '', next: [] },
  opening: '',
  asking: '', // the song to delete, until yes or no
  deleting: '',
  // On the 3D house
  shown: '',
  playing: false,
  volume: 60,
  time: '0:00',
  seconds: 0,
});
let scene = null,
  pi = null,
  music = null,
  modelBuffer = null,
  gone = false,
  asked = 0;
const made = shallowRef(null), // the last song made here: { name, media, audio, fseq, seconds, house, stored }
  shown = shallowRef(null), // what the 3D house shows: { seconds, pixels }
  plan = shallowRef(null); // its parts and players, for the timeline
const plain = name => (name.startsWith(PREFIX) ? name.slice(PREFIX.length) : name);
const lists = computed(() => [
  { title: 'Songs', names: state.songs, playable: true },
  { title: 'Other sequences', names: state.sequences, playable: false },
]);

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
  if (gone || !pi) return;
  state.pi = true;
  watchQueue();
  await refresh();
}
async function refresh() {
  try {
    [state.songs, state.sequences] = await Promise.all([pi.songs(PREFIX), pi.sequences(PREFIX)]);
  } catch (error) {
    state.problem = `The Falcon Player didn't answer: ${error.message}`;
  }
}
// What waits on the Falcon Player, also when it was added on another device.
let timer = 0;
async function watchQueue() {
  clearTimeout(timer);
  if (gone) return;
  if (!document.hidden)
    try {
      state.queue = await pi.queue();
    } catch {
      // Next time.
    }
  timer = setTimeout(watchQueue, 5000);
}

function show(title, sequence, sound, itsPlan) {
  music.load(sound);
  shown.value = sequence;
  plan.value = itsPlan;
  state.shown = title;
  state.seconds = sequence.seconds;
}

async function add(file) {
  if (!file || state.busy || !modelBuffer) return;
  Object.assign(state, { busy: 'read', title: titleOf(file.name), problem: '', share: 0, sent: '' });
  const name = safeName(state.title),
    kept = /\.(mp3|m4a|ogg|flac|wav)$/i.exec(file.name),
    media = `${name}.${kept ? kept[1].toLowerCase() : 'wav'}`;
  made.value = null;
  try {
    const {
      sound,
      sequence,
      fseq,
      plan: itsPlan,
    } = await makeFromSong({
      file,
      title: state.title,
      media,
      modelBuffer,
      told: ({ step, share }) => Object.assign(state, { busy: step, share }),
    });
    if (gone) return;
    made.value = {
      name,
      media,
      audio: kept ? file : wav(sound),
      fseq,
      seconds: sequence.seconds,
      house: [state.title, sequence, sound, itsPlan],
    };
    // A song that plays goes on; the new one has a button.
    if (!state.playing && !state.opening) show(...made.value.house);
    if (state.pi) await send(state.autoplay);
  } catch (error) {
    state.problem = `${error.message.replace(/\.$/, '')}.`;
  }
  state.busy = '';
}

// Puts the sequence and the song on the Falcon Player, once, and in its queue if asked.
async function send(queued) {
  const song = made.value;
  state.problem = '';
  try {
    if (!song.stored) {
      Object.assign(state, { busy: 'send', share: 0 });
      const all = song.fseq.size + song.audio.size,
        told = before => sent => (state.share = (before + sent) / all);
      await pi.saveSequence(`${song.name}.fseq`, song.fseq, told(0));
      await pi.saveMusic(song.media, song.audio, told(song.fseq.size));
      await pi.saveSong(song.name, { sequence: `${song.name}.fseq`, media: song.media, seconds: song.seconds });
      song.stored = true;
      await refresh();
    }
    state.sent = 'stored';
    if (queued && (await playOnHouse(song.name))) state.sent = 'queued';
  } catch (error) {
    state.problem = `The Falcon Player didn't take it: ${error.message}`;
  }
  state.busy = '';
}
async function playOnHouse(name) {
  state.problem = '';
  try {
    await pi.enqueue(name);
    watchQueue();
    return true;
  } catch (error) {
    state.problem = `The Falcon Player didn't take it: ${error.message}`;
    return false;
  }
}

// at is its place among the songs that wait.
async function leaveQueue(name, at) {
  state.problem = '';
  try {
    await pi.dequeue(name, at);
    if (made.value?.name === name && state.sent === 'queued') state.sent = 'stored';
  } catch (error) {
    state.problem = `${plain(name)} is still in the queue: ${error.message}`;
  }
  watchQueue();
}
async function deleteSong(name) {
  Object.assign(state, { asking: '', deleting: name, problem: '' });
  try {
    await pi.deleteSong(name);
    if (made.value?.name === name) {
      made.value.stored = false;
      state.sent = '';
    }
  } catch (error) {
    state.problem = `${plain(name)} can't be deleted: ${error.message}`;
  }
  state.deleting = '';
  watchQueue();
  await refresh();
}

// Shows a sequence from the Pi on the 3D house, with its music.
async function open(name) {
  const mine = ++asked;
  music.pause();
  music.ready();
  Object.assign(state, { opening: name, problem: '' });
  try {
    const sequence = await recorded(await (await pi.readSequence(name)).arrayBuffer()),
      sound = sequence.media ? await readSound(await pi.readMusic(sequence.media)) : silence(sequence.seconds);
    if (gone || mine !== asked) return;
    show(plain(name), sequence, sound, sequence.plan);
    // On a phone the house is below the lists.
    viewport.value.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    await music.play();
  } catch (error) {
    if (mine === asked) state.problem = `${plain(name)} can't be shown: ${error.message}`;
  } finally {
    if (mine === asked) state.opening = '';
  }
}

// The song that was made last, on the 3D house.
function watchMade() {
  asked++;
  state.opening = '';
  music.pause();
  show(...made.value.house);
  togglePlay();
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
  drawn = null;
useFrameLoop(stamp => {
  const sequence = shown.value,
    t = sequence ? Math.min(music.time, sequence.seconds - 0.01) : 0;
  if (drawn?.sequence !== sequence || drawn.t !== t) {
    drawn = { sequence, t };
    if (sequence) sequence.pixels(t, pixels);
    else pixels.fill(0);
  }
  scene?.drawPixels(pixels, SHOW_BRIGHTNESS / 100);
  if (!state.playing || stamp - lastUI > 80) {
    lastUI = stamp;
    state.time = formatTime(t);
    transport.value?.update(t, state.seconds || 1);
    timeline.value?.update(t);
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
  if (state.busy) e.preventDefault();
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
  };
});
onBeforeUnmount(() => {
  gone = true;
  clearTimeout(timer);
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
              <p v-if="state.shown" id="now-showing">{{ state.shown }}</p>
            </div>
          </section>
        </div>
        <SceneViews @view="view" />
        <div class="scene-footer"><span>Drag to orbit · Scroll to zoom · Space plays or pauses</span></div>
        <div v-if="state.sceneError" id="scene-error">{{ state.sceneError }}</div>
      </section>

      <aside class="sidebar">
        <p v-if="state.able === false" class="copy">
          New songs need models/listen.bin next to this page. Build and install the page again with tools/pi/.
        </p>
        <template v-else>
          <div v-if="state.busy || made" class="card" aria-live="polite">
            <strong class="song-title">{{ state.title }}</strong>
            <template v-if="state.busy">
              <UProgress :model-value="Math.round(state.share * 100)" :aria-label="STEPS[state.busy]" />
              <small>{{ STEPS[state.busy] }}, {{ Math.round(state.share * 100) }}%</small>
            </template>
            <template v-else>
              <small id="made" class="good"
                ><UIcon name="i-lucide-circle-check" />
                {{ { queued: 'Ready and in the queue', stored: 'Ready, on the Pi' }[state.sent] ?? 'Ready' }}</small
              >
              <div class="buttons">
                <UButton
                  v-if="shown !== made.house[1]"
                  id="watch-made"
                  color="neutral"
                  variant="subtle"
                  icon="i-lucide-eye"
                  label="Watch it here"
                  @click="watchMade"
                />
                <UButton
                  v-if="state.pi && state.sent !== 'queued'"
                  id="play-next"
                  icon="i-lucide-house"
                  label="Play on the house"
                  @click="send(true)"
                />
                <UButton
                  v-if="!state.pi"
                  id="save"
                  color="neutral"
                  variant="subtle"
                  icon="i-lucide-download"
                  label="Save .fseq"
                  @click="save"
                />
              </div>
            </template>
          </div>

          <button
            v-if="!state.busy"
            id="drop"
            type="button"
            class="drop"
            :class="{ over: state.over, small: made }"
            :disabled="!state.able"
            @click="picker.click()"
          >
            <UIcon name="i-lucide-file-music" />
            <strong>{{ made ? 'Add another song' : 'Drop a song here' }}</strong>
            <span>or tap to choose an MP3, M4A, WAV or MP4 file</span>
          </button>
          <input ref="picker" type="file" accept="audio/*,video/mp4,.mp3,.m4a,.wav,.mp4" hidden @change="choose" />
        </template>

        <p v-if="state.problem" id="problem" class="note problem" role="alert">{{ state.problem }}</p>

        <template v-if="state.pi">
          <div v-if="state.able" class="switch-row">
            <span class="label-with-tip"
              >Play on the house when ready
              <InfoTip
                text="New songs go to the end of the queue. The queue starts after the sequence that is playing now, and then the playlist goes on."
                label="About playing on the house"
            /></span>
            <USwitch id="autoplay" v-model="state.autoplay" aria-label="Play on the house when ready" />
          </div>

          <section v-if="state.queue.playing || state.queue.next.length" id="queue">
            <div class="field-title">Queue</div>
            <ol class="queue">
              <li v-if="state.queue.playing" class="good">
                <UIcon name="i-lucide-play" /> {{ plain(state.queue.playing) }}
              </li>
              <li v-for="(name, i) in state.queue.next" :key="i">
                <b>{{ i + 1 }}</b> <span>{{ plain(name) }}</span>
                <button
                  type="button"
                  class="leave"
                  :aria-label="`Take ${plain(name)} out of the queue`"
                  title="Take out of the queue"
                  @click="leaveQueue(name, i)"
                >
                  <UIcon name="i-lucide-x" />
                </button>
              </li>
            </ol>
          </section>

          <template v-for="list in lists" :key="list.title">
            <section v-if="list.names.length" class="on-the-pi">
              <div class="field-title">
                {{ list.title }}
                <InfoTip
                  v-if="list.playable"
                  text="Tap a song to watch it here. The house button puts it in the queue. The bin deletes it from the Pi."
                  label="About the songs"
                />
              </div>
              <ul class="songs">
                <li v-for="name in list.names" :key="name" :class="{ current: state.shown === plain(name) }">
                  <div v-if="state.asking === name" class="ask" role="group" :aria-label="`Delete ${plain(name)}?`">
                    <span>Delete {{ plain(name) }} from the Pi?</span>
                    <UButton color="error" variant="subtle" size="sm" label="Delete" @click="deleteSong(name)" />
                    <UButton color="neutral" variant="ghost" size="sm" label="Keep" @click="state.asking = ''" />
                  </div>
                  <template v-else>
                    <button type="button" class="song" @click="open(name)">
                      <UIcon
                        :name="state.opening === name ? 'i-lucide-loader-circle' : 'i-lucide-eye'"
                        :class="{ 'animate-spin': state.opening === name }"
                      />
                      <span>{{ plain(name) }}</span>
                    </button>
                    <template v-if="list.playable">
                      <button
                        type="button"
                        class="act to-house"
                        :aria-label="`Play ${plain(name)} on the house`"
                        title="Play on the house"
                        :disabled="!!state.deleting"
                        @click="playOnHouse(name)"
                      >
                        <UIcon name="i-lucide-house" />
                      </button>
                      <button
                        type="button"
                        class="act delete"
                        :aria-label="`Delete ${plain(name)} from the Pi`"
                        title="Delete from the Pi"
                        :disabled="!!state.deleting"
                        @click="state.asking = name"
                      >
                        <UIcon
                          :name="state.deleting === name ? 'i-lucide-loader-circle' : 'i-lucide-trash-2'"
                          :class="{ 'animate-spin': state.deleting === name }"
                        />
                      </button>
                    </template>
                  </template>
                </li>
              </ul>
            </section>
          </template>
        </template>
      </aside>
    </main>

    <SongTimeline v-if="plan" ref="timeline" :plan="plan" @seek="seek" />

    <ShowTransport
      ref="transport"
      v-model:volume="state.volume"
      :playing="state.playing"
      :ready="!!shown"
      :max="state.seconds || 1"
      :title="state.shown || 'Nothing to play yet'"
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
.queue .good {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #a8d8b0;
}
.buttons:empty {
  display: none;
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
.on-the-pi,
#queue {
  margin-top: 16px;
}
.songs,
.queue {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.queue li {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.queue b,
.queue .iconify {
  flex: none;
  width: 16px;
  text-align: center;
  font-weight: 600;
}
.queue b {
  color: #a3b3c3;
}
.queue li > span:not(.iconify) {
  flex: 1;
  min-width: 0;
}
.leave {
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  margin: -6px 0;
  border-radius: 8px;
  cursor: pointer;
  color: #a3b3c3;
}
.songs li {
  display: flex;
  border-radius: 10px;
  overflow: hidden;
  background: #ffffff06;
  border: 1px solid var(--hairline);
}
.songs li.current {
  border-color: #efc19766;
}
.song,
.act {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 42px;
  padding: 8px 12px;
  cursor: pointer;
  color: inherit;
  font-size: 13px;
  text-align: left;
}
.song {
  flex: 1;
  min-width: 0;
}
.song .iconify {
  flex: none;
  color: #a3b3c3;
}
.song span:not(.iconify) {
  overflow-wrap: anywhere;
}
.act {
  flex: none;
  border-left: 1px solid var(--hairline);
}
.act:disabled {
  cursor: default;
}
.to-house {
  color: var(--gold-soft);
}
.delete {
  color: #a3b3c3;
}
.song:hover,
.act:hover:not(:disabled),
.leave:hover {
  background: #ffffff0d;
}
.ask {
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-height: 42px;
  padding: 8px 12px;
  font-size: 13px;
}
.ask span:first-child {
  flex: 1 1 140px;
  overflow-wrap: anywhere;
}
.problem {
  color: #f0b9a5;
}
/* The timeline takes its room from the 3D house. */
.songs-page:has(.song-timeline) .show-main {
  min-height: 330px;
}
@media (max-width: 720px) {
  .sidebar {
    order: -1;
  }
}
</style>
