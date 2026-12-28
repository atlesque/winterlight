"""What the three analyses share: reading audio, curves, note lists and the file format.

An analysis describes a song without knowing anything about lights: a beat
grid, sections, the overall loudness and up to seven layers. A layer has a role
from ROLES, a list of events and a level curve. The mappings in src/autoseq/
only read this, so an analysis is made once and used for any set of props.
"""
import json
import subprocess

import numpy as np
from scipy import signal

FORMAT, VERSION = 'winterlight-analysis', 1
RATE = 50  # points a second in every curve
SR = 44100
# What a layer does in the music. Low, sharp hits; the hits that answer them;
# the fast, light ones; the low line; the accompaniment; the instrumental
# melody; the sung one. An analysis leaves out what it can't hear.
ROLES = ('pulse', 'snap', 'shimmer', 'bass', 'chords', 'lead', 'voice')


def load(path, start=0.0, seconds=None):
    """Any file ffmpeg reads, MP3 or MP4 alike, as stereo float32 of shape (2, samples)."""
    window = ['-ss', str(start)] if start else []
    length = ['-t', str(seconds)] if seconds else []
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', *window, '-i', str(path), *length, '-vn', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'],
        check=True, stdout=subprocess.PIPE).stdout
    audio = np.frombuffer(raw, dtype='<f4').reshape(-1, 2).T
    if not audio.shape[1]:
        raise SystemExit(f'No audio in {path}')
    return audio


def robust(x, q=98):
    """Scales so the loudest moments, not a single peak, sit at 1."""
    top = np.percentile(x, q) if len(x) else 0
    return np.clip(x / top, 0, 1) if top > 0 else np.zeros_like(x)


def smooth(x, seconds, rate):
    n = max(1, int(round(seconds * rate)) | 1)
    w = np.hanning(n + 2)[1:-1]
    return np.convolve(np.pad(x, n // 2, mode='edge'), w / w.sum(), 'valid')


def to_curve(x, rate, seconds):
    """Resamples an envelope at `rate` points a second to RATE, one point per 20 ms from 0."""
    t = np.arange(int(np.ceil(seconds * RATE))) / RATE
    return np.interp(t, np.arange(len(x)) / rate, x)


def level(audio, hop=882):
    """Loudness as 0 to 1 at RATE, from the song's own quiet to its own loud."""
    # A high shelf first, as in loudness meters: ears hear a bright chorus as louder than its power says.
    x = signal.lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], audio)
    mono = np.sqrt((x ** 2).mean(0))
    n = int(np.ceil(len(mono) / hop))
    mono = np.pad(mono, (hop, n * hop - len(mono) + hop))
    db = 20 * np.log10(np.array([np.sqrt((mono[k * hop:k * hop + 3 * hop] ** 2).mean()) for k in range(n)]) + 1e-9)
    calm = smooth(db, 2, RATE)
    # Mastered music may differ by only a few dB between its quiet and loud parts; those still have to look different.
    depth = np.clip(np.percentile(calm, 95) - np.percentile(calm, 5), 6, 36) * 1.3
    return np.clip(1 + (db - np.percentile(db, 97)) / depth, 0, 1)


def pick(novelty, rate, gap=0.07, window=1.2, delta=0.06, ratio=1.4):
    """Onset frames: local peaks that stand out from the second around them."""
    x = robust(novelty, 99.5)
    around = smooth(x, window, rate)
    wait, last, out = int(gap * rate), -10 ** 9, []
    for k in range(1, len(x) - 1):
        if x[k] < x[k - 1] or x[k] <= x[k + 1] or x[k] < around[k] * ratio + delta:
            continue
        if k - last < wait:
            if out and x[k] > x[out[-1]]:
                out[-1], last = k, k
            continue
        out.append(k)
        last = k
    return np.array(out, int), x


def event(t, d, v, h=0.5, **more):
    return {'t': float(t), 'd': float(d), 'v': float(np.clip(v, 0, 1)), 'h': float(np.clip(h, 0, 1)), **more}


def heights(pitches):
    """Pitches to 0 (the layer's lowest) to 1 (its highest), ignoring stray outliers."""
    p = np.asarray(pitches, float)
    if not len(p):
        return p
    low, high = np.percentile(p, [4, 96])
    return np.clip((p - low) / max(high - low, 5), 0, 1)


def layer(role, name, events, curve, weight):
    assert role in ROLES
    return {'role': role, 'name': name, 'weight': weight, 'events': sorted(events, key=lambda e: e['t']), 'curve': curve}


def bars_of(beats):
    """The start of every bar and of the first beat after the last one."""
    return [b['t'] for b in beats if b['n'] == 1]


def merge_sections(marks, seconds, labels, energy):
    out = []
    for k, (start, label) in enumerate(zip(marks, labels)):
        end = marks[k + 1] if k + 1 < len(marks) else seconds
        a, b = int(start * RATE), max(int(start * RATE) + 1, int(end * RATE))
        out.append({'from': start, 'to': end, 'label': label, 'energy': float(np.mean(energy[a:b]))})
    return out


def write(path, method, about, source, seconds, tempo, beats, sections, energy, layers):
    ints = lambda c: [int(round(100 * float(np.clip(v, 0, 1)))) for v in c]
    top = max([l['weight'] for l in layers] or [1]) or 1
    data = {
        'format': FORMAT, 'version': VERSION, 'method': method, 'about': about, 'source': source,
        'seconds': round(seconds, 3), 'rate': RATE, 'tempo': round(float(tempo), 2),
        'beats': [[round(b['t'], 3), int(b['n']), round(float(b['v']), 2)] for b in beats],
        'sections': [{'from': round(s['from'], 3), 'to': round(s['to'], 3), 'label': s['label'], 'energy': round(s['energy'], 3)} for s in sections],
        'energy': ints(energy),
        'layers': [{
            'role': l['role'], 'name': l['name'], 'weight': round(float(l['weight'] / top), 3),
            'events': [[round(e['t'], 3), round(max(e['d'], 0.02), 3), round(e['v'], 2), round(e['h'], 3)]
                       for e in l['events'] if 0 <= e['t'] < seconds],
            'curve': ints(l['curve']),
        } for l in layers],
    }
    with open(path, 'w') as f:
        f.write(json.dumps(data, separators=(',', ':')) + '\n')
    return data
