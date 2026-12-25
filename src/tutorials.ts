// Training: nine short staged fights, each teaching one system the game runs on. Every vignette is graded the way a
// mission is: damage ratio (damage dealt to enemy forces per damage the squad sustained) first, then salvage recovered,
// then the vignette's own lesson metric. Three stars: complete it, hit the lesson metric, beat the ratio target.
// Nothing that happens in training comes home: the squad is the vignette's own and no pay or salvage is banked.
import { MW, MH } from './iso';
import { rng, T, type GameMap, type Building, type Spawn, type Site } from './map';
import { makeSandbox } from './map';
import { approachSpawn, desertIsland, FIRST_CONTACT_INLETS } from './desertLayout';
import { findPath, nearestFree } from './path';
import { CHASSIS, DT, LOCS, OVERCHARGE_SECONDS, REAR, type Sim, type Loc, type Unit } from './sim';
import { HARDPOINTS } from './items';
import { defaultBehavior } from './behavior';
import type { RosterMech } from './campaign';
import { ensureReportCss } from './sandboxReport';

export type TutId = 'tut0' | 'tut1' | 'tut2' | 'tut3' | 'tut4' | 'tut5' | 'tut6' | 'tut7' | 'tut8' | 'tut9';
type Chassis = 'Warden' | 'Kestrel' | 'Bastion';
interface SquadDef { c: Chassis; at: [number, number]; load?: (string | null)[]; armor?: Partial<Record<Loc, number>>; hold?: boolean }
// per-run scratch a vignette's tracker keeps (first shots, wakes, ability pay-offs...)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type TutState = Record<string, any>;
export interface Checkpoint { sim: string; base: number }
export interface TutDef {
  id: TutId; n: number; title: string; teaches: string; steps: string[]; hint: string;
  squad: SquadDef[]; map: () => GameMap; ratio: number;
  lesson: { name: string; target: string; tip: string };
  setup?: (s: Sim, st: TutState) => void;
  // runs after every battle tick, while that tick's events are still on s.events
  track?: (s: Sim, st: TutState) => void;
  lessonVal: (s: Sim, st: TutState) => { v: string; ok: boolean };
  rearArcs?: boolean;
  // pick the vignette up from its checkpoint (st.mark) after a lost fight; the sim itself has been loaded from mark.sim
  resume?: (st: TutState, mark: Checkpoint) => void;
  // a guided vignette: what to show the player right now, worked out from the state of the battle (see Coach).
  // It opens with nothing selected, and the controls it doesn't teach are hidden.
  coach?: (s: Sim, v: CoachView, part: number, st: TutState) => Coach;
}
// one instruction on screen: which part of the lesson it belongs to, what to tap (a spot or unit on the map, or a button),
// and, when a new part (or a new step within it) begins, whether to stop or run time and where to turn the camera.
// point: a part of the squad bar to look at, not tap; shield: keep this mech's cover visible; powers: show the selected mechs' ability buttons; heat: show the Wait button; rear: show the enemies' rear arcs while time runs too; select: pick this mech when the step begins; free: the player is on their own (no panel unless there is text, and the objective pins show); pin: show the pin of this objective, though it has not started; clock: seconds to show next to the title; next: a button in the panel itself; report: show this mech's damage
export interface Coach { part: number; parts: number; title: string; text: string; step?: string; at?: { x: number; y: number }; btn?: string; point?: string; shield?: Unit; powers?: boolean; heat?: boolean; rear?: boolean; free?: boolean; pin?: string; clock?: number; select?: Unit; next?: { label: string; go: () => void }; report?: Unit; pause?: boolean; run?: boolean; look?: { x: number; y: number } }
// armed: the mech whose ability is waiting for a spot on the map
export interface CoachView { paused: boolean; selected: Unit[]; armed?: Unit | null }

// every vignette is a small walled arena in the middle of the usual 56x56 grid; layouts below use arena coordinates
const X0 = 10, Y0 = 14;
const L = (x: number, y: number) => ({ x: x + X0, y: y + Y0 });
function arena(W: number, H: number, seed: number) {
  const w = MW, h = MH, n = w * h, at = (x: number, y: number) => (y + Y0) * w + (x + X0);
  const ground = new Uint8Array(n), blocked = new Uint8Array(n), height = new Uint8Array(n);
  const walls: { x: number; y: number; h: 1 | 2 }[] = [], rocks: { x: number; y: number }[] = [], buildings: Building[] = [];
  const r = rng(seed);
  for (let i = 0; i < 10; i++) {
    const cx = r() * W, cy = r() * H, rad = 1 + r() * 2;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x - cx) ** 2 + (y - cy) ** 2 < rad * rad) ground[at(x, y)] = T.Dirt;
  }
  // a ring of rocks keeps the fight inside the arena
  for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) if (x === -1 || y === -1 || x === W || y === H) {
    blocked[at(x, y)] = 1; height[at(x, y)] = 2; rocks.push({ x: x + X0, y: y + Y0 });
  }
  const B = {
    W, H,
    wall(x: number, y: number, hh: 1 | 2) { const i = at(x, y); if (blocked[i]) return; blocked[i] = 1; height[i] = hh; walls.push({ x: x + X0, y: y + Y0, h: hh }); },
    line(x0: number, y0: number, x1: number, y1: number, hh: 1 | 2) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) B.wall(x, y, hh);
    },
    // an opening in the ring on its left side, rows y0 to y1, with a walled-in lane outside it for enemies to drive in from
    gate(y0: number, y1: number, len: number) {
      for (let y = y0; y <= y1; y++) {
        blocked[at(-1, y)] = height[at(-1, y)] = 0; rocks.splice(rocks.findIndex(q => q.x === X0 - 1 && q.y === y + Y0), 1);
        for (let x = -1 - len; x < 2; x++) ground[at(x, y)] = T.Dirt;
      }
      for (let x = -2 - len; x < -1; x++) for (let y = y0 - 1; y <= y1 + 1; y++) if (x === -2 - len || y < y0 || y > y1) { blocked[at(x, y)] = 1; height[at(x, y)] = 2; rocks.push({ x: x + X0, y: y + Y0 }); }
    },
    bld(x: number, y: number, bw: number, bd: number, bh = 30, kind: Building['kind'] = 'block', hp = 30 + bh * 2) {
      for (let yy = y; yy < y + bd; yy++) for (let xx = x; xx < x + bw; xx++) { blocked[at(xx, yy)] = 1; height[at(xx, yy)] = 3; }
      buildings.push({ x: x + X0, y: y + Y0, w: bw, d: bd, h: bh, kind, hp, maxHp: hp, alive: true, seed: buildings.length, banner: false });
      return buildings.length - 1;
    },
    pad(cx: number, cy: number, rad: number) {
      for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++)
        if (x >= 0 && y >= 0 && x < W && y < H && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= rad) ground[at(x, y)] = T.Pad;
    },
    road(x0: number, y0: number, x1: number, y1: number) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) ground[at(x, y)] = T.Road;
    },
    done(o: { start: [number, number]; spawns: Spawn[]; sites: Omit<Site, 'blds' | 'need'>[] & { blds?: number[]; need?: number }[] | (Partial<Site> & { id: string })[]; crates?: [number, number, number][]; extra?: Partial<GameMap> }): GameMap {
      const sp = o.spawns.map(s => ({ ...s, ...L(s.x, s.y), patrol: s.patrol?.map(p => L(p.x, p.y)) }));
      const sites = (o.sites as Partial<Site>[]).map(s => ({ name: '', kind: 'kill', r: 1, optional: false, blds: [], need: 1, ...s, ...L(s.x ?? 0, s.y ?? 0) }) as Site);
      return {
        w, h, ground, blocked, height, walls, buildings, props: [], rocks, playerStart: L(o.start[0], o.start[1]), spawns: sp, sites,
        crates: (o.crates ?? []).map(([x, y, v]) => ({ ...L(x, y), v })), ...o.extra,
      };
    },
  };
  return B;
}
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
// the enemies of one group
const grp = (s: Sim, g: string) => s.enemies.filter(e => e.group === g);

// First contact, in arena coordinates: the Kestrel's first marker (to the right on screen: +x, -y), the gun turret, the Kestrel's spot at the wall, the tank,
// and the hatch the Bastion comes up through. The Bastion's missiles reach the tank from the hatch, but it stands well beyond
// its own sight (8.5 tiles): only the Kestrel can spot the tank.
// The cover beats play north of the wall: a barricade, the spots either side of it, and where the two light tanks wait, each
// out of the Kestrel's sight (10 tiles) when it is put there.
// The power beats: a tank drives up from the south to the spot across the wall from the barricade (more than 5 tiles from the
// Bastion, where a tank would stop by itself), and an enemy mech waits in the far corner. nearN and nearS are in jumping distance of it.
const entry=(id:string,lane=0)=>approachSpawn(FIRST_CONTACT_INLETS.find(a=>a.id===id)!,lane);
const FIRST: Record<'a' | 'turret' | 'wall' | 'tank' | 'hatch' | 'left' | 'right' | 'east' | 'west' | 'south' | 'raid' | 'corner' | 'nearN' | 'nearS', [number, number]> = {
  south: entry('east-raid'), raid: [17.6, 11.8], corner: entry('south-raider'), nearN: [15.5, 6.5], nearS: [15.5, 15.5],
  left: [13.5, 5.5], right: [15.5, 5.5], east: entry('east-light'), west: entry('west-light'),
  a: [12, 20], turret: [20, 15.5], wall: [9.5, 10.5], tank: [10, 5], hatch: [13, 15] };
