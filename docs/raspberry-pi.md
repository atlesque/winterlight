# The show controller: Raspberry Pi 4

The Pi runs Falcon Player (FPP), plays `outputs/fpp/show.fseq` with `show.mp3`, and sends the pixel data to the two Baldrick 8 controllers over DDP. How to set up FPP itself (outputs, playlist, schedule) is in [falcon-player.md](falcon-player.md) and on the site's setup page.

No passwords, keys or other secrets go in this repo: it is public. Keep them in your password manager.

## Hardware

| | |
| --- | --- |
| Board | Raspberry Pi 4 Model B, 4 GB RAM |
| Case | FLIRC (passive; the whole case is the heatsink) |
| Storage | 64 GB microSD card, labelled "Pi 4" (a second 64 GB card is the cloned spare) |
| Network | Wired Ethernet (eth0) to the router or switch. Wi-Fi is not used. |
| Power | 5 V 3 A USB-C supply (the official Pi 4 one or equivalent) |
| Clock | No battery-backed clock: the Pi gets its time from the internet (NTP) at every boot |

## Operating system

| | |
| --- | --- |
| Image | `FPP-v10.5-Pi64.img.zip` from [FPP release 10.5](https://github.com/FalconChristmas/fpp/releases/tag/10.5) (2 December 2026) |
| Image sha256 | `d9409f704e889b5f3c02a6adb02bb2aefa45cd003828c5bf69da85c9fc19a03a` (the zip, as GitHub lists it) |
| Base | Raspberry Pi OS Trixie Lite, 64-bit (arm64), so Debian 13; FPP OS level 2026-12, Linux 6.18 |
| Flashed | 12 December 2026, from the MacBook, raw write of the image to the whole card |

Why the 64-bit image: FPP recommends it for the Pi 3, 4 and 5, and it lets PostgreSQL and other tools use the whole 4 GB comfortably. The 32-bit `Pi` image would also run the show.

FPP's image is "headless" out of the box: no screen or keyboard is needed. SSH is on, the web UI listens on port 80, and the first boot expands the filesystem to fill the card and reboots once (about 5 minutes).

## Network

| Device | Address | How it gets it |
| --- | --- | --- |
| Pi (FPP) | `192.168.1.24` | DHCP in FPP, with a fixed-IP reservation for its MAC in UniFi (client "Winterlight FPP (Pi 4)") |
| Facade Baldrick 8 | `192.168.1.201` | Static, on the controller's own page |
| Garden Baldrick 8 | `192.168.1.202` | Static, on the controller's own page |

* Netmask `255.255.255.0`; gateway and DNS: the router's address.
* These are the addresses `outputs/fpp/co-universes.json` and the site's setup page (`src/software/setup.js`, `IPS`) were made with. If the router uses another subnet, change `IPS`, re-run the export (see falcon-player.md) and use the new addresses here.
* `.200` was already reserved in UniFi for another device, so the Pi uses `.24`. Once the Baldricks are on the network, reserve `.201` and `.202` for their MACs in UniFi too, so DHCP never hands those addresses to something else.
* Hostname: FPP's default, `FPP`, so the Pi answers at `http://fpp.local` on the same network (mDNS). The IP always works too.
* On the first boot the Pi takes an address from the router by DHCP. Find it at `http://fpp.local`, or in the router's client list (a Raspberry Pi device named FPP).
* If the Pi finds no network at all it starts its own Wi-Fi hotspot "FPP"; join it and open `http://192.168.8.1`.

## What is configured (12 December 2026)

Set up from the MacBook through FPP's web UI and API:

* Initial setup: time zone Europe/Brussels, location 50.85 N 4.35 E (approximate, Brussels; only used for sunrise/sunset), holiday list Global, Wi-Fi regulatory domain Netherlands (Belgium isn't listed; Wi-Fi is off anyway), legal jurisdiction EU, host description "Winterlight show controller", usage statistics and crash reports denied.
* Network: eth0 on DHCP (gateway and DNS from DHCP too); UniFi always gives it `192.168.1.24`. Clock checked correct after reboot.
* Channel outputs: `outputs/fpp/co-universes.json` posted, output enabled (facade `.201`, garden `.202`, DDP one-based).
* Files: `show.fseq` (Sequences) and `show.mp3` (Music) uploaded; playlist `Winterlight` with one Sequence+Media entry.
* Not yet set: the Scheduler (show dates and hours), UI and OS passwords.

## Access

| What | Where |
| --- | --- |
| Web UI | `http://192.168.1.24` (or `http://fpp.local`) |
| SSH | `ssh fpp@192.168.1.24` |
| Files | FPP's File Manager in the web UI, or `scp` to `/home/fpp/media/` |

* The login user is `fpp`. It starts with FPP's published default password (see the FPP manual). Change it on the first login (`passwd` over SSH), and set a UI password under Status/Control → Settings → UI if anyone else can reach the network. Keep both in the password manager, not here.
* Better than a password for SSH: copy the MacBook's public key with `ssh-copy-id fpp@192.168.1.24`.
* The song page (`http://fpp.local/winterlight/`) and what it puts on the Pi: [song-page.md](song-page.md).
* Shut down from FPP's menu (or `sudo poweroff`), never by pulling the plug: a power cut while writing can corrupt the card.

## PostgreSQL (personal use)

FPP is a normal Debian 13 system, so PostgreSQL installs from apt (version 17 on Trixie):

```
sudo apt update
sudo apt install postgresql
sudo -u postgres createuser --pwprompt alex
sudo -u postgres createdb -O alex alex
```

Things to know before relying on it:

* **FPP's OS-level upgrades wipe it.** An "OS Level" upgrade (the `.fppos` files) copies a fresh `/etc`, `/usr` and `/var` over the card and deletes what isn't in the image, which removes the PostgreSQL package, its config and its data in `/var/lib/postgresql`. `/home` is kept. Before any OS-level upgrade, run `pg_dumpall` to a file in `/home/fpp` (or off the Pi), then reinstall and restore after. Normal FPP updates (the Git ones, e.g. 10.5 → 10.6) leave it alone.
* **Keep the data off the SD card if it matters.** SD cards wear out under constant small writes and are the usual way a Pi dies. For anything you'd miss, put the data directory on a USB SSD (also survives OS upgrades and card swaps), and back it up either way.
* **Keep it out of the show's way.** During show hours FPP needs steady CPU and disk to send 40 frames a second. Keep `shared_buffers` small (128–256 MB is plenty), don't run heavy queries or vacuums during the show (17:00–22:00), and consider `sudo systemctl disable postgresql` for the season if it isn't needed then.
* **Don't expose it.** It listens on localhost only by default; leave it that way and use an SSH tunnel from the laptop (`ssh -L 5432:localhost:5432 fpp@192.168.1.24`). If it must listen on the LAN, allow only the laptop's address in `pg_hba.conf` with `scram-sha-256`, and never forward port 5432 on the router.
* **Spare card.** The cloned spare card (see the setup page) contains the database as of the clone. Re-clone after changes you care about, or restore from a dump.

## Rebuilding the card

1. Download `FPP-v10.5-Pi64.img.zip` (or the newest `-Pi64.img.zip`) from the [FPP releases](https://github.com/FalconChristmas/fpp/releases) and check its sha256 against the one GitHub lists.
2. Write it with Raspberry Pi Imager ("Use custom", no OS customisation) or balenaEtcher, or from the Mac's terminal:

   ```
   diskutil list external              # find the card: check its name AND size
   diskutil unmountDisk /dev/diskN
   unzip -p FPP-v10.5-Pi64.img.zip | sudo dd of=/dev/rdiskN bs=4m
   diskutil eject /dev/diskN
   ```

   `dd` overwrites whatever disk it is given: get N right.
3. Boot, then follow the setup page from "Pi settings" on, and restore the FPP backup (Status/Control → Backups) if you made one.
