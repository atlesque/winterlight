import { estimate, ALL, GROUP_LIST, ZONES, DEFAULTS, INDOOR } from '../costs/estimate.js';
import { PRICES as P, CHECKED } from '../costs/catalog.js';
import { HOUSE, PROP_LAYOUT as L } from '../house.js';
import { OWN_CHANNELS, LOOP, TREE_STRAND } from '../props.js';
import { GUYS, CLAMP_TOP } from '../print/guys.js';
import { MEASUREMENTS } from '../measures/measures.js';
import { PARTS as PRINT_PARTS, BRICK, BRICKS, PARASOL, STRAND_CM } from '../print/parts.js';
import PRINT_MANIFEST from '../../outputs/print/manifest.json' with { type: 'json' };
import { CONTROLLERS } from '../software/plan.js';
import { CORO_TEMPLATES, CORO_PROPS } from '../coro.js';
import { EYES, S_HOOKS, LETTER_LATHS, LATH, CIRCLE_WIRES, CIRCLE_EYE } from '../hooks.js';
// The 3D prints page (print.html): how many parts, how much PETG, and a link to a prop's section.
const PRINT_COUNT = PRINT_PARTS.reduce((s, p) => s + p.qty, 0),
  PRINT_GRAMS = PRINT_PARTS.reduce((s, p) => s + p.qty * (PRINT_MANIFEST[p.id]?.grams ?? 0), 0);
