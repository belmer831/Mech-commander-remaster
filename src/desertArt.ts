import Phaser from 'phaser';
import { OX, OY, TW, TH, toScreen } from './iso';
import type { GameMap, Building } from './map';
import { DESERT_COVER_PX } from './desertLayout';

const DESERT_SPRITES = {
  'desert-mesh-wall-0': new URL('./assets/desert/wall-0.webp',import.meta.url).href,
  'desert-mesh-wall-1': new URL('./assets/desert/wall-1.webp',import.meta.url).href,
  'desert-mesh-wall-2': new URL('./assets/desert/wall-2.webp',import.meta.url).href,
  'desert-mesh-low-0': new URL('./assets/desert/low-0.webp',import.meta.url).href,
  'desert-mesh-low-1': new URL('./assets/desert/low-1.webp',import.meta.url).href,
  'desert-mesh-low-2': new URL('./assets/desert/low-2.webp',import.meta.url).href,
  'desert-mesh-scrap-0': new URL('./assets/desert/scrap-0.webp',import.meta.url).href,
  'desert-mesh-scrap-1': new URL('./assets/desert/scrap-1.webp',import.meta.url).href,
  'desert-mesh-scrap-2': new URL('./assets/desert/scrap-2.webp',import.meta.url).href,
  'desert-mesh-scrap-3': new URL('./assets/desert/scrap-3.webp',import.meta.url).href,
  'desert-mesh-scrap-4': new URL('./assets/desert/scrap-4.webp',import.meta.url).href,
  'desert-mesh-scrap-5': new URL('./assets/desert/scrap-5.webp',import.meta.url).href,
  'desert-mesh-scrap-6': new URL('./assets/desert/scrap-6.webp',import.meta.url).href,
  'desert-mesh-scrap-7': new URL('./assets/desert/scrap-7.webp',import.meta.url).href,
  'desert-mesh-scrap-8': new URL('./assets/desert/scrap-8.webp',import.meta.url).href,
  'desert-mesh-scrap-9': new URL('./assets/desert/scrap-9.webp',import.meta.url).href,
  'desert-mesh-scrap-10': new URL('./assets/desert/scrap-10.webp',import.meta.url).href,
  'desert-mesh-scrap-11': new URL('./assets/desert/scrap-11.webp',import.meta.url).href,
  'desert-mesh-scrap-12': new URL('./assets/desert/scrap-12.webp',import.meta.url).href,
  'desert-mesh-impact': new URL('./assets/desert/impact.webp',import.meta.url).href,
  'desert-mesh-dressing-0': new URL('./assets/desert/dressing-0.webp',import.meta.url).href,
  'desert-mesh-dressing-1': new URL('./assets/desert/dressing-1.webp',import.meta.url).href,
  'desert-mesh-dressing-2': new URL('./assets/desert/dressing-2.webp',import.meta.url).href,
  'desert-mesh-deployment': new URL('./assets/desert/deployment.webp',import.meta.url).href,
  'desert-mesh-workshop': new URL('./assets/desert/workshop.webp',import.meta.url).href,
} as const;
export const DESERT_HATCH_KEY='desert-hatch-frames';
const HATCH_ATLAS=new URL('./assets/desert/hatch.webp',import.meta.url).href;
const floorURL = new URL('./assets/desert/first-contact-ground.webp',import.meta.url).href;
let warmed = false;
export function warmDesert() {
  if (warmed || (navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData) return;
  warmed = true;
  for (const href of [floorURL,HATCH_ATLAS]) {
    const link = document.createElement('link');
    link.rel='preload'; link.as='image'; link.href=href; link.fetchPriority='low';
    document.head.append(link);
  }
}
export function preloadDesertKit(scene:Phaser.Scene) {
  // Only this version of the First Contact layout matches the baked floor.
  // A missing file or a new layout falls through to desertFloor's canvas renderer.
  const floor = 'desert-island-v6-first-contact-v7';
  if (!scene.textures.exists(floor)) scene.load.image(floor,floorURL);
  if(!scene.textures.exists(DESERT_HATCH_KEY))scene.load.spritesheet(DESERT_HATCH_KEY,HATCH_ATLAS,{frameWidth:384,frameHeight:224});
  for (const [key,url] of Object.entries(DESERT_SPRITES)) if(!scene.textures.exists(key)) scene.load.image(key,url);
}
// Each rendered image has exactly twice the original logical dimensions.
export function desertArtScale(key:string) {return key.startsWith('desert-mesh-') ? .5 : 1;}
const variant=(seed:number)=>((seed%3)+3)%3;

type Point = { x: number; y: number };
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b,v));
const mix = (a:number,b:number,t:number) => a+(b-a)*t;
function hash(x:number,y:number) { let n=Math.imul(x,374761393)^Math.imul(y,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295; }
function noise(x:number,y:number) {
  const a=Math.floor(x),b=Math.floor(y);let u=x-a,v=y-b;u=u*u*(3-2*u);v=v*v*(3-2*v);
  return mix(mix(hash(a,b),hash(a+1,b),u),mix(hash(a,b+1),hash(a+1,b+1),u),v);
}
const smooth=(v:number)=>{v=clamp(v);return v*v*(3-2*v);};
function dist(x:number,y:number,ax:number,ay:number,bx:number,by:number) {
  const dx=bx-ax,dy=by-ay,t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy));return Math.hypot(x-ax-t*dx,y-ay-t*dy);
}
function poly(ctx:CanvasRenderingContext2D, pts:Point[], fill:string, stroke?:string, width=1) {
  ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);for(const p of pts.slice(1))ctx.lineTo(p.x,p.y);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function line(ctx:CanvasRenderingContext2D, a:Point,b:Point,c:string,width=1){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineWidth=width;ctx.strokeStyle=c;ctx.stroke();}
