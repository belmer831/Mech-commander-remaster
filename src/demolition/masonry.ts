import { rng } from '../map';
import { crackStage, distance2, type Panel, type Point, type Scorch, type Site, type Structure } from './fracture';

type Pen=CanvasRenderingContext2D;

function polygon(c:Pen,points:Point[]){
  c.moveTo(points[0].x,points[0].y);
  for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y);
  c.closePath();
}

// Reuse the same small stencils when later impacts redraw a facade. A
// feathered soot halo, chipped lip and dark centre read at street zoom.
const burns:HTMLCanvasElement[]=[];
function stencil(index:number){
  if(burns[index])return burns[index];
  const tile=burns[index]=document.createElement('canvas');
  tile.width=tile.height=48;
  const c=tile.getContext('2d')!,rand=rng(501+index*37);
  c.translate(24,24);c.rotate((rand()-.5)*1.6);c.scale(.98,.8+rand()*.17);
  const soot=c.createRadialGradient(0,0,1,0,0,24);
  soot.addColorStop(0,'#190f20f5');soot.addColorStop(.39,'#32212da1');
  soot.addColorStop(.72,'#4d303733');soot.addColorStop(1,'#522f3400');
  c.fillStyle=soot;c.fillRect(-24,-24,48,48);
  for(let i=0;i<7;i++){
    const angle=i*.9,r=7+rand()*6;
    c.fillStyle='#34212e72';c.beginPath();
    c.arc(r*Math.cos(angle),r*Math.sin(angle),1+rand()*4,0,2*Math.PI);c.fill();
  }
  c.fillStyle='#1b1624';c.beginPath();
  for(let i=0;i<10;i++){
    const r=6+rand()*4.5;
    c.lineTo(r*Math.cos(i*.628),r*Math.sin(i*.628));
  }
  c.fill();
  c.strokeStyle='#d99260ce';c.lineWidth=2.7;c.beginPath();
  c.arc(0,0,8,.44,1.24+rand());c.stroke();
  return tile;
}

const burnRadius=(b:Scorch)=>b.radius*(1+.09*(b.hits-1));
function burn(c:Pen,b:Scorch,r:number,alpha:number){
  c.globalAlpha=alpha;
  c.drawImage(stencil(Math.floor(b.x*7+b.y*13)%6),b.x-r,b.y-r,r*2,r*2);
}

