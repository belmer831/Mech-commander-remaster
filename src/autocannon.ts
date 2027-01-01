// Autocannon presentation. Simulation controls all hits, rates and damage.
import Phaser from 'phaser';
import { DT, type Proj } from './sim';
import { lightLayer } from './missiles';

type Point = { x:number; y:number };
export type ImpactMaterial = 'armor' | 'solid' | 'ground';
type Flight = { p:Proj; origin:Point; end:Point; start:number; duration:number; power:number };
type Burst = { p:Proj; point:Point; angle:number; start:number; material:ImpactMaterial; power:number };
const TAU=Math.PI*2;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const noise=(n:number)=>{const x=Math.sin(n*19.371+7.13)*43758.5453;return x-Math.floor(x);};
const powerOf=(p:Proj)=>p.dmg>=15?1.28:p.dmg<=4?.82:1;
const pointAt=(f:Flight,k:number):Point=>({x:f.origin.x+(f.end.x-f.origin.x)*k,y:f.origin.y+(f.end.y-f.origin.y)*k});

export class AutocannonFX {
  private flights=new Map<number,Flight>();
  private flashes:(Flight & {support?:boolean})[]=[];
  private bursts:Burst[]=[];
  private ink:Phaser.GameObjects.Graphics;
  private hot:Phaser.GameObjects.Graphics;
  private lights:ReturnType<typeof lightLayer>;
  constructor(scene:Phaser.Scene) {
    this.ink=scene.add.graphics().setDepth(90003);
    this.hot=scene.add.graphics().setDepth(90004).setBlendMode(Phaser.BlendModes.ADD);
    this.lights=lightLayer(scene,90005);
  }
  has(p:Proj) { return this.flights.has(p.id); }
  launch(p:Proj,origin:Point,end:Point,time:number) {
    if(this.has(p))return;
    const f={p,origin,end,start:time-p.t+DT,duration:Math.max(DT,(Math.ceil(p.dur/DT)-1)*DT),power:powerOf(p)};
    this.flights.set(p.id,f);
    // Don't replay an old muzzle flash when restoring a saved projectile.
    if(p.t<.17)this.flashes.push({...f,end:{...end}});
  }
  aim(p:Proj,end:Point) { const f=this.flights.get(p.id); if(f)f.end=end; }
  // The heavy's smaller barrel follows the same resolved shot, including
  // cover and misses. It cannot add another impact or damage event.
  support(p:Proj,origin:Point,end:Point,start:number) {
    this.flashes.push({p,origin,end,start,duration:Math.min(.22,p.dur*.7),power:.42,support:true});
  }
  impact(p:Proj,point:Point,material:ImpactMaterial,time:number,origin:Point) {
    const f=this.flights.get(p.id);
    const o=f?.origin??origin;
    if(!f && p.t<=DT) {
      const shot={p,origin:o,end:point,start:time,duration:DT,power:powerOf(p)};
      this.flashes.push(shot);
    }
    this.flights.delete(p.id);
    this.bursts.push({p,point,angle:Math.atan2(point.y-o.y,point.x-o.x),start:time,material,power:powerOf(p)});
  }
  private glow(x:number,y:number,w:number,h:number,color:number,alpha:number,angle=0) {
    this.lights.put('halo',x,y,w,h,alpha,color,angle);
  }
  private spike(g:Phaser.GameObjects.Graphics,x:number,y:number,a:number,len:number,width:number,color:number,alpha:number) {
    const c=Math.cos(a),s=Math.sin(a);
    g.fillStyle(color,alpha).fillTriangle(x-c*len,y-s*len,x-s*width,y+c*width,x+s*width,y-c*width);
  }
  draw(now:number) {
    this.ink.clear();this.hot.clear();
    for(const [id,f] of this.flights) {
      if(f.p.done){this.flights.delete(id);continue;}
      const k=clamp((now-f.start)/f.duration);
      const {x,y}=pointAt(f,k),dx=f.end.x-f.origin.x,dy=f.end.y-f.origin.y;
      const dist=Math.hypot(dx,dy),a=Math.atan2(dy,dx),q=f.power;
      // A hard, tiny head and a tapered amber wake: never a laser-length line.
      const length=Math.min(24*q,dist*k);
      if(length>.1) {
        this.spike(this.hot,x,y,a,length,2.3*q,0xff771d,.5);
        this.spike(this.hot,x,y,a,length*.78,.95*q,0xffd577,.95);
        this.hot.lineStyle(1.15*q,0xfff9dc,1).lineBetween(x,y,x-Math.cos(a)*Math.min(5,length),y-Math.sin(a)*Math.min(5,length));
      }
      this.hot.fillStyle(0xffffff,1).fillCircle(x,y,1.1*q);
      this.glow(x,y,11*q,9*q,0xffa13b,.70);
    }
    this.flashes=this.flashes.filter(f=>now-f.start<.36);
    for(const f of this.flashes) {
      const age=Math.max(0,now-f.start);
      this.muzzle(f,age);
      if(f.support && age<f.duration) {
        const k=age/f.duration, tip=pointAt(f,k), tail=pointAt(f,Math.max(0,k-.07));
        this.hot.lineStyle(1,0xffde8d,.9).lineBetween(tail.x,tail.y,tip.x,tip.y);
      }
    }
    this.bursts=this.bursts.filter(b=>now-b.start<.62);
    for(const b of this.bursts)this.burst(b,Math.max(0,now-b.start));
    this.lights.finish();
  }
  private muzzle(f:Flight & {support?:boolean},t:number) {
    const {origin:{x,y},end,p,power:q}=f,a=Math.atan2(end.y-y,end.x-x),c=Math.cos(a),s=Math.sin(a);
    const heavy=p.heavyCannon && !f.support;
    if(heavy) {
      // The brake vents sideways at discharge. Gas rolls out after the white core fades.
      const pulse=clamp(1-t/.085), reach=1-(1-clamp(t/.14))**3;
      this.glow(x+c*6,y+s*6,106,78,0xff8c36,.91*pulse,a);
      this.glow(x+c*10,y+s*10,48,31,0xffedac,pulse,a);
      for(const side of [-1,1]){
        const dir=a+side*1.32, dx=Math.cos(dir), dy=Math.sin(dir);
        const l=15+17*reach;
        if(pulse>0) {
          this.spike(this.hot,x+dx*l,y+dy*l,dir,l+2,7*pulse,0xff8c26,pulse);
          this.spike(this.hot,x+dx*l*.71,y+dy*l*.71,dir,l*.72,3.8*pulse,0xffefb9,pulse);
        }
        const u=clamp(t/.34);
        for(let i=0;i<3;i++) {
          const d=(9+i*9)*reach, r=(4+8*u)*(1+i*.16);
          const px=x+dx*d+c*(i*3+u*8), py=y+dy*d+s*(i*3+u*8)-u*9;
          this.ink.fillStyle(0x70655d,.44*(1-u)**1.6).fillEllipse(px,py,r*2.3,r*1.7);
          this.ink.fillStyle(0xffd5a1,.34*(1-u)**3).fillEllipse(px,py-r*.38,r*1.7,r);
        }
      }
    }
    const hot=clamp(1-t/(heavy?.112:.095)),flare=clamp(1-t/(heavy?.14:.115));
    if(hot>0){
      // Angular blast with a white core and orange lobes; not a round fireball.
      const l=(20+8*(1-hot))*q*(heavy?1.48:1),w=(5+4*hot)*q*(heavy?1.42:1);
      this.spike(this.hot,x+c*l,y+s*l,a,l,w,0xff6319,hot);
      this.spike(this.hot,x+c*l*.73,y+s*l*.73,a,l*.73,w*.48,0xfff2ba,hot);
      for(const sign of [-1,1]) {
        const dir=a+sign*.66;
        this.spike(this.hot,x+Math.cos(dir)*l*.58,y+Math.sin(dir)*l*.58,dir,l*.62,w*.42,0xffb02e,hot);
      }
      this.glow(x+c*7*q,y+s*7*q,44*q,32*q,0xff7c25,hot);
      this.glow(x,y,17*q,17*q,0xfff5d5,hot);
    }
    if(flare>0){
      // A handful of short hot propellant streaks follow the barrel.
      for(let i=0;i<(heavy?12:6);i++){
        const r=noise(p.id*37+i),ang=a+(r-.5)*1.25,d=(8+14*noise(p.id*3+i))*q*(heavy?1.85:1)*(1-flare);
        const px=x+Math.cos(ang)*d,py=y+Math.sin(ang)*d;
        this.hot.lineStyle(1,0xffc870,flare*.84).lineBetween(px,py,px-Math.cos(ang)*5*flare,py-Math.sin(ang)*5*flare);
      }
    }
    for(let i=0;i<3;i++){
      const u=clamp((t-i*.022)/.34);
      if(t<i*.022||u>=1)continue;
      const d=(7+12*u)*q,r=(3+6*u)*q,side=(i-1)*3*q;
      this.ink.fillStyle(0x84776a,.29*(1-u)**1.5).fillEllipse(x+c*d-s*side,y+s*d+c*side-u*6,r*2,r*1.5);
    }
  }
  private burst(b:Burst,t:number){
    const {point:{x,y},angle:a,p,power:q,material}=b,armor=material==='armor',solid=material==='solid';
    const flash=clamp(1-t/(armor?.105:.075));
    if(flash>0){
      const col=armor?0xff8424:solid?0xffb867:0xffac65;
      this.glow(x,y,(armor?37:24)*q,(armor?32:20)*q,col,flash);
      this.hot.fillStyle(0xfff4ca,flash).fillCircle(x,y,(armor?3.4:2.2)*q*flash);
      if(armor)for(let i=0;i<5;i++){
        const dir=a+i*TAU/5+noise(p.id+i)*.55;
        const l=(8+noise(p.id+i+42)*8)*q*flash;
        this.spike(this.hot,x+Math.cos(dir)*l,y+Math.sin(dir)*l,dir,l,1.6*q,0xffdb84,flash);
      }
    }
    const count=armor?13:solid?9:6;
    for(let i=0;i<count;i++){
      const r=noise(p.id*43+i),v=noise(p.id*83+i+13),life=(armor?.25:.29)+v*.23,u=t/life;
      if(u>=1)continue;
      const dir=armor?a+Math.PI+(r-.5)*2.9:-Math.PI/2+(r-.5)*2.5;
      const d=(armor?18+25*v:10+19*v)*q*(1-(1-u)**2);
      const px=x+Math.cos(dir)*d,py=y+Math.sin(dir)*d+17*u*u*q,alpha=(1-u)**.85;
      if(armor){
        const l=(3+7*v)*q*(1-u)+1;
        this.hot.lineStyle(1.5*q,0xff8930,alpha).lineBetween(px,py,px-Math.cos(dir)*l,py-Math.sin(dir)*l);
        this.hot.lineStyle(.65*q,0xfff3cd,alpha).lineBetween(px,py,px-Math.cos(dir)*l*.60,py-Math.sin(dir)*l*.60);
      }else{
        const w=(1.4+1.6*v)*q;
        this.ink.fillStyle(solid?0x9f8b76:0x927d62,alpha).fillTriangle(px-w,py,px+w,py-w,px+w*.6,py+w);
        this.ink.fillStyle(0xdac1a0,alpha*.85).fillTriangle(px-w,py,px+w,py-w,px,py);
      }
    }
    // Dust blooms stay low and brown; armor throws only a tight grey wisp.
    for(let i=0;i<(armor?2:5);i++){
      const r=noise(p.id*13+i+5),u=clamp(t/(.38+r*.17)),dir=(i+1)*TAU/5;
      if(u>=1)continue;
      const reach=(armor?5:15)*u*q,sz=(3+(armor?8:14)*u)*q;
      this.ink.fillStyle(armor?0x625d58:0xa9977d,.47*(1-u)**1.4).fillEllipse(x+Math.cos(dir)*reach,y+Math.sin(dir)*reach*.36-u*(armor?9:6),sz*1.7,sz);
    }
  }
}
