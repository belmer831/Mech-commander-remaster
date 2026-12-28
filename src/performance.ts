import type Phaser from 'phaser';

// Sampling is session-only. The always-on frame budget ignores time spent in
// a background tab or behind a full-page menu. Never change simulation speed.
class FrameBudget {
  enabled = false;
  busy = false;
  private label?: HTMLElement;
  private previous = 0;
  private pressure = 0;
  private since = 0;
  private count = 0;
  private worst = 0;
  private spikes: number[] = [];
  private simulation = 0;
  private drawing = 0;

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) { this.label?.remove(); this.label = undefined; return; }
    const el = this.label = document.createElement('div');
    el.id = 'performance-meter';
    el.style.cssText = 'position:fixed;z-index:9998;top:calc(env(safe-area-inset-top) + 56px);left:6px;pointer-events:none;white-space:pre;background:#09161de6;color:#bbf6e0;padding:5px 7px;font:11px/1.4 monospace;border-radius:4px';
    el.textContent = 'Measuring frames…';
    document.body.append(el);
    this.spikes = [];
    this.reset();
  }
  reset() {
    this.previous = this.since = this.pressure = 0;
    this.count = this.simulation = this.drawing = this.worst = 0;
    this.busy = false;
  }
  begin() { return this.enabled ? performance.now() : 0; }
  simulationDone(start: number) { if (start) this.simulation += performance.now() - start; }
  drawDone(start: number) { if (start) this.drawing += performance.now() - start; }

  frame = () => {
    const now = performance.now(), gap = now - this.previous;
    if (!this.previous || gap > 1500 || document.hidden) {
      this.reset();
      this.previous = this.since = now;
      return;
    }
    this.previous = now;
    this.pressure = Math.min(24, Math.max(0, this.pressure + (gap > 23 ? 2 : -1)));
    if (this.pressure >= 16) this.busy = true;
    else if (!this.pressure) this.busy = false;
    if (!this.label) return;
    this.count++;
    this.worst = Math.max(this.worst, gap);
    if (gap >= 50) {
      this.spikes.unshift(Math.round(gap));
      this.spikes.length = Math.min(4, this.spikes.length);
    }
    const span = now - this.since;
    if (span < 500) return;
    this.label.textContent =
      Math.round(1000*this.count/span)+' fps   peak '+Math.round(this.worst)+' ms\n'+
      'Sim '+(this.simulation/this.count).toFixed(1)+'   Draw '+(this.drawing/this.count).toFixed(1)+' ms CPU\n'+
      'Spikes '+(this.spikes.join('  ') || '—')+(this.busy?'  • FX reduced':'');
    this.since = now;
    this.count = this.simulation = this.drawing = this.worst = 0;
  };
}
export const frames = new FrameBudget();

// Only stop the Phaser clock for fully DOM-driven pages. A Phaser pause
// would still redraw the canvas. Wake before queuing a scene transition.
let covered = false;
export function coverGame(game: Phaser.Game, hide: boolean) {
  if (hide === covered) return;
  covered = hide;
  frames.reset();
  if (hide) {
    // A direct simulator link can cover the game before the first render.
    // Let the startup screen receive game-ready before suspending the canvas.
    game.events.once('postrender', () => { if (covered) game.loop.sleep(); });
    const label = document.getElementById('performance-meter');
    if (label) label.textContent = '3D view suspended';
  } else if (!game.loop.running) {
    game.loop.resetDelta();
    game.loop.wake();
  }
}
