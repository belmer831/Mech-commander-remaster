import type { Team, Unit } from './sim';

export const THREAT = {
  distance: .5, armor: 3, current: 1, damage: 10, seconds: 6, cap: 8,
  // Two to three real rocket hits, rather than one stray splash.
  salvoDamage: 12, salvoSeconds: 1.5,
} as const;

type Body = Pick<Unit,'kind'|'cls'|'radius'>;
export function enemyRadius(cls: string) {
  return cls === 'Heavy' ? .8 : cls === 'Medium' ? .6 : .45;
}
export function friendlyRadius(u: Body) {
  return u.kind === 'mech' ? (u.cls === 'Heavy' ? .45 : .4) : u.radius;
}

// Reservations are temporary, so a waypoint never has to contain a unit reference.
export type Reservation = {x:number; y:number; clearance:number};
export function reserve(u:Unit, at:{x:number;y:number}):Reservation {
  return {x:at.x, y:at.y, clearance:friendlyRadius(u)};
}

// Direct fire hits a heavy's physical hull, not the larger space it denies to
// opposing walkers. Test relative motion over the entire tick for flying shells.
const HULL = .55;
export function shieldingHeavy(units: Unit[], team: Team, aimedAt: number,
    x0:number, y0:number, x1:number, y1:number, sweep=false) {
  let first: Unit | undefined, time = Infinity;
  for (const v of units) {
    if (v.kind !== 'mech' || v.cls !== 'Heavy' || !v.alive || v.rise || v.jump ||
        v.team === team || v.id === aimedAt) continue;
    const x = sweep ? v.px : v.x, y = sweep ? v.py : v.y;
    const dx = x1 - x0 - (v.x-x), dy = y1 - y0 - (v.y-y);
    const ax = x0-x, ay = y0-y, a = dx*dx + dy*dy;
    const b = ax*dx + ay*dy, c = ax*ax + ay*ay - HULL*HULL;
    const disc = b*b - a*c;
    if (c > 0 && (!a || b >= 0 || disc < 0)) continue;
    const t = c <= 0 ? 0 : (-b - Math.sqrt(disc))/a;
    if (t <= 1 && t < time) { first=v; time=t; }
  }
  if (first) return {unit:first, x:x0+(x1-x0)*time, y:y0+(y1-y0)*time};
}
