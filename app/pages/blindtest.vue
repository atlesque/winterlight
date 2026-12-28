<script setup>
import { createScene } from '~~/src/scene.js';
import { BULBS } from '~~/src/sequences/field.js';
import { ROUND } from '~~/src/autoseq/round.js';
import {
  STARS,
  allRated,
  byStars,
  entriesOf,
  newTest,
  nextUnrated,
  restoreTest,
  results,
  resultText,
} from '~~/src/autoseq/blind-test.js';
import { SHOW_BRIGHTNESS } from '~~/src/software/plan.js';

// The blind test: generated sequences for one song on our house, in random order
// and without names. Every one gets stars, then a favourite is picked, and only
// then the page says which is which. src/autoseq/round.js says what is compared,
// src/autoseq/blind-test.js holds the state and scoring; the 3D scene and play
// bar are the Sequences page's.
const TITLE = 'Winterlight · Blind test';
const DESCRIPTION = 'Rate generated light sequences for one song without knowing how each was made.';
definePageMeta({ alias: ['/blindtest.html'] });
usePageMeta({ path: '/blindtest.html', title: TITLE, description: DESCRIPTION, noindex: true });

const KEY = 'winterlight-blind-test';
const song = ROUND.song,
  entries = entriesOf(ROUND),
  names = new Map(entries.map(e => [e.id, e.name]));
const viewport = ref(),
  transport = ref(),
  audio = ref();
const test = reactive(newTest(ROUND));
const state = reactive({
  playing: false,
  volume: 60,
  time: '0:00',
  loaded: false,
  resumed: false,
  copied: false,
  sceneError: '',
  problem: '',
});
const showNames = computed(() => test.stage === 'result');
const result = computed(() => (showNames.value ? results(test, ROUND) : null));
const label = k => (showNames.value ? names.get(test.order[k]) : `Sequence ${k + 1}`);
const heading = computed(() => {
  if (test.stage === 'start') return song.title;
  return showNames.value ? names.get(test.order[test.at]) : `Sequence ${test.at + 1} of ${test.order.length}`;
});
const rated = computed(() => test.stars.filter(Boolean).length);

let scene = null,
  gone = false;
const sequences = new Map();
// The site's server ignores byte ranges, and then a browser can't jump to a place in the
// song. Played from memory it can.
const source = ref();
async function loadSong() {
  try {
    const response = await fetch(song.audio);
    if (!response.ok) throw new Error(`${response.status}`);
    const url = URL.createObjectURL(await response.blob());
    if (gone) URL.revokeObjectURL(url);
    else source.value = url;
  } catch {
    source.value = song.audio;
  }
}
// All of them are made before the test starts, so none of them begins with a hitch.
async function loadSequences() {
  const songLoaded = loadSong();
  try {
    const files = await Promise.all(
      ROUND.analyses.map(async id => {
        const response = await fetch(`/outputs/autoseq/${song.id}/${id}.json`);
        if (!response.ok) throw new Error(`${response.status}`);
        return [id, await response.json()];
      }),
    );
    const analyses = Object.fromEntries(files);
    for (const entry of entries) {
      if (gone) return;
      sequences.set(entry.id, entry.make(analyses));
      await new Promise(resolve => setTimeout(resolve));
    }
    await songLoaded;
    state.loaded = true;
  } catch {
    state.problem = "The song's analysis could not be loaded. Reload the page to try again.";
  }
}

async function play() {
  state.problem = '';
  try {
    await audio.value.play();
  } catch (error) {
    // Switching quickly interrupts the previous play(); the next one takes over.
    if (error.name !== 'AbortError') state.problem = `Playback could not start: ${error.message}`;
  }
}
const pause = () => audio.value?.pause();
function togglePlay() {
  if (state.playing) return pause();
  if (test.stage === 'start') return start();
  return play();
}
function setTime(t) {
  if (audio.value) audio.value.currentTime = t;
}