const local=(x:number,y:number,z=0)=>({x:(x-y)*TW/2,y:(x+y)*TH/2-z});
type Project=(x:number,y:number,z?:number)=>Point;

// Sample in world space at a fixed pitch so the far tread compresses naturally.
// Both shoes wear away together at the end of a route, with local gaps in each.
function haulMarks(c:CanvasRenderingContext2D,project:Project,path:Point[]){
  if(path.length!==4)return;
  const [a,b,d,e]=path;
  function sample(t:number) {
    const s=1-t;
    const at=(a:number,b:number,d:number,e:number)=>s*s*s*a+3*t*s*s*b+3*t*t*s*d+t*t*t*e;
    return {x:at(a.x,b.x,d.x,e.x),y:at(a.y,b.y,d.y,e.y)};
  }
  const count=160;
  let last=a,until=0;
  for(let i=1;i<=count;i++){
    const next=sample(i/count),dx=next.x-last.x,dy=next.y-last.y,len=Math.hypot(dx,dy);
    if(!len)continue;
    while(until<len){
      const u=dx/len,v=dy/len,x=last.x+u*until,y=last.y+v*until;
      const mark=(s:number,f:number)=>project(x+u*f-v*s,y+v*f+u*s);
      for(const side of [-1,1]){
        const mid=side*.424+(hash(i,side)-.5)*.021;
        const wear=hash(i+side*13,Math.floor(a.y*7));
        c.globalAlpha=(.11+wear*.54)*smooth((1-i/count)*2.45)*(.2+.8*smooth(i/34));
        poly(c,[mark(mid-.132,0),mark(mid+.132,0),mark(mid+.132,.151),mark(mid-.132,.151)],'rgba(64,38,38,.19)');
        for(const s of [mid-.119,mid+.119])
          line(c,mark(s,0),mark(s,.152),'rgba(69,43,43,.43)',1.05);
        for(const offset of [-.101,.101])
          line(c,mark(mid+offset,.028),mark(mid,.057),'rgba(56,32,30,.78)',1.72);
        line(c,mark(mid-.086,.066),mark(mid+.086,.066),'rgba(255,203,138,.59)',1.05);
      }
      until+=.149;
    }
    until-=len;last=next;
  }
  c.globalAlpha=1;
}

function dryGrass(c:CanvasRenderingContext2D,q:Point){
  c.save();c.translate(q.x,q.y);
  const scale=.72+hash(q.x|0,q.y|0)*.63;
  c.scale(scale,scale);
  const point=(x:number,y:number)=>({x,y});
  c.fillStyle='rgba(69,35,34,.38)';
  c.beginPath();c.ellipse(-5,2,14,3,-.21,0,Math.PI*2);c.fill();
  for(let i=0;i<11;i++){
    const x=(i%2?1:-1)*(4+hash(i,q.x|0)*11);
    const h=5+hash(q.y|0,i*13)*13-Math.abs(x)*.23;
    const tip=point(x,-h),root=point(x*.21,1),elbow=point(x*.54-1,-h*.58);
    poly(c,[root,elbow,tip,point(x*.55+2,-h*.52),point(x*.22+1,.6)],
      ['#aa612c','#b58034','#da9d3c'][i%3],'#76422a',.75);
    line(c,point(x*.48,-h*.42),tip,'#f5c668',.92);
  }
  c.restore();
}

function liftSurround(c:CanvasRenderingContext2D,project:Project,center:Point){
  const q=(x:number,y:number)=>project(center.x+x,center.y+y);
  const w=1.48;
  poly(c,[q(-w,-w),q(w,-w),q(w,w),q(-w,w)],'#59403d');
  for(const x of [-1,1])for(const y of [-1,1]){
    for(let i=0;i<10;i++){
      const a=1.63-i*.09;
      c.globalAlpha=hash(i+x*7,23*y)*.48+.32;
      line(c,q(a*x,1.63*y),q((a-.08)*x,1.63*y),'#f8b944',3.4);
      line(c,q(1.63*x,a*y),q(1.63*x,(a-.08)*y),'#f8b944',3.4);
    }
  }
  c.globalAlpha=1;
}

