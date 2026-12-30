import {engageContact,investigate} from './enemyAwareness';
import type {GameMap} from './map';
import type {Sim, Unit} from './sim';

// Local coordinates are shared by the training roster, paths and field art.
// At the battle camera's bearing (x - y) is horizontal, (x + y) is depth.
export const yard=(x:number,y:number)=>({x:x+10,y:y+14});
export const pad=[30.5,30.5] as const;
export const dispatch=[7.5,23.5] as const;
export const freight=[31.5,6.5] as const;
export const sentry=[21.5,16.5] as const;
export const bays = {
  A:[[26,17],[26,18],[26,19],[26,20],[26,21]],
  B:[[25,10],[26,10],[27,10],[28,10],[29,10],[30,10],[31,10],[32,10]],
} as const;
export const caches=[{...yard(32.5,10.5),v:10},{...yard(25.5,10.5),v:20}];

export function panels(m:GameMap,site:'A'|'B',open:boolean){
  for(const [x,y] of bays[site]){
    const p=yard(x,y), i=p.y*m.w+p.x;
    m.blocked[i]=open?0:1;
    m.height[i]=open?0:3;
  }
}

// Called only on a hold's completion edge. Opening the garage never banks its contents.
export function trip(s:Sim,id:string){
  if(id!=='A' && id!=='B')return;
  panels(s.map,id,true);
  if(id==='B'){
    // The garage control reports its inventory. Remember its floor without
    // identifying units or granting a shot through the surrounding fog.
    for(const c of caches){
      s.crates.push({...c,id:s.nid++});
      s.explored[Math.floor(c.y)*s.map.w+Math.floor(c.x)]=1;
    }
    for(const [x,y] of bays.B){
      const p=yard(x,y);
      s.explored[p.y*s.map.w+p.x]=1;
    }
  }else{
    for(const gun of s.enemies)if(gun.lance && gun.alive){
      release(gun);
      gun.offline=true; gun.alive=false; gun.active=false;
      s.pips.delete(gun.id);s.lastSeen.delete(gun.id);s.known.delete(gun.id);
    }
  }
  s.updateVision();
}

export const LANCE={range:7.5, lock:1.5, interval:.25, pulses:4, damage:15, cool:3} as const;
export interface LanceState { lock?:{id:number;start:number;hits:number} }

// An illuminated target must stay in the gun's own line of fire. Squad contacts,
// old sightings and satellite pips can never charge this weapon.
export function advanceLance(s:Sim,gun:Unit,dt:number){
  const state=gun.lance!, w=gun.weapons[0];
  w.t=Math.max(0,w.t-dt);
  const valid=(u:Unit)=>u.alive && !u.jump && s.observes(gun,u) && s.lof(gun,gun.x,gun.y,u);
  const visible=s.player.filter(valid);
  const t=gun.target && visible.includes(gun.target) ? gun.target :
    visible.sort((a,b)=>s.dist(gun,a)-s.dist(gun,b))[0];
  if(t)engageContact(s,gun,visible,t);
  else investigate(s,gun);
  if(!t || w.t>1e-8 || w.off || (state.lock?.hits && state.lock.id!==t.id)){
    release(gun);
    return;
  }
  gun.target=gun.aim=t;
  if(!state.lock || state.lock.id!==t.id){
    state.lock={id:t.id,start:s.tick,hits:0};
    s.engage(gun,t);
  }
  const lock=state.lock;
  if((s.tick-lock.start)*dt < LANCE.lock+lock.hits*LANCE.interval)return;
  const loc=s.rollLoc(),cover=s.coverInfo(t,gun.x,gun.y);
  const blocked=!!cover?.parts.includes(loc);
  const x2=blocked?cover!.x+.5:t.x,y2=blocked?cover!.y+.5:t.y;
  gun.flashUntil=s.time+1;
  s.events.push({e:'fire',u:gun,w,target:t},{e:'beam',armor:!blocked,x1:gun.x,y1:gun.y,x2,y2,hit:!blocked,team:'enemy'});
  s.shots.enemy++;
  if(!blocked){
    s.hits.enemy++;
    s.hurt(t,w.dmg,gun.x,gun.y,gun.team,loc,gun);
    s.struck(t,gun);
  }
  if(++lock.hits===LANCE.pulses || !t.alive)release(gun);
}

// Losing sight before discharge costs only the lock. Once a pulse has
// left the emitter, even an interrupted burst requires the full cooldown.
function release(gun:Unit){
  if(gun.lance!.lock?.hits)gun.weapons[0].t=LANCE.cool;
  gun.lance!.lock=undefined;
  gun.target=gun.aim=null;
  gun.fpId=0;
  gun.fp=null;
}
