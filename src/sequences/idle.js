import {BULBS,noise,hash,clamp,smooth,mix} from './field.js';
import {PROP_LAYOUT} from '../house.js';

// The idle loop: what the props do between main shows. Calm enough for the
// neighbours, and alive when you stop to look. Every pixel is painted on its
// own: each prop has a painter below with a movement that suits its shape, and
// one slow breeze crosses the whole house and lifts each prop as it passes, so
// they belong together. A prop that isn't connected yet leaves no gap in the rest.
//
// tools/sequences/inspect.mjs draws every prop's pixels over time and measures
// how fast they change; tests/sequences.test.js holds the limits.
export const IDLE_SECONDS=60;
// Brightest and dimmest a pixel gets, and the most it may change in a second (screen values).
export const IDLE_MAX=.78,IDLE_MIN=.1,IDLE_RATE=.6;
// What every pixel of a letter holds at least, so the words can always be read:
// red, green and gold letters. Red looks darker to the eye, so it gets more.
export const LETTER_BASE=[.63,.44,.47];

const TAU=2*Math.PI,T=IDLE_SECONDS;
const GOLD=[1,.74,.34],AMBER=[1,.52,.15],EMBER=[1,.27,.08],RED=[1,.13,.1],ROSE=[1,.42,.34],CREAM=[1,.88,.66],ICE=[.6,.8,1],BLUE=[.22,.4,1],PINE=[.08,.62,.26],GREEN=[.1,.95,.36],LEAF=[.45,1,.42];

// Moves through whole noise cells a loop, so it ends where it began.
const travel=(t,cells)=>cells*t/T;
// A soft cosine wave, 0 to 1; phase in turns.
const wave=phase=>.5+.5*Math.cos(TAU*phase);
// Some pixels swell up and sink back over a few seconds, each at its own moment.
function twinkle(p,t,share,length=4,seed=0){
 const at=hash(p.i,seed,7),own=length*(.75+.5*p.r3);
 if(at>=share)return 0;
 const since=(((t-p.r2*T)%T)+T)%T;
 return since<own?Math.sin(Math.PI*since/own)**2:0;
}
// The breeze: broad and slow, about 25 s from one end of the house to the other.
const breeze=(p,t)=>noise(p.x*.3-travel(t,6),p.y*.22,travel(t,4),6,4,1);

