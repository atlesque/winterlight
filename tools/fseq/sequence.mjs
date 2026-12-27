#!/usr/bin/env node
// Writes a generated sequence from src/sequences/ (the idle loop by default)
// for Falcon Player, laid out like the show so the same channel outputs play it:
//
//   node tools/fseq/sequence.mjs [--id idle] [--gamma 2.2] [--brightness 100] [--out outputs/fpp]
//
// Out comes <id>.fseq: every pixel at 40 frames a second, no audio. Put it in
// its own playlist set to repeat; props that aren't connected yet just miss
// their channels. The sequences page plays the same frames on the 3D model.
import {writeFileSync,mkdirSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {parseArgs} from 'node:util';
import {renderSequence,encodeFseq,DEFAULT_OPTIONS} from '../../src/software/fseq.js';
import {FSEQ_FPS,TOTAL_CHANNELS} from '../../src/software/plan.js';
import {SEQUENCES} from '../../src/sequences/index.js';

const {values:a}=parseArgs({options:{
 id:{type:'string',default:'idle'},
 gamma:{type:'string',default:String(DEFAULT_OPTIONS.gamma)},
 brightness:{type:'string',default:String(DEFAULT_OPTIONS.brightness)},
 out:{type:'string',default:'outputs/fpp'},
}});
const sequence=SEQUENCES.find(s=>s.id===a.id&&s.pixels);
if(!sequence)throw new Error(`--id takes ${SEQUENCES.filter(s=>s.pixels).map(s=>s.id).join(', ')} (the main show is tools/fseq/export.mjs)`);
const gamma=Number(a.gamma),brightness=Number(a.brightness);
if(!(gamma>=1&&gamma<=3))throw new Error('--gamma takes 1 to 3');
if(!(brightness>0&&brightness<=100))throw new Error('--brightness takes 1 to 100 (percent)');
const out=resolve(a.out);mkdirSync(out,{recursive:true});
const file=resolve(out,`${sequence.id}.fseq`),frames=renderSequence(sequence,{gamma,brightness}),fseq=encodeFseq(frames,{producer:'Winterlight tools/fseq/sequence.mjs'});
writeFileSync(file,fseq);
console.log(`${relative(process.cwd(),file)}: ${sequence.name}, ${TOTAL_CHANNELS} channels × ${frames.length} frames at ${FSEQ_FPS} fps (${sequence.seconds} s), gamma ${gamma}, brightness ${brightness}%, ${(fseq.length/1e6).toFixed(2)} MB`);
