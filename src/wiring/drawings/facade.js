// The facade board in the garage drawn to scale (wiring.html, "Inside the
// boxes"). Millimetres on a 600 × 400 mm plywood board, drawn at 1.55 px per
// mm. Wire numbers match src/wiring/boxes.js.
import {drawing,PORT_COLOURS as PC} from './kit.js';

export function facadeDrawing(){
 const S=1.55,OX=70,OY=80;
 const k=drawing(1720,910,'Facade board');
 const px=x=>OX+x*S,py=y=>OY+y*S,pts=a=>a.map(([x,y])=>[px(x),py(y)]);
 const PORT={1:['upper strip','a14'],2:['lower strip','a14'],3:['windows','a14'],4:['peace sign','a14'],5:['HAPPY HOLIDAYS letters','b58'],6:['Christmas circles','b58']};
 const INJ={iu:['upper strip','F2','PSU A','W−A'],iw:['windows','F3','PSU A','W−A'],fm:['the FM transmitter','F4','PSU A','W−A2'],iP:['letter P','F6','PSU B','W−B'],iL:['letter L','F7','PSU B','W−B'],iS:['letter S','F8','PSU B','W−B2']};
 k.trace('mains','230 V: RCD, power strip and the two supply leads');
 k.trace('a14','PSU A → F1 (20 A) → the Baldrick\'s left input, ports 1–4');
 k.trace('b58','PSU B → F5 (10 A) → the Baldrick\'s right input, ports 5–8');
 k.trace('tie','0 V tie between the two supplies');
 k.trace('lan','Network: Pi 4, Baldrick, switch, router and the Cat6 to the garden box');
 k.trace('garden','The garden box feed: 3G2.5 from the power strip, out under the garage door');
 for(const [id,[n,f,s,w]] of Object.entries(INJ))k.trace(id,id==='fm'?`FM transmitter lead: ${s} → ${f}, 0 V from ${w}`:`Power injection at ${n}: ${s} → ${f}, return to ${w}, out under the garage door`);
 for(const [p,[n,b]] of Object.entries(PORT))k.trace(`p${p}`,`Port ${p} (${n}): its pigtail out to the extensions, powered from ${b==='a14'?'PSU A through F1':'PSU B through F5'}`);
 // Board
 k.rect(px(0),py(0),600*S,400*S,{rx:6,cls:'wood'});
 for(let g=50;g<600;g+=50)k.line(px(g),py(0),px(g),py(400),{cls:'grid-wood'});
 for(let g=50;g<400;g+=50)k.line(px(0),py(g),px(600),py(g),{cls:'grid-wood'});
 k.line(px(0),py(-8),px(600),py(-8),{cls:'dim'});k.text(px(300),py(-11),'600 mm',{anchor:'middle',size:14,cls:'tx muted'});
 k.line(px(-8),py(0),px(-8),py(400),{cls:'dim'});k.text(px(-12),py(200),'400 mm',{anchor:'middle',size:14,cls:'tx muted',rotate:-90});
 const TY=216,BOT=TY+14;
 const psu=(x0,name,lines,o,tn)=>{
  k.rect(px(x0),py(15),115*S,201*S,{rx:5,cls:'psu',...o});
  for(let i=0;i<6;i++)k.line(px(x0+14),py(30+i*15),px(x0+101),py(30+i*15),{cls:'vent'});
  k.text(px(x0+57.5),py(140),name,{anchor:'middle',size:20,weight:700});
  k.text(px(x0+57.5),py(151),'LRS-350-12',{anchor:'middle',size:12,cls:'tx muted'});
  lines.forEach((l,i)=>k.text(px(x0+57.5),py(165+i*10),l,{anchor:'middle',size:12}));
  const labs=['L','N','⏚','−V','−V','−V','+V','+V','+V'],cl=['term-ac','term-ac','term-pe','term-neg','term-neg','term-neg','term-pos','term-pos','term-pos'];
  return labs.map((l,i)=>{const tx=x0+14.5+i*86/9;k.rect(px(tx),py(TY),86/9*S,14*S,{cls:`term ${cl[i]}`,nets:tn[i],label:`${name} terminal ${l}`});k.text(px(tx+86/18),py(TY+9.5),l,{anchor:'middle',size:10,nets:tn[i]});return tx+86/18;});
 };
 const TA=psu(20,'PSU A',['ports 1–4: upper, lower,','windows, peace sign','+ 2 injections, FM','595 px · 179 W (51%)'],{hl:['mains','a14','iu','iw','fm','tie'],label:'PSU A'},
  [['mains'],['mains'],['mains'],['a14'],['tie'],['iu','iw','fm'],['a14'],['iu'],['iw','fm']]);
 const TB=psu(155,'PSU B',['ports 5–6: letters,','circles','+ 3 letter injections','576 px · 173 W (50%)'],{hl:['mains','b58','iP','iL','iS','tie'],label:'PSU B'},
  [['mains'],['mains'],['mains'],['b58'],['tie'],['iP','iL','iS'],['b58'],['iP'],['iL','iS']]);
 const holder=(x0,y0,fuses,title,hl)=>{
  k.rect(px(x0),py(y0),95*S,38*S,{rx:4,cls:'holder',hl,label:title});
  k.text(px(x0),py(y0-3),title,{size:12,weight:700});
  const pos={};
  for(let i=0;i<6;i++){
   const fx=x0+5+i*14.4,f=fuses[i];
   k.rect(px(fx),py(y0+7),11*S,24*S,{cls:f?'fuse':'fuse-empty',nets:f?.[2],label:f&&`Fuse ${f[0]}, ${f[1]}`});
   if(f){k.text(px(fx+5.5),py(y0+17),f[0],{anchor:'middle',size:11,weight:700,cls:'tx on-fuse',nets:f[2]});k.text(px(fx+5.5),py(y0+26),f[1],{anchor:'middle',size:10,cls:'tx on-fuse',nets:f[2]});pos[f[0]]=fx+5.5;}
  }
  return pos;
 };
 const HA=holder(30,282,[['F1','20A',['a14']],['F2','5A',['iu']],['F3','5A',['iw']],['F4','5A',['fm']]],'SD-6 · PSU A',['a14','iu','iw','fm']);
 const HB=holder(165,282,[['F5','10A',['b58']],['F6','7.5A',['iP']],['F7','7.5A',['iL']],['F8','5A',['iS']]],'SD-6 · PSU B',['b58','iP','iL','iS']);
 // Baldrick
 const bx=300,by=250,allPorts=Object.keys(PORT).map(p=>`p${p}`);
 k.rect(px(bx),py(by),117*S,74*S,{rx:6,cls:'baldrick',hl:['a14','b58','lan',...allPorts],label:'Baldrick 8, facade controller'});
 k.text(px(bx+58.5),py(by+36),'Baldrick 8',{anchor:'middle',size:18,weight:700,cls:'tx on-board'});
 k.text(px(bx+58.5),py(by+46),'facade · 192.168.1.201',{anchor:'middle',size:11,cls:'tx on-board-muted'});
 const JL=[bx+12,by],JR=[bx+105,by];
 [[JL,'IN 1–4',{nets:['a14'],hl:['a14','p1','p2','p3','p4']}],[JR,'IN 5–8',{nets:['b58'],hl:['b58','p5','p6']}]].forEach(([[jx,jy],t,o])=>{
  k.rect(px(jx-9),py(jy+2),18*S,9*S,{cls:'jack',...o,label:`Baldrick input for ports ${t.slice(3)}`});k.text(px(jx),py(jy+19),t,{anchor:'middle',size:10,cls:'tx on-board',...o});
 });
 const PORTX=Array.from({length:8},(_,i)=>bx+8+i*14.4),pc={0:PC[0],1:PC[1],2:PC[2],3:PC[3],4:PC[4],5:PC[5]};
 PORTX.forEach((qx,i)=>{
  const p=i+1,o=pc[i]?{nets:[`p${p}`],hl:[`p${p}`,PORT[p][1]],label:`Port ${p}, ${PORT[p][0]}`}:{};
  k.rect(px(qx-5),py(by+62),10*S,10*S,{cls:pc[i]?'port-used':'port-free',fill:pc[i],...o});
  k.text(px(qx),py(by+69.5),p,{anchor:'middle',size:10,cls:'tx on-port',...o});
 });
 k.rect(px(bx+105),py(by+36),12*S,14*S,{cls:'lan-sock',nets:['lan'],label:'Baldrick LAN socket'});
 // Network gear
 const L={nets:['lan']};
 k.rect(px(450),py(30),110*S,70*S,{rx:6,cls:'blk net-blk',...L,label:'5-port switch'});k.text(px(505),py(62),'5-port switch',{anchor:'middle',size:15,weight:700,...L});k.text(px(505),py(76),'size varies',{anchor:'middle',size:11,cls:'tx muted'});
 k.rect(px(450),py(130),92*S,66*S,{rx:8,cls:'pi',hl:['lan','audio'],label:'Pi 4 with Falcon Player, in the FLIRC case'});k.text(px(496),py(160),'Pi 4 · FPP',{anchor:'middle',size:15,weight:700,cls:'tx on-board'});k.text(px(496),py(174),'FLIRC case',{anchor:'middle',size:11,cls:'tx on-board-muted'});
 k.rect(px(552),py(150),30*S,14*S,{rx:3,cls:'sound',nets:['audio'],label:'USB sound card'});k.text(px(567),py(159.5),'USB sound',{anchor:'middle',size:9,cls:'tx on-board'});
 k.trace('audio','Audio: the Pi\'s USB sound card to the FM transmitter');
 // Mains leads down the left edge to the strip
 const W=(id,points,cls,sw,nets,label,tag,hl)=>{k.path(pts(points),{cls,sw,nets,hl,label:`${id}: ${label}`,wire:id});if(tag)k.tag(px(tag[0]),py(tag[1]),id,{nets,hl,label:`${id}: ${label}`,tone:cls});};
 W('M1',[[TA[1],BOT],[TA[1],236],[8,236],[8,430]],'w-mains',6,['mains'],'PSU A lead to the power strip, H07RN-F 3G1.5 with a Keraf plug',[-4,330]);
 W('M2',[[TB[1],BOT],[TB[1],240],[13,240],[13,430]],'w-mains',6,['mains'],'PSU B lead to the power strip, H07RN-F 3G1.5 with a Keraf plug',[15,350]);
 const A14=['a14','p1','p2','p3','p4'],B58=['b58','p5','p6'];
 W('D1',[[TA[6],BOT],[TA[6],244],[HA.F1,244],[HA.F1,282]],'w-pos',4,['a14'],'PSU A +V → F1, red 4 mm²',[52,247],A14);
 W('D2',[[HA.F1,320],[HA.F1,326],[140,326],[140,232],[JL[0],232],[JL[0],by+2]],'w-pos',4,['a14'],'F1 → Baldrick input for ports 1–4, +12 V fused 20 A',[142,250],A14);
 W('D3',[[TA[3],BOT],[TA[3],252],[146,252],[146,240],[JL[0]-6,240],[JL[0]-6,by+2]],'w-neg',4,['a14'],'PSU A −V → Baldrick input for ports 1–4, 0 V',null,A14);
 W('D4',[[TA[7],BOT],[TA[7],248],[HA.F2,248],[HA.F2,282]],'w-pos',4,['iu'],'PSU A +V → F2, red 4 mm²');
 W('D5',[[TA[8],BOT],[TA[8],256],[HA.F4,256],[HA.F4,282]],'w-pos',4,['iw','fm'],'PSU A +V → Wago W+A → F4, red 4 mm²');
 W('D6',[[HA.F3,274],[HA.F3,282]],'w-pos',3,['iw'],'W+A → F3, red 4 mm²');
 k.rect(px(HA.F3-1),py(266),12*S,8*S,{cls:'wago-tag pos',nets:['iw','fm'],label:'Wago W+A'});k.text(px(HA.F3+5),py(272),'W+A',{anchor:'middle',size:9,weight:700,cls:'tx on-wago'});
 W('D7',[[TB[6],BOT],[TB[6],244],[HB.F5,244],[HB.F5,282]],'w-pos',4,['b58'],'PSU B +V → F5, red 4 mm²',null,B58);
 W('D8',[[HB.F5,320],[HB.F5,328],[285,328],[285,226],[JR[0],226],[JR[0],by+2]],'w-pos',4,['b58'],'F5 → Baldrick input for ports 5–8, +12 V fused 10 A',[287,265],B58);
 W('D9',[[TB[3],BOT],[TB[3],236],[290,236],[290,222],[JR[0]+6,222],[JR[0]+6,by+2]],'w-neg',4,['b58'],'PSU B −V → Baldrick input for ports 5–8, 0 V',null,B58);
 W('D10',[[TB[7],BOT],[TB[7],248],[HB.F6,248],[HB.F6,282]],'w-pos',4,['iP'],'PSU B +V → F6, red 4 mm²');
 W('D11',[[TB[8],BOT],[TB[8],256],[HB.F8,256],[HB.F8,282]],'w-pos',4,['iL','iS'],'PSU B +V → Wago W+B → F8, red 4 mm²');
 W('D12',[[HB.F7,274],[HB.F7,282]],'w-pos',3,['iL'],'W+B → F7, red 4 mm²');
 k.rect(px(HB.F7-1),py(266),12*S,8*S,{cls:'wago-tag pos',nets:['iL','iS'],label:'Wago W+B'});k.text(px(HB.F7+5),py(272),'W+B',{anchor:'middle',size:9,weight:700,cls:'tx on-wago'});
 W('D13',[[TA[4],BOT],[TA[4],233],[TB[4],233],[TB[4],BOT]],'w-neg',4,['tie'],'0 V tie between PSU A and PSU B, black 4 mm²',[105,232]);
 W('D14',[[TA[5],BOT],[TA[5],240],[150,240],[150,334]],'w-neg',4,['iu','iw','fm'],'PSU A −V → Wago W−A, the injection and FM returns');
 k.rect(px(144),py(334),12*S,9*S,{cls:'wago-tag neg',nets:['iu','iw','fm'],label:'Wagos W−A and W−A2: returns for the upper strip, windows and FM'});k.text(px(150),py(340.5),'W−A',{anchor:'middle',size:9,weight:700,cls:'tx on-wago'});
 W('D15',[[TB[5],BOT],[TB[5],240],[280,240],[280,334]],'w-neg',4,['iP','iL','iS'],'PSU B −V → Wagos W−B and W−B2, the letter returns');
 k.rect(px(274),py(334),12*S,9*S,{cls:'wago-tag neg',nets:['iP','iL','iS'],label:'Wagos W−B and W−B2: returns for letters P, L and S'});k.text(px(280),py(340.5),'W−B',{anchor:'middle',size:9,weight:700,cls:'tx on-wago'});
 k.wires.D16=['iS'];k.wires.D17=['fm'];
 // The wire table's grouped rows.
 Object.assign(k.wires,{Injection:['iu','iw','iP','iL','iS'],Data:['p1','p2','p3','p4','p5','p6'],'FM lead':['fm'],Network:['lan']});
 // Injection runs out to the right
 const lanes={iu:[HA.F2,362,150],iw:[HA.F3,369,150],iP:[HB.F6,376,280],iL:[HB.F7,383,280],iS:[HB.F8,390,280]};
 for(const [id,[fx,yy,wx]] of Object.entries(lanes)){
  const o={nets:[id],label:`Injection run to ${INJ[id][0]}: + from ${INJ[id][1]}, 0 V from ${INJ[id][3]}`};
  k.path(pts([[fx,320],[fx,yy],[600,yy]]),{cls:'w-pos',sw:3,...o});
  k.path(pts([[wx,343],[wx,yy+2.5],[600,yy+2.5]]),{cls:'w-neg',sw:2.5,...o});
  k.text(px(603),py(yy+3),`inj. ${INJ[id][0]}`,{size:11,...o});
 }
 k.path(pts([[HA.F4,320],[HA.F4,355],[600,355]]),{cls:'w-pos',sw:2.5,dash:'6,3',nets:['fm'],label:'FM transmitter 12 V lead, from F4'});
 k.text(px(603),py(357),'FM transmitter 12 V lead',{size:11,nets:['fm']});
 for(let i=0;i<6;i++){
  const p=i+1,yy=334+i*3.3,o={nets:[`p${p}`],hl:[`p${p}`,PORT[p][1]],label:`Port ${p} pigtail (${PORT[p][0]}) to its xConnect extension`};
  k.path(pts([[PORTX[i],by+72],[PORTX[i],yy],[600,yy]]),{cls:'w-data',sw:3.5,stroke:pc[i],...o});
 }
 k.text(px(603),py(343),'port pigtails 1–6 → extensions',{size:11});
 // Network
 k.path(pts([[450,160],[440,160],[440,70],[450,70]]),{cls:'w-net',sw:4,...L,label:'Patch cable: Pi 4 to the switch'});
 k.path(pts([[bx+117,by+43],[432,by+43],[432,60],[450,60]]),{cls:'w-net',sw:4,...L,label:'Patch cable: Baldrick to the switch'});
 k.path(pts([[560,55],[590,55],[590,300],[600,300]]),{cls:'w-net',sw:4,...L,label:'Cat6 to the garden box'});
 k.text(px(603),py(302),'Cat6 to the garden box',{size:11,...L});
 k.path(pts([[560,80],[600,80]]),{cls:'w-net',sw:4,...L,label:'Patch cable to the home router'});
 k.text(px(603),py(82),'patch cable to the home router',{size:11,...L});
 k.path(pts([[582,157],[600,157]]),{cls:'w-audio',sw:2.5,nets:['audio'],label:'Audio, 3.5 mm, to the FM transmitter'});
 k.text(px(603),py(159),'audio 3.5 mm to the FM transmitter',{size:11,nets:['audio']});
 // Power strip
 const sy=430,M={nets:['mains']};
 k.rect(px(-40),py(sy),50*S,40*S,{rx:6,cls:'blk mains-blk',...M,label:'Plug-in 30 mA RCD'});k.text(px(-15),py(sy+17),'RCD',{anchor:'middle',size:11,weight:700});k.text(px(-15),py(sy+29),'30 mA',{anchor:'middle',size:10});
 k.rect(px(0),py(sy),330*S,40*S,{rx:6,cls:'blk mains-blk',...M,label:'Power strip behind the RCD'});
 const plug={0:['mains'],1:['mains'],2:['garden'],3:['lan'],4:['lan']};
 ['PSU A','PSU B','garden box feed','Pi 4 USB-C','switch'].forEach((t,i)=>{const cx=20+i*62;k.circle(px(cx+20),py(sy+20),13*S,{cls:'socket',nets:plug[i],label:`Power strip socket: ${t}`});k.text(px(cx+20),py(sy+50),t,{anchor:'middle',size:11});});
 k.text(px(340),py(sy+24),'power strip, beside the board, off the floor · RCD into socket S',{size:13,cls:'tx muted'});
 k.path(pts([[164,sy],[164,sy-8],[600,sy-8]]),{cls:'w-mains',sw:6,nets:['garden'],label:'Garden box feed: H07RN-F 3G2.5 out under the garage door'});
 k.text(px(603),py(sy-6),'3G2.5 to the garden box',{size:11,nets:['garden']});
 k.path(pts([[206,sy],[206,sy-14],[560,sy-14],[560,196]]),{cls:'w-thin',sw:2,dash:'4,3',...L,label:'Pi 4 USB-C power supply'});
 k.path(pts([[268,sy],[268,sy-20],[570,sy-20],[570,100]]),{cls:'w-thin',sw:2,dash:'4,3',...L,label:'Switch power adapter'});
 k.rect(px(600),py(-2),4,410*S,{cls:'edge'});
 k.text(px(600)+8,py(-14),'→ down to the floor, about 0.5 m to the garage door, out under its flap',{size:13,weight:700,cls:'tx edge-tx'});
 // Notes column
 const LX=1255;
 k.text(LX,100,'Ports (new plan)',{size:19,weight:700});
 k.text(LX,126,'port · chain · pixels · start ch. · supply',{size:12,cls:'tx muted'});
 [['1','Upper floor strip','180','1','A'],['2','Lower floor strip','148','541','A'],['3','Window strips','222','985','A'],['4','Peace sign','45','3379','A'],['5','HAPPY HOLIDAYS','488','1651','B'],['6','Christmas circles','88','3115','B']].forEach(([p,n,x,st,s],i)=>{
  const o={nets:[`p${p}`],hl:[`p${p}`,PORT[p][1]],label:`Port ${p}: ${n}, ${x} pixels, start channel ${st}, PSU ${s}`};
  k.rect(LX,138+i*24,14,14,{fill:pc[i],cls:'swatch',...o});k.text(LX+22,150+i*24,`${p} · ${n} · ${x} · ${st} · PSU ${s}`,{size:13,...o});
 });
 ['Peace sign moves from port 6 to 4,','letters from 4 to 5, circles 5 to 6.','The show file stays the same.'].forEach((t,i)=>k.text(LX,300+i*18,t,{size:13,cls:'tx warn'}));
 k.text(LX,376,'Fuses',{size:19,weight:700});
 [['F1 20 A → Baldrick input, ports 1–4',['a14']],['F2 5 A → injection upper strip',['iu']],['F3 5 A → injection windows',['iw']],['F4 5 A → FM transmitter lead',['fm']],['F5 10 A → Baldrick input, ports 5–8',['b58']],['F6 7.5 A → injection letter P',['iP']],['F7 7.5 A → injection letter L',['iL']],['F8 5 A → injection letter S',['iS']]]
  .forEach(([t,n],i)=>k.text(LX,402+i*21,t,{size:13,nets:n,label:t}));
 k.text(LX,592,'Colours',{size:19,weight:700});
 [['w-mains',6,'230 V AC rubber cable'],['w-pos',4,'+12 V red 4 mm²'],['w-neg',4,'0 V black 4 mm²'],['w-net',4,'network'],['w-data',4,'data pigtail (port colour)']].forEach(([c,w,t],i)=>{k.path([[LX,616+i*22],[LX+40,616+i*22]],{cls:c,sw:w,...(c==='w-data'?{stroke:PC[0]}:{})});k.text(LX+50,621+i*22,t,{size:13});});
 return k;
}
