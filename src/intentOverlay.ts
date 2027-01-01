import { stateOf, type EnemyState } from './enemyAwareness';
import { toScreen } from './iso';
import { bearing, coverAt, drawThreat, rimRadius, sky, threatRed as red, type Threat } from './commandRing';
import { drawLane, fireLane, highlightLane, stopAtCover, type Anchor, type AttackLanes } from './fireLane';
import { forecastOpacity, posAt, rewindProgress } from './forecast';
import { forecastOpponent } from './forecastFire';
import { targetOf } from './intent';
import { firePending, type Unit } from './sim';
import type { World } from './world';

type P={x:number;y:number};
export type CoverGoal={at:P;threat?:Threat;route:boolean};
type Clock=Pick<World,'sim'|'paused'|'outlook'|'fc'|'fcClock'|'fcSpan'|'fcHold'>;
type Field=Clock & Pick<World,'ground'|'alpha'>;

// A stationary volley loops on a short clock. Only its shot pulse repeats.
const steadyLocks=(view:Clock)=>!view.fc.some(f=>f.end>0) && !view.outlook?.shifts.some(s=>s.t>0);

// The label and the tether use the same forecast clock. Never expose a lost contact.
export function awarenessAt(view:Clock,e:Unit):EnemyState|null {
  const forecast=view.paused && view.outlook;
  if (!forecast || rewindProgress(view)) return stateOf(e);
  const clock=Math.min(view.fcClock,view.fcSpan);
  if (clock>forecast.end+1e-8) return null;
  let state:EnemyState|null=stateOf(e);
  for (const change of forecast.awareness) {
    if (change.t>clock+1e-8) break;
    if (change.enemy===e.id) state=change.state;
  }
  return state;
}

// The squad readout and the line always use the same live or projected lock.
export function lockAt(view:Clock, e:Unit) {
  if (!e.alive || !view.sim.playerSees.has(e)) return;
  const forecast=view.paused && view.outlook;
  if (!forecast) return targetOf(view.sim,e);
  if (rewindProgress(view) && !steadyLocks(view)) return;
  const clock=Math.min(view.fcClock,view.fcSpan);
  if (clock>forecast.end+1e-8) return;
  let id=0;
  for (const shift of forecast.shifts) {
    if (shift.t>clock+1e-8) break;
    if (shift.enemy===e.id) id=shift.target;
  }
  return id ? view.sim.units.find(u=>u.id===id) : undefined;
}

function anchor(p:P,radius:number,air=0):Anchor {
  const q=toScreen(p.x,p.y);
  return {x:q.x,y:q.y-air*40,radius};
}

// Only continuous playback earns a transition. A new plan, rewind, scrub,
// change of mode or lost contact establishes a fresh baseline.
type Lock={target:Unit;old?:Unit;age:number};
const duration=.22;
export class Handoffs {
  private locks=new Map<Unit,Lock>();
  private plan?:World['outlook'];
  private clock=0;
  private paused=false;
  begin(view:Field) {
    if (this.paused!==view.paused || this.plan!==view.outlook ||
        (view.paused && (view.fcHold || view.fcClock<this.clock))) this.locks.clear();
    this.plan=view.outlook;
    this.clock=view.fcClock;
    this.paused=view.paused;
  }
  sample(e:Unit,target:Unit|undefined,dt:number) {
    if (!target) { this.locks.delete(e); return; }
    const prev=this.locks.get(e);
    if (!prev || prev.target!==target) {
      const next={target,old:prev?.target,age:0};
      this.locks.set(e,next);
      return next.old ? next : undefined;
    }
    if (prev.old && (prev.age+=dt)<duration) return prev;
    prev.old=undefined;
  }
}

