# Playing the show on Falcon Player

The Pi itself (OS image, network addresses, access, PostgreSQL notes) is described in [raspberry-pi.md](raspberry-pi.md).

The show file is ready in `outputs/fpp/`:

| File | What it is |
| --- | --- |
| `show.fseq` | Every pixel's colour, 40 frames a second (25 ms), 7,173 channels × 7,433 frames, 3:06. FSEQ v2, zstd-compressed (0.3 MB). |
| `show.mp3` | The soundtrack, cut from the same video as the cues, so second 0 of the music is frame 0 of the lights. |
| `co-universes.json` | Falcon Player's channel outputs: one DDP output per Baldrick 8. |
| `controller-ports.csv` | What to set on each Baldrick's port page. |
| `props.csv` | Which pixels of a port each prop owns, to check during the test pattern. |

They are made by `node tools/fseq/export.mjs` from the same files the site plays (`outputs/original-house-cues.json`, `src/props.js`, the wiring plan). Run it again after any change to a prop, its pixel count or the wiring; `npm test` fails if the committed `show.fseq` no longer matches.

```
node tools/fseq/export.mjs --facade-ip 192.168.1.201 --garden-ip 192.168.1.202 --gamma 2.2 --brightness 70
```

## How the channels are laid out

Channels run in port order: the facade controller first, then the garden one, each port's chain in data order, three channels (R, G, B) per pixel. The Baldrick has no per-port start channel: it hands its DDP block to its ports one after another, port 1 first, so the show file must follow the port order.

| Controller | Show channels | Ports in channel order |
| --- | --- | --- |
| Facade | 1–3,513 (1,171 pixels) | 1 upper strip 180 · 2 lower strip 148 · 3 windows 222 · 4 peace sign 45 · 5 letters 488 · 6 circles 88 |
| Garden | 3,514–7,365 (1,284 pixels) | 1 canes 128 · 3 ground strip 126 · 4 tree 430 · 5 mini trees 600 (12 trees, port 2 free) |

The ports are grouped by power supply: the Baldrick's left input feeds ports 1–4 and the right one ports 5–8, and a chain must share a supply with its power injections. So the peace sign is on facade port 4, and the mini trees on garden port 5 with garden port 2 left free (`PORT_PLAN` in `src/wiring/plan.js`).

Each controller gets its own block over DDP, "one based", so each Baldrick sees its block from its own channel 1 and port 1 always starts at channel 1. The per-port start channels are in `controller-ports.csv` (`localStart`).

### Mini trees: 48 lit pixels and 2 dark spares each

Each mini tree is one uncut 50-pixel string. Data enters at the string's **male plug**, and the **first 2 pixels from the male end tuck under the base**; the other 48 go on the six spokes (8 a spoke, up spoke 1, down spoke 2, …). The 2 spares are still in the data chain, so they keep their place: every tree takes 50 pixels of the port, its spokes start at its 3rd pixel, and the next tree starts 50 pixels after the previous one. The show (and the mini tree test) always send the spares black.

| Port pixels of tree *n* | Spokes (lit) | Spares (always dark) |
| --- | --- | --- |
| 50(*n*−1)+1 to 50*n* | last 48: 50(*n*−1)+3 to 50*n* | first 2: 50(*n*−1)+1 and 50(*n*−1)+2 |
| Tree 1 | 3–50 | 1, 2 |
| Tree 2 | 53–100 | 51, 52 |
| Tree 12 | 553–600 | 551, 552 |

So on garden port 5 the dark pixels are 1–2, 51–52, 101–102 and so on up to 551–552, the first two of every 50. There are **12 trees, three on each bush**. The original house has 11, so tree 12 (behind tree 11 on the back right bush) plays tree 11's cues; it is the one extra prop in `src/props.js` (`EXTRA`), last in the channel list and last on the port. Don't cut them off or set the Baldrick to skip them: removing them would shift every tree after it by 2. `props.csv` lists each tree's full 50; the spares are marked `hidden` on their bulbs in `src/props.js` (`MINITREE_HIDDEN`), and `tests/fseq.test.js` checks they are black in every frame.

