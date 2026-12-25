# Baldrick 8 controllers: setup and bench-test notes

What we learned bringing up the first Baldrick 8 on the bench (19 Dec 2026). Read this before touching a controller, so the next session doesn't repeat the same afternoon of wiring checks. The site's bench test page (`app/pages/bench.vue`, data in `src/bench/bench.js`) shows the same facts with the bench wiring diagram; keep the two in step.

## The board

| | Facade controller | Garden controller |
| --- | --- | --- |
| Board | ProPixeler Baldrick 8 v1.1 | (not set up yet) |
| IP | **192.168.1.201**, static on the board and reserved in UniFi as "Winterlight Baldrick (facade)" | 192.168.1.202 planned, same method |
| Firmware | v3.8.17 (updated from v3.1 over the air) | |
| Web page | http://192.168.1.201 (also http://baldrickboard.local) | |

A new board starts on DHCP and announces itself as `baldrickboard.local`. The Raspberry Pi with Falcon Player stays at 192.168.1.24.

The home network's DHCP pool covers the whole `.6`–`.254` range, so a static address on the board is not enough on its own: also add a fixed-IP reservation in UniFi for the board's MAC, or the router can hand the same address to something else.

## Power and ports

* Two power inputs. The **left** input feeds ports **P1–P4**, the **right** input feeds **P5–P8**. With only the left input wired, P5–P8 are dead.
* Every port has its own 7.5 A fuse, with a green LED next to it that lights when the port has power.
* Port plugs are 3-pin Phoenix plugs ordered **G · D · +** (ground, data, +12 V), as printed on the board. On the v1.1 board, P1 and P3 are the small sockets in the inner row; the others are the large ones.
* The string gets its 12 V through the port plug. No separate wire from the PSU to the string is needed for a 50- or 100-pixel string.

## The pixel strings

Ray Wu's store, AliExpress ([listing](https://nl.aliexpress.com/item/32968306780.html)): 12 V **regulated WS2811** 12 mm bullets, 34 strings of 50 and 9 of 100, xConnect plugs. Standard 800 kHz WS2811: the Baldrick drives them with no special setting.

* Seller's wire colours on the string pigtails: **brown = +12 V, yellow = data, blue = ground**. Our controller leads have labelled wires instead (−, data, +); match the labels to G, D, + on the Phoenix plug.
* **Data runs from the male plug to the female plug**: plug the string's **male** end into the controller lead, and chain the next string's male end into this string's female end. (Confirmed on the bench.) Inside each pixel, data enters on the side of its circuit board **without** the chip. The moulded arrows on xConnect plugs are alignment marks for mating the plugs, not data direction. So each port lead ends in a female socket, every prop's IN is its male plug and its OUT its female socket, and the female socket on the last prop of a port is the open end to cap.
* A string's spare end can stay unplugged; keep its contacts off metal, they carry 12 V.

## Port settings

On the Baldrick web page, Ports: one model per port with the pixel count, colour order **RGB** (confirmed on the bench), brightness 100% and gamma 1.0. The show file already has its gamma curve and brightness built in; see [falcon-player.md](falcon-player.md).

The colour order only changes which colour you see. A wrong order turns the red test green or blue; it never leaves a string dark.

## Test mode: the mistake that cost an afternoon

**Set the test "target" to "configured".** On the web page that's the target drop-down in Test Mode. Through the API it is `"test_target": "configured"`. With an empty target, test mode is on and the board reports 20 fps, but it sends **black** to every pixel. The pixels flash briefly when power arrives (their power-on state) and then go dark as soon as the black data reaches them. That looks exactly like a wiring, direction or chip-speed fault, and it is none of them.

If a string flashes at power-up and then goes dark, check the test target first.

## Checks that do work

Quick ways to rule things out, in order:

1. Port LED on: the fuse is fine and the port has power.
2. Meter on the port's **+** and **G** with the string plugged in: about 12 V.
3. Continuity, power off, string plugged in, with a plug on both ends of the string: G to the far end's G beeps, + to + beeps, **D to D must not beep** (data goes through each pixel's chip, power doesn't). If D beeps to a far-end pin, data is swapped with a power wire.
4. A DC meter on D to G can't show whether data is valid: it only shows the average. With a short string configured it reads near 0 V even when data is flowing.

**Never plug both ends of one string into two ports at once.** The string's data output would be wired straight into the second port's data output.

## Driving the board from a script

The web page talks to a small JSON API on the board. Useful for scripted tests (firmware v3.8.17):

| Request | What it does |
| --- | --- |
| `GET /system_state` | Status: IP, firmware, frame rate, test state, received DDP/sACN/Art-Net. |
| `GET /settings` | All settings, including `ports[].models[]` (`num_channels` = pixels × 3, `colour_order`, `brightness`, `gamma`). |
| `POST /settings` | Replaces **all** settings with the posted JSON. Always GET, change, POST the whole object back. |
| `POST /turnip_test/test_config` | Test mode, e.g. `{"test_mode_active":true,"test_pattern":"rainbow","test_brightness":30,"test_ports":"all_pixel","test_target":"configured","test_colour_picked_r":255,"test_colour_picked_g":0,"test_colour_picked_b":0,"test_dmx_preset":0}`. For a fixed colour use `"test_pattern":"choose"` with the picked colour. |
| `POST /turnip_ota/start_update` | Over-the-air firmware update, body `{"format_storage":false}`. The board is offline for a few minutes and keeps its settings and IP. |

On firmware v3.1 the test endpoint was `/test_config` and `test_ports` took `"all"` or `"1,2,"`.

## Tested so far

Kept in step with `RESULTS` in `src/bench/bench.js` (the bench test page).

* **19 Dec:** the facade Baldrick on 192.168.1.201 (firmware 3.8.17) lit the first strings: data male to female, colour order RGB.
* **20 Dec:** the Pi 4 drove it over DDP with `show.fseq` in port order. Red, green and blue on the peace sign, the letters and the circles, each on its own; 300 packets, none dropped.
* **22 Dec:** all 12 mini trees chained on one port (600 pixels) light with power injected every 3 trees (trees 4, 7 and 10, about every 150 pixels). Some trees are strung in reverse, which doesn't show. The show runs at 100%, with 70% as the fallback.
* **Still to do:** the strings are tested prop by prop as they are built rather than in the five bench rounds, and the garden Baldrick still needs 192.168.1.202.
