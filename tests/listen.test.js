import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { AIR_RATE, air } from '../src/listen/air.js';
import { countBeats } from '../src/listen/beats.js';
import { eachFrame, hann } from '../src/listen/fft.js';
import { form, settle, singingCurve } from '../src/listen/form.js';
import { arrange } from '../src/listen/grid.js';
import { readModel } from '../src/listen/model.js';
import { chroma, salience } from '../src/listen/pitch.js';
import { RACE_RATE, countOut, racing, restart, slotsOf, stopsIn } from '../src/listen/rhythm.js';
import { SINGING_RATE, singing } from '../src/listen/singing.js';
import { HITS, HOP, joinSound, samplesFor, separate } from '../src/listen/spectra.js';
import { connect } from '../src/listen/falcon-player.js';
import { safeName, titleOf } from '../src/listen/song-name.js';
import { makeSequence } from '../src/autoseq/index.js';
import { decodeFseq, encodeFseq, frameCount, renderSequence } from '../src/software/fseq.js';
import { packPlan } from '../src/autoseq/plan.js';
import { recorded } from '../src/listen/recorded.js';
import { BULBS } from '../src/sequences/field.js';
import { TOTAL_CHANNELS } from '../src/software/plan.js';

// The song page (app/pages/songs.vue). Its networks aren't in this repository, so these tests listen to made-up sounds
// with known answers; docs/song-page.md says how the whole chain was compared with the Python version.
const RATE = 44100,
  sine = (f, seconds, level = 0.5) =>
    Float32Array.from({ length: seconds * RATE }, (_, i) => level * Math.sin((2 * Math.PI * f * i) / RATE)),
  strongest = row => row.indexOf(Math.max(...row));

test('the transform finds a tone in the right bin of every frame', () => {
  const heard = [],
    size = 1024;
  eachFrame(sine((RATE / size) * 37, 0.2), { size, hop: 441, to: 15, window: hann(size) }, (k, re, im) => {
    heard[k] = strongest(Array.from(re.subarray(0, size / 2), (r, b) => Math.hypot(r, im[b])));
  });
  assert.equal(heard.length, 15);
  assert.ok(heard.slice(2, 14).every(b => b === 37));
});

test('beats are counted in bars of the right length, at the right moments', () => {
  for (const [perBar, every] of [
    [4, 50],
    [3, 60],
  ]) {
    const frames = 3000,
      heard = new Float32Array(frames * 2).fill(0.01);
    for (let b = 0, f = 20; f < frames; b++, f += every) heard[2 * f + (b % perBar ? 0 : 1)] = 0.9;
    const beats = countBeats(heard);
    assert.equal(beats.length, Math.ceil((frames - 20) / every));
    beats.forEach(([t, n], b) => {
      assert.ok(Math.abs(t - (20 + b * every) / 100) < 0.011, `beat ${b} at ${t}`);
      assert.equal(n, (b % perBar) + 1);
    });
  }
  assert.deepEqual(countBeats(new Float32Array(400)), []);
});

test('drums and ringing notes come apart, in pieces the same as in one go', () => {
  const tone = sine(440, 4),
    song = tone.slice();
  for (let hit = 0.5; hit < 4; hit += 0.5) for (let i = 0; i < 60; i++) song[hit * RATE + i] += i % 2 ? 0.9 : -0.9;
  const total = 1 + Math.floor(song.length / HOP),
    part = (from, to) => ({ from, to, ...separate(samplesFor(song, from, to, total), from, to, total) }),
    whole = part(0, total),
    ringing = joinSound([whole], song.length),
    halves = joinSound([part(0, 170), part(170, total)], song.length),
    wide = Object.values(HITS).reduce((n, [a, b]) => n + b - a, 0),
    drums = Array.from({ length: total }, (_, f) =>
      whole.hits.subarray(f * wide, (f + 1) * wide).reduce((a, b) => a + b, 0),
    );
  // The loudest drum frames are the clicks; the ringing sound is the tone without them.
  assert.ok(drums[50] > 20 * drums[25] && drums[100] > 20 * drums[125]);
  let off = 0,
    apart = 0;
  for (let i = RATE / 2 - 2000; i < 3.4 * RATE; i++) {
    off = Math.max(off, Math.abs(ringing[i] - tone[i]));
    apart = Math.max(apart, Math.abs(ringing[i] - halves[i]));
  }
  assert.ok(off < 0.25, `ringing sound is ${off} off`);
  assert.ok(apart < 1e-5, `pieces differ ${apart}`);
});

test('notes get their name and height', () => {
  const song = new Float32Array(2 * RATE);
  // An A of 220 Hz with overtones.
  [1, 0.5, 0.3].forEach((v, k) => sine(220 * (k + 1), 2, v * 0.4).forEach((x, i) => (song[i] += x)));
  const names = chroma(song),
    heights = salience(song, { low: 195.99771799087463, notes: 29, weights: [1, 0.8, 0.6, 0.4] });
  assert.equal(strongest(names.data.subarray(10 * 12, 11 * 12)), 9);
  assert.equal(strongest(heights.data.subarray(100 * 29, 101 * 29)), 2); // two semitones above G3
});

