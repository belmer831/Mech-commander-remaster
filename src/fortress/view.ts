import { toScreen } from '../iso';
import { DPR, UIS, type World } from '../world';
import { Fortress } from './fortress';
import type { Gate } from './gate';
import { sfx } from '../sound';
import { frames } from '../performance';
import './drill.css';

export class GateView {
  readonly wall: Fortress;
  private destination?: { x: number; y: number };
  constructor(private w: World, readonly gate: Gate) {
    this.wall = new Fortress(w, gate);
    if (w.mission === 'fortress' && new URLSearchParams(location.search).get('perf') === '1' && !frames.enabled) {
      frames.toggle();
      const meter = document.getElementById('performance-meter');
      if (meter) {
        meter.classList.add('fortress-meter');
        meter.style.top = meter.style.left = '';
      }
      w.events.once('shutdown', () => { if (frames.enabled) frames.toggle(); });
    }
  }
  frame() {
    const w = this.w, cam = w.cameras.main;
    const top = (w.ui?.portrait?.mapTop || 58 / UIS) + 44 / UIS;
    const bottom = w.ui?.stackTop || cam.height / DPR - 200 / UIS;
    const z = Math.max(.50, Math.min(2.05, cam.width / DPR / 454, (bottom - top + 28 / UIS) / 344));
    const wing = this.gate.returnWing;
    const corner = new URLSearchParams(location.search).get('start') === 'corner';
    const p = corner && wing
      ? toScreen(this.gate.wallSpan[1] - .5, (this.gate.y + wing.y + 1) / 2)
      : toScreen(this.gate.x + 2.45, this.gate.y + .88);
    w.setZoom(z);
    cam.centerOn(p.x, p.y - 38 + (cam.height / DPR - top - bottom + 25 / UIS) / (2 * z));
  }
  get crossing() { return !!this.destination; }
  private move(x: number, y: number) {
    const w = this.w, u = w.sim.player[0];
    w.sim.orderMove(u, x, y);
    if (!u.path.length && Math.hypot(u.x - x, u.y - y) > .16) w.ui.toast('Move the other mech out of the way');
  }
  command(id: string) {
    const w = this.w, g = this.gate, u = w.sim.player[0];
    if (id === 'gate-reset') return w.ui.restart();
    if (id === 'gate-center') return this.frame();
    if (id === 'gate-fade') {
      this.wall.solid = !this.wall.solid;
      return;
    }
    if (!u.alive || u.jump || (id !== 'gate-walk' && id !== 'gate-cross')) return;
    if (this.crossing) return w.setPaused(false);
    w.selected = [u];
    w.ui.clearAim();
    w.ui.mode = 'move';
    w.setPaused(false);
    if (id === 'gate-walk') {
      const x = (u.dest?.x ?? u.x) < g.x + 1 ? g.x + g.width + .72 : g.x - 2.64;
      return this.move(x, g.y - .66);
    }
    this.destination = u.y < g.y + .5 ? { x: g.x + 2.05, y: g.y + 3.4 } : { x: g.x + 4.31, y: g.y - .66 };
    if (g.progress < 1 && !g.opening) {
      g.opening = true;
      sfx.play('traverse', 1);
    }
  }
  draw() {
    this.wall.draw();
    if (this.destination && this.gate.progress === 1 && !this.w.paused) {
      const { x, y } = this.destination;
      this.destination = undefined;
      this.move(x, y);
    }
  }
}
