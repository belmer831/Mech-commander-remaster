// Player intelligence only. Never feed these snapshots into AI, target acquisition
// or path costs. Sim.known and Unit.contact have their own combat lifetimes.
import type { Building, GameMap } from './map';
import type { Kind, Sim, Unit } from './sim';
import { toScreen } from './iso';

export const OUTLINE_SECONDS = 3;
export type Sighting = {
  x:number; y:number; t:number; name:string; kind:Kind;
  lostAt?:number; obscured?:boolean;
};
export const hasShroud = (map:GameMap) => !map.guidedTerrain && !map.reveal;

export function footprint(s:Sim,b:Building) {
  let state=0;
  for(let y=b.y;y<b.y+b.d;y++) for(let x=b.x;x<b.x+b.w;x++) {
    const i=y*s.map.w+x;
    if(s.vis[i])return 2;
    if(s.explored[i])state=1;
  }
  return state;
}

export function observeBuildings(s:Sim) {
  s.map.buildings.forEach((b,i)=>{
    if(footprint(s,b)===2) s.observedHP[i]=b.hp;
  });
}

export function updateReports(s:Sim,players:Unit[],enemies:Unit[]) {
  for(const e of enemies) {
    if(e.alive && !e.rise && s.playerSees.has(e)) {
      const old=s.lastSeen.get(e.id);
      if(old && old.lostAt===undefined) {
        old.x=e.x; old.y=e.y; old.t=s.time;
      } else s.lastSeen.set(e.id,{x:e.x,y:e.y,t:s.time,name:e.name,kind:e.kind});
      continue;
    }
    const last=s.lastSeen.get(e.id);
    if(!last)continue;
    // A blind kill must not confirm a hit behind a building.
    if(!e.alive && (e.gone || players.some(u=>s.observes(u,e)))) {
      s.lastSeen.delete(e.id); continue;
    }
    last.lostAt??=s.time;
    // Use the actual remembered point. The tiled mask updates less often
    // and can still contain the previous contact for several ticks.
    if(!players.some(u=>s.observes(u,last))) last.obscured=true;
    else if(last.obscured || s.time-last.lostAt>=OUTLINE_SECONDS)
      s.lastSeen.delete(e.id);
  }
}

export function outlineAt(last:Sighting,time:number) {
  return last.lostAt!==undefined && time-last.lostAt<OUTLINE_SECONDS;
}

// A marker is a ground order shortcut, never a unit or a new selection mode.
// Coordinates are world pixels. Labels have no hit box.
export function pinDistance(at:{x:number;y:number},point:{x:number;y:number},zoom:number) {
  const p=toScreen(at.x,at.y), dx=(point.x-p.x)*zoom,dy=(point.y-p.y)*zoom;
  return Math.min(Math.hypot(dx,dy+21),Math.hypot(dx,dy));
}

export function reportAt(reports:Map<number,Sighting>,point:{x:number;y:number},zoom:number) {
  let nearest:Sighting|undefined, best=Infinity;
  for(const last of reports.values()) {
    if(last.lostAt===undefined)continue;
    const d=pinDistance(last,point,zoom);
    if(d<=14 && d<best){best=d;nearest=last;}
  }
  return nearest;
}
