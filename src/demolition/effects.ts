import type Phaser from 'phaser';
import { rng } from '../map';
import { frames } from '../performance';
import { sfx } from '../sound';
import { dustStrip, dustWave, paintDust, rollDust, startDust, type Plume } from './dust';
import type { Damage, Point } from './fracture';
import { endpoint, type Round } from './range';

const bank='garrison-fx';
const kinds=['flash','blue','stone','glass','ember','dust','smoke'] as const;
type Kind=typeof kinds[number];
type Bit={
  sprite:Phaser.GameObjects.Image;kind:Kind;time:number;life:number;
  x:number;y:number;vx:number;vy:number;gravity:number;size:number;spin:number;ground:number;
  plume?:Plume;
};
type Trail={from:Point;to:Point;age:number;duration:number;bow:number;arc:number;laser:boolean};
const limit=112;

function makeBank(scene:Phaser.Scene){
  if(scene.textures.exists(bank))return;
  const tex=scene.textures.createCanvas(bank,Math.max(64*kinds.length,dustStrip.width),64+dustStrip.height)!;
  const c=tex.context;
  const rand=rng(67);
  for(const [i,kind] of kinds.entries()){
    tex.add(kind,0,i*64,0,64,64);
    c.save();c.translate(i*64+32,32);
    if(kind==='flash'||kind==='blue'||kind==='ember'){
      const gradient=c.createRadialGradient(0,0,0,0,0,32);
      gradient.addColorStop(0,'#fffee7');
      gradient.addColorStop(.16,kind==='blue'?'#c5ffff':'#ffe69a');
      gradient.addColorStop(.42,kind==='blue'?'#50caffb0':'#ff7725ce');
      gradient.addColorStop(1,kind==='blue'?'#71e7ff00':'#fa4c0e00');
      c.fillStyle=gradient;c.fillRect(-32,-32,64,64);
    }else if(kind==='dust'||kind==='smoke'){
      const dark=kind==='smoke';
      for(let j=0;j<9;j++){
        const a=Math.PI*2*j/9,x=12*Math.cos(a),y=11*Math.sin(a),r=12+rand()*6;
        c.fillStyle=dark?'#3d3745':'#ab8875';
        c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
        c.fillStyle=dark?'#695865':'#e3b99b';
        c.beginPath();c.arc(x-1,y-4,r*.86,0,Math.PI*2);c.fill();
      }
      c.fillStyle=dark?'#695865':'#e3b99b';c.beginPath();c.arc(0,0,17,0,Math.PI*2);c.fill();
    }else{
      const stone=kind==='stone';
      c.fillStyle=stone?'#5d4752':'#182840';
      c.beginPath();c.moveTo(-28,-12);c.lineTo(15,-23);c.lineTo(26,3);c.lineTo(3,26);c.lineTo(-21,15);c.fill();
      c.fillStyle=stone?'#b78574':'#487191';
      c.beginPath();c.moveTo(-28,-12);c.lineTo(4,3);c.lineTo(3,26);c.lineTo(-21,15);c.fill();
      c.fillStyle=stone?'#ffe0b5':'#8dc5d7';
      c.beginPath();c.moveTo(-28,-12);c.lineTo(-3,-26);c.lineTo(15,-23);c.lineTo(4,3);c.fill();
    }
    c.restore();
  }
  paintDust(tex,64);
  tex.setFilter(0);tex.refresh();
}

