import type { Sim, Unit } from './sim';
import { isBlocked, isHot } from './path';

export const stateNames = {
  unaware: 'Unaware', suspicious: 'Suspicious', alert: 'Alert', engaged: 'Engaged', searching: 'Searching'
} as const;
export type EnemyState = keyof typeof stateNames;
type Point = { x:number; y:number };
type Clue = Point & { time:number; heading:number; id?:number };

// These are simulation seconds. A search outlives the five-second ambush cooldown.
export const SEARCH_SECONDS = 20;
const LISTEN = 3, ALERT = 2, HEARING = 10;
export interface EnemyMind {
  state: EnemyState;
  // Captured once, before leaving the assigned route or guard post.
  post: Point & { facing:number; active:boolean; leg:number };
  sightings: Record<number,Clue>;
  lead?: Clue;
  broadcast?: Clue;
  next: number;
  waitUntil?: number;
}
export const stateOf = (u:Unit):EnemyState => u.awareness?.state ?? 'unaware';
export const onDuty = (u:Unit) => stateOf(u)==='unaware';
const bearing = (a:Point,b:Point) => Math.atan2(b.y-a.y,b.x-a.x);
const along = (p:Point,a:number,d:number) => ({x:p.x+d*Math.cos(a),y:p.y+d*Math.sin(a)});

function mind(u:Unit):EnemyMind {
  if (u.awareness) return u.awareness;
  const post = u.approach ?? u.dest ?? u;
  return u.awareness = {
    state:'unaware', next:0, sightings:{},
    post:{x:post.x,y:post.y,facing:u.torso,active:u.active,leg:u.patrolI}
  };
}
function wake(s:Sim,u:Unit,m:EnemyMind) {
  if (m.state!=='unaware') return;
  m.post.leg = u.patrolI;
  if (!u.active) {
    u.active=true;
    s.events.push({e:'wake',u});
  }
}

// Route-bound units still turn, spot and shoot. A turret scans in place.
const fixed = (u:Unit) => !u.speed || !!u.approach || !!u.fixedRoute;

// A bearing from sound or impact gives neither range nor an actor to lock onto.
function direction(s:Sim,u:Unit,source:Point):Clue {
  const heading=Math.round(bearing(u,source)*4/Math.PI)*Math.PI/4;
  let point:Point=u;
  for (let d=.5; d<=2.5; d+=.5) {
    const p=along(u,heading,d);
    if (isBlocked(s.map,Math.floor(p.x),Math.floor(p.y)) || isHot(s.map,p.x,p.y)) break;
    point=p;
  }
  return {x:point.x,y:point.y,heading,time:s.time};
}
function cue(s:Sim,u:Unit,lead:Clue,state:'suspicious'|'alert') {
  const m=mind(u);
  if (m.state==='engaged' || (state==='suspicious' && m.state!=='unaware')) return;
  wake(s,u,m);
  m.state=state;
  m.lead={...lead};
  m.next=0;
  m.waitUntil=undefined;
  if (!fixed(u) && !u.flee) s.orderMove(u,lead.x,lead.y);
  u.fpId=0;
  u.fp={x:lead.x,y:lead.y};
}
function report(s:Sim,from:Unit,lead:Clue) {
  if (!from.group) return;
  for (const e of s.enemies) {
    if (e===from || !e.alive || e.rise || e.group!==from.group || e.kind==='radar') continue;
    // An ally relays a point in time, never its target reference or another unit's tip.
    const prev=e.awareness?.lead;
    if (e.spotted?.length || (prev && (prev.time>lead.time ||
      (prev.time===lead.time && prev.id!==undefined)))) continue;
    cue(s,e,lead,'alert');
  }
}
export function gunshot(s:Sim,source:Unit) {
  if (s.map.passive) return;
  for (const e of s.enemies) {
    if (!e.alive || e.rise || e.kind==='radar' || e.spotted?.length || !onDuty(e) || s.dist(e,source)>HEARING) continue;
    cue(s,e,direction(s,e,source),'suspicious');
  }
}
export function alarm(s:Sim,u:Unit,source?:Point) {
  if (s.map.passive || u.kind==='radar' || stateOf(u)==='engaged') return;
  const lead=source ? direction(s,u,source) : {x:u.x,y:u.y,heading:u.torso,time:s.time};
  cue(s,u,lead,'alert');
  report(s,u,lead);
}

