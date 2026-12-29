import Phaser from 'phaser';
import { PC14 } from './items';
import { chargeParticles, chargeSize, spriteFrame } from './pc14Charge';

type Paint=CanvasRenderingContext2D;
type Point={x:number;y:number};
export type Contacts = {core:Point; shoulder:Point; knee:Point; foot:Point; opposite:Point};
const tau=Math.PI*2;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{const x=clamp(v);return x*x*(3-2*x);};
const noise=(i:number)=>{const v=Math.sin(7.133*i+13.85)*13417.412;return v-Math.floor(v);};
const mix=(a:Point,b:Point,t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});

// Local illumination has a wide falloff and no geometric edge.
function glow(c:Paint,x:number,y:number,r:number,color:string,alpha:number,aspect=1) {
  if(r<.01 || alpha<=0)return;
  c.save();
  c.translate(x,y);
  c.scale(1,aspect);
  const g=c.createRadialGradient(0,0,0,0,0,r);
  g.addColorStop(0,color);g.addColorStop(.26,color+'9e');g.addColorStop(.58,color+'32');g.addColorStop(1,color+'00');
  c.fillStyle=g;c.globalAlpha*=clamp(alpha);
  c.fillRect(-r,-r,2*r,2*r);
  c.restore();
}

function streak(c:Paint,x:number,y:number,dx:number,dy:number,width:number,paint:string,alpha:number) {
  const length=Math.hypot(dx,dy);
  if(length<.01 || alpha<=0)return;
  const a=width*dy/length,b=-width*dx/length;
  c.globalAlpha=clamp(alpha);c.fillStyle=paint;
  c.beginPath();c.moveTo(x+dx,y+dy);c.lineTo(x+a,y+b);c.lineTo(x-a,y-b);c.fill();
}

const cycle=.235;
function pulse(t:number){
  return smooth(t/.045)*(.77*Math.exp(-4.1*t)+.45*Math.exp(-(((t-.28)/.073)**2)))*(1-smooth((t-.48)/.52));
}

// The same pulse that brightens the arc lights grazing faces in the mech shader.
export function overloadLight(elapsed:number) {
  const t=elapsed/cycle;
  return smooth(elapsed/.06)*smooth((PC14.overload-elapsed)/.25)*(.36+.64*pulse(t%1));
}

// Subdivide the same conductive path over its lifetime. Branches attach to
// its actual vertices and share the parent flash, then decay a little sooner.
function channel(a:Point,b:Point,seed:number,bow:number,t:number,steps=16) {
  const pts:Point[]=Array(steps+1);
  pts[0]=a;pts[steps]=b;
  for(let span=steps;span>1;span/=2) {
    for(let i=span/2;i<steps;i+=span) {
      const l=pts[i-span/2],r=pts[i+span/2],p=mix(l,r,.4+.2*noise(seed+i));
      const dx=r.x-l.x,dy=r.y-l.y;
      const d=(noise(seed+i*11)-.5)*.57+.043*Math.sin(seed+i*3+t*8);
      pts[i]={x:p.x-dy*d+(span===steps?bow:0),y:p.y+dx*d};
    }
  }
  return pts;
}

function filament(c:Paint,points:Point[],alpha:number,w:number,t:number) {
  const n=Math.min(points.length-1,Math.ceil((points.length-1)*smooth(t/.115)));
  if(n<1 || alpha<=.008)return;
  c.beginPath();c.moveTo(points[0].x,points[0].y);
  for(let i=1;i<=n;i++)c.lineTo(points[i].x,points[i].y);
  c.lineJoin='round';c.lineCap='round';
  for(const [width,color,strength] of [[9,'#4338ff',.15],[4,'#5a65ff',.42],[1.95,'#839cff',.9],[.86,'#f0ffff',1]] as const){
    c.strokeStyle=color;c.lineWidth=width*w;c.globalAlpha=alpha*strength;c.stroke();
  }
  c.globalAlpha=1;
}

function jump(c:Paint,a:Point,b:Point,seed:number,bow:number,t:number,intensity:number) {
  if(t<=0||t>=1)return;
  const alpha=clamp((.44+1.12*pulse(t))*(1-smooth((t-.26)/.74))*intensity);
  const path=channel(a,b,seed,bow,t);
  for(let k=0;k<3;k++){
    const base=3+k*4,root=path[base];
    const q=seed+9*k,side=noise(q)>.5?1:-1;
    const end={x:root.x+(b.x-root.x)*.35+side*(6+12*noise(q+1)),y:root.y+(b.y-root.y)*.43+14*(noise(q+2)-.5)};
    const branch=channel(root,end,q+78,0,t,8);
    filament(c,branch,alpha*.79,.73,t-.014*base);
    if(k===1)filament(c,channel(branch[4],{x:end.x-7*side,y:end.y+7},q+8,0,t,4),alpha*.57,.46,t-.17);
  }
  filament(c,path,alpha,1.44,t);
  c.globalCompositeOperation='lighter';
  for(const p of [a,b]){
    glow(c,p.x,p.y,18,'#503eff',.81*alpha);
    glow(c,p.x,p.y,6,'#83d9ff',alpha);
    glow(c,p.x,p.y,3,'#ffffff',alpha);
  }
  c.globalCompositeOperation='source-over';
}