export class Effects {
  private readonly ink:Phaser.GameObjects.Graphics;
  private readonly free:Bit[]=[];
  private readonly live:Bit[]=[];
  private readonly trails:Trail[]=[];
  private rand=rng(109);
  private reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  private rumble=0;
  private weight=0;
  private delay=0;
  get busy(){return !!(this.live.length || this.trails.length || this.delay);}
  constructor(private scene:Phaser.Scene){
    makeBank(scene);
    this.ink=scene.add.graphics().setDepth(4001);
    for(let i=0;i<limit;i++){
      const sprite=scene.add.image(0,0,bank,'stone').setDepth(4002).setVisible(false);
      this.free.push({sprite,kind:'stone',time:0,life:0,x:0,y:0,vx:0,vy:0,gravity:0,size:0,spin:0,ground:0});
    }
  }
  private get light(){return frames.busy || this.reduce;}
  private pan(x:number){
    const cam=this.scene.cameras.main;
    return Math.min(.9,Math.max(-.9,(x-cam.midPoint.x)/(cam.worldView.width||500)));
  }
  private bit(kind:Kind,x:number,y:number,size:number,life:number,vx=0,vy=0,gravity=0,ground=Infinity,delay=0){
    const flash=kind==='flash'||kind==='blue';
    if(!this.free.length || !flash && this.live.length>=(this.light?44:limit-6))return;
    const b=this.free.pop()!;
    b.sprite.setTexture(bank,kind).setVisible(false);
    b.x=x;b.y=y;b.vx=vx;b.vy=vy;b.gravity=gravity;b.kind=kind;b.time=-delay;
    b.life=life;b.size=size/64;b.spin=(this.rand()-.5)*13;b.ground=ground;
    this.live.push(b);
  }
  launch(r:Round,from:Point){
    const to=endpoint(r),laser=r.kind==='energy',rocket=r.kind==='missile';
    const pan=this.pan(from.x);
    sfx.play(laser?'laser':rocket?'sidewinder':'autocannon',laser?.66:.53,pan);
    this.bit(laser?'blue':'flash',from.x,from.y,laser?32:27,.13);
    this.trails.push({from,to,age:0,laser,duration:r.duration||.165,bow:rocket?(r.port-2.5)*17:0,
      arc:rocket?Math.min(195,63+Math.abs(from.x-to.x)*.19):0});
  }
  impact(r:Round,d:Damage){
    const {x,y}=endpoint(r),s=r.target.site;
    const rand=this.rand;
    const pan=this.pan(x);
    const missile=r.kind==='missile';
    const breach=d.removed.length>0;
    sfx.play(missile?'detonation':'armor',breach?(missile?.64:.48):.35,pan);
    this.bit(r.kind==='energy'?'blue':'flash',x,y,(missile?87:63)*(breach?1:.62),breach?.21:.14);
    if(!breach){
      // Only the first flake of loose masonry falls before a real breach.
      if(d.chip){
        const px=s.x+d.chip.x,py=s.y+d.chip.y;
        const ground=Math.max(py+6,s.foot.y-Math.abs(s.foot.x-px)*.5+9);
        this.bit('stone',px,py,8,1.5,(rand()-.5)*38,-74,560,ground);
      }
      this.bit('dust',x,y,missile?25:17,.36,10,-24);
      for(let i=0;i<(this.light?2:4);i++)
        this.bit('ember',x,y,4+rand()*4,.16+rand()*.24,(rand()-.5)*164,-rand()*114,380);
      return;
    }
    const floor=Math.max(y+7,s.y+s.height-Math.abs(s.foot.x-x)*.5-9);
    const count=Math.min(this.light?4:11,3+d.removed.length);
    for(let i=0;i<count;i++){
      const p=d.removed[Math.floor(i*d.removed.length/count)];
      const vx=(rand()-.5)*160;
      const px=s.x+p.x,py=s.y+p.y;
      this.bit(i%3?'stone':'glass',px,py,5+rand()*11,1.55,vx,-45-rand()*107,560,
        Math.max(py+7,floor+rand()*27),d.collapsed?.27*i/count:0);
      this.bit('ember',x,y,6+rand()*6,.27+rand()*.46,(rand()-.5)*237,-rand()*207,360);
    }
    this.bit('smoke',x,y,28+rand()*22,.94,12+rand()*14,-32-rand()*26,0,Infinity,.06);
    if(!this.light)this.bit('dust',x,y,24+rand()*17,.56,-23,-26);
    if(d.collapsed || d.unsupported>6){
      sfx.play('component',.75,pan);
      if(d.collapsed){
        const small=s.kind==='cover',weak=d.failure?.x??r.point.x;
        this.delay=small?.34:.64;this.rumble=pan;this.weight=small?.46:.84;
        // Use the existing particle pool. Sort from the sill so the dust on
        // the far side is occluded, and nearby mechs stay legible.
        const light=this.light;
        for(const p of dustWave(s,weak,light,this.reduce)){
          if(!this.free.length || light && this.live.length>=50)break;
          const b=this.free.pop()!;
          b.plume=p;b.time=-p.delay;b.life=p.life;
          startDust(b.sprite,p);
          this.live.push(b);
          if(!light && p.dy>0 && p.delay>.4)this.bit('stone',p.x,p.y-5,4+rand()*5,.62,
            p.dx,-50-rand()*76,560,p.y+5+rand()*12,p.delay);
        }
      }
    }
  }
  private drawTrail(t:Trail){
    const {from:a,to:b,arc,bow,age,duration}=t,k=Math.min(1,age/duration);
    const line=(x:number,y:number,u:number,v:number,w:number,color:number,opacity:number)=>
      this.ink.lineStyle(w,color,opacity).lineBetween(x,y,u,v);
    if(t.laser){
      line(a.x,a.y,b.x,b.y,10,0x249cff,.38*(1-k));
      line(a.x,a.y,b.x,b.y,4,0x57e4ff,1-k);
      line(a.x,a.y,b.x,b.y,1.9,0xf6ffff,1-k*k);
      return;
    }
    let x=0,y=0;
    const segments=arc?(this.light?5:9):1;
    for(let i=0;i<=segments;i++){
      const h=i/segments,p=Math.max(0,k-(1-h)*(arc?.26:.105)),z=4*p*(1-p);
      const u=a.x+(b.x-a.x)*p+z*bow,v=a.y+(b.y-a.y)*p-z*arc;
      if(i){
        line(x,y,u,v,arc?3.6:4,arc?0xffe4cc:0xff8831,h*(arc?.60:.8));
        if(!arc || i===segments)line(x,y,u,v,1.6,0xfffbd5,1);
      }
      x=u;y=v;
    }
    this.ink.fillStyle(0xff9d2c).fillCircle(x,y,arc?4:3);
    this.ink.fillStyle(0xfffce0).fillCircle(x,y,arc?2.5:1.65);
  }
  update(dt:number){
    if(this.delay && (this.delay=Math.max(0,this.delay-dt))===0)sfx.play('detonation',this.weight,this.rumble);
    this.ink.clear();
    for(let i=this.trails.length-1;i>=0;i--){
      const t=this.trails[i];
      if(t.age>t.duration){this.trails.splice(i,1);continue;}
      this.drawTrail(t);t.age+=dt;
    }
    for(let i=this.live.length-1;i>=0;i--){
      const b=this.live[i];b.time+=dt;
      if(b.time<0)continue;
      const t=b.time/b.life;
      if(t>=1){
        if(b.plume){
          b.plume=undefined;
          b.sprite.setOrigin(.5).setFlipX(false).setDepth(4002);
        }
        b.sprite.setVisible(false);this.free.push(b);
        this.live[i]=this.live[this.live.length-1];this.live.pop();continue;
      }
      if(b.plume){rollDust(b.sprite,b.plume,t);continue;}
      b.vy+=dt*b.gravity;b.y+=dt*b.vy;b.x+=dt*b.vx;
      if(b.y>=b.ground && b.vy>0){
        b.y=b.ground;b.vy*=-.26;b.vx*=.47;b.spin*=.55;
        b.life=Math.min(b.life,b.time+.37);
      }
      const gas=b.kind==='dust'||b.kind==='smoke',shard=b.kind==='stone'||b.kind==='glass';
      const alpha=shard?Math.min(1,(1-t)*5):gas?.68*(1-t):1-t*t;
      const size=gas?.32+1.35*Math.sqrt(t):shard?1:1.12-t;
      b.sprite.setVisible(true).setPosition(b.x,b.y).setAlpha(alpha).setScale(size*b.size)
        .setRotation(b.spin*(gas?.08:1)*b.time);
    }
  }
}
