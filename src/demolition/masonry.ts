import { rng } from '../map';
import { crackStage, type Panel, type Point, type Site, type Structure } from './fracture';

type Pen=CanvasRenderingContext2D;

function polygon(c:Pen,points:Point[]){
  c.moveTo(points[0].x,points[0].y);
  for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y);
  c.closePath();
}

// One sheared piece of concrete. A stepped seam opens from the initial
// strike, then the chipped lip catches the same warm light as the building.
function scar(c:Pen,p:Panel,pitch:number){
  const {x,y}=p.strike!,stage=crackStage(p.wear);
  const roll=rng(Math.floor(x*571+y*977));
  const scale=Math.min(1,pitch/13),length=5+stage*2.45,width=1.4+stage*.92;
  c.save();c.translate(x,y);
  c.scale(roll()<.5?-scale:scale,scale);
  c.rotate((roll()-.5)*.6);
  // Keep the soot subdued so the original windows read through the stain.
  const soot=c.createRadialGradient(0,0,1,0,0,7+stage*2.3);
  soot.addColorStop(0,'#231827aa');soot.addColorStop(1,'#38233400');
  c.fillStyle=soot;c.fillRect(-24,-24,48,48);
  const seam=new Path2D();
  seam.moveTo(-length*.55,-length*.87);
  seam.lineTo(-length*.14,-length*.46);
  seam.lineTo(-length*.19,-length*.19);
  seam.lineTo(length*.21,length*.12);
  seam.lineTo(length*.14,length*.5);
  seam.lineTo(length*.6,length*.85);
  c.lineJoin='bevel';
  if(stage>=3){
    c.save();c.translate(-1.35,.45);c.lineWidth=1.8;c.strokeStyle='#c39779bf';c.stroke(seam);c.restore();
  }
  c.lineWidth=1.5+stage*.18;c.strokeStyle='#261d2a';c.stroke(seam);
  c.beginPath();
  c.moveTo(-width,-width*.47);c.lineTo(-width*.23,-width);
  c.lineTo(width*.7,-width*.58);c.lineTo(width,width*.25);
  c.lineTo(width*.17,width);c.lineTo(-width*.78,width*.51);c.closePath();
  c.fillStyle='#392936';c.fill();
  c.beginPath();c.moveTo(-width,-width*.47);c.lineTo(-width*.23,-width);
  c.lineTo(width*.7,-width*.58);c.lineTo(0,-width*.32);c.lineTo(-width*.7,width*.23);
  c.fillStyle='#1c1927';c.fill();
  if(stage>=2){
    c.beginPath();c.moveTo(-width*.78,width*.51);c.lineTo(width*.17,width);
    c.lineTo(width,width*.25);c.lineTo(width*.55,width*.24);
    c.lineTo(-width*.05,width*.55);c.closePath();
    c.fillStyle=stage>=6?'#edb789':'#af8171';c.fill();
  }
  c.restore();
}

