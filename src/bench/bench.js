// The bench test page (bench.html): what arrived, how one Baldrick 8 and one
// power supply are wired on the table, what we learned bringing the first
// controller up on 19 Dec 2026, and the five rounds that test every string.
// The long-form notes are docs/baldrick.md; keep the two in step.

export const LISTING = 'https://nl.aliexpress.com/item/32968306780.html';
export const LOG_FILE = '/outputs/bench/bench-test-log.csv';

// The AliExpress order as it came out of the bags, with the tape labels the log uses.
export const BAGS = [
  { bag: '50ct × 10PCS (three bags)', strings: 30, pixels: 1500, labels: 'S01–S30' },
  { bag: '50ct × 4PCS', strings: 4, pixels: 200, labels: 'S31–S34' },
  { bag: '100ct × 5PCS', strings: 5, pixels: 500, labels: 'L01–L05' },
  { bag: '100ct × 4PCS', strings: 4, pixels: 400, labels: 'L06–L09' },
];

// Facts about the strings that took a while to pin down.
export const STRING_FACTS = [
  {
    term: 'Pixels',
    html: '12 V <b>regulated WS2811</b> 12 mm bullets, 10 cm apart, black 18 AWG wire, xConnect plugs at both ends. Standard 800 kHz: the Baldrick needs no special setting.',
  },
  {
    term: 'Data direction',
    html: "From the <b>male plug to the female plug</b>. The male end goes to the controller lead; the next string's male end goes into this string's female end. The moulded arrows on the plugs are alignment marks, not data direction.",
  },
  {
    term: 'Wire colours',
    html: "On the seller's pigtails: <b>brown +12 V, yellow data, blue ground</b>. On the Baldrick's Phoenix plug that is + · D · G.",
  },
  { term: 'Colour order', html: '<b>RGB</b>, confirmed on the bench: the red test showed red.' },
  { term: 'Spare end', html: "A string's far end can stay unplugged. Keep its contacts off metal: they carry 12 V." },
];

// What has been tested so far, newest last. Keep in step with docs/baldrick.md.
export const RESULTS = [
  {
    date: '19 Dec',
    title: 'First controller up',
    html: 'The facade Baldrick on <code>192.168.1.201</code>, firmware 3.8.17, lit the first strings: data runs male to female, and the colour order is <b>RGB</b>.',
  },
  {
    date: '20 Dec',
    title: 'Pi to controller',
    html: 'The Pi 4 drove the facade Baldrick over DDP with <code>show.fseq</code> laid out in port order. Red, green and blue cycled on the peace sign, then the letters, then the circles, each on its own; the board took 300 packets and dropped none.',
  },
  {
    date: '22 Dec',
    title: 'Twelve mini trees in a chain',
    html: "All 12 trees, 600 pixels on one port, lit with power injected every 3 trees (about every 150 pixels, at trees 4, 7 and 10). Without injection the far trees dimmed at full white. A few trees were strung in reverse; each plays as one unit, so it doesn't show. The show runs at 100% brightness, with 70% as the fallback if it glares or the supplies run warm.",
  },
  {
    date: 'Still to do',
    title: 'The other strings',
    html: "The five rounds below weren't run string by string: the strings are tested as each prop is built, and the test log fills in then. The garden Baldrick still needs its <code>.202</code> address.",
  },
];

// The controller as it was set up on the bench. No MAC addresses: the repo is public.
export const BOARD = [
  {
    term: 'Board',
    html: 'ProPixeler Baldrick 8 v1.1, firmware <b>v3.8.17</b> (updated over the air from v3.1, settings kept)',
  },
  { term: 'Facade controller', html: '<code>192.168.1.201</code>, static on the board and reserved in the router' },
  { term: 'Garden controller', html: '<code>192.168.1.202</code>, set the same way on the second board' },
  {
    term: 'New board',
    html: "Starts on DHCP as <code>http://baldrickboard.local</code>. The router's DHCP pool covers the whole range, so reserve the address in the router as well as setting it on the board.",
  },
  {
    term: 'Power inputs',
    html: 'The <b>left</b> input feeds ports 1–4, the <b>right</b> input ports 5–8. With only the left one wired, ports 5–8 stay dead.',
  },
  {
    term: 'Ports',
    html: '3-pin Phoenix plugs ordered <b>G · D · +</b>, each with its own 7.5 A fuse and a green LED that lights when the port has power. On the v1.1 board ports 1 and 3 are the small sockets in the inner row.',
  },
  {
    term: 'Port settings',
    html: 'One model per port: WS2811, the pixel count, colour order RGB, brightness 100%, gamma 1.0. The show file has its own gamma and brightness built in.',
  },
  {
    term: 'String power',
    html: 'A 50- or 100-pixel string gets its 12 V through the port plug: no separate wire from the supply.',
  },
];

