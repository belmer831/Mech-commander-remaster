import { posAt, rewindProgress } from './forecast';
import { highlightLane, type AttackLanes } from './fireLane';
import { guideOutline, guideWidth } from './commandRing';
import { toScreen } from './iso';
import { slope, threatRadius } from './ground';
import type { Outlook, Salvo } from './intent';
import type { World } from './world';
import { firePending, type Unit } from './sim';

type Point={x:number;y:number};
type Field=Pick<World,'ground'|'fc'|'fcClock'|'fcSpan'|'fcHold'|'paused'|'sim'|'outlook'|'alpha'>;
const cyan=0x74edff, ink=0x09242c;
// Measured on the plan clock. These durations never feed back into combat.
const diamond={travel:.21,release:.06}, comparison={travel:.29,release:.09};

// A route can bring a mech into firing range partway through a forecast.
// Pair that shot with its current opponent even if the live unit is far away.
export function forecastOpponent(w:Field,actor:Unit) {
  if (!w.paused || !w.outlook || !w.fcSpan || rewindProgress(w)) return;
  let id:number|null|undefined;
  for (const shot of w.outlook.salvos) {
    const age=w.fcClock-shot.t;
    if (age<-1e-8) break;
    if (shot.actor===actor.id && age<diamond.travel+diamond.release-1e-8) id=shot.target;
  }
  return id==null ? undefined : w.sim.enemies.find(e=>e.id===id);
}

export const shotStyles={A:'Chevrons',B:'Ladder',C:'Diamond',D:'Wedge'} as const;
export type ShotStyle=keyof typeof shotStyles;
export const defaultShotStyle:ShotStyle='C';
export const tickModes=['Key','All','Off'] as const;
export type TickMode=typeof tickModes[number];

// Rendering and hit testing use the same set. The battlefield always
// plays the complete list of salvos, independently of the timeline.
export function shotTicks(outlook:Outlook|undefined,actor:number,mode:TickMode) {
  const ticks:Salvo[]=[];
  if (!outlook || mode==='Off') return ticks;
  let last:Salvo|undefined;
  for (const s of outlook.salvos) {
    if (s.actor!==actor) continue;
    if (mode==='All' || !last || last.target!==s.target || s.t-last.t>=3-1e-8 ||
        (s.target===null && (last.to.x!==s.to.x || last.to.y!==s.to.y)) ||
        outlook.openings.some(o=>o.actor===actor && !o.held && o.t===s.t)) ticks.push(s);
    last=s;
  }
  return ticks;
}

// Every study uses the same two footprints, clock and floor projection.
function trace(g:Field['ground'],from:Point,to:Point,startRadius:number,endRadius:number,k:number,phase:number,alpha:number,style:ShotStyle) {
  const dx=to.x-from.x,dy=(to.y-from.y)/slope, span=Math.hypot(dx,dy);
  if (span<.001) return;
  const ux=dx/span,uy=dy/span;
  const at=(d:number,side:number)=>({
    x:from.x+ux*d-uy*side,
    y:from.y+(uy*d+ux*side)*slope,
  });
  const start=Math.min(startRadius,span*.25), end=span-Math.min(endRadius,span*.32);
  const length=end-start, size=Math.min(k,length/21);
  const line=(a:Point,b:Point)=>g.lineBetween(a.x,a.y,b.x,b.y);
  const count=Math.max(1,Math.min(48,Math.round(length/(13*k))));
  const step=length/count;
  if (style==='B') {
    // The marks stay put. A wave of brighter rungs passes along the lane,
    // split down the middle to preserve a red threat in the opposite direction.
    const n=Math.max(3,Math.min(48,Math.round(length/(10*k))));
    const head=phase*(n-1);
    for (let i=0;i<n;i++) {
      const d=start+length*(i+.5)/n;
      const power=Math.max(0,1-Math.abs(i-head)/(i>head?1.1:3.1));
      const width=(1.65+1.5*power)*size;
      const reach=(7.5+5*power)*size;
      for (const sign of [-1,1]) {
        const a=at(d,sign*2.8*size),b=at(d,sign*reach);
        g.lineStyle(width+1.5*size,ink,.78*alpha);
        line(a,b);
        g.lineStyle(width,cyan,(.60+.40*power)*alpha);
        line(a,b);
      }
    }
    return;
  }
  if (style==='C') {
    // A single open cursor slides on a hairline made of short dashes.
    for (const [width,color,opacity] of [[guideOutline,ink,.7],[guideWidth,cyan,.8]]) {
      g.lineStyle(width*size,color,alpha*opacity);
      for (let i=0;i<count;i++) {
        const d=start+i*step;
        line(at(d,0),at(d+step*.48,0));
      }
    }
    const mid=start+9*size+(length-18*size)*phase;
    for (const [width,color] of [[4.4,ink],[2.1,cyan]]) {
      g.lineStyle(width*size,color,alpha);
      for (const sign of [-1,1]) {
        const side=at(mid-2*size,sign*7*size);
        line(at(mid-9*size,0),side);
        line(side,at(mid+9*size,0));
      }
    }
    return;
  }
  if (style==='D') {
    // Two strokes converge at the target. The brightest section advances
    // along each edge without a separate moving object.
    const edge=(t:number,sign:number)=>at(start+length*t,sign*(13-11*t)*size);
    for (const [width,color] of [[3.3,ink],[1.55,cyan]]) {
      for (const sign of [-1,1]) {
        g.lineStyle(width*size,color,.48*alpha);
        line(edge(0,sign),edge(1,sign));
        const tip=.22+.78*phase;
        g.lineStyle((width+1)*size,color,alpha);
        line(edge(tip-.22,sign),edge(tip,sign));
      }
    }
    return;
  }
  // A is the original double chevron and dashed rails.
  g.lineStyle(1.2*k,cyan,.78*alpha);
  for (const sign of [-1,1]) {
    const edge=sign*5*size;
    for (let i=0;i<count;i++) {
      const d=start+i*step;
      line(at(d,edge),at(d+step*.45,edge));
    }
    line(at(end,edge),at(end,sign*10*size));
  }

  // Hollow direction marks, identical for all weapons. Nothing launches
  // from a barrel, arcs above the floor, or flashes on the target.
  const front=start+14*size+(length-14*size)*phase;
  for (const [width,color] of [[3.8,ink],[1.9,cyan]]) {
    g.lineStyle(width*size,color,alpha);
    for (const d of [front,front-7*size]) {
      const tip=at(d,0);
      for (const side of [-7,7]) line(at(d-7*size,side*size),tip);
    }
  }
}

