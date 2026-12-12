// Fixed-tick simulation. No Phaser here, so it stays deterministic and easy to snapshot later.
import { angDiff } from './iso';
import type { GameMap, Building } from './map';
import { findPath, nearestFree } from './path';

export const TICK = 20, DT = 1 / TICK;
export type Team = 'player' | 'enemy';
export type Kind = 'mech' | 'turret' | 'tank';
export type WKind = 'ballistic' | 'energy' | 'missile';
export type Order = 'idle' | 'move' | 'attack' | 'attackmove';

export interface Weapon { name: string; kind: WKind; range: number; cd: number; t: number; dmg: number; shots: number }
export interface Unit {
  id: number; kind: Kind; team: Team; name: string;
  x: number; y: number; px: number; py: number;
  face: number; pface: number; torso: number; ptorso: number;
  hp: number; maxHp: number; alive: boolean; active: boolean;
  speed: number; turn: number; torsoTurn: number; arc: number; radius: number;
  weapons: Weapon[]; maxRange: number; engage: number;
  order: Order; path: { x: number; y: number }[]; dest: { x: number; y: number } | null;
  target: Unit | null; aim: Unit | null; fire: { x: number; y: number; b: Building | null } | null; repath: number; moving: boolean; stride: number;
}
export interface Proj {
  id: number; kind: WKind; team: Team;
  x: number; y: number; px: number; py: number; z: number; pz: number;
  sx: number; sy: number; tx: number; ty: number; t: number; dur: number; delay: number;
  dmg: number; splash: number; arc: number; done: boolean;
}
export type Ev =
  | { e: 'fire'; u: Unit; w: Weapon }
  | { e: 'beam'; x1: number; y1: number; x2: number; y2: number; hit: boolean; team: Team }
  | { e: 'impact'; x: number; y: number; hit: boolean; kind: WKind }
  | { e: 'death'; u: Unit }
  | { e: 'wake'; u: Unit }
  | { e: 'collapse'; b: Building }
  | { e: 'blast'; x: number; y: number; rad: number }
  | { e: 'bhit'; b: Building };

const W = (name: string, kind: WKind, range: number, cd: number, dmg: number, shots = 1): Weapon => ({ name, kind, range, cd, t: Math.random() * cd * 0.5, dmg, shots });

export class Sim {
  units: Unit[] = []; projs: Proj[] = []; events: Ev[] = [];
  time = 0; nid = 1; result: null | 'win' | 'lose' = null;
  constructor(public map: GameMap) {
    const p = map.playerStart;
    this.add('mech', 'player', 'Warden', p.x, p.y, {
      hp: 340, speed: 1.9, turn: 2.4, torsoTurn: 3.6, arc: 1.9, radius: 0.45,
      weapons: [W('Autocannon', 'ballistic', 7, 0.7, 7), W('Laser', 'energy', 6, 2.2, 15), W('Missile rack', 'missile', 9, 4.5, 6, 4)],
    }).face = 0;
    for (const t of map.turrets) this.add('turret', 'enemy', 'Turret', t.x, t.y, {
      hp: 160, speed: 0, turn: 0, torsoTurn: 1.6, arc: 9, radius: 0.45, weapons: [W('Cannon', 'ballistic', 7.5, 1.4, 9)],
    });
    this.add('tank', 'enemy', 'Tank', map.tankStart.x, map.tankStart.y, {
      hp: 240, speed: 1.5, turn: 1.6, torsoTurn: 2, arc: 9, radius: 0.5, weapons: [W('Tank gun', 'ballistic', 6.5, 2, 15)],
    }).face = Math.PI;
  }
  add(kind: Kind, team: Team, name: string, x: number, y: number, o: Partial<Unit> & { hp: number; weapons: Weapon[] }) {
    const u: Unit = {
      id: this.nid++, kind, team, name, x, y, px: x, py: y, face: 0, pface: 0, torso: 0, ptorso: 0,
      maxHp: o.hp, alive: true, active: team === 'player', speed: 0, turn: 0, torsoTurn: 0, arc: 1, radius: 0.45,
      maxRange: Math.max(...o.weapons.map(w => w.range)), engage: Math.min(...o.weapons.map(w => w.range)) * 0.9, order: 'idle', path: [], dest: null,
      target: null, aim: null, fire: null, repath: 0, moving: false, stride: 0, ...o,
    } as Unit;
    u.ptorso = u.torso = u.pface = u.face;
    this.units.push(u);
    return u;
  }
  get player() { return this.units.filter(u => u.team === 'player'); }
  get enemies() { return this.units.filter(u => u.team === 'enemy'); }
  dist(a: { x: number; y: number }, b: { x: number; y: number }) { return Math.hypot(a.x - b.x, a.y - b.y); }