// Wiring the bench, in the order it is done. Keep the plug out until the check step.
export const WIRING = [
  {
    title: 'Mains side',
    html: 'Set the input switch on the side of the LRS-350-12 to <b>230 V</b>. Power lead into the screw terminals with a ferrule on every core: brown to L, blue to N, green/yellow to ⏚. Always connect the earth, the case is metal. Close the terminal cover.',
  },
  {
    title: '12 V side',
    html: "Red 4 mm² from the first +V to fuse F1, and from F1 to the Baldrick's left input +. Red from the second +V to F2, and from F2 to the right input +. Black from one −V to the left input −, and from another −V to the right input −. Go by the + and − printed on the board.",
  },
  {
    title: 'Check the voltage',
    html: "Before the Baldrick's plugs go in: plug the lead into the strip behind the RCD, press the RCD's test button, reset it, and measure +V to −V. Turn the V.ADJ screw to 12.0–12.3 V. Unplug, then fit the Baldrick's power plugs.",
  },
  {
    title: 'Test leads',
    html: "Eight pigtail halves that mate with a string's male input plug, one per port: ground to G, data to D, + to +. Tape-label them T1–T8; they become the facade box's port leads afterwards.",
  },
  {
    title: 'Network',
    html: 'Patch cable from the Baldrick to the switch, where the Pi 4 already is. Open <code>http://baldrickboard.local</code>, update the firmware, set the static IP, and reserve it in the router.',
  },
];

// Each round: chains in data order, port by port. S01–S08 pass first and then
// ride at the end of the chains so every string's output plug is checked too.
export const ROUNDS = [
  { round: 1, port: '1–8', chain: 'S01 to S08, one per port', pixels: '50 each' },
  ...Array.from({ length: 8 }, (_, i) => ({
    round: 2,
    port: String(i + 1),
    chain: `L0${i + 1} → S${String(9 + i).padStart(2, '0')} → S0${i + 1}`,
    pixels: 200,
  })),
  ...Array.from({ length: 8 }, (_, i) => ({
    round: 3,
    port: String(i + 1),
    chain: `S${17 + 2 * i} → S${18 + 2 * i} → S0${i + 1}`,
    pixels: 150,
  })),
  { round: 4, port: '1', chain: 'L09 → S33 → S01', pixels: 200 },
  { round: 4, port: '2', chain: 'S34 → S02', pixels: 100 },
  { round: 5, port: '1', chain: 'S01 → S02 → … → S08 → L01', pixels: 500 },
];

export const EACH_ROUND = [
  'Uncoil the strings loosely on the floor, away from the power supply, so you can see every bullet.',
  'Set each port\'s pixel count to at least its chain, then Test Mode on all ports with the target on "configured".',
  "Show red, then green, then blue at 50%, then white at 25%. Full white on a long chain draws more than a port's 7.5 A fuse allows.",
  'Check every pixel lights in the right colour. While lit, wiggle every plug and the first and last 30 cm of wire.',
  'Fill in the test log. A string with a dark, flickering or wrong-coloured pixel, or a chain that stops partway, gets red tape and goes aside: the fault is in the last lit pixel or the first dark one.',
  "To swap a port's strings, pull that port's fuse, swap, and push it back. The board keeps running, so test mode stays on.",
];

// When a string stays dark: quickest checks first.
export const CHECKS = [
  {
    title: 'Test target',
    html: 'Is Test Mode\'s target set to <b>"configured"</b>? With an empty target the board sends black. Pixels that flash at power-up and then go dark are the giveaway.',
  },
  {
    title: 'Port LED',
    html: "Green LED next to the port's fuse on: the fuse is fine and the port has power. Off: check the fuse, and that the input for that bank of ports is wired.",
  },
  { title: '12 V at the port', html: "Meter on the port's + and G with the string plugged in: about 12 V." },
  {
    title: 'Direction',
    html: "The string's <b>male</b> plug goes to the controller lead. Data doesn't pass backwards through a pixel.",
  },
  {
    title: 'Continuity',
    html: 'Power off, a plug on both ends of the string: G to G beeps, + to + beeps, <b>D to D must not beep</b>. If D beeps to a far-end pin, data is swapped with a power wire.',
  },
  {
    title: 'Not a check',
    html: 'A DC meter on D to G only shows the average, so near 0 V says nothing about whether data is flowing.',
  },
];
