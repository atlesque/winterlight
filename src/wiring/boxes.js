// The wiring page's "Inside the boxes" section: the facade board in the garage
// and the garden box, drawn to scale (src/wiring/drawings), with their parts,
// fuses and cut list, and the cable run between them. Drawn on 18 Dec 2026
// from the parts on hand; sizes marked "about" are estimates to check.

import {estimate,ALL,DEFAULTS,ZONES} from '../costs/estimate.js';

// The facade's power injection runs from the cost model, nearest first. The
// 40 m of red and black 4 mm² (two wires a run) covers the nearest ones, as on
// the runbook; the rest go on the 22 m of H07RN-F 2 × 4 mm² (one cable a run).
const RED_BLACK_M=40,RUBBER_M=22;
const FULL=estimate(ALL,DEFAULTS);
const RUNS=FULL.groups.filter(g=>g.zone==='facade').flatMap(g=>g.injectRuns.map(r=>({...r,group:g.name}))).sort((a,b)=>a.m-b.m);
const near=[];{let used=0;for(const r of RUNS){if(used+2*r.m>RED_BLACK_M)break;near.push(r);used+=2*r.m;}}
const far=RUNS.slice(near.length);
const runName=r=>/^Letter/.test(r.prop)?`letter ${r.prop.split('· ')[1]}`:r.group.toLowerCase();
const list=rs=>rs.map(runName).join(', ').replace(/, ([^,]*)$/,' and $1');
export const INJECT={near,far,nearM:near.reduce((t,r)=>t+2*r.m,0),farM:far.reduce((t,r)=>t+r.m,0),redBlack:RED_BLACK_M,rubber:RUBBER_M};
const INJECT_CABLE=`${list(near)[0].toUpperCase()+list(near).slice(1)}: red and black 4 mm² (${INJECT.nearM} of ${RED_BLACK_M} m). ${list(far)[0].toUpperCase()+list(far).slice(1)}: H07RN-F 2 × 4 mm², brown +12 V, blue 0 V (${INJECT.farM} of ${RUBBER_M} m)`;
const INJECT_CUTS=RUNS.map(r=>`${runName(r)} ${r.m} m`).join(', ');

const R='red 4 mm²',B='black 4 mm²',P12='+12 V',Z='0 V';
const w=(id,route,cable,volts,cut)=>({id,route,cable,volts,cut});

