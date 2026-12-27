import {OWN_CHANNELS} from '../props.js';

// What generated sequences are built from: every pixel of our house with its
// place on its prop, and noise that repeats, so motion can wander like
// something alive and still loop without a seam.
//
// Colours are screen values from 0 to 1, as in a photo of the house. The 3D
// scene and the Falcon Player export both put them through SCREEN_GAMMA, so
// what you see on the page is what the pixels do.
export const SCREEN_GAMMA=2.2;

// A repeatable random number from 0 to 1 for a whole-number key.
export function hash(a,b=0,c=0){
 let h=Math.imul(a|0,374761393)^Math.imul(b|0,668265263)^Math.imul(c|0,1274126177);
 h=Math.imul(h^h>>>13,1274126177);h=Math.imul(h^h>>>15,2246822519);
 return ((h^h>>>16)>>>0)/4294967296;
}

// Every pixel in OWN_CHANNELS order, which is also the 3D scene's bulb order.
// k and n are its number on the prop and the prop's pixel count, unit is the
// prop's number among its kind.
const units={};
export const BULBS=OWN_CHANNELS.flatMap((c,channel)=>{
 const unit=units[c.kind]=(units[c.kind]??-1)+1;
 return c.bulbs.map((b,k)=>({channel,id:c.id,kind:c.kind==='strip'?c.id:c.kind,unit,k,n:c.bulbs.length,x:b.pos[0],y:b.pos[1],z:b.pos[2],color:b.color,hidden:!!b.hidden}));
}).map((b,i)=>({...b,i,r1:hash(i,1),r2:hash(i,2),r3:hash(i,3)}));

const mod=(a,n)=>((a%n)+n)%n;
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
export const mix=(a,b,t)=>a+(b-a)*t;

// Smooth 3D noise from 0 to 1, averaging about a half. x repeats every px
// cells and z every pz cells, both whole numbers. To let it drift, move x by a
// multiple of px over the loop; to let it change in place, move z by pz.
const GRAD=[[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]];
const fade=t=>t*t*t*(t*(t*6-15)+10);
export function noise(x,y,z,px,pz,seed=0){
 const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z),fx=x-X,fy=y-Y,fz=z-Z,u=fade(fx),v=fade(fy),w=fade(fz);
 const corner=(i,j,k)=>{const g=GRAD[Math.floor(hash(mod(X+i,px)+seed*131,Y+j,mod(Z+k,pz))*12)];return g[0]*(fx-i)+g[1]*(fy-j)+g[2]*(fz-k);};
 const plane=k=>mix(mix(corner(0,0,k),corner(1,0,k),u),mix(corner(0,1,k),corner(1,1,k),u),v);
 return clamp(.5+.62*mix(plane(0),plane(1),w));
}
