# The song page: a guest's song on the house in about a minute

`http://fpp.local/winterlight/`, on the home network only. Drop in a song (MP3, M4A, WAV, MP4) and the browser listens to it, makes the light sequence and shows both on the 3D house. A song that is playing there goes on meanwhile, and "Watch it here" then switches to the new one. The page puts the song and its sequence on the Falcon Player. A tap on "Play on the house" adds it to the end of the queue. The queue starts after the sequence that is playing now; after the last song the playlist goes on.

- **Play on the house when ready**: switch it on to put new songs in the queue by themselves. It is off each time the page opens.
- **Queue**: what plays and what waits. It is on the Pi, so the songs also play with the page closed. The cross takes a song that waits out of the queue.
- **Songs**: every song made before. Tap it to watch it on the 3D house; the house button puts it in the queue again. The bin deletes it from the Pi: the sequence, the music and the playlist, after a yes. It says so when the song is playing or one of your own playlists uses it.
- **Timeline**: what the lights do in the song on the 3D house. The first row has the parts: the same letter sounds alike and has the same colours and moves, and a higher part has more props. Then a row per player, with the instrument it follows, its colours and the name of its move. Click to go there. A song made before the timeline existed has none; drop it in again to get one.
- **Other sequences**: everything else on the Pi that is for all our lights, such as the show and the idle loop, to watch on the 3D house.

All computing happens in the browser of the laptop or phone that has the page open. The Pi only hands out the page's files (12 MB, of which 10 MB networks) and stores the results.

## How it works

It is the beat grid analysis, the favourite of the blind test, and then the mapping `concert` ([auto-sequences.md](auto-sequences.md)).

| Step                                     | Code                                                                                                                                      |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Page                                     | `app/pages/songs.vue`                                                                                                                     |
| From a file to a sequence, with workers  | `src/listen/studio.js`, `src/listen/worker.js`                                                                                            |
| Analysis                                 | `src/listen/index.js`: `beats.js`, `chords.js` (madmom's networks), `spectra.js` (drums and harmony), `pitch.js`, `singing.js`, `rhythm.js` (beats, racing drums, stops), `form.js` (verse and chorus), `air.js` (soft music), `grid.js` (the result) |
| Lights                                   | `src/autoseq/`                                                                                                                            |
| Falcon Player file                       | `src/software/frames.js` (pixels), `src/software/fseq-format.js` (the format), zstd as WebAssembly                                        |
| Watching a file from the Pi              | `src/listen/recorded.js`                                                                                                                  |
| Timeline                                 | `app/components/SongTimeline.vue`, from the plan in `src/autoseq/plan.js`                                                                 |
| Upload and queue                         | `src/listen/falcon-player.js`                                                                                                             |

The analysis is plain JavaScript, because a page on plain `http` gets no WebGPU, no shared memory and no `crypto.subtle`. It started as a copy of a Python version, with the same beats but for one in 12 whole songs. `tools/autoseq/listen.mjs` runs it on the command line. A song of 4:14 takes about 35 seconds on four slow cores.

The networks that hear beats and chords are madmom's, under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). They are not in this repository or on the public site, and neither is the page. `npm run dev` shows it at `/songs`.

The Falcon Player's web server only lets a page load things from its own address. So the page plays the song through Web Audio instead of an `<audio>` element, and its workers are files.

The timeline's plan travels in the `.fseq` itself, as a variable header `wp` next to the name of the music (`mf`) and of the producer (`sp`). The Falcon Player skips headers that it doesn't know.

## The queue

The Falcon Player (10.5) can insert one playlist after the current item. A second insert replaces the first, and a playlist that has started doesn't notice changes to its file. So each waiting song gets a playlist of its own, `Winterlight queue 1`, `2`, …, that ends with the command to insert the next one. A new song is linked behind the last one that hasn't started. If the last one is already playing, the page inserts the new song directly.

An insert can't be taken back. So when a song leaves the queue, the songs behind it move up one playlist, and the last playlist gets nothing to play: only a command that asks for the sound's status. A song added later takes that place.

`node tools/pi/try-queue.mjs` checks this on the real Falcon Player with dark, silent songs, in two and a half minutes. Run it after an update of the Falcon Player.

Starting a playlist by hand, or a schedule that starts one, empties the queue. The songs stay on the Pi.

## Putting it on the Pi

```
python tools/autoseq/models.py --out work/models/listen.bin    # once; needs tools/autoseq/requirements.txt
node tools/pi/build.mjs                                        # the page, in work/pi/
node tools/pi/install.mjs                                      # to http://fpp.local, or --pi http://192.168.1.24
```

Without the Python tools, `listen.bin` can also come from the Pi: `http://fpp.local/winterlight/models/listen.bin`.

`install.mjs` works through the Falcon Player's own web API, without SSH, and stops if something is playing. It uploads the page and `tools/pi/winterlight-page.sh` and runs that script. On the Pi there is then:

| Where                                              | What                                                                      |
| -------------------------------------------------- | ------------------------------------------------------------------------- |
| `/opt/fpp/www/winterlight/`                        | The page                                                                  |
| `/home/fpp/media/winterlight/winterlight.tgz`      | A copy of the page                                                        |
| `/home/fpp/media/scripts/winterlight-page.sh`      | Unpacks the copy into the web server's folder                             |
| `/home/fpp/media/scripts/UserCallbackHook.sh`      | Runs that script when the Pi starts and the page is gone                  |

**Updates.** Songs, sequences, playlists and the copy are in `/home`, which both kinds of update keep. A normal Falcon Player update (Git) leaves the page alone. An "OS Level" upgrade (`.fppos`) empties `/opt/fpp`, and the page comes back when the Pi starts again. This is from the source of FPP 10.5; no upgrade has been tried yet. If the page is missing, run `winterlight-page.sh` from the Falcon Player's Scripts page. A new SD card needs `install.mjs`.

To take the page away, delete those four, and the line `/www/winterlight/` in `/opt/fpp/.git/info/exclude`.

A song on the Pi is three things with the same name, `Song - …`: a sequence, a music file and a playlist. The bin on the page deletes all three.
