<script setup>
import { createScene } from '~~/src/scene.js';
import { createOriginalScene } from '~~/src/original/scene.js';
import { HOUSES } from '~/composables/useShowPlayer.js';
import { SITE, SHARE_IMAGE } from '~/composables/usePageMeta.js';
import { EYES, S_HOOKS, ADHESIVE } from '~~/src/hooks.js';
const HOOKS_TIP = `Shows what holds the facade props up. Cyan rings are the ${EYES.length} screw eyes drilled into the wall: every outline corner and end plus the middle of long top runs, the two letter laths, and four per Christmas circle, whose two wires are drawn in grey. Magenta rings are the ${S_HOOKS.length} S-hooks over the gutter that carry the upper strip and the garage eave strip. Green rings are the ${ADHESIVE.length} outdoor adhesive hooks that hold the peace sign on the door's glass.`;

// One page, both houses: the original filmed house and ours run the same
// channels, the same detected cue file and the same video clock. The toggle
// shows one of them or both stacked; src/props.js places each prop on ours.
const TITLE = 'Winterlight · 3D Christmas light show synced to Wizards in Winter';
const DESCRIPTION =
  'An interactive 3D Christmas light show synced to Wizards in Winter. Switch between the original filmed house and a Belgian house running the same show prop for prop, or watch both in split view.';
const ORIGINAL_CUES =
  "Prop brightness is detected from the original video, one value per frame. The lights follow that video, or its soundtrack if the video isn't loaded.";
const houses = {
  original: {
    createScene: createOriginalScene,
    page: {
      label: '3D model of the original filmed house',
      heading: 'h2',
      title: 'Original house',
      subtitle: '3D model traced from the filmed video',
      overlayNote:
        'Lights from the model over the original video, lined up frame by frame. Difference turns matching light dark.',
    },
  },
  ours: {
    createScene,
    page: {
      label: "3D model of our house with the original show's props",
      heading: 'h1',
      title: 'Our house',
      subtitle: 'Same props and timing as the original',
    },
  },
};
const modes = {
  ours: {
    title: TITLE,
    videoView: 'Street view',
    scaleTag: 'Concept dimensions · facade and garden props',
    cueNote: `Each prop on our house matches one in the original and uses its timing. ${ORIGINAL_CUES}`,
    allOnHint: 'Every prop lit at full brightness',
  },
  original: {
    title: 'Winterlight · The original Wizards in Winter house in 3D',
    videoView: 'Video view',
    scaleTag: 'Layout traced from the filmed show · dimensions estimated',
    cueNote: ORIGINAL_CUES,
    allOnHint: 'Reference: compare with the final frame of the video',
  },
  split: {
    title: TITLE,
    videoView: 'Front view',
    scaleTag: 'Original on top · our house below',
    cueNote: `${ORIGINAL_CUES} Both houses use the same values.`,
    allOnHint: 'Every prop lit at full brightness on both houses',
  },
};
const TOGGLE = [
  { mode: 'ours', label: 'Our house', icon: 'i-lucide-house' },
  { mode: 'original', label: 'Original', icon: 'i-lucide-film' },
  { mode: 'split', label: 'Split view', icon: 'i-lucide-rows-2' },
];

const player = useShowPlayer({ houses, modes });
const { el, state, page } = player;

usePageMeta({
  path: '/',
  title: () => page.value.title,
  shareTitle: TITLE,
  description: DESCRIPTION,
  head: {
    script: [
      {
        type: 'application/ld+json',
        innerHTML: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'Winterlight',
          url: `${SITE}/`,
          description: DESCRIPTION,
          image: SHARE_IMAGE,
          inLanguage: 'en',
        }),
      },
    ],
  },
});
</script>