const PRINT_LINK = id => ({ href: `/print.html#${id}`, label: '3D prints' });
// The coro templates made by tools/templates/make.mjs (outputs/templates/), and the
// cutting page (cutting.html) that explains them.
export const TEMPLATES = CORO_TEMPLATES;
const CUT_LINK = id => ({ href: `/cutting.html${id ? `#${id}` : ''}`, label: 'Cutting guide' });
const coro = kind => CORO_PROPS.find(p => p.kind === kind);

// The build runbook (runbook.html): chapters of to-dos from buying the parts
// to the first test run. Quantities come from the cost model for the full show
// (src/costs/estimate.js), so the shopping list follows any change there.
// Prices are euro incl. VAT; each purchase has a default expense (private or
// business) that the page lets you switch.
export const SHOW_DATE = '2026-12-31';
export { CHECKED };
const WAVE1 = '2026-11-06',
  WAVE2 = '2026-11-13',
  ORDERED = '2026-11-06';
// The GAMMA click and collect order for Brugge-Sint-Pieters, placed 23 Dec and
// collected the same day; the Rupelblocks and the handsaw went through the till.
const GAMMA_ORDERED = '2026-12-23',
  GAMMA_TIP =
    'Ordered 23 Dec in the GAMMA click and collect order for Brugge-Sint-Pieters (33 items, €237.17) and collected.';

const FULL = estimate(ALL, DEFAULTS);
const lines = [...FULL.groups.flatMap(g => [...g.props.flatMap(p => p.lines), ...g.extras]), ...FULL.infra];
const modelQty = item => lines.filter(l => l.item === item).reduce((s, l) => s + l.qty, 0);
// The facade's share of a part: the garden's stakes are printed (src/print/parts.js).
const FACADE = new Set(GROUP_LIST.filter(x => x.zone === 'facade').map(x => x.id));
const g0 = id => FULL.groups.find(g => g.id === id).count;
const zones = Object.values(FULL.zones),
  zoneSum = k => zones.reduce((s, z) => s + z[k], 0);
const group = id => FULL.groups.find(g => g.id === id);

// Shops, with a rough delivery time in days from ordering to the door.
export const SHOPS = {
  ledshows: {
    name: 'LEDshows.nl',
    days: [5, 10],
    tip: 'Controllers, mounting strip and X-con splitters in one basket. LEDshows sells to private buyers only, and its pixels were sold out in November.',
  },
  pixelimperium: {
    name: 'Pixel-Imperium',
    days: [3, 7],
    tip: 'Ships from Germany; Belgian VAT is charged in the basket. Same stock as Xmas-Land.',
  },
  aliexpress: {
    name: 'AliExpress',
    days: [9, 16],
    tip: 'Under €150, VAT is paid at checkout and nothing is due on delivery. Above that, AliExpress can add the import charges at checkout too, as on the 21 Nov pixel order.',
  },
  local: { name: 'Local DIY store', days: [0, 1] },
  bambu: {
    name: 'Bambu Lab store',
    days: [3, 7],
    tip: 'Bought as a business. 6 rolls get 35% off in the Black Friday bulk deal.',
  },
  kunststofshop: {
    name: 'kunststofshop.nl',
    days: [5, 8],
    tip: 'Sheets ship in 3 to 5 working days; shipping to Belgium shows at checkout.',
  },
  audiophonics: { name: 'Audiophonics', days: [4, 7] },
  propixeler: { name: 'ProPixeler', days: [3, 7] },
  bol: { name: 'bol.com', days: [1, 3] },
  zelektro: { name: 'Zelektro.be', days: [1, 3], tip: 'Belgian electrical webshop; free shipping from €100.' },
  conrad: {
    name: 'Conrad.be',
    days: [2, 4],
    tip: 'Sells to businesses: pick the business option at checkout. Free shipping from €100 excluding VAT.',
  },
  elektramat: {
    name: 'Elektramat',
    days: [1, 3],
    tip: 'Electrical wholesaler; check shipping to Belgium at checkout.',
  },
  kiwi: {
    name: 'Kiwi Electronics',
    days: [2, 4],
    tip: 'Raspberry Pi reseller in the Netherlands; free PostNL shipping on this order.',
  },
  amazon: {
    name: 'Amazon.com.be',
    days: [2, 4],
    tip: "Prime delivery; both 26 Dec orders (the 25 items, and the circles' wire kit with the bolt cutter) are due Tuesday 29 Dec.",
  },
  thomann: {
    name: 'Thomann',
    days: [3, 6],
    tip: 'Ships from Germany; enter the VAT number at checkout to buy VAT-free. 25 and 26 Dec are holidays there.',
  },
};
// The 6 Nov Pixel-Imperium order, fixed: 24 standard and 27 regulated strings.
const STRINGS = Math.ceil((FULL.pixels * (1 + DEFAULTS.spare / 100)) / 50),
  STANDARD_STRINGS = 24,
  REGULATED_STRINGS = 27;
const search = q => `https://www.bol.com/be/nl/s/?searchtext=${encodeURIComponent(q)}`;

// What was bought on 6 Nov, fixed so the shopping list keeps what was paid.
const INJECT_BOUGHT = 40,
  INJECT_CABLE_BOUGHT = 22,
  STRIP_ROLLS_BOUGHT = 2;
// The facade's injection runs, nearest first: the 4 mm² wire bought covers the
// nearest (red and black, so twice the run); the rest get 2 × 4 mm² outdoor cable.
const INJECT = (() => {
  const runs = FULL.groups
    .filter(x => FACADE.has(x.id))
    .flatMap(x => (x.injectRuns || []).map(r => ({ ...r, group: x.id })))
    .sort((a, b) => a.m - b.m);
  const near = [];
  let used = 0;
  for (const r of runs) {
    if (used + 2 * r.m > INJECT_BOUGHT) break;
    near.push(r);
    used += 2 * r.m;
  }
  const far = runs.slice(near.length);
  return { near, nearMetres: used, far, farMetres: Math.ceil(far.reduce((t, r) => t + r.m, 0) * 1.1) };
})();
// Screw eyes into the facade's mortar joints: outline corners and ends plus the middle of long top runs, the letter laths and four per circle (src/hooks.js, shown on the 3D house with Hook positions). The upper strip and eave strip hang on S-hooks over the gutter instead.
const WALL_FIXINGS = EYES.length,
  EYES_BOUGHT = 94;
const LATH_CM = LETTER_LATHS.map(l => Math.round(l.length * 100));
// Everything to buy for the full show. qty is in the shop's own units.
// Ordered from Kiwi Electronics on 14 Nov as a business purchase: €378.11
// excluding VAT, free PostNL shipping. Pi gear for the business as well as the
// show, so it stays out of the show's spend (outside:true); the Pi 4 runs
// Falcon Player (decided 14 Nov).
const KIWI_ORDER = {
    shop: 'kiwi',
    expense: 'business',
    wave: 2,
    ordered: '2026-11-14',
    orderBy: '2026-11-14',
    outside: true,
  },
  KIWI_TIP =
    "Ordered 14 Nov from Kiwi Electronics as a business purchase, €378.11 for the order excluding VAT, free PostNL shipping. Kept out of the show's spend.";
const KIWI_ROWS = [
  {
    id: 'kiwiPi5',
    name: 'Raspberry Pi 5, 8 GB',
    qty: 1,
    unit: '×',
    price: 158.99,
    url: 'https://www.kiwi-electronics.com/nl/',
    tip: `Kiwi KW-3223, €158.99 excl. VAT. ${KIWI_TIP}`,
  },
  {
    id: 'kiwiArgon',
    name: 'Argon One V3 M.2 NVMe case for the Pi 5',
    qty: 1,
    unit: '×',
    price: 43.99,
    url: 'https://www.kiwi-electronics.com/nl/',
    tip: `Kiwi KW-3319, €43.99 excl. VAT. ${KIWI_TIP}`,
  },
  {
    id: 'kiwiPsu27',
    name: 'Raspberry Pi 27 W USB-C power supply (Pi 5)',
    qty: 1,
    unit: '×',
    price: 9.99,
    url: 'https://www.kiwi-electronics.com/nl/',
    tip: `Kiwi KW-3225, €9.99 excl. VAT. ${KIWI_TIP}`,
  },
  {
    id: 'kiwiPi4',
    name: 'Raspberry Pi 4 Model B, 4 GB (runs the show)',
    qty: 1,
    unit: '×',
    price: 89.99,
    url: 'https://www.kiwi-electronics.com/nl/',
    tip: `Kiwi KW-2504, €89.99 excl. VAT. This is the Pi that runs Falcon Player, in the FLIRC case with the USB-C supply. ${KIWI_TIP}`,
  },
  {
    id: 'kiwiFlirc',
    name: 'FLIRC case for the Pi 4 (passive, fanless)',
    qty: 1,
    unit: '×',
    price: 17.49,
    url: 'https://www.kiwi-electronics.com/nl/',
    tip: `Kiwi KW-3088, €17.49 excl. VAT. ${KIWI_TIP}`,
  },
  {
    id: 'kiwiPsu4',
    name: 'Raspberry Pi 4 USB-C power supply (5.1 V 3 A)',
    qty: 1,
    unit: '×',
    price: 6.99,
    url: 'https://www.kiwi-electronics.com/nl/raspberry-pi-4-usb-c-voeding-zwart-eu-4270',
    tip: `Kiwi KW-2505, €6.99 excl. VAT. ${KIWI_TIP}`,
  },
  {
    id: 'kiwiPsuMicro',
    name: 'Raspberry Pi 5.1 V 2.5 A micro-USB power supply (Pi 2 Model B)',
    qty: 1,
    unit: '×',
    price: 6.99,
    url: 'https://www.kiwi-electronics.com/nl/',
    tip: `Kiwi KW-2850, €6.99 excl. VAT. For the spare Pi 2 Model B. ${KIWI_TIP}`,
  },
  {
    id: 'kiwiSd',
    name: 'Silicon Power Superior A2 64 GB microSD card with adapter',
    qty: 2,
    unit: '×',
    price: 21.84,
    url: 'https://www.kiwi-electronics.com/nl/',
    tip: `Kiwi SP064GBSTXDA2V20SP, €21.84 each excl. VAT. One for the show Pi, one as its cloned backup. ${KIWI_TIP}`,
  },
].map(r => ({ ...r, ...KIWI_ORDER }));
// The Amazon.com.be order placed 26 Dec: 25 items, €383.94, less an €11.39
// promotion, so €372.55 paid; free delivery, Tue 29 Dec. The facade box, the Pi
// box and the gland set are in it too, in their own rows. It also brings what the
// Gamma row for spade connectors, M3 screws and the tree's hose clamp was for.
const AMAZON_ORDER = { shop: 'amazon', expense: 'private', wave: 2, orderBy: '2026-12-26', ordered: '2026-12-26' },
  AMAZON_TIP =
    'Ordered 26 Dec in the Amazon.com.be order, paid privately: €372.55 for 25 items after an €11.39 promotion, free delivery, Tue 29 Dec.';
const amazon = asin => `https://www.amazon.com.be/dp/${asin}`;
const AMAZON_ROWS = [
  {
    id: 'amzSpadeBlue',
    name: 'Insulated 6.3 mm female spade connectors, blue (1.5–2.5 mm²), 100',
    qty: 1,
    unit: 'pack',
    price: 9.89,
    url: amazon('B07BQQKSRN'),
    tip: "Heschen, fully insulated. For the powerCON inlet's L, N and earth tabs: 3 per inlet. Replaces the Gamma spade connectors.",
  },
  {
    id: 'amzSpadeRed',
    name: 'Insulated 6.3 mm female spade connectors, red (0.5–1.5 mm²), 100',
    qty: 1,
    unit: 'pack',
    price: 9.69,
    url: amazon('B07C924N5R'),
    tip: 'Heschen, fully insulated.',
  },
  {
    id: 'amzSpadeYellow',
    name: 'Insulated 6.3 mm female spade connectors, yellow (4–6 mm²), 100',
    qty: 1,
    unit: 'pack',
    price: 11.79,
    url: amazon('B07BRYJLXS'),
    tip: 'Heschen, fully insulated.',
  },
  {
    id: 'amzCrimpKit',
    name: 'Crimp terminal kit, 280 pieces: male and female flat terminals 2.8, 4.8 and 6.3 mm',
    qty: 1,
    unit: 'kit',
    price: 10.99,
    url: amazon('B0B4H54KPS'),
    tip: '15 kinds, from Feggizuli.',
  },
  {
    id: 'amzCableLugs',
    name: 'Crimp connector assortment, 480 pieces',
    qty: 1,
    unit: 'kit',
    price: 15.59,
    url: amazon('B0D4VD3V3Y'),
    tip: 'Carehabi.',
  },
  {
    id: 'amzRingLugs',
    name: 'Ring cable lugs, 180 pieces, 0.5–6 mm², M4 to M8',
    qty: 1,
    unit: 'kit',
    price: 7.99,
    url: amazon('B0C33D5FM8'),
    tip: 'Hanibos, tinned copper, 12 sizes.',
  },
  {
    id: 'amzScrewsSteel',
    name: 'Countersunk M3 to M6 screws with nuts and washers, 1080 pieces',
    qty: 1,
    unit: 'kit',
    price: 15.98,
    url: amazon('B0DCC9CJQ3'),
    tip: 'Has the M3 screws and nuts the powerCON inlet needs: 2 per inlet. Replaces the Gamma M3 screws.',
  },
  {
    id: 'amzScrewsBlack',
    name: 'Black countersunk M3 to M6 screws with nuts and washers, 1064 pieces',
    qty: 1,
    unit: 'kit',
    price: 11.99,
    url: amazon('B0DQ16QCRW'),
    tip: 'Hex socket.',
  },
  {
    id: 'amzBrassStandoffs',
    name: 'M2.5 brass standoffs, screws and nuts, 503 pieces',
    qty: 1,
    unit: 'kit',
    price: 13.99,
    url: amazon('B0F4N3N25C'),
    tip: 'With male-female and female-female spacers.',
  },
  {
    id: 'amzNylonStandoffs',
    name: 'M2.5 black nylon standoffs, screws and nuts, 400 pieces',
    qty: 1,
    unit: 'kit',
    price: 8.99,
    url: amazon('B0GTKH52SW'),
    tip: "Nylon, so they don't conduct.",
  },
  {
    id: 'amzVesaScrews',
    name: 'M4 to M8 screws with spacers (VESA set)',
    qty: 1,
    unit: 'set',
    price: 9.99,
    url: amazon('B0FZ9NWHVX'),
    tip: 'PUTORSEN.',
  },
  {
    id: 'amzHoseClamps',
    name: 'Stainless hose clamps, 32–50 mm, 10',
    qty: 1,
    unit: 'pack',
    price: 8.29,
    url: amazon('B0CKF68SMW'),
    tip: "One goes round the tree's pole at 2.39 m: the guy line hitches sit on it and the crown hub rests on them. Replaces the Gamma hose clamp.",
  },
  {
    id: 'amzGroundAnchors',
    name: 'Steel screw-in ground anchors, 18 inch',
    qty: 1,
    unit: 'set',
    price: 35.99,
    url: amazon('B0DG7V2HSZ'),
    tip: "Spiral anchors of the kind that weren't in stock near Bruges on 23 Dec, when the guy lines got hardwood stakes.",
  },
  {
    id: 'amzRope',
    name: '4 mm black nylon rope, 100 m',
    qty: 1,
    unit: 'roll',
    price: 17.19,
    url: amazon('B0DKP8HQCV'),
    tip: 'Romon, 9 strand.',
  },
  {
    id: 'amzScrewHooks',
    name: 'Stainless screw hooks with safety catch and plugs, 20',
    qty: 1,
    unit: 'pack',
    price: 7.99,
    url: amazon('B0FY1HW7RY'),
    tip: 'Peygre.',
  },
  {
    id: 'amzLightHooks',
    name: 'Self-adhesive transparent hooks for outdoor string lights',
    qty: 1,
    unit: 'pack',
    price: 11.99,
    url: amazon('B0HB4G6954'),
    tip: 'Waterproof.',
  },
  {
    id: 'amzTieMounts',
    name: 'Self-adhesive cable tie mounts, 20 × 20 mm, 100',
    qty: 1,
    unit: 'pack',
    price: 5.99,
    url: amazon('B0BGSGM1W3'),
    tip: 'Black.',
  },
  {
    id: 'amzTape',
    name: 'Self-adhesive hook and loop tape, 10 m × 2 cm',
    qty: 1,
    unit: 'roll',
    price: 9.99,
    url: amazon('B0DHD7QZ53'),
    tip: "For sticking the FLIRC case and the switch to the Pi box's plate.",
  },
  {
    id: 'amzSealant',
    name: 'Rubson FT 101 white sealant, 280 ml',
    qty: 1,
    unit: '×',
    price: 7.67,
    url: amazon('B00ENINLCO'),
    tip: 'Solvent-free polymer sealant for indoors and out.',
  },
  {
    id: 'amzPatchCables',
    name: 'Short network cables, 0.5 m Cat7, 5',
    qty: 1,
    unit: 'pack',
    price: 12.74,
    url: amazon('B06XCXNB59'),
    tip: 'deleyCON, black.',
  },
  {
    id: 'amzDrillStand',
    name: 'wolfcraft Tecmobil 4522000 drill stand',
    qty: 1,
    unit: '×',
    price: 30.45,
    url: amazon('B0001P19PO'),
    tip: 'Swivelling two-column guide with a depth stop.',
  },
  {
    id: 'amzDrywallSaw',
    name: 'wolfcraft drywall saw 4033000',
    qty: 1,
    unit: '×',
    price: 7.99,
    url: amazon('B001CC1PTA'),
    tip: 'Pointed blade for plunge cuts.',
  },
  {
    id: 'amzPromotion',
    name: 'Amazon promotion on the 26 Dec order',
    qty: 1,
    unit: '×',
    price: -11.39,
    discount: true,
    url: 'https://www.amazon.com.be/gp/css/order-history',
    tip: 'Taken off the order total at checkout.',
  },
].map(r => ({ ...r, ...AMAZON_ORDER, tip: `${r.tip} ${AMAZON_TIP}` }));
const ROWS = [
  // Wave 1: parts with the longest delivery or needed first on the bench.
  // Pixel-Imperium had 24 standard strings; the regulated strings make up the rest.
  {
    id: 'pixels',
    outside: true,
    name: '12 V WS2811 bullet pixels, strings of 50',
    qty: STANDARD_STRINGS,
    unit: 'strings',
    price: P.pixels50.price,
    url: P.pixels50.url,
    shop: 'pixelimperium',
    expense: 'private',
    wave: 1,
    pixelsEach: 50,
    tip: `${FULL.pixels.toLocaleString('en')} pixels in the props plus ${DEFAULTS.spare}% spare make ${STRINGS} strings of 50. Only ${STANDARD_STRINGS} standard strings were in stock, so ${REGULATED_STRINGS} regulated ones made up the 6 Nov order. Ordered 6 Nov with the regulated strings: €820.47 including shipping. Replaced on 21 Nov by the AliExpress Express order; these go to another project when they come.`,
  },
  {
    id: 'pixelsRegulated',
    outside: true,
    name: 'Regulated 12 V WS2811 bullet pixels, strings of 50',
    qty: REGULATED_STRINGS,
    unit: 'strings',
    price: P.pixels50reg.price,
    url: P.pixels50reg.url,
    shop: 'pixelimperium',
    expense: 'private',
    wave: 1,
    pixelsEach: 50,
    tip: 'The same pixels with a constant-current driver, so they stay evenly bright along a run. Same xConnect plugs and 10 cm pitch. Ordered 6 Nov with the standard strings. Replaced on 21 Nov by the AliExpress Express order; these go to another project when they come.',
  },
  {
    id: 'pixelShipping',
    outside: true,
    name: 'Pixel-Imperium shipping to Belgium',
    qty: 1,
    unit: '×',
    price: 64.05,
    url: P.pixels50.url,
    shop: 'pixelimperium',
    expense: 'private',
    wave: 1,
    shipping: true,
    tip: "Paid with the pixel order on 6 Nov: €820.47 in all for 24 standard and 27 regulated strings plus shipping. Delivery in 3 to 7 days. Still missing on 21 Nov, so the show's pixels were reordered from AliExpress; this order stays open for another project.",
  },
  // 21 Nov: the Pixel-Imperium parcel was still missing, so the show's pixels were reordered from Ray Wu's AliExpress store by Express. The Pixel-Imperium strings go to another project when they come.
  {
    id: 'pixelsAli50',
    name: 'Regulated 12 V WS2811 bullet pixels, strings of 50 (Ray Wu)',
    qty: 34,
    unit: 'strings',
    price: 10.09,
    url: 'https://www.aliexpress.com/item/32968306780.html',
    shop: 'aliexpress',
    expense: 'private',
    wave: 2,
    delivery: 'pixels',
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    pixelsEach: 50,
    tip: '12 mm bullets, 10 cm pitch, black 18 AWG wire, IP68, 0.2 m xConnect leads at both ends: a drop-in for the Pixel-Imperium strings. Only 34 were in stock, so 100-pixel strings make up the rest. Ordered and paid 21 Nov with Express shipping. Arrived 18 Dec, well after the 28 Nov to 2 Dec window.',
  },
  {
    id: 'pixelsAli100',
    name: 'Regulated 12 V WS2811 bullet pixels, strings of 100 (Ray Wu)',
    qty: 9,
    unit: 'strings',
    price: 17.89,
    url: 'https://www.aliexpress.com/item/1005009115560418.html',
    shop: 'aliexpress',
    expense: 'private',
    wave: 2,
    delivery: 'pixels',
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    pixelsEach: 100,
    tip: `Same pixels and plugs, but each string is two 50-pixel runs in one piece (with the 34 strings of 50 that makes ${34 * 50 + 9 * 100} pixels for the props' ${FULL.pixels.toLocaleString('en')}, so ${34 * 50 + 9 * 100 - FULL.pixels} spare). Use one for two props side by side; otherwise cut it after pixel 50 and fit a pigtail pair: the male plug on each half's input end, the female socket on its output end. Ordered and paid 21 Nov with Express shipping. Arrived 18 Dec.`,
  },
  {
    id: 'pixelShippingAli',
    name: 'AliExpress Express shipping and import charges for the pixels',
    qty: 1,
    unit: '×',
    price: 380.31,
    url: 'https://www.aliexpress.com/item/32968306780.html',
    shop: 'aliexpress',
    expense: 'private',
    wave: 2,
    delivery: 'pixels',
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    shipping: true,
    tip: 'Express €135.38 for the 100-pixel strings and €219.30 for the 50-pixel strings, plus €25.63 import charges paid at checkout, so nothing is due on delivery. €884.38 in all, paid 21 Nov.',
  },
  {
    id: 'controller',
    name: 'Baldrick 8 pixel controller',
    qty: zoneSum('controllers'),
    unit: '×',
    price: P.controller.price,
    url: P.controller.url,
    shop: 'ledshows',
    expense: 'private',
    wave: 1,
    tip: "One for the facade box, one for the garden box. Private: LEDshows doesn't sell to businesses. Ordered 6 Nov with the rest of the LEDshows basket: €391 in all.",
  },
  {
    id: 'ledshowsShipping',
    name: 'LEDshows shipping to Belgium',
    qty: 1,
    unit: '×',
    price: 9,
    url: P.controller.url,
    shop: 'ledshows',
    expense: 'private',
    wave: 1,
    tip: 'Paid with the LEDshows basket on 6 Nov: €391 in all for the controllers, T-splitters, wire, mounting strip, cable ties and sound card.',
  },
  {
    id: 'pigtail',
    name: 'xConnect pigtail pairs, 50 cm, packs of 10',
    qty: Math.ceil(modelQty('pigtail') / 10),
    unit: 'packs',
    price: Math.round(P.pigtail.price * 10 * 100) / 100,
    url: P.pigtail.url,
    shop: 'aliexpress',
    expense: 'private',
    wave: 1,
    tip: `One pair per prop, ${modelQty('pigtail')} in all. LEDshows and Pixel-Imperium had none in stock. Ordered 6 Nov with the extension cables, €407.46 for both. AliExpress split the order: these came on their own from Shenzhen Rita Lighting (order 3077377684163921, €106.80) and arrived on 16 Nov.`,
  },
  {
    id: 'tSplitter',
    name: 'X-con T-splitters for power injection',
    qty: 10,
    unit: '×',
    price: P.tSplitter.price,
    url: P.tSplitter.url,
    shop: 'ledshows',
    expense: 'private',
    wave: 1,
    tip: `One every ${150} pixels along a run. Ordered 6 Nov in the LEDshows basket: 10.${modelQty('tSplitter') > 10 ? ` The taller tree's longer strands add a third injection, so the plan now wants ${modelQty('tSplitter')}.` : ''}`,
  },
  {
    id: 'cable',
    name: 'xConnect 18 AWG extension cables, packs of 10 (1, 2, 3, 4 and 10 m)',
    qty: 8,
    unit: 'packs',
    price: 38.34,
    url: 'https://www.aliexpress.com/item/1005007011365275.html',
    shop: 'aliexpress',
    expense: 'private',
    wave: 1,
    delivery: 'cables',
    tip: 'Ordered 6 Nov from Ray Wu: 3 × 1 m, 2 × 2 m, 1 × 3 m, 1 × 4 m, 1 × 10 m packs for the 56 hops from the garage (the three longest runs join 10 m and 2 m). €407.46 paid together with the pigtails. AliExpress split the order, so they ship on their own: €300.66 of the €407.46, still in transit on 16 Nov with a delivery window of 16 to 22 Nov. Checked 13 Nov against the wiring plan: with the garden box outdoors these 80 cables cover all 61 hops and garden injections (21 of 1 m, 14 of 2 m, 20 of 3 to 4 m, 5 of 5 to 7 m), with five 10 m cables spare, so no more are needed.',
  },
  {
    id: 'injectWire',
    name: '4 mm² installation wire, red and black',
    qty: INJECT_BOUGHT,
    unit: 'm',
    price: P.injectWire.price,
    url: P.injectWire.url,
    shop: 'ledshows',
    expense: 'private',
    wave: 1,
    tip: `Ordered 6 Nov in the LEDshows basket. Single-core, so it is kept to the facade, clipped along the wall: it covers the ${INJECT.near.length} nearest facade injection runs (${INJECT.near.map(r => r.prop).join(', ')}), ${INJECT.nearMetres} m as red and black. The rest is indoors, from the fuses to the hole.`,
  },
  {
    id: 'mountStrip',
    name: 'Pixel mounting strip, 50 m roll',
    qty: STRIP_ROLLS_BOUGHT,
    unit: 'rolls',
    price: P.mountStrip.price * 50,
    url: P.mountStrip.url,
    shop: 'ledshows',
    expense: 'private',
    wave: 1,
    tip: 'Ordered 6 Nov in the LEDshows basket, before the mini-tree spokes were counted; one more roll is below.',
  },
  {
    id: 'zipTies',
    name: 'Cable ties, 100 pieces',
    qty: Math.ceil(modelQty('zipTies')),
    unit: 'packs',
    price: P.zipTies.price,
    url: P.zipTies.url,
    shop: 'ledshows',
    expense: 'private',
    wave: 1,
    tip: 'Ordered 6 Nov in the LEDshows basket.',
  },
  {
    id: 'psu',
    name: 'Mean Well LRS-350-12 power supply',
    qty: zoneSum('psus'),
    unit: '×',
    price: 140.96 / 4,
    url: P.psu.url,
    shop: 'audiophonics',
    expense: 'business',
    wave: 1,
    tip: 'Two per box, each at no more than 80% load. Ordered 6 Nov as a business purchase, order 597051: four at €33.25, €140.96 with shipping, excluding VAT. All four arrived on 13 Nov.',
  },
  {
    id: 'letters',
    name: 'ProPixeler coro letters, 30 cm',
    qty: g0('letters'),
    unit: '×',
    price: P.letter30.price,
    url: P.letter30.url,
    shop: 'propixeler',
    expense: 'private',
    wave: 1,
    tip: 'H, A, P, P, Y, H, O, L, I, D, A, Y, S. Bare coro, pre-drilled for pixels; ask them to confirm the holes take 12 mm bullets. Ordered 6 Nov: €103 with shipping.',
  },
  {
    id: 'letterShipping',
    name: 'ProPixeler shipping to Belgium',
    qty: 1,
    unit: '×',
    price: 12,
    url: P.letter30.url,
    shop: 'propixeler',
    expense: 'private',
    wave: 1,
    tip: 'Paid with the letters on 6 Nov: €103 in all.',
  },
  {
    id: 'coro',
    name: 'Coro sheet 140 × 100 cm, 3 mm, blank white',
    qty: 5,
    unit: 'sheets',
    price: 12.5,
    url: 'https://kunststofshop.nl/polypropeen/polypropeen-kanaalplaten/semi-transparant-wit-of-zwart/polypropeen-kanaalplaat-wit-1400x1000x3mm/a-3753-20000050',
    shop: 'kunststofshop',
    expense: 'private',
    wave: 1,
    tip: `${Math.ceil(modelQty('coro'))} m² for the circles, peace sign, candy canes and tree star, plus 40% for offcuts. No piece is bigger than about 65 × 65 cm. Nested, two sheets cover that; three more are spare for miscuts and next year, since shipping is a flat €49.95. Ordered 6 Nov: €112.45 with shipping.`,
  },
  {
    id: 'coroShipping',
    name: 'Kunststofshop.nl shipping to Belgium (oversized parcel)',
    qty: 1,
    unit: '×',
    price: 49.95,
    url: 'https://kunststofshop.nl/polypropeen/polypropeen-kanaalplaten/semi-transparant-wit-of-zwart/polypropeen-kanaalplaat-wit-1400x1000x3mm/a-3753-20000050',
    shop: 'kunststofshop',
    expense: 'private',
    wave: 1,
    tip: 'Paid with the five coro sheets on 6 Nov.',
  },
  {
    id: 'gelbox',
    name: 'WAGO Gelbox 207-1332 (IPX8, takes 221 Wagos), pack of 4',
    qty: 1,
    unit: 'pack',
    price: 16.5,
    url: search('wago gelbox 207-1332'),
    shop: 'bol',
    expense: 'private',
    wave: 1,
    returned: '2026-11-10',
    tip: 'Waterproofs the Wago joint between each T-splitter pigtail and the 4 mm² run. Bol caps it at one pack, so the other six come from Elektramat. Ordered 6 Nov in the €61.94 bol.com order. Only one of the four arrived on 10 Nov, so this part of the order went back to bol.com for a refund; the four are reordered from Elektramat below.',
  },
  {
    id: 'gelboxMore',
    name: 'WAGO Gelbox 207-1332 (IPX8, takes 221 Wagos), plus shipping',
    qty: 6,
    unit: '×',
    price: 33.58 / 6,
    url: 'https://www.elektramat.nl/wago-kabelaftak-gelbox-max-4mm-grijs-207-1332/',
    shop: 'elektramat',
    expense: 'business',
    wave: 1,
    tip: 'The other six of the ten injection joints. Ordered 6 Nov as a business purchase: €33.58 with shipping, excluding VAT.',
  },
  {
    id: 'gelboxReorder',
    name: 'WAGO Gelbox 207-1332, the four bol.com fell short on',
    qty: 4,
    unit: '×',
    price: 23.9 / 4,
    url: 'https://www.elektramat.nl/wago-kabelaftak-gelbox-max-4mm-grijs-207-1332/',
    shop: 'elektramat',
    expense: 'business',
    wave: 1,
    orderBy: '2026-11-10',
    ordered: '2026-11-10',
    delivery: 'reorder',
    tip: "Replaces the bol.com pack that came one short and went back on 10 Nov. Same shop and article as the other six. Ordered 10 Nov as a business purchase: €23.90 for all four. With the garden box outdoors only the facade's five injection joints need a gel box. Arrived 13 Nov, so there are ten in all. Changed 30 Dec: three Wagos don't fit in one gel box, so the mains joint in the garden box and in the facade box each takes two (L and N in one, the earth Wago in a second stacked on top). That uses nine: five facade injection joints and four for the two mains joints, leaving one spare.",
  },
  {
    id: 'cutting',
    name: 'Stanley 1992 trapezoid blades and spray adhesive',
    qty: 1,
    unit: 'set',
    price: 19.9,
    url: search('stanley 1992 trapezium mesjes'),
    shop: 'bol',
    expense: 'private',
    wave: 1,
    tip: 'Five fresh blades for the FatMax utility knife (trapezoid, not snap-off, €4.90), and Bison spray adhesive to hold the paper templates on the sheets (€15). Ordered 6 Nov in the bol.com order.',
  },
  {
    id: 'fittings',
    name: 'Blade fuse holders, 6-way, and fuses, per box',
    qty: zones.length,
    unit: 'sets',
    price: Math.round(((5 * 6.6 + 8.26) / 2) * 100) / 100,
    url: 'https://www.conrad.be/nl/p/eska-sd-6-steekzekeringhouder-auto-platte-zekering-standaard-aantal-polen-6-30-a-1-stuk-s-852176.html',
    more: [
      {
        label: 'fuse set 5–30 A (Conrad 1572249)',
        url: 'https://www.conrad.be/nl/p/tru-components-1572249-standaard-platte-zekering-5-a-7-5-a-10-a-15-a-20-a-25-a-30-a-70-onderdelen-1572249.html',
      },
    ],
    shop: 'conrad',
    expense: 'business',
    wave: 2,
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    tip: 'Five ESKA SD-6 holders for standard blade fuses (Conrad 852176, €6.60 each excluding VAT): two per box for its 5 injection runs and the controller feeds, and one spare. The TRU Components set has 70 fuses from 5 to 30 A (Conrad 1572249, €8.26 excluding VAT). Mount them on the facade box plate and the garden box plate. The Wago terminals are already at hand; more are in the Elektramat cart below. Ordered 21 Nov as a business purchase, Conrad order 2020520319: €139.92 in all, free shipping and no Belgian VAT charged (reverse charge, so it goes on the VAT return). Arrived complete on 25 Nov.',
  },
  {
    id: 'wagoMore',
    name: 'Wago 221-413 three-way terminals, 50',
    qty: 1,
    unit: 'pack',
    price: Math.round(14.34 * 1.21 * 100) / 100,
    url: 'https://www.elektramat.be/wago-steekklem-3-voudig-4mm2-per-50-stuks-221-413/',
    shop: 'elektramat',
    expense: 'business',
    wave: 2,
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    tip: 'Some Wago 221s are already at hand; these are extra, for the 12 V and ground distribution and the mains tails in the garden box. €14.34 excluding VAT. Ordered 21 Nov as a business purchase: €193.81 for the whole Elektramat order, free shipping. Arrived complete on 23 Nov.',
  },
  {
    id: 'psuMains',
    name: 'Mains leads for the power supplies: 4 m of H07RN-F 3G1.5',
    qty: 1,
    unit: 'set',
    price: Math.round(4 * 1.51 * 1.21 * 100) / 100,
    url: 'https://www.elektramat.be/neopreen-kabel-h07rnf-3x1-5-per-meter/',
    shop: 'elektramat',
    expense: 'business',
    wave: 2,
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    tip: 'The LRS-350-12 has screw terminals (L, N and earth) and no lead of its own, so each supply needs a 230 V lead. Make them from 4 m of H07RN-F 3G1.5 rubber cable (Elektramat, €1.51 a metre excluding VAT): two leads of about 1.5 m with a Keraf 16 A rubber pin-earth plug (ordered from Zelektro, see the plug row) for the facade board, plugged into the power strip behind the RCD, and two 0.5 m tails in the garden box, where the 3G2.5 feed ends on three Wago 221s (L, N, earth). Crimp a ferrule on every stranded end (ferrules and crimper are already in the toolbox), always connect the earth (the case is metal), and keep the mains terminals covered before the plug goes in. Changed 26 Dec: the facade box takes one 1.5 m lead into its own pair of gel boxes, with 30 and 40 cm tails to the supplies, as in the garden box, so one Keraf plug is spare and the power strip takes four plugs: the facade box, the garden feed, the Pi and the switch. That uses about 2.2 m of the 3.4 m left after the garden box. Ordered 21 Nov as a business purchase: €193.81 for the whole Elektramat order, free shipping. Arrived complete on 23 Nov.',
  },
  {
    id: 'minitreeFrame',
    name: 'Bambu Lab PETG Basic, black, 1 kg',
    qty: 6,
    unit: '×',
    price: 62.24 / 6,
    url: 'https://eu.store.bambulab.com/products/petg-basic',
    shop: 'bambu',
    expense: 'business',
    wave: 1,
    tip: `For the parts on the 3D prints page: base and top for ${modelQty('minitreeFrame')} mini trees (the six spokes are mounting strip), the tree's crown hub, base ring and star holder, the cane bases and the ground strip's posts and feet, about ${Math.round(PRINT_GRAMS / 100) / 10} kg in all. Ordered 6 Nov as a business purchase: €62.24 for six rolls with spool, excluding VAT, free shipping.`,
  },
  {
    id: 'treeFrame',
    name: '3 m tree pole: 1-inch galvanised steel pipe',
    qty: 1,
    unit: '×',
    price: 39.99,
    url: 'https://www.gamma.be/nl/assortiment/sanivesk-galva-pijp-met-draad-1-m-3-m/p/B299635',
    at: 'Gamma',
    shop: 'local',
    ordered: GAMMA_ORDERED,
    tip: `Sanivesk 1-inch galvanised pipe (GAMMA B299635), 3 m, €39.99 (listed as threaded, but the one collected has plain ends, which is fine). ${GAMMA_TIP} It stays 3 m long: it can't be cut at home, so the star holder sits on the pole top and the crown hub at ${L.tree.height} m, with the strands reaching most of the way up to the star. The caliper read about 34.4 mm across; the pole-gauge test print settled it: 34.2 mm was the tightest ring that still slid on, so the crown hub and star holder are printed with a 34.2 mm hole (both printed 24 Dec).`,
    expense: 'private',
    wave: 2,
  },
  // Wave 2: only needed when hanging and placing.
  {
    id: 'prcd',
    name: 'Plug-in 30 mA RCD adapter (PRCD), 16 A, IP54, pin-earth plug',
    qty: 1,
    unit: '×',
    price: 29.25,
    url: 'https://www.zelektro.be/stopcontact-met-differentieel-30ma-ip54.html',
    shop: 'zelektro',
    expense: 'business',
    wave: 2,
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    tip: "Needed for safety: the garage socket has no working 30 mA RCD (see the RCD step), so the power strip plugs into this, and this into socket S. Brennenstuhl BDI-A 30 IP54, ref. 1290631, is the Belgian/French version. Check the plug has a hole for the earth pin: a Schuko-only plug (side clips, no hole) does not fit a Belgian socket. Zelektro.be has that exact article (EAN 3281852906314) for €29.25; the DIY stores don't list it online. Press its test button before each show night. Ordered 21 Nov as a business purchase with the three rubber plugs: €56.63 with €6.99 shipping. Arrived complete on 24 Nov.",
  },
  {
    id: 'rubberPlugs',
    name: 'Keraf 16 A rubber pin-earth plugs, IP44',
    qty: 3,
    unit: '×',
    price: 6.8,
    url: 'https://www.zelektro.be/stekk-rubb-mann-2p-a-15a.html',
    shop: 'zelektro',
    expense: 'business',
    wave: 2,
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    tip: 'One for the garden feed and two for the power supply leads (Zelektro article 521; Elektramat.be has no ABL plug). Check each grips its cable: the 3G2.5 feed is about 11.4 mm across. Ordered 21 Nov with the PRCD. Arrived complete on 24 Nov.',
  },
  {
    id: 'zelektroShipping',
    name: 'Zelektro shipping, 21 Nov order',
    qty: 1,
    unit: '×',
    price: 6.99,
    url: 'https://www.zelektro.be/stopcontact-met-differentieel-30ma-ip54.html',
    shop: 'zelektro',
    expense: 'business',
    wave: 2,
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    shipping: true,
    tip: "The order stayed under Zelektro's free-shipping threshold.",
  },
  {
    id: 'stake',
    name: `${EYES_BOUGHT} stainless screw eyes (${WALL_FIXINGS} used) with 6 mm nylon plugs, and black cable ties`,
    qty: 1,
    unit: 'set',
    price: Math.round((76.49 + 2 * 3.59) * 100) / 100,
    url: 'https://www.gamma.be/nl/assortiment/gamma-kraagplug-6x36mm-50-stuks/p/B584483',
    at: 'Gamma',
    more: [
      {
        label: 'Sencys stainless screw eyes (Brico), the first pick',
        url: 'https://www.brico.be/nl/ijzerwaren/technische-bevestigingsmaterialen/duimen-haken-ogen/schroefogen/sencys-schroefoog-4-5x35mm-r-v-s-per-5/5367750',
      },
    ],
    shop: 'local',
    expense: 'private',
    wave: 2,
    ordered: GAMMA_ORDERED,
    tip: `Bought at GAMMA instead of Brico, to keep it to one store: 94 GAMMA stainless (RVS) screw eyes for about €76.49 and two packs of 50 plugs. ${GAMMA_TIP} Into the mortar joints of the brick facade, never into PVC: the window frames hide steel and drainage channels, and a screw lets water in. Plan of 26 Dec, to drill as little as possible: ${WALL_FIXINGS} eyes in all. Each window, door and garage outline gets one at every corner and open end, plus one in the middle of a top or bottom run over 1.2 m, since the mounting strip sags over longer spans. The letters hang on two wooden laths with ${LETTER_LATHS.map(l => l.eyes.length).join(' and ')} eyes, The peace sign needs none: it goes on the door's glass with outdoor adhesive hooks. The upper strip and the garage eave strip need none: they hang on S-hooks over the gutter. Stainless, since they stay out all winter. Drill with a 6 mm masonry bit, plug, screw in the eye; tie the strip to the eyes with the UV-resistant black cable ties from the Elektramat cart. Fill the holes after the season. The two circles hang outside in front of the upstairs shutters, on four eyes each: two in the brick above the window, two under the sill. The spare eyes can hold the guy line stakes' ropes.`,
  },
  {
    id: 'gutterHooksSelftek',
    name: 'SelfTek gutter hooks for string lights, white, 120 pack',
    qty: 1,
    unit: 'pack',
    price: 9.99,
    url: 'https://www.amazon.com.be/s?k=SelfTek+120+gutter+hooks+string+lights',
    shop: 'amazon',
    expense: 'private',
    wave: 2,
    orderBy: '2026-12-26',
    ordered: '2026-12-26',
    tip: `For hanging the upper strip and the garage eave strip on the gutter: ${S_HOOKS.length} hooks, one every 50 cm, with the mounting strip zip-tied into each. Ordered together with the GOLRISEN pack so the better fit on the gutter lip can be used. Amazon.com.be, Prime, free delivery due Tue 29 Dec.`,
  },
  {
    id: 'gutterHooksGolrisen',
    name: 'GOLRISEN plastic gutter hooks for outdoor Christmas lighting, white, 100 pack',
    qty: 1,
    unit: 'pack',
    price: 7.59,
    url: 'https://www.amazon.com.be/s?k=GOLRISEN+100+plastic+gutter+hooks',
    shop: 'amazon',
    expense: 'private',
    wave: 2,
    orderBy: '2026-12-26',
    ordered: '2026-12-26',
    tip: 'The second gutter hook style, bought alongside the SelfTek pack: try both on the gutter lip and use whichever holds best. Amazon.com.be, Prime, free delivery due Tue 29 Dec.',
  },
  {
    id: 'letterLaths',
    name: 'Planed spruce laths, 18 × 119 mm, 270 cm, for the letters',
    qty: 2,
    unit: '×',
    price: 15.69,
    url: 'https://www.gamma.be/nl/assortiment/zoeken?text=lat%20geschaafd%20vuren%2018x119',
    at: 'Gamma',
    shop: 'local',
    expense: 'private',
    wave: 2,
    ordered: GAMMA_ORDERED,
    tip: `One per word, so the letters can be lined up on the ground and each word goes up in one piece. ${GAMMA_TIP} €31.38 for the two. HAPPY's is cut to ${LATH_CM[0]} cm, which leaves a bare end on each side for an eye; HOLIDAYS is ${Math.round(LETTER_LATHS[1].span * 100)} cm wide on the model's spacing, so it keeps the full 270 cm and its H and S overhang the ends by about ${Math.round((LETTER_LATHS[1].span - LATH.length) * 50)} cm, still tied on with most of their width. The HAPPY offcut is spare.`,
  },
  {
    id: 'bricks',
    name: BRICK.name,
    qty: BRICKS,
    unit: '×',
    price: 0.49,
    url: 'https://www.gamma.be/nl/assortiment/rupelblock-rood-65-19x9x6-5-cm/p/B337383',
    at: 'Gamma',
    shop: 'local',
    expense: 'private',
    wave: 2,
    ordered: GAMMA_ORDERED,
    tip: `Ballast in the printed feet, about ${BRICK.kg} kg each: two per candy cane, one per ground strip post and four for the tree's ring. Decided 23 Dec: no store near Bruges sells the 22 × 11 cm paving brick singly (Brico's Coeck brick was only in stock in Gent, and Gamma and Hubo sell them by the pallet), so these are Rupelblocks, sold singly in GAMMA Brugge-Sint-Pieters (496 in stock on 23 Dec). Bought 23 Dec at the till when the GAMMA order was collected (36). Measured 25 Dec: 19 × 9 × 6.5 cm, the size the trays are drawn for. They weigh half the planned 4 kg, so the tree's guy lines and tying each cane to a ground strip post matter more. The trays are drawn for 19 × 9 × 6.5 cm; for other sizes set brick_l, brick_w and brick_h in lib.scad before printing the feet.`,
  },
  {
    id: 'parasolBase',
    name: `${PARASOL.name}, borrowed`,
    qty: 1,
    unit: '×',
    price: 0,
    owned: true,
    url: 'https://www.bol.com/be/nl/p/vidaxl-parasolvoet-rond-30-kg-graniet-zwart/9300000008120383/',
    shop: 'local',
    expense: 'private',
    wave: 2,
    tip: "For the wireframe tree's pole, on the paving between the planting tiles. Borrowed from friends (confirmed 23 Dec), so nothing to buy. Should that fall through, this vidaXL round granite base (30 kg) on bol.com is the only one found in stock on 13 Nov, delivered in about 6 days: Gamma's bases were all unavailable online and at Oostkamp, and Hubo and Brico had none. Its tube takes 38 or 48 mm poles, so wrap the 33.7 mm pole in a few turns of rubber or tape until it sits tight. A borrowed base needs a clamp or tube that takes about 34 mm.",
  },
  // Added 10 Nov after checking the materials against the plan.
  {
    id: 'mountStripMore',
    name: 'Pixel mounting strip, one more 50 m roll',
    qty: Math.max(1, Math.ceil(modelQty('mountStrip') / 50) - STRIP_ROLLS_BOUGHT),
    unit: 'roll',
    price: P.mountStrip.price * 50,
    url: P.mountStrip.url,
    shop: 'ledshows',
    expense: 'private',
    wave: 2,
    ordered: '2026-11-13',
    tip: `The props need ${Math.ceil(modelQty('mountStrip'))} m: the house strips, outlines and ground strip, the 16 tree strands and ${g0('minitrees') * 6} mini-tree spokes. The two rolls ordered on 6 Nov left the spokes out. Ordered 13 Nov from LEDshows, order 2076: €69 with shipping.`,
  },
  {
    id: 'ledshowsShipping2',
    name: 'LEDshows shipping to Belgium, second order',
    qty: 1,
    unit: '×',
    price: 9,
    url: P.mountStrip.url,
    shop: 'ledshows',
    expense: 'private',
    wave: 2,
    ordered: '2026-11-13',
    shipping: true,
    tip: 'Paid with the extra mounting strip on 13 Nov, order 2076: €69 in all.',
  },
  {
    id: 'injectCable',
    name: 'Neopreen kabel H07RN-F 2 × 4 mm², per metre',
    qty: INJECT_CABLE_BOUGHT,
    unit: 'm',
    price: 3.11,
    url: 'https://www.elektramat.be/neopreen-kabel-h07rnf-2x4-per-meter/',
    shop: 'elektramat',
    expense: 'business',
    wave: 2,
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    tip: `Elektramat article 401170572, about €2.57 a metre excluding VAT. For the ${INJECT.far.length} facade injection runs the 4 mm² wire doesn't cover (${INJECT.far.map(r => `${r.prop}, ${r.m} m`).join('; ')}): ${Math.round(INJECT.far.reduce((t, r) => t + r.m, 0))} m in all, so the ${INJECT_CABLE_BOUGHT} m bought covers them with nothing to buy. Outdoor rubber cable with two cores in one jacket (brown and blue: use brown for +12 V); drops under 0.5 V at full white. Ordered 21 Nov as a business purchase: €193.81 for the whole Elektramat order, free shipping. Arrived complete on 23 Nov.`,
  },
  {
    id: 'pigtailMore',
    name: 'xConnect pigtail pairs, 50 cm, pack of 10',
    qty: 1,
    unit: 'pack',
    price: 23.08,
    url: P.pigtail.url,
    shop: 'aliexpress',
    expense: 'private',
    wave: 2,
    ordered: '2026-11-13',
    tip: "The plugs don't fit through a cable gland, so the garden box's 4 data leads and 5 injection leads go in as pigtail tails and plug in outside. Ordered 13 Nov from Shenzhen Rita Lighting, black, 3-pin, 50 cm: €23.08 with shipping, order 3078356639623921.",
  },
  {
    id: 'gardenBox',
    name: P.enclosure.name,
    qty: 1,
    unit: '×',
    price: P.enclosure.price,
    url: P.enclosure.url,
    shop: 'conrad',
    expense: 'business',
    wave: 2,
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    tip: "The garden controller, its two power supplies and their fuses, outdoors behind the front-left bush. Boxexpert Fleet blackline (Conrad 2873053, €44.62 excluding VAT): IP65 ABS, black with a transparent door, 400 × 300 × 170 mm, with a galvanised mounting plate, wall brackets and a key. Moved on 21 Nov from the bol.com Velvalux box so it is a business purchase; it is 25 mm shallower, which is fine with the supplies lying flat on the plate (the 220 mm deep version is €62.80). Drill the cable glands into the bottom so rain can't run in, and stand it on two bricks with the glands underneath. Plastic lets heat out less well than steel, but the supplies run at about half load in winter air, so a sealed box stays cool enough. Ordered 21 Nov as a business purchase, Conrad order 2020520319: €139.92 in all, free shipping and no Belgian VAT charged (reverse charge, so it goes on the VAT return). Arrived complete on 25 Nov.",
  },
  {
    id: 'gardenGlands',
    name: 'M20 cable glands (6–13 mm) with locknuts for the garden box',
    qty: 13,
    unit: '×',
    price: Math.round((0.54 + 0.07) * 1.21 * 100) / 100,
    url: 'https://www.elektramat.be/obo-wartel-m20-met-trekontlasting-doorlaat-6-13mm-ip68-zwart-v-tec-vm20-sw/',
    more: [
      {
        label: 'M20 locknuts (Jacob)',
        url: 'https://www.elektramat.be/jacob-wartelmoer-m20x1-5-pa-zwart-50-220-pa-sw/',
      },
    ],
    shop: 'elektramat',
    expense: 'business',
    wave: 2,
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    tip: '11 cables go into the garden box: the mains feed, the network cable, 4 data leads and 5 injection leads (Mini trees 4, 7 and 10, Tree strips 8 and 15); 2 spare. OBO V-TEC M20 glands (€0.54) and Jacob nuts (€0.07), excluding VAT. Drill with a 20 mm step bit, in two rows. Leads under 6 mm across get a turn of tape where the gland grips. Ordered 21 Nov as a business purchase: €193.81 for the whole Elektramat order, free shipping. Arrived complete on 23 Nov.',
  },
  {
    id: 'gardenMains',
    name: P.mains.name,
    qty: 1,
    unit: 'set',
    price: Math.round(15 * 2.78 * 100) / 100,
    url: 'https://www.elektramat.be/neopreen-kabel-h07rnf-3x2-5-per-meter/',
    shop: 'elektramat',
    expense: 'business',
    wave: 2,
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    tip: 'From the power strip in the garage, behind the plug-in 30 mA RCD, over the front door and down beside it to the garden box: about 11 m, so 15 m leaves slack for drip loops. No plug or coupler on the ground. 15 m of H07RN-F 3G2.5 (Elektramat article 401168654, €2.30 a metre excluding VAT, about 11.4 mm across) and a Keraf 16 A rubber pin-earth plug, ordered from Zelektro on 21 Nov (see the plug row). Ordered 21 Nov as a business purchase: €193.81 for the whole Elektramat order, free shipping. Arrived complete on 23 Nov.',
  },
  {
    id: 'gardenNetwork',
    name: 'Outdoor network cable, 20 m F/UTP Cat6 burial cable',
    qty: 1,
    unit: 'set',
    price: Math.round(20 * 1.75 * 1.21 * 100) / 100,
    url: 'https://www.elektramat.be/emhub-f-utp-cat-6-grondkabel-per-meter-4080159/',
    shop: 'elektramat',
    expense: 'business',
    wave: 2,
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    tip: 'From the switch to the garden controller, alongside the mains cable, about 11 m. EMhub F/UTP Cat6 burial cable (solid core, black PE jacket, 5.8 mm, €1.75 a metre excluding VAT), cut to length; the plugs go on after the bare cable is through the garden box gland. The toolless plugs are in their own row. The 15 m patch cable at hand stays as a spare. Ordered 21 Nov as a business purchase: €193.81 for the whole Elektramat order, free shipping. Arrived complete on 23 Nov.',
  },
  {
    id: 'rj45Plugs',
    name: 'Roline toolless shielded RJ45 field plugs, Cat6A',
    qty: 3,
    unit: '×',
    price: 6.6,
    url: 'https://www.conrad.be/nl/p/roline-veldmontage-rj-45-connector-cat-6a-klasse-ea-stp-zilver-2887703.html',
    shop: 'conrad',
    expense: 'business',
    wave: 2,
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    tip: "Roline toolless shielded Cat6A field plugs in die-cast zinc, for solid core and cable 5–8.5 mm across (Conrad 2887703, €6.60 each excluding VAT, cheaper than Elektramat's Danicom at €8.46): one per end and a spare. Ordered 21 Nov as a business purchase, Conrad order 2020520319: €139.92 in all, free shipping and no Belgian VAT charged (reverse charge, so it goes on the VAT return). Arrived complete on 25 Nov.",
  },
  {
    id: 'guyLines',
    name: 'Guy rope and two hardwood stakes cut into four',
    qty: 1,
    unit: 'set',
    price: Math.round((4.89 + 2 * 9.99) * 100) / 100,
    ordered: GAMMA_ORDERED,
    url: 'https://www.gamma.be/nl/assortiment/ledent-touw-polypropyleen-6-mm-20-m/p/B338916',
    at: 'Gamma',
    more: [
      {
        label: 'hardwood stakes 6 × 6 × 100 cm (Gamma)',
        url: 'https://www.gamma.be/nl/assortiment/piketpaal-hardhout-ca-6-x-6-cm-lengte-ca-100-cm/p/B373821',
      },
    ],
    shop: 'local',
    expense: 'private',
    wave: 2,
    tip: `Four lines from the tree's crown hub, 90° apart like a pinwheel (see the guy line drawing on the 3D prints page). Each stake goes in the 10 cm soil strip along one inner side of its planting tile, at the far end, about 1.2 m from the pole, so the line runs past the bush and not over it. Without them the tree could tip in a gust of about 55 km/h, and the Rupelblock ballast is half the weight first planned. Each line is about ${Math.max(...GUYS.map(g => g.length)).toFixed(1)} m plus knots, so cut ${Math.max(...GUYS.map(g => g.cut))} m each from the 20 m of 6 mm rope (€4.89). At the pole a stainless hose clamp (32–50 mm) goes round it at ${CLAMP_TOP.toFixed(2)} m, the four lines sit on it as stacked clove hitches, and the crown hub's sleeve rests on the hitches, so the lines run under the hub's channels instead of through them. No spiral anchors were in stock near Bruges on 23 Dec, so the anchors are two 1 m hardwood stakes (€9.99 each at GAMMA Brugge-Sint-Pieters), cut in half with a cheap handsaw (OK 400 mm, €9.49, bought at the till): four 50 cm stakes. Drive each in about 40 cm, leaning away from the tree, and tie the rope below a spare screw eye at the top so it can't slide up. ${GAMMA_TIP} The hose clamp wasn't in that order: it comes in the 26 Dec Amazon order, a pack of ten.`,
  },
  {
    id: 'minitreeRods',
    name: 'Bamboo canes 11 mm, 150 cm, packs of 4',
    qty: Math.ceil((g0('minitrees') + 1) / 4),
    ordered: GAMMA_ORDERED,
    unit: 'packs',
    price: 3.99,
    url: 'https://www.gamma.be/nl/assortiment/bamboestok-150-cm-naturel-4-stuks/p/B580015',
    at: 'Gamma',
    shop: 'local',
    expense: 'private',
    wave: 2,
    tip: `One through each mini tree and down through its bush into the soil, so the tree doesn't rock on the springy top: ${g0('minitrees') + 1} canes with a spare. The printed base and top cap take a rod up to 12 mm across. 150 cm rather than 120 cm, because the bushes weren't measured: at a 60 cm bush that leaves about 60 cm in the soil, and still about 40 cm at 80 cm; saw off what sticks out. ${GAMMA_TIP}`,
  },
  {
    id: 'caneStiffeners',
    name: 'Aluminium flat bar 15 × 2 mm, 1 m (one 60 cm stiffener each, and 2 spare)',
    qty: g0('canes') + 2,
    ordered: GAMMA_ORDERED,
    unit: '×',
    price: 3.89,
    url: 'https://www.gamma.be/nl/assortiment/profiel-plat-aluminium-zilver-15x2x1000mm/p/B175349',
    at: 'Gamma',
    shop: 'local',
    expense: 'private',
    wave: 2,
    tip: `Cut to about 60 cm, zip-tied behind each cane's coro stem and down into the slot of its base, so the stem doesn't fold in a gust. The slot in the printed base takes the 3 mm coro and the 2 mm bar together. Cut them with the handsaw, or score deeply and snap. ${GAMMA_TIP}`,
  },
  {
    id: 'connectorCare',
    name: 'Silicone grease and UV-resistant black cable ties',
    qty: 1,
    unit: 'set',
    price: Math.round((2.9 + 2.92) * 1.21 * 100) / 100,
    url: 'https://www.elektramat.be/griffon-siliconenvet-smeermiddel-100-siliconen-tube-15-gram-1233462/',
    more: [
      {
        label: 'cable ties 4.8 × 200, 100',
        url: 'https://www.elektramat.be/wkk-colsonband-4-8x200mm-uvbestendig-zwart-per-100-stuks-110126071/',
      },
    ],
    shop: 'elektramat',
    expense: 'business',
    wave: 2,
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    tip: 'A dab of Griffon silicone grease in every xConnect joint before it is plugged (€2.90 excluding VAT), and 100 WKK UV-resistant black ties (€2.92) for tying the strips to the screw eyes. Solder is already at hand. Ordered 21 Nov as a business purchase: €193.81 for the whole Elektramat order, free shipping. Arrived complete on 23 Nov.',
  },
  {
    id: 'solderSleeves',
    name: 'Solder sleeves, 0.5–1.0 mm², 4 packs of 50',
    qty: 4,
    unit: 'packs',
    price: 8.56,
    url: 'https://www.conrad.be/nl/p/tru-components-tc-12888420-stootverbinder-met-krimpkous-0-5-mm-1-0-mm-volledig-geisoleerd-rood-50-stuk-s-3222105.html',
    shop: 'conrad',
    expense: 'business',
    wave: 2,
    orderBy: '2026-11-21',
    ordered: '2026-11-21',
    tip: 'For the splices inside the props: slide one over the joint and heat it, and the solder ring melts while the tube shrinks and seals. TRU Components TC-12888420 (Conrad 3222105, €8.56 a pack at 3 or more), sized for the pixel and xConnect wires. Ordered 21 Nov as a business purchase, Conrad order 2020520319: €139.92 in all, free shipping and no Belgian VAT charged (reverse charge, so it goes on the VAT return). Arrived complete on 25 Nov.',
  },
  // Added 26 Dec: the circles hang outside on wire instead of indoors. A second
  // Amazon.com.be order (€60.16, 26 Dec), separate from the 25-item one.
  {
    id: 'circleWire',
    name: 'NUTKIT stainless wire rope hanging kit, 60 m × 2 mm (304, PVC coated), with M2 clamps, thimbles and M4 turnbuckles',
    qty: 1,
    unit: 'kit',
    price: 23.84,
    url: 'https://www.amazon.com.be/s?k=NUTKIT+wire+rope+60m+2mm',
    shop: 'amazon',
    expense: 'private',
    wave: 2,
    orderBy: '2026-12-26',
    ordered: '2026-12-26',
    tip: `To hang the two Christmas circles outside in front of the upstairs shutters (decided 26 Dec). Each circle hangs on two wires, ${CIRCLE_WIRES.length} in all, about ${CIRCLE_WIRES[0].length.toFixed(1)} m each with a 15 cm loop at both ends (${CIRCLE_WIRES.reduce((t, w) => t + w.length, 0).toFixed(1)} m of the 60 m). The kit's 30 M2 clamps hold the loops (8 needed) round its M2 thimbles, and two of its 6 M4 turnbuckles go on the circles' bottom wires to pull them tight. Skip its eye bolts and plugs: the 8 screw eyes come from the spares already bought. Ordered 26 Dec in a second Amazon.com.be order (€60.16 with the bolt cutter), delivery Tue 29 Dec. Picked over GAMMA's 2 × 5 m wire and clamps (€41.96).`,
  },
  {
    id: 'boltCutter',
    name: 'KNIPEX CoBolt 71 01 200 compact bolt cutter, 200 mm',
    qty: 1,
    unit: '×',
    price: 36.32,
    url: 'https://www.amazon.com.be/s?k=KNIPEX+CoBolt+71+01+200',
    shop: 'amazon',
    expense: 'private',
    wave: 2,
    orderBy: '2026-12-26',
    ordered: '2026-12-26',
    tip: "To cut the circles' 2 mm stainless wire: four cuts of about 2.2 m. One-handed, cuts hard wire up to about 3.6 mm. Wrap tape round the spot first so the strands don't fray. Ordered 26 Dec with the wire kit (€60.16 together), delivery Tue 29 Dec.",
  },
  {
    id: 'ladder',
    name: "Ladder, one day's rent",
    qty: 1,
    unit: 'day',
    price: 34.94,
    url: 'https://www.boels.com/nl-be/huren/reform-opsteekladder-6-m/p/11995',
    at: 'Boels',
    shop: 'local',
    expense: 'private',
    wave: 2,
    tip: "The upper strip hangs at 5.28 m; the ladder at home reaches about 3 m, which covers the letters, the eave strip and the outlines. Boels' Reform 6 m extension ladder reaches 5.8 m, a working height of 6.65 m, and folds to 2.55 m so it fits a car: €28.88 a day excluding VAT, or €72.20 for a week.",
  },
  // Added 24 Dec: a weatherproof 230 V connector for the garden box, so the mains
  // feed plugs in instead of running through a gland. Both baskets were filled on
  // 24 Dec; neither was checked out from here.
  {
    id: 'powerconInlet',
    name: 'Neutrik powerCON TRUE1 inlet NAC3MPX-TRUE1, for the garden box (one spare)',
    qty: 2,
    unit: '×',
    price: 4.22,
    url: 'https://www.thomann.de/be/neutrik_nac3mpx_true1.htm',
    shop: 'thomann',
    expense: 'business',
    wave: 2,
    orderBy: '2026-12-24',
    tip: "The box half: 16 A, IP65 to IP67 plugged in, with its own rubber cap, so no SCNAC cap is needed. 6.35 mm spade tabs for L, N and earth, fixed with two M3 screws. Thomann €4.22 in stock; LivePower (shop.livepower.be) lists the same part for €3.89 but not in stock, ships around 27 Dec. A basket was filled at both shops on 24 Dec. Until it comes, the mains feed goes through an M20 gland as planned, so garden day doesn't wait on it.",
  },
  {
    id: 'powerconCable',
    name: 'Neutrik powerCON TRUE1 cable connector NAC3F-TRUE1-L, for the 3G2.5 feed (one spare)',
    qty: 2,
    unit: '×',
    price: 7.2,
    url: 'https://www.thomann.de/be/neutrik_nac3f_true1_l.htm',
    shop: 'thomann',
    expense: 'business',
    wave: 2,
    orderBy: '2026-12-24',
    tip: 'The female, live half, on the end of the 3G2.5 feed. It takes 10 to 16 mm cable and names H07RN-F 3G2.5 (11.4 mm) itself, and has its own screw terminals. Thomann €7.20, LivePower €6.91.',
  },
  // Added 26 Dec: the facade controller, its supplies and fuses move from the
  // plywood wall board into a box like the garden box, and the Pi and switch
  // into a small box beside it. Ordered 26 Dec on Amazon.com.be.
  {
    id: 'facadeBox',
    name: 'Facade box, 400 × 300 × 170 mm, see-through door, with mounting plate (NEWFUN, IP66)',
    qty: 1,
    unit: '×',
    price: 54.8,
    url: 'https://www.amazon.com.be/dp/B0GJDBCRHG',
    more: [{ label: 'or the Boxexpert Fleet like the garden box (Conrad 2873053)', url: P.enclosure.url }],
    shop: 'amazon',
    expense: 'private',
    wave: 2,
    orderBy: '2026-12-26',
    ordered: '2026-12-26',
    tip: "The same size as the garden box, so the facade controller, its two supplies, both fuse holders and the two gel boxes go in with the garden box's layout. Indoors it only keeps fingers off the 230 V side; the supplies run at half load, so no vent holes are needed. Ordered 26 Dec on Amazon.com.be: €54.80, delivery Tue 29 Dec. (The Boxexpert Fleet from Conrad, the garden box's model, was €53.99 with VAT that day, with no delivery time shown.)",
  },
  {
    id: 'piBox',
    name: 'Pi and switch box, EYPINS IP67, 300 × 200 × 160 mm, with mounting plate',
    qty: 1,
    unit: '×',
    price: 34.99,
    url: 'https://www.amazon.com.be/dp/B0F7LLC5GN',
    shop: 'amazon',
    expense: 'private',
    wave: 2,
    orderBy: '2026-12-26',
    ordered: '2026-12-26',
    tip: 'For the Pi 4 and the 5-port switch, on the wall beside the facade box. Their plug-in supplies stay in the power strip; only the low-voltage leads, audio and network cables go in, through six glands in the bottom. Ordered 26 Dec on Amazon.com.be: €34.99, delivery Tue 29 Dec.',
  },
  {
    id: 'glandSet',
    name: 'Cable gland set, 42 pieces: 12 each of M12, M16 and M20, 6 × M25 (Caianwin)',
    qty: 1,
    unit: 'set',
    price: 10.99,
    url: 'https://www.amazon.com.be/dp/B0CYLPM7T7',
    shop: 'amazon',
    expense: 'private',
    wave: 2,
    orderBy: '2026-12-26',
    ordered: '2026-12-26',
    tip: "The facade box takes 13 × M20 and 1 × M25, the Pi box 3 × M20 and 2 × M25: the set's 12 M20s, the 2 OBO M20s left from the garden box and the glands that come with the Pi box cover them. The M25s take a patch cable with its plug on. Drill M25 holes with a 25 mm step. Ordered 26 Dec on Amazon.com.be: €10.99, delivery Tue 29 Dec.",
  },
  {
    id: 'soundCard',
    name: 'USB sound card',
    qty: 1,
    unit: '×',
    price: P.soundCard.price,
    url: P.soundCard.url,
    shop: 'ledshows',
    expense: 'private',
    wave: 1,
    tip: 'Audio out of the Pi for the FM transmitter. Ordered 6 Nov in the LEDshows basket.',
  },
  {
    id: 'fm',
    name: 'DrPhone FM7 car FM transmitter and 12 V socket lead',
    qty: 1,
    unit: 'set',
    price: 25.54,
    url: search('fm transmitter 3.5 mm'),
    shop: 'bol',
    expense: 'private',
    wave: 1,
    tip: 'Transmitter €14.95 plus a 12 V socket lead €10.59, so it runs from one of the Mean Well power supplies. Place it on the street side of the garage, not in a metal box, and test from a parked car. Ordered 6 Nov in the bol.com order; the last part of it to arrive, on 12 Nov.',
  },
  ...KIWI_ROWS,
  ...AMAZON_ROWS,
];
// Placed on 6 Nov 2026: €2,133.10 over nine shops. These start ticked.
const BOUGHT = new Set([
  'pixels',
  'pixelsRegulated',
  'pixelShipping',
  'controller',
  'ledshowsShipping',
  'pigtail',
  'tSplitter',
  'cable',
  'injectWire',
  'mountStrip',
  'zipTies',
  'psu',
  'letters',
  'letterShipping',
  'coro',
  'coroShipping',
  'gelbox',
  'gelboxMore',
  'cutting',
  'minitreeFrame',
  'soundCard',
  'fm',
]);
export const PURCHASES = ROWS.map(r => ({
  ...r,
  cost: Math.round(r.qty * r.price * 100) / 100,
  orderBy: r.orderBy || (r.wave === 1 ? WAVE1 : WAVE2),
  ...(BOUGHT.has(r.id) && { ordered: ORDERED }),
}));
// Price paid per pixel, for each order with pixel strings in it (one shop, one wave).
// A string row gets its own price per pixel, and again with its share of the
// order's shipping (split by pixel); the order's shipping row gets the whole
// order's cost per pixel, shipping included.
export const PER_PIXEL = {};
for (const o of new Set(PURCHASES.filter(p => p.pixelsEach).map(p => `${p.shop}-${p.delivery || p.wave}`))) {
  const rows = PURCHASES.filter(p => `${p.shop}-${p.delivery || p.wave}` === o),
    strings = rows.filter(p => p.pixelsEach);
  const pixels = strings.reduce((n, p) => n + p.qty * p.pixelsEach, 0),
    shipping = rows.filter(p => p.shipping).reduce((t, p) => t + p.cost, 0);
  for (const p of strings) {
    const each = p.cost / (p.qty * p.pixelsEach);
    PER_PIXEL[p.id] = { each, withShipping: each + shipping / pixels };
  }
  const total = rows.reduce((t, p) => t + p.cost, 0);
  for (const p of rows.filter(p => p.shipping)) PER_PIXEL[p.id] = { pixels, total, each: total / pixels };
}

const addDays = (date, n) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const buy = wave => PURCHASES.filter(p => p.wave === wave).map(p => ({ id: `buy-${p.id}`, buy: p.id }));
// Deliveries already at the door, by delivery step id. These start ticked.
const ARRIVED = {
  'arrive-ledshows-1': '2026-11-09',
  'arrive-elektramat-1': '2026-11-09',
  'arrive-bambu-1': '2026-11-12',
  'arrive-bol-1': '2026-11-12',
  'arrive-elektramat-reorder': '2026-11-13',
  'arrive-propixeler-1': '2026-11-13',
  'arrive-audiophonics-1': '2026-11-13',
  'arrive-aliexpress-1': '2026-11-16',
  'arrive-ledshows-2': '2026-11-17',
  'arrive-kiwi-2': '2026-11-17',
  'arrive-aliexpress-2': '2026-11-21',
  'arrive-kunststofshop-1': '2026-11-19',
  'arrive-elektramat-2': '2026-11-23',
  'arrive-zelektro-2': '2026-11-24',
  'arrive-conrad-2': '2026-11-25',
  'arrive-aliexpress-pixels': '2026-12-18',
  'arrive-aliexpress-cables': '2026-12-18',
};
// Deliveries that came in part: the date, and what is still missing. These stay unticked.
// bol.com came in part on 10 Nov (the gel boxes went back) and the FM transmitter, its last part, on 12 Nov.
const PARTLY = {};
// Deliveries the shop or carrier has moved or given a window for: the expected date, and why.
const DELAYED = {
  'arrive-aliexpress-pixels': {
    date: '2026-12-02',
    note: "Express from Ray Wu's store: AliExpress gave a delivery window of 28 Nov to 2 Dec; they arrived on 18 Dec.",
  },
  'arrive-pixelimperium-1': { date: '2026-11-16', note: 'Delayed: PostNL now delivers on Mon 16 Nov.' },
  'arrive-aliexpress-cables': {
    date: '2026-11-23',
    note: "In transit from Ray Wu's store, split off from the pigtails (which arrived 16 Nov): AliExpress gave a delivery window of 16 to 22 Nov, but nothing is delivered on Sunday 22 Nov, so expected Monday 23 Nov. Confirmed arrived, all 8 packs, on 18 Dec (the exact delivery day wasn't noted).",
  },
};
// One delivery check per shop and order wave, expected by the shop's slowest delivery.
// buys lists the order steps it holds: it shows as expected only once they are all ticked.
// A row with its own delivery (a reorder, or part of an order the shop split) gets a delivery check of its own.
const DELIVERY_LABEL = {
  2: 'installation parts ',
  reorder: 'reorder ',
  cables: 'extension cables ',
  pixels: 'pixel strings ',
};
const deliveries = [1, 2, 'reorder', 'cables', 'pixels']
  .flatMap(wave =>
    Object.entries(SHOPS)
      .map(([id, s]) => {
        const items = PURCHASES.filter(p => p.shop === id && (p.delivery || p.wave) === wave && !p.returned);
        if (!items.length || id === 'local') return null;
        const key = `arrive-${id}-${wave}`,
          status = PARTLY[key],
          late = DELAYED[key];
        return {
          id: key,
          text: `${s.name} ${DELIVERY_LABEL[wave] || ''}delivered and checked`,
          due: late?.date || addDays(items[0].orderBy, s.days[1]),
          buys: items.map(p => `buy-${p.id}`),
          tip: [
            late?.note,
            status?.note,
            items.map(p => `${p.qty} ${p.unit === '×' ? '×' : p.unit} ${p.name}`).join(' · '),
          ]
            .filter(Boolean)
            .join(' '),
          ...(ARRIVED[key] && { arrived: ARRIVED[key] }),
          ...(status && { partly: status.date }),
        };
      })
      .filter(Boolean),
  )
  .sort((a, b) => a.due.localeCompare(b.due));
const g = Object.fromEntries(GROUP_LIST.map(x => [x.id, { ...x, pixels: group(x.id).pixels }]));
// Strings the regulated ports take: each port starts on a fresh string, so each rounds up on its own.
const each = id => Math.round(g[id].pixels / g[id].props.length);

// What the measuring steps need, read off the house model. Its frontage,
// opening widths and window positions come from the 2021 plan (src/house.js);
// the plan has no heights and doesn't dimension the forecourt, so those are
// the model's guesses and need a tape measure. Each line is either 'plan' (the
// plan answers it) or 'tape' (measure it; the model's guess is shown).
const cm = v => `${Math.round(v * 100)} cm`,
  m = v => `${(Math.round(v * 100) / 100).toFixed(2)} m`;
const run = f => f.slice(1).reduce((t, p, i) => t + Math.hypot(...p.map((v, j) => v - f[i][j])), 0);
const vertical = f => f.slice(1).reduce((t, p, i) => t + (p[0] === f[i][0] ? Math.abs(p[1] - f[i][1]) : 0), 0);
const outlines = OWN_CHANNELS.find(c => c.id === 'windows').frames,
  fence = L.fence.path;
const [left, right, kitchen, small] = HOUSE.windows;
const OPENINGS = [
  ['small window', small],
  ['front door', HOUSE.door],
  ['kitchen window', kitchen],
  ['garage door', HOUSE.garage],
];
const outlineRun = outlines.reduce((t, f) => t + run(f), 0),
  outlineUp = outlines.reduce((t, f) => t + vertical(f), 0);
const caneGap = L.canes.xs[1] - L.canes.xs[0],
  treeTop = L.tree.height + L.tree.star.gap + L.tree.star.radius * 1.81;
// The garden box's feed: a mains and a network cable from the garage, over the
// front door at the facade route's 2.55 m and down to the box behind the bush.
const feedLength = Math.ceil(
  ZONES.garden.feed.slice(1).reduce((t, p, i) => t + Math.hypot(...p.map((v, j) => v - ZONES.garden.feed[i][j])), 0) +
    INDOOR,
);
const longestLead = Math.max(...FULL.groups.map(x => x.props[0]?.run ?? 0));
const GUESS = Object.fromEntries(MEASUREMENTS.map(x => [x.id, x.guess]));
export const fmtMeasure = (v, unit) => (unit === 'cm' ? cm(v) : m(v));
const tape = rows =>
  rows.map(r => (r.ids ? { ...r, value: r.ids.map(id => fmtMeasure(GUESS[id], r.unit)).join(', ') } : r));
export const MEASURES = {
  facade: tape([
    {
      from: 'plan',
      what: 'Upper floor strip',
      value: m(L.upper.to - L.upper.from),
      how: `From 9 cm left of the left upstairs window to 9 cm right of the right one. Both are ${cm(left.width)} wide, ${m(right.x - left.x)} apart centre to centre.`,
    },
    {
      from: 'plan',
      what: 'Garage eave strip',
      value: m(L.eaves.garage.to - L.eaves.garage.from),
      how: `The garage is ${m(HOUSE.garageWidth)} wide; the strip runs 5 cm past each side.`,
    },
    {
      from: 'plan',
      what: 'Opening widths',
      value: OPENINGS.map(([, o]) => cm(o.width)).join(', '),
      how: `${OPENINGS.map(([n], i) => (i ? n : n[0].toUpperCase() + n.slice(1))).join(', ')}. Each outline sits 12 cm outside the opening.`,
    },
    {
      from: 'tape',
      what: 'Opening heights',
      ids: ['smallWindowHeight', 'doorHeight', 'kitchenWindowHeight', 'garageDoorHeight'],
      unit: 'cm',
      how: `Same order. The plan has no heights, so these are guesses, and they make up ${m(outlineUp)} of the ${m(outlineRun)} of outline: every 10 cm more is one more pixel on each side.`,
    },
    {
      from: 'tape',
      what: 'Upstairs windows and garage eave',
      ids: ['upstairsWindowTop', 'garageEaveHeight'],
      unit: 'm',
      how: "Ground to the top of the upstairs windows (the upper strip hangs 27 cm above, so its icicles clear the shutter boxes) and to the underside of the garage eave, guessed. They don't change the pixel count, but they set the ladder you need and the length of the lead up from the box.",
    },
    {
      from: 'tape',
      what: 'Letter band',
      ids: ['letterBand'],
      unit: 'cm',
      how: `Between the top of the front door and the sill of the upstairs windows, for the 30 cm letters. The ${m(L.letters.to - L.letters.from)} width comes from the plan; the height is a guess.`,
    },
  ]),
  garden: tape([
    {
      from: 'plan',
      what: 'Garden width',
      value: m(fence[2][0] - fence[1][0]),
      how: 'From the entrance path to the boundary on the right: the front run of the ground strip.',
    },
    {
      from: 'plan',
      what: 'Cane line',
      value: m(L.canes.xs.at(-1) - L.canes.xs[0]),
      how: `${L.canes.xs.length} canes along the street edge, ${cm(caneGap)} apart.`,
    },
    {
      from: 'tape',
      what: 'Garden depth',
      ids: ['gardenDepth'],
      unit: 'm',
      how: "From the facade to the street edge, along the entrance path; the ground strip's side run is this less 55 cm. The plan doesn't dimension the forecourt.",
    },
    {
      from: 'tape',
      what: 'Tree spot',
      ids: ['tileGapWidth', 'tileGapDepth'],
      unit: 'cm',
      how: `The gaps between the four planting tiles, left to right and front to back. The tree stands in the middle, ${cm(2 * L.tree.radius)} across at the base and ${m(treeTop)} high with the star. The tiles' positions come from the street photo.`,
    },
    {
      from: 'tape',
      what: 'Bush tops',
      ids: ['bushWidth'],
      unit: 'cm',
      how: 'The mini trees stand three across each bush (two on the back right one), so each top needs about 60 cm of flat width. Bush sizes are guessed from the photo.',
    },
  ]),
  more: tape([
    {
      from: 'tape',
      what: 'Kitchen window top',
      ids: ['kitchenWindowTop'],
      unit: 'm',
      how: 'Ground to the top of the kitchen window frame. The model has it level with the top of the front door; it sets how close the kitchen outline comes to the letters.',
    },
    {
      from: 'tape',
      what: 'House to the front tiles',
      ids: ['tileSetback'],
      unit: 'cm',
      how: 'From the facade to the near edge of the planting tiles closest to the house. With the gaps it places the tiles, the tree and the mini trees, and shows whether the back tiles end before the canes.',
    },
  ]),
  boxes: [
    {
      from: 'plan',
      what: 'Longest data lead from a box',
      value: `about ${longestLead} m`,
      how: `From either box to the first prop of its farthest chain, with the metre inside the garage. Well under 15 m, so no null pixel is needed.`,
    },
    {
      from: 'plan',
      what: 'Garden box feed from the garage',
      value: `about ${feedLength} m`,
      how: `One mains and one network cable: out of the garage under the rubber seal of the garage door, then over the front door at 2.55 m and down beside it to the box. Buy 15 m of each.`,
    },
  ],
};

const BALDRICK = 'https://www.baldrickboard.com/en/boards/baldrick8/manual';

export const CHAPTERS = [
  {
    id: 'plan',
    title: 'Plan and measure',
    icon: 'i-lucide-ruler',
    due: '2026-11-05',
    steps: [
      {
        id: 'measure-facade',
        text: 'Measure the upper floor, garage eave and window frames',
        link: { href: '/measure.html', label: 'Measure on the 3D model' },
        tip: 'The plan gives every length along the facade; measure the heights. If a run is longer than below, the pixel and strip quantities go up (the 5% spare covers about 120 pixels).',
        measures: MEASURES.facade,
      },
      {
        id: 'measure-garden',
        text: 'Measure the tree spot, mini-tree row, cane line and ground strip',
        link: { href: '/measure.html', label: 'Measure on the 3D model' },
        tip: "The plan gives the garden's width; its depth, the planting tiles and the bushes need a tape.",
        measures: MEASURES.garden,
      },
      {
        id: 'measure-more',
        text: 'Measure the kitchen window top and the house to the front tiles',
        link: { href: '/measure.html', label: 'Measure on the 3D model' },
        tip: "Two values the model still assumes: the kitchen window's top level with the front door, and where the planting tiles sit. Once both are in, the 3D model can be set to match.",
        measures: MEASURES.more,
      },
      {
        id: 'box-spots',
        text: 'Decide where the boxes go: the facade box in the garage, the garden box outdoors',
        tip: "Decided 10 Nov: the facade board hangs low on the garage's right-hand wall, right beside the garage door, where every cable leaves under the door seal, with the show computer and switch. The garden controller and its supplies go outdoors in an IP66 box behind the front-left bush, fed by one mains and one network cable from the garage. That keeps every garden data lead and injection run to a few metres, instead of 10 to 13 m from the garage.",
        measures: MEASURES.boxes,
      },
      {
        id: 'rcd',
        text: 'Check the garage socket is on a 30 mA RCD',
        tip: 'Checked 8 Nov: not safe as it is. The garage socket is circuit S (Poort garage) on the top row, which is only certainly behind the 300 mA main RCD (2023 charging point inspection); 300 mA guards against fire, not shock. The only 30 mA RCD, the old Merlin Gerin at the start of the bottom row (A to G), failed its test: held on T it did not trip, its test circuit burnt out and the 40 A main breaker under the meter tripped. So the boxes go on S through a plug-in 30 mA RCD (PRCD, on the shopping list), never straight into the socket. Both boxes run from one power strip in the garage, about 1 kW at full white.',
      },
      {
        id: 'rcd-electrician',
        text: 'Have an electrician replace the faulty 30 mA RCD and put S on its own 30 mA',
        tip: "Replace the Merlin Gerin with a Schneider Resi9 4P 40 A 30 mA type A (R9R01440, 4 modules, about €80 to €120), and swap the Teco C20 on S (and on R, Stopkont. living) for a Resi9 RCBO 1P+N C20 30 mA type A, which fits the same space. Ask which circuits end up behind each 30 mA. Until then: don't press T again, check the Merlin for heat after heavy loads, and switch it off if it smells or warms up.",
      },
      {
        id: 'accountant',
        text: 'Confirm the business purchases with the accountant',
        tip: 'The business tags below are a suggestion: show hardware and network gear. Business orders go on a separate invoice in the company name with its VAT number.',
      },
      {
        id: 'spare-gear',
        text: 'Check for a spare Raspberry Pi, a switch, patch cables and a power strip',
        tip: "All four are at hand, so none of them is on the shopping list. The spare Pi is a Pi 2 Model B; on 14 Nov a Pi 4 (4 GB) and a Pi 5 (8 GB) with cases, power supplies and two 64 GB cards were ordered from Kiwi as business gear, outside the show's spend. The Pi 4 runs Falcon Player (decided 14 Nov), in its fanless FLIRC case, with the second card as a cloned backup.",
      },
      { id: 'tools', text: 'Get the tools ready: multimeter, wire stripper, crimp pliers, step drill bit, drill' },
      { id: 'ip-plan', text: 'Reserve IP addresses for the Pi and both controllers' },
    ],
  },
  {
    id: 'order-1',
    title: 'Order the parts',
    icon: 'i-lucide-shopping-cart',
    due: WAVE1,
    tip: 'All placed on 6 Nov: €2,133.10 over nine shops. Private and business items went as separate orders, so each invoice goes to the right name. Bol.com sent one of the four Wago gel boxes, so that pack went back on 10 Nov and four are reordered from Elektramat.',
    steps: buy(1),
  },
  {
    id: 'order-2',
    title: 'Buy the installation parts',
    icon: 'i-lucide-package-plus',
    due: WAVE2,
    tip: "Parts for hanging and placing, from a DIY store, Elektramat and LEDshows. Checked against the plan on 10 Nov: the garden box outdoors, an extra roll of mounting strip, outdoor cable for the two far facade injections, wall fixings for brick, guy lines for the tree and rods for the mini trees. The DIY-store parts came in one GAMMA click and collect order on 23 Dec (33 items, €237.17), with the Rupelblocks and a handsaw bought at the till; the parasol base is borrowed. Added 24 Dec: a weatherproof powerCON connector for the garden box's mains feed.",
    steps: buy(2),
  },
  {
    id: 'deliveries',
    title: 'Deliveries',
    icon: 'i-lucide-truck',
    due: deliveries
      .map(d => d.due)
      .sort()
      .at(-1),
    steps: [...deliveries, { id: 'count-pixels', text: 'Count the pixel strings and look for damaged plugs' }],
  },
  {
    id: 'bench',
    title: 'Bench test',
    icon: 'i-lucide-cpu',
    due: '2026-12-20',
    steps: [
      {
        id: 'flash-fpp',
        text: "Flash Falcon Player onto the Pi's card",
        link: { href: '/setup.html', label: 'Pi and controller setup' },
      },
      {
        id: 'bench-wire',
        text: 'Wire one power supply and one controller on the table',
        tip: 'Mains on the power supply terminals only with the plug out. Fuse each output.',
        link: { href: '/bench.html', label: 'Bench test' },
      },
      {
        id: 'bench-ip',
        text: 'Give both controllers their static IP',
        link: { href: BALDRICK, label: 'Baldrick 8 manual' },
        tip: 'The facade Baldrick is on 192.168.1.201 since 19 Dec, static on the board and reserved in UniFi, with firmware 3.8.17. On 20 Dec the Pi drove it over DDP with the show file in port order: the peace sign, the letters and the circles each lit on their own, and the board took 300 packets without a drop. The garden Baldrick still needs 192.168.1.202 set the same way.',
      },
      {
        id: 'bench-strings',
        text: "Light every pixel string with the controller's test pattern",
        tip: `Mark and set aside strings with dead or wrong-coloured pixels. Note the colour order (RGB or GRB). All the AliExpress strings are regulated, so they hold their brightness on the facade's data leads before the first injection. Cut the 100-pixel strings at pixel 50 only where two props aren't side by side, and fit a pigtail pair: the male plug on the half's input end (its first pixel), the female socket on its output end. Where one string serves two props, cut out the pixels left between them. So far: the first strings lit in RGB on 19 Dec, and 12 strings ran as the chained mini trees on 22 Dec. The rest are tested prop by prop as they are built, rather than in the bench test's five rounds; the test log stays blank until then.`,
      },
    ],
  },
  {
    id: 'build',
    title: 'Build the props',
    icon: 'i-lucide-hammer',
    due: '2026-12-26',
    steps: [
      {
        id: 'build-boxes',
        text: 'Build the facade box and the garden box: a controller, two power supplies and fuses in each, and the Pi and switch in their own box',
        tip: "Fuse every power supply output and keep the mains side covered. The facade box follows the garden box's layout: drill its 14 glands from the A4 template on the wiring page, mount the parts on its plate with room round the supplies, and bring every cable in from below. Injections leave as a red and a black wire through one gland each; data leads go in as pigtail tails. In the Pi box, stick the FLIRC case and the switch to the plate with Velcro or Dual Lock and drill its 6 glands from its own template.",
      },
      {
        id: 'build-fm',
        text: "Wire the FM transmitter's 12 V socket lead to a power supply",
        tip: "Fused, from F3 in the facade box, out through gland FM. The transmitter goes on the street side of the garage, out of any metal box, with the USB sound card's output in its 3.5 mm input.",
      },
      {
        id: 'build-print',
        text: `Print the ${PRINT_COUNT} PETG parts on the A1: mini-tree frames, the tree's hub, ring and star holder, cane bases and ground strip posts`,
        link: { href: '/print.html', label: '3D prints' },
        tip: 'Where it stands on 30 Dec: the 12 mini trees (bases and top caps), the 11 ground strip posts, the 13 plain tree ring segments, the crown hub and star holder (24 Dec, with the 34.2 mm hole the pole-gauge test picked), two test feet that are kept as feet, and the 4 ring segments with a brick tray (26 Dec) are printed. The test feet and a pocket gauge settled the foot: 0.5 mm play round the brick, a rib grid in the floor, and a 15.8 mm socket with a 1.2 mm rim. All 10 post feet are printed (the last on 27 Dec). Left: the last cane base, printing on 30 Dec. The first seven printed from 28 to 30 Dec and feel solid, so the original two-brick base stays (a one-brick base was drawn to compare, but not chosen); one per plate, about 3 h 15 min each. The room upstairs is 12 to 15 °C, so every plate prints with a hotter bed (85 °C), a 10 mm brim and less part cooling: the first ring plate lifted without them. Black PETG is no worry: about 1.6 to 2 kg still to print, with the extra roll from 23 Dec in hand.',
      },
      {
        id: 'build-templates',
        text: 'Print the prop templates 1:1 and stick them on the coro',
        links: [
          CUT_LINK(),
          ...TEMPLATES.map(t => ({ href: `/outputs/templates/${t.file}.pdf`, label: `${t.title} (cut ${t.cut})` })),
        ],
        tip: 'One print of each is enough: the first circle and the first cane are the masters for the rest. Print them on A4 at home (the cutting guide has tiled versions) or as one sheet at a copy shop (the circle needs A0). Lay them with the flutes running vertically, so rain drains out and the props stay stiff.',
      },
      {
        id: 'build-cut',
        text: `Cut out the coro props: the two Christmas circles, the peace sign, the ${g.canes.props.length} candy canes and the tree star`,
        link: CUT_LINK(),
        tip: 'All cut on 29 Dec. Straight edges with the FatMax and a fresh trapezoid blade along a steel ruler, curves in short cuts. Left: drilling the pixel holes, then pushing in the pixels.',
      },
      {
        id: 'build-wreaths',
        text: 'Drill the pixel holes in the two Christmas circles',
        link: CUT_LINK('wreath'),
        tip: `On a scrap board: drill the ${coro('wreath').holes} holes with the 12 mm step drill through the template marks. Use the first circle as the drill guide for the second.`,
      },
      { id: 'build-peace', text: 'Drill the pixel holes in the peace sign', link: CUT_LINK('peace') },
      {
        id: 'build-canes',
        text: `Drill the pixel holes in the ${g.canes.props.length} candy canes`,
        link: CUT_LINK('cane'),
        tip: 'Drill the first through its template marks, then use it as the drill guide for the rest: face down on canes 3, 5 and 7, face up on canes 2, 4, 6 and 8, whose hooks point the other way.',
      },
      {
        id: 'build-star',
        text: 'Drill the tree star',
        links: [CUT_LINK('star'), PRINT_LINK('tree')],
        tip: "Drill the 30 pixel holes with the 12 mm step drill, then two 5 mm holes just above the bottom notch to tie it into the star holder's slot.",
      },
      {
        id: 'build-letters',
        text: `Check the ${g.letters.props.length} letters: ${g.letters.pixels} holes, all taking a 12 mm pixel`,
      },
      {
        id: 'build-push',
        text: 'Push the pixels into the letters and coro props and tie the spare wire behind',
        link: { href: '/pixels.html', label: 'Pixel order' },
        tip: "Follow the pixel order page for each prop. Each letter starts at its bottom-left hole and never has more than 10 cm between two holes in a row, so the letters need no extra wire inside. On every prop: pixel 1 and its IN pigtail (the string's male plug) where the drawing starts, the last pixel and its OUT pigtail (the female socket) where it ends, so the data runs the same way as in the model. Where two pixels sit further apart than the string's 10 cm (the hop between the circles' rings, behind the lower-left bridge), cut and solder in a short piece of 3-core wire. The peace sign needs none: its pixels without a hole of their own give the string enough slack. Cut off the pixels a prop doesn't use: every prop must carry exactly its pixel count, or every prop after it on the port lights the wrong pixels.",
      },
      {
        id: 'build-strips',
        text: `Fix the house strips to mounting strip: upper ${g.upper.pixels}, lower ${g.lower.pixels} pixels hanging in loops`,
        tip: `The strips stay straight and the string hangs below them in loops: clip every ${LOOP}th pixel to the mounting strip (pixel 1, ${LOOP + 1}, ${2 * LOOP + 1} …, about 11 cm apart) and let the ${LOOP - 1} pixels between hang in a U, two going down and two coming back up. With 10 cm between pixels each U hangs about 15 cm deep. Wire the eave strip from its right end, nearest the garage hole. The pixel order page shows every loop.`,
      },
      {
        id: 'build-windows',
        text: `Fix the window outlines to mounting strip: ${g.windows.pixels} pixels at 10 cm`,
        tip: 'In data order: the garage door first (starting at its left foot), then the small window, the front door and the kitchen window. A 2 m extension bridges each opening to the next. The outlines sit on the brick 12 cm outside each opening, so the built-in shutters still close; fix nothing to the shutter boxes or guides.',
      },
      {
        id: 'build-minitrees',
        text: `String the ${g.minitrees.props.length} mini trees on their printed frames, ${each('minitrees')} pixels each`,
        link: PRINT_LINK('minitrees'),
        tip: "One uncut string of 50 per tree: each spoke has 9 spots, so fill the top 8 and leave the bottom one empty. Data enters at the male plug: tuck the first 2 pixels in under the printed base, towards the centre rod, then start spoke 1. Go up one spoke and down the next, so the string never has to jump from the top back to the base. The 2 under the base stay dark in the show. Three trees on each of the four bushes. Tested on the bench on 22 Dec: all 12 chained trees light, with power injected every 3 trees (about every 150 pixels, at trees 4, 7 and 10). A few trees were strung in reverse order; each tree plays as one unit in the show, so that doesn't show from the street.",
      },
      {
        id: 'build-tree',
        text: `Build the wireframe tree: pole, crown hub, base ring, 16 strands and star, ${g.tree.pixels} pixels`,
        link: PRINT_LINK('tree'),
        tip: `Wire the strands up one and down the next, so a 1 m extension joins them at the ring or at the hub. The crown hub sits at ${L.tree.height} m, so each strand is about ${STRAND_CM} cm of strip and reaches most of the way up to the star. ${TREE_STRAND} pixels a strand is an estimate: at the string's 10 cm they span ${((TREE_STRAND - 1) / 10).toFixed(1)} m, so start at the hub and leave the bottom bare. Before cutting all 16, mount one strand and count the pixels it holds, so the model, show file and wiring can follow the real number.`,
      },
      {
        id: 'build-fence',
        text: `Fix the ground strip to its printed posts: ${g.fence.pixels} pixels`,
        link: PRINT_LINK('fence'),
      },
      { id: 'build-pigtails', text: 'Fit a pigtail to every prop and a T-splitter every 150 pixels' },
      { id: 'build-labels', text: 'Label every prop with its name and the end the data goes in' },
      {
        id: 'build-test',
        text: 'Light each finished prop at full white for 10 minutes',
        tip: 'The last pixel should still be white, not yellowish. If not, inject power closer to it.',
      },
    ],
  },
  {
    id: 'place',
    title: 'Hang and place',
    icon: 'i-lucide-map-pin',
    due: '2026-12-28',
    steps: [
      {
        id: 'place-boxes',
        text: 'Mount the facade box and the Pi box on the garage wall and set the garden box on two bricks behind the front-left bush',
        tip: "No holes in the wall or window frames: every cable leaves the garage under the rubber seal at the foot of the garage door. Run the garden box's mains and network cables over the front door and down beside it; the mains plugs into the power strip only once the box is closed. The mains feed enters the garden box through its M20 gland for now; the Neutrik powerCON TRUE1 inlet replaces it when it comes, so the feed can be unplugged at the box.",
      },
      {
        id: 'place-strips',
        text: 'Hang the upper floor strip and the strip under the garage eave',
        tip: `From the rented ladder or tower. Nothing is drilled: both strips hang on S-hooks over the PVC gutter, ${S_HOOKS.length} in all, one every 50 cm. Pick S-hooks that fit the gutter's lip snugly and pinch or zip-tie each one shut so a gust can't lift it off. The strip then hangs from the gutter line, a little higher than drawn. Let the shutters down once afterwards: the icicles must hang clear of them.`,
      },
      { id: 'place-windows', text: 'Fix the outlines round the small window, door, kitchen window and garage door' },
      {
        id: 'place-letters',
        text: 'Hang HAPPY HOLIDAYS between the door and the upper windows',
        tip: `Lay each word out on the ground on its lath (${LATH_CM.join(' and ')} cm) and zip-tie the letters on through the coro, checking the spacing. Then put up one word at a time: the lath is tied to ${LETTER_LATHS.map(l => l.eyes.length).join(' and ')} screw eyes in the mortar joints, in the gaps between letters or at a bare lath end. Use a chalk line or laser to keep the two laths level with each other.`,
      },
      {
        id: 'place-wreaths',
        text: 'Hang the circles outside in front of the upstairs shutters, and the peace sign on the front door',
        tip: `The shutters run down behind the brick, so the circles hang in front of them on 2 mm stainless wire and the shutters keep working. For each circle: two screw eyes in the mortar ${Math.round(CIRCLE_EYE.above * 100)} cm above the window opening and two ${Math.round(CIRCLE_EYE.below * 100)} cm under the sill, ${Math.round(CIRCLE_EYE.dx * 200)} cm apart and centred on the circle (Hook positions on the 3D house shows them). Nothing goes into the gutter, the window frame, the shutter's guides or the sill. Make a loop round a thimble with a clamp at one end of each wire, on a top eye. Cut the wires with the KNIPEX CoBolt, taping the spot first. Thread the top wire through the openings beside the two upper bridges, so it runs behind the top of the outer band, and loop it round the other top eye. Do the same under the circle through the two lower bridges, then hook the bottom wire to its eye through one of the kit's turnbuckles and tighten it, so wind can't swing the circle into the window. Lower the shutter once to check it clears the circle. The circles' chain leaves the garage with the other facade cables and goes straight up the brick pier beside the garage door to the left circle, then across the brick to the right one (the wiring layer on the 3D house shows the route), tied to the screw eyes on its way. Plug it in at the IN lead behind the lower-left bridge, with a drip loop. The peace sign hangs on two outdoor adhesive hooks on the door's glass, near the top of its ring: never drill the door. Outdoor adhesive needs the glass above about 10 °C, so on a cold day warm the spot with a hair dryer for a minute or two, clean it with alcohol, press each hook on firmly for 30 seconds and give it the hour its pack asks before hanging the sign. If they won't hold, two large suction hooks on the same clean glass work in the cold. Its cable goes down the hinge side of the door with a loop, its plug on the wall side; open and close the door ten times to check.`,
      },
      {
        id: 'place-tree',
        text: 'Stand the pole in the parasol base between the planting tiles, lay the base ring round it with a brick in each of its four trays, then stand the strands and the star',
        link: PRINT_LINK('tree'),
        tip: `Tie the four guy lines round the pole before you stand it up: a hose clamp at ${CLAMP_TOP.toFixed(2)} m, the four hitches on it, and the crown hub on top of them at ${L.tree.height} m. Turn the ring about 13° from square so each line leaves between two strands, pull each strand just taut between the ring and the hub, then stake the lines in the soil strips beside the bushes and tension them in opposite pairs until the pole is plumb: the base and bricks alone hold it to about 55 km/h. The 3D prints page draws where each stake goes and how each end is tied.`,
      },
      {
        id: 'place-garden',
        text: 'Place the mini trees on the bushes, the candy canes along the street edge and the ground strip, with their bricks',
        link: PRINT_LINK('canes'),
        tip: "Push each mini tree's 1.5 m rod down through its bush into the soil and tie the base ring to a couple of branches. Two bricks in every cane base and one in every post foot; a stiffener behind each cane's stem, and each cane tied to the ground-strip post next to it.",
      },
      {
        id: 'place-cables',
        text: 'Run the extension cables from the boxes and connect the props',
        tip: "Keep the drive and the path to the door clear of cables. In the garden, tie the cables along the ground strip's posts, off the paving. A dab of dielectric grease in every plug, a drip loop before it, every joint lifted off the ground, and the open female socket at the end of each chain capped. Data runs from male to female: each prop's male IN plug goes into the female socket of the extension, the port lead or the previous prop. Seal each facade injection joint in a gel box; the garden's injections plug straight into their T-splitters.",
      },
      {
        id: 'place-network',
        text: 'Patch the facade controller and the Pi into the switch, run the outdoor cable to the garden controller, and plug both into the power strip behind the RCD',
      },
    ],
  },
  {
    id: 'software',
    title: 'Configure the software',
    icon: 'i-lucide-monitor-cog',
    due: '2026-12-29',
    steps: [
      {
        id: 'sw-fpp',
        text: 'Set up Falcon Player: static IP, time zone, the USB sound card as audio out',
        link: { href: '/setup.html', label: 'Pi and controller setup' },
      },
      {
        id: 'sw-controllers',
        text: "Set each controller port's pixel count, start channel and colour order, with DDP as input",
        link: { href: BALDRICK, label: 'Baldrick 8 manual' },
        tip: 'From outputs/fpp/controller-ports.csv. Full brightness, gamma 1.0, and no port reversed: the show file is already in the order the strings are wired. The setup page has the port tables.',
      },
      {
        id: 'sw-outputs',
        text: "Add Falcon Player's two DDP outputs, one per controller",
        tip: `Channel Outputs, E1.31 / ArtNet / DDP: ${CONTROLLERS.map(c => `${c.id} from channel ${c.start}, ${c.channels} channels`).join('; ')}; both "DDP - One Based", or post outputs/fpp/co-universes.json. Re-run the export with the controllers' real IPs first.`,
      },
      {
        id: 'sw-sequence',
        text: 'Export the show file: node tools/fseq/export.mjs',
        link: { href: '/software.html', label: 'Show software' },
        tip: "Writes show.fseq (every pixel, 40 frames a second) and show.mp3 to outputs/fpp; the committed copies are ready to use. Re-run it after any change to a prop's pixel count. xLights isn't needed.",
      },
      {
        id: 'sw-upload',
        text: 'Upload show.fseq and show.mp3 to Falcon Player and make a playlist with one Seq+Med entry',
      },
      {
        id: 'sw-idle',
        text: 'Upload idle.fseq and winter.fseq and make an Idle playlist that repeats them',
        link: { href: '/sequences.html', label: 'Sequences' },
        tip: 'The calm loops between shows. Re-export with node tools/fseq/sequence.mjs after changing one in src/sequences.',
      },
      { id: 'sw-schedule', text: 'Schedule the Idle playlist for the evenings; start the show on request' },
      { id: 'sw-fm', text: 'Tune the FM transmitter to a free frequency' },
    ],
  },
  {
    id: 'test',
    title: 'Test run',
    icon: 'i-lucide-play',
    due: '2026-12-30',
    steps: [
      {
        id: 'test-pattern',
        text: "Run Falcon Player's test pattern across every prop",
        tip: 'Each prop lights on its own channel in the right colour.',
      },
      { id: 'test-show', text: 'Play the full show after dark and watch from the street' },
      { id: 'test-sync', text: 'Check the music in the car is in time with the lights' },
      {
        id: 'test-heat',
        text: 'After an hour, check the power supplies and fuses for heat, and the outdoor joints for moisture',
      },
      { id: 'test-schedule', text: 'Let the schedule run one evening on its own' },
    ],
  },
];
// Work already done, outside the orders: these start ticked too. The strings were
// counted and tape-labelled out of their bags on 18 and 19 Dec (bench test page).
// The coro props were cut out from their templates on 29 Dec; drilling is still to do.
const DONE = ['count-pixels', 'build-templates', 'build-cut'];
// Every to-do id, in order.
export const STEP_IDS = CHAPTERS.flatMap(c => c.steps.map(s => s.id));
// To-dos that start ticked: every order already placed, every delivery
// already arrived, and the decisions already made. The shared state (worker/index.js) only stores changes to these.
export const PRESET = [
  ...PURCHASES.filter(p => p.ordered || p.owned).map(p => `buy-${p.id}`),
  ...Object.keys(ARRIVED),
  'box-spots',
  'spare-gear',
  ...DONE,
];
