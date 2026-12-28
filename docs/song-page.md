# The song page: a guest's song on the house in about a minute

`http://fpp.local/winterlight/`, on the home network only. Drop in a song (MP3, M4A, WAV, MP4) and the browser listens to it, makes the light sequence and plays both on the 3D house. The page then puts the song and its sequence on the Falcon Player and lets them play after the sequence that is playing now; after that the playlist goes on. Every song stays on the Pi, under "On the Pi", to play again with one tap.

- **Play on the house when ready** off: the song goes to the Pi, but plays only after a tap on "Play next on the house".
- **Save .fseq** saves the sequence as a file, for the Falcon Player's file manager or xLights.
- All computing happens in the browser of the laptop or phone that has the page open. The Pi only serves the page's files and stores the result.

## How it works

It is the favourite of the blind test (docs/auto-sequences.md): the beat grid analysis, then the mapping `blocks-clear`.

| Step                                     | Code                                                                                                                                      |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Page                                     | `app/pages/songs.vue`                                                                                                                     |
| From a file to a sequence, with workers  | `src/listen/studio.js`, `src/listen/worker.js`                                                                                            |
| Analysis, as `tools/autoseq/grid.py`     | `src/listen/index.js`: `beats.js`, `chords.js` (madmom's networks), `spectra.js` (drums and harmony), `pitch.js`, `grid.js` (the result)  |
| Lights                                   | `src/autoseq/`                                                                                                                            |
| Falcon Player file                       | `src/software/frames.js` (pixels), `src/software/fseq-format.js` (the format), zstd as WebAssembly                                        |
| Talking to the Falcon Player             | `src/listen/falcon-player.js`                                                                                                             |

The analysis is plain JavaScript, because a page on plain `http` gets no WebGPU, no shared memory and no `crypto.subtle`. It gives what the Python version gives: for 12 whole songs the beats are the same but for one, and so are the calm, growing and full parts (one song: 98%). A song of 4:14 takes 30 seconds on four slow cores; Python takes 39.

The networks that hear beats and chords are madmom's, under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). They are not in this repository or on the public site, and neither is the page. `npm run dev` shows it at `/songs`.

The Falcon Player's web server only lets a page load things from its own address. So the page plays the song through Web Audio instead of an `<audio>` element, and its workers are files.

## Putting it on the Pi

```
python tools/autoseq/models.py --out work/models/listen.bin    # once; needs tools/autoseq/requirements.txt
node tools/pi/build.mjs                                        # the page, in work/pi/
node tools/pi/install.mjs                                      # to http://fpp.local, or --pi http://192.168.1.24
```

`install.mjs` works through the Falcon Player's own web API, without SSH. It uploads the page and `tools/pi/winterlight-page.sh` and runs that script, which unpacks the page into `/opt/fpp/www/winterlight/`. It stops if something is playing. Run it again after a change to the page, or if an update of the Falcon Player has removed the folder. To take the page away, delete `/opt/fpp/www/winterlight/` and the script `winterlight-page.sh`.

A song on the Pi is three things with the same name, `Song - …`: a sequence, a music file and a playlist. Delete them in the Falcon Player's own pages.