test('singing is told from a steady instrument', () => {
  const song = new Float32Array(12 * RATE);
  // Three steady notes, and from 4 to 8 s a voice as loud as one of them that goes to another note every half second.
  for (const f of [220, 277, 330]) sine(f, 12, 0.2).forEach((x, i) => (song[i] += x));
  let phase = 0;
  for (let i = 4 * RATE; i < 8 * RATE; i++) {
    phase += (2 * Math.PI * [523, 587, 494, 659, 440][Math.floor((2 * i) / RATE) % 5]) / RATE;
    song[i] += 0.2 * Math.sin(phase);
  }
  const quiet = new Float32Array(song.length),
    voice = singing(song, song),
    loud = (from, to) => {
      const part = voice.slice(Math.round(from * SINGING_RATE), Math.round(to * SINGING_RATE));
      return part.reduce((a, b) => a + b, 0) / part.length;
    };
  assert.ok(loud(5, 7) > 3 * loud(1, 3), `${loud(5, 7)} against ${loud(1, 3)}`);
  assert.ok(loud(5, 7) > 3 * loud(9, 11));
  // Whoever stands at one side of the recording isn't the singer.
  assert.ok(Math.max(...singing(song, quiet)) < 0.01 * Math.max(...voice));
});

test('a verse and a chorus that are equally loud are told apart by how much of the sound is in use', () => {
  // Bars of 2 s. Every kind of part fills other bands, from the bass (0) to the cymbals (127), at the same total power;
  // the part before the chorus is even fuller than the chorus.
  const kinds = { verse: [0, 10, 60, 76], before: [0, 112], chorus: [0, 10, 16, 94], end: [0, 6] },
    order = ['verse', 'before', 'chorus', 'verse', 'before', 'chorus', 'chorus', 'end'],
    bars = order.flatMap(kind => Array(8).fill(kind)),
    frames = bars.length * 200,
    mel = new Float32Array(frames * 128).fill(1e-4);
  bars.forEach((kind, b) => {
    const spans = kinds[kind],
      used = [];
    for (let k = 0; k < spans.length; k += 2) for (let m = spans[k]; m < spans[k + 1]; m++) used.push(m);
    for (let f = b * 200; f < (b + 1) * 200; f++)
      for (const m of used) mel[f * 128 + m] = (100 / used.length) * (1 + 0.1 * Math.sin(f * m));
  });
  const parts = form(
    { mel, voice: new Float32Array(1500).fill(1), notes: { data: new Float32Array(bars.length * 20 * 12).fill(1) } },
    Array.from({ length: 4 * bars.length }, (_, k) => ({ t: k / 2, n: ((k + 2) % 4) + 1 })),
    2 * bars.length,
  );
  // The bars are counted from the wrong beat, and still every part starts where the sound changes.
  assert.deepEqual(
    parts.map(p => p.from),
    [0, 16, 32, 48, 64, 80, 112],
  );
  const [verse, before, chorus, again, , last] = parts.map(p => p.level);
  assert.ok(verse < 0.5 && Math.abs(verse - again) < 0.02, `verse ${verse} and ${again}`);
  assert.ok(before > verse && before <= 0.7, `before the chorus ${before}`);
  assert.ok(chorus >= 0.9 && last >= 0.9, `chorus ${chorus} and ${last}`);
  assert.equal(parts[2].kind, parts[5].kind);
  // For the colours: the same letter for what comes back, another one for what differs. The end is too short to count.
  assert.deepEqual(
    parts.slice(0, 6).map(p => p.kind),
    [0, 1, 2, 0, 1, 2],
  );
});

test('a part whose bars were counted two beats off still starts where the sound changes', () => {
  // Half of the bands until 21 s, and all of them after it. The beats are half a second apart.
  const mel = new Float32Array(40 * 100 * 128).fill(1e-4);
  for (let f = 0; f < 4000; f++) mel.fill(1, f * 128, f * 128 + (f < 2100 ? 64 : 128));
  const beats = Array.from({ length: 80 }, (_, k) => ({ t: k / 2, n: (k % 4) + 1 })),
    starts = from =>
      settle(
        { mel },
        [
          { from: 0, to: from, kind: 0, level: 0.3 },
          { from, to: 40, kind: 1, level: 1 },
        ],
        beats,
        40,
      );
  for (const from of [20, 21, 22, 23.5])
    assert.deepEqual(starts(from), [
      { from: 0, to: 21, kind: 0, level: 0.3 },
      { from: 21, to: 40, kind: 1, level: 1 },
    ]);
  // Where nothing changes, a part keeps its place.
  mel.fill(1);
  assert.equal(starts(22)[1].from, 22);
});

