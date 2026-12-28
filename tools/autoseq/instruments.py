"""Method "instruments": the band. Every instrument on its own, note by note.

Works on separated stems: vocals, drums, bass and other, or with guitar and
piano split off from other as well. The drum stem gives kick, snare and cymbal
hits, and Basic Pitch turns the rest into notes. Guitar notes that run on their
own above the chords are the lead, notes struck together are strums. The beat follows what the drummer and the bass
player do, and a section starts when the line-up changes: someone joins,
stops or starts to play differently.
"""
import warnings
from pathlib import Path

import librosa
import numpy as np

from common import SR, bars_of, event, heights, layer, level, load, merge_sections, pick, robust, smooth, to_curve

FPS = 100
HOP = SR // FPS
STEMS = ('vocals', 'drums', 'bass', 'guitar', 'piano', 'other')


def analyse(audio, seconds, start=0, stems=None, drums_midi=None):
    warnings.filterwarnings('ignore')
    tracks = {}
    for name in STEMS:
        for file in (stems / f'{name}.wav', stems / f'{name}.flac'):
            if file.exists():
                tracks[name] = load(file, start, seconds)
    for name in ('vocals', 'drums', 'bass'):
        if name not in tracks:
            raise SystemExit(f'{stems} has no {name} stem')
    loud = {k: rms(v) for k, v in tracks.items()}
    full = max(v.max() for v in loud.values())

    kick, snare, cymbal = drum_hits(tracks['drums'], start, seconds, drums_midi)
    voice = one_voice(notes(tracks['vocals'], 'vocals', 80, 1100))
    bass = one_voice(notes(tracks['bass'], 'bass', 30, 400))
    lead, strums = guitars({k: tracks[k] for k in ('guitar', 'piano', 'other') if k in tracks}, loud, full)

    curve = lambda *names: robust(to_curve(smooth(sum(loud[n] for n in names if n in loud), 0.08, FPS), FPS, seconds), 97)
    guitar = 'guitar' if 'guitar' in tracks else 'other'
    weight = lambda *names: float(np.sqrt(np.mean(sum(loud[n] ** 2 for n in names if n in loud)))) / full
    fall = lambda hits, tail: robust(decay(hits, seconds, tail), 100)
    lead_curve = np.zeros(int(np.ceil(seconds * 50)))
    for n in lead:
        lead_curve[int(n['t'] * 50):int((n['t'] + n['d']) * 50) + 1] = n['v']
    layers = [
        layer('pulse', 'Kick', kick, fall(kick, 0.12), weight('drums')),
        layer('snap', 'Snare and toms', snare, fall(snare, 0.14), weight('drums')),
        layer('shimmer', 'Cymbals', cymbal, fall(cymbal, 0.1), 0.6 * weight('drums')),
        layer('bass', 'Bass guitar', bass, curve('bass'), weight('bass')),
        layer('chords', 'Rhythm guitar', strums, curve('guitar', 'piano', 'other'), weight('guitar', 'piano', 'other')),
        layer('lead', 'Lead guitar', lead, lead_curve, 0.9 * weight(guitar)) if len(lead) > 3 else None,
        layer('voice', 'Vocals', voice, curve('vocals'), 1.2 * weight('vocals')) if len(voice) > 3 else None,
    ]
    layers = [l for l in layers if l]
    tempo, beats = count(kick, snare, cymbal, bass, loud, seconds)
    energy = level(audio)[:len(layers[0]['curve'])]
    marks, labels = line_up(beats, loud, full, (kick, snare, cymbal, lead), seconds)
    return {'tempo': tempo, 'beats': beats, 'layers': layers, 'energy': energy,
            'sections': merge_sections(marks, seconds, labels, energy)}


def rms(audio):
    mono = np.sqrt((audio ** 2).mean(0))
    n = mono.shape[0] // HOP
    x = np.sqrt((mono[:n * HOP].reshape(n, HOP) ** 2).mean(1))
    return smooth(x, 0.03, FPS)


