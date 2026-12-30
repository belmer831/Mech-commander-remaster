import type Phaser from 'phaser';
import { bounds, tile } from '../crossing';
import { toScreen, HW } from '../iso';
import { rng, type GameMap } from '../map';
import { frames } from '../performance';
import type { Damage, Panel, Point, Site } from './fracture';

type Pen=CanvasRenderingContext2D;
type Texture=Phaser.Textures.CanvasTexture;
type Image=Phaser.GameObjects.Image;
type Paint=(c:Pen,left:number,top:number,size:number)=>void;
type Pile=Point & {
  levels:Float32Array;mass:number;depth:number;lean:number;tex?:Texture;image?:Image;
};
type Slot={tex:Texture;image:Image;shadow:Image;dust:Image};
type Flight={
  from:Point;contact:Point;rest:Point;up:number;duration:number;bounce:number;
  spin:number;angle:number;tilt:number;size:number;lift:number;thickness:number;
};
type Piece={flight:Flight;slot:Slot;pile:Pile;age:number;outline:Point[]};
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const scale=2,span=24,gravity=690,bedW=96,bedH=84,bedScale=1.5;
const cols=21,rows=17;
const shadowKey='garrison-fragment-contact';

// Build up a little patch of ground under each actual breach. Reserve
// space for pieces already on the way so a salvo doesn't land flat.
function stack(p:Pile,dx:number,dy:number,mass:number,small:boolean){
  const {levels}=p;
  const cx=Math.round(dx/3)+10,cy=Math.round(dy/3)+8;
  const lift=levels[cy*cols+cx];
  const radius=5+5*Math.sqrt(mass);
  const top=Math.min(small?10:19,lift+1.8+mass*2.9);
  for(let j=Math.max(0,cy-3);j<Math.min(rows,cy+4);j++)
    for(let i=Math.max(0,cx-4);i<Math.min(cols,cx+5);i++){
      const d=Math.sqrt((i-cx)**2*9+(j-cy)**2*23);
      if(d<radius){
        const index=j*cols+i;
        levels[index]=Math.max(levels[index],top-d*.61);
      }
    }
  p.mass+=mass;
  return lift;
}

// Resolve flight, rebound and friction analytically. Even if a frame skips
// contact, the sprite and the permanent imprint use the very same final pose.
export function fragmentPose(f:Flight,age:number){
  const t=clamp(age/f.duration),u=clamp((age-f.duration)/f.bounce);
  const skip=u*(2-u);
  const x=f.from.x+(f.contact.x-f.from.x)*t+(f.rest.x-f.contact.x)*skip;
  const ground=f.contact.y+(f.rest.y-f.contact.y)*skip;
  const hop=u<.71?u*(.71-u):.78*(u-.71)*(1-u);
  const y=t<1?f.from.y+(f.contact.y-f.from.y)*t*t-f.up*f.duration*t*(1-t):
    ground-hop*gravity*f.bounce*f.bounce*.5;
  const angle=f.spin*t+(f.angle-f.spin)*skip;
  const tilt=t<1?.28+.72*Math.abs(Math.cos(t*Math.PI)):1-(1-f.tilt)*skip;
  return {x,y,ground,angle,sx:f.size,sy:f.size*tilt,lift:f.lift,thickness:f.thickness};
}

function capture(tex:Texture,shape:Point[],from:Point,paint:Paint){
  const c=tex.context;
  c.clearRect(0,0,span*scale,span*scale);
  c.save();c.scale(scale,scale);c.translate(span/2-from.x,span/2-from.y);
  c.beginPath();
  for(const p of shape)c.lineTo(p.x,p.y);
  c.closePath();
  c.save();c.clip();paint(c,from.x-span/2,from.y-span/2,span);c.restore();
  // Dress the cut, preserving the actual paint, glazing and scorch marks.
  c.globalCompositeOperation='source-atop';
  c.strokeStyle='#33233280';c.lineWidth=1.2;c.stroke();
  c.beginPath();c.moveTo(shape[0].x,shape[0].y);c.lineTo(shape[1].x,shape[1].y);
  c.lineTo(shape[2].x,shape[2].y);
  c.strokeStyle='#ffdbaba0';c.lineWidth=1.5;c.stroke();
  c.restore();
  c.save();c.globalCompositeOperation='destination-over';
  c.shadowColor='#765355';c.shadowOffsetX=-1;c.shadowOffsetY=2;
  c.drawImage(tex.canvas,0,0);
  c.shadowColor='#332634';
  c.drawImage(tex.canvas,0,0);c.restore();
  tex.refresh();
}