// Only active locks get rings. The ground pass keeps the line and both
// endpoints behind the sprites, including any third unit between the two.
export function drawIntent(view:Field,k:number,handoffs?:Handoffs,dt=0,deferred:readonly Unit[]=[],
                           lanes:AttackLanes=new Map(),goals?:ReadonlyMap<Unit,CoverGoal>) {
  lanes.clear();
  handoffs?.begin(view);
  const alpha=view.paused && !steadyLocks(view) ? forecastOpacity(view) : 1;
  const rendered=(u:Unit)=>({x:u.px+(u.x-u.px)*view.alpha,y:u.py+(u.y-u.py)*view.alpha});
  const cuts=new Map<Unit,Threat>();
  const targets=new Map<Unit,Anchor>();
  const incoming=new Map<Unit,number[]>();
  const locks=new Map<Unit,{target:Unit;from:Anchor;to:Anchor;phase?:number;lane?:ReturnType<typeof fireLane>}>();
  const fading=new Map<Unit,{alpha:number;from:Anchor}>(), flares=new Map<Unit,number>();
  const atTarget=(target:Unit)=>{
    const route=view.paused && view.outlook && view.fc.find(f=>f.u===target);
    const ghost=route ? posAt(route,Math.min(view.fcClock,view.fcSpan,route.end)) : undefined;
    return anchor(ghost??rendered(target),rimRadius(target,k),ghost?.air);
  };
  for (const e of view.sim.enemies) {
    const target=lockAt(view,e);
    const change=handoffs?.sample(e,target,dt);
    if (!target) continue;
    const from=anchor(rendered(e),rimRadius(e,k));
    const to=targets.get(target)??atTarget(target);
    targets.set(target,to);
    const phase=change && change.age/duration;
    if (phase!==undefined && change?.old) {
      if (phase<.55 && change.old.alive) fading.set(change.old,{alpha:1-phase/.55,from});
      const flare=Math.max(0,1-Math.abs(phase-.74)/.26);
      flares.set(target,Math.max(flares.get(target)??0,flare));
    }
    const angles=incoming.get(target)??[];
    angles.push(bearing(to,from));
    incoming.set(target,angles);
    locks.set(e,{target,from,to,phase});
  }
  const mark=(unit:Unit,c:Anchor,angles:number[],opacity:number)=>{
    // A moving forecast ghost owns its own endpoint. Only carve the live
    // selection when the two footprints actually coincide.
    const here=anchor(rendered(unit),c.radius);
    const threat:Threat={angles,alpha:opacity,flare:flares.get(unit)};
    if (Math.hypot(here.x-c.x,2*(here.y-c.y))<=k) {
      cuts.set(unit,threat);
      if (deferred.includes(unit)) {
        const x=Math.floor(unit.x),y=Math.floor(unit.y);
        if (!view.sim.solid(x,y)) threat.sides=view.sim.sides(x,y,view.sim.size(unit));
        return;
      }
    } else if (view.paused && goals?.has(unit)) {
      // Only use terrain at a visible preview when the forecast endpoint
      // actually reaches it. Never borrow the destination's cover en route.
      const goal=goals.get(unit)!, {sim}=view, {x,y}=goal.at;
      const q=toScreen(x,y), tx=Math.floor(x), ty=Math.floor(y);
      if (Math.hypot(c.x-q.x,2*(c.y-q.y))<=k && !sim.solid(tx,ty) &&
          (!sim.shroud || sim.explored[ty*sim.map.w+tx])) {
        const sides=sim.sides(tx,ty,sim.size(unit));
        if(sides.some(Boolean)) {
          threat.sides=sides;
          goal.threat=threat;
          return;
        }
      }
    }
    drawThreat(view.ground,c,c.radius,k,threat);
  };
  // Only split the two directions of the exact same engagement. A third
  // shooter stays centered, even if it shares one of the endpoints.
  for (const actor of view.sim.player) {
    if (!actor.alive || actor.held || actor.rise || actor.shutdown>0 ||
        actor.overloadUntil || actor.fire) continue;
    const ordered=actor.order==='attack' && !actor.auto ? actor.target : undefined;
    const shot=forecastOpponent(view,actor);
    if (actor.holdFire && !(shot && firePending(actor))) continue;
    const enemy=shot ?? ordered ?? actor.aim ?? actor.target;
    if (!enemy?.alive || !view.sim.playerSees.has(enemy)) continue;
    const lock=locks.get(enemy);
    const mutual=lock?.target===actor;
    // Show automatic return fire only when it answers an incoming lock.
    if (ordered!==enemy && !mutual) continue;
    if (!shot && (actor.jump || !actor.weapons.some(w=>!w.rest && view.sim.weaponStatus(actor,w,enemy)==='ok'))) continue;
    const from=targets.get(actor)??atTarget(actor);
    const to=lock?.from??anchor(rendered(enemy),rimRadius(enemy,k));
    const lane=fireLane(from,to,k,mutual);
    if (lane) lanes.set(actor,{enemy,lane});
  }
  for (const [enemy,lock] of locks) {
    const {target,from,to}=lock;
    const reply=lanes.get(target);
    const mutual=reply?.enemy===enemy;
    const lane=fireLane(from,to,k,mutual);
    const outgoing:Threat={angles:[bearing(from,to)],alpha};
    if (mutual && lane) outgoing.split={red:lane.start,blue:reply.lane.end};
    cuts.set(enemy,outgoing);
    drawThreat(view.ground,from,from.radius,k,outgoing);
    lock.lane=lane;
  }
  // Keep the source, fading lock and current lock in their original depth
  // order. Shafts sit over the sectors so each line reaches its own color.
  for (const [old,fade] of fading) if (!targets.has(old)) {
    const to=atTarget(old);
    mark(old,to,[bearing(to,fade.from)],.7*fade.alpha*alpha);
  }
  for (const [unit,target] of targets) mark(unit,target,incoming.get(unit)!,alpha);
  for (const [source,{lane:shaft,phase,target,from,to}] of locks) {
    // The live spotter replaces just the ground shaft, keeping the cover and incoming cues.
    if (source.weapons.some(w=>w.painting?.target===target.id || w.tracking===target.id)) continue;
    if (!shaft) continue;
    const threat=cuts.get(target)??goals?.get(target)?.threat;
    const level=threat?.sides && coverAt(bearing(to,from),threat.sides);
    const lane=level ? stopAtCover(shaft,to,k,level) : shaft;
    if (level && threat) (threat.stops??=[]).push(lane);
    if (!lane.length) continue;
    drawLane(view.ground,lane,k,red,alpha);
    if (phase!==undefined && phase<.8) highlightLane(view.ground,lane,k,phase/.8,0xffebdf,alpha);
  }
  for (const {lane} of lanes.values()) drawLane(view.ground,lane,k,sky,alpha);
  return cuts;
}