test('a chorus starts on the beat on which the bass comes back', () => {
  // A steady bass and band, a breath without bass from 20.5 s, and a bass drum on every beat from 21 s. The guitars
  // only join at 22 s, the start of a bar as they were counted.
  const mel = new Float32Array(40 * 100 * 128).fill(1);
  for (let f = 0; f < 4000; f++) {
    const t = f / 100;
    if (t < 22) mel.fill(1e-2, f * 128 + 46, f * 128 + 94);
    mel.fill(t < 20.5 ? 1 : t < 21 ? 1e-4 : t % 0.5 < 0.2 ? 200 : 1, f * 128, f * 128 + 6);
  }
  const beats = Array.from({ length: 80 }, (_, k) => ({ t: k / 2, n: (k % 4) + 1 })),
    start = (from, level) =>
      settle(
        { mel },
        [
          { from: 0, to: from, kind: 0, level: 0.3 },
          { from, to: 40, kind: 1, level },
        ],
        beats,
        40,
      )[1].from;
  assert.equal(start(22, 1), 21);
  assert.equal(start(20, 1), 21);
  assert.equal(start(21, 1), 21);
});

test('the loudness of the singing tells soft words from loud ones, and is nothing without a singer', () => {
  const voice = Float32Array.from({ length: 1000 }, (_, i) => (i < 400 ? 1e-3 : i < 700 ? 1e4 : 1e5)),
    curve = singingCurve(voice);
  assert.ok(curve[100] === 0 && curve[500] > 0.1 && curve[500] < 0.6 && curve[900] === 1, `${curve[500]}`);
  assert.ok(singingCurve(new Float32Array(1000)).every(v => v === 0));
});

// A track of hits at 100 frames a second, each a few frames long.
const track = (seconds, times) => {
  const x = new Float64Array(seconds * 100);
  for (const [t, v = 1] of times) for (let i = 0; i < 4; i++) x[Math.round(t * 100) + i] = v * (1 - i / 4);
  return x;
};
const steps = (from, to, by) => Array.from({ length: Math.round((to - from) / by) }, (_, k) => [from + k * by]);

test('a fast song that was counted in half its beats gets all of them, in thirds where it is played in thirds', () => {
  const counted = steps(0, 40, 0.96).map(([t], k) => [t, (k % 4) + 1]),
    slow = countOut(counted, track(41, steps(0, 40, 0.96)), 40),
    fast = countOut(counted, track(41, [...steps(0, 20, 0.12), ...steps(20.16, 40, 0.16)]), 40);
  assert.equal(slow.beats.length, 42);
  assert.equal(fast.beats.length, 84);
  assert.deepEqual(
    fast.beats.slice(0, 9).map(b => b.n),
    [1, 2, 3, 4, 1, 2, 3, 4, 1],
  );
  assert.ok(fast.beats.slice(0, 30).every(b => !b.thirds) && fast.beats.slice(54, 82).every(b => b.thirds));
  // Four moments in a beat, or three.
  const at = slotsOf(fast.beats, 0.48, 40),
    inside = (from, to) => at.filter(s => s.t > from - 0.01 && s.t < to - 0.01).length;
  assert.equal(inside(4.8, 9.6), 40);
  assert.equal(inside(33.6, 38.4), 30);
});

test('bars are counted from the start of every part', () => {
  const beats = Array.from({ length: 32 }, (_, k) => ({ t: k / 2, n: (k % 4) + 1 }));
  restart(beats, [{ from: 0 }, { from: 5 }, { from: 9 }], 4);
  assert.deepEqual(
    beats.filter(b => b.n === 1).map(b => b.t),
    [0, 2, 4, 5, 7, 9, 11, 13, 15],
  );
});

test('two bass drums race, a plain beat is no race', () => {
  const kicks = [...steps(0, 10, 0.5), ...steps(10, 20, 0.12), ...steps(20, 30, 0.5)],
    events = kicks.map(([t]) => ({ t })),
    race = racing({ kick: track(31, kicks), snare: track(31, steps(0, 30, 1)) }, events, 3000),
    most = (from, to) => Math.max(...race.slice(from * RACE_RATE, to * RACE_RATE)),
    least = (from, to) => Math.min(...race.slice(from * RACE_RATE, to * RACE_RATE));
  assert.ok(most(0, 8.5) === 0 && most(21.5, 29) === 0);
  assert.ok(least(11, 19) > 0.8, `${least(11, 19)}`);
});