// A lobe of windblown sand over paving, with no edge around its footprint.
// Build a sparse lookup once. Only pixels in affected tiles need the extra math.
function driftField(m:GameMap) {
  type Lobe={x:number;y:number;dx:number;dy:number;width:number;length:number};
  const tiles:Lobe[][]=[];
  function spread(x:number,y:number,u:number,v:number,width:number) {
    const length=Math.hypot(u-x,v-y);
    if(!length || width<=0)return;
    const lobe={x,y,dx:(u-x)/length,dy:(v-y)/length,length,width};
    const pad=width+.9;
    for(let j=Math.max(0,Math.floor(Math.min(y,v)-pad));j<Math.min(m.h,Math.max(y,v)+pad);j++)
      for(let i=Math.max(0,Math.floor(Math.min(x,u)-pad));i<Math.min(m.w,Math.max(x,u)+pad);i++)
        (tiles[j*m.w+i]??=[]).push(lobe);
  }
  for(const a of m.approaches??[]){
    const [dx,dy]=a.inward,x=a.x+1,y=a.y+1,bend=hash(a.x,a.y)*1.8-.9;
    // One unbroken sand bed runs from the outer edge into the interior.
    spread(x-dx,y-dy,x+dx*1.35,y+dy*1.35,2.32);
    spread(x,y,x+dx*4.6-dy*bend,y+dy*4.6+dx*bend,1.52);
  }
  for(const lobe of m.desert?.drifts??[])spread(...lobe);
  return (x:number,y:number,i:number)=>{
    const list=tiles[i];if(!list)return 0;
    let v=0;
    for(const d of list){
      const u=x-d.x,w=y-d.y;
      const along=clamp(u*d.dx+w*d.dy,0,d.length);
      const radius=d.width*(1-.74*along/d.length);
      const distance=Math.sqrt((u-d.dx*along)**2+(w-d.dy*along)**2);
      v=Math.max(v,radius-distance+.74);
    }
    return v;
  };
}

// Expose a continuous bank of fractured sandstone on camera-facing cuts.
// Elevations are keyed to the shared vertices so layers meet across tiles.
function cutBank(c:CanvasRenderingContext2D,p:Project,ax:number,ay:number,bx:number,by:number,side:number){
  const tone=hash(ax+21,ay+4);
  const profile=(x:number,y:number)=>[0,3+3*hash(x,y),9+4*hash(x+3,y),16+4*hash(x+7,y),26+hash(x,y+89)*4];
  const a=profile(ax,ay),b=profile(bx,by);
  const tint=side?['#b36a3b','#82412c','#8f4b32','#60322b']:['#d98a4d','#a95931','#bb6539','#7e3d2b'];
  const q=(t:number,z:number)=>p(mix(ax,bx,t),mix(ay,by,t),z);
  const point=(n:number,t:number)=>q(t,mix(a[n],b[n],t));
  poly(c,[point(0,0),point(0,1),point(4,1),point(4,0)],tint[3]);
  for(let i=2;i>=0;i--){
    const j=.18+hash(ax+i,by+19)*.61;
    poly(c,[point(i,0),point(i,1),point(i+1,1),q(j,mix(a[i+1],b[i+1],j)+2.4),point(i+1,0)],tint[i]);
  }
  for(const t of [.14+tone*.25,.73-tone*.17]){
    const d=.072+hash(ay,ax+t*100)*.144;
    poly(c,[point(1,t),point(1,t+d),point(3,t+d*.73),point(4,t+d*.6),point(3,t-.057)],
      tone>.55?'rgba(255,197,117,.14)':'rgba(62,24,32,.19)');
    line(c,point(2,t),point(3,t-.057),'rgba(49,25,28,.48)',1);
  }
  line(c,point(0,0),point(0,1),'#f5ba72',1);
}

// A few exposed ends of strata on the outside shoulders. Keep these below
// cover height and off the two-by-two entry cells, including the near rim.
function shoulderStones(c:CanvasRenderingContext2D,p:Project,m:GameMap){
  for(const a of m.approaches??[]){
    const [dx,dy]=a.inward;
    for(const sign of [-1,1]){
      const seed=hash(a.x*9+sign,a.y);
      for(let j=0;j<6;j++){
        const s=sign*(1.29+.186*j+hash(j*3+a.y,a.x+sign)*.34);
        const u=1.22+hash(j+a.x,a.y+sign)*.46;
        const x=a.x+1+dx*u-dy*s,y=a.y+1+dy*u+dx*s;
        const i=Math.floor(y)*m.w+Math.floor(x);
        if(!m.island![i]||m.blocked[i])continue;
        const q=p(x,y),scale=hash(j+sign*9,a.x+a.y);
        const radius=(j===1?10:j===3?7:1.6)+scale*3,h=radius*(.48+seed*.36+scale*.49);
        const P=(u:number,v:number,z=0)=>({x:q.x+u*radius,y:q.y+v*radius*.47-z*h});
        const top=[P(-.76,-.22,.7),P(-.25,-.85,.82),P(.54,-.67,.91),P(.69,.16,.83),P(.05,.61,.72)];
        poly(c,[P(-1.72,.19),P(-.61,-1),P(.94,.06),P(-.28,1.31)],'rgba(66,26,28,.32)');
        poly(c,[top[0],top[4],top[3],P(.98,.35),P(.1,1),P(-.99,.24)],'#a35332','#783928',.7);
        poly(c,[top[0],top[4],P(.1,1),P(-.99,.24)],'#7e3c2d');
        line(c,P(.09,.87,.32),P(.89,.27,.32),'#e98543',1.1);
        poly(c,top,scale>.4?'#df8547':'#f09a52','#9d532f',.65);
        line(c,top[2],top[3],'#ffc57e',1);
      }
    }
  }
}

