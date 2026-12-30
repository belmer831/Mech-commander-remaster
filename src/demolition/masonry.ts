import { rng } from '../map';
import type { Point, Site, Structure } from './fracture';

type Pen=CanvasRenderingContext2D;
const sky='#102233';

function polygon(c:Pen,points:Point[]){
  c.moveTo(points[0].x,points[0].y);
  for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y);
  c.closePath();
}

// Project the floor edges onto the two exposed faces. Horizontal slabs,
// inset windows and bent uprights give depth inside a hole even at 1× zoom.
function floors(c:Pen,site:Site,rand:()=>number){
  const {width:w,height:h,foot}=site;
  const corner=foot.x-site.x;
  c.fillStyle='#191928';c.fillRect(0,0,w,h);
  const pitch=site.kind==='cover'?12:site.kind==='block'?22:26;
  for(const dir of [-1,1]){
    const length=dir<0?corner:w-corner;
    c.save();c.transform(dir,-.5,0,1,corner,h);
    for(let y=-6;y>-h-pitch;y-=pitch){
      c.fillStyle=dir<0?'#2e2836':'#383041';c.fillRect(0,y-pitch+3,length,pitch-5);
      for(let x=0;x<length;x+=17){
        c.fillStyle=rand()<.65?'#131421':'#211c28';c.fillRect(x+1,y-pitch+6,15,pitch-6);
        if(rand()<.36){
          c.fillStyle='#743827';c.fillRect(x+2,y-7,13,6);
          c.fillStyle=rand()<.6?'#ec6529':'#ffa745';c.fillRect(x+3,y-4,3+rand()*9,2);
        }
        c.fillStyle=dir<0?'#474052':'#625668';c.fillRect(x,y-pitch,2,pitch);
      }
      c.fillStyle='#171926';c.fillRect(0,y,length,5);
      c.fillStyle=dir<0?'#75646a':'#8b7776';c.fillRect(0,y-1,length,2);
    }
    c.restore();
  }
}

// Draw window bays and floor joists once per damaged building, outside the
// complex clip path. Small barriers need no back buffer.
export function interior(site:Site){
  const canvas=document.createElement('canvas');
  canvas.width=site.width;canvas.height=site.height;
  floors(canvas.getContext('2d')!,site,rng(51+site.width));
  return canvas;
}

// A persistent, locally lit cut edge, with small aggregate, spalled concrete
// and exposed steel. Recreate from the same seeds after every change.
export function paintDamage(c:Pen,structure:Structure,backdrop:boolean,rooms?:HTMLCanvasElement){
  const {site,panels,pitch}=structure;
  const rand=rng(51+site.width);
  const cuts=new Path2D();
  for(const p of panels)if(p.detached){
    cuts.moveTo(p.rim[0].x,p.rim[0].y);
    for(const v of p.rim)cuts.lineTo(v.x,v.y);
    cuts.closePath();
  }
  c.lineJoin='round';
  c.strokeStyle='#311f2880';c.lineWidth=11;c.stroke(cuts);
  c.strokeStyle='#261e2c';c.lineWidth=4;c.stroke(cuts);
  c.save();c.clip(cuts);
  if(rooms)c.drawImage(rooms,0,0);
  else floors(c,site,rand);
  // Strip away the silhouette at the roofline rather than painting a dark
  // decal all the way to the original roof. An intact neighbour above a
  // breach leaves the interior visible.
  const columns=Math.ceil(site.width/pitch);
  const tops=new Float32Array(columns).fill(site.height);
  for(const p of panels)if(!p.detached){
    const col=Math.floor(p.rim[0].x*columns/site.width+.5);
    tops[col]=Math.min(tops[col],p.rim[0].y);
  }
  for(const p of panels)if(p.detached){
    const col=Math.floor(p.rim[0].x*columns/site.width+.5);
    if(p.y>=tops[col])continue;
    c.beginPath();polygon(c,p.rim);
    c.globalCompositeOperation=backdrop?'source-over':'destination-out';
    c.fillStyle=c.strokeStyle=sky;c.lineWidth=1.5;c.fill();c.stroke();
    c.globalCompositeOperation='source-over';
  }
  c.restore();
  // Only paint intact panels touching a hole. Match shared edges by vertex
  // identity, not a pixel scan of the uploaded texture.
  const edges=new Set<Point>();
  for(const p of panels)if(p.detached)for(let j=1;j<8;j+=2)edges.add(p.rim[j]);
  for(const p of panels)if(!p.detached)for(let j=1;j<8;j+=2){
    const v=p.rim[j];
    if(!edges.has(v))continue;
    const a=p.rim[j-1],b=p.rim[(j+1)%8];
    c.beginPath();c.moveTo(a.x,a.y);c.lineTo(v.x,v.y);c.lineTo(b.x,b.y);
    c.strokeStyle='#241f31';c.lineWidth=5;c.stroke();
    c.strokeStyle=j===1?'#ffcc92':j===3?'#ba8b76':'#795960';c.lineWidth=2;c.stroke();
    const dx=p.x-v.x,dy=p.y-v.y;
    c.beginPath();c.moveTo(v.x,v.y);c.lineTo(v.x+dx*.64-2,v.y+dy*.64);
    c.lineTo(p.x+dx*.5,p.y+dy*.5);c.lineWidth=1;c.strokeStyle='#391f2a';c.stroke();
    if(rand()<.53){
      c.beginPath();c.moveTo(v.x,v.y);c.lineTo(v.x-dx*.75,v.y-dy*.75);
      c.lineTo(v.x-dx-.9,v.y-dy+3);c.strokeStyle='#151321';c.lineWidth=1.7;c.stroke();
      c.fillStyle='#fb813c';c.fillRect(v.x-1,v.y-1,2.8,1.8);
    }
  }
}

