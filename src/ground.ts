// Ground-plane graphics. Offsets below use the horizontal pixel scale before
// isometric foreshortening. Keep stroke width independent of the projection.
import type Phaser from 'phaser';
import type { Unit, Weapon } from './sim';
import { HW, HH, lerpAng, toScreen } from './iso';

type Graphics = Phaser.GameObjects.Graphics;
type Point = { x: number; y: number };
const tau = 2 * Math.PI;
export const slope = HH / HW;
const tile = Math.SQRT2 * HW;

// The axes of the map are rotated 45 degrees, then the vertical axis is compressed.
export function onPlane(c: Point, u: number, v: number) {
  return { x: c.x + u, y: c.y + v * slope };
}

export function polar(c: Point, radius: number, angle: number) {
  return onPlane(c, radius * Math.cos(angle), radius * Math.sin(angle));
}

export function planeArc(g: { beginPath(): void; moveTo(x:number,y:number): void; lineTo(x:number,y:number): void; strokePath(): void }, c: Point, r: number, start: number, end: number) {
  // Use a similar chord length on the short selection arcs and long weapon arcs.
  const count = Math.max(6, Math.ceil((end - start) * Math.sqrt(r)));
  g.beginPath();
  for (let i = 0; i <= count; i++) {
    const a = start + (end-start) * i/count;
    const x = c.x + r * Math.cos(a), y = c.y + r * slope * Math.sin(a);
    if (!i) g.moveTo(x,y); else g.lineTo(x,y);
  }
  g.strokePath();
}

const mint = 0xc1f2cf, ink = 0x142124;
const colors = { ballistic: 0xffd085, energy: 0x92dbf2, missile: 0xf5a0bc };

function selection(g: Graphics, c: Point, heading: number, scale: number, px: number, covered: boolean) {
  const r = 37 * scale;
  // Four breaks distinguish a selected mech from cover, wait and ability rings.
  // Leave the widest gap at the front for a fixed hull-bearing index.
  for (const [width,color,alpha] of [[3.1,ink,.53],[1.45,mint,.95]]) {
    g.lineStyle(width*px,color,alpha);
    for (let i = 0; i < 4; i++) {
      const a = heading + i * tau/4;
      // In cover leave only short selection marks and the facing pointer.
      // A whole extra ring can look like a third layer of protection.
      if (covered) { planeArc(g,c,r,a+.68,a+.89); continue; }
      planeArc(g,c,r,a + (i === 0 ? .21 : .085),a + tau/4 - (i === 3 ? .21 : .085));
    }
  }
  const tip = polar(c,r + 7*scale,heading);
  const left = polar(c,r - 2*scale,heading - .145);
  const right = polar(c,r - 2*scale,heading + .145);
  g.lineStyle(2*px,ink,.62);
  g.strokeTriangle(tip.x,tip.y,left.x,left.y,right.x,right.y);
  g.fillStyle(mint,.98);
  g.fillTriangle(tip.x,tip.y,left.x,left.y,right.x,right.y);
}

function envelope(g: Graphics, c: Point, heading: number, w: Weapon, px: number,
                  intensity: number, pulse: number, inspect: boolean) {
  const full = w.arc >= Math.PI - .01;
  const half = full ? Math.PI : w.arc;
  const start = heading - half, end = heading + half;
  const outer = w.range * tile, inner = w.min * tile;
  const color = colors[w.kind];
  const base = inner ? Math.min(.88, intensity*1.14) : intensity;
  const alpha = base + (.96 - base) * pulse;
  // Keep the actual range stationary when a shot is fired. Only its ink changes.
  g.lineStyle((1 + .65*pulse)*px, color, alpha);
  planeArc(g,c,outer,start,end);
  if (inner) {
    g.lineStyle(px,color,alpha*.88);
    planeArc(g,c,inner,start,end);
  }
  if (full) return;

  // A minimum makes a closed band. Join both limits even at rest so the
  // bare ground on the near side never reads as reachable.
  for (const angle of [start,end]) {
    const outerPt = polar(c,outer,angle);
    const innerPt = polar(c,inner || Math.min(tile,outer),angle);
    if (inner || inspect) {
      g.lineStyle(px,color,inner ? alpha*.84 : .27);
      g.lineBetween(innerPt.x,innerPt.y,outerPt.x,outerPt.y);
    }
    const tick = Math.min(7*px,(outer - inner)/3);
    const a = polar(c,outer - tick,angle);
    g.lineStyle(1.15*px,color,Math.min(1,alpha+.18));
    g.lineBetween(a.x,a.y,outerPt.x,outerPt.y);
    if (inner) {
      const b = polar(c,inner + tick,angle);
      g.lineBetween(innerPt.x,innerPt.y,b.x,b.y);
    }
  }
}

// A shared contour for matching hardpoints, including the strongest shot cue.
export class GroundGuides {
  private shots = new WeakMap<Weapon, { t: number; pulse: number }>();

  draw(g: Graphics, u: Unit, scale: number, blend: number, seconds: number,
       px: number, inspect: boolean, squad: boolean, covered=false) {
    const c = toScreen(u.px + (u.x-u.px)*blend, u.py + (u.y-u.py)*blend);
    const heading = lerpAng(u.pface,u.face,blend) + Math.PI/4;
    const weaponHeading = lerpAng(u.ptorso,u.torso,blend) + Math.PI/4;
    const contours = new Map<string, { weapon: Weapon; pulse: number }>();
    for (const w of u.weapons) {
      const state = this.shots.get(w) ?? { t: w.t, pulse: 0 };
      state.pulse = w.t > state.t + .05 ? 1 : Math.max(0,state.pulse - seconds*3.8);
      state.t = w.t;
      this.shots.set(w,state);
      if (w.off || w.rest) continue;
      const key = [w.kind,w.range,w.min,w.arc].join('|');
      const current = contours.get(key);
      if (current) current.pulse = Math.max(current.pulse,state.pulse);
      else contours.set(key,{ weapon: w, pulse: state.pulse });
    }
    const intensity = inspect ? .82 : squad ? .36 : .56;
    for (const { weapon, pulse } of contours.values()) {
      envelope(g,c,weaponHeading,weapon,px,intensity,pulse,inspect);
    }
    selection(g,c,heading,scale,px,covered);
  }
}
