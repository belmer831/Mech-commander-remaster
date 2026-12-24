// Placeholder art, drawn in code as chunky iso prisms. Swapped for real pixel art later.
import Phaser from 'phaser';
import { DIRS, TW, TH } from './iso';
import { rng, type Building } from './map';

type P = { x: number; y: number };
export const COL = {
  player: 0x6f93b8, playerDark: 0x3f5a78, playerLite: 0x9fc0de,
  enemy: 0xb4583a, enemyDark: 0x6e3020, enemyLite: 0xdc8a62,
  metal: 0x5b5f63, metalDark: 0x34373a, metalLite: 0x83888c, glass: 0xffd36b,
};

// project a top-down local shape (x forward, y right) facing world angle th into screen offsets
let K = 1; // drawing scale: units are drawn larger so they read on a phone
function proj(pts: P[], th: number): P[] {
  const c = Math.cos(th), s = Math.sin(th);
  return pts.map(p => {
    const wx = p.x * c - p.y * s, wy = p.x * s + p.y * c;
    return { x: (wx - wy) * 0.72 * K, y: (wx + wy) * 0.36 * K };
  });
}
const box = (f0: number, f1: number, s0: number, s1: number): P[] => [{ x: f0, y: s0 }, { x: f1, y: s0 }, { x: f1, y: s1 }, { x: f0, y: s1 }];
const oct = (r: number): P[] => Array.from({ length: 8 }, (_, i) => ({ x: Math.cos(i * Math.PI / 4 + Math.PI / 8) * r, y: Math.sin(i * Math.PI / 4 + Math.PI / 8) * r }));

// a solid prism: side colour extruded downward, then the lit top
function prism(g: Phaser.GameObjects.Graphics, pts: P[], th: number, cx: number, cy: number, elev: number, h: number, top: number, side: number, edge?: number) {
  const pp = proj(pts, th);
  elev = Math.round(elev * K); h = Math.round(h * K);
  g.fillStyle(side);
  for (let k = 0; k < h; k++) g.fillPoints(pp.map(p => ({ x: cx + p.x, y: cy - elev - k + p.y })), true);
  const tp = pp.map(p => ({ x: cx + p.x, y: cy - elev - h + p.y }));
  g.fillStyle(top); g.fillPoints(tp, true);
  if (edge !== undefined) { g.lineStyle(1, edge); g.strokePoints(tp, true, true); }
}
// depth of a part's centre in screen space, so parts draw back-to-front
const depthOf = (pts: P[], th: number) => { const pp = proj(pts, th); return pp.reduce((a, p) => a + p.y, 0) / pp.length; };

function gen(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) {
  if (scene.textures.exists(key)) return;
  const g = scene.add.graphics(); draw(g); g.generateTexture(key, w, h); g.destroy();
}

export const SPR = 144, SPR_CX = 72, SPR_CY = 104; // sprite canvas and ground anchor point

