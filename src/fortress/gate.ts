import type { GameMap } from '../map';

type Point = { x: number; y: number };
export type Gate = Point & {
  width: number;
  wallSpan: [number, number]; // left inclusive, right exclusive
  // Optional east wing. Turn north at the last tile of wallSpan, then
  // east on this row and run to end (exclusive).
  returnWing?: { y: number; end: number };
  travel: number;
  progress: number;
  opening: boolean;
};

// These non-overlapping rectangles continue the main row without
// duplicating either corner tile. Rendering and collision share the extents.
export function returnRuns(gate: Gate) {
  const wing = gate.returnWing;
  if (!wing) return [];
  const x = gate.wallSpan[1] - 1;
  return [
    {x, y:wing.y + 1, w:1, d:gate.y - wing.y - 1},
    {x, y:wing.y, w:wing.end - x, d:1}
  ];
}

export function placeFortress(map: GameMap, gate: Gate) {
  const { x, y, wallSpan: [left, right], width } = gate;
  if (![left, right, x, y].every(Number.isInteger) || left < 0 || right > map.w ||
      y < 0 || y >= map.h || left >= x || right <= x + width || width !== 4 || !(gate.travel > 0))
    throw new Error('Gate 07 needs a four-tile crossing between two towers.');
  const wing = gate.returnWing;
  if (wing && (![wing.y, wing.end].every(Number.isInteger) || wing.y < 0 ||
      wing.y > y-2 || wing.end > map.w || wing.end <= right || right < x+width+3))
    throw new Error('A return needs room for a bay between the gatepost and each corner.');
  map.fortress = gate;
  for (const run of returnRuns(gate)) {
    for (let j=0; j<run.d; j++) {
      const i = (run.y+j)*map.w + run.x;
      map.blocked.fill(1, i, i+run.w);
      map.height.fill(3, i, i+run.w);
    }
  }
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

// Clip the entire flight against closed rectangles. Grazing a corner or
// the edge of a gatepost counts even when the landing tile is clear.
function crosses(from: Point, x: number, y: number, left: number, top: number, right: number, bottom: number) {
  const dy = y - from.y;
  if (!dy && (from.y < top || from.y > bottom)) return false;
  const t0 = dy ? (top - from.y) / dy : 0;
  const t1 = dy ? (bottom - from.y) / dy : 1;
  const a = Math.max(0, Math.min(t0, t1)), b = Math.min(1, Math.max(t0, t1));
  if (a > b) return false;
  const x0 = from.x + a * (x - from.x), x1 = from.x + b * (x - from.x);
  return Math.max(x0, x1) >= left && Math.min(x0, x1) <= right;
}

export function blocksJump(gate: Gate, from: Point, x: number, y: number) {
  const [left, right] = gate.wallSpan, row = gate.y;
  for (const r of returnRuns(gate))
    if (crosses(from,x,y,r.x,r.y,r.x+r.w,r.y+r.d)) return true;
  if (gate.progress < 1) return crosses(from,x,y,left,row,right,row+1);
  return crosses(from,x,y,left,row,gate.x,row+1) ||
    crosses(from,x,y,gate.x+gate.width,row,right,row+1);
}