test('a moment in which the whole band holds still is found, a rhythm with gaps is not', () => {
  const loud = (seconds, still) => {
    const mel = new Float32Array(seconds * 100 * 128).fill(1);
    for (const [a, b] of still) mel.fill(1e-4, a * 100 * 128, b * 100 * 128);
    return stopsIn(mel, seconds * 100);
  };
  const [stop, ...others] = loud(30, [[12, 12.8]]);
  assert.equal(others.length, 0);
  assert.ok(Math.abs(stop.from - 12) < 0.06 && Math.abs(stop.to - 12.8) < 0.06, JSON.stringify(stop));
  assert.deepEqual(loud(30, [[12, 12.2]]), []);
  assert.deepEqual(
    loud(
      30,
      Array.from({ length: 12 }, (_, k) => [4 + 2 * k, 4.6 + 2 * k]),
    ),
    [],
  );
});

test('a soft passage has as much to tell as a loud one, and silence has nothing', () => {
  // Half a minute that swells every 10 s, 20 dB under the half minute after it, with three plucked notes.
  const seconds = 60,
    frames = seconds * 100,
    plucks = [7, 14.5, 21],
    mel = new Float32Array(frames * 128);
  for (let f = 0; f < frames; f++) {
    const t = f / 100,
      base = (t < 30 ? 0.01 : 1) * 10 ** (0.4 * Math.sin((2 * Math.PI * t) / 10));
    for (let m = 0; m < 128; m++) {
      const pluck = plucks.find(p => t >= p && t < p + 1 && m >= 40 && m < 80);
      mel[f * 128 + m] = base * (1 + (pluck ? 8 * Math.exp(-5 * (t - pluck)) : 0));
    }
  }
  const heard = air(mel, frames),
    part = (name, from, to) => heard[name].slice(from * AIR_RATE, to * AIR_RATE);
  for (const name of ['low', 'high'])
    for (const from of [5, 35]) {
      const x = part(name, from, from + 20);
      assert.ok(Math.max(...x) > 0.85 && Math.min(...x) < 0.2, `${name} from ${from} s: ${Math.min(...x)}`);
    }
  assert.ok(Math.min(...part('soft', 3, 26)) > 0.9 && Math.max(...part('soft', 33, 57)) < 0.5);
  for (const t of plucks)
    assert.ok(
      heard.events.some(e => Math.abs(e.t - t) < 0.15),
      `the note at ${t} s`,
    );
  const none = air(new Float32Array(frames * 128), frames);
  assert.equal(none.events.length, 0);
  for (const name of ['low', 'mid', 'high']) assert.ok(none[name].every(v => v === 0));
});

// Everything the song page does with a sound, except for the networks that count beats and name chords.
function listenTo(x, counted = [], title = 'Drone') {
  const total = 1 + Math.floor(x.length / HOP),
    heard = separate(samplesFor(x, 0, total, total), 0, total, total),
    ringing = joinSound([{ from: 0, to: total, ...heard }], x.length);
  return arrange({
    counted,
    chords: [],
    drums: { hits: heard.hits, loudest: heard.loudest },
    ringing: heard.ringing,
    mel: heard.mel,
    bass: salience(x, { low: 41.2, notes: 24, weights: [1, 0.6, 0.3] }),
    tune: salience(ringing, { low: 196, notes: 29, weights: [1, 0.8, 0.6, 0.4] }),
    notes: chroma(ringing),
    voice: singing(x, x),
    left: x,
    right: x,
    title,
  });
}

test('a tune without a band is noticed, and heard above the notes under it', () => {
  // Four seconds of notes, again and again. For 16 s there are only low notes between them, as loud as they are, and
  // then a louder band joins: a bass on every beat, noise on every other one, and a buzzing synthesizer.
  const NOTES = [76, 71, 72, 74, 72, 71, 69, 69, 72, 76, 74, 72, 71, 72, 74, 76],
    LONG = 48,
    BAND = 24,
    hertz = m => 440 * 2 ** ((m - 69) / 12),
    song = Float32Array.from({ length: LONG * RATE }, (_, i) => {
      const t = i / RATE,
        k = Math.floor(t * 4),
        since = t - k / 4,
        fade = Math.min(1, since / 0.005) * Math.exp(-since / 0.3),
        tone = f => Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t),
        low = k % 2 ? 0.2 * tone(hertz(57)) : 0;
      let v = 0.2 * fade * tone(hertz(NOTES[k % 16])) + fade * low;
      if (t >= BAND) {
        const beat = t % 0.5,
          hit = Math.exp(-beat / 0.12);
        v += 0.5 * hit * Math.sin(2 * Math.PI * 55 * t);
        for (let h = 1; h < 24; h++) v += (0.4 / h) * fade * Math.sin(2 * Math.PI * h * hertz(NOTES[k % 16]) * t);
        if (Math.floor(t * 2) % 2) v += 0.25 * Math.exp(-beat / 0.05) * (((i * 7919) % 2003) / 1001 - 1);
      }
      return v;
    }),
    data = listenTo(
      song,
      Array.from({ length: 2 * LONG }, (_, k) => [k / 2, (k % 4) + 1]),
      'Tune',
    ),
    at = t => data.sections.findLast(s => s.from <= t);
  assert.ok(at(8).alone && !at(36).alone, JSON.stringify(data.sections));
  // Every note is there, at its time and as high as it is.
  const events = data.layers.find(l => l.role === 'lead').events,
    heard = Array.from({ length: 88 }, (_, k) => events.findLast(([t]) => t <= k / 4 + 0.13)),
    high = heard.map(e => e[3]),
    notes = heard.map((_, k) => NOTES[k % 16]);
  let right = 0;
  for (let k = 1; k < 88; k++) right += Math.sign(notes[k] - notes[k - 1]) === Math.sign(high[k] - high[k - 1]) ? 1 : 0;
  assert.ok(right > 75, `${right} of 87 steps go the right way`);
});

