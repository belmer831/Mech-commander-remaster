import Phaser from 'phaser';
import { HW, HH, toScreen } from '../iso';
import { BASE_SPEED } from '../sim';
import { lightCanalSprite } from '../garrisonArt';
import { sfx } from '../sound';
import type { World } from '../world';
import { along, contact, lensOffset, type Point, type Ray, type Tripwire } from './wire';
import atlas from './lt07.webp';

const key = 'lt07-post';
const height = 17;
const collapse = .180, pulse = .075;
const limit = (u:number) => Math.max(0,Math.min(1,u));
const ease = (u:number) => { const v=limit(u); return v*v*(3-2*v); };
const screen = (p:Point) => toScreen(p.x,p.y);
const lens = (p:Point) => { const q=screen(p); q.y-=height; return q; };
type Pen = CanvasRenderingContext2D;

export function preloadTripwire(scene: Phaser.Scene) {
  if (!scene.textures.exists(key)) scene.load.spritesheet(key,atlas,{frameWidth:256,frameHeight:256});
}

// Static street and beam layers are uploaded only when something changes.
// Leave the ground center as the depth reference even for the elevated ray.
function layer(w: World, name: string, origin: Point, end: Point, depth: number) {
  const x=Math.floor(Math.min(origin.x,end.x))-24, y=Math.floor(Math.min(origin.y,end.y))-32;
  const width=Math.ceil(Math.abs(origin.x-end.x))+50, h=Math.ceil(Math.abs(origin.y-end.y))+66;
  const texture=w.textures.createCanvas(name,width*3,h*3)!;
  texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  const image=w.add.image(x,y,name).setOrigin(0,0).setScale(1/3).setDepth(depth);
  const c=texture.context;
  c.scale(3,3);
  c.translate(-x,-y);
  w.events.once('shutdown',()=>{image.destroy();w.textures.remove(name);});
  return {image,paint(draw:(c:Pen)=>void) {
    c.clearRect(x,y,width,h);
    c.save(); draw(c); c.restore();
    texture.refresh();
  }};
}

function inlay(c: Pen, ray: Ray) {
  const {dx,dy,length}=ray, p=screen(along(ray,.5));
  c.transform(HW*(dx-dy),HH*(dx+dy),-HW*(dy+dx),HH*(dx-dy),p.x,p.y);
  const g=c.createLinearGradient(0,-.15,0,.15);
  g.addColorStop(0,'#e600273e'); g.addColorStop(.24,'#ff153476'); g.addColorStop(.5,'#ff413789');
  g.addColorStop(.76,'#ff153476'); g.addColorStop(1,'#e600273e');
  for(let i=0;i<length-.5;i++) {
    c.fillStyle=g;
    c.beginPath();
    c.moveTo(i+.094,-.15); c.lineTo(i+.906,-.15); c.lineTo(i+.969,-.087); c.lineTo(i+.969,.087);
    c.lineTo(i+.906,.15); c.lineTo(i+.094,.15); c.lineTo(i+.031,.087); c.lineTo(i+.031,-.087); c.fill();
    c.fillStyle='#ff6d6284';
    for(const y of [-.15,.128]) c.fillRect(i+.094,y,.812,.022);
    c.fillStyle='#ffefc4bd';
    for(const x of [.081,.919]) c.fillRect(i+x-.018,-.084,.036,.168);
  }
}

function dot(c:Pen, p:Point, r:number, color:string) {
  c.fillStyle=color; c.beginPath(); c.arc(p.x,p.y,r,0,2*Math.PI); c.fill();
}

function bloom(c:Pen, p:Point, r:number, tint:string) {
  const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
  g.addColorStop(0,tint+'ef'); g.addColorStop(.42,tint+'77'); g.addColorStop(1,tint+'00');
  c.fillStyle=g; c.fillRect(p.x-r,p.y-r,r*2,r*2);
}

function stroke(c:Pen, width:number, color:string) {
  c.lineWidth=width; c.strokeStyle=color; c.stroke();
}

function light(c:Pen,a:Point,b:Point,flash=false) {
  c.beginPath(); c.moveTo(a.x,a.y); c.lineTo(b.x,b.y); c.lineCap='round';
  const k=flash?1.54:1;
  stroke(c,11*k,'#ff0b3213'); stroke(c,7.3*k,'#ff003626'); stroke(c,4.7*k,'#ff002d4c');
  stroke(c,3.25*k,'#f4002b99'); stroke(c,2.32*k,'#ff143b'); stroke(c,flash?2.55:.89,'#fff0ce');
}