export function makeArt(scene: Phaser.Scene) {
  // town ground tiles: grass, dirt, road, pad
  const tileCols: [number, number][] = [[0x5d6b45, 0x52603c], [0x7a6a4c, 0x6c5d42], [0x55575a, 0x4a4c4f], [0x6d6f6c, 0x626461]];
  tileCols.forEach(([a, b], i) => {
    for (let v = 0; v < 3; v++) gen(scene, `tile${i}_${v}`, TW, TH, g => {
      const r = rng(i * 31 + v * 7 + 1);
      const d = [{ x: TW / 2, y: 0 }, { x: TW, y: TH / 2 }, { x: TW / 2, y: TH }, { x: 0, y: TH / 2 }];
      g.fillStyle(a); g.fillPoints(d, true);
      g.fillStyle(b);
      for (let k = 0; k < 14; k++) {
        const u = r(), w = r(); const x = TW / 2 + (u - w) * TW / 2, y = (u + w) * TH / 2;
        g.fillRect(Math.round(x), Math.round(y), 2, 1);
      }
      if (i === 2) { g.fillStyle(0x8a8c70); if (v === 0) g.fillRect(TW / 2 - 4, TH / 2, 8, 1); }
      g.lineStyle(1, 0x000000, 0.12); g.strokePoints(d, true, true);
    });
  });
  gen(scene, 'rock', 64, 56, g => {
    prism(g, oct(15), 0.3, 32, 46, 0, 10, 0x8a8478, 0x5e594f, 0x4a463e);
    prism(g, oct(8), 1, 26, 40, 8, 8, 0x9a9486, 0x6a655a);
  });
  // ground tiles: grass, road, sidewalk, plaza, yard, helipad, water
  const dia = [{ x: TW / 2, y: 0 }, { x: TW, y: TH / 2 }, { x: TW / 2, y: TH }, { x: 0, y: TH / 2 }];
  const iso = (u: number, v: number) => ({ x: TW / 2 + (u - v) * TW / 2, y: (u + v) * TH / 2 }); // u,v in 0..1 across the tile
  const tileDefs: Record<number, (g: Phaser.GameObjects.Graphics, r: () => number, v: number) => void> = {
    1: (g, r) => { // grass
      g.fillStyle(0x66722c); g.fillPoints(dia, true);
      for (let k = 0; k < 22; k++) { const q = iso(r(), r()); g.fillStyle(r() < 0.5 ? 0x56621f : 0x7c8a36); g.fillRect(Math.round(q.x), Math.round(q.y), 2, 1); }
    },
    2: (g, r) => { // asphalt
      g.fillStyle(0x3f3a47); g.fillPoints(dia, true);
      for (let k = 0; k < 12; k++) { const q = iso(r(), r()); g.fillStyle(r() < 0.5 ? 0x36323e : 0x48434f); g.fillRect(Math.round(q.x), Math.round(q.y), 2, 1); }
    },
    3: (g, r) => { // sidewalk pavers
      g.fillStyle(0x6d6069); g.fillPoints(dia, true);
      g.lineStyle(1, 0x5a4e57, 1);
      for (const t of [0.5]) { const a = iso(t, 0), b = iso(t, 1), c = iso(0, t), d = iso(1, t); g.lineBetween(a.x, a.y, b.x, b.y); g.lineBetween(c.x, c.y, d.x, d.y); }
      for (let k = 0; k < 6; k++) { const q = iso(r(), r()); g.fillStyle(0x7b6e76); g.fillRect(Math.round(q.x), Math.round(q.y), 2, 1); }
    },
    4: (g, r) => { // plaza stone
      g.fillStyle(0x857470); g.fillPoints(dia, true);
      g.lineStyle(1, 0x6f605d, 1);
      for (const t of [0.33, 0.66]) { const a = iso(t, 0), b = iso(t, 1), c = iso(0, t), d = iso(1, t); g.lineBetween(a.x, a.y, b.x, b.y); g.lineBetween(c.x, c.y, d.x, d.y); }
      if (r() < 0.3) { const q = iso(0.5, 0.5); g.fillStyle(0x978580); g.fillRect(q.x - 3, q.y - 1, 6, 2); }
    },
    5: (g, r) => { // concrete yard
      g.fillStyle(0x56505c); g.fillPoints(dia, true);
      for (let k = 0; k < 10; k++) { const q = iso(r(), r()); g.fillStyle(r() < 0.5 ? 0x4b4551 : 0x625c68); g.fillRect(Math.round(q.x), Math.round(q.y), 3, 1); }
      const a = iso(0, 0), b = iso(1, 0); g.lineStyle(1, 0x48424e); g.lineBetween(a.x, a.y, b.x, b.y);
    },
    8: (g) => { // helipad
      g.fillStyle(0x56505c); g.fillPoints(dia, true);
      g.lineStyle(2, 0xe0a83a, 1); const pts = [iso(0.08, 0.08), iso(0.92, 0.08), iso(0.92, 0.92), iso(0.08, 0.92)]; g.strokePoints(pts, true, true);
    },
    6: (g, r) => { // water
      g.fillStyle(0x24607f); g.fillPoints(dia, true);
      for (let k = 0; k < 5; k++) { const q = iso(r(), r()); g.fillStyle(r() < 0.5 ? 0x3d86a6 : 0x1c4d68); g.fillRect(Math.round(q.x), Math.round(q.y), 5, 1); }
    },
  };
  for (const [type, draw] of Object.entries(tileDefs)) for (let v = 0; v < 3; v++)
    gen(scene, `g${type}_${v}`, TW, TH, g => { draw(g, rng(+type * 31 + v * 7 + 1), v); g.lineStyle(1, 0x000000, 0.08); g.strokePoints(dia, true, true); });

  // props
  gen(scene, 'tree', 36, 54, g => {
    g.fillStyle(0x000000, 0.28); g.fillEllipse(18, 48, 26, 10);
    g.fillStyle(0x5a3d2b); g.fillRect(16, 38, 4, 10);
    const tiers: [number, number, number][] = [[34, 15, 12], [25, 12, 11], [16, 9, 10]];
    for (const [y, rad, ht] of tiers) {
      g.fillStyle(0x56651c); g.fillTriangle(18 - rad, y + 4, 18 + rad, y + 4, 18, y - ht);
      g.fillStyle(0x8a9b2e); g.fillTriangle(18 - rad, y + 4, 18 + 1, y + 4, 18, y - ht);
      g.fillStyle(0x6e7f22); g.fillRect(18 - rad + 2, y + 2, rad * 2 - 4, 2);
    }
  });
  gen(scene, 'lamp', 20, 46, g => {
    g.fillStyle(0xffc060, 0.18); g.fillCircle(10, 8, 9);
    g.fillStyle(0x2c2733); g.fillRect(9, 8, 2, 34); g.fillRect(7, 40, 6, 3);
    g.fillStyle(0x2c2733); g.fillRect(6, 4, 8, 3);
    g.fillStyle(0xffc560); g.fillRect(7, 7, 6, 3); g.fillStyle(0xfff0b0); g.fillRect(9, 7, 2, 2);
  });
  gen(scene, 'crate', 40, 36, g => {
    prism(g, box(-9, 9, -9, 9), 0.4, 20, 30, 0, 10, 0xb5642f, 0x7d3f1c, 0x5a2c12);
    prism(g, box(-6, 4, -6, 4), 0.4, 18, 22, 10, 8, 0xc9773a, 0x8c4a22, 0x5a2c12);
  });
  for (const [i, th] of [[0, 0], [1, Math.PI / 2]] as [number, number][]) {
    gen(scene, `barrier_${i}`, 64, 40, g => {
      const pp = [box(-20, 20, -3, 3)];
      prism(g, pp[0], th, 32, 30, 0, 9, 0xe8e0d4, 0x9a8f86, 0x4a443f);
      // orange hazard stripes on top
      for (let k = -18; k < 18; k += 8) prism(g, box(k, k + 4, -3, 3), th, 32, 30, 9, 1, 0xff7a2a, 0xff7a2a);
    });
    gen(scene, `truck_${i}`, 96, 72, g => {
      for (const side of [-1, 1]) for (const f of [-14, 10]) prism(g, box(f - 4, f + 4, side * 9 - 2, side * 9 + 2), th, 48, 50, 0, 6, 0x1e1b22, 0x1e1b22);
      prism(g, box(-22, 10, -10, 10), th, 48, 50, 4, 16, 0xb8452f, 0x7a2a1c, 0x4a1810);
      prism(g, box(12, 24, -9, 9), th, 48, 50, 4, 12, 0x6a6470, 0x45404a, 0x2a262e);
      prism(g, box(18, 24, -7, 7), th, 48, 50, 12, 3, 0xffb050, 0x9a6020);
    });
  }
  gen(scene, 'mast', 30, 96, g => {
    g.lineStyle(2, 0x4a4250); g.lineBetween(8, 92, 14, 8); g.lineBetween(22, 92, 16, 8);
    g.lineStyle(1, 0x5e5566); for (let y = 20; y < 92; y += 10) { const k = (y - 8) / 84; g.lineBetween(14 - 6 * k, y, 16 + 6 * k, y); g.lineBetween(14 - 6 * k, y, 16 + 6 * k, y + 10); }
    g.fillStyle(0xff4a3a); g.fillRect(14, 2, 3, 4);
  });
  gen(scene, 'dish', 56, 64, g => {
    g.fillStyle(0x4a4250); g.fillRect(26, 30, 5, 30); g.fillRect(20, 56, 17, 5);
    g.fillStyle(0x9c939c); g.fillEllipse(26, 24, 40, 30);
    g.fillStyle(0xc9c0c6); g.fillEllipse(23, 22, 30, 22);
    g.fillStyle(0x4a4250); g.fillRect(25, 18, 3, 8); g.fillCircle(26, 17, 3);
  });

  // shadow, puffs, bits
  gen(scene, 'shadow', 64, 32, g => { g.fillStyle(0x000000, 0.35); g.fillEllipse(32, 16, 52, 22); });
  gen(scene, 'puff', 16, 16, g => { g.fillStyle(0xffffff); g.fillCircle(8, 8, 7); });
  // one tongue of flame, drawn in chunky pixel rows: dark orange edge, orange body, yellow core (origin at its foot)
  gen(scene, 'flame', 20, 30, g => {
    const layer = (c: number, al: number, half: number[], y0: number, lean: number) => { g.fillStyle(c, al); half.forEach((w, i) => g.fillRect(10 - w + Math.round(lean * (half.length - i) / half.length), y0 + i * 2, w * 2, 2)); };
    layer(0xd8421a, 0.85, [1, 1, 2, 2, 3, 4, 5, 6, 7, 7, 8, 8, 7, 6, 4], 0, 2);
    layer(0xff8a2a, 0.95, [1, 1, 2, 3, 4, 5, 5, 6, 6, 5, 3], 7, 1);
    layer(0xffd763, 1, [1, 1, 2, 3, 3, 4, 3, 2], 14, 0);
  });
  gen(scene, 'spark', 4, 4, g => { g.fillStyle(0xffffff); g.fillRect(0, 0, 4, 4); });
  // a tiny pilot in an ejection seat: white helmet, dark visor, orange flight suit, grey seat back
  gen(scene, 'pilot', 4, 6, g => {
    g.fillStyle(0x5a5e63); g.fillRect(0, 1, 1, 5); g.fillRect(0, 5, 4, 1);
    g.fillStyle(0xf2efe6); g.fillRect(1, 0, 3, 2);
    g.fillStyle(0x24323a); g.fillRect(3, 1, 1, 1);
    g.fillStyle(0xff8a2a); g.fillRect(1, 2, 3, 3);
  });
  gen(scene, 'tracer', 10, 3, g => { g.fillStyle(0xfff1a8); g.fillRect(0, 0, 10, 3); g.fillStyle(0xffffff); g.fillRect(6, 1, 4, 1); });
  gen(scene, 'rubble', 64, 40, g => {
    const r = rng(99);
    g.fillStyle(0x4a4741); g.fillPoints([{ x: 32, y: 9 }, { x: 62, y: 24 }, { x: 32, y: 39 }, { x: 2, y: 24 }], true);
    for (let k = 0; k < 22; k++) {
      const u = r(), w = r(), x = 32 + (u - w) * 26, y = 24 + (u + w - 1) * 12;
      g.fillStyle([0x7a766c, 0x5e5a52, 0x8f8a7e, 0x3a3833][k % 4]);
      g.fillRect(Math.round(x - 3), Math.round(y - 4 - r() * 4), 4 + Math.round(r() * 5), 3 + Math.round(r() * 3));
    }
  });


  K = 1.45;
  for (let i = 0; i < DIRS; i++) {
    const th = (i / DIRS) * Math.PI * 2;
    for (const team of ['player', 'enemy'] as const) { mechKey(scene, 'legs', team, i, 0); mechKey(scene, 'torso', team, i, 0); }
    // turret gun (on a fixed base)
    gen(scene, `tgun_${i}`, SPR, SPR, g => {
      prism(g, oct(11), th, SPR_CX, SPR_CY, 12, 9, COL.enemy, COL.enemyDark, COL.enemyDark);
      prism(g, box(4, 24, -2.5, 2.5), th, SPR_CX, SPR_CY, 16, 4, COL.metalLite, COL.metalDark);
    });
    // tank hull and turret
    gen(scene, `hull_${i}`, SPR, SPR, g => {
      for (const side of [-1, 1]) prism(g, box(-17, 17, side * 11 - 4, side * 11 + 4), th, SPR_CX, SPR_CY, 0, 7, COL.metal, COL.metalDark, COL.metalDark);
      prism(g, box(-15, 16, -9, 9), th, SPR_CX, SPR_CY, 3, 7, COL.enemy, COL.enemyDark, COL.enemyDark);
    });
    gen(scene, `tturret_${i}`, SPR, SPR, g => {
      const ord = [() => prism(g, box(4, 26, -2, 2), th, SPR_CX, SPR_CY, 13, 3, COL.metalLite, COL.metalDark), () => prism(g, oct(8), th, SPR_CX, SPR_CY, 10, 6, COL.enemyLite, COL.enemyDark, COL.enemyDark)];
      if (Math.sin(th + Math.PI / 4) < 0) ord.forEach(f => f()); else [...ord].reverse().forEach(f => f());
    });
  }
  gen(scene, 'tbase', SPR, SPR, g => { prism(g, oct(16), 0, SPR_CX, SPR_CY, 0, 12, 0x7b7d7a, 0x4d4f4c, 0x3c3e3b); });
  K = 1;
}

