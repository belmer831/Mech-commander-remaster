import type { UI } from './ui';
import type { Unit } from './sim';
import './orderButtons.css';

const hasOrders = (u: Unit) => u.alive && !u.rise &&
  (u.order !== 'idle' || u.path.length > 0 || !!u.queue?.length || !!u.loop || !!u.fire || !!u.held);

// Keep the hit area in phone pixels. Each button is bound to its own unit,
// even if a group was selected before the tap.
export class OrderButtons {
  private buttons = new Map<Unit, HTMLButtonElement>();
  constructor(private ui: UI) {}

  private make(u: Unit) {
    const b = document.createElement('button');
    b.className = 'clear-orders';
    b.setAttribute('aria-label', 'Clear ' + u.name + ' orders');
    b.title = 'Clear ' + u.name + ' orders';
    b.type = 'button';
    b.onclick = () => {
      const w = this.ui.world;
      if (b.hidden || !w.paused || w.sim.result || !w.selected.includes(u) || !hasOrders(u)) return;
      w.clearOrders([u]);
      w.selected = [u];
      this.ui.clearAim();
      b.hidden = true;
    };
    this.ui.game.canvas.parentElement!.appendChild(b);
    this.buttons.set(u, b);
    return b;
  }

  update(scale: number, top: number, modal: boolean) {
    const ui = this.ui, w = ui.world;
    const allowed = w.paused && !w.sim.result && !w.briefing && !modal &&
      !ui.dbgOpen && !ui.sysOpen && !ui.dragCast && ui.mode === 'move';
    const selected = allowed ? w.selected.filter(hasOrders) : [];
    for (const [u, b] of this.buttons) if (!selected.includes(u)) b.hidden = true;
    if (!selected.length) return;
    const v = w.cameras.main.worldView, zoom = w.zoom * scale;
    const minY = ui.portrait ? Math.max(top * scale, w.coach?.text ? ui.portrait.coachBottom() : 0)
      : (ui.tl.y + ui.tl.h) * scale;
    const maxY = ui.stackTop * scale - (ui.portrait ? 34 : 0);
    const width = ui.W * scale;
    const placed: { x: number; y: number }[] = [];
    const bodies = w.views.filter(q => q.u.alive && w.seen(q.u)).map(q => ({
      x: (q.high.x - v.x) * zoom, y: (q.high.y - v.y - 34) * zoom
    }));
    for (const u of selected) {
      const view = w.views.find(q => q.u === u);
      const b = this.buttons.get(u) ?? this.make(u);
      if (!view) { b.hidden = true; continue; }
      const x = (view.high.x - v.x) * zoom, y = (view.high.y - v.y) * zoom;
      const roof = (u.name === 'Bastion' ? 121 : u.name === 'Warden' ? 96 : 84) * zoom;
      const dx = Math.max(38, 28 * zoom + 22);
      // Stay clear of the armor bar, adjacent units and other clear buttons.
      const above = Math.min(-roof - 15, Math.max(-roof - 23, minY + 22 - y));
      const anchor = [[0, above], [dx, -roof - 12], [-dx, -roof - 12],
        [dx + 9, -roof / 2], [-dx - 9, -roof / 2], [0, 29]]
        .map(([sx, sy]) => ({ x: x + sx, y: y + sy }))
        .find(p => p.x >= 22 && p.x < width - 22 && p.y >= minY + 21.5 && p.y < maxY - 22 &&
          (ui.portrait || (p.x >= ui.tl.x * scale && p.x < (ui.tl.x + ui.tl.w) * scale) ||
            p.y > Math.max(108, 58 + ui.objLines.length * 18) * scale + 22) &&
          !placed.some(q => Math.hypot(q.x-p.x, q.y-p.y) < 44) &&
          !bodies.some(q => Math.hypot(q.x-p.x, q.y-p.y) < 38));
      b.hidden = !anchor || x < 0 || x > width || y < minY || y - roof > maxY;
      if (!anchor || b.hidden) continue;
      placed.push(anchor);
      b.classList.toggle('centered', anchor.x === x && (anchor.y > y || anchor.y < y - roof - 21));
      b.classList.toggle('below', anchor.y > y);
      b.style.transform = 'translate(' + Math.round(anchor.x-22) + 'px,' + Math.round(anchor.y-22) + 'px)';
    }
  }

  destroy() {
    for (const b of this.buttons.values()) b.remove();
    this.buttons.clear();
  }
}
