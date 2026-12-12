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
  buildings: Building[]; props: Prop[];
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

// Hand-laid city island inspired by the art reference: road grid, a winding canal with bridges,
// a central plaza, an HQ compound (top right) and a refinery (bottom right).
export function makeMap(seed = 11): GameMap {
  const r = rng(seed);
  const w = MW, h = MH, n = w * h;
  const ground = new Uint8Array(n), blocked = new Uint8Array(n);
  const buildings: Building[] = [], props: Prop[] = [];
  const at = (x: number, y: number) => y * w + x;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;
  const gnd = (x: number, y: number) => (inside(x, y) ? ground[at(x, y)] : G.Void);
  const reserved = new Uint8Array(n);
  let pid = 1;
  const prop = (x: number, y: number, kind: PKind, rot = 0) => props.push({ x, y, kind, rot, alive: true, id: pid++ });

  // island: rounded square with a ragged edge
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = Math.abs(x + 0.5 - w / 2) / (w / 2), dy = Math.abs(y + 0.5 - h / 2) / (h / 2);
    const e = (dx ** 4 + dy ** 4) ** 0.25;
    const ang = Math.atan2(y + 0.5 - h / 2, x + 0.5 - w / 2);
    if (e < 0.95 + 0.025 * Math.sin(ang * 5 + 1.3) + 0.015 * Math.sin(ang * 11)) ground[at(x, y)] = G.Grass;
  }
  const land = (x: number, y: number) => gnd(x, y) !== G.Void;
  // roads, two tiles wide
  const roadLines = [9, 21, 31];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!land(x, y)) continue;
    if (roadLines.some(c => y === c || y === c + 1) || roadLines.some(c => x === c || x === c + 1)) ground[at(x, y)] = G.Road;
  }
  // canal
  const water = (x: number, y: number) => {
    if (!land(x, y)) return;
    ground[at(x, y)] = ground[at(x, y)] === G.Road ? G.Bridge : G.Water;
  };
  for (let y = 2; y <= 27; y++) { water(15, y); water(16, y); }
  for (let x = 15; x <= 27; x++) { water(x, 26); water(x, 27); }
  for (let y = 26; y < h; y++) { water(26, y); water(27, y); }
  // sidewalks next to roads and canal banks
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (gnd(x, y) !== G.Grass) continue;
    let near = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const g = gnd(x + dx, y + dy);
      if (g === G.Road || g === G.Bridge || g === G.Water) near = true;
    }
    if (near) ground[at(x, y)] = G.Walk;
  }
  const fill = (x0: number, y0: number, x1: number, y1: number, g: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (land(x, y) && gnd(x, y) !== G.Road && gnd(x, y) !== G.Water && gnd(x, y) !== G.Bridge) { ground[at(x, y)] = g; reserved[at(x, y)] = 1; }
  };
  const addB = (x: number, y: number, bw: number, bd: number, bh: number, kind: BKind, banner = false) => {
    const hp = kind === 'fuel' ? 70 : kind === 'obelisk' ? 160 : kind === 'hq' ? 420 : Math.round((30 + bh) * bw * bd * 0.55);
    buildings.push({ x, y, w: bw, d: bd, h: bh, kind, hp, maxHp: hp, alive: true, seed: Math.floor(r() * 1e6), banner });
    for (let yy = y; yy < y + bd; yy++) for (let xx = x; xx < x + bw; xx++) { blocked[at(xx, yy)] = 1; reserved[at(xx, yy)] = 1; }
  };

  // central plaza with an obelisk and four tree beds
  fill(23, 11, 30, 20, G.Plaza);
  addB(26, 15, 2, 2, 70, 'obelisk');
  for (const [tx, ty] of [[24, 12], [29, 12], [24, 19], [29, 19]]) { ground[at(tx, ty)] = G.Grass; prop(tx + 0.5, ty + 0.5, 'tree'); }
  // HQ compound: concrete yard, big hall with banners, helipad, masts and a dish
  fill(33, 2, 38, 8, G.Yard);
  addB(34, 2, 3, 2, 56, 'hq', true);
  for (const [px, py] of [[33, 6], [34, 6], [33, 7], [34, 7]]) ground[at(px, py)] = G.Pad;
  prop(37.5, 2.5, 'mast'); prop(37.5, 5.5, 'dish'); prop(33.5, 2.6, 'mast');
  prop(36.5, 7.5, 'truck', 0); prop(37.5, 7.5, 'crate'); prop(36.4, 6.4, 'crate');
  // refinery: fuel tanks, trucks, crates
  fill(33, 23, 38, 30, G.Yard);
  addB(34, 24, 1, 1, 34, 'fuel'); addB(36, 24, 1, 1, 34, 'fuel'); addB(35, 26, 1, 1, 30, 'fuel'); addB(37, 27, 1, 1, 30, 'fuel');
  prop(34.5, 28.5, 'truck', Math.PI / 2); prop(36.5, 29.4, 'crate'); prop(37.5, 29.4, 'crate'); prop(33.5, 26.5, 'crate');
  // player landing zone stays open
  for (let y = 24; y <= 36; y++) for (let x = 0; x <= 8; x++) if (inside(x, y)) reserved[at(x, y)] = 1;

  // city blocks: pack 2x2, 2x1 and 1x1 buildings into free lots
  const free = (x: number, y: number) => inside(x, y) && gnd(x, y) === G.Grass && !reserved[at(x, y)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!free(x, y)) continue;
    if (r() < 0.22) continue; // leave some green lots
    const sizes: [number, number][] = r() < 0.6 ? [[2, 2], [2, 1], [1, 2], [1, 1]] : [[1, 1]];
    for (const [bw, bd] of sizes) {
      let ok = true;
      for (let yy = y; yy < y + bd && ok; yy++) for (let xx = x; xx < x + bw && ok; xx++) if (!free(xx, yy)) ok = false;
      if (!ok) continue;
      const bh = 18 + Math.floor(r() * (bw * bd > 1 ? 6 : 4)) * 9;
      for (let yy = y; yy < y + bd; yy++) for (let xx = x; xx < x + bw; xx++) ground[at(xx, yy)] = G.Walk;
      addB(x, y, bw, bd, bh, 'block', r() < 0.3);
      break;
    }
  }
  // trees on remaining grass, lamps along roads, a few crates and parked trucks
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const g = gnd(x, y);
    if (g === G.Grass && !blocked[at(x, y)] && r() < 0.32) prop(x + 0.3 + r() * 0.4, y + 0.3 + r() * 0.4, 'tree');
    if (g === G.Walk && !blocked[at(x, y)]) {
      const nextToRoad = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => gnd(x + dx, y + dy) === G.Road);
      if (nextToRoad && (x * 7 + y * 3) % 5 === 0) prop(x + 0.5, y + 0.5, 'lamp');
      else if (r() < 0.04) prop(x + 0.5, y + 0.5, 'crate');
    }
  }
  prop(10.5, 14.5, 'truck', Math.PI / 2); prop(26.5, 21.5, 'truck', 0); prop(3.5, 10.5, 'truck', 0);

  const playerStart = { x: 5.5, y: 28.5 };
  const turrets = [{ x: 19.5, y: 20.5 }, { x: 24.5, y: 14.5 }, { x: 33.5, y: 9.2 }];
  for (const t of turrets) {
    prop(t.x - 0.9, t.y + 0.6, 'barrier', 0); prop(t.x + 0.6, t.y - 0.9, 'barrier', Math.PI / 2);
  }
  const tankStart = { x: 35.5, y: 30.5 };
  // keep units' tiles clear of props and blocks
  const clearAround = (p: { x: number; y: number }, rad: number) => {
    for (const q of props) if (Math.hypot(q.x - p.x, q.y - p.y) < rad && q.kind !== 'barrier') q.alive = false;
  };
  clearAround(playerStart, 2.5); clearAround(tankStart, 1.2); turrets.forEach(t => clearAround(t, 0.8));
  return { w, h, ground, blocked: markVoid(blocked, ground), buildings, props: props.filter(p => p.alive), playerStart, turrets, tankStart };
}
function markVoid(blocked: Uint8Array, ground: Uint8Array) {
  for (let i = 0; i < ground.length; i++) if (ground[i] === G.Void || ground[i] === G.Water) blocked[i] = 1;
  return blocked;
}
