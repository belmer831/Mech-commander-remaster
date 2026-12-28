import type Phaser from 'phaser';
import type { World } from './world';
import { toScreen } from './iso';
import { DT } from './sim';
import { SwitchCrash } from './switchCrash';
import { FLIGHT, bombPosition, impactX, laneBounds, raidCountdown, wreckPose, surfaceHeight, flightLift as lift, muzzleLift, flying, releaseTime, type Raid, type SwitchDrone } from './airRaid';

type G=Phaser.GameObjects.Graphics;
type XY={x:number;y:number};
type P=[number,number,number];
const {cos,sin}=Math;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const glow=(g:G,p:XY,r:number,col:number)=>{
  g.fillStyle(col,.17).fillCircle(p.x,p.y,r*2.5);
  g.fillStyle(col,.52).fillCircle(p.x,p.y,r*1.55);
  g.fillStyle(0xfff9cf).fillCircle(p.x,p.y,r*.64);
};

// Orthographic D7. Nose +X, swept red wings, recessed intakes, two tail fins.
// Project the same outline onto the ground, independently of altitude.
function aircraft(g:G,p:XY,bank:number,pitch:number,shadow=false,yaw=0){
  const cy=cos(yaw),sy=sin(yaw);
  const map=([x,y,z]:P)=>{
    const a=y*cos(bank)-z*sin(bank),b=y*sin(bank)+z*cos(bank);
    const l=x*cos(pitch)-b*sin(pitch),h=x*sin(pitch)+b*cos(pitch);
    const forward=l*cy-a*sy,side=l*sy+a*cy;
    return {x:p.x+(forward-side)*.83,y:p.y+(forward+side)*.415-(shadow?0:h*.99)};
  };
  const hull=(points:P[],col:number,edge=true)=>{
    const pts=points.map(map);
    g.fillStyle(col).fillPoints(pts,true);
    if(edge)g.lineStyle(1.1,0x321e19,.94).strokePoints(pts,true,true);
  };
  if(shadow){
    const outline:P[]=[[27,0,0],[16,6,0],[4,10,0],[7,22,0],[2,22,0],[-13,6,0],[-23,7,0],[-21,0,0]];
    g.fillStyle(0x281b19,.46).fillPoints([...outline,...outline.slice(1,-1).reverse().map(([x,y,z]):P=>[x,-y,z])].map(map),true);
    return;
  }
  function wing(s:number){
    const side=(pts:P[],col:number,edge=true)=>hull(pts.map(([x,y,z])=>[x,s*y,z]),col,edge);
    side([[-16,3,0],[0,23,0],[7,22,0],[11,5,0]],0x742a20);
    side([[-16,3,2],[0,23,2],[7,22,2],[11,5,2]],s>0?0xd64229:0xf15a37);
    for(const v of [14,17]){
      const stripe=(u:number):P=>[-16+.8*(u-3),u,2.1];
      side([stripe(v),stripe(v+1.65),[12-(v+1.65)*.23,v+1.65,2.1],[12-v*.23,v,2.1]],0xffe5b3,false);
    }
    side([[-10,4,3],[8,9,3],[13,8,-3],[0,5,-4]],0x963321);
    side([[8,4,4],[8,9,3],[13,8,-3],[13,4,-3]],0x221d1c);
    side([[-13,4,4],[-22,7,14],[-16,7,15],[-5,4,4]],0xad3624);
    side([[-22,7,14],[-16,7,15],[-15,7,13]],0xffbd80,false);
  }
  wing(-1);
  hull([[-21,-4,-3],[-21,4,-3],[-9,6,5],[-10,-5,5]],0x473637);
  hull([[-11,5,4],[11,6,3],[26,2,-1],[22,2,-5],[-8,5,-5]],0x67372b);
  wing(1);
  hull([[-16,-3,4],[-15,3,5],[12,5,4],[26,2,0],[26,-2,0],[12,-5,4]],0xe6b17e);
  hull([[-14,-3,5],[10,-5,4],[25,-2,.5],[10,0,7],[-13,0,6]],0xffe3ad,false);
  hull([[9,0,7],[12,5,4],[25,2,.5],[18,1,4]],0xb54329,false);
  hull([[21,3,2],[26,-2,0],[26,-2,-2],[22,3,-2]],0x291f1c,false);
  glow(g,map([25,1,0]),1.5,0xff870e);
  for(const x of [-11,7])g.lineStyle(.9,0x78402c).strokePoints([map([x,-4,5]),map([x,0,6]),map([x,4,5])]);
}

