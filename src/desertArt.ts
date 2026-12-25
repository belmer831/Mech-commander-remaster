import Phaser from 'phaser';
import { OX, OY, TW, TH, toScreen } from './iso';
import type { GameMap, Building } from './map';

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
  const v=((seed%4)+4)%4,key=`desert-cover-${h}-${v}`,hh=h===2?24:14;
  return sprite(scene,key,64,32+hh,ctx=>{
    if(h===2){
      const p=prism(ctx,32,hh,0.035,0.035,.93,.93,23, v===1?'#826c54':'#82786d','#4e4944','#63564a');
      // structural frame, recessed side panels and diagonal bracing
      for(const [a,b,d,e] of [[p.e,p.c,p.c0,p.e0],[p.b,p.c,p.c0,p.b0]]){
        line(ctx,a,d,'#9a7e5c',2);line(ctx,b,e,'#74614f',1.5);
        line(ctx,a,b,'#d3a450',3);line(ctx,a,e,'#78634c',2);line(ctx,b,d,'#665649',2);
        line(ctx,e,d,'#352f2d',2);
      }
      line(ctx,p.a,p.b,'#c59c5e',2);line(ctx,p.a,p.e,'#c59c5e',2);
      for(let j=0;j<3;j++){const t=(j+.3)/3;const a={x:mix(p.e.x,p.c.x,t),y:mix(p.e.y,p.c.y,t)};line(ctx,a,{x:a.x+3,y:a.y+1.5},'#503d2e',2);}
    }else{
      // Low concrete salvage barricades, matching the existing cover tier.
      const p=prism(ctx,32,hh,.12,.12,.76,.76,12,'#b2a594','#796e62','#958471');
      const a={x:mix(p.e.x,p.c.x,.20),y:mix(p.e.y,p.c.y,.20)+4},b={x:mix(p.e.x,p.c.x,.40),y:mix(p.e.y,p.c.y,.40)+4};
      line(ctx,a,b,'#d99c40',4);const c={x:mix(p.e.x,p.c.x,.62),y:mix(p.e.y,p.c.y,.62)+4},d={x:mix(p.e.x,p.c.x,.80),y:mix(p.e.y,p.c.y,.80)+4};line(ctx,c,d,'#d99c40',4);
      line(ctx,p.a,p.b,'#d2c5ae',1.5);
    }
  });
}
export function desertRockKey(scene:Phaser.Scene,seed:number){
  const v=((seed%5)+5)%5,key=`desert-rock-${v}`;
  return sprite(scene,key,64,56,ctx=>{
    // Irregular faceted boulders with a sunlit cap and shaded faces.
    const q=(x:number,y:number)=>({x,y});
    if(v===2 || v===4){
      // Collapsed pipe bundles and industrial salvage. Same footprint/cover
      // tier as rock modules, so dressing cannot lie about collision.
      prism(ctx,32,42,.05,.1,.82,.78,4,'#8d735c','#674d36','#7b5a3e');
      if(v===2){
        for(const [dx,dy] of [[-7,-3],[3,1],[-3,7]]){
          ctx.save();ctx.translate(32+dx,34+dy);ctx.rotate(-.47);
          ctx.fillStyle='#775144';ctx.fillRect(-13,-5,25,10);
          ctx.fillStyle='#a2775d';ctx.fillRect(-12,-5,23,3);
          ctx.fillStyle='#443d36';ctx.beginPath();ctx.ellipse(12,0,4,5,0,0,Math.PI*2);ctx.fill();
          ctx.strokeStyle='#b18a6b';ctx.lineWidth=1.4;ctx.stroke();ctx.restore();
        }
      }else{
        prism(ctx,32,42,.11,.10,.43,.67,11,'#9b7652','#735840','#896747',4);
        prism(ctx,32,42,.58,.12,.26,.35,7,'#72675c','#50483e','#625549',4);
      }
      return;
    }
    const a=q(16+v,31),b=q(27,17-v),c=q(43-v,20),d=q(51-v,31),e=q(39,41),f=q(21,42);
    poly(ctx,[a,b,c,d,e,f],'#9e643e','#62442f');
    poly(ctx,[a,b,c,q(34,29),f],'#cb945b');poly(ctx,[q(34,29),c,d,e],'#a67047');poly(ctx,[a,q(34,29),e,f],'#8c5839');
    poly(ctx,[q(5,38),q(11,31),q(22,35),q(25,44),q(14,48),q(5,45)],'#aa7447','#785039');
    poly(ctx,[q(39,40),q(49,32),q(59,37),q(58,46),q(45,49)],'#bd8854','#785039');
  });
}
export function desertBuildingKey(scene:Phaser.Scene,b:Building,seed:number){
  const key=`desert-workshop-${b.w}-${b.d}-${seed}`,w=(b.w+b.d)*TW/2+8,ht=(b.w+b.d)*TH/2+b.h+30;
  return sprite(scene,key,w,ht,ctx=>{
    const cx=w/2-(b.w-b.d)*TW/4,cy=ht-(b.w+b.d)*TH/2;
    const q=prism(ctx,cx,cy,.025,.025,b.w-.05,b.d-.05,b.h,'#83776b','#504b48','#64584e');
    // roof seam, ribbed walls, frame, warm hazard accents
    for(const [a,z,c,d] of [[q.e,q.c,q.c0,q.e0],[q.b,q.c,q.c0,q.b0]]){
      for(let t=.18;t<1;t+=.24)line(ctx,{x:mix(a.x,z.x,t),y:mix(a.y,z.y,t)},{x:mix(d.x,c.x,t),y:mix(d.y,c.y,t)},'#918071',2);
      line(ctx,a,z,'#c89951',4);line(ctx,d,c,'#443b34',3);
    }
    prism(ctx,cx,cy,.2,.20,.65,.55,7,'#9b8d78','#5b5147','#776957',b.h);
    const a=local(.55,.55,b.h+8);const x=cx+a.x,y=cy+a.y;line(ctx,{x,y},{x:x-2,y:y-14},'#554b42',2);
    ctx.fillStyle='#bfb0a0';ctx.beginPath();ctx.ellipse(x-1,y-15,8,5,-.65,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#6e6257';ctx.stroke();
  });
}
