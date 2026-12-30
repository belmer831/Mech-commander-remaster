import { coverFraction, firstInterceptor, screenFraction } from './combatRules';
import { posAt, type Forecast } from './forecast';
import { lockAt } from './intentOverlay';
import type { Sim, Unit } from './sim';
import type { World } from './world';

type Plan = Pick<World,'sim'|'paused'|'outlook'|'fc'|'fcClock'|'fcSpan'|'fcHold'>;
type Preview = {x:number;y:number;chance:number};

function projected(u:Unit,f:Forecast|undefined,t:number):Unit|undefined {
  if(!u.alive || u.rise || u.jump)return;
  if(!f?.segs.length)return u;
  const p=posAt(f,Math.min(t,f.end));
  if(p.air>1e-6)return;
  return {...u,x:p.x,y:p.y};
}

// Fraction of otherwise exposed shots on the current centerline. Terrain
// resolves first. A second defender can only intercept the remaining band.
export function screening(s:Sim,shooter:Unit,target:Unit,allies:Unit[]) {
  const result=new Map<number,Preview>();
  const range=s.dist(shooter,target);
  if(target.jump || target.rise || !shooter.weapons.some(w=>!w.off && !w.rest &&
      w.kind!=='missile' && range>=w.min && range<=w.range) ||
      !s.lof(shooter,shooter.x,shooter.y,target))return result;
  const terrain=coverFraction[s.coverInfo(target,shooter.x,shooter.y)?.lvl??0];
  let floor=terrain;
  while(floor<1){
    const hit=firstInterceptor(allies,shooter.team,target,shooter.x,shooter.y,target.x,target.y,floor);
    if(!hit)break;
    const u=hit.unit, high=screenFraction(u,target);
    result.set(u.id,{x:u.x,y:u.y,chance:(high-floor)/(1-terrain)});
    floor=high;
  }
  return result;
}

// Do not disclose an unseen attacker or promise an interception in Execute.
// If simultaneous threats have different odds, suppress the ambiguous number.
export function interceptionPlan(view:Plan) {
  const tags=new Map<number,Preview>(),s=view.sim;
  if(!view.paused || s.player.length<2)return tags;
  const clock=Math.min(view.fcClock,view.fcSpan);
  const squad=s.player.map(u=>projected(u,view.fc.find(f=>f.u===u),clock))
    .filter((u):u is Unit=>u!==undefined);
  for(const foe of s.enemies){
    const locked=lockAt(view,foe);
    if(!locked)continue;
    const target=squad.find(u=>u.id===locked.id);
    if(!target)continue;
    for(const [id,info] of screening(s,foe,target,squad)){
      const old=tags.get(id);
      if(old && old.chance!==info.chance)info.chance=0;
      tags.set(id,info);
    }
  }
  return tags;
}