test('music without a beat is calm all along, and a file without sound says so', () => {
  const n = 16 * RATE,
    song = Float32Array.from({ length: n }, (_, i) =>
      [110, 165, 220, 331].reduce((v, f, k) => {
        const t = i / RATE;
        return v + 0.04 * (0.6 + 0.4 * Math.sin((2 * Math.PI * t) / (5 + 3 * k))) * Math.sin(2 * Math.PI * f * t);
      }, 0),
    ),
    data = listenTo(song);
  assert.ok(data.beats.length > 20 && data.sections.every(s => s.level === 0));
  assert.ok(data.layers.every(l => l.role === 'voice' || !l.events.length));
  const s = makeSequence(data, 'concert'),
    rgb = new Float32Array(BULBS.length * 3);
  for (const t of [2, 4]) {
    s.pixels(t, rgb);
    assert.ok(
      rgb.some(v => v > 0.3),
      `light at ${t} s`,
    );
  }
  assert.throws(() => listenTo(new Float32Array(n)), /nothing to hear/);
});

test('a model file gives its numbers back, and anything else is refused', () => {
  const head = JSON.stringify({ a: [0, 2], b: [2, 2, 2] }).padEnd(31) + '\n',
    file = new Uint8Array(32 + 24);
  file.set(new TextEncoder().encode(head));
  new Float32Array(file.buffer, 32).set([1, 2, 3, 4, 5, 6]);
  const model = readModel(file.buffer);
  assert.deepEqual(model.shape('b'), [2, 2]);
  assert.deepEqual([...model.get('b')], [3, 4, 5, 6]);
  assert.throws(() => readModel(new TextEncoder().encode('<!DOCTYPE html>\n').buffer), /model/);
});

test('song names lose what downloads add, and file names are safe', () => {
  for (const [file, title, name] of [
    ['Mariah Carey - All I Want (Official Video) [aAkMkVFwAoo].mp3', 'Mariah Carey - All I Want', null],
    ['Last_Christmas_(Lyrics).m4a', 'Last Christmas', 'Song - Last Christmas'],
    ["Beyoncé & Jay's Song.mp3", "Beyoncé & Jay's Song", 'Song - Beyonce and Jays Song'],
    ['Queen - Radio Ga Ga-azdwsXLmrHE.mp3', 'Queen - Radio Ga Ga-azdwsXLmrHE', null], // could be a word
    ['Wham! - Last Christmas-E8gmARGvPlI.mp3', 'Wham! - Last Christmas', 'Song - Wham - Last Christmas'],
    ['Song (Unforgotten).mp3', 'Song (Unforgotten)', null],
    ['1999.mp3', '1999', 'Song - 1999'],
    ['Wonderwall (Live).wav', 'Wonderwall (Live)', 'Song - Wonderwall Live'],
    ['音楽.mp3', '音楽', 'Song - untitled'],
  ]) {
    assert.equal(titleOf(file), title);
    if (name) assert.equal(safeName(title), name);
  }
  assert.doesNotMatch(safeName('../../a/b?c#d%e"f'), /[^A-Za-z0-9 -]/);
});

test('workers can each render a part of a sequence', () => {
  const url = new URL('../outputs/autoseq/california-lullabye/grid.json', import.meta.url),
    sequence = makeSequence(JSON.parse(readFileSync(url, 'utf8')), 'blocks-clear'),
    count = frameCount(sequence),
    whole = renderSequence(sequence, { from: 0, to: 120 }),
    part = renderSequence(sequence, { from: 80, to: 120 });
  assert.equal(count, sequence.seconds * 40);
  part.forEach((frame, k) => assert.deepEqual(frame, whole[80 + k]));
});