// Keep last sightings by mech. Only the selected contact drives this unit's pursuit.
export function engageContact(s:Sim,u:Unit,foes:Unit[],target:Unit) {
  const m=mind(u);
  wake(s,u,m);
  if (m.state!=='engaged' && !fixed(u) && !u.flee && u.retreatT<=0) s.orderStop(u);
  m.state='engaged';
  for (const f of foes) {
    const prev=m.sightings[f.id];
    const heading=prev && s.time-prev.time<.2 ?
      (s.dist(prev,f)>.005 ? bearing(prev,f) : prev.heading) : bearing(u,f);
    m.sightings[f.id]={id:f.id,x:f.x,y:f.y,time:s.time,heading};
  }
  const lead=m.lead=m.sightings[target.id], last=m.broadcast;
  if (!last || last.id!==target.id || (s.time-last.time>=2 && s.dist(lead,last)>1.5)) {
    m.broadcast=lead;
    report(s,u,lead);
  }
}

function standDown(s:Sim,u:Unit,m:EnemyMind) {
  m.state='unaware';
  m.lead=m.broadcast=undefined;
  m.sightings={};
  m.next=0;
  m.waitUntil=undefined;
  u.lock=undefined;
  u.active=m.post.active;
  if (!u.approach && !u.fixedRoute) s.orderStop(u);
  u.fp=null;
  u.fpId=0;
  if (u.patrol.length) {
    // patrolI points past the leg interrupted by contact.
    u.patrolI=Math.max(0,m.post.leg-1);
  } else if (!fixed(u)) {
    s.orderMove(u,m.post.x,m.post.y);
  }
}

// Probe different sides of the last observed direction, then check the far exit.
// No current player position participates in choosing a search point.
function probe(s:Sim,u:Unit,m:EnemyMind,lead:Clue) {
  const side=(u.id%2 ? 1 : -1);
  const angles=[side*1.25,-side*1.25,0,side*2.5,-side*2.5];
  while (m.next<angles.length) {
    const angle=lead.heading+angles[m.next++];
    for (const radius of [3.5,2]) {
      const p=along(lead,angle,radius);
      const x=Math.floor(p.x), y=Math.floor(p.y);
      if (isBlocked(s.map,x,y) || isHot(s.map,x,y)) continue;
      const dest={x:x+.5,y:y+.5};
      if (s.dist(u,dest)<1 || s.enemies.some(e=>e!==u && e.alive && s.dist(e.dest??e,dest)<.9)) continue;
      s.orderMove(u,dest.x,dest.y);
      if (u.path.length) return;
    }
  }
}

// Called without any live target. Look toward the clue, then scan past it while moving.
export function investigate(s:Sim,u:Unit) {
  const m=u.awareness;
  if (!m?.lead) return;
  const lead=m.lead, age=s.time-lead.time;
  if (age >= (m.state==='suspicious' ? LISTEN : SEARCH_SECONDS)-1e-8) {
    standDown(s,u,m);
    return;
  }
  if (m.state==='engaged' || (m.state==='alert' && age>=ALERT-1e-8)) {
    m.state='searching';
    m.broadcast=undefined;
    m.next=0;
    m.waitUntil=undefined;
    u.fpId=0;
    if (!fixed(u) && !u.flee) s.orderMove(u,lead.x,lead.y);
  }
  if (!fixed(u) && !u.flee && m.state==='searching' && !u.path.length) {
    m.waitUntil ??= s.time+1.25;
    if (s.time>=m.waitUntil) {
      probe(s,u,m,lead);
      m.waitUntil=u.path.length ? undefined : s.time+1.25;
    }
  }
  const toward = u.path[0] ?? lead;
  const base = s.dist(u,toward)>.35 ? bearing(u,toward) : lead.heading;
  const arc = m.state==='suspicious' ? .45 : u.path.length ? .85 : 1.65;
  const sweep = Math.sin(age*1.8)*(u.id%2 ? 1 : -1)*arc;
  u.fpId=0;
  u.fp=along(u,base+sweep,3);
}