// While rating, every sequence starts from the top; while picking and in the
// result the song runs on, so two sequences can be compared at the same moment.
function show(place) {
  test.at = place;
  if (test.stage === 'rate') setTime(0);
  play();
}
function start() {
  test.stage = 'rate';
  show(test.at);
}
function rate(stars) {
  if (test.stage !== 'rate') return;
  test.stars[test.at] = stars;
}
function back() {
  if (test.stage === 'rate' && test.at > 0) show(test.at - 1);
}
function forward() {
  if (test.stage !== 'rate' || !test.stars[test.at]) return;
  if (test.at < test.order.length - 1 && !allRated(test)) show(test.at + 1);
  else if (allRated(test)) toPick();
  else show(nextUnrated(test));
}
function toPick() {
  test.stage = 'pick';
  show(byStars(test)[0]);
}
function rateAgain() {
  test.stage = 'rate';
  show(test.at);
}
function choose() {
  test.favourite = test.at;
  test.stage = 'result';
}
function startAgain() {
  if (!confirm('Erase these ratings and start a new test in a new order?')) return;
  pause();
  setTime(0);
  Object.assign(test, newTest(ROUND));
}
const nextLabel = computed(() => {
  if (!test.stars[test.at]) return 'Rate it to go on';
  return allRated(test) ? 'Pick your favourite' : 'Next';
});