// A low mound of three-face fragments. This becomes part of the static
// scene when the last dust settles. It never participates in collision.
export function paintRubble(c:Pen,s:Site,backdrop:boolean){
  const {width:w,height:h,foot}=s;
  const rand=rng(w*11+h);
  if(backdrop){c.fillStyle=sky;c.fillRect(0,0,w,h);}
  const base=Math.min(h,foot.y-s.y);
  const level=s.kind==='rail'?h*.42:base;
  const tall=s.kind==='tower';
  const height=tall?Math.min(56,h*.22):s.kind==='block'?22:10;
  const corner=foot.x-s.x;
  if(s.kind==='rail'){
    // The viaduct occludes the first floors of the district. Leave exposed
    // beams and buckled track connecting those floors to the pavement.
    c.fillStyle='#252130';c.fillRect(0,0,w,h);
    c.save();c.transform(1,-.5,0,1,0,w*.5);
    for(let y=-45;y<h;y+=21){
      c.fillStyle='#453746';c.fillRect(0,y,w,6);
      c.fillStyle='#866158';c.fillRect(0,y,w,1.5);
    }
    for(let x=8;x<w;x+=19){
      c.fillStyle='#181724';c.fillRect(x,-60,4,h+80);
      c.fillStyle='#6a5256';c.fillRect(x,-60,1.4,h+80);
    }
    c.restore();
  }
  if(tall){
    c.save();
    c.beginPath();c.moveTo(0,h);
    for(let x=0;x<=w+12;x+=12)c.lineTo(x,level-Math.abs(x-corner)*.5-height*(.88+rand()*.62));
    c.lineTo(w,h);c.lineTo(0,h);c.closePath();c.clip();
    floors(c,s,rand);c.restore();
  }
  const stones=Array.from({length:Math.round(w*(tall?1.55:1.24))},()=>{
    const x=rand()*w;
    const depth=s.kind==='block'?Math.min(x,w-x,Math.min(s.building!.w,s.building!.d)*32):0;
    const y=level-Math.abs(x-corner)*.5-height*(rand()+.18+Math.sin(x/w*Math.PI)*.33)-depth*rand()*.79;
    return {x,y,size:(.2+.8*rand())*(tall?11:s.kind==='block'?10:6)};
  }).sort((a,b)=>a.y-b.y);
  if(s.kind==='block'){
    c.fillStyle='#35273285';c.beginPath();c.ellipse(w/2,h-w*.25,w*.48,w*.225,0,0,Math.PI*2);c.fill();
  }
  for(const {x,y,size:k} of stones){
    const light=rand();
    c.save();c.translate(x,y);c.rotate((rand()-.5)*1.3);c.scale(k,k);
    c.fillStyle=light<.55?'#292536':'#453646';
    c.beginPath();c.moveTo(-1,0);c.lineTo(0,.43);c.lineTo(1,0);c.lineTo(.9,.69);
    c.lineTo(-.05,1.1);c.lineTo(-1,.55);c.closePath();c.fill();
    c.fillStyle=light<.55?'#685963':light<.89?'#a78277':'#edb38f';
    c.beginPath();c.moveTo(-1,0);c.lineTo(-.2,-.63);c.lineTo(1,0);c.lineTo(0,.47);c.fill();
    c.fillStyle=light>.94?'#ff7534':'#584251';
    c.beginPath();c.moveTo(0,.47);c.lineTo(1,0);c.lineTo(.9,.69);c.lineTo(-.05,1.1);c.fill();c.restore();
  }
}
