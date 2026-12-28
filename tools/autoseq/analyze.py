#!/usr/bin/env python3
"""Step 1 of a light sequence from any song: analyse the audio once.

    python tools/autoseq/analyze.py SONG --method bands --out outputs/autoseq/song/bands.json

SONG is any audio or video file ffmpeg reads (MP3, MP4, M4A, WAV, …). --start
and --seconds take a part of it. The methods are bands, grid and instruments
(see docs/auto-sequences.md); instruments also needs --stems, the folder with the
separated instruments of the same song. The JSON it writes says nothing about lights: src/autoseq/ turns
it into a sequence for whatever props there are.
"""
import argparse
import hashlib
import importlib
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import load, write  # noqa: E402

ABOUT = {'bands': 'Loudness in seven frequency bands', 'grid': 'Beats, bars, chords and repeats', 'instruments': 'Every instrument on its own'}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('song', type=Path)
    p.add_argument('--method', choices=ABOUT, required=True)
    p.add_argument('--out', type=Path, required=True)
    p.add_argument('--start', type=float, default=0, help='seconds into the file')
    p.add_argument('--seconds', type=float, help='how much of it (default: to the end)')
    p.add_argument('--stems', type=Path, help='folder with vocals, drums, bass, guitar, piano and other (wav or flac)')
    p.add_argument('--drums-midi', type=Path, help='drum transcription of the whole song, instead of reading the drum stem')
    p.add_argument('--title', help='song title for the file (default: its name)')
    a = p.parse_args()
    if a.method == 'instruments' and not a.stems:
        p.error('--method instruments needs --stems (docs/auto-sequences.md says how to make them)')
    audio = load(a.song, a.start, a.seconds)
    seconds = audio.shape[1] / 44100
    result = importlib.import_module(a.method).analyse(audio, seconds, start=a.start, stems=a.stems, drums_midi=a.drums_midi)
    a.out.parent.mkdir(parents=True, exist_ok=True)
    source = {'title': a.title or a.song.stem, 'start': a.start, 'sha256': hashlib.sha256(a.song.read_bytes()).hexdigest()}
    data = write(a.out, a.method, ABOUT[a.method], source, seconds, **result)
    print(f"{a.out}: {data['seconds']} s, {data['tempo']} BPM, {len(data['beats'])} beats, sections "
          + ' '.join(f"{s['label']}@{s['from']}" for s in data['sections']))
    for l in data['layers']:
        print(f"  {l['role']:8}{l['name']:16}{len(l['events']):4} events, weight {l['weight']}")


if __name__ == '__main__':
    main()