// ---------- buildings: chunky multi-tile blocks, HQ, fuel tanks, obelisk ----------
const TONES = [
  [0x7d6b70, 0x5e4f57, 0x4a3d47], // purple grey
  [0x857a74, 0x635952, 0x4c443f], // warm grey
  [0x6f6c78, 0x52505c, 0x3f3d49], // slate
];
export function buildingTex(scene: Phaser.Scene, b: Building, idx: number) {
  const key = `bld${idx}`;
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const extra = 30, Wt = (b.w + b.d) * 32, Ht = (b.w + b.d) * 16 + b.h + extra;
  const ox = b.d * 32, oy = b.h + extra;
  const P = (a: number, c: number, z: number) => ({ x: ox + (a - c) * 32, y: oy + (a + c) * 16 - z });
  const r = rng(b.seed);
  const g = scene.add.graphics();
  const tone = TONES[b.seed % 3];
  const boxAt = (a0: number, c0: number, a1: number, c1: number, z0: number, z1: number, t: number[], edge = 0x2b2530) => {
    g.fillStyle(t[1]); g.fillPoints([P(a0, c1, z1), P(a1, c1, z1), P(a1, c1, z0), P(a0, c1, z0)], true);
    g.fillStyle(t[2]); g.fillPoints([P(a1, c0, z1), P(a1, c1, z1), P(a1, c1, z0), P(a1, c0, z0)], true);
    const top = [P(a0, c0, z1), P(a1, c0, z1), P(a1, c1, z1), P(a0, c1, z1)];
    g.fillStyle(t[0]); g.fillPoints(top, true);
    g.lineStyle(1, edge, 0.9); g.strokePoints(top, true, true);
    g.lineStyle(1, edge, 0.6); g.lineBetween(P(a1, c1, z1).x, P(a1, c1, z1).y, P(a1, c1, z0).x, P(a1, c1, z0).y);
  };
  const windows = (a0: number, c0: number, a1: number, c1: number, z0: number, z1: number, lit: number) => {
    for (let z = z0 + 7; z < z1 - 5; z += 9) {
      for (let a = a0 + 0.14; a < a1 - 0.1; a += 0.22) { const q = P(a, c1, z); win(q.x, q.y, r() < lit); }
      for (let c = c0 + 0.14; c < c1 - 0.1; c += 0.22) { const q = P(a1, c, z); win(q.x + 1, q.y, r() < lit * 0.8); }
    }
  };
  const win = (x: number, y: number, lit: boolean) => {
    g.fillStyle(lit ? 0xf5a53a : 0x2a2230); g.fillRect(Math.round(x), Math.round(y) - 4, 3, 4);
    if (lit) { g.fillStyle(0xffe08a); g.fillRect(Math.round(x) + 1, Math.round(y) - 3, 1, 2); }
  };
  const banner = (a: number, c1: number, zTop: number, len: number, side: 'L' | 'R' = 'L') => {
    const wdt = 0.2;
    const pt = (t: number, z: number) => side === 'L' ? P(a + t, c1 + 0.01, z) : P(c1 + 0.01, a + t, z);
    g.fillStyle(0xc23b2b); g.fillPoints([pt(0, zTop), pt(wdt, zTop), pt(wdt, zTop - len), pt(wdt / 2, zTop - len - 4), pt(0, zTop - len)], true);
    g.fillStyle(0x8a2419); g.fillPoints([pt(wdt - 0.03, zTop), pt(wdt, zTop), pt(wdt, zTop - len), pt(wdt - 0.03, zTop - len)], true);
    g.lineStyle(2, 0xf3e6da, 1);
    for (const k of [0.35, 0.6]) {
      const z = zTop - len * k, m = pt(wdt / 2, z + 3), l = pt(0.04, z - 2), rr = pt(wdt - 0.04, z - 2);
      g.beginPath(); g.moveTo(l.x, l.y); g.lineTo(m.x, m.y); g.lineTo(rr.x, rr.y); g.strokePath();
    }
  };
  const roofJunk = (a0: number, c0: number, a1: number, c1: number, z: number) => {
    const n = Math.max(1, Math.round((a1 - a0) * (c1 - c0) * 2.5));
    for (let k = 0; k < n; k++) {
      const a = a0 + 0.15 + r() * (a1 - a0 - 0.45), c = c0 + 0.15 + r() * (c1 - c0 - 0.45), kind = r();
      if (kind < 0.45) boxAt(a, c, a + 0.22, c + 0.2, z, z + 5, [0x8c7c80, 0x675a62, 0x51464f]);
      else if (kind < 0.75) { const q = P(a + 0.15, c + 0.15, z + 2); g.fillStyle(0x3a3240); g.fillEllipse(q.x, q.y, 14, 7); g.lineStyle(1, 0x6a5e66); g.lineBetween(q.x - 5, q.y, q.x + 5, q.y); g.lineBetween(q.x, q.y - 3, q.x, q.y + 3); }
      else { const q = P(a + 0.1, c + 0.1, z); g.lineStyle(1, 0x3a3240); g.lineBetween(q.x, q.y, q.x, q.y - 14 - r() * 10); g.fillStyle(0xff4a3a); g.fillRect(q.x - 1, q.y - 16 - 4, 2, 2); }
    }
  };
  const e = 0.04, a0 = e, c0 = e, a1 = b.w - e, c1 = b.d - e;
  if (b.kind === 'fuel') {
    const c = P(0.5, 0.5, 0), rx = 22, ry = 11, h = b.h;
    g.fillStyle(0x000000, 0.25); g.fillEllipse(c.x + 4, c.y + 2, rx * 2 + 8, ry * 2 + 4);
    for (let x = -rx; x <= rx; x++) {
      const k = (x + rx) / (rx * 2), shade = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(0xc0b8bc), Phaser.Display.Color.ValueToColor(0x5e5660), 100, k * 100);
      g.fillStyle(Phaser.Display.Color.GetColor(shade.r, shade.g, shade.b));
      const yy = Math.sqrt(1 - (x / rx) ** 2) * ry;
      g.fillRect(c.x + x, c.y - h + yy, 1, h);
    }
    g.fillStyle(0x9e2f24); for (const z of [h * 0.3, h * 0.75]) for (let x = -rx; x <= rx; x++) { const yy = Math.sqrt(1 - (x / rx) ** 2) * ry; g.fillRect(c.x + x, c.y - z + yy, 1, 3); }
    g.fillStyle(0xd6cfd2); g.fillEllipse(c.x, c.y - h, rx * 2, ry * 2);
    g.lineStyle(1, 0x7a7078); g.strokeEllipse(c.x, c.y - h, rx * 2, ry * 2);
    g.fillStyle(0x7a7078); g.fillRect(c.x - 3, c.y - h - 6, 6, 5);
    g.fillStyle(0xff7a2a); g.fillRect(c.x - 6, c.y - h * 0.55 + ry - 2, 12, 5);
  } else if (b.kind === 'obelisk') {
    boxAt(0.15, 0.15, b.w - 0.15, b.d - 0.15, 0, 8, [0xa89892, 0x857571, 0x6a5c59]);
    boxAt(0.55, 0.55, b.w - 0.55, b.d - 0.55, 8, 14, [0xb8a8a2, 0x958581, 0x776966]);
    boxAt(0.78, 0.78, b.w - 0.78, b.d - 0.78, 14, b.h, [0xc8bab4, 0x9c8e8a, 0x7c706d]);
    const tip = P(b.w / 2, b.d / 2, b.h + 14);
    g.fillStyle(0xc8bab4); g.fillPoints([P(0.78, 0.78, b.h), P(b.w - 0.78, 0.78, b.h), tip], true);
    g.fillStyle(0x9c8e8a); g.fillPoints([P(0.78, b.d - 0.78, b.h), P(b.w - 0.78, b.d - 0.78, b.h), tip], true);
    g.fillStyle(0x7c706d); g.fillPoints([P(b.w - 0.78, 0.78, b.h), P(b.w - 0.78, b.d - 0.78, b.h), tip], true);
  } else {
    const t = b.kind === 'hq' ? [0x6f6470, 0x54495a, 0x40364a] : tone;
    const tier = b.h > 40 && b.kind !== 'hq';
    const z1 = tier ? Math.round(b.h * 0.62) : b.h;
    boxAt(a0, c0, a1, c1, 0, z1, t);
    windows(a0, c0, a1, c1, 0, z1, b.kind === 'hq' ? 0.25 : 0.42);
    // lit shopfront at street level
    if (r() < 0.5 || b.kind === 'hq') { const s0 = P(a0 + 0.2, c1, 7), s1 = P(Math.min(a1, a0 + 0.8), c1, 7); g.fillStyle(0xf0a040, 0.9); g.fillPoints([s0, s1, { x: s1.x, y: s1.y + 6 }, { x: s0.x, y: s0.y + 6 }], true); }
    if (tier) {
      const i = 0.22;
      boxAt(a0 + i, c0 + i, a1 - i, c1 - i, z1, b.h, t);
      windows(a0 + i, c0 + i, a1 - i, c1 - i, z1, b.h, 0.4);
      roofJunk(a0 + i, c0 + i, a1 - i, c1 - i, b.h);
    } else roofJunk(a0, c0, a1, c1, z1);
    if (b.kind === 'hq') {
      // garage door glowing on the right face, banners on both faces, a big chevron on the roof edge
      const d0 = P(a1, c0 + 0.5, 0), d1 = P(a1, c0 + 1.4, 0);
      g.fillStyle(0xffb050); g.fillPoints([d0, d1, { x: d1.x, y: d1.y - 22 }, { x: d0.x, y: d0.y - 22 }], true);
      g.fillStyle(0x2b2530); for (let k = 4; k < 22; k += 5) g.lineBetween(d0.x, d0.y - k, d1.x, d1.y - k);
      g.lineStyle(1, 0xc98030); for (let k = 4; k < 22; k += 5) g.lineBetween(d0.x, d0.y - k, d1.x, d1.y - k);
      banner(0.3, c1, b.h - 6, 32); banner(1.6, c1, b.h - 6, 32); banner(0.3, a1, b.h - 6, 30, 'R');
    } else if (b.banner && z1 > 26) banner(a0 + (a1 - a0) * 0.35, c1, z1 - 5, Math.min(30, z1 - 14));
  }
  g.generateTexture(key, Wt, Ht); g.destroy();
  return { key, ox, w: Wt, h: Ht };
}

