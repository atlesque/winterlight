import { prepareOriginalCues } from '~~/src/original/cues.js';

// Pieces both show pages (the light show and Sequences) build their player
// from: time formatting, the detected cue file, the 3D scene's creation and
// the animation loop, and the keyboard shortcuts.
export const formatTime = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export const WEBGL_ERROR = 'The 3D scene needs WebGL. Enable hardware acceleration or try a WebGL-capable browser.';

// Builds a house's 3D scene in host; without WebGL it reports the error and returns null.
export function createHouseScene(factory, host, onError) {
  try {
    return factory(host);
  } catch (error) {
    onError?.(WEBGL_ERROR);
    console.error(error);
    return null;
  }
}

// The detected cue file, fetched once per page load and prepared for a channel list
// (the original's CHANNELS or our OWN_CHANNELS).
let cueFile = null;
export async function loadShowCues(channels) {
  cueFile ||= fetch('/outputs/original-house-cues.json').then(async response => {
    if (!response.ok) throw new Error('No detected timing has been published yet.');
    return response.json().catch(() => {
      throw new Error('No detected timing has been published yet.');
    });
  });
  try {
    return prepareOriginalCues(await cueFile, channels);
  } catch (error) {
    cueFile = null;
    throw error;
  }
}

// Runs fn(timestamp) every animation frame while the component is mounted.
export function useFrameLoop(fn) {
  let request = 0;
  const tick = now => {
    request = requestAnimationFrame(tick);
    fn(now);
  };
  onMounted(() => {
    request = requestAnimationFrame(tick);
  });
  onBeforeUnmount(() => cancelAnimationFrame(request));
}

// Space plays or pauses; with step, ← → (and , .) step one frame and Shift+← → one second;
// Esc calls escape. Text fields and other sliders keep their own keys; the
// timeline (timeline() returns it) takes the arrows here.
export function usePlayerKeys({ toggle, step, stepSecond = () => 1, escape, timeline = () => null }) {
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target,
      tag = target?.tagName;
    if (
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      target?.isContentEditable ||
      (tag === 'INPUT' && !['range', 'checkbox'].includes(target.type))
    )
      return;
    if ((target?.type === 'range' || target?.getAttribute?.('role') === 'slider') && target !== timeline()) return;
    if (step && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      step((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? stepSecond() : 1));
    } else if (step && (e.key === ',' || e.key === '.')) {
      e.preventDefault();
      step(e.key === ',' ? -1 : 1);
    } else if (e.key === ' ' && tag !== 'BUTTON') {
      e.preventDefault();
      toggle();
    } else if (e.key === 'Escape') escape?.();
  }
  onMounted(() => addEventListener('keydown', onKey));
  onBeforeUnmount(() => removeEventListener('keydown', onKey));
}
