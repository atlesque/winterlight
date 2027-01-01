// Keeps a page's settings (sliders, switches, volume) in this browser's storage,
// so the page opens with them as they were last left. Call restore() from
// onMounted, before anything reads the settings: restoring during setup would
// make the prerendered HTML and the hydrated page disagree. Each field keeps its
// default when nothing was saved, or when the saved value isn't of the same type
// or falls outside `ranges`.
export function useSavedSettings(key, state, fields, ranges = {}) {
  const LOCAL = `winterlight-settings-${key}`;
  function restore() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(LOCAL) || 'null');
    } catch {}
    if (saved && typeof saved === 'object')
      for (const f of fields) {
        const v = saved[f],
          range = ranges[f];
        if (typeof v !== typeof state[f]) continue;
        if (range && (v < range[0] || v > range[1])) continue;
        state[f] = v;
      }
    watch(
      () => fields.map(f => state[f]),
      () => {
        try {
          localStorage.setItem(LOCAL, JSON.stringify(Object.fromEntries(fields.map(f => [f, state[f]]))));
        } catch {}
      },
    );
  }
  return { restore };
}