// town building: a single-tile iso box with lit windows
export function buildingKey(scene: Phaser.Scene, h: number, seed: number) {
  const key = `bld_${h}_${seed % 4}`;
  gen(scene, key, TW, TH + h, g => {
    const r = rng(seed % 4 + h);
    const top = [{ x: 32, y: 1 }, { x: 62, y: 16 }, { x: 32, y: 31 }, { x: 2, y: 16 }];
    const L = [{ x: 2, y: 16 }, { x: 32, y: 31 }, { x: 32, y: 31 + h }, { x: 2, y: 16 + h }];
    const R = [{ x: 32, y: 31 }, { x: 62, y: 16 }, { x: 62, y: 16 + h }, { x: 32, y: 31 + h }];
    const tones = [[0x8d8a80, 0x6e6b62, 0x55534c], [0x7f8a8c, 0x626c6e, 0x4b5355], [0x96876c, 0x756952, 0x5a503f]][seed % 3];
    g.fillStyle(tones[1]); g.fillPoints(L, true);
    g.fillStyle(tones[2]); g.fillPoints(R, true);
    g.fillStyle(tones[0]); g.fillPoints(top, true);
    g.lineStyle(1, 0x2b2a26, 0.8); g.strokePoints(top, true, true);
    for (let row = 10; row < h - 4; row += 9) for (let k = 0; k < 4; k++) {
      const lit = r() < 0.3;
      g.fillStyle(lit ? 0xf3d37a : 0x2c2f33);
      const x = 6 + k * 7, y = 16 + x / 2 + row; g.fillRect(x, y - 1, 3, 3);
      const x2 = 36 + k * 7, y2 = 31 - (x2 - 32) / 2 + row; g.fillStyle(r() < 0.25 ? 0xf3d37a : 0x24272a); g.fillRect(x2, y2 - 1, 3, 3);
    }
  });
  return key;
}