// Project a circle in the local plane perpendicular to the beam. The two
// axes are the sideways direction in map space and the camera's vertical.
function lensRing(c:Pen, p:Point, ray:Ray, age:number) {
  if(age<0 || age>=collapse+pulse) return;
  const out=age>=collapse, u=out?(age-collapse)/pulse:age/collapse;
  const radius=out?.30*(1-(1-u)**2.2):.421*(1-u*(.32+.68*u));
  const width=out?1.21-.58*u:1.18+.22*u;
  const {dx,dy}=ray;
  if (radius>.012) {
    c.save(); c.beginPath();
    c.transform(-HW*(dy+dx),HH*(dx-dy),0,-Math.sqrt(2*(HW*HW-HH*HH)),p.x,p.y);
    c.arc(0,0,radius,0,2*Math.PI); c.restore();
    c.save(); c.globalAlpha=out?.96*(1-ease((u-.25)/.75)):.86+.14*u;
    stroke(c,width*5.4,out?'#ff8f2921':'#ff2a4021');
    stroke(c,width*2.35,out?'#ff8e4575':'#ff273c8c');
    stroke(c,width,out?'#fff1b9':'#ffefe0'); c.restore();
  }
  c.save(); c.globalAlpha=ease((age-.107)/.073)*(1-ease((age-collapse)/pulse));
  bloom(c,p,9.5,'#ff9840'); dot(c,p,2.35,'#fffbe4'); c.restore();
}

function flashAt(c:Pen, a:Point,b:Point,p:Point,age:number) {
  const len=Math.hypot(b.x-a.x,b.y-a.y);
  if (!len || age>=.215) return;
  c.save();
  c.translate(a.x,a.y); c.rotate(Math.atan2(b.y-a.y,b.x-a.x));
  const x=Math.hypot(p.x-a.x,p.y-a.y), gap=2.4+12*limit(age/.07);
  c.globalAlpha=1-ease((age-.046)/.134);
  if (x>gap) light(c,{x:0,y:0},{x:x-gap,y:0},true);
  if (x+gap<len) light(c,{x:len,y:0},{x:x+gap,y:0},true);
  const f=age/.215, fade=1-f*f;
  c.globalAlpha=fade;
  bloom(c,{x,y:0},19,'#ff4217');
  const h=(7+10*f*f)*.62;
  for (const side of [-1,1]) {
    const m=x+side*(2.25+f*3);
    c.beginPath(); c.moveTo(m-2,-h); c.lineTo(m+2,h);
    stroke(c,2+2*fade,'#ff381b'); stroke(c,1+fade,'#ffedbc');
  }
  dot(c,{x,y:0},3.2*fade,'#fff6d1'); c.restore();
}

export class TripwireView {
  private post: Phaser.GameObjects.Image;
  private floor: ReturnType<typeof layer>;
  private beam: ReturnType<typeof layer>;
  private mark: Phaser.GameObjects.Graphics;
  private span = -1;
  private start?: number;
  private settled = false;
  private ground: Point;

  constructor(w:World,readonly wire:Tripwire,private playContact=true) {
    const p=this.ground=screen(wire.source);
    w.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.post=w.add.image(p.x,p.y,key,wire.facing).setOrigin(.5,46/64).setScale(.25).setDepth(p.y);
    const shadow=w.add.graphics().setDepth(-62).fillStyle(0x32203e,.27);
    shadow.fillPoints([[0,-15],[31,0],[9,15],[-22,15],[-48,1],[-28,-10]]
      .map(([x,y])=>({x:p.x+x,y:p.y+y})),true);
    const end=screen(along(wire.ray,wire.ray.length));
    this.floor=layer(w,'lt07-inlay',p,end,-61);
    this.beam=layer(w,'lt07-beam',p,end,p.y);
    this.mark=w.add.graphics().setDepth(-55);
  }