  // ---- orders ----
  orderMove(u: Unit, x: number, y: number, via: { x: number; y: number }[] = []) {
    const pts = [...via, { x, y }];
    let path: { x: number; y: number }[] = [], cx = u.x, cy = u.y;
    for (const p of pts) { const seg = findPath(this.map, cx, cy, p.x, p.y); if (seg.length) { path = path.concat(seg); const l = seg[seg.length - 1]; cx = l.x; cy = l.y; } }
    u.path = path; u.order = path.length ? 'move' : 'idle'; u.target = null; u.fire = null;
    u.dest = path.length ? path[path.length - 1] : null;
  }
  orderAttack(u: Unit, t: Unit) { u.order = 'attack'; u.target = t; u.fire = null; u.repath = 0; u.dest = null; }
  // force fire: shoot a building or a patch of ground until told otherwise
  orderFire(u: Unit, x: number, y: number) {
    const b = this.buildingAt(Math.floor(x), Math.floor(y));
    u.fire = b ? { x: b.x + b.w / 2, y: b.y + b.d / 2, b } : { x, y, b: null };
    u.order = 'attack'; u.target = null; u.repath = 0; u.dest = null; u.path = [];
  }
  buildingAt(tx: number, ty: number) { return this.map.buildings.find(b => b.alive && tx >= b.x && tx < b.x + b.w && ty >= b.y && ty < b.y + b.d) ?? null; }
  orderAttackMove(u: Unit, x: number, y: number) { this.orderMove(u, x, y); if (u.path.length) u.order = 'attackmove'; }
  orderStop(u: Unit) { u.order = 'idle'; u.path = []; u.target = null; u.fire = null; u.dest = null; }

  // ---- tick ----
  step() {
    if (this.result) return;
    this.time += DT;
    for (const u of this.units) { u.px = u.x; u.py = u.y; u.pface = u.face; u.ptorso = u.torso; }
    for (const p of this.projs) { p.px = p.x; p.py = p.y; p.pz = p.z; }
    for (const u of this.units) if (u.alive) this.think(u);
    for (const p of this.projs) this.moveProj(p);
    this.projs = this.projs.filter(p => !p.done);
    if (!this.enemies.some(u => u.alive)) this.result = 'win';
    else if (!this.player.some(u => u.alive)) this.result = 'lose';
  }