// A slanted break across a real cladding panel yields complementary halves.
export function splitPanel(p:Panel,side:number){
  const rim=(i:number)=>p.rim[(i+side)%8];
  const joint={x:.62*p.x+.38*rim(1).x,y:.62*p.y+.38*rim(1).y};
  return [[rim(7),rim(0),rim(1),rim(2),rim(3),joint],
    [rim(3),rim(4),rim(5),rim(6),rim(7),joint]];
}

export class Debris {
  private readonly pavement:(Point & {right:boolean})[]=[];
  private readonly fronts=new Map<Site,Pile[]>();
  private readonly live:Piece[]=[];
  private readonly spare:Slot[]=[];
  private readonly textures:Texture[]=[];
  private readonly dirty=new Set<Texture>();
  private readonly roll=rng(23459);
  private readonly outward=rng(531);
  private readonly reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  get falling(){return this.live.length>0;}

  constructor(private scene:Phaser.Scene,map:GameMap){
    if(!scene.textures.exists(shadowKey)){
      const shadow=scene.textures.createCanvas(shadowKey,80,24)!;
      shadow.add('shade',0,0,0,32,16);
      shadow.add('puff',0,32,0,48,24);
      const c=shadow.context;
      c.save();c.scale(2,1);
      const g=c.createRadialGradient(8,8,0,8,8,8);
      g.addColorStop(0,'#1b1329cc');g.addColorStop(1,'#20162700');
      c.fillStyle=g;c.fillRect(0,0,16,16);c.restore();
      const roll=rng(91);
      for(let i=0;i<10;i++){
        const x=41+i*3.3,y=11+roll()*4,r=5+roll()*4;
        const mist=c.createRadialGradient(x,y,1,x,y,r);
        mist.addColorStop(0,'#ffdbaeac');mist.addColorStop(1,'#cd967500');
        c.fillStyle=mist;c.fillRect(x-r,y-r,r*2,r*2);
      }
      shadow.refresh();
    }
    scene.events.once('shutdown',()=>{
      for(const tex of this.textures)scene.textures.remove(tex.key);
    });
    // The perimeter is baked into the plate. Use the visible sidewalk at
    // the board edge, including under the viaduct, and skip the canal.
    const edge=(x:number,y:number,right:boolean)=>{
      const p=tile(x,y);
      if(!map.island?.[p.y*map.w+p.x])return;
      const at=toScreen(p.x+(right?0:.5),p.y+(right?.5:0));
      this.pavement.push({x:at.x,y:at.y-(right && y>=11?23:14),right});
    };
    for(let x=bounds.left;x<bounds.right;x++)edge(x,bounds.top,false);
    for(let y=bounds.top;y<bounds.bottom;y++)edge(bounds.left,y,true);
  }

  private heap(site:Site,from:Point,depth:number){
    const small=site.kind==='cover',backdrop=site.kind==='tower'||site.kind==='rail';
    const rand=this.roll;
    // Sidewalk samples locate the ground only. A new heap is centred
    // below the first falling piece, independently of tile boundaries.
    let x=from.x,y=site.foot.y-Math.abs(x-site.foot.x)*.5;
    if(backdrop){
      let near:typeof this.pavement[number]|undefined;
      for(const q of this.pavement)if(q.x>=site.x-HW/2 && q.x<=site.x+site.width+HW/2 &&
        (!near || Math.abs(q.x-x)<Math.abs(near.x-x)))near=q;
      if(!near || Math.abs(x-near.x)>54)return;
      x=near.x+Math.max(-15,Math.min(15,x-near.x));
      y=near.y+(x-near.x)*(near.right?-.5:.5)-5;
    }
    if(y<from.y-12)return;
    const heaps=this.fronts.get(site)??[];
    let pile:Pile|undefined;
    for(const h of heaps)if(!pile || Math.abs(h.x-x)<Math.abs(pile.x-x))pile=h;
    if(pile && Math.abs(pile.x-x)<(small?24:36))return pile;
    const offset=small?5+rand()*6:8+rand()*10;
    pile={x:x+(rand()-.5)*9,y:y+offset,depth:backdrop?-50+y*.001:depth+.08,
      levels:new Float32Array(cols*rows),mass:0,lean:rand()-.5};
    heaps.push(pile);
    this.fronts.set(site,heaps);
    return pile;
  }

