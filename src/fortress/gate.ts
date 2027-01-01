import type { GameMap } from '../map';

type Point = { x: number; y: number };
export type Gate = Point & {
  width: number;
  wallSpan: [number, number]; // left inclusive, right exclusive
  travel: number;
  progress: number;
  opening: boolean;
};

// The wings and aperture occupy a single row. Only the aperture ever clears.
export function placeFortress(map: GameMap, gate: Gate) {
  const { x, y, wallSpan: [left, right], width } = gate;
  if (![left, right, x, y].every(Number.isInteger) || left < 0 || right > map.w ||
      y < 0 || y >= map.h || left >= x || right <= x + width || width !== 4 || !(gate.travel > 0))
    throw new Error('Gate 07 needs a four-tile crossing between two towers.');
  map.fortress = gate;
  for (let col = left; col < right; col++) {
    const i = y * map.w + col;
    const solid = col < x || col >= x + width || gate.progress < 1;
    map.blocked[i] = solid ? 1 : 0;
    map.height[i] = solid ? 3 : 0;
  }
}

// Simulation time freezes in Plan. Keep pathfinding and sight sealed until the
// last tick of the animation, independently of rendering and camera visibility.
export function advanceGate(map: GameMap, dt: number) {
  const gate = map.fortress;
  if (!gate?.opening || gate.progress === 1) return false;
  gate.progress += dt / gate.travel;
  if (gate.progress < 1 - 1e-8) return false;
  gate.progress = 1;
  gate.opening = false;
  const i = gate.y * map.w + gate.x;
  map.blocked.fill(0, i, i + gate.width);
  map.height.fill(0, i, i + gate.width);
  return true;
}

// Clip the whole flight segment to the one-tile wall row. Checking only the
// landing square would let a diagonal jump pass through a guard tower.
export function blocksJump(gate: Gate, from: Point, x: number, y: number) {
  const dy = y - from.y;
  if (!dy && (from.y < gate.y || from.y > gate.y + 1)) return false;
  const t0 = dy ? (gate.y - from.y) / dy : 0;
  const t1 = dy ? (gate.y + 1 - from.y) / dy : 1;
  const a = Math.max(0, Math.min(t0, t1)), b = Math.min(1, Math.max(t0, t1));
  if (a > b) return false;
  const x0 = from.x + a * (x - from.x), x1 = from.x + b * (x - from.x);
  const min = Math.min(x0, x1), max = Math.max(x0, x1);
  if (max < gate.wallSpan[0] || min > gate.wallSpan[1]) return false;
  return gate.progress < 1 || min <= gate.x || max >= gate.x + gate.width;
}