// A single nonzero winding fill produces one cast shadow across connected
// tiles. Contacts are local to the footprint. No per-frame shadow objects.
function castShadows(c:CanvasRenderingContext2D,p:Project,m:GameMap,building?:Building) {
  const cast=new Path2D();
  for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++){
    const i=y*m.w+x;
    if(!m.island![i]||!m.blocked[i]||!m.height[i])continue;
    if(building ? x<building.x || y<building.y || x>=building.x+building.w || y>=building.y+building.d : m.height[i]===3)continue;
    const rise=DESERT_COVER_PX[Math.min(3,m.height[i]) as 1|2|3];
    const style=m.desert?.scrap?.find(r=>r.x===x&&r.y===y)?.style;
    // Irregular silhouettes have shorter shadows than a flat roof.
    const taper=style===7 ? .68 : style===11 ? .56 : 1;
    const q=p(x+.5,y+.5),dx=-rise*.76*taper,dy=rise*.29*taper;
    const gap=m.height[i]===1 ? .061 : .024;
    // Cast paired obstacles as a unit. Each tile retains its own contact
    // shadow, fog state and depth so the two ends sort independently.
    if(style===8){
      // The rounded shadow comes almost to a point at the broken lip.
      const a=p(x+.06,y+.49),b=p(x+1.94,y+.49);
      cast.moveTo(a.x,a.y);cast.lineTo(b.x,b.y);
      cast.bezierCurveTo(b.x-4,b.y+7,b.x-21,b.y+15,b.x-37,b.y+9);
      cast.lineTo(a.x-29,a.y+12);
      cast.quadraticCurveTo(a.x-39,a.y+5,a.x,a.y);
      cast.closePath();
    }else if(style!==9 && style!==12){
      const spanY=style===11 ? 2 : 1;
      const a=p(x+gap,y+gap),b=p(x+1-gap,y+gap),d=p(x+1-gap,y+spanY-gap),e=p(x+gap,y+spanY-gap);
      cast.moveTo(a.x,a.y);cast.lineTo(b.x,b.y);cast.lineTo(d.x,d.y);
      if(taper<1){
        cast.lineTo(d.x+dx*.79,d.y+dy);
        cast.quadraticCurveTo(e.x+dx-5,e.y+dy,a.x+dx,a.y+dy);
      }else{
        cast.lineTo(d.x+dx,d.y+dy);cast.lineTo(e.x+dx,e.y+dy);cast.lineTo(a.x+dx,a.y+dy);
      }
      cast.closePath();
    }
    c.save();c.translate(q.x-2,q.y+1);c.scale(1,.53);
    const shade=c.createRadialGradient(0,0,3,0,0,42);
    shade.addColorStop(0,'rgba(35,18,29,.75)');shade.addColorStop(.55,'rgba(43,19,24,.48)');
    shade.addColorStop(1,'rgba(64,32,24,0)');
    c.fillStyle=shade;c.fillRect(-43,-43,86,86);c.restore();
  }
  c.fillStyle='rgba(35,21,50,.42)';c.fill(cast);
}


// The depot can collapse. Its clipped shadow has its own small texture,
// so removing it never requires repainting the ground during combat.
export function desertBuildingShadow(scene:Phaser.Scene,m:GameMap,b:Building){
  const origin=toScreen(b.x,b.y);
  const x0=origin.x-b.d*TW/2-96,y0=origin.y-16;
  const key=`depot-shadow-${m.desert?.key}-${b.x}-${b.y}-${b.w}-${b.d}`;
  if(!scene.textures.exists(key)){
    const tex=scene.textures.createCanvas(key,(b.w+b.d)*TW/2+128,(b.w+b.d)*TH/2+64)!;
    const c=tex.context;
    const p=(x:number,y:number)=>{const q=toScreen(x,y);return {x:q.x-x0,y:q.y-y0};};
    c.save();c.beginPath();
    for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++)if(m.island![y*m.w+x]){
      const q=p(x,y);
      c.moveTo(q.x,q.y);c.lineTo(q.x+TW/2,q.y+TH/2);
      c.lineTo(q.x,q.y+TH);c.lineTo(q.x-TW/2,q.y+TH/2);c.closePath();
    }
    c.clip();castShadows(c,p,m,b);c.restore();tex.refresh();
  }
  return scene.add.image(x0,y0,key).setOrigin(0).setDepth(-98);
}