<template>
  <div id="app" class="show-page">
    <FestiveSky />
    <AppHeader>
      <div class="house-toggle" role="group" aria-label="House">
        <button
          v-for="t in TOGGLE"
          :key="t.mode"
          :data-mode="t.mode"
          :aria-pressed="state.mode === t.mode"
          @click="player.setMode(t.mode)"
        >
          <UIcon :name="t.icon" class="toggle-icon" />{{ t.label }}
        </button>
      </div>
    </AppHeader>

    <main class="show-main">
      <section class="stage" :class="{ overlay: state.overlayOn }" :data-mode="state.mode" aria-label="3D light show">
        <div class="panes">
          <section
            v-for="id in HOUSES"
            v-show="player.shows(id)"
            :id="`pane-${id}`"
            :key="id"
            :ref="
              id === 'original'
                ? e => {
                    el.originalPane.value = e;
                  }
                : undefined
            "
            class="pane"
            :class="{
              overlay: id === 'original' && state.overlayOn,
              difference: id === 'original' && state.overlayDiff,
            }"
            :style="id === 'original' ? { '--model-mix': state.overlayMix / 100 } : undefined"
            :data-house="id"
            :aria-label="houses[id].page.label"
          >
            <canvas
              v-if="id === 'original'"
              id="overlay-video"
              :ref="
                e => {
                  el.overlayCanvas.value = e;
                }
              "
              class="overlay-video"
              :hidden="!state.overlayOn"
            />
            <div
              :id="`viewport-${id}`"
              :ref="
                e => {
                  el.viewports[id].value = e;
                }
              "
              class="viewport"
            />
            <div class="scene-heading">
              <component :is="houses[id].page.heading" class="eyebrow scene-title"
                ><span class="dot" /> {{ houses[id].page.title }}</component
              >
              <p>{{ houses[id].page.subtitle }}</p>
            </div>
            <div v-if="id === 'original'" v-show="state.overlayOn" id="overlay-controls" class="overlay-controls">
              <label class="mix"
                >Model opacity
                <USlider
                  v-model="state.overlayMix"
                  :min="0"
                  :max="100"
                  size="xs"
                  class="w-28"
                  aria-label="Model opacity"
              /></label>
              <UCheckbox v-model="state.overlayDiff" label="Difference" size="xs" />
              <small id="overlay-note">{{ state.overlayNote }}</small>
            </div>
          </section>
        </div>
        <SceneViews :street-label="page.videoView" @view="player.pressView">
          <UButton
            v-show="state.mode === 'ours' && state.wiring"
            id="view-garage"
            size="xs"
            color="neutral"
            variant="soft"
            icon="i-lucide-warehouse"
            label="Garage view"
            @click="player.pressView('garage')"
          />
          <UButton
            v-show="player.shows('original')"
            id="view-overlay"
            size="xs"
            :color="state.overlayOn ? 'primary' : 'neutral'"
            :variant="state.overlayOn ? 'subtle' : 'soft'"
            icon="i-lucide-layers"
            label="Overlay video"
            :aria-pressed="state.overlayOn"
            @click="player.pressView('overlay')"
          />
        </SceneViews>
        <div class="scene-footer">
          <span>Drag to orbit · Scroll to zoom · ← → step one frame</span
          ><span id="scale-tag" class="scale-tag">{{ page.scaleTag }}</span>
        </div>
        <div v-if="state.sceneError" id="scene-error">{{ state.sceneError }}</div>
      </section>

      <aside class="sidebar">
        <div class="source-card">
          <span class="music-icon"><UIcon name="i-lucide-music-4" /></span>
          <div>
            <strong>Wizards in Winter <InfoTip :text="page.cueNote" label="How the timing works" /></strong
            ><small id="cue-info">{{ state.cueInfo }}</small>
          </div>
          <UBadge id="cue-chip" :label="state.cueChip" color="primary" variant="subtle" size="sm" class="chip" />
        </div>

        <div class="video-panel">
          <video
            id="video"
            :ref="
              e => {
                el.video.value = e;
              }
            "
            playsinline
            preload="auto"
            muted
          />
          <div v-show="state.videoEmpty" id="video-empty" class="video-empty">
            <div class="load-row">
              <label class="load-video"
                ><UIcon name="i-lucide-upload" /> Load the original video<input
                  id="video-file"
                  :ref="
                    e => {
                      el.videoFile.value = e;
                    }
                  "
                  type="file"
                  accept="video/mp4,video/*"
                  @change="player.pickVideo"
              /></label>
              <InfoTip
                text="Your MP4 of the official video. It stays on this computer and is remembered in this browser."
                label="About loading the video"
              />
            </div>
          </div>
        </div>
        <p class="note video-status">
          <span id="video-status">{{ state.videoStatus }}</span>{{ ' ' }}
          <button v-show="state.videoChange" id="video-change" class="text-button" @click="player.changeVideo">
            Change video
          </button>
        </p>
        <p v-if="state.playbackError" id="cue-note" class="note">{{ state.playbackError }}</p>

        <div class="settings">
          <label class="range-label" for="brightness"
            >Light intensity <span id="brightness-value">{{ state.brightness }}%</span></label
          >
          <USlider
            id="brightness"
            v-model="state.brightness"
            :min="5"
            :max="100"
            size="sm"
            aria-label="Light intensity"
          />
          <div class="switch-row">
            <span class="label-with-tip"
              >All props on <InfoTip :text="page.allOnHint" label="About all props on"
            /></span>
            <USwitch id="all-on" v-model="state.allOn" aria-label="All props on" />
          </div>
          <div v-show="player.shows('ours')" class="switch-row">
            <span class="label-with-tip"
              >Wiring
              <InfoTip
                text="Shows how our house is wired: the garage door opens on the facade controller box, the garden box stands behind the front-left bush with its mains and network feed from the garage, and each port's data cable runs out in its own colour, with the power injection points in red and their 12 V feeds. The wiring plan page has the full diagram. Inside each prop a thin line follows the pixels in data order, from a green dot on pixel 1 (the IN pigtail) to a red dot on the last pixel (the OUT pigtail)."
                label="About the wiring"
            /></span>
            <USwitch id="wiring" v-model="state.wiring" aria-label="Show wiring" />
          </div>
          <p v-show="player.shows('ours') && state.wiring" class="note wiring-note">
            <a href="/wiring.html">Open the wiring plan</a> · <a href="/pixels.html">Pixel order</a>
          </p>
          <div v-show="player.shows('ours')" class="switch-row">
            <span class="label-with-tip"
              >Hook positions <InfoTip :text="HOOKS_TIP" label="About the hook positions"
            /></span>
            <USwitch id="hooks" v-model="state.hooks" aria-label="Show hook positions" />
          </div>
        </div>
        <div class="field-title">
          Props <span id="frame-label" class="note">{{ state.frameLabel }}</span>
          <button
            v-if="state.focus.length"
            id="clear-picks"
            type="button"
            class="text-button clear-picks"
            @click="player.clearPicks"
          >
            Show all ({{ state.focus.length }} picked)
          </button>
        </div>
        <p id="pick-hint" class="note pick-hint">
          {{
            state.focus.length
              ? 'Picked props glow at full brightness, the rest are dimmed. Tap again or press Esc to undo.'
              : 'Tap a prop to highlight it on the house, or a row title for the whole prop.'
          }}
        </p>
        <PropBoard
          :ref="
            e => {
              el.board.value = e;
            }
          "
          :picked="state.focus"
          @pick="player.togglePick"
        />
      </aside>
    </main>

    <ShowTransport
      :ref="
        e => {
          el.transport.value = e;
        }
      "
      v-model:volume="state.volume"
      :playing="state.playing"
      :ready="state.ready"
      :frame="state.frame"
      :title="state.rangeName"
      :time="state.time"
      :duration="state.duration"
      :start-label="state.rangeStart"
      :end-label="state.rangeEnd"
      @toggle="player.togglePlay"
      @restart="player.restart"
      @step="player.step"
      @seek="player.seek"
    />
    <audio
      id="audio"
      :ref="
        e => {
          el.audio.value = e;
        }
      "
      preload="metadata"
      src="/media/wizards-in-winter.m4a"
    />
  </div>
</template>