function burst(g:G,p:XY,t:number,seed:number,size=1){
  if(t<0||t>1.5)return;
  const hot=clamp(1-t/.29);
  for(let i=0;i<8;i++){
    const a=seed+i*2.4,r=size*(6+5*sin(i*12+seed)+14*t);
    const x=p.x+cos(a)*r+8*t,y=p.y+sin(a)*r*.55-t*(25+13*sin(i*7))-6;
    g.fillStyle(i%2?0x4a362e:0x936042,clamp(1-t/1.4)*.64).fillCircle(x,y,size*(3+6*t+hot*3));
    if(hot){
      const u=cos(a)*(16+t*80)*size,v=(sin(a)*.7-.5)*(16+t*96)*size;
      g.lineStyle(2,0xffdd7a,hot).lineBetween(p.x+u*.54,p.y+v*.54,p.x+u,p.y+v);
    }
  }
  if(hot){
    glow(g,p,hot*size*14,0xff6d0a);
    g.lineStyle(2,0xffce77,hot*.84).strokeEllipse(p.x,p.y,size*(60-42*hot),size*(30-21*hot));
  }
}

// Keep the crossbars fixed to map coordinates as the cleared edge advances.
function lane(g:G,r:Raid,t:number,motion:number){
  const bounds=laneBounds(r),{right}=bounds,y=r.center,h=FLIGHT.width/2;
  let next=Infinity;
  for(const d of r.drones)if(d.alive&&d.drops<FLIGHT.count)next=Math.min(next,impactX(r,d.drops));
  for(const b of r.bombs)if(!b.landed)next=Math.min(next,b.x);
  const left=Math.max(bounds.left,next-FLIGHT.radius);
  if(left>=right)return;
  const hot=t>=r.start, ink=0x391c1a, light=hot?0xffae79:0xffedab;
  const edge=hot?0xff512c:0xffbd36, pulse=.5+.5*sin(7*t);
  const box=(a:number,b:number,lo:number,hi:number)=>
    [toScreen(a,lo),toScreen(b,lo),toScreen(b,hi),toScreen(a,hi)];
  const rim=box(left,right,y-h,y+h);
  g.fillStyle(ink,.26).fillPoints(rim,true);
  g.fillStyle(hot?0xfa3818:0xff8e0b,.24+.08*pulse).fillPoints(rim,true);
  // A pair of bright rails flanks the translucent strike area. Bands run
  // parallel to the other grid axis, with no screen-space skew or drift.
  for(let x=bounds.left;x<right;x++){
    const a=Math.max(left,x+.31),b=x+.69;
    if(a<b)g.fillStyle(ink,.32).fillPoints(box(a,b,y-h,y+h),true);
  }
  g.lineStyle(6,ink,.65).strokePoints(rim,true,true);
  g.lineStyle(3,edge,1).strokePoints(rim,true,true);
  for(let i=0;i<FLIGHT.count;i++){
    const x=impactX(r,i);
    if(x<=left)continue;
    const wave=Math.max(0,Math.cos((i-motion)*Math.PI/2))**3;
    for(const side of [-1,1]){
      const outer=y+side*h;
      g.fillStyle(light,.62+.38*wave).fillPoints(box(x-.22,x+.22,outer,outer-side*.16),true);
    }
  }
  // Flow along the flight axis, fading at both ends. Only this guidance
  // animation and the rail glints use UI time, so Plan never advances a raid.
  const gap=FLIGHT.spacing*2;
  for(let x=bounds.left+(motion*FLIGHT.spacing)%gap;x<right;x+=gap){
    const fade=clamp(Math.min(x-left-.55,right-x-.28)/.85);
    if(!fade)continue;
    const mark=[toScreen(x-.55,y-.56),toScreen(x+.01,y),toScreen(x-.55,y+.56),
      toScreen(x-.28,y+.56),toScreen(x+.28,y),toScreen(x-.28,y-.56)];
    g.fillStyle(0xfff1c2,.78*fade).fillPoints(mark,true);
  }
  for(const side of [-1,1]){
    const rail=y+side*h;
    for(const x of [left,right]){
      const a=toScreen(x+(x===left ? .55 : -.55),rail),b=toScreen(x,rail),c=toScreen(x,rail-side*.44);
      g.lineStyle(4,light,.94).strokePoints([a,b,c]);
    }
  }
}

