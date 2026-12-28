#!/usr/bin/env python3
"""Writes the networks of method "grid" as one file for src/listen/, in the browser or in Node.

    python tools/autoseq/models.py --out work/models/listen.bin

The file is a line of JSON (names, shapes and places) followed by 32-bit floats. The networks are madmom's, CC BY-NC-SA
4.0, so the file isn't in this repository; tools/pi/build.mjs puts it next to the page.
"""
import argparse
import collections
import collections.abc
import json
from pathlib import Path

import numpy as np

# madmom 0.16.1 predates Python 3.10.
for name in ('MutableSequence', 'Iterable', 'Mapping', 'Sequence'):
    if not hasattr(collections, name):
        setattr(collections, name, getattr(collections.abc, name))

GATES = ('input_gate', 'forget_gate', 'cell', 'output_gate')


def filterbank(steps, size):
    """The rows of the filterbank a madmom chain uses for frames of `size` samples."""
    from madmom.audio.signal import Signal
    x = Signal(np.zeros(size * 4, np.int16), sample_rate=44100)
    for step in steps:
        x = step(x)
        if hasattr(x, 'filterbank'):
            return np.asarray(x.filterbank)
    raise ValueError('no filterbank')


def arrays():
    from madmom.features.chords import CNNChordFeatureProcessor, CRFChordRecognitionProcessor
    from madmom.features.downbeats import RNNDownBeatProcessor
    beats = RNNDownBeatProcessor()
    before, networks = beats.processors[0], beats.processors[1].processors[0]
    for k, chain in enumerate(before.processors[1].processors):
        yield f'beats.bank{k}', filterbank(chain.processors, 1024 << k)
    for n, network in enumerate(networks.processors):
        for l, both in enumerate(network.layers[:-1]):
            for way, lstm in (('forward', both.fwd_layer), ('backward', both.bwd_layer)):
                gates = [getattr(lstm, g) for g in GATES]
                # All four gates side by side: one row per input, then one per output of the step before.
                yield f'beats.{n}.{l}.{way}.in', np.hstack([g.weights for g in gates])
                yield f'beats.{n}.{l}.{way}.back', np.hstack([g.recurrent_weights for g in gates])
                size = gates[0].weights.shape[1]
                yield f'beats.{n}.{l}.{way}.bias', np.hstack([np.broadcast_to(g.bias, size) for g in gates])
                yield f'beats.{n}.{l}.{way}.peep', np.vstack([gates[k].peephole_weights for k in (0, 1, 3)])
        yield f'beats.{n}.out', network.layers[-1].weights
        yield f'beats.{n}.outbias', network.layers[-1].bias

    chords = CNNChordFeatureProcessor().processors
    yield 'chords.bank', filterbank(chords[1:4], 8192)
    k = 0
    for layer in chords[5].layers:
        kind = type(layer).__name__
        if kind == 'ConvolutionalLayer':
            # (channels in, channels out, time, frequency) and mirrored, to (out, time, frequency, in) as a plain product.
            yield f'chords.{k}.weights', layer.weights[:, :, ::-1, ::-1].transpose(1, 2, 3, 0)
            shift = np.asarray(layer.bias, np.float64)
        elif kind == 'BatchNormLayer':
            scale = np.asarray(layer.gamma, np.float64) * layer.inv_std
            yield f'chords.{k}.scale', scale
            yield f'chords.{k}.shift', (shift - layer.mean) * scale + layer.beta
            k += 1
    crf = CRFChordRecognitionProcessor().processors[0]
    for name in ('pi', 'tau', 'c', 'A', 'W'):
        yield f'chords.crf.{name}', getattr(crf, name)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--out', type=Path, required=True)
    a = p.parse_args()
    index, parts, at = {}, [], 0
    for name, x in arrays():
        x = np.asarray(x, '<f4')
        index[name] = [at, *x.shape]
        parts.append(x.tobytes())
        at += x.size
    head = json.dumps(index, separators=(',', ':'))
    # The floats start on a multiple of four, right after the line break.
    head += ' ' * (-(len(head) + 1) % 4) + '\n'
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_bytes(head.encode() + b''.join(parts))
    print(f'{a.out}: {len(index)} arrays, {a.out.stat().st_size / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