// Single static canvas texture. Continuous world-space material sampling avoids
// checkerboard seams. It is baked once, never recalculated during a fight.
export function desertFloor(scene:Phaser.Scene,m:GameMap) {
  const mask=m.island!;
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++)if(mask[y*m.w+x]){
    for(const p of [toScreen(x,y),toScreen(x+1,y),toScreen(x+1,y+1),toScreen(x,y+1)]){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);}
  }
  x0=Math.floor(x0)-2;y0=Math.floor(y0)-2;
  const w=Math.ceil(x1-x0)+3,h=Math.ceil(y1-y0)+34,key='desert-island-v6-'+(m.desert?.key ?? 'default');
  const has=(x:number,y:number)=>x>=0&&y>=0&&x<m.w&&y<m.h&&!!mask[y*m.w+x];
  if(!scene.textures.exists(key)){
    const tex=scene.textures.createCanvas(key,w,h)!;const ctx=tex.context;
    const p=(x:number,y:number,z=0)=>{const q=toScreen(x,y);return{x:q.x-x0,y:q.y-y0+z};};
    // Tile-aligned cliff sections, with shallow banded sandstone sidewalls.
    // Draw the camera-facing sides before the surface, so they never obscure
    // traversable ground. No separate per-tile game objects.
    for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++)if(has(x,y)){
      const edges:[number,number,number,number,boolean,number][]=[
        [x+1,y,x+1,y+1,!has(x+1,y),0],[x+1,y+1,x,y+1,!has(x,y+1),1]];
      for(const [ax,ay,bx,by,open,side] of edges)if(open){
        cutBank(ctx,p,ax,ay,bx,by,side);
      }
    }
    const top=document.createElement('canvas');top.width=w;top.height=h;const tc=top.getContext('2d')!;
    const data=tc.createImageData(w,h);
    const drift=driftField(m);
    const lanes=m.desert?.lanes??[],aprons=m.desert?.aprons??[],laneRadius=m.desert?.laneRadius??3.01;
    for(let py=0;py<h;py++)for(let px=0;px<w;px++){
      const a=(x0+px+.5-OX)/(TW/2),b=(y0+py+.5-OY)/(TH/2);
      const x=(a+b)/2,y=(b-a)/2,tx=Math.floor(x),ty=Math.floor(y);if(!has(tx,ty))continue;
      const n=noise(x*.47,y*.47), detail=noise(x*4.7,y*4.7), fine=hash(px+x0,py+y0);
      let main=Infinity;
      for(const [ax,ay,bx,by] of lanes) main=Math.min(main,dist(x,y,ax,ay,bx,by));
      const pad=Math.hypot(x-m.playerStart.x,y-m.playerStart.y);
      let apron=0;
      for(const a of aprons)apron=Math.max(apron,smooth((a.radius-Math.hypot((x-a.x)/1.3,y-a.y))*2)*.7);
      // Wind-streaked sand advances over expansion joints and breaks into
      // thinner islands. Only the exposed portions of a slab have a hard lip.
      const wind=noise(x*1.34+y*.61,y*4.7-x*1.62);
      const cloud=noise(x*1.19-y*.87,x*.98+y*1.17);
      const bank=laneRadius-main+(n-.5)*2.55+(cloud-.5)*1.18+(wind-.5)*.94+(detail-.5)*.68+(fine-.5)*.26;
      const sand=drift(x,y,ty*m.w+tx);
      const gust=noise(x*.76-y*.92,(y+x*.51)*4.73);
      const erosion=sand>0?smooth((sand-.67+(gust-.5)*.65+(cloud-.5)*.54+(detail-.5)*.32+(fine-.5)*.09)*1.88):0;
      const t=Math.max((.65*smooth(bank+.33)+.35*smooth((bank-.18)*5))*(1-erosion),smooth((2.63-pad)*10),apron);
      const sx=Math.floor(x*.5),sy=Math.floor(y*.5),u=x-sx*2,v=y-sy*2;
      const joint=Math.min(u,v,2-u,2-v),chip=hash(Math.floor(x*9),Math.floor(y*9));
      const grout=joint<.021+(chip>.9 ? .023 : 0) ? (17+12*chip) :
        (Math.min(u,v)<.064? -14*chip : 0);
      const pitting=fine>.976&&detail>.52?-21:fine<.007?14:0;
      const grain=(n-.5)*18+(detail-.5)*17+(fine-.5)*12+(wind-.5)*(17-11*t)
        +(cloud-.5)*14+(gust-.5)*10*(1-t)+((hash(sx,sy)-.5)*13-grout)*t+pitting;
      const k=(py*w+px)*4;
      data.data[k]=mix(239,150,t)+grain;
      data.data[k+1]=mix(158,111,t)+grain;
      data.data[k+2]=mix(88,98,t)+grain;
      data.data[k+3]=255;
    }
    tc.putImageData(data,0,0);
    // All secondary art is clipped to traversable island material; tiny marks
    // are strictly decoration, never additional cover or movement blockers.
    tc.save();tc.globalCompositeOperation='source-atop';
    for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++)if(has(x,y)){
      const i=y*m.w+x,edge=!has(x-1,y)||!has(x+1,y)||!has(x,y-1)||!has(x,y+1);
      const r=hash(x+77,y+19);
      if(m.blocked[i])continue;
      if(r>.82){
        // Chipped slab fissures, deliberately fine and short.
        const a=p(x+.11+r*.19,y+.12),b=p(x+.27+r*.17,y+.38),c=p(x+.18+r*.20,y+.49),d=p(x+.43+r*.15,y+.73);
        line(tc,a,b,'rgba(73,52,42,.23)',.8);line(tc,b,c,'rgba(73,52,42,.23)',.9);line(tc,c,d,'rgba(73,52,42,.2)',.75);
        if(r>.82)line(tc,b,p(x+.66,y+.37),'rgba(80,58,43,.25)',.6);
      }
      if(edge&&r>.32){
        // Low surface rubble and sparse desert scrub, never taller than a mech's foot.
        for(let j=0;j<4;j++){
          const xx=x+.14+hash(x*13+j,y)*.72,yy=y+.14+hash(x,y*11+j)*.72,a=p(xx,yy),size=1.3+hash(x+j*29,y+j)*2.9;
          tc.fillStyle='rgba(66,40,26,.25)';tc.beginPath();tc.ellipse(a.x-1,a.y+1,size*1.3,size*.63,0,0,Math.PI*2);tc.fill();
          poly(tc,[{x:a.x-size,y:a.y},{x:a.x-size*.25,y:a.y-size*.85},{x:a.x+size*.7,y:a.y-size*.36},{x:a.x+size,y:a.y+size*.25},{x:a.x,y:a.y+size*.57}],'#a36c45','#80553a',.45);
          poly(tc,[{x:a.x-size,y:a.y},{x:a.x-size*.25,y:a.y-size*.85},{x:a.x+size*.7,y:a.y-size*.36},{x:a.x,y:a.y}],'#d1a06a');
        }
        if(r>.76){
          const a=p(x+.31,y+.65);
          for(let j=0;j<7;j++){const jx=(hash(x+j,y)-.5)*8,jy=3+hash(x,y+j)*5;line(tc,a,{x:a.x+jx,y:a.y-jy},j%2?'#a99052':'#776b45',1);}
        }
      }
    }
    // Stained aggregate, clustered near slab corners. Restrict broad stains
    // to the receiving lanes so the sand keeps its warmer, quieter value.
    for(const [ax,ay,bx,by] of lanes){
      for(let j=0;j<15;j++){
        const t=hash(j,ax*3+by),x=mix(ax,bx,t),y=mix(ay,by,t);
        if(!has(Math.floor(x),Math.floor(y)))continue;
        const q=p(x,y);
        for(let k=0;k<22;k++){
          const r=hash(k+j*5,by+j),angle=hash(j+ay,ax+k)*Math.PI*2;
          const size=.32+hash(k+ax,j+ay)**4*5;
          tc.beginPath();
          tc.ellipse(q.x+Math.cos(angle)*r*21,q.y+Math.sin(angle)*r*11,size*1.25,size*.58,-.46,0,Math.PI*2);
          tc.fillStyle=k%3===0?'rgba(255,203,152,.105)':'rgba(67,38,36,.09)';tc.fill();
        }
      }
    }
    for(const path of m.desert?.tracks??[]) haulMarks(tc,p,path);
    for(const plant of m.desert?.scrub??[]) dryGrass(tc,p(plant.x,plant.y));
    if(m.hatch) liftSurround(tc,p,m.hatch);
    // Dark sand downwind of the engine and a torn wing at ground level.
    // This layer is part of the terrain, below every unit and path marker.
    for(const part of m.desert?.scrap??[]){
      if(part.style!==11 || !scene.textures.exists('desert-mesh-impact'))continue;
      const q=p(part.x+.5,part.y+1);
      tc.save();tc.translate(q.x,q.y);
      for(const [x,y,r] of [[15,4,43],[46,10,31],[65,-5,29],[-24,13,24]]){
        tc.save();tc.translate(x,y);tc.scale(1,.54);
        const stain=tc.createRadialGradient(0,0,0,0,0,r);
        stain.addColorStop(0,'rgba(55,27,31,.58)');stain.addColorStop(1,'rgba(80,39,29,0)');
        tc.fillStyle=stain;tc.fillRect(-r,-r,2*r,2*r);tc.restore();
      }
      tc.drawImage(scene.textures.get('desert-mesh-impact').getSourceImage() as CanvasImageSource,-129,-64,258,158);
      tc.restore();
    }
    castShadows(tc,p,m);
    shoulderStones(tc,p,m);
    // Curated environmental storytelling. Tiny scrap is baked, not simulated:
    // no extra collision, cover, draw objects or lane restrictions.
    for(const d of m.desert?.dressing??[]){
      const dk=`desert-mesh-dressing-${d.style}`;const x=Math.floor(d.x),y=Math.floor(d.y);
      if(!has(x,y)||m.blocked[y*m.w+x]||!scene.textures.exists(dk))continue;
      const q=p(d.x,d.y),shade=tc.createRadialGradient(q.x-2,q.y+2,1,q.x-2,q.y+2,17);
      shade.addColorStop(0,'rgba(45,31,25,.32)');shade.addColorStop(1,'rgba(45,31,25,0)');tc.fillStyle=shade;tc.fillRect(q.x-22,q.y-18,44,36);
      tc.drawImage(scene.textures.get(dk).getSourceImage() as CanvasImageSource,q.x-29,q.y-20,58,36);
    }
    tc.restore();ctx.drawImage(top,0,0);
    // Circular launch markings use the real start position.
    const c=p(m.playerStart.x,m.playerStart.y);
    if(scene.textures.exists('desert-mesh-deployment')){
      // Rendered flush-mounted deployment platform, same 2.6-tile approach radius.
      ctx.save();ctx.translate(c.x,c.y);ctx.scale(1,.5);ctx.fillStyle='rgba(51,35,27,.15)';ctx.beginPath();ctx.ellipse(0,8,121,121,0,0,Math.PI*2);ctx.fill();ctx.restore();
      ctx.drawImage(scene.textures.get('desert-mesh-deployment').getSourceImage() as CanvasImageSource,c.x-123,c.y-68,246,132);
    }else{
    ctx.save();ctx.translate(c.x,c.y);
    ctx.scale(1,.5);
    ctx.fillStyle='rgba(86,76,65,.27)';ctx.beginPath();ctx.arc(0,0,2.53*TW/Math.sqrt(2),0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#504c43';ctx.lineWidth=8;ctx.beginPath();ctx.arc(0,0,2.53*TW/Math.sqrt(2),0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='#bfb29a';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(0,0,2.59*TW/Math.sqrt(2),0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='#e4b659';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,2.5*TW/Math.sqrt(2),0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='#68594a';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,2.32*TW/Math.sqrt(2),0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='#e1ad45';ctx.lineWidth=5;for(let j=0;j<8;j++){const v=j*Math.PI/4;ctx.beginPath();ctx.arc(0,0,2.42*TW/Math.sqrt(2),v,v+.18);ctx.stroke();}ctx.restore();
    }
    tex.refresh();
  }
  return scene.add.image(x0,y0,key).setOrigin(0).setDepth(-100);
}

