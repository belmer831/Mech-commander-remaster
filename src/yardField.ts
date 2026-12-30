import type Phaser from 'phaser';
import type { World } from './world';
import { toScreen } from './iso';
import { DT } from './sim';
import { bays, dispatch, freight, LANCE, pad, sentry, yard } from './switchyard';

type Pen=Phaser.GameObjects.Graphics;
type Point={x:number;y:number};
const face=0x45535b, edge=0x19252c, stripe=0xf5bb62, ready=0x87edcd;
const point=(x:number,y:number,z=0)=>{
  const p=yard(x,y), q=toScreen(p.x,p.y);
  return {x:q.x,y:q.y-z};
};
const slab=(g:Pen,colour:number,...points:Point[])=>g.fillStyle(colour).fillPoints(points,true);

// Each leaf belongs to one collision cell, with its own fog and depth.
function shutter(g:Pen,x:number,y:number,vertical:boolean,h:number) {
  const p=(u:number,v:number,z=0)=>vertical?point(x+v,y+u,z):point(x+u,y+v,z);
  const strip=(a:number,b:number,c:number,d:number,z:number,col:number)=>
    slab(g,col,p(a,c,z),p(b,c,z),p(b,d,z),p(a,d,z));
  g.clear();
  strip(.01,.99,.10,.90,0,edge);
  strip(.02,.98,.18,.82,0,face);
  if(h<1){
    strip(.2,.8,.46,.54,0,ready);
    return;
  }
  slab(g,vertical?face:0x303d46,p(.03,.77),p(.97,.77),p(.97,.77,h),p(.03,.77,h));
  slab(g,vertical?0x303d46:face,p(.97,.23),p(.97,.77),p(.97,.77,h),p(.97,.23,h));
  for(let i=1;i<=3;i++){
    const z=i*h/4;
    g.lineStyle(1.6,edge,.8).strokePoints([p(.05,.77,z),p(.97,.77,z),p(.97,.24,z)]);
  }
  strip(.02,.98,.19,.81,h,0x819097);
  strip(.08,.92,.24,.76,h+1,edge);
  for(let i=0;i<3;i++){
    const a=.12+.25*i;
    slab(g,stripe,p(a,.7,h+2),p(a+.14,.7,h+2),p(a+.26,.3,h+2),p(a+.12,.3,h+2));
  }
}

// Painted into the yard below fog, paths and indicators. The two outer
// roads get a worn lead-in. Leave the short, exposed crossing unmarked.
function roadPaint(g:Pen) {
  const cream=0xffeac2;
  const q=point(...pad);
  g.lineStyle(4,cream,.6).strokeEllipse(q.x,q.y,232,116);
  g.lineStyle(2,edge,.45).strokeEllipse(q.x,q.y,221,110.5);
  for(const right of [false,true]){
    const at=(u:number,v:number)=>right?point(32.5+v,30.5-u):point(30.5-u,31.5+v);
    for(const d of [3.2,3.95]){
      g.lineStyle(5,cream,.58).strokePoints([at(d,-.63),at(d+.5,0),at(d,.63)]);
    }
    for(let d=5;d<21;d+=2){
      g.lineStyle(3,cream,.45).strokePoints([at(d,0),at(d+1.1,0)]);
    }
  }
  // Recessed loading rails run the length of the freight doors.
  for(const y of [9.83,11.17]){
    const rail=[point(25,y),point(33,y)];
    g.lineStyle(6,edge,.84).strokePoints(rail);
    g.lineStyle(2,0xb7b1a7,.8).strokePoints(rail);
  }
  for(let i=0;i<8;i++){
    const x=25+i;
    g.lineStyle(3,stripe,.7).strokePoints([point(x+.15,11.35),point(x+.7,11.35)]);
  }
  // Both switches are walkable, flush steel plates. Use different stencils
  // so a pilot can recognize the switch when the objective pin disappears.
  for(const site of [dispatch,freight]){
    const [x,y]=site;
    const at=(u:number,v:number)=>point(x+u,y+v);
    const plate=[at(-1,-.72),at(-.72,-1),at(.72,-1),at(1,-.72),
      at(1,.72),at(.72,1),at(-.72,1),at(-1,.72)];
    g.fillStyle(face,.9).fillPoints(plate,true);
    g.lineStyle(4,edge,.9).strokePoints(plate,true);
    g.lineStyle(2,cream,.6).strokePoints(plate,true);
    if(site===dispatch){
      slab(g,stripe,at(-.14,-.75),at(.4,-.75),at(-.05,-.04),at(.4,-.04),
        at(-.43,.81),at(-.09,.13),at(-.54,.13));
    } else {
      for(const a of [-.6,.05])for(const b of [-.6,.05])
        slab(g,cream,at(a,b),at(a+.54,b),at(a+.54,b+.54),at(a,b+.54));
    }
  }
}