The file is already in the order the strings are wired, as `src/props.js` models it: the eave strip from its right end, the tree strands and mini-tree spokes up one and down the next. **Do not reverse any port on the controllers.**

## 1. The controllers (Baldrick 8 web page)

Read [baldrick.md](baldrick.md) first: power, wiring, IPs and the test-mode "target" setting that otherwise leaves every string dark.

For each controller:

1. Fixed IP (the ones the export was made with, or re-run the export with yours).
2. Input: DDP.
3. For each port in use: pixel type WS2811, the pixel count and start channel from `controller-ports.csv`, colour order from the bench test (RGB or GRB), no reverse, no null pixels, gamma 1.0 and brightness 100% (the file already has the gamma curve; see below).

## 2. Falcon Player's outputs

Either type them in, or post the file.

**By hand:** Input/Output Setup → Channel Outputs → E1.31 / ArtNet / DDP / KiNet. Tick "Enable Output", add two rows:

| Active | Description | Start | Size | Type | IP |
| --- | --- | --- | --- | --- | --- |
| ✓ | Facade controller | 1 | 3513 | DDP - One Based | facade IP |
| ✓ | Garden controller | 3514 | 3660 | DDP - One Based | garden IP |

Save, then restart FPPD when it asks.

**From the file:** from the laptop, with the Pi at `fpp.local` (or its IP):

```
curl -X POST -H 'Content-Type: application/json' --data @outputs/fpp/co-universes.json http://fpp.local/api/channel/output/universeOutputs
```

This replaces any outputs already on that tab. Check the tab afterwards and restart FPPD.

## 3. Upload and play

1. Content Setup → File Manager: upload `show.fseq` on the Sequences tab and `show.mp3` on the Audio tab.
2. Content Setup → Playlists: new playlist "Winterlight", add an entry of type "Seq+Med" (sequence and media) with `show.fseq` and `show.mp3`. Play it once from the Status page.
3. Content Setup → Scheduler: the playlist on the show evenings, repeating, for example 17:00–22:00.

Falcon Player keeps the sequence on the music's clock, so the lights stay in time with the FM signal.

## 4. Checks at the test run

* **Test pattern first** (Status/Control → Display Testing, "RGB Cycle" per channel range): each prop lights on its own range from `props.csv`. If a prop starts lit a few pixels late or early, the chain before it has more or fewer pixels than the model.
* **Every prop must have exactly its pixel count in the chain.** A 50-pixel string on a 46-pixel letter leaves 4 pixels: cut them off before the next prop's pigtail, or every prop after it on that port shifts by 4. The same goes for the 100-pixel strings used for two props side by side: the pixels between the two props must be cut out, not folded behind. (If spare pixels must stay, change the prop's count in `src/props.js` and re-run the export, as the mini trees do with their 2 dark spares each; see above.)
* **Brightness.** The cue levels and colours are screen values, so the export applies a 2.2 gamma curve: a 50% fade is 22% PWM, and the yellows come out warm. If the show looks too dark in fades, re-export with `--gamma 1.8`; the export is at 70% of the pixels' full power (`SHOW_BRIGHTNESS` in `src/software/plan.js`), for the show and the loops between shows alike; change it there, or with `--brightness` for one export.

## Mini tree test: one tree on port 1

`outputs/fpp/minitree-test.fseq` is a one-minute test for a single mini tree (one 50-pixel string) plugged into **port 1 of the facade Baldrick**. It uses the show's channel layout, so the two DDP outputs above play it unchanged: the tree is show channels 1–150 (the facade board's port 1, pixels 1–50) and every other channel stays black. It starts and ends dark, so it loops without a jump. Made by `node tools/fseq/minitree-test.mjs` from `src/software/minitree-test.js`; `npm test` fails if the committed file no longer matches.