// A small temporary stamp between permanent wall updates. Trim only the
// nearby gaps, leaving bare steel and any visible sky free of soot.
export function paintStamp(c:Pen,b:Scorch,structure:Structure){
  const r=burnRadius(b),size=c.canvas.width;
  c.clearRect(0,0,size,size);
  c.scale(size/(2*r),size/(2*r));
  c.translate(r-b.x,r-b.y);
  // A repeated shot is drawn over soot that's already on the wall.
  burn(c,b,r,b.hits===1?.79:.37);
  c.globalAlpha=1;
  if(structure.breached){
    c.globalCompositeOperation='destination-out';
    c.lineWidth=4;
    for(const p of structure.panels)if(p.detached && distance2(b,p)<(r+structure.pitch*2)**2){
      c.beginPath();polygon(c,p.rim);c.fill();c.stroke();
    }
  }
  return 2*r;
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
  c.save();
  for(const panel of panels)if(panel.scorches)for(const b of panel.scorches){
    burn(c,b,burnRadius(b),.69+.1*b.hits);
  }
  c.restore();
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

// A recessed, fractured footing anchors the actual wall and roof fragments.
// It follows the old tile footprint even on narrow, off-centre depots.
export function paintRubble(c:Pen,s:Site,weak:Point,plates:(c:Pen)=>void){
  const {width:w,height:h}=s,corner=s.foot.x-s.x,small=s.kind==='cover';
  const roll=rng(s.x*113+s.y*199);
  const edge=(x:number)=>h-Math.abs(x-corner)*.5;
  const corners=[{x:0,y:edge(0)},{x:w-corner,y:h-w*.5},{x:w,y:edge(w)},{x:corner,y:h}];
  // A skid of soot follows the footprint, interrupted where each bay tore
  // off. Avoid leaving a perfect tile outline around a jagged pile.
  const pad:Point[]=[];
  for(const [i,p] of corners.entries()){
    const q=corners[(i+1)%4],n=Math.round(Math.abs(q.x-p.x)/8);
    for(let j=0;j<n;j++){
      const t=j/n;
      pad.push({x:p.x+(q.x-p.x)*t+roll()*7-3,y:p.y+(q.y-p.y)*t+roll()*8-4});
    }
  }
  c.save();c.lineJoin='round';c.beginPath();polygon(c,pad);
  c.lineWidth=small?8:13;c.strokeStyle='#281b3029';c.stroke();
  c.lineWidth=small?4:7;c.strokeStyle='#30203261';c.stroke();
  c.fillStyle='#302535';c.fill();
  // The roof, broken storeys and remaining sills land where they were seen
  // during the fall. Cool the colours so live windows don't read as powered.
  plates(c);
  c.globalCompositeOperation='source-atop';
  c.fillStyle=small?'#30233245':'#30233257';c.fillRect(-30,0,w+60,h+30);
  const soot=c.createRadialGradient(weak.x,edge(weak.x)-13,0,weak.x,edge(weak.x)-13,small?22:40);
  soot.addColorStop(0,small?'#27192566':'#27192591');soot.addColorStop(1,'#31203100');
  c.fillStyle=soot;c.fillRect(-30,0,w+60,h+30);
  c.restore();

  // Broken sill, exposed ends of reinforcing steel and a few chips. Leave
  // most of the surviving panels visible, particularly the vent covers.
  for(const dir of [-1,1]){
    const length=dir<0?corner:w-corner;
    c.save();c.transform(dir,-.5,0,1,corner,h);
    for(let x=2;x<length-4;){
      const size=Math.min(length-x,5+roll()*(small?8:14));
      const height=1+roll()*(small?3:5);
      c.fillStyle='#392b3a';c.beginPath();
      c.moveTo(x,1);c.lineTo(x,-height);c.lineTo(x+size,-height*.55);
      c.lineTo(x+size-1,1);c.fill();
      c.beginPath();c.moveTo(x,-height);c.lineTo(x+2,-height-2);
      c.lineTo(x+size,-height*.55-1.5);c.lineTo(x+size,-height*.55);
      c.fillStyle=dir<0?'#85645e':'#b2846d';c.fill();
      if(roll()<.42){
        c.strokeStyle='#221d29';c.lineWidth=1.4;c.beginPath();
        c.moveTo(x+2,-height);c.lineTo(x+2,-height-5);
        c.lineTo(x+roll()*7,-height-8);c.stroke();
      }
      x+=size+2+roll()*6;
    }
    c.restore();
  }

  // A snapped length of frame and its concrete collar lie across the
  // impact side. A small prop sheds a short piece of its coloured trim.
  const x=Math.max(12,Math.min(w-12,weak.x)),dir=x<corner?-1:1;
  c.save();c.translate(x,edge(x)-(small?5:11));
  c.scale(dir*(small?.66:1),small?.66:1);
  c.rotate(-.28-roll()*.43);
  const length=small?12:15+roll()*11;
  c.fillStyle='#211c2bb0';c.beginPath();c.ellipse(1,3,length+1,5,0,0,Math.PI*2);c.fill();
  c.beginPath();c.moveTo(-length*.7,0);c.lineTo(-3,-3);c.lineTo(length,-2);
  c.lineTo(length-2,1);c.lineTo(-3,1);c.lineTo(-length*.7,4);
  c.fillStyle='#241e2c';c.fill();
  c.strokeStyle=small?'#d99349':'#907477';c.lineWidth=1.8;
  c.beginPath();c.moveTo(-length*.7,0);c.lineTo(-3,-3);c.lineTo(length,-2);c.stroke();
  for(let i=0;i<(small?2:4);i++){
    c.save();c.translate((roll()-.5)*length*1.45,roll()*9-4);
    c.rotate((roll()-.5)*1.7);
    const size=1.2+roll()*2.8+(i===0?2:0);c.scale(size,size);
    c.fillStyle='#46323b';c.beginPath();c.moveTo(-1,-.35);c.lineTo(-.87,.7);
    c.lineTo(.37,.92);c.lineTo(1,.3);c.lineTo(.92,-.42);c.fill();
    c.fillStyle=i%2?'#976f60':'#c29e86';
    c.beginPath();c.moveTo(-1,-.35);c.lineTo(.16,-.91);c.lineTo(.92,-.42);
    c.lineTo(.37,.18);c.lineTo(-.61,.13);c.fill();
    c.restore();
  }
  c.restore();
}