export const BOXES=[
 {id:'facade',name:'Facade board in the garage',
  alt:'Facade board drawn to scale: a 600 by 400 mm plywood board with two LRS-350-12 supplies side by side at the top left, an SD-6 fuse holder under each, the Baldrick 8 to their right, and the switch and Pi 4 at the top right. The power strip and RCD sit beside the board, and every lead leaves on the right, down to the floor and out under the garage door.',
  lead:'A 600 × 400 mm plywood board low on the garage\'s right-hand wall, its front edge at the corner beside the garage door and its bottom edge about 30 cm off the floor, with the facade controller (192.168.1.201), its two supplies, the Pi 4 and the switch. Everything drops to the floor and runs the half metre to the door, where it goes out under the door\'s rubber flap. No hole is drilled. The power strip sits beside the board, off the floor, behind the plug-in RCD and takes five plugs: both supplies, the garden box feed, the Pi and the switch.',
  parts:[
   {part:'PSU A and PSU B (LRS-350-12)',size:'215 × 115 × 30 each',where:'Top left, side by side, terminals pointing down'},
   {part:'SD-6 fuse holders',size:'about 95 × 38 each',where:'Under each supply, inputs on top'},
   {part:'Baldrick 8',size:'117 × 74',where:'Right of the fuse holders, ports at the bottom'},
   {part:'5-port switch',size:'depends on the model',where:'Top right'},
   {part:'Pi 4 in the FLIRC case, USB sound card',size:'92 × 66',where:'Under the switch'},
   {part:'Power strip and RCD',size:'',where:'Beside the board, off the floor'},
  ],
  fuses:'F1 20 A to the Baldrick input for ports 1–4, F2 5 A injection upper strip, F3 5 A injection windows, F4 5 A FM transmitter lead. F5 10 A to the Baldrick input for ports 5–8, F6 7.5 A injection letter P, F7 7.5 A injection letter L, F8 5 A injection letter S.',
  regroup:'PSU A: port 1 upper strip, 2 lower strip, 3 windows, 4 peace sign. PSU B: port 5 letters, 6 circles.',
  copper:'About 2.5 m of red and 1.8 m of black 4 mm², on top of the injection runs.',
  wires:[
   w('M1, M2','PSU A and PSU B L, N, ⏚ → power strip','H07RN-F 3G1.5 with a Keraf plug: brown L, blue N, green/yellow ⏚','230 V AC','1.5 m each'),
   w('D1','PSU A +V → F1',R,P12,'20 cm'),
   w('D2','F1 → Baldrick input for ports 1–4, +',R,'+12 V, fused 20 A','50 cm'),
   w('D3','PSU A −V → Baldrick input for ports 1–4, −',B,Z,'40 cm'),
   w('D4','PSU A +V → F2',R,P12,'20 cm'),
   w('D5','PSU A +V → Wago W+A → F4',R,P12,'20 cm'),
   w('D6','W+A → F3',R,P12,'15 cm'),
   w('D7','PSU B +V → F5',R,P12,'20 cm'),
   w('D8','F5 → Baldrick input for ports 5–8, +',R,'+12 V, fused 10 A','45 cm'),
   w('D9','PSU B −V → Baldrick input for ports 5–8, −',B,Z,'35 cm'),
   w('D10','PSU B +V → F6',R,P12,'20 cm'),
   w('D11','PSU B +V → Wago W+B → F8',R,P12,'20 cm'),
   w('D12','W+B → F7',R,P12,'15 cm'),
   w('D13','PSU A −V ↔ PSU B −V (0 V tie)',B,Z,'25 cm'),
   w('D14','PSU A −V → Wago W−A (returns: upper strip, windows)',B,Z,'25 cm'),
   w('D15','PSU B −V → Wago W−B (returns: letters)',B,Z,'25 cm'),
   w('D16','W−B → W−B2 (link for the third letter return)',B,Z,'10 cm'),
   w('D17','W−A → W−A2 (link for the FM transmitter\'s 0 V)',B,Z,'10 cm'),
   w('Injection','Fuse output (+) and W−A or W−B (0 V) → down to the floor and out under the garage door to the T-splitters',INJECT_CABLE,'+12 V and 0 V',INJECT_CUTS),
   w('Data','Port pigtails 1–6 → xConnect extensions out under the garage door','xConnect 18 AWG','data and +12 V from the port','pigtail as is'),
   w('FM lead','F4 and W−A2 → 12 V socket lead to the transmitter','the socket lead\'s own cable','+12 V, fused 5 A','as it comes'),
   w('Network','Pi and Baldrick → switch; switch → home router; switch → Cat6 to the garden box','patch cables, Cat6 burial cable','network','patch cables at hand'),
  ]},
 {id:'garden',name:'Garden box',
  alt:'Garden box drawn to scale with its door open: two LRS-350-12 supplies lying flat across the top, an SD-6 fuse holder upright under each, the Baldrick 8 at the bottom with its ports facing the cable glands, and a WAGO gel box for the mains joint in the bottom-left corner. Below it, the box bottom seen from underneath, to scale, with the 11 M20 glands as drilled in three rows and the blank holes at the row ends.',
  lead:'A Boxexpert Fleet, 300 × 400 × 170 mm outside, behind the front-left bush, with the garden controller (192.168.1.202). The supplies lie flat across the top, a fuse holder upright under each, and the Baldrick sits at the bottom facing the glands so the 50 cm pigtail tails reach it. The plate is drawn as 250 × 350 mm: measure the real one and lay the parts out before drilling.',
  parts:[
   {part:'PSU A (LRS-350-12)',size:'215 × 115 × 30',where:'Top left, terminals pointing down'},
   {part:'PSU B (LRS-350-12)',size:'215 × 115 × 30',where:'Top right, 14 mm from PSU A'},
   {part:'SD-6 fuse holder, PSU A',size:'about 38 × 92',where:'Bottom left, upright: feeds in on the left, outputs on the right towards the Baldrick'},
   {part:'SD-6 fuse holder, PSU B',size:'about 38 × 92',where:'Bottom right, upright: feeds in on the right, outputs on the left towards the Baldrick'},
   {part:'Baldrick 8',size:'117 × 74',where:'Bottom centre, pixel ports facing the glands'},
   {part:'WAGO gel box with 3 Wagos (L, N, ⏚)',size:'about 60 × 30',where:'Bottom-left corner, under fuse holder A; the mains feed comes in from its side'},
  ],
  fuses:'F1 10 A, F2–F4 7.5 A, F5 20 A, F6 7.5 A, F7 5 A (tree strip 13 feeds only 130 pixels). Seven Wago 221-413: three in the gel box (L, N, ⏚), plus W+A, W−A, W−A2 and W−B.',
  regroup:'PSU A: port 5 mini trees (600 pixels, 12 trees), with their injections. PSU B: ports 1 canes, 3 ground strip and 4 tree. Port 2 stays free.',
  glands:'11 × M20 as drilled, at a 32 mm pitch. Back row, left to right: data ports 1, 3, 4 and 5, then network. Middle row: injections mini trees 4, 7 and 10, then tree strip 7. Third row: mains (left) and injection tree strip 13. The row ends sat too close to the inner wall for a locknut: three are closed with printed push-in plugs and one pilot hole with silicone.',
  glandsPdf:'/outputs/templates/garden-box-glands-a4.pdf',
  copper:'2.1 m of red and 1.6 m of black 4 mm² and 60 cm of 3G1.5, measured along the drawn routes plus 8 cm of slack each. Cut, offer each wire up, then trim and fit the ferrule or spade.',
  wires:[
   w('M1','Mains feed from the garage → gel box Wagos','H07RN-F 3G2.5: brown L, blue N, green/yellow ⏚','230 V AC','25 cm inside, 12 cm of sheath off'),
   w('M2','Gel box → PSU A L, N, ⏚','H07RN-F 3G1.5, same colours','230 V AC','25 cm'),
   w('M3','Gel box → PSU B L, N, ⏚','H07RN-F 3G1.5, same colours','230 V AC','35 cm'),
   w('D1','PSU A +V → F1',R,P12,'20 cm'),
   w('D2','F1 → Baldrick input for ports 5–8, +',R,'+12 V, fused 10 A','25 cm'),
   w('D3','PSU A −V → Baldrick input for ports 5–8, −',B,Z,'30 cm'),
   w('D4','PSU A +V → F2',R,P12,'25 cm'),
   w('D5','PSU A +V → Wago W+A',R,P12,'25 cm'),
   w('D6','W+A → F3',R,P12,'15 cm'),
   w('D7','W+A → F4',R,P12,'15 cm'),
   w('D8','PSU B +V → F5',R,P12,'20 cm'),
   w('D9','F5 → Baldrick input for ports 1–4, +',R,'+12 V, fused 20 A','25 cm'),
   w('D10','PSU B −V → Baldrick input for ports 1–4, −',B,Z,'25 cm'),
   w('D11','PSU B +V → F6',R,P12,'20 cm'),
   w('D12','PSU B +V → F7',R,P12,'20 cm'),
   w('D13','PSU A −V ↔ PSU B −V (0 V tie)',B,Z,'25 cm'),
   w('D14','PSU A −V → Wago W−A',B,Z,'20 cm'),
   w('D15','PSU B −V → Wago W−B',B,Z,'20 cm'),
   w('D16','W−A → W−A2 (link for the third ground)',B,Z,'10 cm'),
   w('I1–I3','Injection tails for mini trees 4, 7, 10: + core → F2, F3, F4; ground core → W−A2, W−A2, W−A','xConnect pigtail, 18 AWG','+12 V and 0 V','15–20 cm outside'),
   w('I4, I5','Injection tails for tree strips 7, 13: + core → F6, F7; ground core → W−B','xConnect pigtail, 18 AWG','+12 V and 0 V','15–20 cm outside'),
   w('P1, P3, P4, P5','Data tails: G, D, + into the plugs of ports 1, 3, 4 and 5','xConnect pigtail, 18 AWG','data and +12 V from the port','15–20 cm outside'),
   w('LAN','Cat6 burial cable → Baldrick LAN','F/UTP Cat6, field plug fitted inside','network','20 cm inside'),
  ]},
];

// The two cables from the garage to the garden box, from the 3D model.
export const RUN=[
 {stretch:'Power strip down to the floor and along it to the garage door, inside',m:ZONES.facade.indoor},
 {stretch:'Out under the garage door\'s rubber flap to the foot of the pier',m:0.2},
 {stretch:'Up the pier from the ground to 2.55 m',m:2.5},
 {stretch:'Across, over the front door',m:2.7},
 {stretch:'Down beside the door to the ground',m:2.5},
 {stretch:'Along the ground to the box behind the front-left bush',m:2.2},
 {stretch:'Up into the box bottom',m:0.3},
];
export const RUN_SLACK=0.7;

export const ENDS='Ferrules on every end that goes under a screw. Yellow 6.3 mm female spades (4–6 mm²) on the 4 mm² wires at the fuse holders, red ones (0.5–1.5 mm²) on the 18 AWG tail cores. On injection tails the data core isn\'t used: cut it back and cover it with heat shrink.';
