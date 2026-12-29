// Reads an analysis (tools/autoseq/, src/listen/): what a song does, without a
// word about lights. The mappings beside this file only use what is here, so
// one analysis serves any set of props.
//
// A layer's role says what it does in the music, whichever analysis heard it:
//   pulse    low, sharp hits (the kick)        chords  the accompaniment
//   snap     the hits that answer (the snare)  lead    the instrumental melody
//   shimmer  the fast, light ones (cymbals)    voice   the sung melody
//   bass     the low line
// An event has a start t, a length d, a strength v and a height h (low to high
// pitch within its layer), the last two from 0 to 1.
export const ROLES = ['pulse', 'snap', 'shimmer', 'bass', 'chords', 'lead', 'voice'];

// The index of the last item that starts at or before t, or -1.
export function lastAt(items, t) {
  let a = 0,
    b = items.length;
  while (a < b) {
    const m = (a + b) >> 1;
    if (items[m].t <= t) a = m + 1;
    else b = m;
  }
  return a - 1;
}

export function readAnalysis(data) {
  if (data?.format !== 'winterlight-analysis' || data.version !== 1) throw new Error('Not a winterlight analysis');
  const { rate, seconds } = data;
  const curve = values => t => {
    const at = Math.max(0, Math.min(values.length - 1, t * rate)),
      k = Math.floor(at),
      next = values[Math.min(values.length - 1, k + 1)];
    return (values[k] + (next - values[k]) * (at - k)) / 100;
  };
  const layers = data.layers.map(l => {
    if (!ROLES.includes(l.role)) throw new Error(`Unknown role ${l.role}`);
    const events = l.events.map(([t, d, v, h], i) => ({ i, t, d, v, h, end: t + d })),
      longest = events.reduce((m, e) => Math.max(m, e.d), 0);
    return {
      role: l.role,
      name: l.name,
      weight: l.weight,
      events,
      level: curve(l.curve),
      // Events that still matter at t: started, and ended no longer than tail seconds ago.
      active(t, tail = 1) {
        const out = [];
        for (let k = lastAt(events, t); k >= 0 && events[k].t > t - longest - tail; k--)
          if (events[k].end + tail > t) out.push(events[k]);
        return out;
      },
      // The event playing or last played at t.
      last: t => events[lastAt(events, t)],
    };
  });
  const beats = data.beats.map(([t, n, v, parts = 4], i) => ({ i, t, n, v, parts }));
  const bars = [];
  for (const b of beats) {
    if (b.n === 1 || !bars.length) bars.push({ t: b.t, first: b.i, beats: 0 });
    bars.at(-1).beats++;
  }
  bars.forEach((b, i) => {
    b.i = i;
    b.end = bars[i + 1]?.t ?? seconds;
  });
  const sections = data.sections.map((s, i) => ({ ...s, i, t: s.from }));
  return {
    title: data.source?.title,
    method: data.method,
    seconds,
    tempo: data.tempo,
    beats,
    bars,
    sections,
    layers,
    energy: curve(data.energy),
    // How much the drums race, from 0 to 1, and where the whole band holds still for a moment.
    race: data.race ? curve(data.race) : () => 0,
    stops: (data.stops ?? []).map(([t, end]) => ({ t, end })),
    // How loud the singing is, from 0 to 1.
    singing: data.singing ? curve(data.singing) : null,
    // How the sound itself swells, for music without players.
    air: data.air && {
      ...Object.fromEntries(['low', 'mid', 'high', 'soft'].map(name => [name, curve(data.air[name])])),
      events: data.air.events.map(([t, v, h], i) => ({ i, t, v, h })),
    },
    layer: role => layers.find(l => l.role === role),
    beatAt: t => beats[Math.max(0, lastAt(beats, t))],
    barAt: t => bars[Math.max(0, lastAt(bars, t))],
    sectionAt: t => sections[Math.max(0, lastAt(sections, t))],
    // How far through its beat t is, 0 to 1.
    phase(t) {
      const k = Math.max(0, lastAt(beats, t)),
        a = beats[k].t,
        b = beats[k + 1]?.t ?? a + 60 / data.tempo;
      return Math.max(0, Math.min(1, (t - a) / (b - a)));
    },
  };
}
