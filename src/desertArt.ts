import Phaser from 'phaser';
import { OX, OY, TW, TH, toScreen } from './iso';
import type { GameMap, Building } from './map';
import { DESERT_COVER_PX } from './desertLayout';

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
  const w=Math.ceil(x1-x0)+3,h=Math.ceil(y1-y0)+23,key='desert-island-'+(m.desert?.key ?? 'default');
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
        const a=p(ax,ay),b=p(bx,by),c=p(bx,by,16),d=p(ax,ay,16),v=hash(x,y)*12;
        poly(ctx,[a,b,c,d],side?color(123+v,77+v,47+v):color(152+v,92+v,53+v));
        poly(ctx,[p(ax,ay,5),p(bx,by,5),p(bx,by,9),p(ax,ay,9)],side?'#9d633b':'#bc8351');
        poly(ctx,[p(ax,ay,12),p(bx,by,12),c,d],side?'#79513b':'#936143');
        line(ctx,a,b,side?'#d6a26a':'#e1b67f',1);
      }
    }
    const top=document.createElement('canvas');top.width=w;top.height=h;const tc=top.getContext('2d')!;
    const data=tc.createImageData(w,h);
    const lanes=m.desert?.lanes??[],aprons=m.desert?.aprons??[];
    for(let py=0;py<h;py++)for(let px=0;px<w;px++){
      const a=(x0+px+.5-OX)/(TW/2),b=(y0+py+.5-OY)/(TH/2);
      const x=(a+b)/2,y=(b-a)/2,tx=Math.floor(x),ty=Math.floor(y);if(!has(tx,ty))continue;
      const n=noise(x*.63,y*.63), detail=noise(x*3.7,y*3.7), fine=hash(px+x0,py+y0);
      let main=Infinity;for(const [ax,ay,bx,by] of lanes) main=Math.min(main,dist(x,y,ax,ay,bx,by));
      const pad=Math.hypot(x-m.playerStart.x,y-m.playerStart.y);let apron=0;for(const a of aprons)apron=Math.max(apron,smooth((a.radius-Math.hypot((x-a.x)/1.3,y-a.y))*1.8)*.5);
      const paved=smooth((3.1-main+(n-.5)*2.8)/1.6);
      const steel=smooth((2.65-pad)*7), hatch=apron;
      const t=Math.max(paved,steel,hatch);
      const seam=Math.min(Math.abs((x+.013)%2),Math.abs((y+.013)%2));
      const grout=t>.53&&seam<.025?7:0;
      const ruts=paved>.2 && Math.abs(main-.64)<.035 ? 9 : 0;
      const grit=fine>.981&&detail>.55 ? -13 : 0;
      const grain=(n-.5)*16+(detail-.5)*13+(fine-.5)*9-grout-ruts+grit;
      const k=(py*w+px)*4;
      data.data[k]=mix(199,125,t)+grain;data.data[k+1]=mix(147,113,t)+grain;data.data[k+2]=mix(91,103,t)+grain;data.data[k+3]=255;
    }
    tc.putImageData(data,0,0);ctx.drawImage(top,0,0);
    // Circular launch markings use the real start position.
    const c=p(m.playerStart.x,m.playerStart.y);ctx.save();ctx.translate(c.x,c.y);
    ctx.scale(1,.5);ctx.strokeStyle='#e4b659';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,2.5*TW/Math.sqrt(2),0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='#68594a';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,2.32*TW/Math.sqrt(2),0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='#e1ad45';ctx.lineWidth=5;for(let j=0;j<8;j++){const v=j*Math.PI/4;ctx.beginPath();ctx.arc(0,0,2.42*TW/Math.sqrt(2),v,v+.18);ctx.stroke();}ctx.restore();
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
export function desertRockKey(scene:Phaser.Scene,seed:number){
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