def decay(events, seconds, tail):
    t = np.arange(int(np.ceil(seconds * 50))) / 50
    out = np.zeros_like(t)
    for e in events:
        since = t - e['t']
        out = np.maximum(out, np.where(since >= -0.005, e['v'] * np.exp(-np.maximum(since, 0) / tail), 0))
    return out


# ---- drums ---------------------------------------------------------------

def drum_hits(audio, start, seconds, midi):
    """Kick, snare (with toms) and cymbal hits, from a drum transcription or straight from the stem."""
    S = np.abs(librosa.stft(audio.mean(0), n_fft=1024, hop_length=HOP))
    freqs = librosa.fft_frequencies(sr=SR, n_fft=1024)
    band = lambda lo, hi: S[(freqs >= lo) & (freqs < hi)]
    power = {'kick': np.sqrt((band(30, 120) ** 2).sum(0)), 'snare': np.sqrt((band(150, 280) ** 2).sum(0)) + np.sqrt((band(1500, 6000) ** 2).sum(0)),
             'cymbal': np.sqrt((band(7500, 16000) ** 2).sum(0))}
    strength = lambda name, t: power[name][max(0, int(t * FPS) - 1):int(t * FPS) + 5].max(initial=0)
    hits = {'kick': [], 'snare': [], 'cymbal': []}
    if midi:
        import mido
        kinds = {35: 'kick', 36: 'kick', **{p: 'snare' for p in (37, 38, 39, 40, 41, 43, 45, 47, 48, 50)},
                 **{p: 'cymbal' for p in (42, 44, 46, 49, 51, 52, 53, 55, 57, 59)}}
        now = -start
        for m in mido.MidiFile(midi):
            now += m.time
            if m.type == 'note_on' and m.velocity and 0 <= now < seconds and m.note in kinds:
                height = {41: .1, 43: .2, 45: .3, 47: .4, 48: .5, 50: .6}.get(m.note, 1.0 if m.note in (49, 52, 55, 57) else 0.8 if m.note == 38 else 0.4)
                hits[kinds[m.note]].append((now, height))
    else:
        rise = lambda lo, hi: np.concatenate([[0], np.maximum(0, np.diff(np.log1p(100 * band(lo, hi) / S.max()), axis=1)).mean(0)])
        low, mid, high = robust(rise(30, 120), 99.5), robust(rise(1500, 6000), 99.5) * robust(rise(150, 280), 99.5) ** 0.5, rise(7500, 16000)
        hits['kick'] = [(k / FPS, 0.4) for k in pick(low, FPS, gap=0.1, delta=0.12)[0]]
        hits['snare'] = [(k / FPS, 0.8) for k in pick(mid, FPS, gap=0.12, delta=0.16)[0]]
        hits['cymbal'] = [(k / FPS, 0.4) for k in pick(high, FPS, gap=0.08, delta=0.08)[0]]
    out = []
    for name, length in (('kick', 0.12), ('snare', 0.14), ('cymbal', 0.08)):
        top = np.percentile([strength(name, t) for t, _ in hits[name]] or [1], 90)
        rows = []
        for t, height in hits[name]:
            v = min(1, strength(name, t) / top)
            # Softer than this is another drum heard through this band, or a ghost note.
            if v > 0.4:
                rows.append(event(t, 1.2 if name == 'cymbal' and height == 1 else length, v, height))
        out.append(rows)
    return out


# ---- notes ---------------------------------------------------------------

def notes(audio, name, low, high, onset=0.5, frame=0.3, shortest=90):
    """Notes of one stem with Spotify's Basic Pitch: (start, end, pitch, loudness 0 to 1)."""
    import tempfile

    import soundfile
    from basic_pitch import ICASSP_2022_MODEL_PATH
    from basic_pitch.inference import predict
    model = Path(ICASSP_2022_MODEL_PATH)
    if model.suffix != '.onnx':
        model = model.parent / 'nmp.onnx'
    if np.abs(audio).max() < 1e-3:
        return []
    with tempfile.TemporaryDirectory() as folder:
        file = Path(folder) / f'{name}.wav'
        soundfile.write(file, audio.T, SR)
        _, _, found = predict(file, str(model), onset, frame, shortest, low, high)
    return sorted((float(a), float(b), int(p), float(v)) for a, b, p, v, *_ in found)


