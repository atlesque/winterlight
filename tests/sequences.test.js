import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {IDLE,IDLE_SECONDS,IDLE_MAX,IDLE_MIN,idleFrame} from '../src/sequences/idle.js';
import {SEQUENCES} from '../src/sequences/index.js';
import {OWN_CHANNELS} from '../src/props.js';
import {renderSequence,decodeFseq} from '../src/software/fseq.js';
import {FSEQ_FPS,TOTAL_CHANNELS} from '../src/software/plan.js';

const FPS=40,frames=Array.from({length:IDLE_SECONDS*FPS},(_,k)=>{const f=idleFrame(k/FPS);return {states:[...f.states],levels:[...f.levels]};});

test('the idle loop is the first sequence and lasts under a minute',()=>{
 assert.equal(SEQUENCES[0],IDLE);
 assert.ok(IDLE.loop&&IDLE_SECONDS>=30&&IDLE_SECONDS<=60);
});

test('every prop glows the whole loop, softly, in its own colours',()=>{
 frames.forEach(({states,levels},k)=>OWN_CHANNELS.forEach((c,i)=>{
  assert.ok(states[i]>0,`${c.id} dark at frame ${k}`);
  assert.ok(levels[i]>=IDLE_MIN&&levels[i]<=IDLE_MAX,`${c.id} at ${levels[i]}%`);
  if(c.palette!=='multi')assert.equal(states[i],1,`${c.id} is single colour`);
 }));
});

test('nothing jumps: brightness moves at most a little per frame, also from the last frame to the first',()=>{
 for(let k=0;k<frames.length;k++){
  const a=frames[k],b=frames[(k+1)%frames.length];
  OWN_CHANNELS.forEach((c,i)=>assert.ok(Math.abs(a.levels[i]-b.levels[i])<=2,`${c.id} frame ${k}: ${a.levels[i]} → ${b.levels[i]}`));
 }
});

test('the floor strips only change colour while dim',()=>{
 for(let k=0;k<frames.length;k++){
  const a=frames[k],b=frames[(k+1)%frames.length];
  OWN_CHANNELS.forEach((c,i)=>{if(a.states[i]!==b.states[i])assert.ok(Math.max(a.levels[i],b.levels[i])<=20,`${c.id} swaps colour at ${a.levels[i]}%`);});
 }
});

test('the committed idle.fseq matches the sequence',()=>{
 const file=decodeFseq(readFileSync(new URL('../outputs/fpp/idle.fseq',import.meta.url)));
 const fresh=renderSequence(IDLE);
 assert.equal(file.channels,TOTAL_CHANNELS);
 assert.equal(file.count,IDLE_SECONDS*FSEQ_FPS);
 for(const k of [0,317,960,1919])assert.deepEqual([...file.frame(k)],[...fresh[k]],`frame ${k}`);
});
