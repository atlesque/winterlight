// The garden box drawn to scale (wiring.html, "Inside the boxes"). Millimetres
// on the mounting plate, drawn at 2.4 px per mm. Wire numbers match
// src/wiring/boxes.js.
import {drawing,PORT_COLOURS} from './kit.js';

export function gardenDrawing(){
 const S=2.4,OX=80,OY=70;
 const k=drawing(1720,1500,'Garden box');
 const X=mm=>OX+mm*S,Y=mm=>OY+mm*S,P=[25,25];
 const px=x=>X(P[0]+x),py=y=>Y(P[1]+y);
 const pts=a=>a.map(([x,y])=>[px(x),py(y)]);
 // Traces
 const T=(id,n)=>k.trace(id,n);
 T('mains','230 V: the feed from the garage, the gel box and both supply tails');
 T('a58','PSU A → F1 (10 A) → the Baldrick\'s right input, ports 5–8');
 T('b14','PSU B → F5 (20 A) → the Baldrick\'s left input, ports 1–4');
 T('tie','0 V tie between the two supplies');
 T('lan','Network: Cat6 from the garage to the Baldrick');
 const INJ={i1:['mini tree 4','F2','PSU A'],i2:['mini tree 7','F3','PSU A'],i3:['mini tree 10','F4','PSU A'],i4:['tree strip 8','F6','PSU B'],i5:['tree strip 15','F7','PSU B']};
 for(const [id,[n,f,s]] of Object.entries(INJ))T(id,`Power injection at ${n}: ${s} → ${f} → injection tail`);
 const PORT={1:['canes','b14'],3:['ground strip','b14'],4:['tree','b14'],5:['mini trees','a58']};
 for(const [p,[n,b]] of Object.entries(PORT))T(`p${p}`,`Port ${p} (${n}): data tail from its gland, powered from ${b==='a58'?'PSU A through F1':'PSU B through F5'}`);
 // Box, plate, grid, dimensions
 k.rect(X(0),Y(0),300*S,400*S,{rx:16,cls:'shell'});
 k.rect(X(6),Y(6),288*S,388*S,{rx:12,cls:'shell-in'});
 k.rect(px(0),py(0),250*S,350*S,{cls:'plate'});
 for(let g=50;g<250;g+=50)k.line(px(g),py(0),px(g),py(350),{cls:'grid'});
 for(let g=50;g<350;g+=50)k.line(px(0),py(g),px(250),py(g),{cls:'grid'});
 k.line(X(0),Y(-9),X(300),Y(-9),{cls:'dim'});k.text(X(150),Y(-12),'300 mm',{anchor:'middle',size:14,cls:'tx muted'});
 k.line(X(-9),Y(0),X(-9),Y(400),{cls:'dim'});k.text(X(-13),Y(200),'400 mm',{anchor:'middle',size:14,cls:'tx muted',rotate:-90});
 const TY=196,BOT=TY+14;
 const psu=(x0,name,lines,o,tnets)=>{
  k.rect(px(x0),py(5),115*S,205*S,{rx:5,cls:'psu',...o});
  for(let i=0;i<7;i++)k.line(px(x0+14),py(22+i*15),px(x0+101),py(22+i*15),{cls:'vent'});
  k.text(px(x0+57.5),py(138),name,{anchor:'middle',size:22,weight:700});
  k.text(px(x0+57.5),py(147),'LRS-350-12 · 215 × 115 × 30',{anchor:'middle',size:13,cls:'tx muted'});
  lines.forEach((l,i)=>k.text(px(x0+57.5),py(158+i*8),l,{anchor:'middle',size:13}));
  const labs=['L','N','⏚','−V','−V','−V','+V','+V','+V'],cl=['term-ac','term-ac','term-pe','term-neg','term-neg','term-neg','term-pos','term-pos','term-pos'];
  return labs.map((l,i)=>{const tx=x0+14.5+i*86/9;k.rect(px(tx),py(TY),86/9*S,14*S,{cls:`term ${cl[i]}`,nets:tnets[i],label:`${name} terminal ${l}`});k.text(px(tx+86/18),py(TY+9),l,{anchor:'middle',size:12,nets:tnets[i]});return tx+86/18;});
 };
 const TA=psu(3,'PSU A',['port 5: mini trees','+ injections at mini trees 4, 7, 10','600 px · 180 W max (52%)'],{hl:['mains','a58','i1','i2','i3','tie'],label:'PSU A'},
  [['mains'],['mains'],['mains'],['a58'],['tie'],['i1','i2','i3'],['a58'],['i1'],['i2','i3']]);
 const TB=psu(132,'PSU B',['ports 1, 3, 4: canes, ground strip, tree','+ injections at tree strips 8, 15','620 px · 186 W max (53%)'],{hl:['mains','b14','i4','i5','tie'],label:'PSU B'},
  [['mains'],['mains'],['mains'],['b14'],['tie'],['i4','i5'],['b14'],['i4'],['i5']]);
 // Fuse holders, upright
 const holder=(x0,y0,fuses,title,hl)=>{
  k.rect(px(x0),py(y0),38*S,92*S,{rx:4,cls:'holder',hl,label:title});
  k.text(px(x0+19),py(y0-2),title,{anchor:'middle',size:12,weight:700});
  const pos={};
  for(let i=0;i<6;i++){
   const fy=y0+5+i*14.2,f=fuses[i];
   k.rect(px(x0+9),py(fy),20*S,11*S,{cls:f?'fuse':'fuse-empty',nets:f?.[2],label:f&&`Fuse ${f[0]}, ${f[1]}`});
   if(f){k.text(px(x0+19),py(fy+7.6),`${f[0]} ${f[1]}`,{anchor:'middle',size:12,weight:700,cls:'tx on-fuse',nets:f[2]});pos[f[0]]=[x0,x0+38,fy+5.5];}
  }
  return pos;
 };
 const HA=holder(4,236,[['F1','10A',['a58']],['F2','7.5',['i1']],['F3','7.5',['i2']],['F4','7.5',['i3']]],'SD-6 · PSU A',['a58','i1','i2','i3']);
 const HB=holder(208,236,[['F5','20A',['b14']],['F6','7.5',['i4']],['F7','5A',['i5']]],'SD-6 · PSU B',['b14','i4','i5']);
 // Baldrick
 const bx=67,by=272,ports=['p1','p3','p4','p5'];
 k.rect(px(bx),py(by),117*S,74*S,{rx:6,cls:'baldrick',hl:['a58','b14','lan',...ports],label:'Baldrick 8, garden controller'});
 k.text(px(bx+58.5),py(by+34),'Baldrick 8',{anchor:'middle',size:20,weight:700,cls:'tx on-board'});
 k.text(px(bx+58.5),py(by+43),'117 × 74 mm · 192.168.1.202',{anchor:'middle',size:12,cls:'tx on-board-muted'});
 const JL=[bx+12,by],JR=[bx+105,by];
 [[JL,'IN ports 1–4',{nets:['b14'],hl:['b14','p1','p3','p4']}],[JR,'IN ports 5–8',{nets:['a58'],hl:['a58','p5']}]].forEach(([[jx,jy],t,o])=>{
  k.rect(px(jx-9),py(jy+2),18*S,9*S,{cls:'jack',...o,label:`Baldrick input, ${t.slice(3)}`});k.text(px(jx),py(jy+17),t,{anchor:'middle',size:10,cls:'tx on-board',...o});
 });
 const PORTX=Array.from({length:8},(_,i)=>bx+8+i*14.4);
 const used={0:PORT_COLOURS[1],2:PORT_COLOURS[5],3:'#f07167',4:'#e6e96b'};
 PORTX.forEach((qx,i)=>{
  const p=i+1,o=used[i]?{nets:[`p${p}`],hl:[`p${p}`,PORT[p][1]],label:`Port ${p}, ${PORT[p][0]}`}:{};
  k.rect(px(qx-5),py(by+62),10*S,10*S,{cls:used[i]?'port-used':'port-free',fill:used[i],...o});
  k.text(px(qx),py(by+69.5),p,{anchor:'middle',size:11,cls:'tx on-port',...o});
 });
 k.rect(px(bx+117-12),py(by+40),12*S,14*S,{cls:'lan-sock',nets:['lan'],label:'Baldrick LAN socket'});
 k.text(px(bx+117-14),py(by+49),'LAN',{anchor:'end',size:10,cls:'tx on-board'});
 // Wires: id, points (mm), class, width, nets, label
 const W=(id,points,cls,sw,nets,label,tag,hl)=>{k.path(pts(points),{cls,sw,nets,hl,label:`${id}: ${label}`,wire:id});if(tag)k.tag(px(tag[0]),py(tag[1]),id,{nets,hl,label:`${id}: ${label}`,tone:cls});};
 const gx=-18,gy=326;
 W('M2',[[gx+12,gy],[gx+12,217],[TA[0],217],[TA[0],BOT]],'w-mains',7,['mains'],'gel box → PSU A L, N, ⏚, H07RN-F 3G1.5, 230 V',[gx+4,240]);
 W('M3',[[gx+20,gy],[gx+20,221],[TB[0],221],[TB[0],BOT]],'w-mains',7,['mains'],'gel box → PSU B L, N, ⏚, H07RN-F 3G1.5, 230 V',[115,219.5]);
 k.rect(px(gx),py(gy),56*S,30*S,{rx:7,cls:'gelbox',nets:['mains'],label:'WAGO gel box: the mains joint, L, N and ⏚'});
 ['w-brown','w-blue','w-pe'].forEach((c,i)=>k.rect(px(gx+5+i*16.5),py(gy+6),13*S,15*S,{cls:`wago ${c}`,nets:['mains']}));
 k.text(px(gx+28),py(gy+27.5),'gel box · 3 Wagos',{anchor:'middle',size:11,cls:'tx on-board'});
 const inA=HA.F1[1],inB=HB.F5[0];
 W('D1',[[TA[6],BOT],[TA[6],240],[inA+6,240],[inA+6,HA.F1[2]],[inA,HA.F1[2]]],'w-pos',4,['a58'],'PSU A +V → F1, red 4 mm²',[TA[6]+2,247],['a58','p5']);
 W('D2',[[inA,HA.F1[2]+3],[inA+3,HA.F1[2]+3],[inA+3,262],[JR[0],262],[JR[0],by+2]],'w-pos',4,['a58'],'F1 → Baldrick input for ports 5–8, +12 V fused 10 A',[150,259.5],['a58','p5']);
 W('D3',[[TA[3],BOT],[TA[3],230],[JR[0]+5,230],[JR[0]+5,by+2]],'w-neg',4,['a58'],'PSU A −V → Baldrick input for ports 5–8, 0 V',[140,229],['a58','p5']);
 W('D4',[[TA[7],BOT],[TA[7],244],[inA+9,244],[inA+9,HA.F2[2]],[inA,HA.F2[2]]],'w-pos',4,['i1'],'PSU A +V → F2, red 4 mm²');
 W('D5',[[TA[8],BOT],[TA[8],249]],'w-pos',4,['i2','i3'],'PSU A +V → Wago W+A, red 4 mm²');
 k.rect(px(TA[8]-5),py(248),10*S,9*S,{cls:'wago-tag pos',nets:['i2','i3'],label:'Wago W+A'});k.text(px(TA[8]),py(254.5),'W+A',{anchor:'middle',size:10,weight:700,cls:'tx on-wago'});
 W('D6',[[TA[8],257],[TA[8],HA.F3[2]],[inA,HA.F3[2]]],'w-pos',3,['i2'],'W+A → F3, red 4 mm²');
 W('D7',[[TA[8]+2,257],[TA[8]+2,HA.F4[2]],[inA,HA.F4[2]]],'w-pos',3,['i3'],'W+A → F4, red 4 mm²');
 W('D8',[[TB[6],BOT],[TB[6],HB.F5[2]],[inB,HB.F5[2]]],'w-pos',4,['b14'],'PSU B +V → F5, red 4 mm²',[TB[6]-14,232],['b14','p1','p3','p4']);
 W('D9',[[inB,HB.F5[2]+3],[inB-6,HB.F5[2]+3],[inB-6,258],[JL[0],258],[JL[0],by+2]],'w-pos',4,['b14'],'F5 → Baldrick input for ports 1–4, +12 V fused 20 A',[95,255.5],['b14','p1','p3','p4']);
 W('D10',[[TB[3],BOT],[TB[3],226],[JL[0]-5,226],[JL[0]-5,by+2]],'w-neg',4,['b14'],'PSU B −V → Baldrick input for ports 1–4, 0 V',[150,224.5],['b14','p1','p3','p4']);
 W('D11',[[TB[7],BOT],[TB[7],HB.F6[2]],[inB,HB.F6[2]]],'w-pos',4,['i4'],'PSU B +V → F6, red 4 mm²');
 W('D12',[[TB[8],BOT],[TB[8],HB.F7[2]],[inB,HB.F7[2]]],'w-pos',4,['i5'],'PSU B +V → F7, red 4 mm²');
 W('D13',[[TA[4],BOT],[TA[4],213.5],[TB[4],213.5],[TB[4],BOT]],'w-neg',4,['tie'],'0 V tie between PSU A and PSU B, black 4 mm²',[98,212.5]);
 W('D14',[[TA[5],BOT],[TA[5],236],[46,236],[46,318]],'w-neg',3,['i1','i2','i3'],'PSU A −V → Wago W−A, the injection returns');
 k.rect(px(41),py(318),10*S,9*S,{cls:'wago-tag neg',nets:['i1','i2','i3'],label:'Wagos W−A and W−A2: injection returns for mini trees 4, 7 and 10'});k.text(px(46),py(324.5),'W−A',{anchor:'middle',size:10,weight:700,cls:'tx on-wago'});
 W('D15',[[TB[5],BOT],[TB[5],236],[201,236],[201,318]],'w-neg',3,['i4','i5'],'PSU B −V → Wago W−B, the injection returns');
 k.rect(px(196),py(318),10*S,9*S,{cls:'wago-tag neg',nets:['i4','i5'],label:'Wago W−B: injection returns for tree strips 8 and 15'});k.text(px(201),py(324.5),'W−B',{anchor:'middle',size:10,weight:700,cls:'tx on-wago'});
 k.wires.D16=['i2','i3'];
 // Glands as drilled (box coordinates, seen from the front): the first drilling
 // template's 7 + 6 slots at a 32 mm pitch with the row ends blank, plus a third
 // row of two. Rows 34, 62 and 90 mm from the outside back edge.
 const ROWS=[34,62,90];
 const GL=[['blank',246,0],['LAN',214,0],['D-5',182,0],['D-4',150,0],['D-3',118,0],['D-1',86,0],['pilot',54,0],
  ['blank',230,1],['I4',198,1],['I3',166,1],['I2',134,1],['I1',102,1],['blank',70,1],
  ['I5',182,2],['M',118,2]];
 const gxm=b=>b-25,BK=Object.fromEntries(GL.map(([g,x])=>[g,x])),FR=BK;
 // Data tails
 [['D-1',0],['D-3',2],['D-4',3],['D-5',4]].forEach(([g,i])=>{
  const p=i+1,x=gxm(BK[g]);
  k.path(pts([[x,372],[x,358],[PORTX[i],352],[PORTX[i],by+72]]),{cls:'w-data',sw:5,stroke:used[i],nets:[`p${p}`],hl:[`p${p}`,PORT[p][1]],label:`Data tail, port ${p} (${PORT[p][0]}): xConnect 18 AWG, G · D · + into the port plug`,wire:`P${p}`});
 });
 // Injection tails, from the gland to the fuse's output side
 const inj=(id,glx,f,H,side)=>{
  const x=gxm(glx),fy=H[f][2],sx=side==='L'?H[f][0]:H[f][1],edge=side==='L'?-10:256;
  k.path(pts([[x,372],[x,362],[edge,362],[edge,fy],[sx,fy]]),{cls:'w-inj',sw:3,nets:[id],label:`Injection tail ${INJ[id][0]}: + core → ${f}, ground core → ${side==='L'?'W−A':'W−B'}`,wire:id.toUpperCase()});
 };
 inj('i1',BK.I1,'F2',HA,'L');inj('i2',FR.I2,'F3',HA,'L');inj('i3',FR.I3,'F4',HA,'L');inj('i4',BK.I4,'F6',HB,'R');inj('i5',FR.I5,'F7',HB,'R');
 // Network and mains feed
 const lx=gxm(FR.LAN);
 k.path(pts([[lx,372],[lx,366],[192,366],[192,by+47],[bx+117,by+47]]),{cls:'w-net',sw:5,nets:['lan'],label:'Cat6 from the garage, field plug fitted inside the box',wire:'LAN'});
 k.path(pts([[gxm(BK.M),372],[gxm(BK.M),368],[gx+28,368],[gx+28,gy+30]]),{cls:'w-mains',sw:10,nets:['mains'],label:'M1: mains feed from the garage, H07RN-F 3G2.5, 230 V',wire:'M1'});
 // Box bottom from below, to scale
 const gyb=418,DEPTH=170;
 k.text(X(0),Y(gyb)-10,'Box bottom from below: 11 M20 glands as drilled (back row nearest the wall)',{size:16,weight:700});
 k.rect(X(0),Y(gyb),300*S,DEPTH*S,{rx:10,cls:'shell'});
 k.text(X(150),Y(gyb+DEPTH)-10,'door side',{anchor:'middle',size:13,cls:'tx muted'});
 k.text(X(4),Y(gyb)+18,'wall side',{size:13,cls:'tx muted'});
 const G={M:['mains 3G2.5','#ff9a2e',['mains']],I1:['injection mini tree 4','#e6e96b',['i1']],I2:['injection mini tree 7','#e6e96b',['i2']],I3:['injection mini tree 10','#e6e96b',['i3']],I4:['injection tree strip 8','#f07167',['i4']],I5:['injection tree strip 15','#f07167',['i5']],'D-1':['data port 1, canes',PORT_COLOURS[1],['p1']],'D-3':['data port 3, ground strip',PORT_COLOURS[5],['p3']],'D-4':['data port 4, tree','#f07167',['p4']],'D-5':['data port 5, mini trees','#e6e96b',['p5']],LAN:['network, Cat6','#4a9dff',['lan']]};
 for(const [g,cx,r] of GL){
  const yy=gyb+ROWS[r];
  if(g==='pilot'){k.circle(X(cx),Y(yy),1.75*S,{cls:'gland-pilot',label:'Pilot hole only, sealed with silicone'});continue;}
  if(g==='blank'){
   k.circle(X(cx),Y(yy),10*S,{cls:'gland-blank',label:'Blank hole: too close to the inner wall for a locknut, closed with a printed push-in plug'});
   k.line(X(cx-6),Y(yy-6),X(cx+6),Y(yy+6),{cls:'gland-blank'});k.line(X(cx-6),Y(yy+6),X(cx+6),Y(yy-6),{cls:'gland-blank'});
   continue;
  }
  const [lab,c,nets]=G[g],o={nets,hl:nets[0].startsWith('p')?[nets[0],PORT[nets[0].slice(1)][1]]:nets,label:`Gland ${g}: ${lab}`};
  k.circle(X(cx),Y(yy),11*S,{cls:'gland',stroke:c,sw:4,...o});
  k.text(X(cx),Y(yy)+5,g,{anchor:'middle',size:13,weight:700,cls:'tx on-board',...o});
 }
 k.line(X(150),Y(gyb+ROWS[0]-17),X(150),Y(gyb+ROWS[2]+17),{cls:'dim'});
 // Notes column
 const LX=850;
 k.text(LX,95,'Wire colours and voltages',{size:21,weight:700});
 [['w-mains',7,'230 V AC · H07RN-F rubber cable: brown L, blue N, green/yellow earth'],['w-pos',4,'+12 V DC · red 4 mm² wire'],['w-neg',4,'0 V · black 4 mm² wire'],['w-inj',3,'Injection tails: xConnect 18 AWG, + core to the fuse, ground to W−A/W−B'],['w-data',5,'Data tails: xConnect 18 AWG, G · D · + into the port plug (colour = port)'],['w-net',5,'Network: Cat6 burial cable, field plug fitted inside the box']]
  .forEach(([c,w,t],i)=>{const y=125+i*27;k.path([[LX,y],[LX+52,y]],{cls:c,sw:w,...(c==='w-data'?{stroke:'#e6e96b'}:{})});k.text(LX+64,y+5,t,{size:14});});
 k.text(LX,310,'Layout',{size:21,weight:700});
 ['Supplies flat at the top, terminals down, 14 mm apart.','Fuse holders upright below each supply, inputs facing the supply.','Baldrick at the bottom, ports facing the glands, so the 50 cm','pigtail tails reach with slack. Mains joint in a spare WAGO gel box','in the bottom-left corner; the feed comes up from gland M.','Mains crosses the 12 V wires only in the band under the supplies;','keep the rubber sheath on up to 3 cm from the terminals.'].forEach((t,i)=>k.text(LX,338+i*22,t,{size:15}));
 k.text(LX,510,'One chain, one supply',{size:21,weight:700,cls:'tx warn'});
 ['The Baldrick\'s left input feeds ports 1–4, the right one ports 5–8.','Each chain and its injections must sit on the same supply, so the','mini trees move from port 2 to port 5: 600 pixels, start channel 1861.','The show file stays as it is. D13 ties the two 0 V sides together.'].forEach((t,i)=>k.text(LX,538+i*22,t,{size:15}));
 k.text(LX,650,'Estimates to check on the real parts',{size:17,weight:700,cls:'tx muted'});
 ['SD-6 size (drawn 38 × 92 mm), where the Baldrick\'s power inputs,','ports and LAN socket sit, and the plate size. Lay the parts out','on the plate before drilling; the wiring order stays the same.'].forEach((t,i)=>k.text(LX,674+i*20,t,{size:14,cls:'tx muted'}));
 return k;
}