export class YardField {
  private panels:{key:'A'|'B';g:Pen;x:number;y:number;start?:number;last?:number}[]=[];
  private sight:Pen;
  private stamp=-1;
  constructor(w:World) {
    roadPaint(w.add.graphics().setDepth(-65));
    this.sight=w.add.graphics().setDepth(-62);
    for(const key of ['A','B'] as const)for(const [x,y] of bays[key]){
      const g=w.add.graphics().setDepth(point(x+.5,y+.5).y);
      this.panels.push({key,g,x,y});
    }
  }

  ground(w:World,g:Pen) {
    const s=w.sim,[power,garage]=s.objectives;
    const cable=[point(...dispatch),point(dispatch[0],sentry[1]),point(...sentry),
      point(sentry[0],19.5),point(26.5,19.5)];
    g.lineStyle(5,edge,.64).strokePoints(cable);
    g.lineStyle(1.8,power.done?0x97a0a5:stripe,.9).strokePoints(cable);
    g.lineStyle(3,garage.done?ready:stripe,.8).strokePoints([point(...freight),point(freight[0],10.5)]);
    for(const leaf of this.panels){
      const {key,x,y,g}=leaf, p=yard(x,y);
      const state=w.tileState(p.x,p.y),open=(key==='A'?power:garage).done;
      if(open)leaf.start??=s.time;
      const raised=key==='A'?36:28;
      const h=open ? Math.max(0,Math.round(raised*(1-(s.time-leaf.start!)/.4))) : raised;
      g.setVisible(state>0).setAlpha(state===2?1:.55);
      if(h===leaf.last)continue;
      leaf.last=h;
      shutter(g,x,y,key==='A',h);
      g.setDepth(h>0?point(x+.5,y+.5).y:-61);
    }
    // Sample only directly identified enemies. A ping never paints a cone.
    this.sight.setVisible(w.paused);
    if(!w.paused || s.visVersion===this.stamp)return;
    this.stamp=s.visVersion;
    this.sight.clear();
    const {w:width,h:height,blocked}=s.map;
    const counts=new Map<number,number>();
    for(const e of s.playerSees){
      if(!e.alive)continue;
      const r=s.sight(e);
      for(let y=Math.max(0,Math.floor(e.y-r));y<height&&y<=e.y+r;y++)
        for(let x=Math.max(0,Math.floor(e.x-r));x<width&&x<=e.x+r;x++){
          const i=y*width+x;
          if(!s.explored[i] || blocked[i] || !s.observes(e,{x:x+.5,y:y+.5}))continue;
          counts.set(i,(counts.get(i)??0)+1);
        }
    }
    for(const [i,n] of counts){
      const x=i%width,y=Math.floor(i/width);
      const q=[toScreen(x,y),toScreen(x+1,y),toScreen(x+1,y+1),toScreen(x,y+1)];
      this.sight.fillStyle(0xe64431,n>1 ? .34 : .21).fillPoints(q,true);
      this.sight.lineStyle(1.25,0xff7059,.74);
      for(const [j,step] of [-width,1,width,-1].entries())
        if(!counts.has(i+step))this.sight.strokePoints([q[j],q[(j+1)%4]]);
    }
  }

  // The sightline contracts on the actual target. It freezes with Plan.
  draw(w:World,g:Pen,scale:number) {
    const gun=w.sim.enemies.find(e=>e.lance);
    if(!gun?.alive)return;
    const tip=w.muzzle(gun), visible=w.seen(gun);
    if(visible){
      g.fillStyle(0x291a1a,.92).fillCircle(tip.x,tip.y,5);
      g.fillStyle(0xff7651).fillCircle(tip.x,tip.y,3);
    }
    const lock=gun.lance?.lock,t=gun.target;
    if(!lock || !t?.alive)return;
    const target=toScreen(t.x,t.y),x=target.x,y=target.y-38*w.scaleOf(t);
    const f=Math.min(1,(w.sim.tick-lock.start)*DT/LANCE.lock),a=visible?1:.35;
    const x0=x+(tip.x-x)*a,y0=y+(tip.y-y)*a;
    g.lineStyle(scale*(3+f),0xdf381f,.16+.15*f).lineBetween(x0,y0,x,y);
    g.lineStyle(scale*(.8+.6*f),0xff8067,.72+f*.28).lineBetween(x0,y0,x,y);
    const r=(8+12*(1-f))*scale;
    for(const d of [-1,1])for(const b of [-1,1]){
      g.lineStyle(1.6*scale,0xffb391,.95).strokePoints([
        {x:x+r*d*.43,y:y+r*b},{x:x+r*d,y:y+r*b},{x:x+r*d,y:y+r*b*.43}]);
    }
  }
}
