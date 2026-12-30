import Phaser from 'phaser';
import { lightLayer } from './missiles';

// World-space presentation only. The sim has already resolved the shot.
export type Punch = { start: number; height: number; hit: boolean; hostile?: boolean; focus?: boolean };
const beamTime = .145;
const ringTime = .2;
const emberTime = .55;
const fade = (t: number, length: number) => Math.max(0, 1 - t / length);

// Use the same fragment fan as the review, with a different pattern per arm.
// Keep the samples fixed between frames without advancing the game's RNG.
function noise(n: number) {
  const v = Math.sin(251.175 * n + 41.827) * 39763.34;
  return v - Math.floor(v);
}
const fans = [0, 1].map(arm => Array.from({length: 25}, (_, j) => {
  const seed = j + arm * 241 + 4;
  const r = noise(seed), h = noise(seed + 36);
  const angle = Math.PI * (j % 4 === 0 ? 2 * r : .84 + .87 * r);
  return {
    vx: Math.cos(angle), vy: Math.sin(angle), reach: 57 * (.37 + .63 * h),
    life: .21 + .34 * h, length: 3 + 7 * noise(seed + 88), width: 1.3 + .5 * r,
    color: j % 5 === 0 ? 0xffe088 : 0xff7421
  };
}));

export class PunchFX {
  private ink: Phaser.GameObjects.Graphics;
  private lights: ReturnType<typeof lightLayer>;
  constructor(scene: Phaser.Scene) {
    this.ink = scene.add.graphics().setDepth(100001).setBlendMode(Phaser.BlendModes.ADD);
    this.lights = lightLayer(scene, 100002);
  }
  begin() { this.ink.clear(); }
  finish() { this.lights.finish(); }

  private glow(x: number, y: number, r: number, color: number, alpha: number, ratio = 1, angle = 0) {
    this.lights.put('halo', x, y, r*2, r*2*ratio, alpha, color, angle);
  }

  // An ellipse normal to the barrel, including when the torso turns mid-shot.
  private ring(x: number, y: number, r: number, angle: number, ratio: number, color: number, alpha: number, width: number) {
    const g = this.ink;
    g.save().translateCanvas(x, y).rotateCanvas(angle);
    g.lineStyle(width, color, alpha).strokeEllipse(0, 0, 2*r, 2*r*ratio, 28);
    g.restore();
  }

  draw(shot: Punch, t: number, arm: number, x: number, y: number, tx: number, ty: number) {
    const g = this.ink, angle = Math.atan2(ty-y, tx-x);
    const normal = angle + Math.PI/2;
    // Same optic and discharge, with warm identification colors for hostile fire.
    const halo=shot.hostile ? 0xff3921 : shot.focus ? 0x09decc : 0x148eff;
    const core=shot.hostile ? 0xff7647 : shot.focus ? 0x5affef : 0x34bafa;
    const edge=shot.hostile ? 0xffaa76 : 0x70edff, ring=shot.hostile ? 0xffedac : 0xb3fbff;
    const rim=shot.hostile ? 0xff5c21 : 0x279ef2;
    if (t < beamTime) {
      const e = fade(t, beamTime), pulse = e ** .66;
      const width = (shot.focus ? 3.4 : 2.4) * (.4 + .6 * e);
      // Colored halo, tapered discharge and a hard white center.
      g.lineStyle(width*12, halo, .055*pulse).lineBetween(x,y,tx,ty);
      g.lineStyle(width*7, halo, .10*pulse).lineBetween(x,y,tx,ty);
      g.lineStyle(width*4, halo, .21*pulse).lineBetween(x,y,tx,ty);
      g.lineStyle(width*2, halo, .42*pulse).lineBetween(x,y,tx,ty);
      const dx = -Math.sin(angle)*width*1.65, dy = Math.cos(angle)*width*1.65;
      g.fillStyle(core, .54*pulse).fillTriangle(x+dx,y+dy,x-dx,y-dy,tx,ty);
      g.lineStyle(width*1.28, edge, pulse).lineBetween(x,y,tx,ty);
      g.lineStyle(width, 0xffffff, pulse).lineBetween(x,y,tx,ty);
      this.glow(x,y,27,halo,pulse);
      this.glow(x,y,12,0xeaffff,pulse);
      this.glow(x,y,34,edge,pulse,.095,normal);
      this.glow(x,y,34,edge,pulse,.14,angle);
    }
    if (t < ringTime) {
      const a = fade(t, ringTime), f = 1-a*a, radius = 3+15*f;
      const cx = x+9*f*Math.cos(angle), cy = y+9*f*Math.sin(angle);
      this.ring(cx,cy,radius,normal,.4,ring,a,1.45-f);
      if (shot.focus) this.ring(cx,cy,radius*1.35,normal,.4,core,a,1.6-f);
      this.ring(cx,cy,radius*.76,normal,.4,rim,a,1.45-f);
    }
    if (!shot.hit) return ringTime-t;

    const flash = fade(t,.22), heat = fade(t,emberTime);
    if (flash > 0) {
      this.glow(tx,ty,33,halo,flash*.96);
      this.glow(tx,ty,24,0xff611a,flash*.91);
      this.glow(tx,ty,11,0xfffdef,flash);
      this.glow(tx,ty,31,edge,flash,.085,normal);
      const a = fade(t,.16);
      if (a > 0) this.ring(tx,ty,3+17*(1-a**3),-.4,.87,0xff9d42,.67*a,.85);
    }
    this.glow(tx,ty,15,0xff4506,.9*heat);
    this.glow(tx,ty,6,0xffa639,heat);
    this.glow(tx,ty,22,0xff8126,heat*heat,.12,-.51);
    for (const s of fans[arm]) {
      if (t >= s.life) continue;
      const u = t/s.life, a = 1-u, gravity = 27*u*u;
      const d = s.reach*(1-a**1.7), len = 1+a*s.length;
      const px = tx+d*s.vx, py = ty+d*s.vy+gravity;
      const dx = len*s.vx, dy = len*s.vy+gravity*.3;
      g.lineStyle(s.width,s.color,a**.8).lineBetween(px,py,px-dx,py-dy);
      g.lineStyle(.68,0xfff7ce,a**1.4).lineBetween(px,py,px-.63*dx,py-.63*dy);
      this.glow(px,py,3.6,s.color,.65*a);
    }
    return emberTime-t;
  }
}
