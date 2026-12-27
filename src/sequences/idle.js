import {OWN_CHANNELS} from '../props.js';

// The idle loop: what the props do between main shows. Slow and soft, so it
// doesn't bother the neighbours or pull people in, but stays pleasant to walk
// past. Every prop has its own gentle part, so the loop still looks complete
// with only some of the props built and connected.
//
// Rules it keeps: nothing ever goes fully dark or flashes, no prop rises above
// IDLE_MAX, every change takes seconds, and each movement repeats a whole number
// of times in IDLE_SECONDS, so the last frame flows into the first.
export const IDLE_SECONDS=48;
export const IDLE_MAX=70,IDLE_MIN=12;

const TAU=2*Math.PI;
// 0 → 1 → 0 once per period, as a soft cosine; phase in periods.
const swell=(t,period,phase=0)=>.5-.5*Math.cos(TAU*(t/period-phase));
const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};

const byId=id=>OWN_CHANNELS.findIndex(c=>c.id===id);
const ofKind=kind=>OWN_CHANNELS.map((c,i)=>({c,i})).filter(x=>x.c.kind===kind);
// Props listed left to right as seen from the street, so a wave travels along the house.
const leftToRight=list=>list.map(x=>({...x,x:x.c.bulbs.reduce((s,b)=>s+b.pos[0],0)/x.c.bulbs.length})).sort((a,b)=>a.x-b.x);

const UPPER=byId('upper'),LOWER=byId('lower'),WINDOWS=byId('windows'),FENCE=byId('fence'),PEACE=byId('peace'),STAR=byId('tree-star');
const LETTERS=leftToRight(ofKind('letter'));
const CANES=leftToRight(ofKind('cane'));
const MINITREES=leftToRight(ofKind('minitree'));
const WREATHS=leftToRight(ofKind('wreath'));
const TREE=ofKind('treeStrip').map(x=>({...x,theta:x.c.model.theta}));

const YELLOW=1,BLUE=2,BOTH=3;

// The two floor strips trade colours twice a loop: the upper one warm yellow
// while the lower one is blue, then the other way round. Each swap happens at
// the bottom of a slow dip, so the colour never jumps while it is bright.
const SWAP=IDLE_SECONDS/2,DIP=4;
function floorStrip(t,startYellow){
 const half=Math.floor(t/SWAP)%2,colour=(half===0)===startYellow?YELLOW:BLUE;
 const fromSwap=Math.min(t%SWAP,SWAP-t%SWAP);
 return [colour,18+30*smooth(fromSwap/DIP)];
}

// Fills states (colour per channel: 1 yellow, 2 blue, 3 both, or 1 for a
// single-colour prop) and levels (0–100) for time t in seconds, looped.
export function idleFrame(t,states=new Uint8Array(OWN_CHANNELS.length),levels=new Uint8Array(OWN_CHANNELS.length)){
 t=((t%IDLE_SECONDS)+IDLE_SECONDS)%IDLE_SECONDS;
 states.fill(0);levels.fill(0);
 const set=(i,state,level)=>{if(i<0)return;states[i]=state;levels[i]=Math.round(Math.min(IDLE_MAX,Math.max(IDLE_MIN,level)));};

 // House strips: the floors trade yellow and blue, the window outlines and the
 // ground strip breathe slowly in both colours and warm yellow.
 set(UPPER,...floorStrip(t,true));
 set(LOWER,...floorStrip(t,false));
 set(WINDOWS,BOTH,24+14*swell(t,IDLE_SECONDS,.25));
 set(FENCE,YELLOW,26+16*swell(t,IDLE_SECONDS/2));
 // Letters: a soft glow drifts across HAPPY HOLIDAYS, three times a loop.
 LETTERS.forEach(({i},k)=>set(i,1,16+50*swell(t,16,k/LETTERS.length)));
 // The two circles breathe in turn, one filling as the other fades.
 WREATHS.forEach(({i},k)=>set(i,1,20+42*swell(t,24,k/2)));
 // The peace sign rises and settles once a loop.
 set(PEACE,1,24+40*swell(t,IDLE_SECONDS,.5));
 // Candy canes and mini trees: slow waves along the street edge and the bushes,
 // the canes one way, the trees the other.
 CANES.forEach(({i},k)=>set(i,1,16+46*swell(t,16,k/CANES.length)));
 MINITREES.forEach(({i},k)=>set(i,1,16+48*swell(t,24,-k/MINITREES.length*2)));
 // Wireframe tree: a soft light turns slowly round the cone, once every 16 s,
 // under a star that glows steadily and breathes a little.
 TREE.forEach(({i,theta})=>{const facing=.5+.5*Math.cos(theta-TAU*t/16);set(i,1,18+50*facing*facing);});
 set(STAR,1,56+12*swell(t,16));
 return {states,levels};
}

export const IDLE={
 id:'idle',name:'Idle loop',seconds:IDLE_SECONDS,loop:true,
 summary:'Slow, soft waves over every prop, between shows',
 about:`A ${IDLE_SECONDS} s loop for the hours between shows. Every prop moves on its own gentle cycle, from ${IDLE_MIN}% to at most ${IDLE_MAX}% brightness: waves drift across the letters, canes and mini trees, the circles and the peace sign breathe, a soft light turns round the tree under a steady star, and the floor strips trade yellow and blue in slow dips. Nothing flashes or goes dark, and the end flows into the start, so it can loop all evening with only some props connected.`,
 frame:idleFrame,
};