// Each painter returns [level, colour a, colour b, share of b].
const tree=PROP_LAYOUT.tree,peace=PROP_LAYOUT.peace;
const paint={
 // HAPPY HOLIDAYS: the words always read. Every pixel of every letter holds
 // the same steady base; only a warmer shade drifting through the strokes, a
 // soft sheen gliding over the words and a few slow glints come on top.
 letter(p,t){
  const own=[RED,GREEN,GOLD][p.unit%3],second=[AMBER,LEAF,CREAM][p.unit%3];
  const shade=noise(p.x*3.2-travel(t,16),p.y*5,travel(t,8),16,8,2);
  const at=(p.x-3.2)/5.2+(p.y-2.87)*.3,off=((at-travel(t,4))%1+1.5)%1-.5,sheen=Math.exp(-off*off/.007),glint=twinkle(p,t,.4,4,2);
  return [LETTER_BASE[p.unit%3]+.11*sheen+.09*glint,own,second,clamp(.6*smooth(shade*2-.6)+.4*sheen+.35*glint)];
 },
 // The two icicle strips: warm along the top, cold at the tips, with light
 // sinking slowly down the loops and frost glinting here and there.
 upper:icicles,lower:icicles,
 // Window and door outlines: candlelight wandering along the string.
 windows(p,t,air){
  const s=p.k*.1,slow=noise(s*.7-travel(t,16),0,travel(t,6),16,6,4),fine=noise(s*2.2+travel(t,50),3,travel(t,12),50,12,5);
  return [.2+.36*smooth(slow*1.6-.3)+.12*fine+.08*air,AMBER,p.k%2?ROSE:GOLD,smooth(fine*1.5-.25)];
 },
 // Ground strip: moonlit water, with pools of lamplight drifting through it.
 fence(p,t,air){
  const s=p.k*.05,a=noise(s*1.5-travel(t,10),0,travel(t,8),10,8,6),b=noise(s*2.3+travel(t,15),5,travel(t,9),15,9,7),pool=smooth(noise(s*.6-travel(t,4),9,travel(t,5),4,5,8)*3-1.25);
  return [.16+.5*a*b+.17*pool+.05*air,mixed(BLUE,ICE,smooth(a*b*3-.4)),GOLD,pool];
 },
 // Circles: soft light goes round the two rings in opposite directions through
 // leaves of uneven green, berries warm up now and then, the bow breathes.
 wreath(p,t,air){
  if(p.k>=p.n-6)return [.36+.16*wave(travel(t,6)+p.unit/2)+.06*(p.k%3),RED,ROSE,.25*air];
  const c=PROP_LAYOUT.wreaths[p.id],angle=Math.atan2(p.y-c.y,p.x-c.x)/TAU,outer=p.k>=14;
  const leaf=noise(p.x*14,p.y*14,travel(t,9),64,9,9),round=wave(angle+(outer?-1:1)*travel(t,4)+p.unit*.4)**2;
  const berry=twinkle(p,t,.4,5,1);
  return [.17+.2*leaf+.32*round+.08*air+.12*berry,mixed(PINE,LEAF,.6*round*leaf+.25*leaf),p.r1<.5?RED:GOLD,berry*.95];
 },
 // Peace sign: rings of warmth spread from the middle outward.
 peace(p,t,air){
  const dx=p.x-peace.x,dy=p.y-peace.y,r=Math.hypot(dx,dy)/peace.radius,angle=Math.atan2(dy,dx)/TAU;
  const turn=noise(angle*4+4,r*1.5,travel(t,9),4,9,10),ripple=wave(r*.7+(turn-.5)*1.3+angle-travel(t,5));
  return [.22+.26*ripple+.24*turn+.06*air,GOLD,ROSE,smooth(turn*1.8-.5)*.8];
 },
 // Candy canes: the stripes climb the cane, soft-edged, neighbours out of step.
 cane(p,t,air){
  const stripe=smooth(wave(p.k/7-travel(t,8)-p.unit*.31)*1.5-.25),glow=noise(p.k*.22-travel(t,8),p.unit*3.7,travel(t,8),8,8,11);
  return [.24+.24*glow+.13*stripe+.1*air,RED,CREAM,stripe*.8];
 },
 // Mini trees: embers. Heat rises from the foot to the tip, each tree at its own pace.
 minitree(p,t,air){
  const spot=PROP_LAYOUT.minitrees.spots[p.unit],h=(p.y-spot.y)/PROP_LAYOUT.minitrees.height;
  const heat=noise(h*1.7-travel(t,14),(p.x-spot.x)*9+p.unit*5.3,(p.z-spot.z)*9/3+travel(t,9),14,9,12);
  return [.17+.4*smooth(heat*1.7-.35)+.1*air+.1*twinkle(p,t,.3,3.5,2),RED,AMBER,smooth(heat*1.9-.6)*.85];
 },
 // Wireframe tree: two ribbons of candlelight wind slowly up the cone, over a
 // dim green, bending as they go, with a few lights that swell and sink.
 treeStrip(p,t,air){
  const angle=(p.id.slice(-2)-1)/16,h=p.y/tree.height;
  const bend=noise(angle*4,h*3,travel(t,4),4,4,13),leaf=noise(angle*16,h*14,travel(t,12),16,12,14);
  const ribbon=smooth(wave(2*angle-h*1.6+travel(t,4)+(bend-.5)*1.1)*1.45-.42),glint=twinkle(p,t,.3,4,3);
  return [.13+.13*leaf+.32*ribbon+.05*air+.2*glint*(1-ribbon*.7),mixed(PINE,AMBER,ribbon),CREAM,Math.max(glint*.8,ribbon*ribbon*.35)];
 },
 // Star: steady, with a shimmer that wanders round its points.
 star(p,t,air){
  const s=noise(p.k/p.n*6-travel(t,12),0,travel(t,10),6,10,15);
  return [.36+.24*s+.05*air,GOLD,CREAM,smooth(s*1.6-.3)];
 },
};
function icicles(p,t,air){
 const drop=[0,.6,1,1,.6][p.k%5],wind=noise(p.x*1.1-travel(t,9),p.unit*4,travel(t,7),9,7,3),fall=noise(p.y*4+travel(t,18),p.x*2.6,travel(t,8),18,8,16);
 const frost=twinkle(p,t,.35,3.5,4);
 return [.13+.24*smooth(wind*1.6-.3)+.19*smooth(fall*1.6-.3)+.05*air+.16*frost,mixed(GOLD,AMBER,1-wind),mixed(ICE,BLUE,.25+(1-fall)*.6),clamp(drop*smooth(1.25-wind*1.1)+frost*.6)];
}
function mixed(a,b,s){return [mix(a[0],b[0],s),mix(a[1],b[1],s),mix(a[2],b[2],s)];}

// Fills rgb (three screen values a bulb, in BULBS order) for time t in seconds, looped.
export function idlePixels(t,rgb=new Float32Array(BULBS.length*3)){
 t=((t%T)+T)%T;
 for(const p of BULBS){
  const o=p.i*3;if(p.hidden){rgb[o]=rgb[o+1]=rgb[o+2]=0;continue;}
  const [level,a,b,s]=paint[p.kind](p,t,breeze(p,t)),l=clamp(level,IDLE_MIN,IDLE_MAX);
  for(let c=0;c<3;c++)rgb[o+c]=l*mix(a[c],b[c],s);
 }
 return rgb;
}

export const IDLE={
 id:'idle',name:'Idle loop',seconds:IDLE_SECONDS,loop:true,
 summary:'Slow light through every pixel, between shows',
 about:`A ${IDLE_SECONDS} s loop for the hours between shows, painted pixel by pixel. The letters stay evenly lit, with a soft sheen gliding over the words, embers rise in the mini trees, stripes climb the canes, ribbons wind up the tree, the circles turn, the peace sign ripples outward, and the ground strip moves like water. One slow breeze crosses the house and lifts every prop as it passes. Nothing flashes, no prop goes dark, and the end flows into the start.`,
 pixels:idlePixels,
};
