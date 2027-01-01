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
// Reusable two-tile-wide/two-tile-deep enemy arrival platform. x/y is
// its outermost rectangle's minimum world coordinate; inward is the unit vector
// pointing into the arena. Both the floor art and spawn positions use this.
export interface ApproachInlet { id: string; x: number; y: number; inward: [number,number] }
export interface GameMap {
  // Azimuth clockwise from map north. Elevation above the horizon, in degrees.
  sun?: import('./sunlight').Sun;
  fortress?: import('./fortress/gate').Gate;
  w: number; h: number;
  ground: Uint8Array; blocked: Uint8Array; height: Uint8Array;
  // tiles on fire right now (1 = burning or about to catch); routes go round them when they can
  hot?: Uint8Array;
  walls: { x: number; y: number; h: 1 | 2 }[];
  buildings: Building[]; props: Prop[]; rocks: { x: number; y: number }[];
  playerStart: { x: number; y: number };
  spawns: Spawn[];
  // Drill identity controls its setup and study UI only. Sensor rules are shared.
  awareness?: import('./awareness').Drill;
  practiceCamp?: {x:number;y:number}; // Free practice defenders wait here for first contact.
  watchRadar?: boolean;
  rangeWaves?: Spawn[][]; // simulator only, including the opening group
  sites: Site[];
  reveal?: boolean;
  // The first two guided exercises keep their existing dim terrain and coaching.
  guidedTerrain?: boolean;
  // An optional shaped terrain silhouette separate from collision and cover.
  island?: Uint8Array;
  theme?: 'desert' | 'garrison' | 'range';
  passive?: boolean; // practice targets stay put and never return fire
  approaches?: ApproachInlet[];
  desert?: {
    key: string; lanes: [number, number, number, number][]; aprons: { x: number; y: number; radius: number }[];
    // Visual-only kit configuration. Scrap styles refer to existing height-2 cells;
    // dressing is drawn into the floor and never participates in collision.
    scrap?: { x:number; y:number; style:number }[];
    drifts?: [number,number,number,number,number][]; // windward base, tapered tip, width
    tracks?: { x:number; y:number }[][]; // cubic haul routes, four controls each
    scrub?: { x:number; y:number }[];
    dressing?: { x:number; y:number; style:number }[];
  };
  // tutorials: salvage crates lying on the map from the start, no dropship at extraction, extraction opening after this many
  // objectives (any of them, optional or not), and wrecks worth more for each limb still attached
  crates?: { x: number; y: number; v: number }[];
  noDrop?: boolean;
  hatch?: { x: number; y: number }; // a ground hatch reinforcements can come up through (Sim.raise)
  needDone?: number;
  limbSalvage?: boolean;
  // Range vehicles use attack orders and tanks expose rear armor.
  lockOn?: boolean;
}
// enemy placements: type, position, group (shares sightings by radio), optional patrol route
export interface Spawn { contactWave?: string; network?: string; satelliteOf?: string; tankClass?: 'Light'|'Heavy'; type: 'roost' | 'radar' | 'turret' | 'tank' | 'Raider' | 'Warlord' | 'Jackal'; x: number; y: number; group: string; patrol?: { x: number; y: number }[]; tough?: number }
// mission sites: destroy buildings, hold a spot, or extract
// kill: take down every enemy of one group (the site follows them around)
export interface Site { id: string; name: string; kind: 'destroy' | 'hold' | 'extract' | 'kill'; x: number; y: number; r: number; optional: boolean; blds: number[]; need: number; grp?: string }