// Modular textured prisms share the simulation's footprints and original
// sprite origins: depth ordering, cover guides and fog still use real cells.
function sprite(scene:Phaser.Scene,key:string,w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void){
  if(scene.textures.exists(key))return key;const t=scene.textures.createCanvas(key,w,h)!;draw(t.context);t.refresh();return key;
}
function prism(ctx:CanvasRenderingContext2D,cx:number,cy:number,x:number,y:number,w:number,d:number,h:number,top:string,left:string,right:string,base=0){
  const q=(u:number,v:number,z=0)=>{const p=local(u,v,z);return{x:cx+p.x,y:cy+p.y-base};};
  const a=q(x,y,h),b=q(x+w,y,h),c=q(x+w,y+d,h),e=q(x,y+d,h);
  const b0=q(x+w,y),c0=q(x+w,y+d),e0=q(x,y+d);
  poly(ctx,[e,c,c0,e0],left,'#493b32',.65);poly(ctx,[b,c,c0,b0],right,'#463b32',.65);poly(ctx,[a,b,c,e],top,'#685548',.7);
  return {a,b,c,e,b0,c0,e0};
}
export function desertWallKey(scene:Phaser.Scene,h:1|2,seed:number){
  const baked=`desert-mesh-${h===1?'low':'wall'}-${variant(seed)}`;
  if(scene.textures.exists(baked))return baked;
  const v=((seed%4)+4)%4,key=`desert-cover-v2-${h}-${v}`,hh=DESERT_COVER_PX[h];
  return sprite(scene,key,64,32+hh,ctx=>{
    if(h===2){
      // Upright scrap bulkhead, continuous solid panel from ground to crest.
      const p=prism(ctx,32,hh,.045,.045,.91,.91,hh, v===1?'#91806a':'#88877d','#514d46','#6e6254');
      for(const [a,b,d,e] of [[p.e,p.c,p.c0,p.e0],[p.b,p.c,p.c0,p.b0]]){
        const q=(u:number,t:number)=>({x:mix(mix(a.x,b.x,u),mix(e.x,d.x,u),t),y:mix(mix(a.y,b.y,u),mix(e.y,d.y,u),t)});
        poly(ctx,[q(.12,.13),q(.88,.13),q(.88,.86),q(.12,.86)],'#514a42','#302e2b',1);
        for(let j=1;j<5;j++)line(ctx,q(j/5,.19),q(j/5,.80),'#786958',2);
        line(ctx,q(.13,.84),q(.87,.16),'#a28b71',3);
        line(ctx,a,b,'#d2a257',3);line(ctx,a,e,'#927d63',3);line(ctx,b,d,'#796b5a',3);
        line(ctx,e,d,'#352f2d',3);
        for(let j=0;j<5;j++){const u=(j+.5)/5;line(ctx,q(u,.02),q(u+.07,.05),'#514a3f',2);}
        for(const u of [.09,.91])for(const t of [.15,.5,.84]){
          const c=q(u,t);ctx.fillStyle='#b6a285';ctx.fillRect(c.x-1,c.y-1,2,2);
        }
      }
      line(ctx,p.a,p.b,'#c8b293',1.5);line(ctx,p.a,p.e,'#c8b293',1.5);
    }else{
      // Low stacked concrete/metal revetment, no spurious tall protrusions.
      prism(ctx,32,hh,.06,.06,.88,.88,5,'#938572','#6a5b4b','#7b6c58');
      const p=prism(ctx,32,hh,.14,.14,.72,.72,hh-5,'#b0a38d','#766b5d','#938271',5);
      for(const [a,b,c,d] of [[p.e,p.c,p.c0,p.e0],[p.b,p.c,p.c0,p.b0]]){
        const q=(u:number,t:number)=>({x:mix(mix(a.x,b.x,u),mix(d.x,c.x,u),t),y:mix(mix(a.y,b.y,u),mix(d.y,c.y,u),t)});
        line(ctx,q(0,.48),q(1,.48),'#5d5346',1.5);
        line(ctx,q(.45,.05),q(.45,.48),'#63594c',1);
        line(ctx,q(.67,.48),q(.67,.96),'#63594c',1);
        poly(ctx,[q(.13,.16),q(.31,.16),q(.24,.42),q(.06,.42)],'#d29c4a');
        poly(ctx,[q(.49,.16),q(.67,.16),q(.60,.42),q(.42,.42)],'#d29c4a');
        line(ctx,q(0,.08),q(1,.08),'#d4c5ad',1);
      }
    }
  });
}
export function desertRockKey(scene:Phaser.Scene,seed:number,style?:number){
  const baked=`desert-mesh-scrap-${style??variant(seed)}`;
  if(scene.textures.exists(baked))return baked;
  const v=((seed%5)+5)%5,key=`desert-obstacle-v2-${v}`,hh=DESERT_COVER_PX[2];
  return sprite(scene,key,64,32+hh,ctx=>{
    // Every variant is a wall-tier obstruction, not small decorative rubble.
    const q=(x:number,y:number,z=0)=>{const p=local(x,y,z);return{x:32+p.x,y:hh+p.y};};
    if(v===2 || v===4){
      const p=prism(ctx,32,hh,.045,.045,.91,.91,hh,'#8e7660','#654c3c','#88664c');
      if(v===2){
        // Compressed salvage bale, wrapped in thick steel binding.
        for(const [a,b,c,d] of [[p.e,p.c,p.c0,p.e0],[p.b,p.c,p.c0,p.b0]]){
          const pt=(u:number,t:number)=>({x:mix(mix(a.x,b.x,u),mix(d.x,c.x,u),t),y:mix(mix(a.y,b.y,u),mix(d.y,c.y,u),t)});
          for(let j=0;j<14;j++){const u=hash(j,v)*.7+.06,t=hash(v,j)*.8+.04;line(ctx,pt(u,t),pt(Math.min(.97,u+.22),Math.min(.98,t+.13)),j%2?'#4e4b45':'#b58d6d',3);}
          for(const u of [.23,.77])line(ctx,pt(u,0),pt(u,1),'#adada0',3);
        }
        for(const u of [.23,.77])line(ctx,q(u,.045,hh),q(u,.955,hh),'#c3baa5',3);
      }else{
        // stacked industrial block with corrugated salvaged sheet panels
        for(const [a,b,c,d] of [[p.e,p.c,p.c0,p.e0],[p.b,p.c,p.c0,p.b0]]){
          for(let j=1;j<6;j++){const t=j/6;line(ctx,{x:mix(a.x,d.x,t),y:mix(a.y,d.y,t)},{x:mix(b.x,c.x,t),y:mix(b.y,c.y,t)},'#4c4741',2);}
          line(ctx,a,d,'#a88b67',2);line(ctx,b,c,'#a88b67',2);
        }
      }
      return;
    }
    // Broad, steep sandstone buttress with a crest at the shared tier.
    const a=q(.10,.12,hh-9),b=q(.76,.10,hh-4),c=q(.89,.78,hh-10),d=q(.22,.90,hh-7),e=q(.43,.40,hh);
    const A=q(.035,.035),B=q(.965,.035),C=q(.965,.965),D=q(.035,.965);
    poly(ctx,[d,c,C,D],'#976440','#66482f');poly(ctx,[b,c,C,B],'#a9764e','#694b36');
    poly(ctx,[a,b,e],'#d19b67');poly(ctx,[b,c,e],'#be8958');poly(ctx,[c,d,e],'#b48051');poly(ctx,[d,a,e],'#d8a573');
    poly(ctx,[d,q(.72,.90,hh-19),C,D],'#865a3e');
    line(ctx,q(.10,.965,16),q(.94,.965,16),'#bd8c62',1.5);
    line(ctx,q(.965,.09,25),q(.965,.91,21),'#cc9766',1);
  });
}
export function desertBuildingKey(scene:Phaser.Scene,b:Building,seed:number,crossing=false){
  // Reinforced canal shelters use the existing detailed scrap bulkheads.
  // Leave the wall collision and the building's depth anchor intact.
  if(crossing && (b.w===1 || b.d===1) && scene.textures.exists('desert-mesh-wall-0')){
    const width=(b.w+b.d)*TW/2,height=(b.w+b.d)*TH/2+82;
    return sprite(scene,'canal-bulkhead-'+b.w+'-'+b.d,width,height,ctx=>{
      for(let i=0;i<Math.max(b.w,b.d);i++){
        const x=(b.w===1?b.d-1-i:i)*TW/2,y=i*TH/2;
        for(let j=0;j<2;j++){
          const img=scene.textures.get('desert-mesh-wall-'+((i+j)%3)).getSourceImage() as CanvasImageSource;
          ctx.drawImage(img,x,y+(j?0:28),64,86);
        }
      }
    });
  }
  if(b.w===2&&b.d===2&&scene.textures.exists('desert-mesh-workshop'))return 'desert-mesh-workshop';
  const body=DESERT_COVER_PX[3],key=`desert-workshop-v2-${b.w}-${b.d}-${seed}`,w=(b.w+b.d)*TW/2+8,ht=(b.w+b.d)*TH/2+body+12;
  return sprite(scene,key,w,ht,ctx=>{
    const cx=w/2-(b.w-b.d)*TW/4,cy=ht-(b.w+b.d)*TH/2;
    const q=prism(ctx,cx,cy,.025,.025,b.w-.05,b.d-.05,body,'#83776b','#504b48','#64584e');
    // roof seam, ribbed walls, frame, warm hazard accents
    for(const [a,z,c,d] of [[q.e,q.c,q.c0,q.e0],[q.b,q.c,q.c0,q.b0]]){
      for(let t=.18;t<1;t+=.24)line(ctx,{x:mix(a.x,z.x,t),y:mix(a.y,z.y,t)},{x:mix(d.x,c.x,t),y:mix(d.y,c.y,t)},'#918071',2);
      line(ctx,a,z,'#c89951',4);line(ctx,d,c,'#443b34',3);
    }
    prism(ctx,cx,cy,.2,.20,.65,.55,7,'#9b8d78','#5b5147','#776957',body);
    for(let x=.15;x<b.w-.1;x+=.45){
      const a=local(x,.15,body+1),z=local(x,b.d-.15,body+1);
      line(ctx,{x:cx+a.x,y:cy+a.y},{x:cx+z.x,y:cy+z.y},'#645c51',1.5);
    }
  });
}

