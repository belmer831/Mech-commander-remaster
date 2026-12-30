import type {Sim,Unit,Weapon} from './sim';
import {engageContact,investigate} from './enemyAwareness';
import {angDiff,HW,HH} from './iso';
import {airDistance,canIntercept,muzzleLift} from './airRaid';

// Both the field renderer and simulation sample this timeline in simulation seconds.
export const ROOST = {hp:315, detect:11, lower:.46, open:1.7, lift:2, clear:3.35, close:4.1, seal:5.6,
  interval:11, capacity:2} as const;
export const H3 = {hp:24, altitude:1.65, speed:3.25, reach:5.6, orbit:3.55, strafe:3.85, dash:5.65, damage:3, reload:2.35} as const;
export const hoverLift=muzzleLift+H3.altitude*Math.sqrt(2*(HW*HW-HH*HH));
const phase=(time:number,start:number,end:number)=>{
  const f=Math.max(0,Math.min(1,(time-start)/(end-start)));
  return f*f*(3-2*f);
};
export function doorPose(t:number){
  return {
    drop:phase(t,0,ROOST.lower)-phase(t,5.2,ROOST.seal),
    slide:phase(t,.55,ROOST.open)-phase(t,ROOST.close,5.15),
    lift:phase(t,ROOST.lift,ROOST.clear),
  };
}

type XY={x:number;y:number};
export type Hummingbird=XY & {
  id:number; home:number; group:'h3'; altitude:number; entered:boolean; alive:boolean;
  vx:number;vy:number; yaw:number; hp:number; born:number; next:number; burst:number;
  focus?:number; hand?:number; bank?:number;
  down?:number; flash?:number;
};
type Round=XY & {from:XY;start:number;duration:number;target:number;damage:number;laser:boolean;hit?:boolean};
export type Wing={drones:Hummingbird[]; rounds:Round[]; locks:Record<number,number>; serial:number};
export const newWing=():Wing=>({drones:[],rounds:[],locks:{},serial:0});