  draw(w:World) {
    const {wire,post,floor,beam,ground}=this;
    const {ray,state,facing}=wire, armed=state==='armed', spent=state==='spent';
    const squad=w.sim.player.filter(u=>u.alive);
    const points=squad.map(u=>toScreen(u.px+(u.x-u.px)*w.alpha,u.py+(u.y-u.py)*w.alpha));
    post.setAlpha(points.some(m=>m.y<ground.y && m.y>ground.y-40 && Math.abs(m.x-ground.x)<31) ? .4:1);
    const marker=this.mark.clear();
    // The inlay already sits beneath terrain fog. The elevated beam can be
    // in view even if its emitter is around a corner.
    const lit=w.tileState(ray.x,ray.y)===2;
    let beamLit=lit;
    if (armed) for(let d=1; !beamLit && d<ray.length; d++)
      beamLit=w.tileState(ray.x+ray.dx*d,ray.y+ray.dy*d)===2;
    beam.image.setAlpha(beamLit?1:.43);
    if (this.settled) {
      lightCanalSprite(post,lit,key,'lt07-post-shaded');
      return;
    }
    const clock=spent ? (w.sim.time+w.acc)/BASE_SPEED : w.fxNow/1000;
    if(!armed && this.start===undefined) {
      this.start=clock;
      if(spent && this.playContact) sfx.play('contact',.68);
    }
    const age=this.start===undefined ? 0 : clock-this.start;
    const hot=armed || (spent && age<collapse);
    const frame=facing+(hot?0:4);
    if (Number(post.frame.name)!==frame) post.setTexture(key,frame);
    lightCanalSprite(post,lit,key,'lt07-post-shaded');
    const a=lens(along(ray,lensOffset)), b=lens(along(ray,ray.length));
    const changed=this.span!==ray.length;
    if(changed) {
      this.span=ray.length;
      floor.paint(c=>inlay(c,ray));
    }
    floor.image.setAlpha(1-ease(age/.14));
    // Sort where the beam crosses the mech's screen column. This lets the rig
    // occlude the wire from the near side and the post hide its own rear ray.
    // Any squad member can lead the crossing. Follow the closest projected
    // hull and mark every planned route that will make ground contact.
    let closest=Infinity;
    for (const m of points) {
      const d=limit((m.x-a.x)/(b.x-a.x)), y=a.y+height+d*(b.y-a.y);
      const distance=Math.hypot(m.x-a.x-d*(b.x-a.x),m.y-y);
      if (distance<closest) {
        closest=distance;
        beam.image.setDepth(y);
      }
    }
    if(armed && w.paused) for(const u of squad) {
      if (u.jump) continue;
      let prev:Point=u;
      for(const next of u.path) {
        const hit=contact(ray,prev,next,u.radius);
        if(hit) {
          const q=screen(hit);
          const diamond=[{x:q.x-6,y:q.y},{x:q.x,y:q.y-3},{x:q.x+6,y:q.y},{x:q.x,y:q.y+3}];
          marker.fillStyle(0xff2844).fillPoints(diamond,true).lineStyle(1,0xffefc9).strokePoints(diamond,true);
          break;
        }
        prev=next;
      }
    }
    if(armed && !changed) return;
    this.settled=!armed && age>=(spent?collapse+pulse:.54);
    beam.paint(c=>{
      if (armed) {
        if (ray.length<=.5) return;
        light(c,a,b);
        bloom(c,a,11,'#ff1236'); dot(c,a,2.1,'#fffedc');
        bloom(c,b,7,'#ff3129'); dot(c,b,1.35,'#fff1cc');
      } else if(spent) {
        flashAt(c,a,b,lens(wire.hit!),age);
        lensRing(c,a,ray,age);
      } else if (!this.settled) {
        const f=ease(age/.53);
        c.save(); c.globalAlpha=1-ease((age-.24)/.3);
        c.beginPath(); c.moveTo(a.x,a.y); c.lineTo(b.x+(a.x-b.x)*f,b.y+(a.y-b.y)*f);
        stroke(c,4.5,'#87fadd3d'); stroke(c,1.33,'#bcfff0'); c.restore();
      }
      if (!hot) {
        const lamp=facing<2?a:lens(along(ray,-.45));
        if (facing>=2) lamp.y-=7.6;
        const tint=spent?'#ffb24c':'#68ffdb';
        bloom(c,lamp,5,tint); dot(c,lamp,1.4,tint);
      }
    });
  }
}