// Project the floor edges onto the two exposed faces. Horizontal slabs,
// inset windows and bent uprights give depth inside a hole even at 1× zoom.
function floors(c:Pen,site:Site,rand:()=>number){
  const {width:w,height:h,foot}=site;
  const corner=Math.max(0,Math.min(w,foot.x-site.x));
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
        if(rand()<.32){
          // Exposed diagonals behind torn cladding. They sit between the
          // recessed window bays and the continuous concrete floor plates.
          const left=rand()<.5;
          c.beginPath();c.moveTo(left?x:x+16,y-1);c.lineTo(left?x+16:x,y-pitch+4);
          c.lineWidth=3.5;c.strokeStyle='#181625';c.stroke();
          c.lineWidth=1.6;c.strokeStyle=dir<0?'#635263':'#987b70';c.stroke();
        }
        c.fillStyle=dir<0?'#474052':'#625668';c.fillRect(x,y-pitch,2,pitch);
        if(x%51===0){
          c.fillStyle='#372c39';c.fillRect(x,y-pitch,4,pitch);
          c.fillStyle=dir<0?'#796067':'#ba9380';c.fillRect(x,y-pitch,1.3,pitch);
        }
      }
      c.fillStyle='#171926';c.fillRect(0,y,length,5);
      c.fillStyle=dir<0?'#75646a':'#8b7776';c.fillRect(0,y-1,length,2);
      if(site.kind==='cover')continue;
      // Broken slabs resting at different depths on each exposed storey.
      for(let x=2;x<length-10;x+=11+rand()*18){
        const size=5+8*rand(),lift=1+rand()*6;
        c.beginPath();c.moveTo(x,y);c.lineTo(x+2,y-lift);
        c.lineTo(x+size*.82,y-lift*.61);c.lineTo(x+size,y+.6);
        c.fillStyle=dir<0?'#4d3d48':'#6b5056';c.fill();
        c.beginPath();c.moveTo(x+1,y-lift);c.lineTo(x+size*.8,y-lift*.61);
        c.strokeStyle=rand()<.24?'#ed9557':'#aa8781';c.lineWidth=1.4;c.stroke();
        c.fillStyle='#241926';c.fillRect(x+size+1,y-2,2+3*rand(),3);
      }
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
export function paintDamage(c:Pen,structure:Structure,rooms?:HTMLCanvasElement){
  const {site,panels,pitch}=structure;
  for(const p of panels)if(p.strike && !p.detached)scar(c,p,pitch);
  if(!structure.breached)return;
  const rand=rng(51+site.width);
  const cuts=new Path2D();
  for(const p of panels)if(p.detached){
    cuts.moveTo(p.rim[0].x,p.rim[0].y);
    for(const v of p.rim)cuts.lineTo(v.x,v.y);
    cuts.closePath();
  }
  c.lineJoin='round';
  c.strokeStyle='#341f3033';c.lineWidth=24;c.stroke(cuts);
  c.strokeStyle='#311f2899';c.lineWidth=11;c.stroke(cuts);
  c.strokeStyle='#261e2c';c.lineWidth=4;c.stroke(cuts);
  c.save();c.clip(cuts);
  if(rooms)c.drawImage(rooms,0,0);
  else floors(c,site,rand);
  // Freestanding roofs can reveal the real scene below. A perimeter roof
  // always exposes a solid cross-section of the frame, even at the skyline.
  if(!structure.backdrop){
    const columns=Math.ceil(site.width/pitch);
    const tops=new Float32Array(columns).fill(site.height);
    for(const p of panels)if(!p.detached){
      const col=Math.floor(p.rim[0].x*columns/site.width+.5);
      tops[col]=Math.min(tops[col],p.rim[0].y);
    }
    c.globalCompositeOperation='destination-out';
    c.lineWidth=1.5;
    for(const p of panels)if(p.detached){
      const col=Math.floor(p.rim[0].x*columns/site.width+.5);
      if(p.y>=tops[col])continue;
      c.beginPath();polygon(c,p.rim);c.fill();c.stroke();
    }
  }
  c.restore();
  // Only paint intact panels touching a hole. Match shared edges by vertex
  // identity, not a pixel scan of the uploaded texture.
  const edges=new Set<Point>();
  for(const p of panels)if(p.detached)for(let j=1;j<8;j+=2)edges.add(p.rim[j]);
  for(const p of panels)if(!p.detached)for(let j=1;j<8;j+=2){
    const v=p.rim[j];
    if(!edges.has(v))continue;
    // Seed by the shared vertex so a hit elsewhere cannot move this rebar.
    const roll=rng(Math.floor(v.x*1531+v.y*73));
    const a=p.rim[j-1],b=p.rim[(j+1)%8];
    c.beginPath();c.moveTo(a.x,a.y);c.lineTo(v.x,v.y);c.lineTo(b.x,b.y);
    c.strokeStyle='#241f31';c.lineWidth=5;c.stroke();
    c.strokeStyle=j===1?'#bc876d':j===3?'#986d62':'#644852';c.lineWidth=1.7;c.stroke();
    const dx=p.x-v.x,dy=p.y-v.y;
    const k=.3+roll()*.64;
    c.beginPath();c.moveTo(a.x,a.y);c.lineTo(v.x+dx*k,v.y+dy*k);
    c.lineTo(v.x+(b.x-v.x)*.4,v.y+(b.y-v.y)*.4);
    c.fillStyle=roll()<.55?'#543640':'#281d2d';c.fill();
    c.beginPath();c.moveTo(v.x,v.y);
    c.lineTo(v.x+(a.x-v.x)*k,v.y+(a.y-v.y)*k);
    c.lineWidth=2;
    c.strokeStyle=j===1?'#ffcf91':roll()<.25?'#ff864c':'#bb866c';c.stroke();
    if(roll()<.26){
      c.beginPath();c.moveTo(v.x,v.y);c.lineTo(v.x-dx*.75,v.y-dy*.75);
      c.lineTo(v.x-dx-.9,v.y-dy+3);c.strokeStyle='#151321';c.lineWidth=1.7;c.stroke();
      c.fillStyle='#fb813c';c.fillRect(v.x-1,v.y-1,2.8,1.8);
    }
  }
}

// A low mound of three-face fragments. This becomes part of the static
// scene when the last dust settles. It never participates in collision.
export function paintRubble(c:Pen,s:Site){
  const {width:w,height:h,foot}=s;
  const rand=rng(w*11+h);
  const level=Math.min(h,foot.y-s.y),corner=foot.x-s.x;
  const height=s.kind==='block'?22:10;
  const stones=Array.from({length:Math.round(w*1.24)},()=>{
    const x=rand()*w;
    const depth=s.kind==='block'?Math.min(x,w-x,Math.min(s.building!.w,s.building!.d)*32):0;
    const y=level-Math.abs(x-corner)*.5-height*(rand()+.18+Math.sin(x/w*Math.PI)*.33)-depth*rand()*.79;
    return {x,y,size:(.2+.8*rand())*(s.kind==='block'?10:6)};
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