function clear(s:Sim,a:XY,b:XY) {
  return s.los(a.x,a.y,b.x,b.y,3) && !s.smokes.some(m=>s.dist(m,b)<m.r && s.dist(m,a)>m.r);
}
export function visibleH3(s:Sim,d:Hummingbird){
  return s.player.some(u=>u.alive&&!u.rise&&s.sensorArc(u,d.x,d.y)&&airDistance(u,d)<=s.sight(u)&&clear(s,u,d));
}
export function lockH3(s:Sim,u:Unit){
  const wing=s.wing!;
  if(u.held||!canIntercept(u))return;
  let nearest:Hummingbird|undefined,best=Infinity;
  for(const d of wing.drones){
    if(!d.alive || !visibleH3(s,d))continue;
    if(wing.locks[u.id]===d.id)return d;
    const dist=airDistance(u,d);
    if(!u.lock && dist<best && u.weapons.some(w=>w.kind!=='missile' && s.weaponStatus(u,w,d)==='ok')){
      nearest=d;best=dist;
    }
  }
  return nearest;
}
export function shootH3(s:Sim,u:Unit,w:Weapon,d:Hummingbird){
  if(!d.alive||w.kind==='missile')return;
  const laser=w.kind==='energy', lead=laser?0:airDistance(u,d)/15;
  const scatter=()=>laser?0:(Math.random()-.5)*.55;
  const x=d.x+d.vx*lead+scatter(), y=d.y+d.vy*lead+scatter();
  const a:Round={from:{x:u.x,y:u.y},x,y,target:d.id,start:s.time,
    duration:laser?0:airDistance(u,{x,y,altitude:H3.altitude})/15,damage:w.dmg,laser};
  s.events.push({e:'intercept',u,w});
  s.shots.player++;
  s.wing!.rounds.push(a);
  if(laser)impact(s,a);
}
function impact(s:Sim,a:Round){
  const wing=s.wing!;
  if(a.target<0){
    const d=wing.drones.find(d=>d.id===a.target && d.alive);
    a.hit=!!d && s.dist(a,d)<=.5;
    if(!d || !a.hit)return;
    s.hits.player++;d.hp=Math.max(0,d.hp-a.damage);d.flash=s.time;
    if(d.hp)return;
    d.alive=false;d.down=s.time;
    s.losses.push({s:s.time,name:'H3 Hummingbird',team:'enemy'});
    s.events.push({e:'air',cue:'down',x:d.x});
  }else{
    const u=s.player.find(u=>u.alive && u.id===a.target && !u.jump);
    a.hit=!!u && s.dist(a,u)<=u.radius && clear(s,a.from,u);
    if(!u||!a.hit)return;
    s.hits.enemy++;
    s.tally(u,a.damage,'enemy',undefined,'gunship');
    s.onHurt?.(u,a.damage,a.from.x,a.from.y,'enemy');
    s.damage(u,a.damage);
  }
}
export function dispatchH3(s:Sim,base:Unit){
  const wing=s.wing!,t=s.time;
  if(!base.alive||base.overloadUntil||s.map.passive)return;
  const contacts=s.player.filter(u=>u.alive && !u.rise && s.hasContact(base,u));
  base.target=contacts[0]??null;
  if(base.target)engageContact(s,base,contacts,base.target);
  else if(base.awareness)investigate(s,base);
  if(base.launchAt!==undefined){
    if(t-base.launchAt<ROOST.clear)return;
    const n=++wing.serial;
    wing.drones.push({id:-100-n,home:base.id,x:base.x,y:base.y,yaw:Math.PI/4,
      group:'h3',entered:true,alive:true,hp:H3.hp,altitude:H3.altitude,vx:0,vy:0,
      born:t,next:t+.35,burst:0});
    base.launchAt=undefined;
    base.reloadAt=t+ROOST.interval-ROOST.clear;
    return;
  }
  if(t<(base.reloadAt??0)||wing.drones.filter(d=>d.home===base.id && d.alive).length>=ROOST.capacity)return;
  if(!contacts.length)return;
  base.launchAt=t;
  s.events.push({e:'roost',u:base});
}
function overMap(s:Sim,x:number,y:number){
  return x>=0 && y>=0 && x<s.map.w && y<s.map.h &&
    (!s.map.island || !!s.map.island[Math.floor(y)*s.map.w+Math.floor(x)]);
}
function fly(s:Sim,d:Hummingbird,dt:number){
  const home=s.enemies.find(e=>e.id===d.home)!;
  const contacts=s.player.filter(u=>u.alive&&!u.rise&&s.dist(d,u)<12&&clear(s,d,u));
  // Keep one center of rotation even when the arc takes us past another mech.
  const target=contacts.find(u=>u.id===d.focus) ?? contacts.sort((a,b)=>s.dist(d,a)-s.dist(d,b))[0];
  d.focus=target?.id;
  const at=target??home, dist=s.dist(at,d);
  const bearing=dist>.01?Math.atan2(at.y-d.y,at.x-d.x):d.yaw;
  const nx=Math.cos(bearing),ny=Math.sin(bearing);
  // Start the turn on approach. Open the radius and accelerate after the second
  // pair of shots, then cut back inside for the next firing pass.
  const reload=target && !d.burst ? H3.reload-(d.next-s.time) : -1;
  const dodge=phase(reload,0,.38)*(1-phase(reload,.65,1.55));
  const arc=target?1-phase(dist,5.5,8.1):0;
  const speed=arc*(H3.strafe+(H3.dash-H3.strafe)*dodge);
  const radius=target?H3.orbit+1.15*dodge+(d.id%2?0:.42):0;
  const approach=Math.max(-H3.speed,Math.min(H3.speed,(dist-radius)*2.6));
  d.hand??=d.id%2?1:-1;
  // At an island edge bank back across the target, never hover against a boundary.
  const open=(hand:number)=>overMap(s,d.x+(nx*approach-ny*hand*speed)*.36,
    d.y+(ny*approach+nx*hand*speed)*.36);
  if(speed && !open(d.hand) && open(-d.hand))d.hand*=-1;
  const ease=1-Math.exp(-dt*7);
  d.vx+=(nx*approach-ny*speed*d.hand-d.vx)*ease;
  d.vy+=(ny*approach+nx*speed*d.hand-d.vy)*ease;
  const x=d.x+d.vx*dt,y=d.y+d.vy*dt;
  if(overMap(s,x,y)){d.x=x;d.y=y}
  else if(overMap(s,x,d.y)){d.x=x;d.vy=0}
  else if(overMap(s,d.x,y)){d.y=y;d.vx=0}
  else {d.vx=d.vy=0}
  const lateral=nx*d.vy-ny*d.vx;
  d.bank=(d.bank??0)+(lateral*.085-(d.bank??0))*ease;
  if(!target)return;
  const aim=Math.atan2(target.y-d.y,target.x-d.x),dx=Math.cos(aim),dy=Math.sin(aim);
  d.yaw+=Math.max(-dt*4,Math.min(dt*4,angDiff(d.yaw,aim)));
  if(s.time<d.next||airDistance(target,d)>H3.reach||Math.abs(angDiff(d.yaw,aim))>.15 || !clear(s,d,target))return;
  for(const side of [-1,1]){
    const from={x:d.x+dx*.44-dy*.08*side,y:d.y+dy*.44+dx*.08*side};
    s.wing!.rounds.push({from,x:target.x+side*.1,y:target.y-side*.1,start:s.time,duration:airDistance(target,d)/14,
      target:target.id,damage:H3.damage,laser:false});
    s.shots.enemy++;
  }
  s.events.push({e:'strafe',x:d.x,y:d.y});
  d.burst=(d.burst+1)%2;
  d.next=s.time+(d.burst ? .19:H3.reload);
}
export function advanceWing(s:Sim,dt:number){
  if(s.result)return;
  const wing=s.wing!;
  for(const d of wing.drones)if(d.alive && d.born<s.time)fly(s,d,dt);
  for(const a of wing.rounds)if(a.hit===undefined&&s.time>=a.start+a.duration)impact(s,a);
  wing.rounds=wing.rounds.filter(a=>s.time-a.start<a.duration+.17);
  wing.drones=wing.drones.filter(d=>d.alive||s.time-d.down!<1.25);
  for(const id of Object.keys(wing.locks)){
    if(!wing.drones.some(d=>d.id===wing.locks[+id]&&d.alive&&visibleH3(s,d)))delete wing.locks[+id];
  }
}
