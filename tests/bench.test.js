import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {BAGS,ROUNDS,LOG_FILE} from '../src/bench/bench.js';
import {BOXES,RUN} from '../src/wiring/boxes.js';

const log=readFileSync(new URL(`../outputs${LOG_FILE.replace('/outputs','')}`,import.meta.url),'utf8').trim().split('\n').slice(1).map(l=>l.split(','));
test('the bench page\'s bags add up to the strings in the test log',()=>{
 assert.equal(BAGS.reduce((s,b)=>s+b.strings,0),log.length);
 assert.equal(BAGS.reduce((s,b)=>s+b.pixels,0),log.reduce((s,r)=>s+Number(r[1]),0));
});
test('every string is first tested in the round and on the port the log gives it',()=>{
 // Round 1 is S01–S08, one per port; later rounds list every chain on its own port.
 const chains=ROUNDS.flatMap(x=>x.round===1?Array.from({length:8},(_,i)=>({round:1,port:String(i+1),labels:[`S0${i+1}`]})):[{round:x.round,port:x.port,labels:x.chain.split(' → ')}]);
 for(const [label,,round,port] of log)assert.ok(chains.some(c=>c.round===Number(round)&&c.port===port&&c.labels.includes(label)),`${label}: round ${round}, port ${port}`);
});
test('the diagrams on the bench and wiring pages are in public/',()=>{
 for(const f of ['bench-wiring.svg',...BOXES.map(b=>b.img.split('/').pop())])assert.ok(existsSync(new URL(`../public/media/diagrams/${f}`,import.meta.url)),f);
 assert.ok(RUN.every(r=>r.m>0));
 const svg=readFileSync(new URL('../public/media/diagrams/bench-wiring.svg',import.meta.url),'utf8');
 assert.doesNotMatch(svg,/([0-9a-f]{2}:){5}[0-9a-f]{2}/i,'no MAC addresses in a public repo');
});