const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const asText = () => resultText(test, ROUND, today());
async function copyResult() {
  try {
    await navigator.clipboard.writeText(asText());
    state.copied = true;
    setTimeout(() => {
      state.copied = false;
    }, 2000);
  } catch {
    state.problem = 'The browser did not allow copying. Download the result instead.';
  }
}
function downloadResult() {
  const url = URL.createObjectURL(new Blob([asText()], { type: 'text/plain;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: 'winterlight-blind-test.txt' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const pixels = new Float32Array(BULBS.length * 3);
let lastUI = 0,
  shown = '';
useFrameLoop(stamp => {
  // Just inside the end, so a sequence that has played out keeps its last light.
  const t = Math.min(audio.value?.currentTime || 0, song.seconds - 0.01),
    dark = !state.loaded || test.stage === 'start',
    now = dark ? 'dark' : `${test.order[test.at]} ${t}`;
  if (now !== shown) {
    shown = now;
    if (dark) pixels.fill(0);
    else sequences.get(test.order[test.at]).pixels(t, pixels);
  }
  scene?.drawPixels(pixels, SHOW_BRIGHTNESS / 100);
  if (!state.playing || stamp - lastUI > 80) {
    lastUI = stamp;
    state.time = formatTime(t);
    transport.value?.update(t, song.seconds);
  }
});
usePlayerKeys({ toggle: togglePlay, timeline: () => transport.value?.timeline });
// 1 to 5 give stars, the arrows go to the sequence before or after.
function onKey(e) {
  if (e.metaKey || e.ctrlKey || e.altKey || test.stage !== 'rate') return;
  if (e.key >= '1' && e.key <= String(STARS)) rate(+e.key);
  else if (e.target?.type === 'range' || e.target?.getAttribute?.('role') === 'slider') return;
  else if (e.key === 'ArrowLeft') back();
  else if (e.key === 'ArrowRight') forward();
}

watch(
  () => state.volume,
  v => {
    if (audio.value) audio.value.volume = v / 100;
  },
);
// Each step starts at the top of the panel, on a phone at the top of the page.
const panel = ref();
watch(
  () => test.stage,
  () => {
    panel.value?.scrollTo(0, 0);
    scrollTo(0, 0);
  },
  { flush: 'post' },
);
const view = name => scene?.view(name);

onMounted(() => {
  scene = createHouseScene(createScene, viewport.value, message => {
    state.sceneError = message;
  });
  scene?.view('video');
  let saved = null;
  try {
    saved = restoreTest(localStorage.getItem(KEY), ROUND);
  } catch {
    // Without storage the test simply starts over on a reload.
  }
  if (saved) {
    Object.assign(test, saved);
    state.resumed = saved.stage !== 'start';
  }
  watch(
    test,
    () => {
      try {
        localStorage.setItem(KEY, JSON.stringify(test));
      } catch {
        // See above.
      }
    },
    { immediate: true },
  );
  loadSequences();
  audio.value.volume = state.volume / 100;
  audio.value.addEventListener('play', () => {
    state.playing = true;
  });
  audio.value.addEventListener('pause', () => {
    state.playing = false;
  });
  addEventListener('keydown', onKey);
  // For the browser checks; it says what is on screen, not which sequence it is.
  window.winterlightBlindTest = {
    get status() {
      return {
        stage: test.stage,
        at: test.at,
        loaded: state.loaded,
        playing: state.playing,
        time: audio.value?.currentTime || 0,
        lit: BULBS.filter(b => pixels[b.i * 3] + pixels[b.i * 3 + 1] + pixels[b.i * 3 + 2] > 0).length,
      };
    },
  };
});
onBeforeUnmount(() => {
  gone = true;
  removeEventListener('keydown', onKey);
  audio.value?.pause();
  if (source.value?.startsWith('blob:')) URL.revokeObjectURL(source.value);
  scene?.dispose();
  scene = null;
  delete window.winterlightBlindTest;
});
</script>

<template>
  <div id="app" class="show-page blind-page">
    <FestiveSky />
    <AppHeader />

    <main class="show-main">
      <section class="stage" data-mode="ours" aria-label="3D model of our house">
        <div class="panes">
          <section class="pane" data-house="ours">
            <div ref="viewport" class="viewport" />
            <div class="scene-heading">
              <h1 class="eyebrow scene-title"><span class="dot" /> Blind test</h1>
              <p id="now-showing">{{ heading }}</p>
            </div>
          </section>
        </div>
        <SceneViews @view="view" />
        <div class="scene-footer"><span>Drag to orbit · Scroll to zoom · Space plays or pauses</span></div>
        <div v-if="state.sceneError" id="scene-error">{{ state.sceneError }}</div>
      </section>

      <aside ref="panel" class="sidebar" :data-stage="test.stage">
        <!-- Before the test -->
        <template v-if="test.stage === 'start'">
          <h2 class="aside-title">Rate {{ entries.length }} light sequences</h2>
          <p class="copy">
            They are all made for the same {{ song.seconds }} seconds of song, and play in random order. Give each one 1
            to {{ STARS }} stars, then pick your favourite. The names appear after that.
          </p>
          <UButton
            id="start-test"
            block
            size="lg"
            icon="i-lucide-play"
            :label="state.loaded || state.problem ? 'Start' : 'Loading'"
            :disabled="!state.loaded"
            @click="start"
          />
          <p class="note">Sound on. Your ratings stay in this browser, so you can stop and go on later.</p>
        </template>

        <!-- One by one -->
        <template v-else-if="test.stage === 'rate'">
          <div class="field-title first-title">
            {{ rated }} of {{ test.order.length }} rated
            <InfoTip
              text="Tap a number to go back to a sequence and change its stars. Keys: 1 to 5 give stars, the left and right arrows go back and on, space plays or pauses."
              label="About rating"
            />
          </div>
          <div class="places" :style="{ '--n': test.order.length }">
            <button
              v-for="(stars, k) in test.stars"
              :key="k"
              type="button"
              class="place"
              :class="{ current: k === test.at, rated: stars }"
              :aria-current="k === test.at ? 'true' : undefined"
              :aria-label="`Sequence ${k + 1}, ${stars ? `${stars} stars` : 'not rated'}`"
              @click="show(k)"
            >
              <b>{{ k + 1 }}</b><small>{{ stars ? `${stars}★` : '–' }}</small>
            </button>
          </div>
          <div class="rate-card">
            <strong>Sequence {{ test.at + 1 }}</strong>
            <div class="star-row" role="group" :aria-label="`Stars for sequence ${test.at + 1}`">
              <button
                v-for="n in STARS"
                :key="n"
                type="button"
                class="star-button"
                :class="{ on: n <= test.stars[test.at] }"
                :aria-pressed="n === test.stars[test.at]"
                :aria-label="`${n} ${n === 1 ? 'star' : 'stars'}`"
                @click="rate(n)"
              >
                ★
              </button>
            </div>
          </div>
          <div class="step-row">
            <UButton
              id="back"
              color="neutral"
              variant="soft"
              size="lg"
              icon="i-lucide-arrow-left"
              label="Back"
              :disabled="test.at === 0"
              @click="back"
            />
            <UButton
              id="next"
              size="lg"
              class="next"
              block
              :ui="{ trailingIcon: 'ms-0' }"
              trailing-icon="i-lucide-arrow-right"
              :label="nextLabel"
              :disabled="!test.stars[test.at]"
              @click="forward"
            />
          </div>
        </template>

        <!-- The favourite -->
        <template v-else-if="test.stage === 'pick'">
          <h2 class="aside-title">Pick your favourite</h2>
          <p class="copy">Tap one to see it. The song keeps running, so you can compare them at the same moment.</p>
          <ul class="picks" aria-label="Sequences, most stars first">
            <li v-for="k in byStars(test)" :key="k">
              <button
                type="button"
                class="pick"
                :class="{ current: k === test.at }"
                :aria-current="k === test.at ? 'true' : undefined"
                @click="show(k)"
              >
                <span class="pick-name">Sequence {{ k + 1 }}</span>
                <span class="pick-stars" :aria-label="`${test.stars[k]} stars`"
                  >{{ '★'.repeat(test.stars[k]) }}<i>{{ '★'.repeat(STARS - test.stars[k]) }}</i></span
                >
              </button>
            </li>
          </ul>
          <UButton
            id="choose"
            block
            size="lg"
            class="choose"
            icon="i-lucide-trophy"
            :label="`Sequence ${test.at + 1} is my favourite`"
            @click="choose"
          />
          <button type="button" class="text-button change" @click="rateAgain">Change the stars</button>
        </template>

        <!-- The result -->
        <template v-else>
          <div class="field-title first-title">Your favourite, sequence {{ test.favourite + 1 }}</div>
          <button
            type="button"
            class="winner"
            :class="{ current: test.at === test.favourite }"
            @click="show(test.favourite)"
          >
            <span class="winner-icon"><UIcon name="i-lucide-trophy" /></span>
            <span
              ><strong id="favourite">{{ result.favourite.name }}</strong
              ><small v-for="line in result.favourite.about" :key="line">{{ line }}</small></span
            >
          </button>

          <div class="field-title">
            Stars per combination
            <InfoTip label="About the table">
              <div class="legend">
                <p>
                  Rows are the {{ ROUND.rows.name }}s, columns the {{ ROUND.columns.name }}s. Tap a cell to play it.
                </p>
                <dl>
                  <template v-for="x in [...result.rows, ...result.columns]" :key="x.id"
                    ><dt>{{ x.name }}</dt>
                    <dd>{{ x.about }}</dd></template
                  >
                </dl>
              </div>
            </InfoTip>
          </div>
          <table class="matrix">
            <thead>
              <tr>
                <td />
                <th v-for="m in result.columns" :key="m.id" scope="col">{{ m.name }}</th>
                <th scope="col">Avg</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="a in result.rows" :key="a.id">
                <th scope="row">{{ a.name }}</th>
                <td v-for="c in a.cells" :key="c.id">
                  <button
                    type="button"
                    class="cell"
                    :class="{ favourite: c.favourite, current: c.place === test.at }"
                    :style="{ '--heat': c.stars / STARS }"
                    :aria-label="`${c.name}, ${c.stars} stars, sequence ${c.place + 1}`"
                    @click="show(c.place)"
                  >
                    {{ c.stars }}★
                  </button>
                </td>
                <td class="average">{{ a.average.toFixed(1) }}</td>
              </tr>
              <tr>
                <th scope="row">Avg</th>
                <td v-for="m in result.columns" :key="m.id" class="average">{{ m.average.toFixed(1) }}</td>
                <td />
              </tr>
            </tbody>
          </table>
          <button
            v-for="x in result.extras"
            :key="x.id"
            type="button"
            class="pick extra"
            :class="{ current: x.place === test.at }"
            @click="show(x.place)"
          >
            <span>{{ x.name }}</span>
            <span class="pick-stars" :aria-label="`${x.stars} stars`"
              >{{ '★'.repeat(x.stars) }}<i>{{ '★'.repeat(STARS - x.stars) }}</i></span
            >
          </button>

          <div class="step-row">
            <UButton
              id="copy-result"
              block
              color="neutral"
              variant="soft"
              :icon="state.copied ? 'i-lucide-check' : 'i-lucide-copy'"
              :label="state.copied ? 'Copied' : 'Copy result'"
              @click="copyResult"
            />
            <UButton
              id="download-result"
              block
              color="neutral"
              variant="soft"
              icon="i-lucide-download"
              label="Save as .txt"
              @click="downloadResult"
            />
          </div>
          <button id="start-again" type="button" class="text-button change" @click="startAgain">
            Start a new test
          </button>
        </template>

        <p v-if="state.problem" class="note problem">{{ state.problem }}</p>
        <p class="note credit">
          Music:
          <a :href="song.url" target="_blank" rel="noopener">“{{ song.title }}” by {{ song.artist }}</a
          >, {{ song.seconds }} s excerpt,
          <a :href="song.licenceUrl" target="_blank" rel="license noopener">{{ song.licence }}</a>
        </p>
      </aside>
    </main>

    <ShowTransport
      ref="transport"
      v-model:volume="state.volume"
      :playing="state.playing"
      :ready="state.loaded"
      :max="song.seconds"
      :title="test.stage === 'start' ? song.title : label(test.at)"
      :time="state.time"
      :duration="formatTime(song.seconds)"
      :end-label="test.stage === 'pick' || test.stage === 'result' ? 'loops' : 'end'"
      play-label="Play"
      pause-label="Pause"
      restart-label="Back to the start"
      @toggle="togglePlay"
      @restart="setTime(0)"
      @seek="setTime"
    />
    <audio ref="audio" preload="auto" :src="source" :loop="test.stage === 'pick' || test.stage === 'result'" />
  </div>
</template>

<style scoped>
.copy {
  margin: 0 0 16px;
  font-size: 13px;
  line-height: 1.6;
  color: #b8c7d3;
}
.sidebar .first-title {
  margin-top: 0;
}
.places {
  display: grid;
  grid-template-columns: repeat(var(--n), minmax(0, 1fr));
  gap: 5px;
}
.place {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 7px 0 6px;
  border-radius: 9px;
  cursor: pointer;
  color: #9fb0c1;
  background: #ffffff06;
  border: 1px solid var(--hairline);
  font-variant-numeric: tabular-nums;
}
.place b {
  font-size: 12px;
  font-weight: 600;
}
.place small {
  font-size: 10px;
  white-space: nowrap;
}
.place.rated small {
  color: var(--gold);
}
.place.current {
  color: #fff;
  background: linear-gradient(135deg, #1b2a40cc, #142033cc);
  border-color: #efc197aa;
}
.rate-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  padding: 14px 10px 12px;
  border-radius: 14px;
  background: linear-gradient(135deg, #1b2a40cc, #142033cc);
  border: 1px solid #ffffff10;
}
.rate-card strong {
  font-size: 14px;
  font-weight: 600;
}
.star-row {
  display: flex;
}
.star-button {
  display: grid;
  place-items: center;
  width: 48px;
  height: 46px;
  font-size: 34px;
  line-height: 1;
  cursor: pointer;
  color: #3d4e60;
  transition:
    color 0.12s,
    transform 0.12s;
}
.star-button:active {
  transform: scale(0.92);
}
.star-button.on {
  color: #f2c27f;
  text-shadow: 0 0 14px #efc19766;
}
/* Before a choice, the stars up to the pointer light up. */
@media (hover: hover) {
  .star-row:hover .star-button {
    color: #f2c27f;
  }
  .star-row .star-button:hover ~ .star-button {
    color: #3d4e60;
  }
}
.step-row {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}
.picks {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.pick {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  border-radius: 10px;
  cursor: pointer;
  color: inherit;
  font-size: 13px;
  background: #ffffff06;
  border: 1px solid var(--hairline);
}
.pick:hover {
  background: #ffffff0d;
}
.pick.current {
  background: linear-gradient(135deg, #1b2a40cc, #142033cc);
  border-color: #efc197aa;
}
.pick-stars {
  color: #f2c27f;
  letter-spacing: 1px;
}
.pick-stars i {
  color: #3d4e60;
  font-style: normal;
}
.extra {
  margin-top: 8px;
  font-size: 12px;
}
.choose {
  margin-top: 12px;
}
.change {
  display: block;
  margin: 14px auto 0;
  cursor: pointer;
  font-size: 12px;
}
.winner {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  text-align: left;
  padding: 14px;
  border-radius: 14px;
  cursor: pointer;
  color: inherit;
  background: linear-gradient(135deg, #1b2a40cc, #142033cc);
  border: 1px solid #efc19744;
}
.winner.current {
  border-color: #efc197aa;
}
.winner-icon {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 10px;
  font-size: 18px;
  color: #2a1a0c;
  background: linear-gradient(135deg, #f6d3a8, #e7a96c);
}
.winner strong {
  display: block;
  font-size: 15px;
  font-weight: 600;
}
.winner small {
  display: block;
  margin-top: 5px;
  font-size: 11px;
  line-height: 1.5;
  color: #a3b3c3;
}
.matrix {
  width: calc(100% + 8px);
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 4px;
  margin: 0 -4px;
  font-size: 11px;
}
.matrix th {
  font-weight: 500;
  color: #a3b3c3;
  line-height: 1.25;
  vertical-align: bottom;
}
.matrix thead td {
  width: 23%;
}
.matrix thead th {
  font-size: 10px;
}
.matrix tbody th {
  text-align: left;
  vertical-align: middle;
}
.matrix td {
  text-align: center;
}
.cell {
  width: 100%;
  padding: 11px 0;
  border-radius: 9px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: #f4e7d5;
  background: rgb(239 193 151 / calc(var(--heat) * var(--heat) * 0.42 + 0.03));
  border: 1px solid transparent;
}
.cell.favourite {
  border-color: var(--gold);
}
.cell.current {
  box-shadow: 0 0 0 2px #ffffff55;
}
.average {
  color: #cbd6df;
  font-variant-numeric: tabular-nums;
}
.legend {
  max-width: 290px;
  padding: 10px 12px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ui-text-toned);
}
.legend dt {
  margin-top: 8px;
  color: var(--gold-soft);
}
.credit {
  margin-top: 18px;
}
.problem {
  color: #f0b9a5;
}
@media (max-width: 720px) {
  /* The house and the stars fit on one phone screen, above the floating play bar; the
     house stays in view under the header while a longer list scrolls. */
  .stage {
    position: sticky;
    top: 78px;
    z-index: 2;
    height: 43dvh;
    min-height: 280px;
  }
  .show-main {
    padding-top: 12px;
  }
  .sidebar {
    padding-top: 14px;
  }
  .scene-footer {
    display: none;
  }
}
</style>