test('a Falcon Player file shows the same on the 3D house as on the lights', async () => {
  for (const [name, media, seconds] of [
    ['show', 'show.mp3', 185.825],
    ['idle', '', 60],
  ]) {
    const file = readFileSync(new URL(`../outputs/fpp/${name}.fseq`, import.meta.url)),
      lights = decodeFseq(file),
      sequence = await recorded(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
    assert.equal(sequence.seconds, seconds);
    assert.equal(sequence.media, media);
    // Played forwards, backwards and past the end; made into light again, every pixel gets its own value back.
    for (const k of [0, 41, 1500, 1499, 30, lights.count - 1]) {
      const [again] = renderSequence(
          { pixels: (t, rgb) => sequence.pixels((k + 0.5) / 40, rgb) },
          { from: k, to: k + 1 },
        ),
        frame = lights.frame(k);
      assert.ok(
        again.every((v, i) => Math.abs(v - frame[i]) <= 1),
        `${name} frame ${k}`,
      );
    }
    sequence.pixels(1e6, new Float32Array(BULBS.length * 3));
  }
  await assert.rejects(recorded(new Uint8Array(100).buffer), /FSEQ/);
});

test('a Falcon Player file carries the plan of its lights', async () => {
  const red = [[1, 0, 0]],
    plan = {
      seconds: 0.5,
      parts: [{ from: 0, to: 0.5, label: 'A', level: 1, colors: red }],
      players: [{ name: 'Star', plays: 'Tune', spans: [{ from: 0, to: 0.5, colors: red, move: 'With the tune' }] }],
    },
    frames = Array.from({ length: 20 }, () => Buffer.alloc(TOTAL_CHANNELS, 3)),
    read = async options => {
      const file = encodeFseq(frames, { media: 'song.mp3', ...options });
      assert.equal(decodeFseq(file).frame(19)[5], 3);
      return recorded(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
    };
  const song = await read({ plan: packPlan(plan) });
  assert.deepEqual(song.plan, plan);
  assert.equal(song.media, 'song.mp3');
  assert.equal((await read({})).plan, null);
});

// A stand-in for the Falcon Player 10.5, with what a test on the real one showed: it reads a playlist's file when the
// playlist starts, remembers one playlist to insert after the current item, and then goes on where it was.
class FalconPlayer {
  files = new Map();
  stack = []; // what plays: { name, items, at }, the inserted ones on top
  slot = '';
  left = 0; // seconds of the current item
  played = [];
  seen = [];
  paused = false;

  get current() {
    return this.stack.at(-1);
  }
  start(name, repeat) {
    this.stack = [];
    this.slot = '';
    this.open(name, repeat);
  }
  open(name, repeat = false) {
    this.stack.push({ name, repeat, items: structuredClone(this.files.get(name).mainPlaylist), at: -1 });
    this.next();
  }
  next() {
    if (this.slot) {
      const name = this.slot;
      this.slot = '';
      return this.open(name);
    }
    const list = this.current;
    if (!list) return;
    list.at++;
    if (list.at >= list.items.length) {
      if (!list.repeat) {
        this.stack.pop();
        return this.next();
      }
      list.at = 0;
    }
    const item = list.items[list.at];
    if (item.type === 'command') {
      this.command(item);
      return this.next();
    }
    this.left = item.duration;
    this.played.push(item.sequenceName.replace('.fseq', ''));
  }
  pass(seconds) {
    while (seconds >= this.left && this.current) {
      seconds -= this.left;
      this.next();
    }
    this.left -= seconds;
  }
  command({ command, args }) {
    if (command === 'Start Playlist') this.start(args[0], args[1] === 'true');
    else if (command === 'Insert Playlist After Current') this.slot = args[0];
    else return 'Failed';
    return 'Playlist Inserted';
  }
  answer(request, body) {
    const path = decodeURIComponent(request.url.replace('/api', '')),
      name = path.replace('/playlist/', '');
    if (request.method !== 'GET') this.seen.push({ path, headers: request.headers, body });
    if (this.gone) return [404, {}];
    if (path === '/fppd/status')
      return [
        200,
        {
          fppd: 'running',
          status: this.paused ? 5 : this.current ? 1 : 0,
          status_name: this.paused ? 'paused' : this.current ? 'playing' : 'idle',
          current_playlist: { playlist: this.current?.name ?? '' },
          current_sequence: this.current?.items[this.current.at].sequenceName ?? '',
          seconds_remaining: String(Math.floor(this.left)),
        },
      ];
    if (path === '/playlists') return [200, [...this.files.keys()]];
    if (path === '/sequence') return [200, ['show', 'Song - A', 'half a house']];
    if (request.method === 'DELETE') {
      this.files.delete(name);
      return path.startsWith('/file/') ? [404, 'No such file'] : [200, { Status: 'OK', Message: '' }];
    }
    if (path.endsWith('/meta')) return [200, { ChannelCount: path.includes('half') ? 300 : TOTAL_CHANNELS }];
    if (path === '/command') return [200, this.command(JSON.parse(body))];
    if (this.full) return [500, { Status: 'Error', Message: 'Disk full' }];
    if (name === path) return [200, { status: 'OK' }];
    if (request.method === 'POST') this.files.set(name, JSON.parse(body));
    return this.files.has(name) ? [200, this.files.get(name)] : [404, { Status: 'Error', Message: 'not found' }];
  }
  async serve(run) {
    const server = createServer(async (request, response) => {
      const parts = [];
      for await (const p of request) parts.push(p);
      const [code, answer] = this.answer(request, Buffer.concat(parts));
      response.writeHead(code).end(typeof answer === 'string' ? answer : JSON.stringify(answer));
    });
    await new Promise(done => server.listen(0, '127.0.0.1', done));
    try {
      await run(await connect(`http://127.0.0.1:${server.address().port}/api`));
    } finally {
      server.closeAllConnections();
      server.close();
    }
  }
}
const song = (name, seconds = 200) => [name, { sequence: `${name}.fseq`, media: `${name}.mp3`, seconds }],
  item = (name, duration) => ({ type: 'sequence', sequenceName: `${name}.fseq`, duration });

test('a song goes to the Falcon Player in pieces, and problems are told', async () => {
  const fpp = new FalconPlayer();
  await fpp.serve(async pi => {
    const sound = new Blob([new Uint8Array(5 * 1024 * 1024).fill(7)]),
      told = [];
    await pi.saveMusic('Song - A.mp3', sound, n => told.push(n));
    assert.deepEqual(told, [4 * 1024 * 1024, 5 * 1024 * 1024]);
    assert.deepEqual(
      fpp.seen.map(s => [s.path, s.headers['upload-name'], s.headers['upload-offset'], s.headers['upload-length']]),
      [
        ['/file/music', 'Song - A.mp3', '0', '5242880'],
        ['/file/music', 'Song - A.mp3', '4194304', '5242880'],
      ],
    );
    for (const name of ['Song - B', 'Idle', 'Song - A']) await pi.saveSong(...song(name));
    assert.deepEqual(await pi.songs('Song - '), ['Song - A', 'Song - B']);
    assert.deepEqual(await pi.sequences('Song - '), ['show']);
    assert.deepEqual(
      fpp.files.get('Song - A').mainPlaylist.map(i => [i.type, i.sequenceName, i.mediaName]),
      [['both', 'Song - A.fseq', 'Song - A.mp3']],
    );
    await assert.rejects(pi.enqueue('Song - C'), /no longer/);
    fpp.full = true;
    await assert.rejects(pi.saveMusic('Song - A.mp3', sound), /Disk full/);
  });
  fpp.gone = true;
  await fpp.serve(async pi => assert.equal(pi, null));
  assert.equal(await connect('http://127.0.0.1:9/api'), null);
});

test('songs wait in the order they were added, and then the loop goes on', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1.8e12 });
  const fpp = new FalconPlayer(),
    pass = seconds => {
      fpp.pass(seconds);
      t.mock.timers.tick(seconds * 1000);
    };
  await fpp.serve(async pi => {
    for (const name of 'ABCDEFG') await pi.saveSong(...song(name));
    fpp.files.set('Idle', { mainPlaylist: [item('idle', 60), item('winter', 60)] });
    fpp.start('Idle', true);
    pass(10);
    assert.deepEqual(await pi.queue(), { playing: '', next: [] });
    assert.equal(await pi.enqueue('A'), 0);
    // While the first one waits.
    assert.equal(await pi.enqueue('B'), 1);
    assert.deepEqual(await pi.queue(), { playing: '', next: ['A', 'B'] });
    pass(60);
    assert.deepEqual(await pi.queue(), { playing: 'A', next: ['B'] });
    // While the first one plays and the second waits.
    assert.equal(await pi.enqueue('C'), 2);
    pass(400);
    assert.deepEqual(await pi.queue(), { playing: 'C', next: [] });
    // While the last one plays; twice, together.
    assert.deepEqual(await Promise.all([pi.enqueue('D'), pi.enqueue('E')]), [1, 2]);
    pass(200);
    assert.deepEqual(await pi.queue(), { playing: 'D', next: ['E'] });
    pass(400);
    assert.deepEqual(await pi.queue(), { playing: '', next: [] });
    assert.deepEqual(fpp.played, ['idle', 'A', 'B', 'C', 'D', 'E', 'winter']);
    assert.equal(fpp.stack.length, 1);
    // The queue is empty again: nothing old comes back.
    assert.equal(await pi.enqueue('F'), 0);
    pass(300);
    assert.deepEqual(fpp.played.slice(6), ['winter', 'F', 'idle']);
  });
});