// where the long wall is only sandbag high: either side of the lookout spot, and never between the lookout and the tank
const FIRST_LOW = [6, 7, 11, 12];
// the side of the barricade (at x = 14) that has it between the Kestrel and this tank, wherever the tank has got to: the middle
// of its three tiles, or the next one along if the Bastion is standing there
const shelter = (s: Sim, e: Unit) => {
  const [x, y] = e.x > X0 + 14.5 ? FIRST.left : FIRST.right, spots = [y, y - 1, y + 1].map(v => L(x, v));
  return spots.find(p => s.player.slice(1).every(u => dist(u, p) > 0.95)) ?? spots[0];
};
// a mech standing still with something between it and this enemy that hides at least its legs and torso, wherever that is
const covered = (s: Sim, u: Unit, e: Unit) => !u.path.length && (s.coverInfo(u, e.x, e.y)?.parts.length ?? 0) >= 3;
// a spot behind a mech, going by where its torso points: inside its rear arc and in laser range
const behind = (s: Sim, e: Unit) => { const f = nearestFree(s.map, e.x - Math.cos(e.torso) * 3, e.y - Math.sin(e.torso) * 3); return f ? { x: f.x + 0.5, y: f.y + 0.5 } : { x: e.x, y: e.y }; };
// where a jump at this unit should land: the free tile next to it that is nearest the jumper, close enough for the landing to hurt it
const beside = (s: Sim, e: Unit, u: Unit) => {
  const out: { x: number; y: number }[] = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = Math.floor(e.x) + dx, y = Math.floor(e.y) + dy, p = { x: x + 0.5, y: y + 0.5 };
    if (!s.map.blocked[y * s.map.w + x] && dist(p, e) > 0.8 && dist(p, e) < 1.3) out.push(p);
  }
  return out.sort((a, b) => dist(a, u) - dist(b, u))[0] ?? { x: e.x, y: e.y };
};
// an enemy mech that has lost its gun walks right up to its target. The ones here stop 5 tiles short, or they would end up at the
// Bastion's feet, where its missiles can't touch them (and neither could a Raider with only missiles left touch it)
const standOff = (e: Unit, b: Unit) => { if (dist(e, b) < 5) e.path = []; };
// the armor the squad has left (a lost mech has none)
const squadHp = (s: Sim) => s.player.reduce((a, u) => a + (u.alive ? u.hp : 0), 0);
// First contact's last fight, with nobody holding the player's hand: some time to get ready, a wave, and then whatever salvage
// is left. All of it drives in through one opening the player is told about, tanks first, and the mechs only once those are
// dead. So there is a front to set up against, with sandbags facing it at a safe distance, and enemies that are busy with one mech have their back to the other.
// It works on group names and not on remembered units, so it can start from a saved checkpoint.
const PREP_S = 45;
const GATE = L(-0.5, 10);
// quiet between the last tank and the mechs
const BREATHER_S = 6;
function finale(s: Sim, st: TutState) {
  const [, , , , , , W, Z] = s.objectives;
  if (!st.mark) {
    // no more training wheels: parts can be lost now. The squad is patched up first, so that earlier mistakes don't decide this.
    for (const u of s.player) {
      u.guard = undefined; u.abT = 0; u.heat = u.shutdown = 0; u.ventFrom = undefined; u.ventCD = 0; u.hot = false; u.sink = CHASSIS[u.name as Chassis].sink;
      if (u.alive) { for (const l of LOCS) { const q = u.parts![l]; q.hp = Math.max(q.hp, q.max * 0.8); } u.hp = LOCS.reduce((a, l) => a + u.parts![l].hp, 0); }
    }
    W.x = GATE.x; W.y = GATE.y;
    st.base = squadHp(s); st.mark = { sim: s.save(), base: st.base } satisfies Checkpoint;
  }
  const add = (type: Spawn['type'], i: number, o: Partial<Unit>, k: number, tough?: number) => {
    const u = s.spawn({ type, ...L(...entry('west-wave',i)), group: 'wave', tough });
    Object.assign(u, { active: true, hunts: true, ...o }); for (const w of u.weapons) w.dmg = Math.max(1, Math.round(w.dmg * k));
  };
  if (!st.t0) {
    if (!st.ready) return;
    st.eta = (st.eta ?? PREP_S) - DT;
    if (st.eta > 0) return;
    for (const i of [0, 1]) add('tank', i, { name: 'Tank', hp: 100, maxHp: 100 }, 0.34);
    W.active = true; st.t0 = s.time;
  }
  const up = grp(s, 'wave').filter(e => e.alive);
  for (const e of up) if (e.kind === 'mech' && e.target && s.lof(e, e.x, e.y, e.target)) standOff(e, e.target);
  // the objective is kept here and not by the sim, which would call it done when the tanks are dead
  if (!W.done) {
    W.need = 4; W.prog = grp(s, 'wave').length - up.length; if (up[0]) { W.x = up[0].x; W.y = up[0].y; } else { W.x = GATE.x; W.y = GATE.y; }
    if (up.length) return;
    st.clear ??= s.time;
    if (!st.second) {
      if (s.time - st.clear < BREATHER_S) return;
      st.second = s.time; add('Raider', 0, {}, 0.34, 0.55); add('Jackal', 1, {}, 0.34, 0.7); return;
    }
    W.done = true; s.events.push({ e: 'obj', o: W });
  }
  Z.active = true; if (s.crates[0]) { Z.x = s.crates[0].x; Z.y = s.crates[0].y; }
  if (!Z.done && (st.finish || !s.crates.length)) { Z.done = true; Z.prog = Z.need; s.events.push({ e: 'obj', o: Z }); }
}
const BASTION: SquadDef = { c: 'Bastion', at: FIRST.hatch, load: [null, null, 'lrm'], hold: true };
// ---------------------------------------------------------------------------------------------------------------
export const TUTS: Record<TutId, TutDef> = {
  // First: one guided encounter with all the basics, on one mech. Plan and Execute, a first kill, what damage does, then a
  // target too big for one mech: the Kestrel spots a tank over a wall and the Bastion comes up through a hatch to shell it.
  // Then cover, on the same map: a light tank from the right, and a second one from behind, with one barricade between them.
  // Then powers: the Kestrel jumps the wall onto a tank that is shelling the Bastion, and the Bastion overcharges to stop a mech.
  // Last, a Warlord takes on the Bastion: the Kestrel overheats shooting at it, cools down with Wait, and then gets behind it.
  tut0: {
    id: 'tut0', n: 1, title: 'First contact', teaches: 'Plan, Execute, attacking, damage, spotting for missiles, cover, powers, heat, and hitting from behind',
    steps: [
      'Plan a walk for your Kestrel, then execute it.',
      'Destroy a gun turret, and check what it did to you.',
      'Find the target that is too big for one mech.',
      'Call in the Bastion and hit it over the wall.',
      'Take cover from what comes next, and mind which side it protects.',
      'Use each mech\'s power to save the Bastion.',
      'Beat a heavy mech: keep your cool, and get behind it.',
      'Then an attack wave, and no more help.',
    ],
    hint: 'Follow the gold marker.',
    squad: [{ c: 'Kestrel', at: [8, 25], hold: true }],
    map: () => {
      const B = arena(22, 28, 20);
      B.pad(8, 25, 2.6); // the wall drops to sandbags in two places: a Light mech there has cover, and a line of fire to the other side
      for (const x of FIRST_LOW) B.wall(x, 9, 1);
      B.line(3, 9, 4, 9, 2); B.line(8, 9, 10, 9, 2); B.line(14, 9, 16, 9, 2);
      B.line(7, 13, 7, 15, 1); B.wall(15, 23, 1); B.wall(4, 20, 1); B.bld(1, 1, 2, 2, 34);
      B.line(14, 4, 14, 6, 1);
      return desertIsland(B.done({
        start: [8, 25],
        spawns: [{ type: 'turret', x: FIRST.turret[0], y: FIRST.turret[1], group: 'gun' }, { type: 'tank', x: FIRST.tank[0], y: FIRST.tank[1], group: 'tk' }],
        sites: [
          { id: 'G', name: 'Destroy the gun turret', kind: 'kill', x: FIRST.turret[0], y: FIRST.turret[1], grp: 'gun' },
          { id: 'T', name: 'Destroy the heavy tank', kind: 'kill', x: FIRST.tank[0], y: FIRST.tank[1], grp: 'tk' },
          { id: 'S', name: 'Recover its salvage', kind: 'destroy', x: FIRST.tank[0], y: FIRST.tank[1] },
          { id: 'C', name: 'Stop the light tanks', kind: 'kill', x: FIRST.left[0], y: FIRST.left[1], grp: 'light' },
          { id: 'P', name: 'Defend the Bastion', kind: 'kill', x: FIRST.hatch[0], y: FIRST.hatch[1], grp: 'raid' },
          { id: 'W', name: 'Destroy the Warlord', kind: 'kill', x: FIRST.hatch[0], y: FIRST.hatch[1], grp: 'boss' },
          { id: 'A', name: 'Survive the attack wave', kind: 'destroy', x: FIRST.hatch[0], y: FIRST.hatch[1] },
          { id: 'Z', name: 'Collect what is left', kind: 'destroy', x: FIRST.hatch[0], y: FIRST.hatch[1] },
        ],
        extra: { noDrop: true, hatch: L(...FIRST.hatch) },
      }), X0, Y0);
    },
    setup(s, st) {
      const k = s.player[0], [gun, tank] = s.enemies;
      for (const o of s.objectives.slice(1)) o.active = false;
      // the first fight always leaves a mark and never a lost limb: the turret has the armor to land a few hits before it falls.
      // (No enemy in this level is ever held alive for its lesson: a hit that does nothing looks like a bug. They have the armor
      // to last through it at a normal pace, and the level moves on if they fall sooner.)
      k.guard = 0.4; st.hits = 0;
      k.sink = 32; // heat is a later lesson: no overheat warning in the middle of this one, torso damage or not
      gun.name = 'Gun turret'; gun.hp = gun.maxHp = 110;
      s.onHurt = (u, _n, _x, _y, from) => { if (u === k && from === 'enemy' && u.alive) st.hits++; };
      // dug in behind the wall. It takes the Bastion, or a Kestrel that trades shots with it through one of the low spots
      tank.name = 'Heavy tank'; tank.cls = 'Heavy'; tank.speed = 0; tank.hp = tank.maxHp = 130;
    },
    ratio: 3.5,
    lesson: { name: 'Minimize losses', target: 'Lose less than 35% of the squad\'s armor to the attack wave', tip: 'Before the wave comes, put the Kestrel behind the sandbags that face the opening and give the Bastion room to fire. When it does, take on one enemy at a time.' },
    track(s, st) {
      // what there is to pick up grows with every enemy that shows up
      st.salvageMax = s.salvage + s.crates.reduce((a, c) => a + c.v, 0) + s.enemies.reduce((a, e) => a + (e.alive ? s.wreckValue(e) : 0), 0);
      if (st.prep) return finale(s, st);
      const [gun, tank] = s.enemies, o = s.objectives, k = s.player[0];
      const crateOf = (e: Unit) => s.crates.find(c => dist(c, e) < 0.1);
      if (!gun.alive) st.loot ??= crateOf(gun); if (!tank.alive) st.prize ??= crateOf(tank);
      for (const ev of s.events) if (ev.e === 'fire' && ev.u === s.player[1]) st.salvo ??= s.time;
      // let the turret's wreck burn a moment before time stops for the damage report
      if (!gun.alive) st.calm = (st.calm ?? 0) + DT;
      if (!o[1].active && s.teamSees('player', tank)) o[1].active = true;
      // a player who gets the tank without the Bastion has found another way to do it. The Bastion comes up all the same.
      if (!tank.alive && !st.called) { st.solo = (st.solo ?? 0) + DT; if (st.solo > 1.5) { st.called = true; s.raise(squadOf(BASTION), L(...FIRST.hatch).x, L(...FIRST.hatch).y); } }
      // the salvage objective: done once the wreck's crate has been picked up
      if (!tank.alive) o[2].active = true;
      if (!o[2].done && !tank.alive && !s.crates.includes(st.prize)) { o[2].done = true; o[2].prog = o[2].need; s.events.push({ e: 'obj', o: o[2] }); }
      if (!o[2].done || !s.player[1] || gun.alive) return;
      // cover: each light tank waits out of sight until its turn
      const at = (e: Unit) => covered(s, k, e) || (!k.path.length && dist(k, shelter(s, e)) < 0.9);
      const light = (p: [number, number], name: string) => {
        const e = s.spawn({ type: 'tank', ...L(...p), group: 'light' });
        Object.assign(e, { name, hp: 150, maxHp: 150, speed: 0, active: true });
        e.weapons[0].dmg = 7; return e;
      };
      if (!st.one) {
        // Both tutorial mechs are needed for the upcoming ability lessons.
        // The Bastion can collect the salvage itself and end up in the
        // flanker lane, so give it the same training armor floor as Kestrel.
        s.player[1].guard = 0.4;
        st.one = light(FIRST.east, 'Light tank'); st.cov = { ...s.cov }; o[3].active = true;
      }
      const one: Unit = st.one, stopped = s.cov.blocked - st.cov.blocked;
      if (at(one)) st.took = true;
      st.wait1 = (st.wait1 ?? 0) + DT;
      if (!st.two && (at(one) || !one.alive || stopped >= 2 || st.wait1 > 15)) {
        one.speed = 1.5;
        // Never pick a hidden spawn across the long wall. The whole point
        // is a west-to-east reversal around this one north-side barricade.
        st.two = light(FIRST.west, 'Light tank');
        st.two.held = true;
        st.two.approach = L(11.5, 5.5);
      }
      const two: Unit | undefined = st.two; if (!two) return;
      if (one.alive) { st.first = stopped; return; }
      st.lull = (st.lull ?? 0) + DT;
      if (st.lull > 1.5) { two.speed = 2; two.held = false; }
      // Approach far enough for the Kestrel to shoot from the far side
      // of the barricade, even if the Bastion is closer. Ordinary nearest-
      // mech pursuit would stop beside the Bastion, out of laser range.
      // A player fighting elsewhere can still draw the tank into pursuit.
      if (st.lull > 15 && !at(two)) two.approach = undefined;
      if (s.events.some(ev => ev.e === 'fire' && ev.u === two)) st.flanked = true;
      if (at(two) && st.flanked) st.turned = true;
      if (two.alive) return;
      // powers: a tank gets to the Bastion with the wall between it and the Kestrel, then an enemy mech comes for it too
      const b = s.player[1];
      if (!st.tank) {
        st.covEnd = { ...s.cov }; o[4].active = true;
        for (const u of s.player) { u.abT = 0; u.guard = 0.4; }
        const t: Unit = st.tank = s.spawn({ type: 'tank', ...L(...FIRST.south), group: 'raid' }), m: Unit = st.mech = s.spawn({ type: 'Raider', ...L(...FIRST.corner), group: 'raid', tough: 0.6 });
        Object.assign(t, { name: 'Tank', hp: 170, maxHp: 170, speed: 0 }); t.weapons[0].dmg = 3;
        Object.assign(m, { name: 'Raider', speed: 0 }); for (const w of m.weapons) w.dmg = Math.ceil(w.dmg * 0.3);
        // with one arm gone it would back off to missile range and stay there, just out of the Bastion's sight: it comes close and stays in the fight
        m.weapons = m.weapons.filter(w => w.kind !== 'missile'); m.retreated = true; m.maxRange = 7; m.engage = 5;
      }
      const t: Unit = st.tank, m: Unit = st.mech;
      for (const ev of s.events) {
        if (ev.e === 'land' && ev.u === k && t.alive && dist(k, t) < 2) st.landed = true;
        if (ev.e === 'ability' && ev.u === b && st.met) st.charged = true;
        if (ev.e === 'fire' && ev.u === b && b.over > 0) st.fast = (st.fast ?? 0) + 1;
      }
      st.wait = (st.wait ?? 0) + DT;
      if (t.alive) {
        // it drives where the lesson needs it (its own AI would go for the nearest mech), stops there and opens up on the Bastion
        if (!st.drive && st.wait > 1) { st.drive = true; t.speed = 2.4; t.active = true; t.path = findPath(s.map, t.x, t.y, L(...FIRST.raid).x, L(...FIRST.raid).y); t.order = 'move'; }
        if (st.drive && !st.raid) { t.repath = 9; if (!t.path.length) { t.speed = 0; st.raid = true; st.land = beside(s, t, k); } }
        return;
      }
      st.lull2 = (st.lull2 ?? 0) + DT;
      if (st.lull2 > 1.5 && !m.speed) { m.speed = 1.9; m.active = true; b.abT = 0; }
      // it is after the Bastion (its own AI could pick the Kestrel instead)
      if (m.speed && m.alive) { m.retreatT = 9; if (m.target !== b) s.orderAttack(m, b); standOff(m, b); }
      if (!st.met && s.teamSees('player', m) && (dist(b, m) < 9 || s.events.some(ev => ev.e === 'fire' && ev.u === m))) st.met = true;
      if (m.alive) return;
      // the Warlord: heat first, then its back. It comes from the first of these corners nobody is watching.
      if (!st.boss) {
        o[5].active = true;
        const from = ['south-boss','south-raider','east-raid','west-light'].map(id=>L(...entry(id)));
        const w: Unit = st.boss = s.spawn({ type: 'Warlord', ...(from.find(p => s.player.every(u => dist(u, p) > s.sight(u) + 0.5)) ?? from[0]), group: 'boss', tough: 1 });
        Object.assign(w, { speed: 0, active: true }); for (const g of w.weapons) g.dmg = Math.ceil(g.dmg * 0.2);
        w.torso = w.ptorso = w.face = w.pface = Math.atan2(b.y - w.y, b.x - w.x);
        k.sink = CHASSIS.Kestrel.sink; // heat counts from here on
      }
      const w: Unit = st.boss;
      if (!w.alive) { st.over = (st.over ?? 0) + DT; if (st.over > 2.5) { st.prep = true; finale(s, st); } return; }
      st.lull3 = (st.lull3 ?? 0) + DT;
      if (st.lull3 > 1.5) {
        // it is after the Bastion and nobody else (its own AI would turn on whoever is nearest), so its back stays open
        w.speed = CHASSIS.Warlord.speed; w.retreatT = 9; if (w.target !== b) s.orderAttack(w, b); standOff(w, b);
      }
      for (const ev of s.events) {
        if (ev.e === 'fire' && ev.u === w && s.teamSees('player', w)) st.brawl = true;
        if (ev.e === 'rear' && ev.u === w) { st.rear = (st.rear ?? 0) + 1; st.rearT = s.time; }
        if (ev.e === 'restart' && ev.u === k) st.cooled = true;
      }
      if (st.brawl) st.bout = (st.bout ?? 0) + DT;
      if (k.shutdown > 0 && k.ventFrom === undefined && !st.cooled) st.down = true;
      if (k.hot && !st.hot) { st.hot = true; st.held = 0; }
      if (st.hot && k.held) st.held += DT;
      // cooled off: long enough to read about it, and well below the warning (or, for a player who never gets there, move on)
      if ((st.hot && !k.hot && k.heat <= 30 && (st.held >= 3 || !k.held)) || st.bout > 45) st.cooled = true;
    },
    lessonVal(s, st) { const p = Math.max(0, pct(st.base - squadHp(s), st.base)); return { v: st.base ? `${p}% lost` : 'not reached', ok: !!st.base && p < 35 }; },
    resume(st, mark) { Object.assign(st, { prep: true, base: mark.base, mark }); },
    coach(s, v, part, st) {
      if (st.prep) {
        const own = { part: 13, parts: 13, title: 'On your own', powers: true, heat: true, free: true }, left = s.crates.length;
        const lead = s.player[0].alive ? s.player[0] : s.player[1], mid = s.player.every(u => u.alive) ? { x: (s.player[0].x + s.player[1].x) / 2, y: (s.player[0].y + s.player[1].y) / 2 } : lead;
        if (!st.ready) return { ...own, step: 'brief', pin: 'A', pause: true, look: GATE, text: `An attack wave is coming, and you are on your own. All of it will drive in through the opening on the left, at the A, tanks first. Your mechs are patched up, and you have ${PREP_S} seconds to pick your ground${left ? ' and grab salvage' : ''}. Keep your losses low.`, next: { label: 'Got it', go: () => { st.ready = true; } } };
        if (!st.t0) return { ...own, step: st.eta <= 0 ? 'go' : 'ready', pin: 'A', look: { x: (mid.x + GATE.x) / 2, y: (mid.y + GATE.y) / 2 }, run: st.eta <= 0, clock: st.eta ?? PREP_S, text: v.paused ? 'Plan for as long as you like: the clock only runs in Execute.' : 'Get into position, facing the A.', next: { label: 'Bring them on', go: () => { st.eta = 0; } } };
        if (!s.objectives[6].done) return { ...own, step: st.second ? 'second' : st.clear ? 'lull' : 'wave', text: st.second ? s.time - st.second < 5 ? 'Here they are: two mechs.' : '' : st.clear ? 'Tanks down. Two mechs are next, by the same way in.' : s.time - st.t0 < 5 ? 'Here they come: tanks first.' : '' };
        return { ...own, step: 'mop', text: !left ? 'You held.' : `You held. ${left === 1 ? 'One wreck still has' : `${left} wrecks still have`} salvage: collect it, or finish here.`, next: { label: 'Finish', go: () => { st.finish = true; } } };
      }
      const k = s.player[0], b: Unit | undefined = s.player[1], [gun, tank] = s.enemies, A = L(...FIRST.a), W = L(...FIRST.wall), H = L(...FIRST.hatch);
      // (a patrol never stops, so a mech on one has been there once it passes by, and is free to be sent somewhere else)
      const there = (u: Unit, p: { x: number; y: number }) => dist(u, p) < 1.2 && (!u.path.length || !!u.loop);
      const bound = (u: Unit, p: { x: number; y: number }) => there(u, p) || (!u.loop && !!u.dest && u.path.length > 0 && dist(u.dest, p) < 1.2);
      const attacks = (u: Unit, t: Unit) => u.target === t || !!u.queue?.some(q => q.k === 'attack' && q.t === t);
      const only = (u: Unit) => v.selected.length === 1 && v.selected[0] === u;
      const RUN = 'Tap EXECUTE to start time.', STOP = 'Tap PAUSE to plan.';
      // the steps to give one mech one order: stop time, select it, tap the target
      // (or none of that, while the mech is busy with an order no step has asked for: the player's own idea, which may work too)
      const asked: { x: number; y: number }[] = st.asked ??= [];
      const own = (u: Unit) => u.order === 'attack' ? !u.auto && !!u.target?.alive && !asked.includes(u.target) : !u.loop && u.path.length > 0 && !!u.dest && !asked.some(q => dist(q, u.dest!) < 1.7);
      const order = (u: Unit, p: { x: number; y: number }, lead: string, text: string): { text: string; at?: { x: number; y: number }; btn?: string } => {
        if (p !== u && own(u)) return v.paused ? { text: `Your own plan? That can work too. ${RUN}`, btn: 'mode', at: p } : { text: `${lead}Trying it your way.` };
        if (p !== u && !asked.includes(p) && !(asked.length && !('hp' in p) && dist(asked[asked.length - 1], p) < 0.1)) asked.push(p);
        if (p !== u && !('hp' in p) && u.path.length && bound(u, p)) return v.paused ? { text: RUN, btn: 'mode' } : { text: `${lead}On its way.` };
        return ask(u, p, lead, text);
      };
      const ask = (u: Unit, p: { x: number; y: number }, lead: string, text: string) => !v.paused ? { text: `${lead}${STOP}`, btn: 'mode' }
        : !only(u) ? { text: `${lead}Tap the ${u.name}, or its card below, to select it.`, at: u, btn: 'card' + s.player.indexOf(u) } : { text, at: p };
      const one: Unit | undefined = st.one, two: Unit | undefined = st.two, raider: Unit | undefined = st.tank, mech: Unit | undefined = st.mech, boss: Unit | undefined = st.boss;
      if (boss) part = st.cooled ? 12 : 11;
      else if (raider && !raider.alive) part = 10;
      else if (raider) part = 9;
      else if (one && !one.alive) part = 8;
      else if (one) part = 7;
      else if (!tank.alive) part = !b ? 5 : gun.alive ? 2 : 6;
      else if (part < 5 && st.called) part = 5;
      else if (part < 4 && st.checked) part = 4;
      else if (part < 3 && !gun.alive && st.calm > 1.6 && (!s.crates.includes(st.loot) || s.teamSees('player', tank))) part = 3;
      else if (part < 2 && (there(k, A) || !gun.alive || attacks(k, gun) || ((!k.path.length || k.loop) && dist(k, L(8, 25)) > 3))) part = 2;
      part = Math.max(1, part);
      const C = (title: string, c: Partial<Coach> & { text: string }): Coach => ({ part, parts: 13, title, powers: part >= 9, ...c });
      if (part === 1) {
        const t = 'Your first mech';
        if (!bound(k, A)) return C(t, order(k, A, only(k) ? '' : 'This is your Kestrel, a fast scout. ', 'Time is stopped, so you can plan. Tap the gold marker to draw its route.'));
        return C(t, v.paused ? { text: `The bar shows travel time. Tap EXECUTE to start. The same button becomes PAUSE.`, btn: 'mode' } : { text: 'Time is running and the Kestrel follows your plan.' });
      }
      if (part === 2) {
        const t = 'First kill', now = { pause: true, look: { x: (k.x + gun.x) / 2, y: (k.y + gun.y) / 2 } };
        if (!gun.alive && st.calm > 1.6 && st.loot) {
          const c = st.loot;
          return C(t, { step: 'loot', pause: true, look: { x: (k.x + c.x) / 2, y: (k.y + c.y) / 2 }, ...(bound(k, c) ? { text: v.paused ? RUN : 'Walking over it is enough to pick it up.', btn: v.paused ? 'mode' : undefined }
            : order(k, c, 'The wreck left salvage. ', 'The wreck left salvage. Everything you destroy does, so make a habit of collecting it. Tap the marker.')) });
        }
        if (!gun.alive) return C(t, { text: 'Turret destroyed.' });
        if (attacks(k, gun)) return C(t, { ...(v.paused ? { text: `The green ring is where the Kestrel will stop and open fire. ${RUN}`, btn: 'mode' } : { text: 'The turret outranges your lasers, so it gets its shots in first.' }), ...now });
        if (!s.teamSees('player', gun)) return C(t, { ...order(k, A, 'The turret is out of sight. ', 'Tap the marker to send the Kestrel back where it can see the turret.'), ...now });
        return C(t, { ...order(k, gun, 'A gun turret, dead ahead. ', 'A gun turret, dead ahead. Tap it to make it the target.'), ...now });
      }
      if (part === 3) return C('Damage report', { text: `${st.hits ? 'You won, but the turret hit back.' : 'You won without a scratch.'} Every part has its own armor.`, report: k, pause: true, look: k, next: { label: 'Got it', go: () => { st.checked = true; } } });
      if (part === 4) {
        const t = 'Too big for one mech';
        if (s.teamSees('player', tank) && (there(k, W) || !k.path.length || k.loop || tank.hp < tank.maxHp)) st.seen = true;
        if (!st.seen && !bound(k, W)) return C(t, { ...order(k, W, 'Something is behind that wall. ', 'Something is behind that wall. Tap the marker to send the Kestrel up for a look.'), pause: true, look: { x: (k.x + W.x) / 2, y: (k.y + W.y) / 2 } });
        if (!st.seen) return C(t, v.paused ? { text: RUN, btn: 'mode' } : { text: 'Mechs stand tall enough to see over a wall. A tank can\'t.' });
        return C(t, { step: 'seen', pause: true, look: { x: (tank.x + W.x) / 2, y: (tank.y + W.y) / 2 }, text: 'A heavy tank. Your lasers can\'t shoot through a wall this high. They can where it drops to sandbags, but so can its gun. We\'re going to need more firepower.', next: { label: 'Call for reinforcements', go: () => { st.called = true; s.raise(squadOf(BASTION), H.x, H.y); } } });
      }
      if (part === 5) {
        const t = 'Reinforcement';
        if (!b) return C(t, { step: 'rise', run: true, look: H, text: v.paused ? 'The Bastion is on its way up. Tap EXECUTE to let time run.' : tank.alive ? 'Hatch opening. The Bastion is on its way up: slow, heavy, and full of missiles.' : 'You got the tank on your own! The Bastion is coming up all the same: slow, heavy, and with missiles that fly over walls.', btn: v.paused ? 'mode' : undefined });
        const now = { step: 'up', pause: true, look: { x: (tank.x + H.x) / 2, y: (tank.y + H.y) / 2 } };
        // the spotter has wandered off: nobody sees the tank, so the missiles have no target
        if (!s.teamSees('player', tank)) return C(t, { ...(bound(k, W) ? { text: v.paused ? RUN : 'The Kestrel is on its way back to the wall.', btn: v.paused ? 'mode' : undefined } : order(k, W, 'Nobody can see the tank. ', 'Tap the marker to send the Kestrel back to the wall.')), ...now });
        if (!attacks(b, tank)) return C(t, { ...order(b, tank, 'The Bastion is ready. It can\'t see the tank, but the Kestrel can. ', 'Now tap the tank. The Bastion fires at what the Kestrel sees.'), ...now });
        return C(t, { ...(v.paused ? { text: `Missiles fly over walls, at anything a squadmate can see. ${RUN}`, btn: 'mode' } : s.time > st.salvo + 1.5
          // the first salvo has landed: while the next one loads, point out the bar that shows it
          ? { text: 'See the pink bar on the Bastion\'s card? It fills as the missiles reload. When it is full, they fire again.', point: 'gun-1-0' }
          : { text: 'The Kestrel keeps the tank in sight while the Bastion fires over the wall.' }), ...now });
      }
      if (part === 7) {
        const t = 'Take cover', E = shelter(s, one!), now = { pause: true, select: k, look: { x: E.x + 1, y: E.y } };
        // the Bastion was the last one in use, so it is often the one sent here
        const hid = covered(s, k, one!), big = b && dist(b.dest && b.path.length ? b.dest : b, L(14.5, 5.5)) < 2.6, low = 'The barricade is too low to hide the Bastion. Tap the marker to put the Kestrel behind it.';
        if (!bound(k, E) && !hid && big) return C(t, { ...order(k, E, 'The barricade is too low to hide the Bastion. ', low), ...now });
        if (!bound(k, E) && !hid) return C(t, { ...order(k, E, st.took ? 'Get back behind the barricade. ' : 'Another tank is coming. ', st.took ? 'Your cover is on the wrong side. Tap the marker to put the barricade between you and the tank.' : 'Another tank is coming from the right. Tap the marker to put the Kestrel behind the barricade.'), ...now });
        if (!there(k, E) && !hid) return C(t, { ...(v.paused ? { text: `The green line protects legs and torso. Dashed sides are exposed. ${RUN}`, btn: 'mode' } : { text: 'Get behind it before the tank comes into range.' }), ...now });
        return C(t, { ...(v.paused ? { text: RUN, btn: 'mode' } : { text: s.cov.blocked > st.cov.blocked ? 'That shot hit the barricade. It hides the Kestrel\'s legs and torso, so only the arms can be hit.' : hid && !there(k, E) ? 'Good spot: that covers you too. Keep the barricade on the side facing the tank.' : 'Here it comes. In range, your mechs open fire on their own.' }), ...now });
      }
      if (part === 8) {
        const t = 'Cover has a side', E = two ? shelter(s, two) : k, hid = !!two && covered(s, k, two);
        if (!two || !st.flanked) return C(t, { text: v.paused ? RUN : st.first ? `Got it. The barricade stopped ${st.first} of its shots.` : 'Got it. But there may be more of them.', btn: v.paused ? 'mode' : undefined });
        const now = { step: 'flank', pause: true, select: k, look: { x: (E.x + two.x) / 2, y: (E.y + two.y) / 2 } };
        if (!bound(k, E) && !hid) return C(t, { ...order(k, E, 'A second tank, from the left! ', 'A second tank, from the left! The tank can fire through the dashed side. Tap the marker to put the barricade between you.'), shield: k, ...now });
        if (!there(k, E) && !hid) return C(t, { ...(v.paused ? { text: `Same barricade, other side. ${RUN}`, btn: 'mode' } : { text: 'Move. Out in the open, every part can be hit.' }), ...now });
        return C(t, { ...(v.paused ? { text: RUN, btn: 'mode' } : { text: 'The green line now faces the tank. A Bastion would need a taller wall.' }), shield: k, ...now });
      }
      if (part === 9) {
        const t = 'Jump jets', E = raider!, P: { x: number; y: number } = st.land;
        if (!st.raid) return C(t, { text: v.paused ? RUN : 'Both light tanks down. But something is moving on the other side of the wall.', btn: v.paused ? 'mode' : undefined });
        const now = { step: 'raid', pause: true, look: { x: (k.x + E.x) / 2, y: (k.y + E.y) / 2 } }, lead = 'A tank is shelling the Bastion, and the Kestrel is on the wrong side of the wall. ';
        if (k.jump || k.queue?.some(q => q.k === 'ability')) return C(t, { ...(v.paused ? { text: `Jets clear any wall or building, and the landing hurts enemies close by. ${RUN}`, btn: 'mode' } : { text: 'Up and over.' }), ...now });
        if (st.landed) return C(t, { ...(v.paused ? { text: RUN, btn: 'mode' } : { text: 'Direct hit. The number on the button counts down until the jets are ready again.' }), ...now });
        if (k.abT > 0) return C(t, { ...(attacks(k, E) ? { text: v.paused ? RUN : 'The Kestrel is going after it on foot.', btn: v.paused ? 'mode' : undefined } : order(k, E, 'The jets are recharging. ', 'The jets are recharging. Tap the tank to go after it on foot.')), ...now });
        const near = L(...(k.y < Y0 + 9 ? FIRST.nearN : FIRST.nearS));
        if (dist(k, P) > 6.8) return C(t, bound(k, near) ? { ...(v.paused ? { text: RUN, btn: 'mode' } : { text: 'Closer. The jets reach 7 tiles.' }), ...now } : { ...order(k, near, lead, 'The tank is too far to jump to. Tap the marker to get closer.'), ...now });
        if (v.paused && v.armed === k) return C(t, { text: 'The blue ring is as far as it can jump. Tap the marker to land right beside the tank.', at: P, ...now });
        const o = order(k, P, lead, '');
        return C(t, { ...(o.text ? o : { text: 'A tank is shelling the Bastion from behind the wall. The Kestrel has a power for this: jump jets. Tap the blue button.', btn: 'ab0' }), ...now });
      }
      if (part === 10) {
        const t = 'Overcharge', E = mech!;
        if (!st.met) return C(t, { text: v.paused ? RUN : 'The Bastion is safe. For now.', btn: v.paused ? 'mode' : undefined });
        const now = { step: 'mech', pause: true, look: { x: (b.x + E.x) / 2, y: (b.y + E.y) / 2 } };
        // a Bastion that has wandered off has to get back in range first
        if (b.over <= 0 && dist(b, E) > 12.5 && !attacks(b, E)) return C(t, { ...order(b, E, 'An enemy mech! ', 'An enemy mech, out of the Bastion\'s range. Tap it to send the Bastion after it.'), ...now });
        if (!st.charged && b.over <= 0) {
          const o = order(b, b, 'An enemy mech, coming for the Bastion! ', '');
          return C(t, { ...(o.text ? o : { text: 'An enemy mech! The Bastion hits hard but reloads slowly. Tap the blue button to overcharge it.', btn: 'ab1' }), ...now });
        }
        // it got in under the Bastion's missiles: a Bastion holding its spot won't step back unless it is told to
        if (b.over <= 0 && s.tooClose(b, dist(b, E))) return C(t, { ...(attacks(b, E) ? v.paused ? { text: RUN, btn: 'mode' } : { text: 'The Bastion is backing off to where its missiles can hit.' } : order(b, E, 'Too close! The Bastion\'s missiles can\'t hit anything at its feet. ', 'Tap the enemy, and the Bastion steps back to where its missiles can hit it.')), ...now });
        if (v.paused) return C(t, { text: `For ${OVERCHARGE_SECONDS} seconds the Bastion reloads twice as fast at half heat. ${RUN}`, btn: 'mode', ...now });
        return C(t, { ...(b.over > 0 ? { text: 'Watch the pink bar now. It fills twice as fast.', point: 'gun-1-0' } : { text: 'Powers take a while to recharge, so save them for the moment that counts.' }), ...now });
      }
      if (part === 11) {
        const t = 'Heat', W = boss!;
        if (!st.brawl) return C(t, { text: v.paused ? RUN : 'One more on the way, and it is a big one.', btn: v.paused ? 'mode' : undefined });
        const now = { step: st.hot ? 'hot' : 'boss', pause: true, heat: !!st.hot, look: { x: (k.x + W.x) / 2, y: (k.y + W.y) / 2 } };
        if (k.shutdown > 0 && k.ventFrom !== undefined) return C(t, { ...(v.paused ? { text: `Emergency vent: the Kestrel stops briefly, sheds heat, then automatically resumes. ${RUN}`, btn: 'mode' } : { text: 'Venting coolant. It will be back in the fight shortly.', point: 'heat-0' }), ...now });
        if (k.shutdown > 0) return C(t, { ...(v.paused ? { text: RUN, btn: 'mode' } : { text: `Shut down. For ${Math.round(k.down ?? 5)} seconds it can\'t move or shoot. Next time, tap Wait before the bar is full.`, point: 'heat-0' }), ...now });
        if (st.hot && k.held) return C(t, { ...(v.paused ? { text: `Waiting: it stands still, holds its fire and cools much faster. ${RUN}`, btn: 'mode' } : { text: 'Cooling down. Its next order, or Resume, puts it back in the fight.', point: 'heat-0' }), ...now });
        if (st.hot && !st.down) {
          const o = order(k, k, 'The Kestrel is overheating! ', '');
          return C(t, { ...(o.text ? o : { text: `The Kestrel is overheating! When the heat bar is full, it shuts down for ${Math.round(s.downTime(k))} seconds. Tap Wait to let it cool, or VENT to flush coolant before it reaches 92%.`, btn: 'pause' }), ...now });
        }
        if (!attacks(k, W) && !st.hot) return C(t, { ...order(k, W, 'A Warlord, a heavy mech, is going for the Bastion. ', 'A Warlord, a heavy mech, is going for the Bastion. Tap it to send the Kestrel in.'), ...now });
        return C(t, { ...(v.paused ? { text: RUN, btn: 'mode' } : { text: 'See the orange bar on the Kestrel\'s card? That is heat. Every shot adds some, and lasers run hot.', point: 'heat-0' }), ...now });
      }
      if (part === 12) {
        const t = 'Get behind it', W = boss!, q = behind(s, W);
        // the marker stays put unless the Warlord has really moved or turned
        if (!st.back || dist(st.back, q) > 1.6) st.back = q;
        const P: { x: number; y: number } = st.back, now = { step: 'flank', pause: true, heat: true, rear: true, look: { x: (k.x + W.x) / 2, y: (k.y + W.y) / 2 } };
        // once it is landing rear hits, leave it to it
        if (!bound(k, P) && !(s.time - st.rearT < 5) && !(s.fromRear(W, k.x, k.y) && dist(k, W) < 7)) return C(t, { ...order(k, P, 'The Warlord is busy with the Bastion. ', `The Warlord is busy with the Bastion, so its back is open. Shots from inside the orange arc do ${REAR} times the damage. Tap the marker.`), ...now });
        return C(t, { ...(v.paused ? { text: RUN, btn: 'mode' } : { text: st.rear ? `Rear hits, ${REAR} times the damage each. One mech holds its attention, the other gets behind it.` : 'Round the back, while it is looking the other way.' }), ...now });
      }
      const c = st.prize ?? tank;
      return C('Payoff', { text: `Tank destroyed. ${Math.round(s.dealt)} damage dealt for ${Math.round(s.taken)} taken${s.taken > 0 ? `, a ratio of ${(s.dealt / s.taken).toFixed(1)}` : ''}. Send the Kestrel round the wall to collect the salvage.`, at: c, look: c });
    },
  },

  // 1. Move and command: two mechs take different lanes round a building and arrive together to free a pinned Kestrel.
  tut1: {
    id: 'tut1', n: 2, title: 'Pinned at the crossing', teaches: 'Selecting, Plan mode routes, and Wait so mechs arrive together',
    steps: [
      'Tap a card to select a mech, slide across cards to pick both, tap ground to move.',
      'Start in Plan. Tap several points to chain a route. Tap EXECUTE to start time. The same button becomes PAUSE. Send the Warden by the north lane and the Bastion by the south.',
      'The Warden is faster. When it reaches the corner of the building, select it and tap Wait until the Bastion is in place.',
      'Resume both together and destroy the two turrets pinning the Kestrel.',
    ],
    hint: 'The Kestrel is pinned in the east. Send the Warden north and the Bastion south of the building.\nUse Wait on the first one to arrive, then resume both so they open fire together.',
    squad: [{ c: 'Warden', at: [3, 7] }, { c: 'Bastion', at: [3, 11] }, { c: 'Kestrel', at: [23, 10], hold: true, armor: { la: 0.6, ra: 0.6 } }],
    map: () => {
      const B = arena(30, 18, 21);
      B.pad(3, 9, 2.5); B.road(0, 9, 29, 9);
      B.bld(11, 6, 4, 6, 40);
      B.line(24, 9, 24, 11, 1);
      return B.done({
        start: [3, 9],
        spawns: [{ type: 'turret', x: 27.5, y: 5.5, group: 'tur' }, { type: 'turret', x: 27.5, y: 14.5, group: 'tur' }],
        sites: [{ id: 'T', name: 'Destroy the turrets pinning the Kestrel', kind: 'kill', x: 27, y: 10, grp: 'tur' }],
        crates: [[25.5, 13.5, 25]], extra: { noDrop: true },
      });
    },
    ratio: 1.5,
    lesson: { name: 'Arrive together', target: 'Warden and Bastion open fire within 3 s of each other', tip: 'Use Wait on the mech that arrives first and resume both at once, so the turrets have to split their fire.' },
    track(s, st) {
      st.first ??= {};
      for (const ev of s.events) if (ev.e === 'fire' && ev.u.team === 'player' && ev.u.name !== 'Kestrel' && st.first[ev.u.name] == null) st.first[ev.u.name] = s.time;
      const k = s.player.find(u => u.name === 'Kestrel');
      if (k && !k.alive) s.finish('lose');
    },
    lessonVal(_s, st) {
      const a = st.first?.Warden, b = st.first?.Bastion;
      if (a == null || b == null) return { v: 'one mech never fired', ok: false };
      const d = Math.abs(a - b); return { v: `${d.toFixed(1)} s apart`, ok: d <= 3 };
    },
  },

  // 2. Firing arcs: a Bastion refitted with a narrow-arc LRM has to swing to bring it to bear on turrets all around it.
  tut2: {
    id: 'tut2', n: 3, title: 'Swing the guns', teaches: 'Each weapon fires only inside its own arc; narrow arcs on the big guns',
    steps: [
      'Read the range rings: the yellow autocannon arcs are wide, the pink LRM arc is a thin wedge.',
      'Attack a turret outside the pink wedge and watch the Bastion turn until the LRM bears.',
      'Watch the pink cooldown bar. Two turrets sit beyond their own reach, so only the LRM can hit them safely.',
      'Keep the LRM firing: pick its next target as soon as the last one falls.',
    ],
    hint: 'Your Bastion carries an LRM with a narrow pink arc. Tap a turret to attack it and the Bastion turns to bring it to bear.\nThe two far turrets can\'t reach you, but the LRM can reach them.',
    squad: [{ c: 'Bastion', at: [14, 9], load: ['lac', 'lac', 'lrm'] }],
    map: () => {
      const B = arena(28, 18, 22);
      B.pad(14, 9, 2);
      B.wall(9, 5, 1); B.wall(19, 13, 1); B.wall(6, 12, 2); B.wall(22, 4, 2);
      return B.done({
        start: [14, 9],
        spawns: [
          { type: 'turret', x: 14.5, y: 3.5, group: 'a' }, { type: 'turret', x: 20.5, y: 12.5, group: 'b' },
          { type: 'turret', x: 3.5, y: 3.5, group: 'c' }, { type: 'turret', x: 25.5, y: 4.5, group: 'd' },
        ],
        sites: [{ id: 'T', name: 'Destroy all four turrets', kind: 'kill', x: 14, y: 9, grp: 'all' }],
        crates: [[18.5, 6.5, 25]], extra: { reveal: true, noDrop: true },
      });
    },
    setup(s) { for (const e of s.enemies) e.group = 'all'; },
    ratio: 3,
    lesson: { name: 'Keep the LRM busy', target: 'LRM fires at least 70% of the times it could', tip: 'The LRM only fires at your current target. Pick the next target the moment one falls, and keep the far turrets for the LRM.' },
    track(s, st) {
      const b = s.player[0]; if (!b?.alive) return;
      const lrm = b.weapons.find(w => w.short === 'LRM');
      if (lrm && !lrm.off && s.enemies.some(e => e.alive && dist(e, b) <= lrm.range && dist(e, b) >= lrm.min)) st.rt = (st.rt ?? 0) + DT * (b.over > 0 ? 2 : 1);
      for (const ev of s.events) if (ev.e === 'fire' && ev.u === b && ev.w.short === 'LRM') st.lrm = (st.lrm ?? 0) + 1;
    },
    lessonVal(_s, st) {
      const could = Math.max(1, Math.floor((st.rt ?? 0) / 6)), p = Math.min(100, pct(st.lrm ?? 0, could));
      return { v: `${p}% (${st.lrm ?? 0} of ${could})`, ok: p >= 70 };
    },
  },

  // 3. Cover: hold a line of barricades and a wall against a push, then a flanker from the west.
  tut3: {
    id: 'tut3', n: 4, title: 'Hold the line', teaches: 'Cover only works from one side, and how much it hides depends on chassis size',
    steps: [
      'Stand beside a shared edge. Corners give no bonus. Each protected edge covers a quarter turn.',
      'Put the Kestrel (Light) behind a barricade, and the Warden and Bastion against the wall, where they fire over it.',
      'A barricade hides nothing on a Heavy chassis, so the Bastion belongs on the wall.',
      'A Jackal circles to the west. Watch for red arrows entering the dashed side and move behind cover.',
    ],
    hint: 'Drag each mech to cover. Arrows point in from threats. Double arrows mark incoming shots.\nDashes are open. Amber covers legs, green adds the torso, double green blocks direct fire.',
    squad: [{ c: 'Kestrel', at: [13, 16] }, { c: 'Warden', at: [15, 16] }, { c: 'Bastion', at: [17, 16] }],
    map: () => {
      const B = arena(30, 19, 23);
      B.pad(15, 16, 2.2);
      B.line(3, 13, 5, 13, 1); B.line(11, 13, 16, 13, 2); B.line(21, 13, 24, 13, 1);
      B.wall(8, 6, 2); B.wall(19, 5, 1); B.bld(26, 2, 2, 2, 30);
      return B.done({
        start: [15, 16],
        spawns: [
          { type: 'Raider', x: 5.5, y: 1.5, group: 'push', patrol: [{ x: 5, y: 8 }] }, { type: 'Jackal', x: 13.5, y: 1.5, group: 'push', patrol: [{ x: 13, y: 8 }] },
          { type: 'Raider', x: 22.5, y: 1.5, group: 'push', patrol: [{ x: 22, y: 8 }] }, { type: 'Jackal', x: 1.5, y: 2.5, group: 'flank' },
        ],
        sites: [
          { id: 'P', name: 'Break the push', kind: 'kill', x: 13, y: 2, grp: 'push' },
          { id: 'F', name: 'Stop the flanker', kind: 'kill', x: 1, y: 2, grp: 'flank' },
        ],
        extra: { noDrop: true },
      });
    },
    ratio: 1.25,
    lesson: { name: 'Use cover', target: 'Cover absorbs at least 20% of enemy direct fire', tip: 'Share an edge with cover facing the enemy. A barricade protects a Light mech’s legs and torso, a Medium’s legs and none of a Heavy.' },
    track(s, st) {
      const f = grp(s, 'flank')[0];
      if (f && !f.active && (s.time > 40 || grp(s, 'push').every(e => !e.alive))) {
        f.active = true; s.events.push({ e: 'reinforce', x: f.x, y: f.y }); st.flankT = s.time;
      }
      // holding for two minutes counts as a win
      if (s.time >= 120 && s.player.some(u => u.alive)) s.finish('win');
    },
    lessonVal(s) { const p = pct(s.cov.blocked, s.cov.shots); return { v: `${p}% of ${s.cov.shots} shots`, ok: s.cov.shots > 0 && p >= 20 }; },
  },

  // 4. Walls and heights: a wall with one gap. Hug the wall and fire over it; missiles arc over anything.
  tut4: {
    id: 'tut4', n: 5, title: 'Over the wall', teaches: 'Walls block movement and shots, unless you hug them; missiles arc over',
    steps: [
      'Two dug-in tanks cover the only gap in the wall. Going through it is a killing ground.',
      'Move the Warden right up against the wall. A Medium mech hugging a wall fires over it with its arms.',
      'Tanks further from the wall can\'t shoot back through it, and your missiles arc over anyway.',
      'A Kestrel (Light) hugging the same wall is fully hidden: it can\'t fire over, but it spots.',
      'Destroy both tanks, then the comms mast.',
    ],
    hint: 'Don\'t rush the gap. Put the Warden right up against the wall: it fires over it, and the tanks can\'t fire back through it.\nMissiles arc over walls onto anything your squad can see.',
    squad: [{ c: 'Warden', at: [5, 6] }, { c: 'Kestrel', at: [5, 11] }],
    map: () => {
      const B = arena(28, 18, 24);
      B.pad(5, 9, 2.2);
      B.line(14, 0, 14, 7, 2); B.line(14, 10, 14, 17, 2);
      B.line(21, 7, 21, 10, 1);
      const mast = B.bld(23, 8, 2, 2, 110, 'obelisk', 160);
      return B.done({
        start: [5, 9],
        spawns: [{ type: 'tank', x: 18.5, y: 4.5, group: 'tk' }, { type: 'tank', x: 18.5, y: 13.5, group: 'tk' }],
        sites: [{ id: 'A', name: 'Destroy the comms mast', kind: 'destroy', x: 24, y: 9, r: 4, blds: [mast], need: 1 }],
        crates: [[25.5, 3.5, 25]], extra: { noDrop: true },
      });
    },
    // the tanks are dug in: they turn their guns but never drive
    setup(s, st) {
      for (const e of s.enemies) e.speed = 0;
      st.all = 0; st.wall = 0;
      s.onHurt = (_u, n, sx, _sy, from) => { if (from !== 'player') return; st.all += n; if (sx < X0 + 14) st.wall += n; };
    },
    ratio: 3,
    lesson: { name: 'Fight from the wall', target: 'At least 60% of damage dealt from behind the wall, not through the gap', tip: 'Stand against the wall itself: one tile away and it blocks your own shots too.' },
    lessonVal(_s, st) { const p = pct(st.wall ?? 0, st.all ?? 0); return { v: `${p}%`, ok: (st.all ?? 0) > 0 && p >= 60 }; },
  },

  // 5. Flanking: the flank drill as a lesson. One mech holds the target's attention, the other hits its back.
  tut5: {
    id: 'tut5', n: 6, title: 'Hammer and anvil', teaches: `Hits from behind a mech do ${REAR}x damage; enemies turn toward whoever they fight`,
    steps: [
      'The Warlord faces west. Its rear arc is the orange outline behind it.',
      'The Warden is the anvil: attack from the front, from cover, so the Warlord turns to face it.',
      'The Kestrel is the hammer: send it round a side lane in Plan, and use Wait behind a building until the Warlord is locked on the Warden.',
      `Resume and hit its back for ${REAR}x damage. If the Warlord turns on the Kestrel, the Warden gets its back instead.`,
    ],
    hint: `One mech draws the Warlord's fire from the front while the other gets behind it.\nHits from inside the orange arc behind it do ${REAR}x damage.`,
    squad: [{ c: 'Warden', at: [5.5, 14.5] }, { c: 'Kestrel', at: [5.5, 12.5] }],
    map: () => {
      const m = makeSandbox();
      m.spawns[0].tough = 1.5; m.noDrop = true;
      m.crates = [{ x: 31.5, y: 18.5, v: 30 }];
      return m;
    },
    // the sandbox map has its own coordinates: put the squad on its landing pad
    setup(s) { const p = s.map.playerStart; s.player.forEach((u, i) => { u.x = u.px = p.x; u.y = u.py = p.y + (i ? -1.3 : 0.8); }); },
    ratio: 1.75, rearArcs: true,
    lesson: { name: 'Hit it from behind', target: 'At least 30% of damage dealt to the rear arc', tip: 'Wait until the Warlord is firing at your anvil before the hammer moves in, then keep the hammer behind it.' },
    lessonVal(s) { const p = pct(s.rearDealt, s.dealt); return { v: `${p}%`, ok: p >= 30 }; },
  },

  // 6. Hit locations: focus fire strips limbs and their weapons; a lost arm on your own mech takes its gun offline.
  tut6: {
    id: 'tut6', n: 7, title: 'Disarm', teaches: 'Limbs and their weapons can be shot off; losing a leg slows you down',
    steps: [
      'Hits land on a random part: torso 25%, each arm 20%, each leg 17.5%. Focus fire breaks limbs faster.',
      'Put both mechs on one Raider. When its right arm goes, its autocannon goes offline with it.',
      'Your Warden\'s left arm is nearly gone. When it breaks, the laser goes dark: LAS OFF. Turn so your other guns bear.',
      'Wrecks are worth more salvage for every limb still attached, so kill fast rather than strip everything.',
    ],
    hint: 'Focus both mechs on one Raider: shooting off its right arm takes its autocannon offline.\nWrecks with more limbs attached are worth more salvage.',
    squad: [{ c: 'Warden', at: [4, 10], armor: { la: 0.15 } }, { c: 'Bastion', at: [4, 7] }],
    map: () => {
      const B = arena(28, 18, 25);
      B.pad(4, 9, 2.2);
      B.line(7, 11, 8, 11, 1); B.line(7, 5, 8, 5, 1); B.wall(15, 8, 2); B.wall(15, 9, 2); B.bld(21, 14, 2, 2, 30);
      return B.done({
        start: [4, 9],
        spawns: [{ type: 'Raider', x: 19.5, y: 5.5, group: 'r' }, { type: 'Raider', x: 22.5, y: 10.5, group: 'r' }],
        sites: [{ id: 'R', name: 'Destroy both Raiders', kind: 'kill', x: 20, y: 8, grp: 'r' }],
        extra: { noDrop: true, limbSalvage: true },
      });
    },
    ratio: 2,
    lesson: { name: 'Disarm them', target: 'Knock out at least one enemy weapon before its mech dies', tip: 'Put every gun on one Raider. Split fire spreads hits across two mechs and breaks nothing.' },
    track(s, st) {
      for (const ev of s.events) if (ev.e === 'limb' && ev.u.team === 'enemy' && ev.u.alive && ev.u.weapons.some(w => w.loc === ev.loc)) st.off = (st.off ?? 0) + 1;
    },
    lessonVal(_s, st) { return { v: `${st.off ?? 0} weapon${st.off === 1 ? '' : 's'} knocked out`, ok: (st.off ?? 0) >= 1 }; },
  },

  // 7. Reading the enemy: a lance walks a loop between you and a data core. Time the gap and slip past it.
  tut7: {
    id: 'tut7', n: 8, title: 'Slip the patrol', teaches: 'Wake rings, patrol loops, and that waking one enemy wakes its whole lance',
    steps: [
      'Use the satellite ping (end of the bottom row) on the middle of the map to see the patrol as plain pips.',
      'The dashed red rings show how close you can get before an enemy wakes. Waking one Raider wakes its whole lance.',
      'Wait until the lance is on the far side of its loop, then slip the Kestrel along the south lane behind the row of buildings.',
      'Hold the data core for 8 s, then bring everyone back to the landing pad.',
    ],
    hint: 'A Raider lance walks a loop in the middle. Ping it, watch the loop, and slip past when it is on the far side.\nHold the data core, then return to the landing pad without waking the lance.',
    squad: [{ c: 'Kestrel', at: [4, 14] }, { c: 'Warden', at: [3, 12] }],
    map: () => {
      const B = arena(32, 18, 26);
      B.pad(3, 13, 2.6);
      // the lance's loop runs round a block north of the middle; a row of buildings, open only at x 15, screens the south lane
      B.bld(15, 3, 3, 2, 40);
      B.bld(8, 10, 4, 1, 26); B.bld(12, 10, 3, 1, 30); B.bld(16, 10, 3, 1, 26); B.bld(19, 10, 3, 1, 30);
      B.bld(6, 3, 2, 3, 36); B.bld(25, 14, 2, 2, 30);
      B.pad(30, 12, 1.5);
      const loop = [{ x: 20, y: 1.5 }, { x: 20, y: 7 }, { x: 12, y: 7 }, { x: 12, y: 1.5 }];
      return B.done({
        start: [3, 13],
        spawns: [
          { type: 'Raider', x: 12.5, y: 1.5, group: 'lance', patrol: loop }, { type: 'Raider', x: 13.5, y: 1.5, group: 'lance', patrol: loop },
          { type: 'turret', x: 30.5, y: 7.5, group: 'tur' }, { type: 'turret', x: 27.5, y: 6.5, group: 'tur' },
        ],
        sites: [
          { id: 'C', name: 'Hold the data core', kind: 'hold', x: 30, y: 12, r: 1.8, need: 8 },
          { id: 'E', name: 'Return to the landing pad', kind: 'extract', x: 3, y: 13, r: 3, need: 5 },
        ],
        crates: [[16.5, 8.5, 30], [23.5, 3.5, 30]], extra: { noDrop: true },
      });
    },
    ratio: 1.25,
    lesson: { name: 'Stay unseen', target: 'The patrolling lance never wakes', tip: 'Watch a full lap first. Cross only while the lance walks the north side of its loop, and keep buildings between you.' },
    track(s, st) { st.woke ??= new Set<string>(); for (const ev of s.events) if (ev.e === 'wake' && ev.u.team === 'enemy') st.woke.add(ev.u.group); },
    lessonVal(_s, st) { const w: Set<string> = st.woke ?? new Set(); return { v: w.has('lance') ? 'the lance woke' : 'the lance never woke', ok: !w.has('lance') }; },
  },

  // 8. Abilities: smoke the gap, jump the wall, overcharge into the Warlord's back.
  tut8: {
    id: 'tut8', n: 9, title: 'Smoke, jump, overcharge', teaches: 'The three chassis abilities, aimed with a live preview, combined into one push',
    steps: [
      'Two turrets cover the only gap in the wall. Drag the Warden\'s Smoke onto the gap: nothing sees or shoots through it for 12 s.',
      'Walk the Bastion through the gap inside the smoke.',
      'Jump the Kestrel over the wall and land it near the Warlord. The preview shows where it lands.',
      `When the Warlord turns on the Kestrel, use Overcharge. The Bastion fires twice as fast for ${OVERCHARGE_SECONDS} seconds.`,
    ],
    hint: 'Smoke the gap before anyone crosses it, jump the Kestrel over the wall,\nand overcharge the Bastion once the Warlord has its back to it.',
    squad: [{ c: 'Warden', at: [4, 6] }, { c: 'Kestrel', at: [4, 9] }, { c: 'Bastion', at: [4, 12] }],
    map: () => {
      const B = arena(28, 18, 27);
      B.pad(4, 9, 2.6);
      B.line(13, 0, 13, 7, 2); B.line(13, 10, 13, 17, 2);
      B.wall(8, 4, 1); B.wall(8, 13, 1); B.bld(24, 2, 2, 2, 32); B.bld(24, 14, 2, 2, 28);
      return B.done({
        start: [4, 9],
        spawns: [
          { type: 'Warlord', x: 21.5, y: 9, group: 'boss', tough: 1.5 },
          { type: 'turret', x: 17.5, y: 4.5, group: 'tur' }, { type: 'turret', x: 17.5, y: 13.5, group: 'tur' },
        ],
        sites: [
          { id: 'W', name: 'Destroy the Warlord', kind: 'kill', x: 21, y: 9, grp: 'boss' },
          { id: 'T', name: 'Destroy the gap turrets', kind: 'kill', x: 17, y: 9, grp: 'tur' },
        ],
        crates: [[13.5, 8.5, 30]], extra: { noDrop: true },
      });
    },
    ratio: 3, rearArcs: true,
    lesson: { name: 'Abilities that paid off', target: 'Cross the gap in smoke, land a jump within 3 tiles of an enemy, and fire 4 shots while overcharged', tip: 'Lay the smoke first, then move. Overcharge only when the Bastion has targets in reach.' },
    track(s, st) {
      const gap = L(13.5, 9);
      if (s.smokes.some(sm => dist(sm, gap) < sm.r + 0.8) && s.player.some(u => u.alive && dist(u, gap) < 1.6)) st.smoke = true;
      for (const ev of s.events) {
        if (ev.e === 'land' && ev.u.team === 'player' && s.enemies.some(e => e.alive && dist(e, ev.u) <= 3)) st.jump = true;
        if (ev.e === 'fire' && ev.u.team === 'player' && ev.u.over > 0) st.oc = (st.oc ?? 0) + 1;
      }
    },
    lessonVal(_s, st) {
      const got = [st.smoke ? 'smoke' : '', st.jump ? 'jump' : '', (st.oc ?? 0) >= 4 ? 'overcharge' : ''].filter(Boolean);
      return { v: got.length ? `${got.length} of 3 (${got.join(', ')})` : '0 of 3', ok: got.length === 3 };
    },
  },

  // 9. Capstone: three objectives in three corners, any two to open extraction, every system in play.
  tut9: {
    id: 'tut9', n: 10, title: 'Three corners', teaches: 'Everything at once: you pick the order',
    steps: [
      'Three objectives, one in each corner. Any two open extraction back at the landing pad; all three is the lesson star.',
      'Northwest: a comms mast behind barricades and a turret. Use the walls and your missiles.',
      'Northeast: a dug-in tank and a Raider behind walls. Pin them from the front and send a mech round the back.',
      'Southeast: a data core beside a patrol loop. Ping it, time it, or bait the patrol into a fight you choose.',
    ],
    hint: 'Three objectives in three corners: pick your order. Any two open extraction.\nDamage ratio and salvage are what missions judge you on.',
    squad: [{ c: 'Warden', at: [17, 13] }, { c: 'Kestrel', at: [19, 12] }, { c: 'Bastion', at: [18, 14.5] }],
    map: () => {
      const B = arena(36, 26, 28);
      B.pad(18, 13, 2.6);
      // the landing zone's low walls, open on all four sides
      B.line(15, 10, 16, 10, 1); B.line(20, 10, 21, 10, 1); B.line(15, 16, 16, 16, 1); B.line(20, 16, 21, 16, 1);
      // northwest: the mast behind barricades
      const mast = B.bld(3, 3, 2, 2, 110, 'obelisk', 160);
      B.line(7, 1, 7, 5, 1); B.line(1, 7, 5, 7, 1);
      // northeast: walls round a dug-in position, open to the south and the far east
      B.line(27, 2, 32, 2, 2); B.line(27, 3, 27, 7, 2); B.wall(30, 7, 1); B.wall(31, 7, 1);
      // the patrol's south lane, buildings for cover along its north side
      B.bld(9, 17, 2, 2, 30); B.bld(16, 18, 3, 1, 26); B.bld(24, 17, 2, 2, 34);
      B.pad(31, 22, 1.5);
      const loop = [{ x: 28, y: 20 }, { x: 28, y: 24 }, { x: 8, y: 24 }, { x: 8, y: 20 }];
      return B.done({
        start: [18, 13],
        spawns: [
          { type: 'turret', x: 9.5, y: 3.5, group: 'x1' },
          { type: 'tank', x: 30.5, y: 4.5, group: 'x2' }, { type: 'Raider', x: 29.5, y: 5.5, group: 'x2' },
          { type: 'Raider', x: 8.5, y: 20.5, group: 'pat', patrol: loop }, { type: 'Jackal', x: 9.5, y: 20.5, group: 'pat', patrol: loop },
        ],
        sites: [
          { id: 'A', name: 'Destroy the comms mast', kind: 'destroy', x: 4, y: 4, r: 4, blds: [mast], need: 1 },
          { id: 'B', name: 'Clear the dug-in position', kind: 'kill', x: 30, y: 5, grp: 'x2' },
          { id: 'C', name: 'Hold the data core', kind: 'hold', x: 31, y: 22, r: 1.8, need: 8 },
          { id: 'E', name: 'Extract', kind: 'extract', x: 18, y: 13, r: 3, need: 6 },
        ],
        crates: [[2.5, 9.5, 30], [34.5, 9.5, 30], [33.5, 24.5, 30]], extra: { noDrop: true, needDone: 2 },
      });
    },
    setup(s) { for (const e of grp(s, 'x2')) if (e.kind === 'tank') e.speed = 0; },
    ratio: 2, rearArcs: true,
    lesson: { name: 'Full sweep', target: 'All three objectives, and at least half the salvage on the map', tip: 'Every wreck drops a crate and three more sit in the corners. Walk over them before you extract; salvage is what research runs on.' },
    lessonVal(s, st) {
      const done = s.objectives.filter(o => o.kind !== 'extract' && o.done).length, p = pct(s.salvage, st.salvageMax ?? 1);
      return { v: `${done} of 3 objectives, ${p}% of salvage`, ok: done === 3 && p >= 50 };
    },
  },
};
export const TUT_LIST = Object.values(TUTS).sort((a, b) => a.n - b.n);
export const isTut = (id: string): id is TutId => id in TUTS;

