import { THREAT } from './combatRules';
import { type Sim, type Unit } from './sim';
import { makeRange, practiceSquad, selectExercise, type Exercise } from './range';
import type { GameMap } from './map';
import { defaultShotStyle, type ShotStyle, type TickMode } from './forecastFire';

export const drills = { maneuver:'Maneuver', ambush:'Rear ambush', rescue:'Draw fire', crossfire:'Crossfire' };
export type Drill=keyof typeof drills;
export function drillFromQuery(query:URLSearchParams,preview:boolean):Drill|undefined {
  if (query.has('training')) return;
  const id=query.get('sim')??(preview?'maneuver':'');
  if (Object.prototype.hasOwnProperty.call(drills,id)) return id as Drill;
}
const comparing=typeof location!=='undefined' && new URLSearchParams(location.search).get('compare')==='1';
export const lab = {
  drill: undefined as Drill | undefined,
  comparing,
  shotStyle:defaultShotStyle as ShotStyle,
  tickMode:'Key' as TickMode,
  cap: THREAT.cap as number,
  select(d:Drill) {
    this.drill=d;
    selectExercise(recipe(d));
  },
};
export function recipe(d:Drill):Exercise {
  return {course:'range',targets:d==='crossfire'?['Warlord','Raider']:['Warlord'],trial:true,live:true,fog:true};
}
// The routes need these two chassis in this order. Use the same detached
// refits as the range, borrowing stock mechs for any missing squad slots.
export function drillSquad(d:Drill) {
  const config=recipe(d), owned=practiceSquad({...config,trial:false});
  const stock=practiceSquad(config);
  return (['Kestrel','Bastion'] as const).map(cls=>owned.find(m=>m.chassis===cls)??stock.find(m=>m.chassis===cls)!);
}
export function drillMap(d:Drill):GameMap {
  const map=makeRange(recipe(d));
  map.awareness=d;
  map.lockOn=false;
  map.practiceCamp=undefined;
  // Leave the center clear for the first exchange, with two lanes for breaking contact.
  for (const w of map.walls) map.blocked[w.y*map.w+w.x]=map.height[w.y*map.w+w.x]=0;
  map.walls=[];
  for (const [x,y,h] of [[23,26,2],[23,27,2],[23,28,2],[32,28,2],[32,29,2],[32,30,2],
    [29,23,1],[30,23,1],[26,33,1],[27,33,1]] as const) {
    if (d==='maneuver' && x===32) continue; // Open the right flank for Kestrel.
    map.walls.push({x,y,h});
    map.blocked[y*map.w+x]=1; map.height[y*map.w+x]=h;
  }
  Object.assign(map.spawns[0],{x:28.5,y:28.5});
  if (map.spawns[1]) Object.assign(map.spawns[1],{x:25.5,y:28.5});
  Object.assign(map.sites[0],{x:28.5,y:28.5});
  map.playerStart={x:30.5,y:32.5};
  return map;
}
export function deploy(s:Sim,d:Drill) {
  const [k,b]=s.player, [e,r]=s.enemies;
  const place=(u:Unit,x:number,y:number,t:Unit,delay:number)=>{
    u.x=u.px=x; u.y=u.py=y;
    u.face=u.pface=u.torso=u.ptorso=Math.atan2(t.y-y,t.x-x);
    u.weapons.forEach((w,i)=>{w.t=delay+i*.15; w.rate=1;});
  };
  s.pressureCap=lab.cap;
  // The terrain is mapped. Actual contacts still need a spotter.
  s.explored.fill(1);
  if (d==='rescue') {
    place(k,29.5,32.5,e,.65);
    place(b,32.5,31.5,e,.15);
    k.holdFire=true;
    for (const part of Object.values(k.parts!)) part.hp*=.75;
    k.hp*=.75;
  } else if (d==='maneuver') {
    place(k,27.5,24.5,e,.65);
    place(b,27.5,31.5,e,1.6);
  } else {
    place(k,26.5,24.5,e,.65);
    place(b,30.5,32.5,e,1.6);
  }
  place(e,e.x,e.y,d==='rescue'?k:b,1.1);
  if (r) place(r,r.x,r.y,k,1.2);
  s.updateVision();
  for (const foe of s.enemies) s.enemyAI(foe,s.player.filter(p=>s.hasContact(foe,p)));
  if (d==='maneuver') {
    // Normal, editable opening orders. The solver determines all lock changes.
    s.orderMove(k,32.5,29.5);
    s.orderMove(b,31.5,33.5);
  }
}