// mission set pieces, drawn to sit on their footprint like the town blocks
export function siteKey(scene: Phaser.Scene, kind: 'fuel' | 'obelisk' | 'core') {
  const key = `site_${kind}`;
  if (scene.textures.exists(key)) return key;
  if (kind === 'core') {
    // a crashed courier pod, half buried, with its data core glowing
    gen(scene, key, 96, 64, g => {
      g.fillStyle(0x000000, 0.3); g.fillEllipse(48, 46, 80, 26);
      g.fillStyle(0x5a5650); g.fillEllipse(48, 40, 70, 30);
      g.fillStyle(0x7a766c); g.fillEllipse(44, 34, 58, 24);
      g.fillStyle(0x3a3834); g.fillEllipse(58, 32, 18, 10);
      g.fillStyle(0x7fdcff, 0.35); g.fillCircle(58, 30, 11);
      g.fillStyle(0x9fe8ff); g.fillRect(55, 24, 6, 9);
      g.lineStyle(2, 0x2c2a26); g.lineBetween(20, 34, 36, 26); g.lineBetween(30, 44, 42, 38);
      g.fillStyle(0x8a8174); g.fillCircle(14, 46, 5); g.fillCircle(82, 44, 4); g.fillCircle(24, 50, 3);
    });
    return key;
  }
  if (kind === 'fuel') {
    gen(scene, key, 64, 76, g => {
      const cx = 32, by = 60, ty = 18, rx = 20, ry = 10;
      g.fillStyle(0x000000, 0.25); g.fillEllipse(cx + 2, by + 2, rx * 2 + 6, ry * 2 + 4);
      g.fillStyle(0x8c5a32); g.fillRect(cx - rx, ty, rx, by - ty); g.fillEllipse(cx, by, rx * 2, ry * 2);
      g.fillStyle(0x6b4226); g.fillRect(cx, ty, rx, by - ty);
      g.fillStyle(0x6b4226); g.slice(cx, by, rx, 0, Math.PI / 2, false); g.fillPath();
      // hazard band
      g.fillStyle(0xe0b040); g.fillRect(cx - rx, ty + 20, rx * 2, 5);
      g.fillStyle(0x2a2420); for (let k = 0; k < 5; k++) g.fillRect(cx - rx + 2 + k * 8, ty + 20, 3, 5);
      g.fillStyle(0xb07a48); g.fillEllipse(cx, ty, rx * 2, ry * 2);
      g.lineStyle(1, 0x3a2618, 0.9); g.strokeEllipse(cx, ty, rx * 2, ry * 2);
      g.fillStyle(0x5a3a22); g.fillRect(cx - 3, ty - 4, 6, 5);
    });
  } else {
    // comms array: concrete plinth, lattice mast, a dish and a warning light
    gen(scene, key, 128, 196, g => {
      const H = 196, base = H - 32, pt = 12;
      const top = [{ x: 64, y: base - 32 - pt }, { x: 124, y: base - pt }, { x: 64, y: base + 30 - pt }, { x: 4, y: base - pt }];
      const L = [{ x: 4, y: base - pt }, { x: 64, y: base + 30 - pt }, { x: 64, y: base + 30 }, { x: 4, y: base }];
      const R = [{ x: 64, y: base + 30 - pt }, { x: 124, y: base - pt }, { x: 124, y: base }, { x: 64, y: base + 30 }];
      g.fillStyle(0x6e6b62); g.fillPoints(L, true); g.fillStyle(0x55534c); g.fillPoints(R, true); g.fillStyle(0x8d8a80); g.fillPoints(top, true);
      g.lineStyle(1, 0x2b2a26, 0.8); g.strokePoints(top, true, true);
      const mx = 64, my = base - pt, tip = 26;
      g.lineStyle(3, 0x4a4f55); g.lineBetween(mx - 22, my - 4, mx - 3, tip); g.lineBetween(mx + 22, my - 4, mx + 3, tip); g.lineBetween(mx, my + 8, mx, tip);
      g.lineStyle(1.5, 0x6a737c);
      for (let k = 0; k < 8; k++) {
        const t0 = k / 8, t1 = (k + 1) / 8, y0 = my - (my - tip) * t0, y1 = my - (my - tip) * t1;
        const w0 = 22 - 19 * t0, w1 = 22 - 19 * t1;
        g.lineBetween(mx - w0, y0, mx + w1, y1); g.lineBetween(mx + w0, y0, mx - w1, y1);
      }
      g.fillStyle(0xc9cfd4); g.fillEllipse(mx + 16, 52, 26, 34); g.fillStyle(0x8d969e); g.fillEllipse(mx + 18, 52, 16, 24);
      g.lineStyle(2, 0x4a4f55); g.lineBetween(mx, 56, mx + 14, 52);
      g.fillStyle(0xff3a2a); g.fillCircle(mx, tip - 4, 4); g.fillStyle(0xffffff, 0.8); g.fillCircle(mx - 1, tip - 5, 1.5);
    });
  }
  return key;
}

