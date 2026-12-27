"""Method "grid": the arranger. How the song is counted, which chords it has and what repeats.

A neural network (madmom) finds beats and downbeats. Everything else is read
on that grid: the groove is the drum pattern most bars share plus the fills
that break it, chords come from a chord recogniser and change on a beat, the
bass and the tune are the strongest low and middle pitch per half beat, and
bars that sound alike get the same section letter. Nothing falls between the
sixteenths, so the result is tidy, and what doesn't fit the grid is lost.
"""
import collections
import collections.abc
import warnings

import librosa
import numpy as np

from common import SR, bars_of, event, heights, layer, level, merge_sections, robust, to_curve

# madmom 0.16.1 predates Python 3.10.
for name in ('MutableSequence', 'Iterable', 'Mapping', 'Sequence'):
    if not hasattr(collections, name):
        setattr(collections, name, getattr(collections.abc, name))

HOP = 441
FPS = SR / HOP
NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']


def analyse(audio, seconds, **_):
    warnings.filterwarnings('ignore')
    from madmom.audio.signal import Signal
    from madmom.features.chords import CNNChordFeatureProcessor, CRFChordRecognitionProcessor
    from madmom.features.downbeats import DBNDownBeatTrackingProcessor, RNNDownBeatProcessor

    mono = audio.mean(0)
    signal = Signal((np.clip(mono, -1, 1) * 32767).astype(np.int16), sample_rate=SR)
    found = DBNDownBeatTrackingProcessor(beats_per_bar=[3, 4], min_bpm=55, max_bpm=160, fps=100)(RNNDownBeatProcessor()(signal))
    if len(found) < 8:
        raise SystemExit('No steady beat found; use --method bands for this one')

    S = librosa.stft(mono, n_fft=2048, hop_length=HOP)
    harmonic, drums = librosa.decompose.hpss(np.abs(S), margin=(1.0, 2.0))
    freqs = librosa.fft_frequencies(sr=SR, n_fft=2048)
    hits = {
        'pulse': rise(drums, freqs, 30, 120),
        'snap': rise(drums, freqs, 1200, 5000) + 0.6 * rise(drums, freqs, 160, 260),
        'shimmer': rise(drums, freqs, 7000, 15000),
    }
    # A snare also thumps a little; that isn't a kick.
    hits['pulse'] = np.maximum(0, hits['pulse'] - 0.5 * robust(hits['snap']))
    # The network marks beats to 10 ms and a little late or early as a whole; line them up with the hits.
    attack = robust(hits['pulse']) + robust(hits['snap'])
    shifts = range(-4, 5)
    shift = max(shifts, key=lambda s: sum(at(attack, t + s / 100, 0) for t, _ in found)) / 100
    times, numbers = found[:, 0] + shift, found[:, 1].astype(int)
    period = float(np.median(np.diff(times)))
    # Carry the count on to both ends of the clip.
    per_bar = int(numbers.max())
    while times[0] - period > -0.02:
        times, numbers = np.insert(times, 0, times[0] - period), np.insert(numbers, 0, (numbers[0] - 2) % per_bar + 1)
    while times[-1] + period < seconds:
        times, numbers = np.append(times, times[-1] + period), np.append(numbers, numbers[-1] % per_bar + 1)
    beats = [{'t': max(0.0, t), 'n': n, 'v': 1.0 if n == 1 else 0.7 if n == 3 and per_bar == 4 else 0.5} for t, n in zip(times, numbers)]

    # Sixteenths, as (time, bar number, slot in the bar).
    edges, slots, bar = np.append(times, times[-1] + period), [], 0
    for k, n in enumerate(numbers):
        if n == 1 and k:
            bar += 1
        for q in range(4):
            slots.append((edges[k] + (edges[k + 1] - edges[k]) * q / 4, bar, (n - 1) * 4 + q))
    slots = [s for s in slots if -0.02 <= s[0] < seconds]
    step = period / 4

    chroma = librosa.feature.chroma_cqt(y=librosa.istft(harmonic * np.exp(1j * np.angle(S)), hop_length=HOP), sr=SR, hop_length=HOP)
    timbre = librosa.feature.mfcc(S=librosa.power_to_db(librosa.feature.melspectrogram(S=np.abs(S) ** 2, sr=SR)), n_mfcc=13)[1:]
    energy = level(audio)
    marks, labels, section_of = sections(chroma, timbre, energy, beats, seconds)

    layers = []
    for role, name in (('pulse', 'Low drum'), ('snap', 'Backbeat'), ('shimmer', 'Fast drums')):
        x = robust(hits[role], 99)
        table = np.array([at(x, t, 2) for t, _, _ in slots])
        # What the bars of one section have in common is the pattern. A hit belongs to it when its slot is among
        # the strong ones; a single strong hit outside it is a fill.
        usual = {}
        for (_, b, slot), heard in zip(slots, table):
            usual.setdefault((section_of(b), slot), []).append(heard)
        usual = {k: float(np.mean(v)) for k, v in usual.items()}
        top = {kind: max(v for (k, _), v in usual.items() if k == kind) for kind, _ in usual}
        events = []
        for (t, b, slot), heard in zip(slots, table):
            kind = section_of(b)
            share = usual[kind, slot] / max(top[kind], 0.2)
            if (share > 0.55 and heard > 0.2) or heard > 0.85:
                events.append(event(max(0, t), step * 0.9, 0.3 + 0.7 * (0.5 * share + 0.5 * heard), slot / (4 * per_bar - 1)))
        layers.append(layer(role, name, events, envelope(events, seconds, 0.12), 0.9 if role != 'shimmer' else 0.6))

    chords = CRFChordRecognitionProcessor()(CNNChordFeatureProcessor()(signal))
    events = []
    for start, end, label in chords:
        if label == 'N':
            continue
        a, b = snap_to(times, start), snap_to(times, end)
        if b <= a:
            continue
        root, quality = label.split(':')
        # Neighbours on the circle of fifths sound alike, so they sit side by side; minor chords stand with their major.
        fifth = (NOTES.index(root) * 7 + (3 if quality == 'min' else 0)) % 12
        loud = np.mean(energy[int(a * 50):max(int(a * 50) + 1, int(b * 50))])
        if events and events[-1]['label'] == label and a - (events[-1]['t'] + events[-1]['d']) < 0.05:
            events[-1]['d'] = b - events[-1]['t']
        else:
            events.append(event(a, b - a, 0.4 + 0.6 * loud, fifth / 11, label=label))
    body = robust(np.sqrt((harmonic[(freqs > 200) & (freqs < 2000)] ** 2).sum(0)))
    layers.append(layer('chords', 'Chords', events, to_curve(body, FPS, seconds), 0.7))

    bass_cqt = salience(mono, 'E1', 24, [1, 0.6, 0.3])
    layers.append(line('bass', 'Bass line', bass_cqt, slots, step, seconds, 0.8))
    tune_cqt = salience(librosa.istft(harmonic * np.exp(1j * np.angle(S)), hop_length=HOP), 'G3', 29, [1, 0.8, 0.6, 0.4])
    layers.append(line('voice', 'Tune', tune_cqt, slots, step, seconds, 1.0))

    n = len(layers[0]['curve'])
    return {'tempo': 60 / period, 'beats': beats, 'layers': layers, 'energy': energy[:n],
            'sections': merge_sections(marks, seconds, labels, energy)}


