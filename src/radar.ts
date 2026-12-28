import type { Unit } from './sim';

export const RELAY = {
  name: 'R1 Relay', hp: 30, radius: 8,
  shellLead: .45, missileLead: .75, maxLead: 2.5,
  spread: .70, beamHit: .97,
} as const;

export const SATELLITE = {name:'Signal post', hp:18, radius:5} as const;
type Point = {x:number; y:number; satelliteOf?:string};
export const station=(s:Point)=>s.satelliteOf ? SATELLITE : RELAY;
export function supplies(hub:Unit, post:Unit) {
  return !!post.satelliteOf && hub.kind==='radar' && !hub.satelliteOf &&
    hub.network===post.satelliteOf && hub.team===post.team;
}
export function powered(units:Unit[], s:Unit) {
  return s.kind==='radar' && s.alive && !s.signalOff &&
    (!s.satelliteOf || units.some(h=>supplies(h,s) && h.alive && !h.signalOff));
}

// The emitter and the firing chassis each own one whole tile. The target
// needn't be inside. Use this exact predicate for the map and the guns.
export function inSignal(source:Point, at:Point) {
  const dx = Math.floor(at.x) - Math.floor(source.x);
  const dy = Math.floor(at.y) - Math.floor(source.y);
  return dx*dx + dy*dy <= station(source).radius**2;
}

export function linked(units:Unit[], shooter:Unit) {
  return shooter.team==='enemy' && shooter.kind!=='radar' && shooter.alive &&
    units.some(e => e.team===shooter.team && powered(units,e) && inSignal(e,shooter));
}

// Sample actual ground motion, including a backward or damaged stride. No
// knowledge of planned turns. Aim is fixed when the salvo is committed.
export function leadOffset(target:Unit, flight:number, missile:boolean) {
  if (!target.moving || target.jump || target.slip) return {x:0,y:0};
  const dx=target.vx??0, dy=target.vy??0;
  const scale=Math.min((missile ? RELAY.missileLead : RELAY.shellLead)*flight,
    RELAY.maxLead / Math.max(.001,Math.hypot(dx,dy)));
  return {x:dx*scale,y:dy*scale};
}

// Build once per change of transmitters. Shared tiles have one boundary
// and one fill regardless of how many relays cover them.
export function signalTiles(map:{w:number; h:number; island?:Uint8Array}, sources:Point[]) {
  const points=new Map<number,Point>();
  for (const s of sources) {
    const r=station(s).radius;
    const cx=Math.floor(s.x),cy=Math.floor(s.y);
    for(let y=cy-r;y<=cy+r;y++) for(let x=cx-r;x<=cx+r;x++){
      const i=x+y*map.w;
      if(x<0||x>=map.w||y<0||y>=map.h || (map.island&&!map.island[i])) continue;
      if (inSignal(s,{x,y})) points.set(i,{x,y});
    }
  }
  const has=(x:number,y:number)=>x>=0 && x<map.w && points.has(x+y*map.w);
  return Array.from(points.values(),({x,y})=>({
    x,y,edges:[!has(x,y-1),!has(x+1,y),!has(x,y+1),!has(x-1,y)],
  }));
}