  think(u: Unit) {
    const foes = this.units.filter(o => o.alive && o.team !== u.team);
    if (u.team === 'enemy') this.enemyAI(u, foes);
    if (!u.active) return;
    if (u.target && !u.target.alive) { u.target = null; if (u.order === 'attack' && !u.fire) u.order = 'idle'; }
    if (u.fire?.b && !u.fire.b.alive) { u.fire = null; if (u.order === 'attack') u.order = 'idle'; }
    const spot = u.fire;
    // pick what to shoot: ordered target first, else nearest foe in range
    let aim = u.target;
    if (!aim && !spot) {
      let best = u.maxRange + 0.01;
      for (const f of foes) { const d = this.dist(u, f); if (d < best) { best = d; aim = f; } }
    }
    u.aim = aim;
    // movement
    if (u.speed > 0) {
      const goal = u.target ?? spot;
      if (u.order === 'attack' && goal) {
        const d = this.dist(u, goal);
        if (d > u.engage) { if ((u.repath -= DT) <= 0) { u.path = findPath(this.map, u.x, u.y, goal.x, goal.y); u.repath = 1; } }
        else u.path = [];
      }
      const hold = u.order === 'attackmove' && aim && this.dist(u, aim) <= u.engage;
      u.moving = false;
      if (!hold && u.path.length) this.walk(u);
      else if (!u.path.length && (u.order === 'move' || u.order === 'attackmove')) { u.order = 'idle'; u.dest = null; }
    }
    // torso aim, limited to its twist arc around the legs
    let want = u.face;
    const tgt = aim ?? spot;
    if (tgt) want = Math.atan2(tgt.y - u.y, tgt.x - u.x);
    // standing still with a target outside the torso's twist: turn the legs to face it
    if (tgt && u.speed > 0 && !u.moving && Math.abs(angDiff(u.face, want)) > u.arc * 0.7) {
      const mt = u.turn * DT, dd = angDiff(u.face, want); u.face += Math.max(-mt, Math.min(mt, dd));
    }
    const rel = Math.max(-u.arc, Math.min(u.arc, angDiff(u.face, want)));
    const goal = u.face + rel, d = angDiff(u.torso, goal), mx = u.torsoTurn * DT;
    u.torso += Math.max(-mx, Math.min(mx, d));
    // fire
    for (const w of u.weapons) {
      w.t -= DT;
      if (!tgt || w.t > 0) continue;
      const dist = this.dist(u, tgt);
      if (dist > w.range) continue;
      if (Math.abs(angDiff(u.torso, Math.atan2(tgt.y - u.y, tgt.x - u.x))) > 0.18) continue;
      this.fire(u, w, tgt.x, tgt.y, aim); w.t = w.cd;
    }
  }

  walk(u: Unit) {
    const wp = u.path[0];
    const dx = wp.x - u.x, dy = wp.y - u.y, d = Math.hypot(dx, dy);
    if (d < 0.08) { u.path.shift(); return; }
    const want = Math.atan2(dy, dx), diff = angDiff(u.face, want), mx = u.turn * DT;
    u.face += Math.max(-mx, Math.min(mx, diff));
    // mechs turn in place before striding off; they slow down while turning
    const k = Math.max(0, Math.cos(diff)) ** 3;
    if (Math.abs(diff) < 0.9) {
      const step = Math.min(d, u.speed * DT * k);
      u.x += Math.cos(u.face) * step; u.y += Math.sin(u.face) * step;
      // keep exact track when nearly aligned so mechs don't wobble off the path
      if (Math.abs(diff) < 0.05) { u.x = wp.x - (dx / d) * (d - step); u.y = wp.y - (dy / d) * (d - step); }
      u.stride += step; u.moving = true;
    }
  }

  enemyAI(u: Unit, foes: Unit[]) {
    const near = foes.reduce<Unit | null>((b, f) => (!b || this.dist(u, f) < this.dist(u, b) ? f : b), null);
    if (!near) return;
    const d = this.dist(u, near);
    if (!u.active) {
      const wake = u.kind === 'turret' ? d < 9 : d < 11 || this.enemies.some(e => e.kind === 'turret' && !e.alive);
      if (wake) { u.active = true; this.events.push({ e: 'wake', u }); }
      return;
    }
    if (u.kind === 'tank') {
      if (d > 5) { if ((u.repath -= DT) <= 0) { u.path = findPath(this.map, u.x, u.y, near.x, near.y); u.repath = 1.5; u.order = 'move'; } }
      else { u.path = []; u.order = 'idle'; }
    }
  }

