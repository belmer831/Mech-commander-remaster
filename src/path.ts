import type { GameMap } from './map';
import { aligned, lanePoint } from './clearance';

export function isBlocked(m: GameMap, x: number, y: number) {
  if (x < 0 || y < 0 || x >= m.w || y >= m.h) return true;
  return m.blocked[y * m.w + x] === 1;
}

// burning tiles can be walked through, but each one costs as much as this many extra tiles of walking
export const FIRE_COST = 6;
export function isHot(m: GameMap, x: number, y: number) {
  return !!m.hot && x >= 0 && y >= 0 && x < m.w && y < m.h && m.hot[Math.floor(y) * m.w + Math.floor(x)] === 1;
}
// does a straight walk cross a burning tile, other than the one it starts on? (margin for the unit's body, as in clearLine)
export function crossesFire(m: GameMap, ax: number, ay: number, bx: number, by: number, rad = 0.3) {
  if (!m.hot) return false;
  const sx = Math.floor(ax), sy = Math.floor(ay), d = Math.hypot(bx - ax, by - ay), steps = Math.ceil(d / 0.2);
  for (let i = 0; i <= steps; i++) {
    const t = steps ? i / steps : 0, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    for (const [ox, oy] of [[0, 0], [rad, 0], [-rad, 0], [0, rad], [0, -rad]]) {
      const tx = Math.floor(x + ox), ty = Math.floor(y + oy);
      if ((tx !== sx || ty !== sy) && isHot(m, tx, ty)) return true;
    }
  }
  return false;
}

export function nearestFree(m: GameMap, x: number, y: number) {
  // a NaN point would pass every bounds check and send path searches round forever
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const tx = Math.floor(x), ty = Math.floor(y);
  if (!isBlocked(m, tx, ty)) return { x: tx, y: ty };
  for (let r = 1; r < 8; r++)
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (!isBlocked(m, tx + dx, ty + dy)) return { x: tx + dx, y: ty + dy };
    }
  return null;
}

// Clear line between two world points (samples the grid, with a margin for the unit's body)
export function clearLine(m: GameMap, ax: number, ay: number, bx: number, by: number, rad = 0.3) {
  const d = Math.hypot(bx - ax, by - ay), steps = Math.ceil(d / 0.2);
  for (let i = 0; i <= steps; i++) {
    const t = steps ? i / steps : 0, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    if (!aligned(m,x,y)) return false;
    for (const [ox, oy] of [[0, 0], [rad, 0], [-rad, 0], [0, rad], [0, -rad]])
      if (isBlocked(m, Math.floor(x + ox), Math.floor(y + oy))) return false;
  }
  return true;
}

const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// A* on the tile grid, 8 directions without corner cutting, then string-pulled.
export function findPath(m: GameMap, sx: number, sy: number, gx: number, gy: number,
  clearStep?: (ax: number, ay: number, bx: number, by: number) => boolean): { x: number; y: number }[] {
  const goal = nearestFree(m, gx, gy);
  const st = nearestFree(m, sx, sy);
  if (!goal || !st) return [];
  const W = m.w, n = m.w * m.h;
  const g = new Float32Array(n).fill(Infinity), came = new Int32Array(n).fill(-1), closed = new Uint8Array(n);
  const s = st.y * W + st.x, t = goal.y * W + goal.x;
  const hcost = (i: number) => { const dx = Math.abs((i % W) - goal.x), dy = Math.abs(((i / W) | 0) - goal.y); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const open: number[] = [s], f = new Float32Array(n).fill(Infinity);
  g[s] = 0; f[s] = hcost(s);
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (f[open[i]] < f[open[bi]]) bi = i;
    const c = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    if (c === t) break;
    if (closed[c]) continue; closed[c] = 1;
    const cx = c % W, cy = (c / W) | 0;
    for (const [dx, dy] of N8) {
      const nx = cx + dx, ny = cy + dy;
      if (isBlocked(m, nx, ny)) continue;
      if (dx && dy && (isBlocked(m, cx + dx, cy) || isBlocked(m, cx, cy + dy))) continue;
      const ni = ny * W + nx, ng = g[c] + (dx && dy ? 1.414 : 1) + (isHot(m, nx, ny) ? FIRE_COST : 0);
      if (ng >= g[ni] || closed[ni]) continue;
      // The first edge starts at the actual position, which may lie against a moving obstacle.
      if (clearStep) {
        const a=c===s ? {x:sx,y:sy} : lanePoint(m,cx+.5,cy+.5), b=lanePoint(m,nx+.5,ny+.5);
        if (!clearStep(a.x,a.y,b.x,b.y)) continue;
      }
      g[ni] = ng; came[ni] = c; f[ni] = ng + hcost(ni); open.push(ni);
    }
  }
  if (came[t] === -1 && s !== t) return [];
  const raw: { x: number; y: number }[] = [];
  for (let c = t, k = 0; c !== s && c !== -1 && k < n; c = came[c], k++) raw.push(lanePoint(m, (c % W) + .5, ((c / W) | 0) + .5));
  raw.reverse();
  // final point: exact goal if it was a free spot
  if (raw.length && Math.floor(gx) === goal.x && Math.floor(gy) === goal.y) {
    const prev = raw[raw.length - 2] ?? { x: sx, y: sy };
    const end = lanePoint(m,gx,gy);
    if (!clearStep || clearStep(prev.x, prev.y, end.x, end.y)) raw[raw.length - 1] = end;
  }
  // string pulling
  const out: { x: number; y: number }[] = [];
  let ax = sx, ay = sy, i = 0;
  while (i < raw.length) {
    let j = raw.length - 1;
    // a short cut may not cross fire the tile route went round
    while (j > i && ((clearStep && !clearStep(ax, ay, raw[j].x, raw[j].y)) || !clearLine(m, ax, ay, raw[j].x, raw[j].y) || crossesFire(m, ax, ay, raw[j].x, raw[j].y))) j--;
    out.push(raw[j]); ax = raw[j].x; ay = raw[j].y; i = j + 1;
  }
  return out;
}

// The tile that takes the least walking to reach, from (sx, sy), of those ok() accepts. null when none can be reached.
export function nearestTile(m: GameMap, sx: number, sy: number, ok: (x: number, y: number) => boolean) {
  const st = nearestFree(m, sx, sy);
  if (!st) return null;
  const W = m.w, n = W * m.h, g = new Float32Array(n).fill(Infinity), closed = new Uint8Array(n), s = st.y * W + st.x, open = [s];
  g[s] = 0;
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (g[open[i]] < g[open[bi]]) bi = i;
    const c = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    if (closed[c]) continue; closed[c] = 1;
    const cx = c % W, cy = (c / W) | 0;
    const point = lanePoint(m,cx+.5,cy+.5);
    if (!isHot(m, cx, cy) && ok(point.x,point.y)) return point;
    for (const [dx, dy] of N8) {
      const nx = cx + dx, ny = cy + dy;
      if (isBlocked(m, nx, ny) || (dx && dy && (isBlocked(m, nx, cy) || isBlocked(m, cx, ny)))) continue;
      const ni = ny * W + nx, ng = g[c] + (dx && dy ? 1.414 : 1) + (isHot(m, nx, ny) ? FIRE_COST : 0);
      if (ng < g[ni]) { g[ni] = ng; open.push(ni); }
    }
  }
  return null;
}
