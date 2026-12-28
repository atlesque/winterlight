# Light sequences from any song

A song (MP3, WAV, or the sound of an MP4) becomes a light sequence in two steps:

1. **Analysis** (`src/listen/`, JavaScript, for the song page and `tools/autoseq/listen.mjs`; two other methods in `tools/autoseq/analyze.py`, Python) listens to the song once and writes down what it does: beats, bars, sections, loudness and up to seven layers of events. It says nothing about lights, so one analysis serves every set of props.
2. **Mapping** (`src/autoseq/`, JavaScript) puts an analysis on props. It reads the props as a list of groups, units and pixel positions, never by name, so another house needs another list and nothing else. The result has the same `pixels(t)` as the other generated sequences: it plays on the 3D model and exports to Falcon Player.

For a song a guest suggests there is a page that does both steps in the browser and sends the result to the Falcon Player: [song-page.md](song-page.md).

`/blindtest.html` plays generated sequences for one 30 second clip in random order, without names, to find out which look best. The first round compared three analyses with three mappings; the second builds on its favourite (see [The blind test](#the-blind-test)).

## Approaches compared

| Approach                                                                                   | Used by                                                                                                       | What it is good and bad at                                                                                                                                   |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Loudness per frequency band                                                                | Light organs, LightShowPi, the spectrum effects in xLights                                                    | Simple, never silent, always on time. Doesn't know what it hears: a bass note and a kick look the same.                                                      |
| Beat, bar, chord and section detection                                                     | xLights timing tracks (Vamp plugins), madmom, Beat This, All-In-One                                           | Gives the grid a human sequencer starts from. Needs a steady beat.                                                                                           |
| Separated instruments, transcribed to notes, then rules                                    | [arXiv 2602.08838](https://arxiv.org/abs/2602.08838) (stems, beats and sections to stage lights)               | Lights follow the player you listen to. Slow, and mistakes in the separation show. In its viewer test the generated light was called repetitive and predictable.        |
| End-to-end generation from audio                                                           | [Skip-BART, arXiv 2506.01482](https://arxiv.org/abs/2506.01482)                                                | Learns taste from recorded shows. Needs many hours of them for the same lights, so a new set of props means new training. Not used here.                      |
| Mood or genre to colours                                                                   | Smart lamp apps                                                                                               | One choice for a whole song or section; too coarse to be a sequence on its own. Not used here.                                                               |

The first three became the analyses.

## Step 1: the analyses

All three write the same file, so any mapping takes any of them.

- **`bands`, frequency bands.** Seven bands from 30 Hz to 15 kHz, each with automatic gain. An event is a sudden rise in a band, its height the spectral centre inside the band. The beat is the steadiest pulse that most bands share. A section starts where the balance of the bands changes most.
- **`grid`, beat grid.** madmom's recurrent network finds beats and downbeats. Everything else is read on that grid: which sixteenths the drums hit in the bars of a part (hits outside the pattern only count when they are strong, as fills), the chords snapped to beats, every sixteenth on which the low end jumps up (bass guitar and bass drum together), and the tune as the smoothest strong path through the pitches, one step per half beat. The curve of the voice says how clearly somebody sings: over a long window an instrument is a steady line in the spectrum, and a voice keeps moving. The parts of the song are described [below](#the-parts-of-a-song).
- **`instruments`, instruments.** Works on separated stems. The drum stem gives kick, snare and cymbals; Basic Pitch turns the others into notes; guitar notes on their own above the chords are the lead, notes struck together are strums. The beat follows the drummer and the bass player. A section starts when the line-up changes.

### The file

```
{ format: "winterlight-analysis", version: 1, method, about, source: { title, start, sha256 },
  seconds, rate: 50, tempo,
  beats:    [[time, number in the bar, strength], …],
  sections: [{ from, to, label, energy, level, sung }, …],      the same letter means the same kind of part
  energy:   [0 to 100, …],                         loudness between the song's own quiet and loud
  layers:   [{ role, name, weight, events: [[time, length, strength, height], …], curve: [0 to 100, …] }, …] }
```

Roles: `pulse` (kick), `snap` (snare), `shimmer` (cymbals), `bass`, `chords`, `lead` (instrumental melody) and `voice`. An analysis leaves out what it can't hear. Height is low to high pitch within the layer. Curves have `rate` points a second. Only `grid` gives a section its `level` (how big a moment it is, 1 for the chorus) and `sung` (how much of it has singing).

### The parts of a song

Loudness can't tell a verse from a chorus: a record may be mastered so that both are equally loud. In "Get Lucky" they are. `src/listen/form.js` looks at how much of the spectrum is in use instead.

1. **Describe every bar**: how full each of 11 frequency bands is next to that band's own loud moments, how much singing there is, and which notes.
2. **Cut** where the bars on both sides are most alike among themselves. A cut has a price, and parts of 4, 8 or 16 bars are cheaper than others.
3. **Group** parts that sound alike. This happens twice: strictly for finding the chorus, and wider for the letters, where a second verse with one more guitar is still the verse. A song has seven letters at most, and a part under 10 seconds takes the letter that is nearest.
4. **Find the chorus**: the fullest kind of part that comes back. The part before the chorus can be fuller still; then it always leads to the same other part, which never leads back and has more of the song.
5. **Give every part a level** from 0 to 1 by how full it is between the song's calm parts and its chorus. What leads to a chorus gets 0.7 at most. If more than 60% of the song would be a chorus, its least full parts step back.

## Step 2: the mappings

- **`cast`, band members.** Every role gets its own props, picked by shape and place: large outlines for the bass, a row of upright props for the snare, a tree for a melody, with the star on top of it playing along. A melody picks the unit, or the height on a tall prop, by pitch. A prop goes dark when its player rests.
- **`canvas`, one picture.** The house is one picture and the props only show parts of it. Kicks send rings out from the ground, snares close in from the sides, the bass fills the picture from below, chords wash a colour across, melodies fly through as spots.
- **`director`, choreography.** Plans before it plays: a strength for every bar, colours and steps for every kind of section, a new set of steps every four bars, a run in the last bar, dark on the last beat before a change and everything on the first beat after it.

### The band members as a live show

`src/autoseq/stage.js` holds the later generations of `cast`: the same props for the same instruments, but paced and coloured like a concert.

- **From soft to full.** A part's loudness between the song's quiet and full parts, and how much of the song is quieter than it, decide how many props play. Without the second, a loud pop song is one long chorus. The words and the chords start, bass and melody join as the song grows, drums and everything else in the chorus. In the bar before a big step up only the words stay lit.
- **Slow, but on the beat.** A prop holds its light for two or four beats, drums for one or two, and never less than 0.6 s. Light swells over a soft base instead of going off between notes. It starts before the note by the time it needs to come up, so it is there when the beat falls. On top of that everything lifts a little with the kick (low props, melodies) or the snare (chords and high props), and the tree turns in steps on the beat.
- **Letters.** Always readable and equally bright: gold and green are turned down to look as bright as red. HAPPY and HOLIDAYS are found by the gap between them. In quiet parts the light goes over from word to word letter by letter. In a full part two bars of whole words take turns with two bars in which letters change one by one.
- **Little white.** White lights all three colours of a pixel, so it is far brighter than any other colour, and so are gold and blue pixels side by side. Only single pixels glint in it, at most 3% at a time. Colours fade into each other without passing through white.
- **Colours belong to the part.** Blue in a quiet part, blue and aqua as it grows, and in the chorus every prop in red, gold or green, changing places every four bars. A part that comes back gets its colours back, and new colours open from the middle of the house to its sides.

| Mapping                       | Letters in the chorus                                              | Beat                                                            |
| ----------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------- |
| `blocks-soft`, `blocks-clear` | Blocks of three letters in one colour move one letter on every beat | `soft`: a small lift; `clear`: a larger one, drums on every hit |
| `run-soft`, `run-clear`       | A new colour runs through the words, a letter every half beat      | The same two                                                    |
| `build`                       | Whole words and every letter its own colour                        | The favourite of round 2 as it was, without the beat and white rules above |

### The concert

`concert` (`src/autoseq/concert.js`) is what the song page uses. It came from watching whole songs with `blocks-clear`: the letters were always lit, the bass hardly showed, and a verse looked like the chorus. The props and the pace of the band members stay. What is new:

- **The level of the part decides.** Below 0.3 only the outlines for the bass, the strips for the chords and the ground strip play. More groups join one by one on the way up, and three colours at once are kept for a level of 0.8 and more. A part that leads to a chorus grows, everything goes dark for the last two beats, and the chorus starts at once.
- **The bass has its own light.** The outlines and the ground strip jump on every low note and die away, and everything else swells with it once a beat.
- **The words follow the singing.** They light up letter by letter when somebody starts a line, and go dark when nobody sings. In a verse HAPPY and HOLIDAYS take turns, a line each. In a chorus both are there, except for two bars in eight in which they take turns.
- **A player that rests is dark.**
- **Every kind of part has its own colours** (`src/autoseq/palettes.js`). The calm part that lasts longest is blue and aqua, the biggest one red, gold and green. Each other letter gets the colours that differ most from the parts beside it: violet and pink, red and amber, green and lime, pink and red, teal and blue, amber and gold. A part that comes back has its colours back. Within a part the props trade its colours, every four bars in a full part and every eight in a calm one.
- **Every kind of part has its own moves** (`src/autoseq/moves.js`), and a part of 16 bars or more goes on to other ones after eight:

| Props                                      | Moves                                                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Level strips                               | Slow wave, Running light, Filling up, From both sides, Twinkling                                         |
| Whatever plays the bass or the low drum    | Jumping, Drawn, One by one, Round and round, all with the bass                                           |
| Rows: candy canes, mini trees              | Taking turns or A few at a time, Rolling wave, There and back, Building up, From the middle              |
| The tree                                   | Turning arms, Rising rings, Spiral, Strands take turns                                                   |
| Circles, peace sign, star                  | With the tune, Sweeping round, Opening up                                                                |
| The words, in a calm part                  | A word per line, Both words sing, Rolling letters                                                        |
| The words, in a full part                  | Colours move along, Colours run through, Whole words change                                              |

`sequence.plan()` says which part, colours and moves every player has when. `src/autoseq/plan.js` packs it into 2 to 6 kB of text for the `.fseq`, and the song page shows it as a timeline.

In "Get Lucky" the light of a verse went from 90% of the chorus to 20%, and the match between jumps of the low end and jumps of the light on the outlines from 0.41 to 0.68 (correlation).

Shared rules (`src/autoseq/light.js`): lit letters stay readable, hidden spare pixels stay dark, and every sequence is brought to about the same average light. `tests/autoseq.test.js` checks that, and that the whole house flashes at most three times a second.

## A new song

```sh
# Once: Python 3.11, ffmpeg
python3.11 -m venv work/autoseq && . work/autoseq/bin/activate
pip install -r tools/autoseq/requirements.txt
pip install --no-build-isolation madmom==0.16.1    # the networks of method grid
pip install --no-deps basic-pitch==0.4.0           # method instruments
python tools/autoseq/models.py --out work/models/listen.bin

# Step 1, once per song. With analyze.py, --start and --seconds take a part of it.
node tools/autoseq/listen.mjs song.mp3 --out song/grid.json
python tools/autoseq/analyze.py song.mp3 --method bands --out song/bands.json
python tools/autoseq/analyze.py song.mp3 --method instruments --stems stems/song --out song/instruments.json

# Step 2: the Falcon Player file for our house (mappings: concert, cast, canvas, director, build, blocks-soft, blocks-clear, run-soft, run-clear)
node tools/autoseq/sequence.mjs song/grid.json --mapping concert --media song.mp3 --out song.fseq
```

- A song of 4:14 takes about 40 s in `grid` on four 2.3 GHz cores, and 9 s to put on the props and write.
- If madmom doesn't build, download its source package, delete the generated `.c` files in `madmom/` and install that folder: they were made for an older Python.
- The stems are `vocals`, `drums`, `bass` and `other` (`.wav` or `.flac`), or with `guitar` and `piano` split off as well. The desktop pipeline (`docs/transcription-desktop.md`) makes them; so does `npx demucs song.wav --output stems`, about as long as the song on a laptop and about 5 GB of memory a minute of song. `--drums-midi` takes a drum transcription in place of the drum stem.
- madmom's models are CC BY-NC-SA 4.0 and Demucs' weights are for personal and research use, so neither is in this repository. Don't commit stems or songs.

## Other props

`buildRig(strings, count)` in `src/autoseq/rig.js` takes a list of strings with their pixel positions in metres; `ownHouse()` makes that list from the show's own props, so props added to `src/props.js` are used without a change here. Pass another rig as the third argument of `makeSequence(analysis, mapping, rig)`.

## The blind test

The clip is 30 seconds of "California Lullabye" by [Josh Woodward](https://www.joshwoodward.com/), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), from 3:06.74: a quiet verse, a stop, then the full band with drums, bass, rhythm guitar, lead guitar and vocals. The analyses are in `outputs/autoseq/california-lullabye/`; `grid.json` there is from the Python version of the method, before the parts had a level. The clip and what they were made from:

```sh
ffmpeg -ss 186.74 -t 30 -i california-lullabye.mp3 -af "afade=t=in:d=0.02,afade=t=out:st=29.5:d=0.5" -ar 44100 california-lullabye.wav
ffmpeg -i california-lullabye.wav -c:a libmp3lame -b:a 192k public/media/california-lullabye-30s.mp3
```

`src/autoseq/round.js` says which song and which sequences a round compares; give a new round a new id, so saved ratings of an earlier one are not taken for it. For another song, add its clip and analyses there. The state and scoring are in `src/autoseq/blind-test.js`, the page in `app/pages/blindtest.vue`. Ratings stay in the browser.

- **Round 1** (December 2026): three analyses with `cast`, `canvas` and `director`, rated by one person. Favourite: beat grid with `cast`, 4 of 5 stars. Average per mapping: `cast` 3.7, `canvas` 2.7, `director` 2.0; per analysis: instruments 3.0, bands and grid 2.7. The low scores were for speed: changes that come too fast, already in the verse. Wanted: slower light, a verse with fewer props than the chorus, whole words and colours that follow the song.
- **Round 2** (December 2026): the beat grid with three ways to colour a slower `cast` at two speeds, and the favourite of round 1 among them, rated by the same person. Favourite: one colour to all colours at a change every other beat (`build`), 4 of 5 stars. Average per style: one colour to all colours 4.0, a white spotlight on one player 4.0, the whole house in pairs of colours 3.0. The speeds scored the same within every style. The favourite of round 1 went from 4 stars to 2. Wanted: hardly any white, a clearer answer to the beat, and letters that sometimes change one by one. Measured in the chorus, light came up 60 to 80 ms after the sound, and white was half of all light in the two styles that were not the favourite, against a fifth in `build`.
- **Round 3** (December 2026): two ways to change letters one by one, each with a soft and a clear beat, and the favourite of round 2 among them, rated by the same person. Favourite: `blocks-clear`, 5 of 5 stars. `run-clear` and the favourite of round 2 also got 5. A clear beat got 5 stars both times, a soft one 4; the two ways with letters scored the same.
