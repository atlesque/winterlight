"""Method "bands": the light organ. What is loud, in which part of the spectrum, right now.

Seven bands from sub bass to treble stand in for seven roles, lowest to
highest. Every band has automatic gain, so a quiet passage still moves, and an
event is a sudden rise in that band. It knows no instruments, notes or metre:
the beat is the steadiest pulse in the rises, and a section starts where the
balance of the bands changes.
"""
import librosa
import numpy as np

from common import SR, event, layer, level, merge_sections, pick, robust, smooth, to_curve

HOP = 441
FPS = SR / HOP
BANDS = [
    ('pulse', 'Sub bass', 30, 100),
    ('bass', 'Bass', 100, 250),
    ('chords', 'Low mids', 250, 700),
    ('voice', 'Mids', 700, 1800),
    ('lead', 'Upper mids', 1800, 3600),
    ('snap', 'Presence', 3600, 7000),
    ('shimmer', 'Treble', 7000, 15000),
]


def analyse(audio, seconds, **_):
    mono = audio.mean(0)
    S = np.abs(librosa.stft(mono, n_fft=2048, hop_length=HOP))
    freqs = librosa.fft_frequencies(sr=SR, n_fft=2048)
    logS = np.log1p(200 * S / S.max())
    layers, rises, balance = [], [], []
    for role, name, low, high in BANDS:
        rows = (freqs >= low) & (freqs < high)
        band, log = S[rows], logS[rows]
        env = np.sqrt((band ** 2).sum(0))
        # Rise since 20 ms ago, over the strongest neighbouring bin, so vibrato doesn't count as one.
        wide = np.maximum(log, np.maximum(np.roll(log, 1, 0), np.roll(log, -1, 0)))
        rise = np.maximum(0, log[:, 2:] - wide[:, :-2]).mean(0)
        rise = np.concatenate([[0, 0], rise])
        peaks, strength = pick(rise, FPS, gap=0.12, delta=0.15)
        # Automatic gain: against the loudest of the 4 s around it, but never lifting near silence.
        around = smooth(np.array([env[max(0, k - int(2 * FPS)):k + int(2 * FPS)].max() for k in range(len(env))]), 1, FPS)
        gained = env / np.maximum(around, 0.12 * env.max())
        centre = (band * np.log2(freqs[rows] + 1)[:, None]).sum(0) / (band.sum(0) + 1e-9)
        spread = np.percentile(centre, [5, 95])
        events = []
        for i, k in enumerate(peaks):
            stop = peaks[i + 1] if i + 1 < len(peaks) else len(env) - 1
            top = gained[k:min(stop, k + 6) + 1].max()
            end = k + 2
            while end < stop and gained[end] > 0.5 * top:
                end += 1
            events.append(event(k / FPS, (end - k) / FPS, 0.25 + 0.75 * strength[k],
                                (centre[k:k + 5].mean() - spread[0]) / max(spread[1] - spread[0], 1e-6)))
        layers.append(layer(role, name, events, to_curve(gained, FPS, seconds), 1.0))
        rises.append(robust(rise))
        balance.append(to_curve(smooth(20 * np.log10(env + 1e-6), 2, FPS), FPS, seconds))

    # The steadiest pulse: tempo by autocorrelation, beats by dynamic programming.
    # What most bands do together counts, not what one of them does on its own.
    novelty = np.median(rises, 0)
    tempo, frames = librosa.beat.beat_track(onset_envelope=novelty, sr=SR, hop_length=HOP, trim=False)
    low = rises[0] + rises[1]
    hit = np.array([low[max(0, f - 3):f + 4].max() for f in frames])
    # Bars of four, counted from the beat where the bass hits hardest.
    phase = int(np.argmax([hit[p::4].mean() for p in range(4)])) if len(frames) >= 8 else 0
    top = np.percentile(hit, 95) if len(hit) else 1
    beats = [{'t': f / FPS, 'n': (k - phase) % 4 + 1, 'v': 0.4 + 0.6 * min(1, hit[k] / top)} for k, f in enumerate(frames)]

    energy = level(audio)[:len(layers[0]['curve'])]
    marks, labels = changes(np.array(balance), seconds)
    return {'tempo': float(np.atleast_1d(tempo)[0]), 'beats': beats, 'layers': layers, 'energy': energy,
            'sections': merge_sections(marks, seconds, labels, energy)}


def changes(balance, seconds, rate=50, least=4.0):
    """Sections: the moments the 3 s before and after sound most different."""
    n, half = balance.shape[1], int(3 * rate)
    novelty = np.zeros(n)
    for k in range(int(least * rate), n - int(least * rate)):
        novelty[k] = np.abs(balance[:, k - half:k].mean(1) - balance[:, k:k + half].mean(1)).mean()
    marks = [0.0]
    for k in np.argsort(-novelty):
        if novelty[k] < 1.5 or len(marks) >= 1 + seconds / 7:
            break
        if all(abs(k / rate - m) >= least for m in marks):
            marks.append(k / rate)
    marks.sort()
    return marks, [chr(65 + k) for k in range(len(marks))]