def one_voice(found):
    """A single line: where notes overlap the stronger one stays, and a cut-off rest is dropped."""
    line = []
    for a, b, p, v in found:
        if line and a < line[-1][1] - 0.04:
            la, lb, lp, lv = line[-1]
            if a - la < 0.05 or (abs(p - lp) in (12, 19, 24) and v < lv):
                if v * (b - a) > lv * (lb - la):
                    line[-1] = (min(a, la), b, p, v)
                continue
            line[-1] = (la, a, lp, lv)
        line.append((a, b, p, v))
    line = [n for n in line if n[1] - n[0] > 0.05]
    top = np.percentile([n[3] for n in line], 90) if line else 1
    return [event(a, b - a, 0.3 + 0.7 * min(1, v / top), h) for (a, b, p, v), h in zip(line, heights([n[2] for n in line]))]


def guitars(tracks, loud, full):
    """Lead and rhythm: notes on their own above the chords, and notes struck together."""
    guitar = 'guitar' if 'guitar' in tracks else 'other'
    everything = []
    for name, audio in tracks.items():
        if loud[name].max() < 0.06 * full:
            continue
        everything += [(a, b, p, v, name) for a, b, p, v in notes(audio, name, 75, 1500, 0.5, 0.35, 100)]
    everything.sort()
    lead, chordal = [], []
    for n in everything:
        a, b, p, v, name = n
        together = [m for m in everything if m is not n and m[4] == name and abs(m[0] - a) < 0.06 and abs(m[2] - p) not in (12, 19, 24)]
        sounding = [m for m in everything if m is not n and m[4] == name and m[0] < a + 0.05 and m[1] > a + 0.08]
        above = all(p > m[2] + 2 for m in sounding + together)
        (lead if name == guitar and p >= 57 and not together and above and len(sounding) <= 2 else chordal).append(n)
    # A lead note stands in a run: another within three quarters of a second.
    run = [n for n in lead if any(m is not n and abs(m[0] - n[0]) < 0.75 for m in lead)]
    chordal = sorted(chordal + [n for n in lead if n not in run])
    strums = []
    for a, b, p, v, _ in chordal:
        if strums and a - strums[-1][0] < 0.09:
            s = strums[-1]
            s[1], s[2], s[3] = max(s[1], b), s[2] + [p], s[3] + v
        else:
            strums.append([a, b, [p], v])
    strums = [s for s in strums if len(s[2]) > 1 or s[3] > 0.45]
    top = np.percentile([s[3] for s in strums], 90) if strums else 1
    events = []
    for k, ((a, b, p, v), h) in enumerate(zip(strums, heights([np.mean(s[2]) for s in strums]))):
        end = min(b, strums[k + 1][0]) if k + 1 < len(strums) else b
        events.append(event(a, max(0.08, end - a), 0.25 + 0.75 * min(1, v / top), h))
    return one_voice([n[:4] for n in run]), events


# ---- the count and the line-up -------------------------------------------