test('a song that waits can leave the queue, also the last one, and its place is used again', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1.8e12 });
  const fpp = new FalconPlayer(),
    pass = seconds => {
      fpp.pass(seconds);
      t.mock.timers.tick(seconds * 1000);
    };
  await fpp.serve(async pi => {
    for (const name of 'ABCDEF') await pi.saveSong(...song(name));
    fpp.files.set('Idle', { mainPlaylist: [item('idle', 60), item('winter', 60)] });
    fpp.start('Idle', true);
    pass(10);
    // The only one, before the queue has started.
    await pi.enqueue('A');
    assert.equal(await pi.dequeue('A', 0), true);
    assert.deepEqual(await pi.queue(), { playing: '', next: [] });
    pass(60);
    assert.deepEqual(fpp.played, ['idle', 'winter']);

    for (const name of 'ABCBD') await pi.enqueue(name);
    // The second B, then the first song.
    assert.equal(await pi.dequeue('B', 3), true);
    assert.deepEqual(await pi.queue(), { playing: '', next: ['A', 'B', 'C', 'D'] });
    assert.equal(await pi.dequeue('A', 0), true);
    assert.deepEqual(await pi.queue(), { playing: '', next: ['B', 'C', 'D'] });
    pass(60);
    assert.deepEqual(await pi.queue(), { playing: 'B', next: ['C', 'D'] });
    // The page may still show it where it was before the queue moved on. The song that plays isn't one that waits.
    assert.equal(await pi.dequeue('C', 1), true);
    assert.equal(await pi.dequeue('B', 1), false);
    assert.deepEqual(await pi.queue(), { playing: 'B', next: ['D'] });
    pass(200);
    // The last one, while the song before it plays: nothing comes, or the next song, once.
    await pi.enqueue('E');
    assert.equal(await pi.dequeue('E', 0), true);
    assert.deepEqual(await pi.queue(), { playing: 'D', next: [] });
    assert.equal(await pi.enqueue('F'), 1);
    assert.equal(await pi.enqueue('A'), 2);
    assert.deepEqual(await pi.queue(), { playing: 'D', next: ['F', 'A'] });
    pass(400);
    assert.equal(await pi.dequeue('A', 0), false);
    await pi.enqueue('B');
    await pi.dequeue('B', 0);
    pass(200);
    assert.deepEqual(fpp.played, ['idle', 'winter', 'B', 'D', 'F', 'A', 'idle']);
    assert.equal(fpp.stack.length, 1);
  });
});