def rise(power, freqs, low, high):
    band = np.log1p(100 * power[(freqs >= low) & (freqs < high)] / power.max())
    return robust(np.concatenate([[0], np.maximum(0, np.diff(band, axis=1)).mean(0)]), 99.5)


def at(x, t, near):
    k = int(round(t * FPS))
    return float(x[max(0, k - near):k + near + 1].max(initial=0))


def snap_to(times, t):
    return float(max(0, times[np.argmin(np.abs(times - t))]))


def envelope(events, seconds, tail):
    """A level curve drawn from the events: up at once, then falling off."""
    t = np.arange(int(np.ceil(seconds * 50))) / 50
    out = np.zeros_like(t)
    for e in events:
        since = t - e['t']
        out = np.maximum(out, np.where(since >= -0.005, e['v'] * np.exp(-np.maximum(since, 0) / tail), 0))
    return out


def salience(y, low, semitones, weights):
    """How strongly each semitone from `low` sounds as a fundamental, over time."""
    f0 = librosa.note_to_hz(low)
    C = np.abs(librosa.cqt(y, sr=SR, hop_length=HOP, fmin=f0, n_bins=semitones + 29, bins_per_octave=12))
    C = np.log1p(30 * C / C.max())
    out = np.zeros((semitones, C.shape[1]))
    for k, w in enumerate(weights):
        up = int(round(12 * np.log2(k + 1)))
        out += w * C[up:up + semitones]
    return out