def count(kick, snare, cymbal, bass, loud, seconds):
    """Tempo and beats from what the drummer and the bass player do, and which beat is the first of the bar."""
    n = int(seconds * FPS) + 1
    pulse = np.zeros(n)
    for hits, w in ((kick, 1), (snare, 1), (cymbal, 0.35), (bass, 0.45)):
        for e in hits:
            pulse[min(n - 1, int(round(e['t'] * FPS)))] += w * e['v']
    drums = sorted(kick + snare, key=lambda e: e['t'])

    def steady(bpm):
        """Beats near a tempo, and how well what is played falls on them, on halves and on quarters."""
        found = librosa.beat.beat_track(onset_envelope=smooth(pulse, 0.05, FPS), sr=SR, hop_length=HOP, start_bpm=bpm, trim=False)[1] / FPS
        if len(found) < 4:
            return -1, found
        step = np.median(np.diff(found)) / 4
        grid = np.interp(np.arange(0, len(found) - 1, 0.25), np.arange(len(found)), found)
        on = lambda hits: np.average([np.abs(grid - e['t']).min() < 0.035 for e in hits] or [0], weights=[e['v'] for e in hits] or [1])
        chance = min(0.9, 0.07 / step)
        beat = np.average([np.abs(found - e['t']).min() < 0.045 for e in drums] or [0])
        return (on(drums + bass) - chance) / (1 - chance) + 0.5 * beat - 0.15 * abs(np.log2(60 / (4 * step) / 110)), found
    times = []
    for t in max((steady(bpm) for bpm in (72, 84, 98, 114, 133, 155)), key=lambda x: x[0])[1]:
        near = [e['t'] for e in drums if abs(e['t'] - t) < 0.045]
        times.append(min(near, key=lambda x: abs(x - t)) if near else t)
    times = np.array(times)
    hit = lambda hits, t: max([e['v'] for e in hits if abs(e['t'] - t) < 0.06] or [0])
    period = np.median(np.diff(times))
    while 60 / period > 160:
        # Too quick to count: every other beat, the ones with the kick on them.
        times = max(times[::2], times[1::2], key=lambda half: np.mean([hit(kick, t) - hit(snare, t) for t in half]))
        period = np.median(np.diff(times))
    while times[0] - period > -0.02:
        times = np.insert(times, 0, times[0] - period)
    while times[-1] + period < seconds:
        times = np.append(times, times[-1] + period)
    turns = [b['t'] for a, b in zip(bass, bass[1:]) if abs(a['h'] - b['h']) > 0.05]
    crash = [e for e in cymbal if e['d'] > 1]
    full = max(v.max() for v in loud.values())

    def entry(t):
        """Players coming in together: how much each stem grows right here."""
        k, w = int(t * FPS), int(0.4 * FPS)
        return sum(max(0, v[k:k + w].mean() - v[k - w:k].mean()) for v in loud.values()) / full if k >= w else 0
    def fits(phase):
        total = 0
        for k, t in enumerate(times):
            n = (k - phase) % 4
            total += hit(kick, t) * (1, -0.2, 0.3, -0.2)[n] + hit(snare, t) * (-0.6, 1, -0.6, 1)[n]
            total += hit(crash, t) * (2, -0.5, -0.5, -0.5)[n] + 0.5 * any(abs(x - t) < 0.06 for x in turns) * (1, 0, 0.4, 0)[n]
            total += 4 * entry(t) * (1, -0.3, 0, -0.3)[n]
        return total
    phase = max(range(4), key=fits)
    beats = [{'t': max(0.0, t), 'n': (k - phase) % 4 + 1, 'v': max(0.35, hit(kick, t), hit(snare, t))} for k, t in enumerate(times)]
    return 60 / period, beats


def line_up(beats, loud, full, played, seconds):
    starts = bars_of(beats)
    if not starts or starts[0] > 0.3:
        starts = [0.0] + starts
    edges = starts + [seconds]
    rows = []
    for a, b in zip(edges, edges[1:]):
        x, y = int(a * FPS), max(int(a * FPS) + 1, int(b * FPS))
        there = [np.clip(1 + 20 * np.log10(np.sqrt((v[x:y] ** 2).mean()) / full + 1e-6) / 30, 0, 1) for v in loud.values()]
        busy = [min(1.5, sum(a <= e['t'] < b for e in hits) / 8) for hits in played]
        rows.append(np.array(there + busy))
    marks, labels, kinds = [0.0], [], []

    def name(row):
        near = [np.abs(row - k).mean() for k in kinds]
        if near and min(near) < 0.11:
            return chr(65 + int(np.argmin(near)))
        kinds.append(row)
        return chr(64 + len(kinds))
    begin = 0
    for k in range(2, len(rows) - 1):
        if k - begin < 2:
            continue
        before, after = np.mean(rows[max(begin, k - 2):k], 0), np.mean(rows[k:k + 2], 0)
        if np.abs(after - before).max() > 0.42 or np.abs(after - before).mean() > 0.14:
            labels.append(name(np.mean(rows[begin:k], 0)))
            marks.append(edges[k])
            begin = k
    labels.append(name(np.mean(rows[begin:], 0)))
    return marks, labels