// A short, tapered trail follows the same arc as the casing. The last point
// stays on the projected roof or ground even after the drone is shot down.
function fallingBomb(g:G,ground:G,b:Raid['bombs'][number],t:number,top:number){
  const sample=(when:number)=>{
    const p=bombPosition(b,when),q=toScreen(p.x,p.y);
    return {x:q.x,y:q.y-top-(lift-8-top)*p.height};
  };
  const end=sample(t),start=sample(t-.025);
  const theta=Math.atan2(end.y-start.y,end.x-start.x),ux=cos(theta),uy=sin(theta);
  const point=(l:number,w:number)=>({x:end.x+l*ux-w*uy,y:end.y+l*uy+w*ux});
  const f=clamp((t-b.start)/FLIGHT.fall);
  const dest=toScreen(b.x,b.y);
  if(!top){
    const size=33-17*f;
    ground.lineStyle(2,0xffe0a4,.35+.58*f).strokeEllipse(dest.x,dest.y,size,size*.5);
  }
  let tail=end;
  for(let i=1;i<=6;i++){
    const prev=sample(t-i*.022);
    g.lineStyle(4.5-i*.55,0xffc967,.9-i*.14).lineBetween(prev.x,prev.y,tail.x,tail.y);
    tail=prev;
    if(t-i*.022<=b.start)break;
  }
  g.fillStyle(0x281d1b).fillPoints([point(6,0),point(2,3.6),point(-6,3.6),point(-6,-3.6),point(2,-3.6)],true);
  g.fillStyle(0xff9633).fillPoints([point(-1,-2),point(4,0),point(-1,2)],true);
  const nose=point(3,0);
  g.fillStyle(0xffefb4).fillCircle(nose.x,nose.y,1.8);
}

function wreckPoint(d:SwitchDrone,age:number){
  const q=wreckPose(d,age),p=toScreen(q.x,q.y);
  p.y-=q.height;
  return p;
}