export function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Mission map "Dustline": the squad lands on the west edge. A walled town sits in the middle with a patrolling lance.
// Primary sites: a comms array in the north corner and a fuel depot in the east. Optional: a data core in the south.
// Extraction opens in the far west once both primaries are done.
export const T = { Grass: 0, Dirt: 1, Road: 2, Pad: 3 } as const;
export function makeMap(seed = 7): GameMap {
  const r = rng(seed);
  const w = MW, h = MH, n = w * h;
  const ground = new Uint8Array(n), blocked = new Uint8Array(n), keep = new Uint8Array(n), height = new Uint8Array(n);
  const walls: { x: number; y: number; h: 1 | 2 }[] = [];
  const buildings: Building[] = [], props: Prop[] = [], rocks: { x: number; y: number }[] = [];
  const at = (x: number, y: number) => y * w + x;
  const bld = (x: number, y: number, bw: number, bd: number, bh: number, kind: BKind, hp: number) => {
    for (let yy = y; yy < y + bd; yy++) for (let xx = x; xx < x + bw; xx++) { blocked[at(xx, yy)] = 1; keep[at(xx, yy)] = 1; height[at(xx, yy)] = 3; }
    buildings.push({ x, y, w: bw, d: bd, h: bh, kind, hp, maxHp: hp, alive: true, seed: buildings.length, banner: false });
    return buildings.length - 1;
  };
  const pad = (cx: number, cy: number, rad: number) => {
    for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++)
      if (x >= 0 && y >= 0 && x < w && y < h && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= rad) { ground[at(x, y)] = T.Pad; keep[at(x, y)] = 1; }
  };
  const road = (x0: number, y0: number, x1: number, y1: number) => {
    // L-shaped road: along x first, then y
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) { ground[at(x, y0)] = T.Road; keep[at(x, y0)] = 1; }
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) { ground[at(x1, y)] = T.Road; keep[at(x1, y)] = 1; }
  };
  for (let i = 0; i < 40; i++) {
    const cx = r() * w, cy = r() * h, rad = 1.5 + r() * 3.5;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
      if ((x - cx) ** 2 + (y - cy) ** 2 < rad * rad) ground[at(x, y)] = T.Dirt;
  }
  // central town
  const tx0 = 20, tx1 = 34, ty0 = 20, ty1 = 34;
  for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
    keep[at(x, y)] = 1;
    if ((x - tx0) % 4 === 0 || (y - ty0) % 4 === 0) { ground[at(x, y)] = T.Road; continue; }
    ground[at(x, y)] = T.Pad;
    if (r() < 0.42) { const bh = 14 + Math.floor(r() * 4) * 8; bld(x, y, 1, 1, bh, 'block', 30 + bh); }
  }
  const playerStart = { x: 5.5, y: 28.5 };
  pad(playerStart.x, playerStart.y, 3);
  road(3, 28, tx0, 28);
  // A: comms array (north corner)
  const A = { x: 12, y: 9 };
  road(tx0 + 4, ty0, tx0 + 4, A.y + 1); road(A.x + 1, A.y + 1, tx0 + 4, A.y + 1);
  pad(A.x + 1, A.y + 1, 4.2);
  const mast = bld(A.x, A.y, 2, 2, 120, 'obelisk', 240);
  // B: fuel depot (east corner)
  const B = { x: 46, y: 12 };
  road(tx1, ty0 + 4, B.x, ty0 + 4); road(B.x, ty0 + 4, B.x, B.y + 2);
  pad(B.x + 0.5, B.y + 0.5, 4.5);
  const fuel = [bld(B.x - 2, B.y - 1, 1, 1, 40, 'fuel', 70), bld(B.x + 2, B.y - 2, 1, 1, 40, 'fuel', 70), bld(B.x + 1, B.y + 2, 1, 1, 40, 'fuel', 70)];
  // C: crashed data core (south corner), optional
  const C = { x: 44.5, y: 44.5 };
  road(tx1, ty1 - 4, 44, ty1 - 4); road(44, ty1 - 4, 44, 42);
  pad(C.x, C.y, 3.5);
  // extraction (far west, near the left corner)
  const E = { x: 7.5, y: 48.5 };
  road(4, 30, 4, 46); pad(E.x, E.y, 3.2);
  const spawns: Spawn[] = [
    { type: 'turret', x: 16.5, y: 8.5, group: 'A' }, { type: 'turret', x: 10.5, y: 13.5, group: 'A' }, { type: 'turret', x: 15.5, y: 13.5, group: 'A' },
    { type: 'turret', x: 42.5, y: 15.5, group: 'B' }, { type: 'turret', x: 49.5, y: 10.5, group: 'B' }, { type: 'tank', x: 50.5, y: 16.5, group: 'B' },
    { type: 'Jackal', x: 42.5, y: 46.5, group: 'C' }, { type: 'Raider', x: 46.5, y: 42.5, group: 'C' },
  ];
  const route = [{ x: 22.5, y: 22.5 }, { x: 32.5, y: 22.5 }, { x: 32.5, y: 32.5 }, { x: 22.5, y: 32.5 }];
  spawns.push({ type: 'Raider', x: 24.5, y: 32.5, group: 'town', contactWave:'town-patrol', patrol: route }, { type: 'Warlord', x: 22.5, y: 31.5, group: 'town', contactWave:'town-patrol', patrol: route });
  for (const sp of spawns) pad(sp.x, sp.y, 0.6);
  // walls (medium) and barricades (low): block movement; walls also stop direct fire
  const wall = (x: number, y: number, hh: 1 | 2) => {
    const i = at(x, y); if (blocked[i] || ground[i] === T.Road) return;
    blocked[i] = 1; height[i] = hh; keep[i] = 1; walls.push({ x, y, h: hh });
  };
  // a rectangular compound wall with openings; gaps are [side, from, to] along that side
  const compound = (x0: number, y0: number, x1: number, y1: number, gaps: [string, number, number][]) => {
    const open = (side: string, k: number) => gaps.some(([g, a, b]) => g === side && k >= a && k <= b);
    for (let x = x0; x <= x1; x++) { if (!open('n', x)) wall(x, y0, 2); if (!open('s', x)) wall(x, y1, 2); }
    for (let y = y0 + 1; y < y1; y++) { if (!open('w', y)) wall(x0, y, 2); if (!open('e', y)) wall(x1, y, 2); }
  };
  // comms array: walled in, the way in is from the east road or a narrow south gate
  compound(7, 4, 19, 16, [['e', 9, 11], ['s', 12, 13]]);
  for (const [x, y] of [[21, 8], [21, 12], [14, 18], [17, 12], [10, 11]]) wall(x, y, 1);
  // fuel depot: walled in, one gate facing the south road and a side gap to the west
  compound(41, 6, 53, 19, [['s', 45, 47], ['w', 11, 12]]);
  for (const [x, y] of [[45, 21], [47, 22], [44, 16], [48, 17], [39, 12]]) wall(x, y, 1);
  // sandbags along the roads and around the extraction pad
  for (const [x, y] of [[9, 27], [13, 29], [16, 27], [5, 36], [3, 41], [11, 46], [11, 50], [4, 52], [24, 15], [25, 13], [36, 25], [40, 23], [38, 30], [42, 36], [45, 39]]) wall(x, y, 1);
  // rocks scattered over open ground, kept off roads, pads and sites
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (keep[at(x, y)] || ground[at(x, y)] === T.Road) continue;
    if (r() < 0.03) { blocked[at(x, y)] = 1; height[at(x, y)] = 2; rocks.push({ x, y }); }
  }
  const sites: Site[] = [
    { id: 'A', name: 'Destroy the comms array', kind: 'destroy', x: A.x + 1, y: A.y + 1, r: 4, optional: false, blds: [mast], need: 1 },
    { id: 'B', name: 'Blow the fuel depot', kind: 'destroy', x: B.x + 0.5, y: B.y + 0.5, r: 4, optional: false, blds: fuel, need: 3 },
    { id: 'C', name: 'Recover the data core', kind: 'hold', x: C.x, y: C.y, r: 1.8, optional: true, blds: [], need: 8 },
    { id: 'E', name: 'Extract', kind: 'extract', x: E.x, y: E.y, r: 3, optional: false, blds: [], need: 10 },
  ];
  return { w, h, ground, blocked, height, walls, buildings, props, rocks, playerStart, spawns, sites };
}