test('a song is deleted from the Pi and the queue, unless it plays or another playlist uses it', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1.8e12 });
  const fpp = new FalconPlayer(),
    names = ['Song - A', 'Song - B', 'Song - C'];
  await fpp.serve(async pi => {
    for (const name of names) await pi.saveSong(...song(name));
    fpp.files.set('Idle', { mainPlaylist: [item('idle', 60)] });
    fpp.start('Idle', true);
    for (const name of [names[0], names[1], names[0], names[2]]) await pi.enqueue(name);
    fpp.seen = [];
    await pi.deleteSong(names[0]);
    assert.deepEqual(await pi.queue(), { playing: '', next: [names[1], names[2]] });
    assert.deepEqual(await pi.songs('Song - '), [names[1], names[2]]);
    assert.deepEqual(
      fpp.seen.filter(s => !s.body.length).map(s => s.path),
      ['/sequence/Song - A.fseq', '/file/music/Song - A.mp3', '/playlist/Song - A'],
    );
    fpp.pass(70);
    await assert.rejects(pi.deleteSong(names[1]), /playing now/);

    // What isn't its own stays: a playlist that somebody made, and files with another name.
    fpp.files.set('Party', { mainPlaylist: [item(names[2], 200)] });
    await assert.rejects(pi.deleteSong(names[2]), /"Party" uses it/);
    assert.deepEqual(await pi.queue(), { playing: names[1], next: [names[2]] });
    fpp.files.delete('Party');
    fpp.files.get(names[2]).mainPlaylist[0].mediaName = 'show.mp3';
    fpp.seen = [];
    await pi.deleteSong(names[2]);
    assert.ok(!fpp.seen.some(s => s.path.includes('show')));
    fpp.pass(200);
    assert.deepEqual(fpp.played, ['idle', names[1], 'idle']);
  });
});

test('songs also play from idle, after a restarted show, and not while it is paused', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1.8e12 });
  const fpp = new FalconPlayer();
  await fpp.serve(async pi => {
    for (const name of 'ABC') await pi.saveSong(...song(name));
    assert.equal(await pi.enqueue('A'), 0);
    assert.equal(await pi.enqueue('B'), 1);
    fpp.pass(500);
    assert.deepEqual(fpp.played, ['A', 'B']);
    assert.equal(fpp.current, undefined);

    // Someone starts another playlist while a song waits: the Falcon Player forgets it, until the next one.
    t.mock.timers.tick(500000);
    fpp.files.set('Show', { mainPlaylist: [item('show', 180)] });
    fpp.start('Show');
    await pi.enqueue('A');
    fpp.start('Show');
    await pi.enqueue('C');
    fpp.pass(600);
    assert.deepEqual(fpp.played.slice(2), ['show', 'show', 'A', 'C']);

    fpp.start('Show');
    fpp.paused = true;
    await assert.rejects(pi.enqueue('A'), /paused/);
  });
});
