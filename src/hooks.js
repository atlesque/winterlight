import { OWN_CHANNELS } from './props.js';

// Where the screw eyes (and the garage eave's screw hooks) go on the facade,
// by the runbook's rule (src/runbook/runbook.js): one per 50 cm along the upper
// strip, the eave strip and the window and door outlines, spread evenly over
// each run; two per letter, near the top of its board; two for the peace sign.
// The circles hang indoors and need none.
const SPACING=.5;
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
// n points spread evenly along a polyline, each covering an equal share of it:
// on an open run the first and last sit half a gap in from the ends.
function spread(path,n){
  const closed=dist(path[0],path.at(-1))<1e-6,len=path.slice(1).reduce((s,p,i)=>s+dist(path[i],p),0);
  const gap=len/n,out=[];
  for(let k=0;k<n;k++){
    let d=(k+(closed?0:.5))*gap;
    for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],l=dist(a,b);
      if(d<=l+1e-9||i===path.length-1){const t=Math.min(1,d/l);out.push(a.map((v,j)=>v+(b[j]-v)*t));break;}
      d-=l;}
  }
  return out;
}
const STRIPS=new Set(['upper','lower','windows']);
export const HOOKS=OWN_CHANNELS.flatMap(c=>{
  if(STRIPS.has(c.prop))return c.frames.flatMap(f=>{const len=f.slice(1).reduce((s,p,i)=>s+dist(f[i],p),0);return spread(f,Math.ceil(len/SPACING)).map(pos=>({prop:c.id,pos}));});
  if(c.board){const xs=c.board.outline.map(p=>p[0]),ys=c.board.outline.map(p=>p[1]),z=c.board.outline[0][2],l=Math.min(...xs),r=Math.max(...xs),top=Math.max(...ys);
    return [.25,.75].map(f=>({prop:c.id,pos:[l+(r-l)*f,top-.03,z]}));}
  if(c.kind==='peace'){const ring=c.frames[0],xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]),x=(Math.min(...xs)+Math.max(...xs))/2,r=(Math.max(...ys)-Math.min(...ys))/2,y=Math.max(...ys)-r,z=ring[0][2];
    return [60,120].map(d=>({prop:c.id,pos:[x+Math.cos(d*Math.PI/180)*r,y+Math.sin(d*Math.PI/180)*r,z]}));}
  return [];
});