// Sandbox "Flank drill" (same fog of war and line of sight as the missions): a small open arena to practise splitting the squad. One heavy enemy mech (the target) guards the
// middle, facing the squad's landing zone. Medium walls make a north and a south lane around it, so one mech can draw its
// fire from the front while another works round behind it. Hits from behind a mech do extra damage (see Sim.REAR).
export function makeSandbox(): GameMap {
  const w = MW, h = MH, n = w * h;
  const ground = new Uint8Array(n), blocked = new Uint8Array(n), height = new Uint8Array(n);
  const walls: { x: number; y: number; h: 1 | 2 }[] = [], rocks: { x: number; y: number }[] = [];
  const at = (x: number, y: number) => y * w + x;
  const r = rng(11);
  for (let i = 0; i < 18; i++) {
    const cx = 10 + r() * 36, cy = 12 + r() * 32, rad = 1 + r() * 2.5;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x - cx) ** 2 + (y - cy) ** 2 < rad * rad) ground[at(x, y)] = T.Dirt;
  }
  const pad = (cx: number, cy: number, rad: number) => {
    for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++)
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= rad) ground[at(x, y)] = T.Pad;
  };
  const wall = (x: number, y: number, hh: 1 | 2) => { const i = at(x, y); if (blocked[i]) return; blocked[i] = 1; height[i] = hh; walls.push({ x, y, h: hh }); };
  const line = (x0: number, y0: number, x1: number, y1: number, hh: 1 | 2) => {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) wall(x, y, hh);
  };
  // the arena: a rough ring of rocks keeps the fight in the middle of the map
  for (let y = 12; y <= 44; y++) for (let x = 10; x <= 46; x++) {
    const edge = x === 10 || x === 46 || y === 12 || y === 44;
    if (edge && r() < 0.8) { blocked[at(x, y)] = 1; height[at(x, y)] = 2; rocks.push({ x, y }); }
  }
  const playerStart = { x: 15.5, y: 28.5 };
  pad(playerStart.x, playerStart.y, 2.5);
  const tx = 30.5, ty = 28.5;
  pad(tx, ty, 1.5);
  // north and south walls split the arena into three lanes; the target stands in the middle one
  line(20, 22, 36, 22, 2); line(20, 34, 36, 34, 2);
  // a wall behind the target with a gap in the middle: the rear lane joins the middle one there
  line(38, 22, 38, 25, 2); line(38, 31, 38, 34, 2);
  // low barricades (shoot over, can't walk through) in front of and behind the target
  for (const [x, y] of [[23, 26], [23, 27], [23, 30], [23, 31], [35, 27], [35, 28], [35, 29]]) wall(x, y, 1);
  // cover in the side lanes
  for (const [x, y] of [[25, 18], [26, 18], [31, 16], [32, 16], [25, 38], [26, 38], [31, 40], [32, 40], [42, 19], [42, 37]]) wall(x, y, 1);
  for (const [x, y] of [[29, 19], [29, 37], [41, 28], [18, 20], [18, 36]]) wall(x, y, 2);
  // the target carries triple armor so a drill lasts long enough to see whether the plan works
  // a few buildings in the side lanes and behind the target: they block a mech's view, so a flanker can stay out of sight on the way round
  const buildings: Building[] = [];
  const bld = (x: number, y: number, bw: number, bd: number, bh: number) => {
    for (let yy = y; yy < y + bd; yy++) for (let xx = x; xx < x + bw; xx++) { const i = at(xx, yy); if (blocked[i]) return; }
    for (let yy = y; yy < y + bd; yy++) for (let xx = x; xx < x + bw; xx++) { blocked[at(xx, yy)] = 1; height[at(xx, yy)] = 3; }
    buildings.push({ x, y, w: bw, d: bd, h: bh, kind: 'block', hp: 30 + bh * 2, maxHp: 30 + bh * 2, alive: true, seed: buildings.length, banner: false });
  };
  bld(27, 19, 2, 2, 30); bld(33, 17, 2, 2, 38); bld(27, 35, 2, 2, 38); bld(33, 38, 2, 2, 30); bld(42, 24, 1, 2, 30); bld(42, 31, 1, 2, 22);
  const spawns: Spawn[] = [{ type: 'Warlord', x: tx, y: ty, group: 'target', tough: 3 }];
  const sites: Site[] = [{ id: 'T', name: 'Take down the target', kind: 'kill', x: tx, y: ty, r: 1, optional: false, blds: [], need: 1, grp: 'target' }];
  return { w, h, ground, blocked, height, walls, buildings, props: [], rocks, playerStart, spawns, sites };
}
// the flank drill: the arena with one tough target of the chosen kind, which plays by the lock-on rules
export type DrillTarget = 'Warlord' | 'tank' | 'turret';
export const DRILL_TARGETS: { id: DrillTarget; name: string; tough: number }[] = [
  { id: 'Warlord', name: 'Warlord', tough: 3 }, { id: 'tank', name: 'Tank', tough: 5 }, { id: 'turret', name: 'Turret', tough: 6 },
];
export function makeDrill(target: DrillTarget): GameMap {
  const m = makeSandbox(), t = DRILL_TARGETS.find(d => d.id === target)!;
  Object.assign(m.spawns[0], { type: t.id, tough: t.tough }); m.lockOn = true;
  return m;
}
export const MISSIONS = { dustline: () => makeMap(), sandbox: makeSandbox } as const;
export type MissionId = keyof typeof MISSIONS;
