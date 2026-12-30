import { stateOf, type EnemyState } from './enemyAwareness';
import { toScreen } from './iso';
import { bearing, drawThreat, rimRadius, threatRed as red, type Threat } from './commandRing';
import { forecastOpacity, posAt, rewindProgress } from './forecast';
import { targetOf } from './intent';
import type { Unit } from './sim';
import type { World } from './world';

type P={x:number;y:number};
type Clock=Pick<World,'sim'|'paused'|'outlook'|'fcClock'|'fcSpan'|'fcHold'>;
type Field=Clock & Pick<World,'ground'|'fc'|'alpha'>;
const ink=0x190f17;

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
  if (rewindProgress(view)) return;
  const clock=Math.min(view.fcClock,view.fcSpan);
  if (clock>forecast.end+1e-8) return;
  let id=0;
  for (const shift of forecast.shifts) {
    if (shift.t>clock+1e-8) break;
    if (shift.enemy===e.id) id=shift.target;
  }
  return id ? view.sim.units.find(u=>u.id===id) : undefined;
}

type Anchor=P & { readonly radius:number };
type Pen=Field['ground'];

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

function link(g:Pen,source:Anchor,target:Anchor,k:number,alpha:number,phase?:number) {
  const dx=target.x-source.x, dy=target.y-source.y;
  const distance=Math.hypot(dx,dy);
  if (distance<1e-6) return;
  // Both ellipses have half-height projection. Undo that scale only to
  // measure the two rim intersections along the same screen-space axis.
  const span=Math.hypot(dx,2*dy);
  // When rims touch, let only the shaft extend inside them. Reserve enough
  // space for a forward arrowhead, even with two overlapping footprints.
  const minimum=Math.min(15*k,distance*.5);
  const inset=Math.min(1/span,(1-minimum/distance)/(source.radius+target.radius));
  const p={x:source.x+dx*source.radius*inset,y:source.y+dy*source.radius*inset};
  const q={x:target.x-dx*target.radius*inset,y:target.y-dy*target.radius*inset};
  const x=dx/distance,y=dy/distance;
  const d=distance*(1-(source.radius+target.radius)*inset);
  const head=Math.min(11*k,d*.65);
  const at=(r:number,h:number)=>({x:q.x-x*r-y*h,y:q.y-y*r+x*h});
  const l=at(head,head*.49), r=at(head,-head*.49);
  const left=at(head+k,head*.49+k),right=at(head+k,-head*.49-k);
  g.lineStyle(4.3*k,ink,.9*alpha).lineBetween(p.x,p.y,q.x,q.y);
  g.fillStyle(ink,.94*alpha).fillTriangle(q.x,q.y,left.x,left.y,right.x,right.y);
  g.lineStyle(2.3*k,red,alpha).lineBetween(p.x,p.y,q.x,q.y);
  g.fillStyle(red,alpha).fillTriangle(q.x,q.y,l.x,l.y,r.x,r.y);
  if (phase!==undefined && phase<.8) {
    // Clip the highlight to the same segment as the arrow.
    const travel=phase/.8, size=Math.min(d*.38,24*k);
    const tip=travel*(d+size)+2*k, front=Math.min(d,tip),back=Math.min(d,Math.max(0,tip-size));
    for (const [width,col,a] of [[7,red,.55],[2.6,0xffebdf,1]])
      g.lineStyle(width*k,col,a*alpha).lineBetween(p.x+x*back,p.y+y*back,p.x+x*front,p.y+y*front);
  }
}

// Only active locks get rings. The ground pass keeps the line and both
// endpoints behind the sprites, including any third unit between the two.
export function drawIntent(view:Field,k:number,handoffs?:Handoffs,dt=0,deferred:readonly Unit[]=[]) {
  handoffs?.begin(view);
  const alpha=view.paused ? forecastOpacity(view) : 1;
  const rendered=(u:Unit)=>({x:u.px+(u.x-u.px)*view.alpha,y:u.py+(u.y-u.py)*view.alpha});
  const cuts=new Map<Unit,Threat>();
  const targets=new Map<Unit,Anchor>();
  const incoming=new Map<Unit,number[]>();
  const pairs: [Anchor,Anchor,number|undefined][]=[];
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
    // Source and recipient both get a red sector, even when they also
    // carry a blue attack order or selection at the exact same position.
    const outgoing={angles:[bearing(from,to)],alpha};
    cuts.set(e,outgoing);
    drawThreat(view.ground,from,from.radius,k,outgoing);
    const angles=incoming.get(target)??[];
    angles.push(bearing(to,from));
    incoming.set(target,angles);
    pairs.push([from,to,phase]);
  }
  const mark=(unit:Unit,c:Anchor,angles:number[],opacity:number)=>{
    // A moving forecast ghost owns its own endpoint. Only carve the live
    // selection when the two footprints actually coincide.
    const here=anchor(rendered(unit),c.radius);
    const threat={angles,alpha:opacity,flare:flares.get(unit)};
    if (Math.hypot(here.x-c.x,2*(here.y-c.y))<=k) {
      cuts.set(unit,threat);
      if (deferred.includes(unit)) return; // Shared cover mask keeps walls below these sectors.
    }
    drawThreat(view.ground,c,c.radius,k,threat);
  };
  for (const [old,fade] of fading) if (!targets.has(old)) {
    const to=atTarget(old);
    mark(old,to,[bearing(to,fade.from)],.7*fade.alpha*alpha);
  }
  for (const [unit,target] of targets) mark(unit,target,incoming.get(unit)!,alpha);
  for (const [from,to,phase] of pairs) link(view.ground,from,to,k,alpha,phase);
  return cuts;
}
