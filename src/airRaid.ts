// Air traffic is separate from ground occupancy, pathfinding, and area damage.
// Times are on the same fixed-step clock as movement and reloads.
import type { Sim, Unit, Weapon } from './sim';
import { HW, HH } from './iso';
import { rng } from './map';

type Point = {x:number;y:number};
export type SwitchDrone = Point & {
  id:number; slot:number; group:'switch'; alive:boolean; entered:boolean;
  drops:number; down?:number; fall?:Fall;
};
type Round = Point & {from:Point; start:number; duration:number; drone:number; laser:boolean; hit?:boolean};
type Bomb = Point & {start:number; drone:number; landed:boolean};
export type Wreck=Point & {slot:number; time:number; yaw:number; top:number; sounded?:boolean};
export type Raid = {
  entry:number; exit:number; center:number; start:number; pass:number; warningDuration?:number;
  drones:SwitchDrone[]; wrecks:Wreck[]; bombs:Bomb[]; rounds:Round[]; locks:Record<number,number>;
  ended?:number; warned?:boolean;
};

// The formation flies level. Altitude is in world tiles above the weapon plane.
export const FLIGHT={altitude:3.5, speed:5.5, fall:.5, spacing:2, count:8, width:2.4, returnAfter:24,
  damage:15, radius:1.15} as const;
