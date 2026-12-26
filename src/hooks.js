import { OWN_CHANNELS } from './props.js';

// What holds each facade prop up (Alex, 26 Dec 2026), drilling as few holes as
// possible:
// - The upper strip and the garage eave strip hang on S-hooks over the PVC
//   gutter, one per 50 cm: nothing is drilled into the PVC.
// - The window, door and garage outlines get a stainless screw eye at every
//   corner and open end; the mounting strip keeps them straight in between.
//   A horizontal run longer than LONG_SPAN also gets one in its middle, so the
//   flexible strip doesn't sag or flap there.
// - The letters are zip-tied to two planed spruce laths (LATH), one per word.
//   Each lath is tied to screw eyes in the gaps between letters or at its bare
//   ends: 3 on a short lath, 4 on a long one.
// - The peace sign sits on the front door's glass, which can't be drilled: two
//   outdoor adhesive hooks near the top of its ring.
// The circles hang indoors and need none. kind is 'eye' (drilled), 's-hook' or 'adhesive'.
export const LONG_SPAN=1.2;
// The two laths bought at GAMMA on 23 Dec: 18 × 119 mm, 270 cm long.
export const LATH={length:2.7,height:.119,thickness:.018};
const GUTTER_SPACING=.5,LATH_OVERHANG=.08,EYE_IN=.04,LONG_LATH=2.4;
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const mid=(a,b)=>a.map((v,j)=>(v+b[j])/2);
const lerp=(a,b,t)=>a.map((v,j)=>v+(b[j]-v)*t);

// Corners and open ends of an outline, plus the middle of each long horizontal run.
function outlineEyes(path){
  const closed=dist(path[0],path.at(-1))<1e-6,out=[...(closed?path.slice(0,-1):path)];
  for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i];if(Math.abs(a[1]-b[1])<1e-6&&dist(a,b)>LONG_SPAN)out.push(mid(a,b));}
  return out;
}
// S-hooks spread evenly along a straight strip, each covering an equal share, the first and last half a gap in.
function gutterHooks([a,b]){const n=Math.ceil(dist(a,b)/GUTTER_SPACING);return Array.from({length:n},(_,k)=>lerp(a,b,(k+.5)/n));}

// The letters split into words where the gap between two letters is more than
// twice the usual one. Each word gets a lath centred on it: as long as the word
// plus a little at each end, cut down from 270 cm, or the full 270 cm with the
// end letters overhanging it when the word is longer.
function letterLaths(){
  const letters=OWN_CHANNELS.filter(c=>c.board).map(c=>{const xs=c.board.outline.map(p=>p[0]),ys=c.board.outline.map(p=>p[1]);return {id:c.id,l:Math.min(...xs),r:Math.max(...xs),y:(Math.min(...ys)+Math.max(...ys))/2,z:c.board.outline[0][2]};}).sort((p,q)=>p.l-q.l);
  const gaps=letters.slice(1).map((x,i)=>x.l-letters[i].r),usual=[...gaps].sort((p,q)=>p-q)[Math.floor(gaps.length/2)],words=[[letters[0]]];
  letters.slice(1).forEach((x,i)=>{if(gaps[i]>usual*2)words.push([]);words.at(-1).push(x);});
  return words.map(w=>{
    const span=w.at(-1).r-w[0].l,length=Math.min(LATH.length,span+2*LATH_OVERHANG),centre=(w[0].l+w.at(-1).r)/2,l=centre-length/2,r=centre+length/2;
    const y=w[0].y,z=w[0].z-.01-LATH.thickness/2;
    // Where an eye can go: in a gap between two letters, or near a lath end that no letter covers.
    const spots=w.slice(1).map((x,i)=>(w[i].r+x.l)/2);
    if(l+EYE_IN<w[0].l)spots.unshift(l+EYE_IN);
    if(r-EYE_IN>w.at(-1).r)spots.push(r-EYE_IN);
    const n=length>LONG_LATH?4:3,targets=Array.from({length:n},(_,k)=>spots[0]+(spots.at(-1)-spots[0])*k/(n-1)),eyes=[];
    for(const t of targets){const free=spots.filter(s=>!eyes.includes(s));eyes.push(free.reduce((a,b)=>Math.abs(b-t)<Math.abs(a-t)?b:a));}
    return {letters:w.map(x=>x.id),span,from:[l,y,z],to:[r,y,z],length,eyes:eyes.sort((a,b)=>a-b).map(x=>[x,y,z])};
  });
}
export const LETTER_LATHS=letterLaths();

const STRIPS=new Set(['upper','lower']);
export const HOOKS=[
  ...OWN_CHANNELS.flatMap(c=>{
    if(STRIPS.has(c.prop))return c.frames.flatMap(f=>gutterHooks(f).map(pos=>({prop:c.id,kind:'s-hook',pos})));
    if(c.prop==='windows')return c.frames.flatMap(f=>outlineEyes(f).map(pos=>({prop:c.id,kind:'eye',pos})));
    if(c.kind==='peace'){const ring=c.frames[0],xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]),x=(Math.min(...xs)+Math.max(...xs))/2,r=(Math.max(...ys)-Math.min(...ys))/2,y=Math.max(...ys)-r,z=ring[0][2];
      return [60,120].map(d=>({prop:c.id,kind:'adhesive',pos:[x+Math.cos(d*Math.PI/180)*r,y+Math.sin(d*Math.PI/180)*r,z]}));}
    return [];
  }),
  ...LETTER_LATHS.flatMap((b,i)=>b.eyes.map(pos=>({prop:`letter-lath-${i+1}`,kind:'eye',pos}))),
];
export const EYES=HOOKS.filter(h=>h.kind==='eye');
export const S_HOOKS=HOOKS.filter(h=>h.kind==='s-hook');
export const ADHESIVE=HOOKS.filter(h=>h.kind==='adhesive');