  private texture(w:number,h:number,resolution=scale){
    const tex=this.scene.textures.createCanvas('garrison-fragment-'+this.textures.length,w*resolution,h*resolution)!;
    tex.setFilter(0);
    this.textures.push(tex);
    return tex;
  }
  private slot():Slot{
    if(this.spare.length)return this.spare.pop()!;
    const tex=this.texture(span,span);
    const image=this.scene.add.image(0,0,tex.key);
    const shadow=this.scene.add.image(0,0,shadowKey,'shade').setDepth(-49);
    const dust=this.scene.add.image(0,0,shadowKey,'puff').setDepth(-48.5).setVisible(false);
    return {tex,image,shadow,dust};
  }

  hit(site:Site,d:Damage,depth:number,paint:Paint){
    if(!d.chip && !d.removed.length)return;
    const rand=this.roll,light=frames.busy || this.reduce;
    const small=site.kind==='cover';
    if(d.collapsed)for(const heap of this.fronts.get(site)??[]){
      heap.depth=-50+heap.y*.001;
      heap.image?.setDepth(heap.depth);
    }
    const eject=(shape:Point[],dir:number,delay:number)=>{
      if(this.live.length>=(light?10:22))return;
      const x=shape.reduce((n,p)=>n+p.x,0)/shape.length;
      const y=shape.reduce((n,p)=>n+p.y,0)/shape.length;
      // A fragment near a roofline can straddle the sprite boundary.
      if(!site.contains(x,y) && !shape.some(v=>site.contains((x+v.x)*.5,(y+v.y)*.5)))return;
      const from={x:site.x+x,y:site.y+y};
      const p=this.heap(site,from,d.collapsed?-50:depth);
      if(!p)return;
      const outline=shape.map(v=>({x:v.x-x,y:v.y-y}));
      const area=Math.abs(outline.reduce((a,v,i)=>{
        const n=outline[(i+1)%outline.length];
        return a+v.x*n.y-n.x*v.y;
      },0))*.5;
      // Larger slabs collect at the foot of the breach. Splinters and
      // fragments ricocheting off an existing mound travel farther out.
      const weight=clamp(area/(small?54:117));
      const wide=rand()<.09+.31*(1-weight)+.17*clamp(p.mass/20);
      const size=wide?.43+rand()*.38:.78+rand()*.25;
      const mass=weight*size*size;
      const spread=(small?.71:1)*(9+Math.min(13,Math.sqrt(p.mass)*3.7));
      const drift=(from.x-p.x)*.29+spread*p.lean*.55;
      const lateral=wide?dir*(8+rand()*20):(rand()+rand()-1)*spread;
      const dx=Math.max(-29,Math.min(29,drift+lateral));
      const out=wide?3+rand()*18:(rand()+rand()-1)*spread*.73;
      const floor=site.foot.y-Math.abs(p.x+dx-site.foot.x)*.5;
      const minY=site.kind==='block'||small?floor+2:p.y-10;
      const dy=Math.min(21,Math.max(-16,minY-p.y,out+dx*p.lean*.5));
      const lift=stack(p,dx,dy,mass,small);
      const thickness=.9+mass*2.3+rand()*.7;
      const rest={x:p.x+dx,y:p.y+dy-lift-thickness*.57};
      const skid=(wide?4:1)+rand()*(wide?8:3);
      const contact={x:rest.x-dir*skid,y:rest.y-skid*.45};
      const up=(this.reduce?24:42)+rand()*54;
      const speed=Math.sqrt(up*up+2*gravity*Math.max(0,contact.y-from.y));
      const duration=(up+speed)/gravity;
      const angle=dir*(this.reduce?0:Math.PI)+(rand()-.5)*(rand()<.22?3.2:1.41);
      const spin=angle-dir*(.38+rand()*.96);
      const flight={from,contact,rest,up,duration,bounce:Math.min(.36,.13+speed*.00051)*(wide?1:.8),
        spin,angle,tilt:.46+rand()*.4,size,lift,thickness};
      const slot=this.slot();
      capture(slot.tex,shape,{x,y},paint);
      slot.image.setDepth(Math.max(-62,depth+.12)).setVisible(false);
      slot.shadow.setVisible(false);
      this.live.push({flight,slot,pile:p,age:-delay,outline});
    };
    if(d.chip){
      const {x,y}=d.chip;
      eject([{x:x-3,y:y-2},{x:x+2,y:y-3},{x:x+4,y},{x,y:y+4},{x:x-2,y:y+2}],rand()<.5?-1:1,0);
    }
    // Major failures already have a separate large-section collapse. Take
    // just a few small edge fragments from the falling mass.
    const n=Math.min(light?2:4,d.removed.length);
    for(let i=0;i<n;i++){
      const panel=d.removed[Math.floor(i*d.removed.length/n)];
      const [a,b]=splitPanel(panel,Math.floor(rand()*8));
      const dir=rand()<.5?-1:1,delay=d.collapsed?.27*i/n:0;
      eject(a,dir,delay);
      // Some of the broken panel falls inward, behind the opening.
      if(!light && !d.collapsed && i===0 && this.outward()<.5)eject(b,-dir,delay);
    }
  }

