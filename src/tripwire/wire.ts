import { G, type GameMap } from '../map';
import type { Unit } from '../sim';

export type Point = { x: number; y: number };
export const directions = [[1,0],[0,1],[-1,0],[0,-1]] as const;
export const lensOffset = .489;
export type Ray = Point & { dx: number; dy: number; length: number };

// Both the inlay and the detector end at the first solid face. A flooded
// tile can be impassable for a mech without blocking a laser above it.
export function traceWire(m: GameMap, source: Point, facing: number): Ray {
  const [dx,dy] = directions[facing];
  let x = Math.floor(source.x), y = Math.floor(source.y), length = .5;
  for (;;) {
    x += dx; y += dy;
    if (x<0 || x>=m.w || y<0 || y>=m.h) break;
    const i = y*m.w+x;
    if (m.height[i] || m.ground[i]===G.Void || (m.blocked[i] && m.ground[i]!==G.Water)) break;
    length++;
  }
  return { x:source.x, y:source.y, dx, dy, length };
}

export function along(ray: Ray, d: number): Point {
  return {x:ray.x + d*ray.dx, y:ray.y + d*ray.dy};
}

// Sweep the hull over a finite strip. Intersect the time intervals on both
// axes so a fast mover can neither skip the wire nor hit it past the wall.
export function contact(ray: Ray, from: Point, to: Point, radius: number) {
  const {x,y,dx,dy,length} = ray;
  let enter = 0, exit = 1;
  const clip = (start: number, speed: number, low: number, high: number) => {
    if (Math.abs(speed)<1e-10) return start>=low && start<=high;
    const a=(low-start)/speed, b=(high-start)/speed;
    enter = Math.max(enter, Math.min(a,b));
    exit = Math.min(exit, Math.max(a,b));
    return enter<=exit;
  };
  const u=from.x-x, v=from.y-y, vx=to.x-from.x, vy=to.y-from.y;
  const d=u*dx+v*dy, travel=vx*dx+vy*dy;
  if (length<=.5 || !clip(d,travel,.5,length) || !clip(u*dy-v*dx,vx*dy-vy*dx,-radius,radius)) return;
  return along(ray,d+enter*travel);
}

export type WireAlarm = { point: Point; unitId: number; time: number };

export class Tripwire {
  state: 'armed' | 'spent' | 'disarmed' = 'armed';
  changedAt = 0;
  hit?: Point;
  ray: Ray;
  constructor(map: GameMap, readonly source: Point, readonly facing: number,
              private onAlarm: (event: WireAlarm) => void) {
    this.ray = traceWire(map,source,facing);
  }

  disarm(time: number) {
    if (this.state!=='armed') return;
    this.state = 'disarmed';
    this.changedAt = time;
  }

  step(map: GameMap, units: Unit[], time: number, landed: (u: Unit) => boolean) {
    if (this.state!=='armed') return;
    this.ray = traceWire(map,this.source,this.facing);
    for (const u of units) {
      if (!u.alive || u.rise || u.jump) continue;
      const from = landed(u) ? u : {x:u.px, y:u.py};
      const point = contact(this.ray,from,u,u.radius);
      if (!point) continue;
      this.state = 'spent';
      this.changedAt = time;
      this.hit = point;
      this.onAlarm({point,unitId:u.id,time});
      return;
    }
  }
}