1. On the Baldrick, port 1 needs at least 50 pixels (the show's 180 for the upper strip is fine: pixels 51–180 just stay dark), WS2811, RGB, gamma 1.0, brightness 100%.
2. Content Setup → File Manager → Sequences: upload `minitree-test.fseq`.
3. Content Setup → Playlists: new playlist "Mini tree test" with one entry of type "Sequence" (`minitree-test.fseq`, no media).
4. Status/Control: pick the playlist, tick **Repeat**, Play. It loops every 60 s until Stop.

What plays, second by second:

| Seconds | Section | What to look for |
| --- | --- | --- |
| 0–3 | Wake up, bottom to top | Warm white fading in from the base. |
| 3–8 | Colour wheel | The whole tree through every hue at full brightness. |
| 8–11 | Pastels to white, cool to warm | Colours washing out to white, then cool white to warm. |
| 11–15 | Brightness steps | White at PWM 255, 128, 64 … 2, 1 (100% down to 0.4%), 0.4 s each. Flicker or a colour tint at the low steps is the pixels, not the file. |
| 15–17 | Red, green, blue, white | Half a second each, full. Green where red should be means the port's colour order is wrong. |
| 17–23 | Pixel by pixel, 3 to 50 (in data order) | One white pixel at a time in data order, the passed ones left glowing in a rainbow. A dark pixel and everything after it dark: the fault is at that pixel. |
| 23–26 | Spoke by spoke | Each spoke alone in its own colour, in wiring order: up spoke 1, down spoke 2, … |
| 26–29 | Rings up and down | One height at a time, bottom to apex and back. Shows the up-and-down wiring is modelled right. |
| 29–32 | Spiral up: comet | A comet circling up the tree, one turn per row, from the bottom to the top. |
| 32–35 | Spiral up: garland | The same climb leaving a green garland behind. |
| 35–41 | Candy cane and rainbow spirals | Turning barber-pole stripes, speeding up. |
| 41–45 | Lighthouse | A white beam turning around the tree over deep blue, speeding up. |
| 45–49 | Twinkle | White sparkles over dim green, gold apex. |
| 49–53 | Rising rainbow waves | Colour bands flowing upward. |
| 53–56 | Red and green, gold star | Alternating spokes swapping colour. |
| 56–60 | Flashes, then spiral down | Three white flashes, all gold, then the spiral runs back down to dark. |

The two spare pixels under the base (pixels 1 and 2, the first from the male plug) stay dark the whole minute.

**Two chained trees:** `outputs/fpp/minitree-test-2.fseq` (`--trees 2`) is the same minute for two trees chained on port 1 (100 pixels, show channels 1–300). Both trees play the same show side by side, except the pixel-by-pixel run (pixels 3–50, then 53–100, 0.0625 s each) and the spoke-by-spoke run (12 spokes, 0.25 s each), which go through both trees in data order. Pixels 1–2 and 51–52 stay dark. Port 1 needs at least 100 pixels. Use its own playlist, for example "Mini tree test ×2".

**Longer chains, up to 12 trees:** `--trees 3` … `--trees 12` writes `minitree-test-N.fseq` the same way (12 trees are 600 pixels, show channels 1–1800). From 3 trees on, a pixel in a chain-long run would last under two frames, so each tree runs its own pixels 3–50 at the same time, and the spoke check becomes tree by tree (each tree alone in its own colour, 3 s split over the chain). Set the Baldrick's port to at least 50 × trees pixels first: the export warns when that is more than the show uses on that port (180 on facade port 1).

For a tree on another facade port, `--port 2` (and so on) puts it at that port's first channel. In the garden the mini trees are chained on one port, so this file is for the bench and for checking one tree at a time.

## What's in the file

For each 25 ms frame, the exporter takes the video frame on screen at that moment (never more than one 33 ms video frame off), and for each pixel: lit when its channel is on (on the two-colour strips, when the channel's colour includes the bulb's yellow or blue), coloured with the bulb colour from the model, scaled by the channel's detected level, then gamma and brightness. Off is black. The test `tests/fseq.test.js` checks sample frames against the site's own player, reads the whole committed file back, and checks the DDP blocks against the wiring plan.

The FSEQ layout follows Falcon Player's `docs/FSEQ_Sequence_File_Format.txt` and its reader in `src/fseq/FSEQFile.cpp`: v2.0, 248 zstd blocks of 30 frames (longer blocks in a song over 3:11, since the header counts up to 255), no sparse ranges, `mf` (show.mp3) and `sp` variable headers.