function overloadField(c:Paint,elapsed:number,anchors:[Contacts,Contacts]) {
  const phase=elapsed/cycle, current=Math.floor(phase);
  const envelope=smooth((PC14.overload-elapsed)/.26);
  c.save();
  // One discharge can still be glowing when the next one strikes.
  for(let i=Math.max(0,current-1);i<=current;i++){
    const t=(phase-i)/1.53, seed=i*79+21;
    const {core,shoulder,knee,foot,opposite}=anchors[i%2];
    const dir=shoulder.x>core.x?1:-1;
    const across=i%3===1;
    jump(c,across?opposite:core,shoulder,seed,dir*3,t,envelope);
    jump(c,shoulder,knee,seed+17,dir*(8+noise(seed)*10),t-.077,envelope);
    if(i%3!==1)jump(c,knee,foot,seed+52,dir*6,t-.15,.85*envelope);
    else jump(c,knee,core,seed+34,-dir*7,t-.08,.73*envelope);
    // Hairline streamers escape into the air above the shorted shoulder.
    // Brief ionization on the far side keeps the silhouette legible.
    const tip={x:shoulder.x+dir*(12+11*noise(seed+1)),y:shoulder.y-12-16*noise(seed+2)};
    const streamer=channel(shoulder,tip,seed+144,-dir*3,t);
    const light=envelope*.85*pulse(t);
    filament(c,streamer,light,.85,t);
    filament(c,channel(streamer[7],{x:tip.x+dir*7,y:tip.y+9},seed+3,0,t,8),light*.77,.59,t-.05);
    // Pinpricks of hot metal spit away from the short and drop under gravity.
    for(let j=0;j<7;j++){
      const k=seed+3*j,u=t-.12*noise(k);
      if(u<=0||u>1)continue;
      const vx=dir*(8+noise(k+2)*25),vy=-(5+noise(k+4)*22);
      const x=shoulder.x+vx*u,y=shoulder.y+vy*u+43*u*u;
      streak(c,x,y,-vx*.15,-(vy+86*u)*.15,.95,j%4?'#c0d9ff':'#ffbc68',envelope*(1-u));
    }
    c.globalAlpha=1;
  }
  c.restore();
}

// Reuse the overload sprites and the two layers for legacy 2D mechs.
const extent=chargeSize, resolution=2;
let serial=0;
type Field={ image:Phaser.GameObjects.Image; tex:Phaser.Textures.CanvasTexture; stamp:string };
export class ParticleFields {
  private slots:Field[]=[];
  private used=0;
  constructor(private scene:Phaser.Scene) {
    scene.events.once('shutdown',()=>{
      for(const s of this.slots)scene.textures.remove(s.tex.key);
      this.slots=[];
    });
  }
  private draw(x:number,y:number,scale:number,stamp:string,paint:(c:Paint)=>void,depth=99999) {
    let slot=this.slots[this.used++];
    if(!slot) {
      const key='pc14-field-'+serial++;
      const tex=this.scene.textures.createCanvas(key,extent*resolution,extent*resolution)!;
      tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
      const image=this.scene.add.image(x,y,key);
      slot={tex,image,stamp:''};
      this.slots.push(slot);
    }
    slot.image.setPosition(x,y).setDepth(depth).setScale(scale/resolution).setVisible(true);
    if(slot.stamp===stamp)return;
    const c=slot.tex.context;
    c.setTransform(resolution,0,0,resolution,extent,extent);
    c.clearRect(-extent/2,-extent/2,extent,extent);
    paint(c);
    slot.tex.refresh();
    slot.stamp=stamp;
  }
  spriteCharge(body:Phaser.GameObjects.Image,yaw:number,p:number) {
    const frame=spriteFrame(yaw);
    const {x,y,z}=frame.origin;
    // No mesh on this device. Split at the torso, including the sprite's
    // heading in the cache key so a turn still reprojects a paused charge.
    for(const far of [true,false]){
      this.draw(body.x+x,body.y+y,1,'charge'+[p,yaw,far].join(':'),c=>{
        c.save();
        c.globalCompositeOperation='lighter';
        chargeParticles(frame,p,(a,b,w,color,alpha,soft)=>{
          if(((a.z+b.z)*.5+z>0)!==far)return;
          const tint='#'+color.toString(16).padStart(6,'0');
          if(a!==b)streak(c,a.x,a.y,b.x-a.x,b.y-a.y,w,tint,alpha);
          else if(soft)glow(c,a.x,a.y,w,tint,alpha);
          else {
            c.globalAlpha=alpha;c.fillStyle=tint;
            c.beginPath();c.arc(a.x,a.y,w,0,tau);c.fill();
          }
          c.globalAlpha=1;
        });
        c.restore();
      },body.depth+(far?-.51:.01));
    }
  }
  overload(x:number,y:number,scale:number,id:number,age:number,contacts?:[Contacts,Contacts]) {
    this.draw(x,y-42*scale,scale,id+':'+age,c=>{
      c.translate(0,42);
      // The canvas-only fallback sprite has no joint transforms.
      const side=(s:number)=>({core:{x:0,y:-53},shoulder:{x:23*s,y:-51},
        knee:{x:s*13,y:-22},foot:{x:14*s,y:-3},opposite:{x:-23*s,y:-51}});
      overloadField(c,age,contacts??[side(1),side(-1)]);
    });
  }
  finish(){
    for(let i=this.used;i<this.slots.length;i++)this.slots[i].image.setVisible(false);
    this.used=0;
  }
}