  private settle(p:Pile,slot:Slot,f:ReturnType<typeof fragmentPose>,outline:Point[]){
    // One static image per heap. No settled stone stays in the update loop.
    if(!p.tex){
      p.tex=this.texture(bedW,bedH,bedScale);
      p.tex.context.scale(bedScale,bedScale);
      p.image=this.scene.add.image(p.x,p.y,p.tex.key).setScale(1/bedScale).setDepth(p.depth);
    }
    const c=p.tex.context;
    c.save();c.translate(f.x-p.x+bedW/2,f.y-p.y+bedH/2);
    const rand=rng(Math.floor(f.x*139+f.y*253));
    // Fine aggregate and the cast shadow sit at pavement height, even
    // when the new slab comes to rest on the crest.
    c.save();c.translate(0,f.lift+f.thickness);
    c.globalCompositeOperation='destination-over';
    for(let i=0;i<5;i++){
      const x=(rand()-.5)*24*f.sx,y=(rand()-.5)*15*f.sx,r=(.7+rand()*2)*f.sx;
      c.fillStyle=rand()<.4?'#ae8671':'#735e60';c.beginPath();
      c.moveTo(x-r,y);c.lineTo(x,y-r*.91);c.lineTo(x+r,y-.3*r);c.lineTo(x+.3*r,y+.28*r);c.fill();
      c.fillStyle='#332738';c.fillRect(x-r,y-r*.4,r*1.86,1.2*r);
    }
    c.fillStyle='#271b3166';c.beginPath();
    c.ellipse(-1.3-f.lift*.28,0,8*f.sx+f.lift*.35,5*f.sx,.12,0,Math.PI*2);c.fill();
    c.restore();
    // Extrude the actual broken outline downwards in world space. Light
    // on the cut faces distinguishes upright slabs from flat ones.
    const co=Math.cos(f.angle),si=Math.sin(f.angle);
    const points=outline.map(v=>({x:co*f.sx*v.x-si*f.sy*v.y,y:si*f.sx*v.x+co*f.sy*v.y}));
    c.fillStyle='#23182ca1';c.beginPath();
    c.ellipse(-1,f.thickness,7*f.sx,5*f.sy,.05,0,Math.PI*2);c.fill();
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length];
      if(b.x>=a.x)continue;
      c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);
      c.lineTo(b.x,b.y+f.thickness);c.lineTo(a.x,a.y+f.thickness);c.closePath();
      c.fillStyle=b.y>a.y?'#795655':'#443543';c.fill();
      c.strokeStyle='#302234';c.lineWidth=.65;c.stroke();
    }
    c.rotate(f.angle);c.scale(f.sx,f.sy);
    c.drawImage(slot.tex.canvas,-span/2,-span/2,span,span);
    c.restore();
    this.dirty.add(p.tex);
  }

  update(dt:number){
    if(!dt || !this.live.length)return;
    for(let i=this.live.length-1;i>=0;i--){
      const item=this.live[i],{flight,slot,pile}=item;
      const age=item.age+=dt;
      if(age<0)continue;
      const pose=fragmentPose(flight,age);
      const {image,shadow,dust}=slot;
      if(age>=flight.duration+flight.bounce){
        this.settle(pile,slot,pose,item.outline);
        image.setVisible(false);shadow.setVisible(false);dust.setVisible(false);
        this.spare.push(slot);
        this.live[i]=this.live[this.live.length-1];this.live.pop();
        continue;
      }
      const near=clamp(1-(pose.ground-pose.y)/42);
      shadow.setVisible(near>0).setAlpha(near).setPosition(pose.x,pose.ground+1).setScale(.48*pose.sx);
      image.setVisible(true).setPosition(pose.x,pose.y).setRotation(pose.angle)
        .setScale(pose.sx/scale,pose.sy/scale);
      if(age>=flight.duration){
        const depth=Math.max(-48,pile.depth+.02);
        if(image.depth!==depth)image.setDepth(depth);
        if(!this.reduce){
          const u=(age-flight.duration)/flight.bounce;
          dust.setVisible(true).setPosition(flight.contact.x,flight.contact.y-4*u)
            .setScale(.19+.59*u,.18+.38*u).setAlpha(.83*(1-u));
        }
      }
    }
    for(const tex of this.dirty)tex.refresh();
    this.dirty.clear();
  }
}