export function drawForecastFire(w:Field,k:number,style:ShotStyle=defaultShotStyle,lanes?:AttackLanes) {
  if (!w.paused || !w.outlook || rewindProgress(w)) return;
  const {salvos}=w.outlook;
  const {travel,release}=style==='C' ? diamond : comparison;
  for (let i=0;i<salvos.length;i++) {
    const shot=salvos[i];
    const age=w.fcClock-shot.t;
    if (age<-1e-8) break;
    if (age>=travel+release-1e-8) continue;
    // Don't leave two overlapping traces when a moving unit fires again.
    let superseded=false;
    for (let j=i+1;j<salvos.length && salvos[j].t<=w.fcClock+1e-8;j++) {
      if (salvos[j].actor===shot.actor && salvos[j].target===shot.target) {
        superseded=true;
        break;
      }
    }
    if (superseded) continue;
    const actor=w.sim.player.find(u=>u.id===shot.actor);
    if (!actor?.alive || (actor.holdFire && !firePending(actor))) continue;
    const enemy=shot.target===null ? undefined : w.sim.enemies.find(u=>u.id===shot.target);
    if (shot.target!==null && (!enemy?.alive || !w.sim.playerSees.has(enemy))) continue;
    const phase=Math.max(0,Math.min(1,age/travel));
    const alpha=Math.min(1,(travel+release-age)/release);
    const shotLane=lanes?.get(actor);
    if (style===defaultShotStyle && shotLane && shotLane.enemy===enemy) {
      highlightLane(w.ground,shotLane.lane,k,phase,0xe0faff,alpha);
      continue;
    }
    const route=w.fc.find(f=>f.u===actor);
    // Use the launch-time footprint even if the marker has since moved or
    // is jumping. Aim at the visible contact's feet, never its future tile.
    const source=route && posAt(route,Math.min(shot.t,route.end));
    const foot=(u:Unit)=>toScreen(u.px+(u.x-u.px)*w.alpha,u.py+(u.y-u.py)*w.alpha);
    const from=source?toScreen(source.x,source.y):foot(actor);
    const to=enemy?foot(enemy):toScreen(shot.to.x,shot.to.y);
    trace(w.ground,from,to,route?8*k:threatRadius(actor,k),enemy?threatRadius(enemy,k):0,k,phase,alpha,style);
  }
}

export function pulseOrigins(g:Field['ground'],units:Unit[],clock:number,k:number) {
  const t=clock/.16;
  if (t>=1) return;
  for (const u of units) if (u.alive) {
    const p=toScreen(u.x,u.y),r=(8+18*t)*k;
    g.lineStyle(2*k,0xffb451,.9*(1-t)).strokeEllipse(p.x,p.y,2*r,r,32);
  }
}
