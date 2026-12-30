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
type Pile=Point & {right:boolean;small:boolean;tex?:Texture};
type Slot={tex:Texture;image:Image;shadow:Image;dust:Image};
type Flight={
  from:Point;contact:Point;rest:Point;up:number;duration:number;bounce:number;
  spin:number;angle:number;tilt:number;size:number;
};
type Piece={flight:Flight;slot:Slot;pile:Pile;age:number};
const pile=(x:number,y:number,right:boolean,small=false):Pile=>({x,y,right,small});
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const scale=2,span=24,gravity=690,bedW=72,bedH=56;
const shadowKey='garrison-fragment-contact';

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
  return {x,y,ground,angle,sx:f.size,sy:f.size*tilt};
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
  private readonly pavement:Pile[]=[];
  private readonly fronts=new Map<Site,Pile[]>();
  private readonly live:Piece[]=[];
  private readonly spare:Slot[]=[];
  private readonly textures:Texture[]=[];
  private readonly dirty=new Set<Texture>();
  private readonly roll=rng(23459);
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
      this.pavement.push(pile(at.x,at.y-(right && y>=11?23:14),right));
    };
    for(let x=bounds.left;x<bounds.right;x++)edge(x,bounds.top,false);
    for(let y=bounds.top;y<bounds.bottom;y++)edge(bounds.left,y,true);
  }

  private frontage(site:Site){
    const saved=this.fronts.get(site);
    if(saved)return saved;
    const slots:Pile[]=[];
    if(site.kind==='tower'||site.kind==='rail'){
      for(const p of this.pavement)
        if(p.x>=site.x-HW/2 && p.x<=site.x+site.width+HW/2)slots.push(p);
    }else{
      const small=site.kind==='cover';
      for(let x=site.x+HW/2;x<site.x+site.width;x+=HW){
        const y=site.foot.y-Math.abs(x-site.foot.x)*.5;
        slots.push(pile(x,y+(small?7:11),x>site.foot.x,small));
      }
    }
    this.fronts.set(site,slots);
    return slots;
  }

  private texture(w:number,h:number){
    const tex=this.scene.textures.createCanvas('garrison-fragment-'+this.textures.length,w*scale,h*scale)!;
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
    const slots=this.frontage(site);
    if(!slots.length)return;
    const rand=this.roll,light=frames.busy || this.reduce;
    const eject=(shape:Point[],dir:number,delay:number)=>{
      if(this.live.length>=(light?10:22))return;
      const x=shape.reduce((n,p)=>n+p.x,0)/shape.length;
      const y=shape.reduce((n,p)=>n+p.y,0)/shape.length;
      // A fragment near a roofline can straddle the sprite boundary.
      if(!site.contains(x,y) && !shape.some(v=>site.contains((x+v.x)*.5,(y+v.y)*.5)))return;
      const from={x:site.x+x,y:site.y+y};
      let p=slots[0];
      for(const q of slots)if(Math.abs(q.x-from.x)<Math.abs(p.x-from.x))p=q;
      // Don't send pieces across the canal to find a free patch of sidewalk.
      if(Math.abs(p.x-from.x)>54 || p.y<from.y-6)return;
      const dx=Math.max(-18,Math.min(18,(from.x-p.x)*.73+dir*(6+rand()*10)));
      // Leave room for the entire tilted fragment inside the ground texture.
      const dy=Math.min(15,dx*(p.right?-.5:.5)+(rand()-.24)*(p.small?7:13));
      const rest={x:p.x+dx,y:Math.max(from.y+1,p.y+dy)};
      const contact={x:rest.x-dir*(1+rand()*4),y:Math.max(from.y,rest.y-1-rand()*3)};
      const up=(this.reduce?24:42)+rand()*54;
      const speed=Math.sqrt(up*up+2*gravity*(contact.y-from.y));
      const duration=(up+speed)/gravity;
      const angle=dir*(this.reduce?0:Math.PI)+(rand()-.5)*1.36;
      const spin=angle-dir*(.38+rand()*.96);
      const flight={from,contact,rest,up,duration,bounce:Math.min(.34,.13+speed*.00051),
        spin,angle,tilt:.56+rand()*.27,size:.82+rand()*.17};
      const slot=this.slot();
      capture(slot.tex,shape,{x,y},paint);
      slot.image.setDepth(Math.max(-62,depth+.12)).setVisible(false);
      slot.shadow.setVisible(false);
      this.live.push({flight,slot,pile:p,age:-delay});
    };
    if(d.chip){
      const {x,y}=d.chip;
      eject([{x:x-3,y:y-2},{x:x+2,y:y-3},{x:x+4,y},{x,y:y+4},{x:x-2,y:y+2}],rand()<.5?-1:1,0);
    }
    // Major failures already have a separate large-section collapse. Take
    // just a few small edge fragments from the falling mass.
    const n=Math.min(light?2:5,d.removed.length);
    for(let i=0;i<n;i++){
      const panel=d.removed[Math.floor(i*d.removed.length/n)];
      const [a,b]=splitPanel(panel,Math.floor(rand()*4)*2);
      const dir=rand()<.5?-1:1,delay=d.collapsed?.27*i/n:0;
      eject(a,dir,delay);
      if(!light && !d.collapsed && i===0)eject(b,-dir,delay);
    }
  }

  private settle(p:Pile,slot:Slot,f:ReturnType<typeof fragmentPose>){
    // One static image per stretch of curb, irrespective of shot count.
    if(!p.tex){
      p.tex=this.texture(bedW,bedH);
      p.tex.context.scale(scale,scale);
      this.scene.add.image(p.x,p.y,p.tex.key).setScale(1/scale).setDepth(-50+p.y*.001);
    }
    const c=p.tex.context;
    c.save();c.translate(f.x-p.x+bedW/2,f.y-p.y+bedH/2);
    c.fillStyle='#291e324d';c.beginPath();c.ellipse(-1,1,8*f.sx,4.8*f.sy,.15,0,Math.PI*2);c.fill();
    // Small crumbs break loose along the skid. Keep the actual fragment
    // legible over its contact shadow.
    const rand=rng(Math.floor(f.x*139+f.y*253));
    for(let i=0;i<3;i++){
      const x=(rand()-.5)*18,y=(rand()-.5)*10,r=.45+rand();
      c.fillStyle='#472f38';c.fillRect(x,y,r*1.6,r);
      c.fillStyle='#c5997e';c.fillRect(x,y-.6,r,.68);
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
        this.settle(pile,slot,pose);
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
        if(image.depth!==-48)image.setDepth(-48);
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
