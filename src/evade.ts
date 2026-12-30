import type { Sim, Unit, Proj } from './sim';
import { friendlyRadius, firstInterceptor } from './combatRules';
import { clearLine, isBlocked, isHot } from './path';

export type Slip = {
  sx: number; sy: number; dx: number; dy: number; elapsed: number;
};
export const SLIDE_TIME = .40;
export const EVADE_HOLD_MS = 440;
const HEAVY_DAMAGE = 15;
const DISTANCES = [3.5, 2.5, 1.55, 1.12] as const;
const ease = (t: number) => 1 - (1 - Math.min(1, t)) ** 2;

// A burst stays on the ground. Check the entire swept footprint, including
// diagonal corners between walk samples. The same check runs on every step.
function safe(s: Sim, u: Unit, x: number, y: number) {
  const dx = x - u.x, dy = y - u.y, len2 = dx * dx + dy * dy;
  const r = u.radius - 1e-6;
  const x0 = Math.floor(Math.min(u.x, x) - r), x1 = Math.floor(Math.max(u.x, x) + r);
  const y0 = Math.floor(Math.min(u.y, y) - r), y1 = Math.floor(Math.max(u.y, y) + r);
  // The bounding box handles the two tile axes. The third separating
  // axis is perpendicular to the slide, with tiles padded by the hull.
  const reach = (.5 + r) * (Math.abs(dx) + Math.abs(dy));
  for (let row = y0; row <= y1; row++) for (let col = x0; col <= x1; col++) {
    if (Math.abs(dx * (row + .5 - u.y) - dy * (col + .5 - u.x)) > reach) continue;
    if (isBlocked(s.map, col, row)) return false;
    if (isHot(s.map, col, row) && (col !== Math.floor(u.x) || row !== Math.floor(u.y))) return false;
  }
  if (isHot(s.map, x, y)) return false;
  for (const v of s.units) {
    if (v === u || !v.alive || v.rise) continue;
    const ax = (v.jump?.tx ?? v.x) - u.x, ay = (v.jump?.ty ?? v.y) - u.y;
    const t = Math.min(1, Math.max(0, (ax * dx + ay * dy) / (len2 || 1)));
    const gap = u.team===v.team ? friendlyRadius(u)+friendlyRadius(v) : v.radius+u.radius;
    if (Math.hypot(ax - t * dx, ay - t * dy) < gap - .001) return false;
  }
  return true;
}

// After walking, before advancing the shell. A stride already on course to
// clear the impact saves the charge. No immunity or projectile cancellation.
export function evade(s: Sim, p: Proj, dt: number, heat: number, cooldown: number) {
  if (p.team !== 'enemy' || !p.threat || p.delay > 0 || p.dmg < HEAVY_DAMAGE || p.dodged) return;
  const ticks = Math.ceil((p.dur - p.t) / dt - 1e-9) - 1;
  if (ticks < 2 || ticks > 6) return;
  const u = s.player.find(v => v.id === p.threat!.id);
  if (!u || !s.canEvade(u)) return;
  // Don't burn the jets for a shell already headed into a teammate's armor.
  if (p.kind==='ballistic' && firstInterceptor(s.units,p.team,u,p.x,p.y,p.tx,p.ty,p.heightRoll??.90)) return;
  const mx = u.x - u.px, my = u.y - u.py;
  if (Math.hypot(u.x - p.tx, u.y - p.ty) > p.splash ||
      Math.hypot(u.x + mx * ticks - p.tx, u.y + my * ticks - p.ty) > p.splash) return;
  const d = Math.hypot(p.tx - p.sx, p.ty - p.sy);
  if (!d) return;
  const nx = (p.ty - p.sy) / d, ny = (p.sx - p.tx) / d;
  const atImpact = ease(ticks * dt / SLIDE_TIME);
  let best: Slip | undefined, score = -Infinity;
  for (const length of DISTANCES) for (const sign of [1, -1]) {
    const dx = sign * nx * length, dy = sign * ny * length, x = u.x + dx, y = u.y + dy;
    if (Math.hypot(u.x + atImpact * dx - p.tx, u.y + atImpact * dy - p.ty) <= p.splash + .08) continue;
    if (!safe(s, u, x, y)) continue;
    const next = u.path[0];
    if (next && !clearLine(s.map, x, y, next.x, next.y)) continue;
    if (s.projs.some(q => q !== p && q.team === 'enemy' && !q.done &&
        q.dur - q.t + q.delay < .6 && Math.hypot(x - q.tx, y - q.ty) < q.splash + .1)) continue;
    // Favor distance, current motion and cover from this shooter. The first
    // candidate wins ties, so repeating a shot does not reroll the side.
    const cover = s.coverInfo({ x, y }, p.sx, p.sy, s.size(u))?.lvl ?? 0;
    const rank = length + (dx * mx + dy * my) * 2 + cover;
    if (rank > score) {
      score = rank;
      best = { sx: u.x, sy: u.y, dx, dy, elapsed: 0 };
    }
  }
  if (!best) return;
  u.slip = best;
  p.dodged = true;
  u.abT = cooldown;
  u.heat += heat;
  s.checkHeat(u);
  s.events.push({ e: 'thrust', u, slide: best });
}

export function slide(s: Sim, u: Unit, dt: number) {
  const j = u.slip!;
  j.elapsed += dt;
  const q = ease(j.elapsed / SLIDE_TIME), x = j.sx + j.dx * q, y = j.sy + j.dy * q;
  u.moving = false;
  const clear = safe(s, u, x, y);
  if (clear) { u.x = x; u.y = y; }
  s.reload(u);
  if (!clear || j.elapsed >= SLIDE_TIME - 1e-9) {
    if (clear) j.elapsed = SLIDE_TIME;
    u.slip = undefined;
    if (!u.path.length) s.settle(u);
  }
}

// A shell hitting cover, another unit, or missing by spread earns no credit.
export function avoided(s: Sim, p: Proj, hit: boolean, obstacle: number) {
  if (hit || obstacle || !p.threat) return;
  const { id, x, y } = p.threat;
  const u = s.player.find(v => v.id === id);
  if (!u?.alive || Math.hypot(p.tx - x, p.ty - y) > p.splash) return;
  const gap = Math.hypot(u.x - p.tx, u.y - p.ty);
  // A full jet burn can clear the near-miss radius before impact.
  if (gap <= p.splash || (!p.dodged && gap > 2.75) || Math.hypot(u.x - x, u.y - y) < .32) return;
  s.events.push({ e: 'avoided', u, projectile: p, boosted: !!p.dodged });
}
