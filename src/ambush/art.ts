import {roofs,barriers,cols,rows,routes,type Pt} from './field';
export const tile=24, W=cols*tile,H=rows*tile;
export const mint='#7bf0ce',red='#ff7969',cream='#f5e4bc',gold='#ffca73',sky='#8dd5ff',ink='#0e171c';
export const trans=(x:number,y:number,body:string)=>`<g transform="translate(${x} ${y})">${body}</g>`;
export const label=(x:number,y:number,t:string,c:string,size=16,anchor='middle',bold=700)=>`<text x="${x}" y="${y}" fill="${c}" font-size="${size}" font-weight="${bold}" text-anchor="${anchor}" font-family="IBM Plex Sans,Arial,sans-serif">${t}</text>`;
export const box=(x:number,y:number,w:number,h:number,color:string,r=0,line='none')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}" stroke="${line}"/>`;
export const circle=(x:number,y:number,r:number,c:string,fill='none',weight=1.5)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${c}" stroke-width="${weight}"/>`;
export const line=(d:string,c:string,width=2,dash='',alpha=1)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${width}" stroke-linejoin="round" opacity="${alpha}" ${dash?'stroke-dasharray="'+dash+'"':''}/>`;
const poly=(d:string,c:string)=>`<path d="${d}" fill="${c}"/>`;
export const at=([x,y]:Pt,g:string)=>trans(tile*x,tile*y,g);
const road=(pts:Pt[])=>'M'+pts.map(([x,y])=>x*tile+' '+y*tile).join(' L');
export const lanes=routes.map(r=>road(r)+' Z');
export function terrain(){
  let svg=`<defs>
    <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M0 24V0H24" stroke="#b0c8c9" opacity=".15" stroke-width="1" fill="none"/></pattern>
    <pattern id="slab" width="48" height="48" patternUnits="userSpaceOnUse"><rect width="48" height="48" fill="#364044"/><path d="M0 48V0H48" stroke="#283338" stroke-width="2" fill="none"/></pattern>
    <pattern id="roof" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#566269"/><rect width="2" height="6" fill="#465259"/></pattern>
    <pattern id="warn" width="8" height="8" patternTransform="rotate(38)" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#473e32"/><rect width="4" height="8" fill="#d19958"/></pattern>
    <linearGradient id="metal" x1="0%" y1="0%" x2="85%" y2="100%"><stop stop-color="#869191"/><stop offset="1" stop-color="#505d63"/></linearGradient>
  </defs>`+box(0,0,W,H,'#253238');
  for(const d of [...lanes,'M204 564 V756 H660 V564','M444 444V852','M84 852 H780','M468 348H612V612']){
    svg+=line(d,'#16252b',79)+line(d,'url(#slab)',75)+line(d,'#c9af82',2,'14 19',.4);
  }
  // Crushed ballast outside the paved lanes.
  let n=101;
  const rnd=()=>((n=n*16807%2147483647)/2147483647);
  for(let i=0;i<120;i++){
    const x=rnd()*W,y=rnd()*H;
    if(Math.abs(x-W/2)<90 || y>670)continue;
    for(let j=0;j<7;j++)svg+=box(x+rnd()*28,y+rnd()*14,1+rnd()*4,1+rnd()*2,j%2?'#202e33':'#435056',1);
  }
  svg+=box(0,0,W,H,'url(#grid)');
  for(let x=0;x<=W;x+=96)for(let y=0;y<H;y+=96)
    svg+=line(`M${x-3} ${y}h6 M${x} ${y-3}v6`,'#99acac',1,'',.48);
  for(const [x,y,a,b] of roofs){
    const w=a*tile,h=b*tile;
    let roof=box(5,8,w,h,'#132129',4)+box(0,0,w,h,'#111e25',4,'#0c161d')+box(1,1,w-3,h-5,'url(#metal)',3,'#93a0a1')+box(5,5,w-11,h-13,'url(#roof)',2,'#1c2a31');
    if(w>40 && h>40){
      roof+=box(9,10,23,21,'#24313a',2,'#91a0a1')+circle(20.5,20.5,8,'#49595d','#15242b',2)+circle(20.5,20.5,3,'#5d6e73','#526168');
      roof+=box(w-20,h-27,11,14,'#313e42',1)+line(`M${w-18} ${h-23}h7m-7 4h7`,'#9ba6a3',1);
    }
    roof+=box(w/2-9,h-6,18,4,'url(#warn)');
    svg+=trans(x*tile,y*tile,roof);
  }
  for(const [x,y,a,b] of barriers)for(let i=0;i<a;i++)for(let j=0;j<b;j++)
    svg+=trans(24*(x+i),24*(y+j),box(1,3,22,21,'#13232b',2)+box(1,1,22,18,'#8e775c',2,'#d5b486')+box(3,3,18,7,'#645644',1)+box(3,13,18,4,'url(#warn)'));
  return svg+circle(444,852,57,'#c6c6aa','none',2)+circle(444,852,51,'#8f9b91','none',1)+box(0,0,W,H,'none',0,'#6f8181');
}
export function patrol(i:number){
  const r=routes[i];
  let g=line(lanes[i],red,9,'',.12)+line(lanes[i],red,2.5,'9 7',.94);
  for(let j=0;j<4;j++){
    const [x,y]=r[j],[x2,y2]=r[(j+1)%4];
    g+=at([(x+x2)/2,(y+y2)/2],`<g transform="rotate(${Math.atan2(y2-y,x2-x)*180/Math.PI})">`+poly('M8 0L-6 -6L-3 0L-6 6Z',red)+'</g>');
  }
  return g;
}
export function mech(name:string,angle:number,scale=1){
  const boss=name==='Warlord',b=name==='Bastion',w=name==='Warden',k=name==='Kestrel',foe=!(k||w||b);
  const f=foe?'#dc5748':'#49bca8',h=foe?'#ffac85':'#a5fbe5',d=foe?'#6c3635':'#216266';
  const a=(boss?1.32:b?1.15:k||name==='Jackal'?.87:1)*scale;
  let body=box(-14,-7,28,16,'#111b23',3);
  for(const side of [-1,1]){
    body+=`<g transform="scale(${side} 1)">`+box(7,-12,8,22,ink,2)+box(8,-11,6,17,d,1)
      +box(9,-20,4,15,'#19202a',1)+box(9.8,-19,2.5,11,'#a8b5ae')
      +box(8,-20,6,5,'#202733',1,'#778582')+box(8,-11,7,11,f,1,'#17232b')+box(8,-10,6,2,h)+box(8,4,6,4,'#4a5253',1)+'</g>';
  }
  body+=`<path d="M-9 -5L-5 -12H5L9 -5V9L5 13H-5L-9 9Z" stroke="#0a151c" stroke-width="2" fill="${f}"/>`+box(-5,-6,10,14,d,2)+box(-5,-10,10,4,'#162830',1)+box(-4,-10,8,2,cream)+line('M-5 6H5m-10 3h10',ink,1.7);
  if(boss)body+=box(-5,-23,10,27,ink,2)+box(-3,-23,6,24,'#c7d6da',1)+box(-2,-21,4,19,'#4f565a')+box(-1,-22,2,17,gold)+box(-4,-24,8,4,'#fff3ba',1)+box(-5,-7,10,5,'#632e2b',1);
  if(b)body+=box(-8,-8,10,16,'#283943',1)+[0,1,2,3].map(i=>line(`M-6 ${-6+i*3.6}h6`,cream,1.5)).join('');
  return `<g transform="scale(${a})">`+circle(0,1,17,'#142329','#142329',2)+`<g transform="rotate(${90+angle*180/Math.PI})">`+body+'</g></g>';
}