// walls (medium height, full tile so neighbours join up) and sandbag barricades (low)
export function wallKey(scene: Phaser.Scene, h: 1 | 2, v: number) {
  const key = `wall${h}_${v % 3}`;
  if (scene.textures.exists(key)) return key;
  if (h === 2) {
    const hh = 24;
    gen(scene, key, TW, TH + hh, g => {
      const top = [{ x: 32, y: 0 }, { x: 64, y: 16 }, { x: 32, y: 32 }, { x: 0, y: 16 }];
      const L = [{ x: 0, y: 16 }, { x: 32, y: 32 }, { x: 32, y: 32 + hh }, { x: 0, y: 16 + hh }];
      const R = [{ x: 32, y: 32 }, { x: 64, y: 16 }, { x: 64, y: 16 + hh }, { x: 32, y: 32 + hh }];
      const t = [[0x9a978c, 0x7a776d, 0x5e5c54], [0x938f84, 0x747166, 0x59574f], [0xa09c90, 0x7f7c71, 0x625f57]][v % 3];
      g.fillStyle(t[1]); g.fillPoints(L, true); g.fillStyle(t[2]); g.fillPoints(R, true); g.fillStyle(t[0]); g.fillPoints(top, true);
      g.lineStyle(1, 0x3a3832, 0.6); g.strokePoints(top, true, true);
      // panel seams and a hazard stripe along the top edge
      g.lineStyle(1, 0x4a4842, 0.7); g.lineBetween(16, 24, 16, 24 + hh); g.lineBetween(48, 24, 48, 24 + hh);
      g.fillStyle(0xd0a040, 0.8); for (let k = 0; k < 4; k++) { g.fillRect(3 + k * 7, 18 + k * 3.5, 3, 3); }
    });
  } else {
    gen(scene, key, TW, TH + 14, g => {
      // a short row of sandbags across the middle of the tile
      const bag = (x: number, y: number) => { g.fillStyle(0x6e6448); g.fillEllipse(x + 1, y + 2, 16, 9); g.fillStyle(0xa8996c); g.fillEllipse(x, y, 16, 9); g.lineStyle(1, 0x5a5038, 0.8); g.strokeEllipse(x, y, 16, 9); };
      for (const [x, y] of [[18, 30], [30, 30], [42, 30], [24, 24], [36, 24]]) bag(x + (v % 2) * 2, y);
      g.fillStyle(0xb8a97a); g.fillEllipse(30 + (v % 2) * 2, 19, 15, 8); g.lineStyle(1, 0x5a5038, 0.8); g.strokeEllipse(30 + (v % 2) * 2, 19, 15, 8);
    });
  }
  return key;
}