export class SwitchView{
  private sky:G;
  private timer:Phaser.GameObjects.Text;
  private hits:{p:XY;d:SwitchDrone}[]=[];
  private impacts:G[]=[];
  private crashes:SwitchCrash[]=[];
  private drawWreck(w:World,ground:G,d:SwitchDrone,age:number,landing:number){
    const g=this.sky,seed=d.slot+11*(d.fall?.drift??0);
    const after=age-landing;
    if(after>=.65)return;
    if(age<1.4)burst(g,wreckPoint(d,0),age,seed,.5);
    // Re-sample the actual past positions, independent of frame rate or pause.
    for(let i=15;i>0;i--){
      const past=age-i*.031;
      if(past<0||past>landing)continue;
      const q=wreckPoint(d,past),f=i/16;
      const x=q.x+sin(seed+past*28)*5*f,y=q.y-11*f;
      g.fillStyle(i<4?0x301f19:0x4b3932,.82*(1-f)).fillCircle(x,y,3.3+7*f);
      if(i<=3)glow(g,{x,y},4-i*.7,0xff7418);
    }
    if(after>=0)return;
    const pose=wreckPose(d,age),foot=toScreen(pose.x,pose.y);
    const p={x:foot.x,y:foot.y-pose.height};
    foot.y-=surfaceHeight(w.sim,pose);
    aircraft(ground,foot,pose.bank,pose.pitch,true,pose.yaw);
    aircraft(g,p,pose.bank,pose.pitch,false,pose.yaw);
  }
  constructor(w:World){
    this.sky=w.add.graphics().setDepth(190000);
    this.timer=w.add.text(0,0,'',{fontFamily:'Arial, sans-serif',fontStyle:'bold',fontSize:'16px',color:'#fff5d8'})
      .setResolution(2).setOrigin(.5).setDepth(190001).setVisible(false);
  }
  pick(p:XY,r:number){
    let best:SwitchDrone|undefined;
    for(const hit of this.hits){
      const d=Math.hypot(p.x-hit.p.x,p.y-hit.p.y);
      if(d<r&&hit.d.alive){best=hit.d;r=d;}
    }
    return best;
  }
  draw(w:World,ground:G,rate:number,k:number){
    const r=w.sim.raid,g=this.sky;
    this.hits.length=0;g.clear();
    this.timer.setVisible(false);
    const t=w.sim.time+(w.paused||w.reviewHeld?0:w.alpha*DT);
    while(this.crashes.length<(r?.wrecks.length??0))this.crashes.push(new SwitchCrash(w.add.graphics(),w.add.graphics()));
    for(let i=0;i<this.crashes.length;i++)this.crashes[i].draw(r?.wrecks[i],t);
    if(!r)return;
    if(!r.ended)lane(ground,r,w.sim.time,w.fxNow/1000);
    const seconds=raidCountdown(r,w.sim.time,rate);
    if(seconds&&!w.sim.result){
      // Past the depot, clear of Warden, his route and waypoint H.
      const p=toScreen(impactX(r,5),r.center),radius=18*k;
      const fraction=clamp((r.start-w.sim.time)/(r.warningDuration||5));
      const color=seconds<=2?0xff7444:0xffce63;
      g.fillStyle(0x101a20,.97).fillCircle(p.x,p.y,radius+3*k);
      g.lineStyle(2.5*k,0x70503a,1).strokeCircle(p.x,p.y,radius);
      g.lineStyle(2.5*k,color,1).beginPath().arc(p.x,p.y,radius,-Math.PI/2,Math.PI*(2*fraction-.5)).strokePath();
      this.timer.setText(seconds+'s').setPosition(p.x,p.y).setScale(k).setVisible(true);
    }
    // Allocate once per impact. Warden can walk in front of each blast.
    while(this.impacts.length<r.bombs.length)this.impacts.push(w.add.graphics());
    for(let i=0;i<this.impacts.length;i++){
      const fx=this.impacts[i].clear(),b=r.bombs[i];
      if(!b)continue;
      const pos=toScreen(b.x,b.y),age=t-b.start-FLIGHT.fall;
      const top=surfaceHeight(w.sim,b);
      fx.setDepth(pos.y+(top?40:0));
      if(b.landed){
        if(!top){
          ground.fillStyle(0x3a2018,.55).fillEllipse(pos.x,pos.y,23,11);
          ground.fillStyle(0x1b1313,.86).fillEllipse(pos.x,pos.y,13,6);
        }
        burst(fx,{x:pos.x,y:pos.y-top},age,i);
      }else{
        fallingBomb(g,ground,b,t,top);
      }
    }
    for(const d of r.drones){
      // Let the last plume fade even if the tutorial has already moved on.
      if(d.down!==undefined){
        const site=r.wrecks.find(site=>site.slot===d.slot);
        if(site)this.drawWreck(w,ground,d,t-d.down,site.time-d.down);
        continue;
      }
      if(r.ended||!flying(r,d))continue;
      const foot=toScreen(d.x+(t-w.sim.time)*FLIGHT.speed,d.y);
      const p={x:foot.x,y:foot.y-lift+2*sin(t*6+d.slot)};
      this.hits.push({p,d});
      const last=releaseTime(r,d,FLIGHT.count-1);
      const open=t>=releaseTime(r,d,0)-.22&&t<last+.13;
      for(const offset of [-4,4]){
        const y=p.y-9+offset;
        g.lineStyle(1.6,0xffe8bf,.6).lineBetween(p.x-15,y,p.x-39,y-12);
        glow(g,{x:p.x-17,y},3.1,0xff852c);
      }
      if(open)glow(g,{x:p.x+3,y:p.y+8},4.3,0xffaa39);
      if(w.live().some(u=>r.locks[u.id]===d.id)){
        g.lineStyle(3,0x45190f,.8).strokeCircle(p.x,p.y,26);
        g.lineStyle(1.8,0xff644c).strokeCircle(p.x,p.y,26);
      }
      aircraft(ground,foot,0,0,true);
      aircraft(g,p,.07*sin(t*6+d.slot),-.05);
    }
    if(r.ended)return;
    for(const a of r.rounds){
      const q=toScreen(a.from.x,a.from.y),e=toScreen(a.x,a.y);
      const f=a.laser?1:clamp((t-a.start)/a.duration);
      const pos=(k:number)=>({x:q.x+(e.x-q.x)*k,y:q.y-muzzleLift+(e.y-q.y+muzzleLift-lift)*k});
      const line=[pos(a.laser?0:Math.max(0,f-.26)),pos(f)];
      g.lineStyle(5,a.laser?0x2dcfff:0xff9d0e,.43).strokePoints(line);
      g.lineStyle(1.9,a.laser?0xd7ffff:0xffed92).strokePoints(line);
      glow(g,line[1],3,a.laser?0x55dfff:0xffc354);
    }
  }
}