export function airDistance(from:Point, to:Point & {altitude?:number}){
  return Math.hypot(to.x-from.x,to.y-from.y,to.altitude??FLIGHT.altitude);
}
// The isometric projection compresses the ground by HH/HW. Use the
// complementary vertical scale for the aircraft, shots and camera focus.
export const muzzleLift=44;
export const flightLift=muzzleLift+FLIGHT.altitude*Math.sqrt(2*(HW*HW-HH*HH));
// Sample once per wreck, outside the combat RNG. Saves retain the arc and roll.
const visualRandom=rng(Date.now());
type Fall={duration:number; drag:number; drift:number; roll:number};
export function fallProfile(random=visualRandom):Fall{
  const side=random()<.5?-1:1;
  return {
    duration:.78+.16*random(),drag:.14+.2*random(),
    drift:side*(.38+.72*random()),
    roll:-side*(random()<.3?5.4+1.6*random():1.6+1.8*random())
  };
}
const legacyFall:Fall={duration:.86,drag:.24,drift:.74,roll:2.4};
export function wreckPose(d:SwitchDrone,age:number){
  const {duration,drag,drift,roll}=d.fall??legacyFall;
  const f=Math.min(1,Math.max(0,age/duration)),time=f*duration;
  const phase=(d.down??0)*6+d.slot;
  // Integrate a gradual loss of airspeed. Both lateral and vertical
  // displacement start with zero slope, preserving the launch velocity.
  const x=d.x+FLIGHT.speed*time*(1-.5*drag*f);
  const y=d.y+drift*f*f;
  const height=(flightLift-2*Math.sin(phase))*(1-f*f);
  const yaw=Math.atan2(2*drift*f/duration,FLIGHT.speed*(1-drag*f));
  const bank=.07*Math.sin(phase)+roll*f*(.4+.6*f);
  const pitch=-.05-Math.atan(2*f*f/(1-drag*f));
  return {x,y,height,yaw,bank,pitch};
}
export function wreckDuration(d:SwitchDrone){return (d.fall??legacyFall).duration;}
export function surfaceHeight(s:Sim,p:Point){
  const level=s.hgt(Math.floor(p.x),Math.floor(p.y));
  return level===3?103:level*23;
}
// One terrain contact drives the end of the glide, the blast and the debris.
// The formation keeps its original slots on subsequent passes.
export function landingSite(s:Sim,d:SwitchDrone):Wreck{
  const duration=wreckDuration(d);
  let lo=0,hi=duration;
  for(let i=1;i<=64;i++){
    const age=duration*i/64,p=wreckPose(d,age);
    if(p.height<=surfaceHeight(s,p)){hi=age;break;}
    lo=age;
  }
  for(let i=0;i<10;i++){
    const age=(lo+hi)/2,p=wreckPose(d,age);
    if(p.height>surfaceHeight(s,p))lo=age;else hi=age;
  }
  const p=wreckPose(d,hi);
  return {slot:d.slot,x:p.x,y:p.y,yaw:p.yaw,top:Math.min(p.height,surfaceHeight(s,p)),time:d.down!+hi};
}
const stagger=[0,.37,.62];
// Start the formation up-range so the eight impacts stay on the advertised tiles.
const carry=FLIGHT.speed*FLIGHT.fall;
export function impactX(r:Raid,n:number){return r.entry+2+n*FLIGHT.spacing;}
export function laneBounds(r:Raid){
  return {left:impactX(r,0)-FLIGHT.spacing/2,right:impactX(r,FLIGHT.count-1)+FLIGHT.spacing/2};
}
// Store the landing point and release time, so reload and interpolation use
// exactly the same arc. Height is a fraction above the impact surface.
export function bombPosition(b:Bomb,t:number){
  const f=t>=b.start+FLIGHT.fall ? 1 : Math.max(0,(t-b.start)/FLIGHT.fall);
  return {x:b.x-carry*(1-f),y:b.y,height:1-f*f};
}
export function beginRun(s:Sim,entry:number,exit:number,center:number,delay:number,previous?:Raid):Raid{
  const drones:SwitchDrone[]=[];
  for(const [slot,offset] of [0,-.78,.78].entries()){
    if(previous&&!previous.drones.some(d=>d.slot===slot&&d.alive))continue;
    // Negative IDs stay separate from the simulation's ground actors.
    drones.push({id:-1-slot,slot,group:'switch',x:entry-carry,y:center+offset,alive:true,entered:false,drops:0});
  }
  return {entry,exit,center,pass:(previous?.pass??0)+1,start:s.time+delay,warningDuration:delay,
    drones,wrecks:previous?.wrecks.slice()??[],bombs:[],rounds:[],locks:{}};
}
// Both the HUD and the lane count to the start of the pass in playback seconds.
export function raidCountdown(r:Raid,time:number,rate:number){
  if(r.ended || time>=r.start-1e-8)return 0;
  return Math.ceil((r.start-time)/rate-1e-8);
}
export function inLane(r:Raid,p:Point){
  const {left,right}=laneBounds(r);
  return Math.abs(p.y-r.center)<FLIGHT.width/2 && p.x>=left && p.x<=right;
}
export function flying(r:Raid,d:SwitchDrone){
  return d.alive && d.entered && d.x<r.exit;
}
export function releaseTime(r:Raid,d:SwitchDrone,n:number){
  return r.start+stagger[d.slot]+(impactX(r,n)-r.entry)/FLIGHT.speed;
}
// Flyover warnings stay visible. Acquiring an aircraft requires a friendly
// sensor facing it and range accounts for altitude above the firing plane.
export function airSpotted(s:Sim,d:SwitchDrone){
  return s.player.some(u=>u.alive && airDistance(u,d)<=s.sight(u) && s.sensorArc(u,d.x,d.y));
}
export function airContact(s:Sim){
  const r=s.raid;
  return r&&!r.ended ? r.drones.find(d=>flying(r,d)&&airSpotted(s,d)) : undefined;
}
export function canIntercept(u:Unit){
  return u.weapons.some(w=>w.kind!=='missile'&&!w.off&&!w.rest);
}
export function intercept(s:Sim,u:Unit){
  const r=s.raid!;
  if(r.ended||u.held||!canIntercept(u))return;
  const ordered=r.locks[u.id];
  let target:SwitchDrone|undefined,nearest=Infinity;
  for(const d of r.drones){
    if(!flying(r,d) || !airSpotted(s,d)){
      if (d.id===ordered) delete r.locks[u.id];
      continue;
    }
    const dist=airDistance(u,d);
    if(d.id===ordered)return d;
    if(u.lock||dist>=nearest||dist>s.sight(u))continue;
    nearest=dist;target=d;
  }
  return target;
}
function clearLock(r:Raid,id:number){
  for(const unit of Object.keys(r.locks))if(r.locks[+unit]===id)delete r.locks[+unit];
}
function down(s:Sim,d:SwitchDrone){
  d.alive=false;d.down=s.time;
  d.fall=fallProfile();
  s.raid!.wrecks.push(landingSite(s,d));
  clearLock(s.raid!,d.id);
  s.hits.player++;
  s.losses.push({s:s.time,name:'D7 Switch',team:'enemy'});
  s.events.push({e:'air',cue:'down',x:d.x});
}
export function shootAir(s:Sim,u:Unit,w:Weapon,d:SwitchDrone){
  if(!flying(s.raid!,d)||w.kind==='missile')return;
  const laser=w.kind==='energy',dist=airDistance(u,d);
  // Only anti-air shells lead. Preserve normal terrain fire and its scatter.
  const scatter=()=> (Math.random()-.5)*.55*dist/w.range;
  const x=laser?d.x:d.x+FLIGHT.speed*.87*dist/15+scatter();
  const y=laser?d.y:d.y+scatter();
  const round:Round={from:{x:u.x,y:u.y},x,y,drone:d.id,start:s.time,laser,duration:laser?0:airDistance(u,{x,y})/15};
  s.shots.player++;
  s.events.push({e:'intercept',u,w});
  if(laser){
    round.hit=Math.random()<.9;
    if(round.hit)down(s,d);
    else round.y+=.78;
  }
  s.raid!.rounds.push(round);
}

