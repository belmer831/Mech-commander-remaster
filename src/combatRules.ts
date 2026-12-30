import type { Team, Unit, Loc } from './sim';

export const THREAT = {
  distance: .5, armor: 3, current: 1.5, damage: 10, seconds: 6, cap: 8,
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

// Torso, left arm, right arm, left leg, right leg. Shared with terrain cover.
export const HIT_ODDS = [.25,.20,.20,.175,.175];
const [torso,arm,,leg]=HIT_ODDS, legs=2*leg, chest=legs+torso;

// The height of a direct shot is fixed at launch. The existing location roll
// covers torso, arms, then legs. Fold each pair into the same vertical band
// so a partial screen doesn't consistently protect only the left or right.
export function shotHeight(loc:Loc, roll:number) {
  if(loc==='t')return legs+roll;
  if(loc==='la'||loc==='ra')return chest+2*(roll-(loc==='la' ? torso : torso+arm));
  return 2*(roll-(loc==='ll' ? torso+2*arm : torso+2*arm+leg));
}

export function unitSize(u: {kind?:string;cls?:string}) {
  return u.kind==='mech' ? (u.cls==='Heavy'?3:u.cls==='Medium'?2:1) : 1;
}

// At equal size the legs and torso are screened (35% + 25%). Each class
// step exposes or hides another band. Only the tallest over the smallest
// spans all hit locations, and the shot must still cross the actual hull.
const coverage=[leg,legs,chest,chest+arm,1];
export const coverFraction=[0,legs,chest,1];
export function screenFraction(screen:Unit, target:Unit) {
  return coverage[unitSize(screen)-unitSize(target)+2];
}
export function firstInterceptor(units:Unit[], team:Team, target:Unit,
    x0:number,y0:number,x1:number,y1:number,height:number,sweep=false) {
  let first: Unit | undefined, time = Infinity;
  for (const v of units) {
    if (v.kind !== 'mech' || !v.alive || v.rise || v.jump || v.team === team ||
        v.id === target.id || height >= screenFraction(v,target)) continue;
    const hull = v.cls==='Heavy' ? .55 : v.cls==='Medium' ? .46 : .38;
    const x = sweep ? v.px : v.x, y = sweep ? v.py : v.y;
    const dx = x1 - x0 - (v.x-x), dy = y1 - y0 - (v.y-y);
    const ax = x0-x, ay = y0-y, a = dx*dx + dy*dy;
    const b = ax*dx + ay*dy, c = ax*ax + ay*ay - hull*hull;
    const disc = b*b - a*c;
    if (c > 0 && (!a || b >= 0 || disc < 0)) continue;
    const t = c <= 0 ? 0 : (-b - Math.sqrt(disc))/a;
    if (t <= 1 && t < time) { first=v; time=t; }
  }
  if (first) return {unit:first, x:x0+(x1-x0)*time, y:y0+(y1-y0)*time};
}