// Two small contact patches follow the same facing and stance as sprite feet.
// Keep them on a separate ground texture when the mech jumps.
export function footShadow(scene: Phaser.Scene, i: number) {
  const key = 'feet_' + i;
  if (!scene.textures.exists(key)) {
    const angle = i * Math.PI * 2 / DIRS, old = K;
    K = 1.45;
    gen(scene, key, 96, 72, g => {
      for (const side of [-7,7]) {
        for (const [pad,opacity] of [[3,.09],[1.5,.17],[.4,.29]]) {
          const hw = 4.5 + pad;
          const points = [...box(-7-pad,12+pad,side-hw,side+hw)];
          points.splice(2,0,{x:21+pad,y:side});
          g.fillStyle(0x091012,opacity);
          g.fillPoints(proj(points,angle).map(p => ({x:p.x+48,y:p.y+36})),true);
        }
      }
    });
    K = old;
  }
  return key;
}

// a mech's legs or torso facing direction i. lost: bit 1 = left limb destroyed, bit 2 = right (legs for 'legs', arms for 'torso').
// An intact mech uses the plain key; a damaged one gets a variant drawn the first time it is needed, with the lost limb
// as a short charred stump so the damage stays visible on the map.
const CHAR = 0x2c2826, CHAR_D = 0x1a1817;
export function mechKey(scene: Phaser.Scene, part: 'legs' | 'torso', team: 'player' | 'enemy', i: number, lost: number) {
  const key = lost ? `${part}_${team}_${i}_x${lost}` : `${part}_${team}_${i}`;
  if (scene.textures.exists(key)) return key;
  const th = (i / DIRS) * Math.PI * 2, K0 = K; K = 1.45;
  const [c, d, l] = team === 'player' ? [COL.player, COL.playerDark, COL.playerLite] : [COL.enemy, COL.enemyDark, COL.enemyLite];
  const gone = (side: number) => (lost & (side < 0 ? 1 : 2)) !== 0;
  if (part === 'legs') {
    // pointed feet, shins with team-coloured knee plates on the front, hip with a front plate,
    // so which way the legs face reads at a glance even when the torso is twisted another way
    gen(scene, key, SPR, SPR, g => {
      const parts: { pts: P[]; e: number; h: number; c: number; s: number }[] = [];
      for (const side of [-1, 1]) {
        const y = side * 7;
        if (gone(side)) {
          // a blown-off leg: a scorched foot and a short broken shin
          parts.push({ pts: [{ x: -7, y: y - 4.5 }, { x: 12, y: y - 4.5 }, { x: 21, y }, { x: 12, y: y + 4.5 }, { x: -7, y: y + 4.5 }], e: 0, h: 3, c: CHAR, s: CHAR_D });
          parts.push({ pts: box(-3, 2, y - 2.5, y + 2), e: 3, h: 6, c: 0x4a3a30, s: CHAR_D });
          continue;
        }
        parts.push({ pts: [{ x: -7, y: y - 4.5 }, { x: 12, y: y - 4.5 }, { x: 21, y }, { x: 12, y: y + 4.5 }, { x: -7, y: y + 4.5 }], e: 0, h: 4, c: COL.metal, s: COL.metalDark });
        parts.push({ pts: box(-3, 3, y - 3, y + 3), e: 4, h: 18, c: COL.metalLite, s: COL.metal });
        parts.push({ pts: box(3, 7.5, y - 4, y + 4), e: 10, h: 9, c: l, s: c });
      }
      parts.sort((a, b) => depthOf(a.pts, th) - depthOf(b.pts, th));
      for (const p of parts) prism(g, p.pts, th, SPR_CX, SPR_CY, p.e, p.h, p.c, p.s, COL.metalDark);
      prism(g, box(-6, 6, -10, 10), th, SPR_CX, SPR_CY, 21, 5, COL.metalLite, COL.metalDark, COL.metalDark);
      prism(g, [{ x: 6, y: -7 }, { x: 10, y: 0 }, { x: 6, y: 7 }], th, SPR_CX, SPR_CY, 21, 5, l, d, d);
    });
  } else {
    // body, cockpit, arm guns (a lost arm is a scorched stub at the shoulder). The front must read at a glance: the raised
    // cockpit with its lit canopy sits at the front, a low dark engine pack at the back, and the gun barrels jut out
    // well ahead of the body with dark muzzles.
    gen(scene, key, SPR, SPR, g => {
      const arms = [-1, 1].map(side => ({ pts: gone(side) ? box(-5, 1, side * 13 - 3, side * 13 + 3) : box(-6, 20, side * 15 - 3, side * 15 + 3), side }));
      arms.sort((a, b) => depthOf(a.pts, th) - depthOf(b.pts, th));
      const drawArm = (a: { pts: P[]; side: number }) => {
        if (gone(a.side)) { prism(g, a.pts, th, SPR_CX, SPR_CY, 28, 6, CHAR, CHAR_D, CHAR_D); return; }
        prism(g, a.pts, th, SPR_CX, SPR_CY, 28, 6, COL.metalLite, COL.metalDark, COL.metalDark);
        prism(g, box(20, 25, a.side * 15 - 2, a.side * 15 + 2), th, SPR_CX, SPR_CY, 29, 4, COL.metalDark, 0x1c1e20, 0x1c1e20);
      };
      const body = [{ x: -11, y: -11 }, { x: 8, y: -11 }, { x: 14, y: -5 }, { x: 14, y: 5 }, { x: 8, y: 11 }, { x: -11, y: 11 }];
      const pack = box(-16, -10, -7, 7), packBehind = depthOf(pack, th) < depthOf(body, th);
      const drawPack = () => prism(g, pack, th, SPR_CX, SPR_CY, 24, 10, d, COL.metalDark, COL.metalDark);
      const back = arms[0], front = arms[1];
      drawArm(back);
      if (packBehind) drawPack();
      prism(g, body, th, SPR_CX, SPR_CY, 26, 13, c, d, d);
      if (!packBehind) drawPack();
      // raised cockpit toward the front, with the canopy glass on its front face
      prism(g, box(0, 11, -6, 6), th, SPR_CX, SPR_CY, 39, 5, l, d, d);
      prism(g, box(9, 13, -4.5, 4.5), th, SPR_CX, SPR_CY, 39, 4, COL.glass, 0xa07a2a);
      drawArm(front);
    });
  }
  K = K0;
  return key;
}
