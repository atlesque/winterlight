#!/usr/bin/env node
// Writes the one-minute mini tree test (src/software/minitree-test.js) for
// Falcon Player, laid out like the show so the same channel outputs play it:
//
//   node tools/fseq/minitree-test.mjs [--port 1] [--gamma 2.2] [--brightness 100] [--out outputs/fpp]
//
// The tree sits on the facade controller's port --port (port 1 by default,
// show channels 1–150) and every other channel stays black. No audio: loop it
// in a playlist. docs/falcon-player.md says how.
import {writeFileSync,mkdirSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {parseArgs} from 'node:util';
import {encodeFseq} from '../../src/software/fseq.js';
import {CONTROLLERS,TOTAL_CHANNELS} from '../../src/software/plan.js';
import {renderTreeTest,TREE_PIXELS,TEST_FPS,TEST_FRAMES,TEST_SECONDS} from '../../src/software/minitree-test.js';

const {values:a}=parseArgs({options:{
 port:{type:'string',default:'1'},
 gamma:{type:'string',default:'2.2'},
 brightness:{type:'string',default:'100'},
 out:{type:'string',default:'outputs/fpp'},
}});
const gamma=Number(a.gamma),brightness=Number(a.brightness),facade=CONTROLLERS[0],port=facade.ports.find(p=>p.n===Number(a.port));
if(!port)throw new Error(`The facade controller has no port ${a.port} in the wiring plan`);
if(!(gamma>=1&&gamma<=3))throw new Error('--gamma takes 1 to 3');
if(!(brightness>0&&brightness<=100))throw new Error('--brightness takes 1 to 100 (percent)');
const out=resolve(a.out);mkdirSync(out,{recursive:true});
const file=resolve(out,'minitree-test.fseq');
const frames=renderTreeTest({channels:TOTAL_CHANNELS,start:port.start,gamma,brightness});
writeFileSync(file,encodeFseq(frames,{producer:'Winterlight tools/fseq/minitree-test.mjs'}));
console.log(`${relative(process.cwd(),file)}: one mini tree (${TREE_PIXELS} pixels) on ${facade.name.toLowerCase()} port ${port.n}, show channels ${port.start}–${port.start+TREE_PIXELS*3-1} of ${TOTAL_CHANNELS}, ${TEST_FRAMES} frames at ${TEST_FPS} fps (${TEST_SECONDS} s), gamma ${gamma}, brightness ${brightness}%`);