def line(role, name, sal, slots, step, seconds, weight):
    """One pitch per half beat, the smoothest strong path through the salience; equal neighbours make one note."""
    cells = slots[::2]
    mean = np.array([sal[:, int(t * FPS) if t > 0 else 0:int((t + 2 * step) * FPS) + 1].mean(1) for t, _, _ in cells])
    score = mean / (mean.max() + 1e-9)
    pitch = np.arange(sal.shape[0])
    jump = 0.012 * np.minimum(np.abs(pitch[:, None] - pitch[None]), 12)
    best, back = score[0].copy(), []
    for row in score[1:]:
        total = best[:, None] - jump
        back.append(total.argmax(0))
        best = total.max(0) + row
    path = [int(best.argmax())]
    for b in reversed(back):
        path.append(int(b[path[-1]]))
    path.reverse()
    loud = np.array([score[k, p] for k, p in enumerate(path)])
    quiet = 0.42 * np.percentile(loud, 90)
    height, events, previous = heights(path), [], None
    for k, (t, _, _) in enumerate(cells):
        if loud[k] < quiet:
            previous = None
            continue
        # A held pitch that swells again is sung or played again.
        again = k and loud[k] > 1.18 * loud[k - 1]
        if previous == path[k] and not again:
            events[-1]['d'] += 2 * step
        else:
            events.append(event(max(0, t), 2 * step, 0.3 + 0.7 * loud[k] / loud.max(), height[k]))
        previous = path[k]
    held = np.zeros(int(np.ceil(seconds * 50)))
    for e in events:
        held[int(e['t'] * 50):int((e['t'] + e['d']) * 50)] = e['v']
    return layer(role, name, events, held, weight)


def sections(chroma, timbre, energy, beats, seconds):
    """Groups of two bars, or four quick ones, that sound alike get the same letter; a new letter starts a section."""
    starts = bars_of(beats)
    if not starts or starts[0] > 0.3:
        starts = [0.0] + starts
    edges = starts + [seconds]
    rows = []
    timbre = (timbre - timbre.mean(1, keepdims=True)) / (timbre.std(1, keepdims=True) + 1e-9)
    for a, b in zip(edges, edges[1:]):
        x, y = int(a * FPS), max(int(a * FPS) + 1, int(b * FPS))
        rows.append(np.concatenate([0.7 * librosa.util.normalize(chroma[:, x:y].mean(1)), 0.45 * timbre[:, x:y].mean(1),
                                    [2.2 * energy[int(a * 50):max(int(a * 50) + 1, int(b * 50))].mean()]]))
    rows = np.array(rows)
    size = 4 if np.median(np.diff(edges)) < 2.2 else 2
    pairs = [rows[k:k + size].mean(0) for k in range(0, len(rows), size)]
    names, marks, labels, label_of = [], [], [], {}
    apart = np.median([np.linalg.norm(a - b) for i, a in enumerate(pairs) for b in pairs[i + 1:]] or [1])
    for k, p in enumerate(pairs):
        near = [np.linalg.norm(p - q) for q in names]
        if near and min(near) < 0.8 * apart:
            n = int(np.argmin(near))
        else:
            names.append(p)
            n = len(names) - 1
        label = chr(65 + n)
        for b in range(size * k, size * (k + 1)):
            label_of[b] = label
        if not labels or labels[-1] != label:
            marks.append(edges[size * k] if k else 0.0)
            labels.append(label)
    return marks, labels, lambda bar: label_of.get(bar, labels[-1])