export function advanceRaid(s:Sim){
  const r=s.raid!;
  if(s.result||r.ended)return;
  const t=s.time;
  if(!r.warned){s.events.push({e:'air',cue:'warning',x:r.entry});r.warned=true;}
  for(const site of r.wrecks)if(!site.sounded && t>=site.time){
    site.sounded=true;
    s.events.push({e:'air',cue:'crash',x:site.x});
  }
  for(const d of r.drones){
    if(!d.alive||d.x>=r.exit)continue;
    const age=t-r.start-stagger[d.slot];
    d.entered=age>=0;
    d.x=r.entry-carry+age*FLIGHT.speed;
    if(d.x>=r.exit)clearLock(r,d.id);
  }
  for(const a of r.rounds){
    if(a.hit!==undefined||t+1e-8<a.start+a.duration)continue;
    // At arrival the shell and the formation are on the same flight plane.
    const target=r.drones.find(d=>d.id===a.drone&&flying(r,d)&&s.dist(a,d)<=.5);
    a.hit=!!target;
    if(target)down(s,target);
  }
  r.rounds=r.rounds.filter(a=>t-a.start<a.duration+.18);
  for(const d of r.drones){
    if(!flying(r,d)||d.drops>=FLIGHT.count)continue;
    const start=releaseTime(r,d,d.drops);
    if(t<start)continue;
    r.bombs.push({drone:d.id,x:impactX(r,d.drops),y:d.y,start,landed:false});
    d.drops++;
  }
  // A destroyed drone stops releasing bombs. Those already falling still land.
  for(const b of r.bombs){
    if(b.landed||t<b.start+FLIGHT.fall)continue;
    b.landed=true;
    s.events.push({e:'air',cue:'impact',x:b.x});
    s.shots.enemy++;
    let hit=false;
    for(const u of s.player){
      if(!u.alive||u.jump||!inLane(r,u)||s.dist(u,b)>FLIGHT.radius)continue;
      hit=true;
      const damage=Math.min(u.hp,FLIGHT.damage);
      s.tally(u,damage,'enemy',undefined,'air');
      s.onHurt?.(u,damage,b.x,b.y,'enemy');
      s.bombDamage(u,damage);
    }
    if(hit)s.hits.enemy++;
  }
  if(r.drones.every(d=>d.alive?d.x>=r.exit:t-d.down!>1.05) &&
     r.bombs.every(b=>b.landed&&t-b.start>FLIGHT.fall+.5)){
    r.ended=t;r.locks={};
  }
}
