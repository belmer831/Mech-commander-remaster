import { MW, MH } from './iso';

// ground types
export const G = { Void: 0, Grass: 1, Road: 2, Walk: 3, Plaza: 4, Yard: 5, Water: 6, Bridge: 7, Pad: 8 } as const;
export type BKind = 'block' | 'hq' | 'fuel' | 'obelisk';
export interface Building {
  x: number; y: number; w: number; d: number; h: number; kind: BKind;
  hp: number; maxHp: number; alive: boolean; seed: number; banner: boolean;
}
export type PKind = 'tree' | 'lamp' | 'crate' | 'barrier' | 'truck' | 'mast' | 'dish';
export interface Prop { x: number; y: number; kind: PKind; rot: number; alive: boolean; id: number }
export interface GameMap {
  w: number; h: number;
  ground: Uint8Array; blocked: Uint8Array;
  buildings: Building[]; props: Prop[]; rocks: { x: number; y: number }[];
  playerStart: { x: number; y: number };
  turrets: { x: number; y: number }[];
  tankStart: { x: number; y: number };
}

export function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The town map: open dusty ground to the west, a gridded town to the east with three turrets, and a tank.
// (The city-island map from the art reference is kept in git history.)
export const T = { Grass: 0, Dirt: 1, Road: 2, Pad: 3 } as const;
export function makeMap(seed = 7): GameMap {
  const r = rng(seed);
  const w = MW, h = MH, n = w * h;
  const ground = new Uint8Array(n), blocked = new Uint8Array(n);
  const buildings: Building[] = [], props: Prop[] = [], rocks: { x: number; y: number }[] = [];
  const at = (x: number, y: number) => y * w + x;
  for (let i = 0; i < 26; i++) {
    const cx = r() * w, cy = r() * h, rad = 1.5 + r() * 3.5;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
      if ((x - cx) ** 2 + (y - cy) ** 2 < rad * rad) ground[at(x, y)] = T.Dirt;
  }
  const tx0 = 16, tx1 = 34, ty0 = 8, ty1 = 32;
  for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
    const street = (x - tx0) % 4 === 0 || (y - ty0) % 4 === 0;
    if (street) { ground[at(x, y)] = T.Road; continue; }
    ground[at(x, y)] = T.Pad;
    if (r() < 0.5) {
      blocked[at(x, y)] = 1;
      const bh = 14 + Math.floor(r() * 4) * 8;
      buildings.push({ x, y, w: 1, d: 1, h: bh, kind: 'block', hp: 30 + bh, maxHp: 30 + bh, alive: true, seed: buildings.length, banner: false });
    }
  }
  for (let x = 2; x <= tx0; x++) ground[at(x, 20)] = T.Road;
  const playerStart = { x: 4.5, y: 20.5 };
  const turrets = [{ x: 24, y: 12 }, { x: 28, y: 24 }, { x: 32, y: 16 }];
  for (const t of turrets) ground[at(t.x, t.y)] = T.Pad;
  const tankStart = { x: 37.5, y: 30.5 };
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const inTown = x >= tx0 - 1 && x <= tx1 + 1 && y >= ty0 - 1 && y <= ty1 + 1;
    if (inTown || ground[at(x, y)] === T.Road) continue;
    if (Math.hypot(x - playerStart.x, y - playerStart.y) < 4) continue;
    if (Math.hypot(x - tankStart.x, y - tankStart.y) < 3) continue;
    if (r() < 0.035) { blocked[at(x, y)] = 1; rocks.push({ x, y }); }
  }
  return { w, h, ground, blocked, buildings, props, rocks, playerStart, turrets: turrets.map(t => ({ x: t.x + 0.5, y: t.y + 0.5 })), tankStart };
}