// the vignette's own squad, as roster entries (the hangar's mechs are not used)
export function tutSquad(t: TutDef): RosterMech[] { return t.squad.map(squadOf); }
function squadOf(d: SquadDef): RosterMech {
  const parts = CHASSIS[d.c].parts, armor = {} as Record<Loc, number>;
  for (const l of LOCS) armor[l] = Math.round(parts[l] * (d.armor?.[l] ?? 1));
  const beh = { ...defaultBehavior(d.c) }; if (d.hold) beh.range = 'hold';
  return { chassis: d.c, loadout: (d.load ?? HARDPOINTS[d.c].stock).slice(), armor, beh };
}
// place the squad where the vignette wants it and note how much salvage there is to win
export function setupTut(s: Sim, t: TutDef, st: TutState) {
  t.squad.forEach((d, i) => { const u = s.player[i]; if (!u) return; const p = L(d.at[0], d.at[1]); u.x = u.px = p.x; u.y = u.py = p.y; });
  t.setup?.(s, st);
  st.salvageMax = s.enemies.reduce((a, e) => a + s.wreckValue(e, true), 0) + s.crates.reduce((a, c) => a + c.v, 0)
    + s.objectives.filter(o => o.kind === 'hold').length * 120;
  s.updateVision();
}

// ---- grading ----
export interface TutResult { id: TutId; win: boolean; ratio: number; perfect: boolean; dealt: number; taken: number; salvage: number; salvageMax: number; lesson: { v: string; ok: boolean }; stars: boolean[]; time: number }
const STARS_KEY = 'mech-tutorial-stars';
export function loadStars(): Partial<Record<TutId, number>> { try { const v = JSON.parse(localStorage.getItem(STARS_KEY) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
export function grade(s: Sim, t: TutDef, st: TutState): TutResult {
  const win = s.result === 'win', perfect = s.taken <= 0 && s.dealt > 0;
  const ratio = s.taken > 0 ? s.dealt / s.taken : s.dealt > 0 ? Infinity : 0;
  const lesson = t.lessonVal(s, st);
  const stars = [win, win && lesson.ok, win && (perfect || ratio >= t.ratio)];
  return { id: t.id, win, ratio, perfect, dealt: s.dealt, taken: s.taken, salvage: s.salvage, salvageMax: Math.max(st.salvageMax ?? 0, s.salvage), lesson, stars, time: s.endTime || s.time };
}
// ---- checkpoints: after a lost fight, start again from st.mark and not from the top ----
let pending: { id: TutId; mark: Checkpoint } | null = null;
export function retryFrom(id: TutId, st: TutState) { pending = { id, mark: st.mark }; }
// put a fresh sim back at the checkpoint asked for, if there is one
export function takeCheckpoint(s: Sim, t: TutDef, st: TutState) {
  const p = pending; pending = null;
  if (!p || p.id !== t.id || !t.resume || !s.load(p.mark.sim)) return false;
  t.resume(st, p.mark); return true;
}
export function recordTut(r: TutResult) {
  const all = loadStars(), n = r.stars.filter(Boolean).length;
  if (n > (all[r.id] ?? 0)) { all[r.id] = n; try { localStorage.setItem(STARS_KEY, JSON.stringify(all)); } catch { /* storage blocked */ } }
}
export const fmtRatio = (r: TutResult) => (r.perfect ? 'No damage taken' : r.ratio === 0 ? '0.0x' : `${r.ratio.toFixed(1)}x`);
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const star = (on: boolean) => `<span class="st${on ? ' on' : ''}">★</span>`;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

const CSS = `
#sbx .st{color:#3a424b;font-size:20px;margin-right:2px}#sbx .st.on{color:#ffc24a}
#sbx .hero{display:flex;gap:10px;align-items:stretch;flex-wrap:wrap}
#sbx .hero .big{flex:1.4;min-width:170px;background:#1b1712;border:1px solid #6b5326;border-radius:8px;padding:8px 12px}
#sbx .hero .big b{display:block;font-size:34px;line-height:1.1;color:#ffc24a}
#sbx .hero .sal{flex:1;min-width:150px;background:#161a1e;border:1px solid #3a424b;border-radius:8px;padding:8px 12px}
#sbx .hero .sal b{display:block;font-size:26px;line-height:1.15;color:#ffd07a}
#sbx .hero span{color:#9ba5af;font-size:11px;font-weight:500}
#sbx .meter{height:6px;background:#2a3036;border-radius:3px;margin-top:6px;overflow:hidden}#sbx .meter i{display:block;height:100%;background:#ffd07a}
#sbx .rows{display:flex;flex-direction:column;gap:4px}
#sbx .row{display:flex;gap:8px;align-items:center;background:#161a1e;border-radius:6px;padding:5px 8px;font-size:12px}
#sbx .row .nm{flex:1}#sbx .row .v{color:#c9cfd4;font-weight:500}#sbx .row .ok{color:#8fe388}#sbx .row .no{color:#ff8a70}
#sbx .tip{color:#ffd9a0;font-size:12px;font-weight:500;background:#211a10;border-radius:6px;padding:6px 8px}
#sbx ol{margin:0;padding-left:18px;color:#c9cfd4;font-weight:500;font-size:12.5px;display:flex;flex-direction:column;gap:3px}
#sbx .tl{display:flex;flex-direction:column;gap:6px}
#sbx .tl button{display:flex;align-items:center;gap:10px;text-align:left;width:100%;min-height:44px;padding:4px 10px}
#sbx .tl .n{color:#ffc24a;width:18px}#sbx .tl .nm{flex:1;display:flex;flex-direction:column}#sbx .tl .nm small{color:#9ba5af;font-weight:500;font-size:11px}
`;
function host() {
  ensureReportCss();
  if (!document.getElementById('tut-css')) { const st = document.createElement('style'); st.id = 'tut-css'; st.textContent = CSS; document.head.appendChild(st); }
  document.getElementById('sbx')?.remove();
  const el = document.createElement('div'); el.id = 'sbx'; document.body.appendChild(el); return el;
}
const on = (el: HTMLElement, acts: Record<string, () => void>) => el.addEventListener('click', e => {
  const a = (e.target as HTMLElement).closest('button')?.dataset.a; if (!a || !acts[a]) return; el.remove(); acts[a]();
});

// before the fight: what it teaches, the steps, and what earns each star
export function showBrief(t: TutDef, onGo: () => void, onLeave: () => void) {
  const el = host();
  el.innerHTML = `<div class="card">
    <div><div class="sub">Training ${t.n} of ${TUT_LIST.length}</div><h2>${esc(t.title)}</h2><div class="sub">${esc(t.teaches)}</div></div>
    <ol>${t.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <div class="rows">
      <div class="row">${star(true)}<span class="nm">Complete</span><span class="v">finish the objective</span></div>
      <div class="row">${star(true)}<span class="nm">${esc(t.lesson.name)}</span><span class="v">${esc(t.lesson.target)}</span></div>
      <div class="row">${star(true)}<span class="nm">Damage ratio</span><span class="v">deal at least ${t.ratio.toFixed(1)}x the damage you take</span></div>
    </div>
    <div class="sub">Pick up salvage crates on the way: wrecks drop them, and a few more lie in risky spots.</div>
    <div class="acts"><button data-a="leave">Back</button><button class="go" data-a="go">Start</button></div>
  </div>`;
  on(el, { go: onGo, leave: onLeave });
}
export function hideBrief() { document.getElementById('sbx')?.remove(); }

// after the fight: damage ratio first, salvage second, then the lesson and the rest
export function showTutReport(r: TutResult, t: TutDef, acts: { again: () => void; retry?: (() => void) | null; next: (() => void) | null; leave: () => void; breakdown?: () => void }) {
  const el = host(), n = r.stars.filter(Boolean).length;
  const tips: string[] = [];
  if (!r.win) tips.push('Finish the objective to earn any stars.');
  else {
    if (!r.lesson.ok) tips.push(t.lesson.tip);
    if (!r.stars[2]) tips.push(`Your ratio was ${fmtRatio(r)}; the target is ${t.ratio.toFixed(1)}x. Cover, arcs and flanking all raise it.`);
  }
  const ok = (b: boolean) => `<span class="${b ? 'ok' : 'no'}">${b ? '✓' : '✗'}</span>`;
  el.innerHTML = `<div class="card">
    <div><div class="sub">Training ${t.n}: ${esc(t.title)}</div><h2>${r.win ? 'Complete' : 'Failed'} in ${clock(r.time)} &nbsp;${r.stars.map(star).join('')}</h2></div>
    <div class="hero">
      <div class="big"><span>Damage ratio</span><b>${fmtRatio(r)}</b><span>${Math.round(r.dealt)} dealt / ${Math.round(r.taken)} taken · target ${t.ratio.toFixed(1)}x</span></div>
      <div class="sal"><span>Salvage recovered</span><b>${r.salvage} / ${r.salvageMax}</b><div class="meter"><i style="width:${pct(r.salvage, r.salvageMax)}%"></i></div></div>
    </div>
    ${acts.breakdown ? '<button class="dig" data-b="breakdown">Break it down</button>' : ''}
    <div class="rows">
      <div class="row">${ok(r.stars[0])}<span class="nm">Complete</span><span class="v">${r.win ? 'objective done' : 'squad lost'}</span></div>
      <div class="row">${ok(r.stars[1])}<span class="nm">${esc(t.lesson.name)}: ${esc(t.lesson.target)}</span><span class="v">${esc(r.lesson.v)}</span></div>
      <div class="row">${ok(r.stars[2])}<span class="nm">Damage ratio of ${t.ratio.toFixed(1)}x or better</span><span class="v">${fmtRatio(r)}</span></div>
    </div>
    ${tips.length ? `<div class="tip">${tips.map(esc).join('<br>')}</div>` : `<div class="sub">${n === 3 ? 'All three stars.' : ''}</div>`}
    <div class="acts"><button data-a="leave">Back to hangar</button><button data-a="again">Run it again</button>${acts.retry ? '<button class="go" data-a="retry">Retry fight</button>' : acts.next ? '<button class="go" data-a="next">Next vignette</button>' : ''}</div>
  </div>`;
  on(el, { again: acts.again, leave: acts.leave, ...(acts.retry ? { retry: acts.retry } : {}), ...(acts.next ? { next: acts.next } : {}) });
  // opens on top of this sheet, which stays as it is underneath
  el.querySelector('[data-b="breakdown"]')?.addEventListener('click', () => acts.breakdown?.());
  return true;
}

// the hangar's training list
export function showTrainingList(onPick: (id: TutId) => void, onClose: () => void) {
  const el = host(), stars = loadStars();
  el.innerHTML = `<div class="card">
    <div><h2>Training</h2><div class="sub">Short staged fights, one system each. Graded like a mission: damage ratio first, then salvage. Nothing here comes home.</div></div>
    <div class="tl">${TUT_LIST.map(t => `<button data-a="${t.id}"><span class="n">${t.n}</span><span class="nm">${esc(t.title)}<small>${esc(t.teaches)}</small></span><span>${[0, 1, 2].map(i => star(i < (stars[t.id] ?? 0))).join('')}</span></button>`).join('')}</div>
    <div class="acts"><button data-a="close">Close</button></div>
  </div>`;
  on(el, { close: onClose, ...Object.fromEntries(TUT_LIST.map(t => [t.id, () => onPick(t.id)])) });
}
export const nextTut = (id: TutId): TutId | null => { const i = TUT_LIST.findIndex(t => t.id === id); return TUT_LIST[i + 1]?.id ?? null; };
export type { Unit };


