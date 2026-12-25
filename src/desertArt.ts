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
  'desert-mesh-dressing-0': new URL('./assets/desert/dressing-0.webp',import.meta.url).href,
  'desert-mesh-dressing-1': new URL('./assets/desert/dressing-1.webp',import.meta.url).href,
  'desert-mesh-dressing-2': new URL('./assets/desert/dressing-2.webp',import.meta.url).href,
  'desert-mesh-deployment': new URL('./assets/desert/deployment.webp',import.meta.url).href,
  'desert-mesh-workshop': new URL('./assets/desert/workshop.webp',import.meta.url).href,
} as const;
export const DESERT_HATCH_KEY='desert-hatch-frames';
const HATCH_ATLAS=new URL('./assets/desert/hatch.webp',import.meta.url).href;
export function preloadDesertKit(scene:Phaser.Scene) {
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
const color=(r:number,g:number,b:number)=>`rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
const local=(x:number,y:number,z=0)=>({x:(x-y)*TW/2,y:(x+y)*TH/2-z});

// Single static canvas texture. Continuous world-space material sampling avoids
// checkerboard seams. It is baked once, never recalculated during a fight.
export function desertFloor(scene:Phaser.Scene,m:GameMap) {
  const mask=m.island!;
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++)if(mask[y*m.w+x]){
    for(const p of [toScreen(x,y),toScreen(x+1,y),toScreen(x+1,y+1),toScreen(x,y+1)]){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);}
  }
  x0=Math.floor(x0)-2;y0=Math.floor(y0)-2;
  const w=Math.ceil(x1-x0)+3,h=Math.ceil(y1-y0)+34,key='desert-island-v5-'+(m.desert?.key ?? 'default');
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
        const a=p(ax,ay),b=p(bx,by),c=p(bx,by,27),d=p(ax,ay,27),v=hash(x,y)*12;
        poly(ctx,[a,b,c,d],side?color(104+v,64+v,43+v):color(144+v,86+v,50+v));
        poly(ctx,[p(ax,ay,3),p(bx,by,3),p(bx,by,7),p(ax,ay,7)],side?'#ac794b':'#cc9861');
        poly(ctx,[p(ax,ay,11),p(bx,by,10),p(bx,by,14),p(ax,ay,16)],side?'#925c39':'#b87846');
        poly(ctx,[p(ax,ay,21),p(bx,by,20),c,d],side?'#704731':'#8c5837');
        line(ctx,a,d,'#61412c',.9);line(ctx,p(ax,ay,4),p(ax,ay,24),'#a06940',.65);
        line(ctx,a,b,side?'#d6a26a':'#e1b67f',1);
      }
    }
    const top=document.createElement('canvas');top.width=w;top.height=h;const tc=top.getContext('2d')!;
    const data=tc.createImageData(w,h);
    const lanes=m.desert?.lanes??[],aprons=m.desert?.aprons??[];
    for(let py=0;py<h;py++)for(let px=0;px<w;px++){
      const a=(x0+px+.5-OX)/(TW/2),b=(y0+py+.5-OY)/(TH/2);
      const x=(a+b)/2,y=(b-a)/2,tx=Math.floor(x),ty=Math.floor(y);if(!has(tx,ty))continue;
      const n=noise(x*.47,y*.47), detail=noise(x*4.7,y*4.7), fine=hash(px+x0,py+y0);
      let main=Infinity,track=Infinity;for(const [ax,ay,bx,by] of lanes) {
        const d=dist(x,y,ax,ay,bx,by);main=Math.min(main,d);
        track=Math.min(track,Math.abs(d-.66),Math.abs(d-1.12));
      }
      const pad=Math.hypot(x-m.playerStart.x,y-m.playerStart.y);let apron=0;for(const a of aprons)apron=Math.max(apron,smooth((a.radius-Math.hypot((x-a.x)/1.3,y-a.y))*2)*.7);
      // Weathered slabs break through windblown sand. High-frequency noise chips
      // the material boundary; the world-space sampling never moves with camera.
      const paved=smooth((3.27-main+(n-.5)*3+(detail-.5)*.68)/1.1);
      const steel=smooth((2.63-pad)*10), hatch=apron;
      const t=Math.max(paved,steel,hatch);
      const f1=x-Math.floor(x),f2=y-Math.floor(y);
      const seam=Math.min(f1,1-f1,f2,1-f2);
      const patch=hash(tx,ty);
      const edge=!has(tx-1,ty)||!has(tx+1,ty)||!has(tx,ty-1)||!has(tx,ty+1);
      const grout=(t>.35||edge) && seam<.018?(t>.35?8+(patch*5):6):0;
      const lip=(t>.45||edge)&&seam>.018&&seam<.038?3:0;
      const ruts=paved>.25 && track<.025 && hash(Math.floor(x*9),Math.floor(y*9))>.22 ? 10 : 0;
      const ripple=noise(x*1.9+y*.8,y*6.2-x*.7);
      const grit=fine>.979&&detail>.51 ? -17 : fine<.009?12:0;
      const grain=(n-.5)*19+(detail-.5)*12+(fine-.5)*7+(ripple-.5)*(1-t)*9+(patch-.5)*7*t-grout+lip-ruts+grit;
      const k=(py*w+px)*4;
      data.data[k]=mix(209,125,t)+grain;data.data[k+1]=mix(145,110,t)+grain;data.data[k+2]=mix(87,105,t)+grain;data.data[k+3]=255;
    }
    tc.putImageData(data,0,0);
    // All secondary art is clipped to traversable island material; tiny marks
    // are strictly decoration, never additional cover or movement blockers.
    tc.save();tc.globalCompositeOperation='source-atop';
    for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++)if(has(x,y)){
      const i=y*m.w+x,edge=!has(x-1,y)||!has(x+1,y)||!has(x,y-1)||!has(x,y+1);
      const q=p(x+.5,y+.5),r=hash(x+77,y+19);
      if(m.blocked[i]){
        // contact darkening and a short directional cast shadow.
        const rise=DESERT_COVER_PX[Math.min(3,m.height[i]) as 1|2|3]??0;
        const dx=-rise*.29,dy=rise*.17;
        const A=p(x,y),B=p(x+1,y),C=p(x+1,y+1),D=p(x,y+1);
        const shadow=(a:Point)=>({x:a.x+dx,y:a.y+dy});
        poly(tc,[A,B,C,shadow(C),shadow(D),shadow(A)],'rgba(51,36,28,.16)');
        const shade=tc.createRadialGradient(q.x-5,q.y+5,2,q.x-6,q.y+5,35);
        shade.addColorStop(0,'rgba(44,29,25,.51)');shade.addColorStop(.59,'rgba(50,33,29,.22)');shade.addColorStop(1,'rgba(50,33,29,0)');
        tc.fillStyle=shade;tc.fillRect(q.x-45,q.y-32,84,65);
        continue;
      }
      if(r>.56){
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
    // Twin worn haul treads on the two long approach lanes. These read as
    // a vehicle route, without adding navigational markup or collision.
    for(const [ax,ay,bx,by] of lanes.filter((_,i)=>i===0||i===2)){
      const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy),nx=-dy/len,ny=dx/len;
      for(const side of [-1,1]){
        for(let t=.12;t<len-.15;t+=.13){
          const drift=Math.sin(t*.46)*.12,off=side*.47+drift;
          const x=ax+dx*t/len+nx*off,y=ay+dy*t/len+ny*off;
          if(!has(Math.floor(x),Math.floor(y))||m.blocked[Math.floor(y)*m.w+Math.floor(x)])continue;
          const a=p(x+nx*.09,y+ny*.09),b=p(x-nx*.09,y-ny*.09);
          line(tc,a,b,'rgba(71,53,43,.19)',1.35);
        }
      }
    }
    // Arrival aprons: steel/concrete threshold, paired inset rails, and
    // worn inward chevrons. Exactly the same 2x2 module for all orientations.
    // The mouth is open, no props or simulated collision on the four tiles.
    for(const inlet of m.approaches??[]){
      const [dx,dy]=inlet.inward,cx=inlet.x+1,cy=inlet.y+1;
      const q=(u:number,v:number)=>p(cx+dx*u-dy*v,cy+dy*u+dx*v);
      poly(tc,[q(-1,-1),q(1,-1),q(1,1),q(-1,1)],'#64635a');
      poly(tc,[q(-.92,-.86),q(.98,-.86),q(.98,.86),q(-.92,.86)],'#827d70');
      for(const side of [-1,1]){
        const inner=.77*side,outer=.94*side;
        poly(tc,[q(-.94,inner),q(.98,inner),q(.98,outer),q(-.94,outer)],'#4e514d');
        line(tc,q(-.92,inner),q(.98,inner),'#b4a88d',1.2);
        for(let t=-.82;t<.95;t+=.34){
          const a=q(t,side*.86);
          tc.fillStyle='#b5a68d';tc.fillRect(a.x-1,a.y-1,2,2);
        }
      }
      // Outer threshold and a subtle interior expansion joint, not UI arrows.
      line(tc,q(-.97,-.77),q(-.97,.77),'#514d42',2.5);
      line(tc,q(.02,-.76),q(.02,.76),'rgba(65,59,51,.52)',1.3);
      for(const z of [-.48,.36]){
        poly(tc,[q(z-.22,-.51),q(z+.22,0),q(z-.22,.51),q(z-.37,.51),q(z+.06,0),q(z-.37,-.51)],'#c59654');
      }
      // Dust scuff marks break up the freshly painted look without reducing
      // the graphic recognition of the identical inlet shape at phone scale.
      for(let j=0;j<72;j++){
        const u=hash(inlet.x+j*7,inlet.y)*1.92-.96,v=hash(inlet.x,inlet.y+j*19)*1.8-.9;
        const a=q(u,v);
        tc.fillStyle=j%3?'rgba(60,53,47,.14)':'rgba(212,164,104,.22)';
        tc.fillRect(a.x,a.y,1.5+hash(j,3)*4,1);
      }
    }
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
export function desertBuildingKey(scene:Phaser.Scene,b:Building,seed:number){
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