  fire(u: Unit, w: Weapon, txx: number, tyy: number, unit: Unit | null) {
    this.events.push({ e: 'fire', u, w });
    const t = { x: txx, y: tyy };
    const d = this.dist(u, t);
    if (w.kind === 'energy') {
      const hit = Math.random() < 0.9;
      const ex = hit ? t.x : t.x + (Math.random() - 0.5) * 1.6, ey = hit ? t.y : t.y + (Math.random() - 0.5) * 1.6;
      this.events.push({ e: 'beam', x1: u.x, y1: u.y, x2: ex, y2: ey, hit, team: u.team });
      if (hit && unit) this.damage(unit, w.dmg);
      else this.hitBuilding(ex, ey, w.dmg);
      return;
    }
    for (let i = 0; i < w.shots; i++) {
      const spread = w.kind === 'missile' ? 0.9 : 0.55 * (d / w.range);
      const tx = t.x + (Math.random() - 0.5) * spread, ty = t.y + (Math.random() - 0.5) * spread;
      const speed = w.kind === 'missile' ? 7 : 15;
      this.projs.push({
        id: this.nid++, kind: w.kind, team: u.team, x: u.x, y: u.y, px: u.x, py: u.y, z: 0, pz: 0,
        sx: u.x, sy: u.y, tx, ty, t: 0, dur: Math.hypot(tx - u.x, ty - u.y) / speed, delay: i * 0.12,
        dmg: w.dmg, splash: w.kind === 'missile' ? 0.7 : 0.5, arc: w.kind === 'missile' ? 1.4 + Math.random() * 0.6 : 0, done: false,
      });
    }
  }

  moveProj(p: Proj) {
    if (p.delay > 0) { p.delay -= DT; return; }
    p.t += DT;
    const k = Math.min(1, p.t / p.dur);
    p.x = p.sx + (p.tx - p.sx) * k; p.y = p.sy + (p.ty - p.sy) * k; p.z = 4 * p.arc * k * (1 - k);
    if (k < 1) return;
    p.done = true;
    let hit = false;
    for (const u of this.units) {
      if (!u.alive || u.team === p.team) continue;
      if (Math.hypot(u.x - p.x, u.y - p.y) <= p.splash) { this.damage(u, p.dmg); hit = true; if (p.kind !== 'missile') break; }
    }
    if (this.hitBuilding(p.x, p.y, p.dmg)) hit = true;
    this.events.push({ e: 'impact', x: p.x, y: p.y, hit, kind: p.kind });
  }

  // anything that lands on a building's tile chips at it; at zero it collapses into walkable rubble
  hitBuilding(x: number, y: number, dmg: number) {
    const b = this.buildingAt(Math.floor(x), Math.floor(y));
    if (!b) return false;
    b.hp -= dmg;
    if (b.hp <= 0) {
      b.hp = 0; b.alive = false;
      for (let yy = b.y; yy < b.y + b.d; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) this.map.blocked[yy * this.map.w + xx] = 0;
      this.events.push({ e: 'collapse', b });
      if (b.kind === 'fuel') this.explode(b.x + 0.5, b.y + 0.5, 2.3, 45);
    } else this.events.push({ e: 'bhit', b });
    return true;
  }

  damage(u: Unit, n: number) {
    if (!u.alive) return;
    u.hp -= n;
    if (!u.active) { u.active = true; this.events.push({ e: 'wake', u }); }
    if (u.hp <= 0) { u.hp = 0; u.alive = false; u.path = []; u.moving = false; this.events.push({ e: 'death', u }); }
  }

  // fuel tanks go up in a fireball that hurts anything close, including other tanks and buildings
  explode(x: number, y: number, rad: number, dmg: number) {
    this.events.push({ e: 'blast', x, y, rad });
    for (const u of this.units) if (u.alive && Math.hypot(u.x - x, u.y - y) < rad) this.damage(u, dmg);
    for (const b of this.map.buildings) {
      if (!b.alive) continue;
      const cx = b.x + b.w / 2, cy = b.y + b.d / 2;
      if (Math.hypot(cx - x, cy - y) < rad + 0.5) this.hitBuilding(cx, cy, dmg);
    }
  }
  freeSpot(x: number, y: number) { return nearestFree(this.map, x, y); }
}
