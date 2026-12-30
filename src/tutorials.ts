import { onDuty } from './enemyAwareness';
import { deadAir } from './deadAir';
import { crossing } from './crossing';
import { line, opening, radioWave } from './crossingCopy';
// Training: short staged fights, each teaching one system the game runs on. Every vignette is graded the way a
// mission is: damage ratio (damage dealt to enemy forces per damage the squad sustained) first, then salvage recovered,
// then the vignette's own lesson metric. Three stars: complete it, hit the lesson metric, beat the ratio target.
// Winning First Contact for the first time brings salvage and damage back to the garage.
import { startRecord } from './debrief/record';
import { MW, MH } from './iso';
import { rng, T, type GameMap, type Building, type Spawn, type Site } from './map';
import { makeSandbox } from './map';
import { approachSpawn, desertIsland, FIRST_CONTACT_INLETS } from './desertLayout';
import { ABILITY, CHASSIS, DT, LANDING_RADIUS, LOCS, OVERCHARGE_SECONDS, AMBUSH, REAR, type Sim, type Loc, type Unit } from './sim';
import { BASTION_START, FIRST_PROJECT_TARGET, HARDPOINTS, PC14 } from './items';
import { defaultBehavior } from './behavior';
import { campaign, type RosterMech } from './campaign';
import { ensureReportCss } from './sandboxReport';

export type TutId = 'tut0' | 'tut1' | 'tutAir' | 'tut2' | 'tut3' | 'tut4' | 'tut5' | 'tut6' | 'tut7' | 'tut8' | 'tut9';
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
// point: a part of the squad bar to look at, not tap; shield: keep this mech's cover visible; powers: show the selected mechs' ability buttons; heat: enable Vent; rear: show the enemies' rear arcs while time runs too; select: pick this mech when the step begins; free: the player is on their own (no panel unless there is text, and the objective pins show); pin: show the pin of this objective, though it has not started; clock: seconds to show next to the title; next: a button in the panel itself; report: show this mech's damage
// Keep the actual firing position with the lesson, including when stepping through review snapshots.
export type CoverCue = 'arc' | { id: number; x: number; y: number; time: number };
export interface Coach { label?:string; part: number; parts: number; title: string; text: string; step?: string; at?: { x: number; y: number }; btn?: string; point?: string; shield?: Unit; powers?: boolean; heat?: boolean; rear?: boolean; free?: boolean; pin?: string; clock?: number; select?: Unit; next?: { label: string; plan?: boolean; go: () => void };
  alert?: boolean;
  pinAt?: { x: number; y: number }; // temporary approach marker, independent of the objective's position
  description?: string; report?: Record<Loc, number>; systems?: boolean;
  coverCue?: CoverCue; pauseLesson?: boolean; combatTip?: boolean; frameWith?: Unit; frameTarget?: boolean; pickup?: boolean; coverMark?: boolean; groundMark?: 'move' | 'jump';
  pause?: boolean; run?: boolean; look?: { x: number; y: number } }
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
// and Bastion's lift. The tank is 9.90 tiles from the lookout, just inside Kestrel's 10-tile sight.
// Keep it centered on its tile so fog and unit detection agree. Bastion starts outside missile range on the original lift.
// Targeting the tank brings Bastion into range while Kestrel keeps spotting.
// The cover beats play north of the wall: a barricade, the spots either side of it, and where the two light tanks wait, each
// out of the Kestrel's sight (10 tiles) when it is put there.
// The power beats: a tank drives up from the south to the spot across the wall from the barricade (more than 5 tiles from the
// Bastion, where a tank would stop by itself), and an enemy mech waits in the far corner. nearN and nearS are in jumping distance of it.
const entry=(id:string,lane=0)=>approachSpawn(FIRST_CONTACT_INLETS.find(a=>a.id===id)!,lane);
const FIRST: Record<'a' | 'turret' | 'wall' | 'tank' | 'hatch' | 'left' | 'right' | 'east' | 'west' | 'south' | 'raid' | 'corner' | 'nearN' | 'nearS', [number, number]> = {
  south: entry('east-raid'), raid: [17.6, 11.8], corner: entry('south-raider'), nearN: [15.5, 6.5], nearS: [15.5, 15.5],
  left: [13.5, 5.5], right: [15.5, 5.5], east: entry('east-light'), west: entry('west-light'),
  a: [12, 20], turret: [20, 15.5], wall: [8.5, 10.2], tank: [6.5, 0.5], hatch: [13, 15] };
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
// Use the same firing line, rear arc and movement rules as combat. Keep the
// marker stable while Kestrel walks, unless the Warlord turns or blocks it.
type Spot = { x: number; y: number };
// A straight line to the rear passes right by the Warlord's sensors. Send
// the scout around the outside, on the side nearest her current position.
function wideApproach(s: Sim, k: Unit, anchor: Unit, enemy: Unit) {
  const bearing = Math.atan2(anchor.y-enemy.y,anchor.x-enemy.x);
  const radius = s.sight(enemy)+1.4;
  const options:Spot[]=[];
  for(const side of [-1,1]) for(const angle of [1.42,1.56,1.26,1.75]) {
    const a=bearing+side*angle;
    const x=Math.floor(enemy.x+radius*Math.cos(a)), y=Math.floor(enemy.y+radius*Math.sin(a));
    if(x>=0 && x<s.map.w && y>=0 && y<s.map.h && !s.map.blocked[y*s.map.w+x])
      options.push({x:x+.5,y:y+.5});
  }
  return options.sort((a,b)=>dist(k,a)-dist(k,b)).find(p=>{
    const path=s.movePath(k,k.x,k.y,p.x,p.y);
    return path.length && dist(path[path.length-1],p)<.5;
  });
}

function flankSpot(s: Sim, k: Unit, enemy: Unit, previous?: Spot) {
  const clear = (p: Spot) => s.fromRear(enemy,p.x,p.y) && dist(p,enemy) <= k.maxRange &&
    s.lof(k,p.x,p.y,enemy) && s.player.every(u => u === k || dist(u,p) >= .9);
  if (previous && clear(previous)) return previous;
  const radius=k.maxRange-.25;
  const ideal = { x: enemy.x - Math.cos(enemy.torso)*radius, y: enemy.y - Math.sin(enemy.torso)*radius };
  const spots: Spot[] = [];
  for (let dx=-6; dx<=6; dx++) for (let dy=-6; dy<=6; dy++) {
    const x=Math.floor(enemy.x)+dx, y=Math.floor(enemy.y)+dy;
    const p={x:x+.5,y:y+.5};
    if (!s.map.blocked[y*s.map.w+x] && dist(p,enemy)>1.2 && clear(p)) spots.push(p);
  }
  return spots.sort((a,b)=>dist(a,ideal)-dist(b,ideal)).find(p=>{
    const path=s.movePath(k,k.x,k.y,p.x,p.y);
    return path.length && dist(path[path.length-1],p)<.5;
  });
}

// The preview can move a crowded or out-of-range landing. Only mark a pad
// whose resolved touchdown is actually close enough to damage the tank.
function landingSpot(s: Sim, k: Unit, tank: Unit) {
  const choices: Spot[]=[];
  for (let dy=-1; dy<=1; dy++) for (let dx=-1; dx<=1; dx++) {
    const p={x:Math.floor(tank.x)+dx+.5,y:Math.floor(tank.y)+dy+.5};
    if (dist(p,tank) < LANDING_RADIUS && dist(p,tank) >= k.radius+tank.radius) choices.push(p);
  }
  for (const p of choices.sort((a,b)=>dist(a,k)-dist(b,k))) {
    if (dist(p,k) > ABILITY.jump.range) continue;
    const pad=s.abilityTarget(k,p.x,p.y);
    if (pad.ok && dist(pad,tank)<LANDING_RADIUS) return pad;
  }
}
// an enemy mech that has lost its gun walks right up to its target. The ones here stop 5 tiles short, or they would end up at the
// Bastion's feet, where its missiles can't touch them (and neither could a Raider with only missiles left touch it)
// Send reinforcements to the hatch, a fixed objective. Once they have a
// contact, ordinary threat selection decides which mech to engage.
function advanceToHatch(s: Sim, enemy: Unit) {
  if (enemy.target && s.hasContact(enemy,enemy.target)) {
    if (s.lof(enemy,enemy.x,enemy.y,enemy.target)) standOff(enemy,enemy.target);
    return;
  }
  const hatch=L(...FIRST.hatch);
  if (onDuty(enemy) && !enemy.path.length && dist(enemy,hatch)>1.5 && (enemy.repath-=DT)<=0) {
    s.orderMove(enemy,hatch.x,hatch.y);
    enemy.repath=1;
  }
}
function standOff(e: Unit, b: Unit) {
  if (dist(e,b) >= 5) return;
  // An unarmed mech otherwise takes another step every time it replans,
  // eventually sitting inside Bastion's minimum missile range forever.
  e.path = [];
  e.repath = 1;
}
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
  if (!st.t0) { W.active = true; W.x = GATE.x; W.y = GATE.y; }
  if (!st.mark) {
    // Service the training squad once, before both the score baseline and
    // the retry snapshot. Keep earned salvage and the combat record intact.
    for (const u of s.player) {
      if (!u.alive || !u.parts) continue;
      for (const l of LOCS) u.parts[l].hp = u.parts[l].max;
      u.hp = u.maxHp;
      u.guard = undefined;
      u.sink = CHASSIS[u.name as Chassis].sink;
      u.abT = u.over = u.heat = u.shutdown = u.ventCD = 0;
      u.down = u.ventFrom = undefined;
      u.hot = false;
      for (const weapon of u.weapons) {
        weapon.off = weapon.rest = false;
        weapon.t = 0;
      }
      s.orderStop(u);
    }
    st.base = squadHp(s); st.mark = { sim: s.save(), base: st.base } satisfies Checkpoint;
  }
  const add = (type: Spawn['type'], i: number, o: Partial<Unit>, k: number, tough?: number) => {
    const u = s.spawn({ type, ...L(...entry('west-wave',i)), group: 'wave', tough });
    Object.assign(u, { active: true, hunts: true, ...o });
    const entryPoint=L(6.5,11.5);
    s.orderMove(u,entryPoint.x,entryPoint.y);
    for (const w of u.weapons) w.dmg = Math.max(1, Math.round(w.dmg * k));
  };
  if (!st.t0) {
    if (!st.ready) return;
    st.eta = (st.eta ?? PREP_S) - DT;
    if (st.eta > 1e-8) return;
    for (const i of [0, 1]) add('tank', i, { name: 'Tank', hp: 100, maxHp: 100 }, 0.34);
    st.t0 = s.time;
  }
  const up = grp(s, 'wave').filter(e => e.alive);
  // If the yard is empty, sweep fixed checkpoints instead of waiting at
  // the entry or using a hidden player's position as a destination.
  for (const e of up) if (onDuty(e) && !e.path.length && !e.approach && e.speed) {
    // Include the southern approach. Kestrel can still be there after
    // the flank, beyond the sight of a patrol confined to the hatch.
    const sweep=[L(...FIRST.hatch),L(...FIRST.a),L(12.5,24.5),L(14.5,5.5),L(6.5,11.5)];
    const p=sweep[e.patrolI++ % sweep.length];
    s.orderMove(e,p.x,p.y);
  }
  // A squad parked against the wall can leave the gate tanks without a
  // route to the nearest mech. Get stalled arrivals through the entrance.
  for (const e of up) if (e.kind === 'tank' && s.time - st.t0 > 4) {
    if (e.approach && e.x >= X0 + 5) e.approach = undefined;
    else if (e.x < X0 && !e.path.length && !s.teamSees('player', e)) e.approach = L(6.5, 11.5);
  }
  for (const e of up) if (e.kind === 'mech' && e.target) {
    // A stationary Bastion against the wall can also strand the second
    // wave outside the gate. Move stalled arrivals into the yard, then
    // let their usual pursuit take over as soon as they have a route.
    if (s.time - st.second > 4 && e.x < X0 + 5 && !e.path.length && !s.teamSees('player', e)) {
      const entry = L(6.5, 11.5);
      e.path = s.movePath(e, e.x, e.y, entry.x, entry.y);
    }
    // Disarmed walkers can close on a visible scout. Only stop short
    // of a missile-only defender, which cannot fire at point-blank range.
    if (!s.guns(e).length && e.target.weapons.some(w=>!w.off && w.min===0)) e.engage=1.5;
    else if (s.lof(e, e.x, e.y, e.target)) standOff(e, e.target);
  }
  // the objective is kept here and not by the sim, which would call it done when the tanks are dead
  if (!W.done) {
    W.prog = grp(s, 'wave').length - up.length;
    const front = up[0] ?? GATE; W.x = front.x; W.y = front.y;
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
function recoveryHint(s:Sim, st:TutState) {
  if (!s.crates.length) return 'All salvage recovered.';
  if (campaign().s3Banked || st.reviewed) return 'Collect the remaining salvage or finish the mission now.';
  const need = FIRST_PROJECT_TARGET - s.salvage;
  if (need > 0) return `${s.salvage} recovered. Collect ${need} more to afford either upgrade in the Lab.`;
  return `${s.salvage} recovered. Enough for either upgrade. Collect more for repairs or finish now.`;
}
const BASTION: SquadDef = { c: 'Bastion', at: FIRST.hatch, load: [...BASTION_START], hold: true };
// ---------------------------------------------------------------------------------------------------------------
export const TUTS: Record<TutId, TutDef> = {
  // First: one guided encounter with all the basics, on one mech. Plan and Execute, a first kill, what damage does, then a
  // target too big for one mech: the Kestrel spots a tank over a wall and the Bastion comes up through a hatch to shell it.
  // Then cover, on the same map: a light tank from the right, and a second one from behind, with one barricade between them.
  // Then powers: the Kestrel jumps the wall onto a tank that is shelling the Bastion, and the Bastion overcharges to stop a mech.
  // Last, a Warlord takes on the Bastion: the Kestrel overheats shooting at it, vents, and then gets behind it.
  tut0: {
    id: 'tut0', n: 1, title: 'First Contact', teaches: 'Command Kestrel on a scouting run through the scrapyard.',
    steps: ['Welcome, Commander. Your first mission is to secure the scrapyard. We’ll guide you along the way.'],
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
          { id: 'P', name: 'Defend Bastion', kind: 'destroy', x: FIRST.hatch[0], y: FIRST.hatch[1], need: 2 },
          { id: 'W', name: 'Destroy the Warlord', kind: 'kill', x: FIRST.hatch[0], y: FIRST.hatch[1], grp: 'boss' },
          { id: 'A', name: 'Survive the attack wave', kind: 'destroy', need: 4, x: FIRST.hatch[0], y: FIRST.hatch[1] },
          { id: 'Z', name: 'Recover salvage or finish', kind: 'destroy', x: FIRST.hatch[0], y: FIRST.hatch[1] },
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
      s.onHurt = (u, _n, _x, _y, from) => { if (u === s.player[0] && from === 'enemy' && u.alive) st.hits++; };
      // dug in behind the wall. It takes the Bastion, or a Kestrel that moves around the wall to engage it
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
      for (const ev of s.events) {
        if (ev.e === 'fire' && ev.target === k && (ev.u === st.one || ev.u === st.two) && s.teamSees('player', ev.u)) {
          st.coverShot = { id: ev.u.id, x: ev.u.x, y: ev.u.y, time: s.time };
        }
        if (ev.e === 'risen' && ev.u === s.player[1]) st.bastionOnline = s.time;
        if (ev.e === 'fire' && ev.u === s.player[1]) st.salvo ??= s.time;
      }
      // Give each wreck a moment before pointing out its salvage.
      if (!tank.alive) st.tankDown ??= s.time;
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
      if (one.alive) {
        // After a solo tank kill, pursuit can fail to route to Kestrel's occupied
        // tile by the barricade. Give a stalled arrival a clear firing position.
        st.advance = (st.advance ?? 0) + DT;
        if (st.advance > 4 && st.advance < 12 && one.x > X0 + 18.8 && !one.path.length && !s.enemyCanSee(one, k)) one.approach = L(18.5, 5.5);
        if (one.approach && (one.x < X0 + 18.8 || st.advance > 15)) one.approach = undefined;
        st.first = stopped; return;
      }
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
      // Release one attacker at a time. A scout at the south entrance
      // must not trigger the Raider lesson while the tank is still alive.
      const b = s.player[1], defense = o[4];
      if (!st.tank) {
        st.covEnd = { ...s.cov };
        defense.active = true;
        const t = st.tank = s.spawn({ type: 'tank', ...L(...FIRST.south), group: 'raid' });
        Object.assign(t, { name: 'Tank', hp: 170, maxHp: 170, speed: 0 });
        t.weapons[0].dmg = 3;
      }
      const t: Unit = st.tank;
      for (const ev of s.events) {
        if (ev.e === 'land' && ev.u === k && ev.hits.includes(t.id)) st.landed = true;
        if (ev.e === 'fire' && ev.u === t && ev.target === b) st.shelling = true;
      }
      if (t.alive) {
        defense.x=t.x; defense.y=t.y;
        st.wait = (st.wait ?? 0) + DT;
        if (!st.drive && st.wait > 1) {
          st.drive = true; t.speed = 2.4; t.active = true;
          t.approach = L(...FIRST.raid);
        }
        // Don't wait forever for a destination already occupied by a player.
        if (t.approach && (dist(t,t.approach)<.15 || st.wait>8)) {
          t.approach=undefined; t.path=[]; t.speed=0; st.raid=true;
        }
        return;
      }
      if (!st.mech) {
        st.lull2 = (st.lull2 ?? 0) + DT;
        defense.prog = 1;
        if (st.lull2 <= 1.5) return;
        const m = st.mech = s.spawn({ type: 'Raider', ...L(...FIRST.corner), group: 'raid', tough: 0.6 });
        Object.assign(m, { speed: 1.9, active: true, retreated: true, maxRange: 7, engage: 5 });
        m.weapons = m.weapons.filter(w => w.kind !== 'missile');
        for (const w of m.weapons) w.dmg = Math.ceil(w.dmg * 0.3);
      }
      const m: Unit = st.mech;
      if (m.alive) {
        defense.prog=1; defense.x=m.x; defense.y=m.y;
        advanceToHatch(s,m);
        if (s.teamSees('player',m)) st.met = true;
        if (st.met && b.over > 0) st.charged = true;
        for (const ev of s.events) {
          if (ev.e === 'fire' && ev.u === b && ev.target === m && b.over > 0) st.fast = (st.fast ?? 0) + 1;
        }
        return;
      }
      if (!defense.done) {
        defense.prog = defense.need; defense.done = true;
        s.events.push({ e: 'obj', o: defense });
      }
      // the Warlord: heat first, then its back. It comes from the first of these corners nobody is watching.
      if (!st.boss) {
        o[5].active = true;
        const from = ['south-boss','south-raider','east-raid','west-light'].map(id=>L(...entry(id)));
        // A little more armor keeps the heat lesson in play when Bastion's
        // longer-range missiles start landing earlier in this encounter.
        const w: Unit = st.boss = s.spawn({ type: 'Warlord', ...(from.find(p => s.player.every(u => dist(u, p) > s.sight(u) + 0.5)) ?? from[0]), group: 'boss', tough: 1.05 });
        Object.assign(w, { speed: 0, active: true, retreated: true }); for (const g of w.weapons) g.dmg = Math.ceil(g.dmg * 0.2);
        w.torso = w.ptorso = w.face = w.pface = Math.atan2(b.y - w.y, b.x - w.x);
        k.sink = CHASSIS.Kestrel.sink; // heat counts from here on
      }
      const w: Unit = st.boss;
      // Credit the shooter even when the first rear hit is the killing blow.
      for (const ev of s.events) {
        if (ev.e === 'rear' && ev.u === w && ev.src === k) {
          st.ambushed ||= ev.ambush;
          st.rear = (st.rear ?? 0) + 1;
          st.rearT ??= s.time;
        }
      }
      if (!w.alive) {
        if (st.flankHold && k.holdFire) s.setHoldFire(k,false);
        st.over = (st.over ?? 0) + DT;
        if (st.over > 2.5 && !k.jump) { st.prep = true; finale(s, st); }
        return;
      }
      st.lull3 = (st.lull3 ?? 0) + DT;
      if (st.lull3 > 1.5) {
        w.speed = CHASSIS.Warlord.speed; advanceToHatch(s,w);
      }
      if (s.teamSees('player',w)) st.brawl = true;
      for (const ev of s.events) {
        if (ev.e === 'fire' && ev.u === k && ev.target === w) st.lasers = true;
        if (ev.e === 'restart' && ev.u === k) st.cooled = true;
      }
      if (st.lasers) st.bout = (st.bout ?? 0) + DT;
      if (k.shutdown > 0 && k.ventFrom === undefined && !st.cooled) st.down = true;
      if (k.hot) st.hot = true;
      // Don't trap a player who stops firing or never reaches the warning.
      if ((st.hot && !k.hot && k.heat <= 30) ||
          (!st.hot && st.bout > 25)) st.cooled = true;
    },
    lessonVal(s, st) { const p = Math.max(0, pct(st.base - squadHp(s), st.base)); return { v: st.base ? `${p}% lost` : 'not reached', ok: !!st.base && p < 35 }; },
    resume(st, mark) { Object.assign(st, { prep: true, base: mark.base, mark }); },
    coach(s, v, part, st) {
      if (st.prep) {
        const own = { part: 13, parts: 13, title: 'On your own', powers: true, heat: true, free: true };
        const lead = s.player[0].alive ? s.player[0] : s.player[1], mid = s.player.every(u => u.alive) ? { x: (s.player[0].x + s.player[1].x) / 2, y: (s.player[0].y + s.player[1].y) / 2 } : lead;
        if (!st.ready) return { ...own, title: 'Incoming Wave', step: 'brief', pin: 'A', pinAt:GATE, look: GATE, combatTip:true,
          text: `Both mechs are fully repaired. You have ${PREP_S} seconds to prepare for an attack from A.`,
          next: { label: 'Plan defense', plan: true, go: () => { st.ready = true; } } };
        if (!st.t0) return { ...own, title: 'Hold the Gate', step: st.eta <= 0 ? 'go' : 'ready', pin: 'A', pinAt:GATE, combatTip:true,
          look: { x: (mid.x + GATE.x) / 2, y: (mid.y + GATE.y) / 2 }, run: st.eta <= 0, clock: st.eta ?? PREP_S,
          text: !v.paused ? 'Watch the opening at A.' : s.player.some(u => u.alive && u.path.length) ? 'Tap Execute to move into position.' : 'Position your mechs to cover A. Tap Execute when ready.',
          next: { label: 'Start wave now', go: () => { st.eta = 0; } } };
        if (st.finish) return { ...own, step:'finish',run:true,text:'' };
        if (s.objectives[6].done) return { ...own, title: 'Yard Secure', step: 'mop', combatTip:true,
          text: recoveryHint(s,st),
          next: { label: 'Finish mission', go: () => { st.finish = true; } } };
        if (v.paused && st.pauseContact && s.enemies.some(e=>e.id===st.pauseContact && e.group==='wave' && e.alive))
          return { ...own, step:st.second?'second':'wave', title:st.second?'Mechs Spotted':'Tanks Spotted',
            description:'Your squad has spotted the enemy at A.',text:'Tap Execute to continue.',btn:'mode' };
        // Vent can disappear between touchstart and touchend as a mech cools.
        // Explain it once, without making that transient button a required tap.
        const hot = s.player.some(u => u.alive && u.hot && s.canVent(u));
        if (!v.paused && hot && s.time - st.t0 >= 4 && (!st.clear || st.second)) st.ventHintAt ??= s.time;
        if (!v.paused && st.ventHintAt !== undefined && s.time - st.ventHintAt < 4 && (!st.clear || st.second))
          return { ...own, step:st.second?'second':'wave', title:'Emergency Cooling', combatTip:true,
            text:'Tap Vent to clear heat with a brief stop. A full bar means shutdown is close.' };
        return { ...own, combatTip:true, step: st.second ? 'second' : st.clear ? 'lull' : 'wave',
          text: st.second ? '' : st.clear ? 'Two mechs inbound through the same gate.' : s.time - st.t0 < 4 ? 'Tanks coming through A.' : '' };
      }
      const k = s.player[0], b: Unit | undefined = s.player[1], [gun, tank] = s.enemies, A = L(...FIRST.a), W = L(...FIRST.wall), H = L(...FIRST.hatch);
      // (a patrol never stops, so a mech on one has been there once it passes by, and is free to be sent somewhere else)
      const there = (u: Unit, p: { x: number; y: number }) => dist(u, p) < 1.2 && (!u.path.length || !!u.loop);
      const bound = (u: Unit, p: { x: number; y: number }) => there(u, p) || (!u.loop && !!u.dest && u.path.length > 0 && dist(u.dest, p) < 1.2);
      const attacks = (u: Unit, t: Unit) => u.target === t || !!u.queue?.some(q => q.k === 'attack' && q.t === t);
      const only = (u: Unit) => v.selected.length === 1 && v.selected[0] === u;
      const execute = (text = 'Tap Execute to continue.') => v.paused ? { text, btn: 'mode' } : { text: '' };
      // Don't interrupt an independent order to repeat a suggested one.
      const asked: { x: number; y: number }[] = st.asked ??= [];
      const own = (u: Unit) => u.order === 'attack' ? !u.auto && !!u.target?.alive && !asked.includes(u.target) : !u.loop && u.path.length > 0 && !!u.dest && !asked.some(q => dist(q, u.dest!) < 1.7);
      const order = (u: Unit, p: { x: number; y: number }, text: string): Pick<Coach,'text'|'at'|'btn'> => {
        if (p !== u && own(u)) return v.paused ? { ...execute('Tap Execute to try your plan.'), at: p } : { text: '' };
        if (p !== u && !asked.includes(p) && !(asked.length && !('hp' in p) && dist(asked[asked.length - 1], p) < 0.1)) asked.push(p);
        if (p !== u && !('hp' in p) && u.path.length && bound(u, p)) return execute();
        if (!v.paused && part < 2) return { text: 'Tap Plan to give orders.', btn: 'mode' };
        return only(u) ? { text, at: p } : { text: `Tap ${u.name} to select it.`, at: u, btn: 'card' + s.player.indexOf(u) };
      };
      const observe = (key: string, text: string, point?: string, duration = 4) => {
        const times = st.observations ??= {};
        times[key] ??= s.time;
        return s.time - times[key] < duration ? { text, point } : { text: '' };
      };
      if (part <= 2 && gun.alive && s.teamSees('player', gun)) st.turretSeen = true;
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
      else if (part < 2 && (st.turretSeen || there(k, A) || !gun.alive || attacks(k, gun) || ((!k.path.length || k.loop) && dist(k, L(8, 25)) > 3))) part = 2;
      part = Math.max(1, part);
      const C = (title: string, c: Partial<Coach> & { text: string }): Coach => ({ part, parts: 13, title, powers: part >= 9, heat: part >= 11, ...c });
      if (part === 1) {
        if (bound(k, A)) return C('Route set', execute('Tap Execute to move.'));
        const prompt = order(k, A, 'Tap the gold marker to plan a route.');
        if (prompt.btn === 'card0') return C('Meet the Scout', { ...prompt,
          description: 'Kestrel is your scout. Fast and lightly armored, it excels at finding enemies ahead of your squad.' });
        return C(only(k) ? 'Plot a route' : 'Your scout', prompt);
      }
      const midway = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: (a.x+b.x)/2, y: (a.y+b.y)/2 });
      if (part === 2) {
        const now = { step: st.turretSeen ? 'contact' : '', look: midway(k, gun) };
        if (gun.alive && v.paused && st.turretPaused && !st.pauseExplained && s.teamSees('player', gun)) {
          return C('Tactical Pause', { ...now, pauseLesson: true, frameWith: gun,
            text: 'When your squad spots a new enemy outside combat, the game pauses automatically. This tactical pause gives you time to react.',
            next: { label: 'Continue', go: () => { st.pauseExplained = true; } } });
        }
        if (gun.alive && !attacks(k, gun) && s.teamSees('player', gun)) {
          const target = order(k, gun, 'Tap the turret to target it.');
          return C('Turret Spotted', { ...now, ...target, ...(target.at === gun && !target.btn && target.text ?
            { description: 'Kestrel has spotted an enemy gun turret.', frameTarget: true } : {}) });
        }
        if (!gun.alive && st.calm > 1.6 && st.loot) {
          const crate = st.loot, focus = { step: 'loot', look: midway(k, crate) };
          if (bound(k, crate)) return C('Collect Salvage', { ...focus, ...execute('Tap Execute to collect the salvage.') });
          if (!only(k)) return C('Collect Salvage', { ...focus, text: 'Tap Kestrel to select it.', at: k, btn: 'card0' });
          return C('Collect Salvage', { ...focus, text: 'Tap the gear to collect salvage.', at: crate,
            description: 'Kestrel picks up salvage by walking over it.', frameTarget: true, pickup: true });
        }
        if (!gun.alive) return C('Turret down', execute());
        if (!attacks(k, gun)) return C('Out of sight', { ...order(k, A, 'Move to the marker to find the turret.'), ...now });
        if (v.paused) return C('Target locked', { ...now, ...execute('Tap Execute to resume gameplay.') });
        return C('Stay on Target', { ...now, text: 'No new orders needed. Kestrel will close in and keep firing until the turret is down.', combatTip: true });
      }
      if (part === 3) {
        if (st.readReport) return C('System Damage', { text: 'System damage changes how your mech fights.', systems: true,
          next: { label: 'Continue', go: () => { st.checked = true; } } });
        // Snapshot the encounter once. The icon on the squad card stays live.
        const report = st.turretReport ??= Object.fromEntries(LOCS.map(l => [l, k.parts![l].hp / k.parts![l].max]));
        return C('Damage Report', { text: 'Your mech’s arms, legs and torso take damage separately. This damage report shows Kestrel’s remaining armor after the fight.',
          report, look: k, next: { label: 'Continue', go: () => { st.readReport = true; } } });
      }
      if (part === 4) {
        const visible = s.teamSees('player', tank);
        // Vision can refresh on the last stride, before the move order clears.
        const atWall = dist(k, W) < 0.3 && !s.lof(k, k.x, k.y, tank);
        if (visible && (atWall || there(k, W) || !k.path.length || k.loop || tank.hp < tank.maxHp)) st.seen = true;
        if (!st.seen && (!bound(k, W) || (!visible && !k.path.length && dist(k, W) > 0.08))) return C('Recon', { ...order(k, W, 'Move up to the wall for a look.'), look: midway(k,W) });
        if (st.seen) return C('Tank Spotted', { step: 'seen', look: midway(tank,k), frameWith: tank,
          text: atWall ? 'Kestrel can see the tank over this wall, but its lasers sit too low to fire over it.'
            : 'Kestrel has spotted a heavy tank. Call in Bastion for support.',
          next: { label: 'Call for reinforcements', go: () => { st.called = true; s.raise(squadOf(BASTION), H.x, H.y); } } });
        if (v.paused && visible) return C('Tank Spotted', { ...execute('Tap Execute to continue to the wall.'), description: 'Kestrel has spotted a heavy tank beyond the wall.' });
        return C('Recon', execute('Tap Execute to advance.'));
      }
      if (part === 5) {
        // Give the lift and BASTION ONLINE callout the screen for one second
        // at normal speed. An early selection or order still works immediately.
        if (!b) return C('Reinforcements', { step: 'rise', run: true, look: H, ...execute() });
        if (!v.paused && !only(b) && !attacks(b,tank) && s.time - st.bastionOnline < 0.6)
          return C('Reinforcements', { step: 'rise', look: H, text: '' });
        const now = { step: 'up', look: midway(tank,H) };
        const rack = b.weapons.findIndex(w=>w.kind==='missile');
        const type = rack < 0 ? 'Direct fire' : 'Indirect fire';
        const index = Math.max(0, rack);
        if (!s.teamSees('player', tank)) return C('Lost sight of the tank', { ...bound(k,W) ? execute() : order(k,W,'Send Kestrel back to the wall.'), ...now });
        if (!attacks(b, tank)) {
          const target = order(b,tank,'Tap the tank to target it.');
          if (target.btn === 'card1') return C('Meet the Artillery', { ...target, step: 'introduce', look: H, frameWith: b,
            description: 'We’ve deployed Bastion to your position. This heavily armored artillery mech excels at striking enemies from long range.' });
          return C(type, { ...now, ...target, ...(target.at === tank && !target.btn && target.text ?
            { step: 'aimTank', description: rack < 0 ? 'Bastion needs a clear shot. Target the tank to close in.' : 'Bastion can fire rockets over barriers.', frameTarget: true } : {}) });
        }
        if (v.paused) return C(type, { ...execute(rack < 0 ? 'Tap Execute to engage.' : 'Tap Execute to launch missiles.'), ...now });
        // Leave the approach and first volley unobstructed.
        if (st.salvo === undefined || s.time <= st.salvo + 2.5) return C(type, { text: '', ...now, frameWith: b });
        return C('Reloading', { ...now, combatTip: true,
          ...observe('reload',`Each weapon reloads between shots. When the ${b.weapons[index]?.short ?? 'weapon'} bar fills up, that weapon can fire again.`,`gun-1-${index}`,10) });
      }
      if (part === 6) {
        const crate = st.prize;
        if (!crate || !s.crates.includes(crate) || (!v.paused && s.time - st.tankDown < 1.5)) return C('Tank down', { text: '' });
        const now = { step: 'tankLoot', look: crate };
        if (s.player.some(u => u.alive && bound(u, crate))) return C('Salvage', { ...now, ...execute('Tap Execute to recover the salvage.') });
        const scout = k.alive ? k : b;
        if (!only(scout)) return C('Salvage', { step: 'selectCollector', look: scout, frameWith: scout,
          description: scout === k ? 'Kestrel can reach the salvage faster than Bastion.' : undefined,
          text: `Tap ${scout.name} to select it.`, at: scout, btn: scout === k ? 'card0' : 'card1' });
        return C('Salvage', { ...now, text: 'Tap the gear to collect salvage.', at: crate, frameTarget: true, pickup: true });
      }
      const select = (u: Unit, title: string, description: string) => C(title,{
        step: 'select'+u.id, look: u, frameWith: u, at: u, btn: 'card'+s.player.indexOf(u),
        description, text: `Tap ${u.name} to select it.`
      });
      const resume = (u: Unit) => {
        if (!only(u)) return select(u, 'Orders on Hold', `${u.name} is waiting.`);
        return C('Orders on Hold',{description: `${u.name} is waiting. Its weapons are idle.`,
          text:'Tap Open Fire to rejoin the fight.',btn:'pause'});
      };
      // Paused orders queue behind the current route. A patrol never
      // finishes, so let the player clear it before queuing a guided order.
      const actor = part === 10 ? b : k;
      if (part >= 8 && actor?.loop && (v.paused || actor.queue?.length)) {
        const reason = `${actor.name} is on patrol. New orders will wait behind the loop.`;
        if (!only(actor)) return select(actor,'Patrol Active',reason);
        return C('Patrol Active',{ description:reason, text:'Tap Stop to clear the patrol.', btn:'stop' });
      }
      if ((part === 7 || part === 8) && (k.held || k.holdFire)) return resume(k);
      if (part === 7) {
        const spot = shelter(s,one!), spotted = s.contactHistory.seen.includes(one!.id);
        // First sighting triggers one pan, even if the cover prompt hasn't changed or auto-pause is off.
        const now = spotted
          ? { step: 'coverContact', look: midway(k,one!), frameWith: one }
          : { select: k, look: midway(k,spot) };
        const approach = spotted ? {} : { pin: 'A', pinAt: L(...FIRST.east) };
        const discovery = v.paused && st.pauseContact === one!.id
          ? 'Kestrel spotted a new tank, triggering a tactical pause.' : '';
        const hid = covered(s,k,one!), big = b && dist(b.dest && b.path.length ? b.dest : b, L(14.5,5.5)) < 2.6;
        if (!bound(k,spot) && !hid) {
          if (big && !only(k)) return C('Use Kestrel', { ...order(k,spot,''), text: 'The barricade is too low for Bastion.', ...now });
          const move = order(k,spot,'Tap the gold ring to move Kestrel into cover.');
          return C('Take cover', { ...now, ...approach, ...move, ...(move.at === spot && !move.btn && move.text ? {
            frameTarget: true, coverMark: true, description: discovery || (approach.pin ? 'An enemy tank is approaching from A.' : 'An enemy tank is closing in.') } : {}) });
        }
        // Arrival can precede contact by a fraction of a second. Introduce
        // the arc once the tank is visible, even if auto-pause is disabled.
        if (!spotted || !hid || s.coverInfo(k,one!.x,one!.y)?.lvl !== 2)
          return C('Take cover', { ...now, ...approach, description: discovery || undefined,
            ...execute(hid ? 'Tap Execute to continue.' : 'Tap Execute to take cover.') });
        const explain = (title: string, body: string, cue: CoverCue) => C(title, {
          ...now, shield: k, coverCue: body ? cue : undefined,
          ...(v.paused ? { description: body, ...execute() } : { combatTip: true, text: body })
        });
        const arc = observe('covered', (discovery ? discovery+' ' : '') +
          'The green arc shows which side of Kestrel’s legs and torso the barricade protects.',undefined,5);
        if (arc.text) return explain('Behind the Barricade',arc.text,'arc');
        const shot = st.coverShot;
        // Wait for a visible shot aimed at the scout, whether or not it hits.
        if (shot?.id === one!.id && (s.time - shot.time <= 1.15 || st.observations.incoming !== undefined)) {
          const tip = observe('incoming','Arrows show where fire is coming from. A green arrow means Kestrel has cover in that direction. Red means it’s exposed.',undefined,5);
          return explain('Incoming Fire',tip.text,shot);
        }
        return C('Behind the Barricade', { ...now, ...execute() });
      }
      if (part === 8) {
        // Give the move on sight, while the player can still plan it before
        // the first shot. Only describe a red arrow if one has actually appeared.
        if (!two || !s.teamSees('player',two)) return C('Tank down', execute());
        const spot = shelter(s,two), hid = covered(s,k,two);
        const now = { step: 'flank', select: k, look: midway(spot,two), shield: k };
        if (!bound(k,spot) && !hid) {
          const move = order(k,spot,'Tap the gold ring to move Kestrel to the other side of the barricade.');
          const shot = st.coverShot;
          const exposed = shot?.id === two.id && s.time - shot.time <= 1.15 && !s.coverInfo(k,two.x,two.y)?.lvl;
          return C(exposed && !v.paused ? 'Switch Sides' : 'Second Tank Spotted', { ...now, ...move, ...(move.at === spot && !move.btn && move.text ? {
            frameTarget: true, coverMark: true, coverCue: exposed ? shot : undefined,
            description: exposed ? 'The red arrow means Kestrel has no cover against the second tank.' : 'A second tank is approaching from Kestrel’s unprotected side.'
          } : {}) });
        }
        return C('Switch Sides', { ...now, ...execute(hid ? 'Tap Execute to continue.' : 'Tap Execute to move Kestrel into cover.') });
      }
      // The late lessons use the same live controls as the opening encounters.
      // Show one actionable order, or a quiet observation while time runs.
      const proceed = (title: string, text = 'Tap Execute to continue.') => C(title,execute(text));
      const attack = (u: Unit, enemy: Unit, title: string, description: string) => {
        if (!only(u)) return select(u,title,description);
        return C(title,{ step: 'target'+enemy.id, look: midway(u,enemy), frameTarget: true,
          description, text: `Tap the ${enemy.name} to target it.`, at: enemy });
      };
      const move = (spot: Spot, title: string, description: string, text: string) => {
        if (!only(k)) return select(k,title,description);
        return C(title,{ step:'move', look:midway(k,spot), at:spot, groundMark:'move',
          description, text });
      };
      const queued = (u: Unit) => u.queue?.some(q=>q.k==='ability');
      if (part === 9) {
        const enemy = raider!;
        if (k.jump || queued(k)) return k.held && !k.jump ? resume(k) : proceed('Jump Jets','Tap Execute to jump.');
        if (!st.raid) {
          if (!s.teamSees('player',enemy)) return proceed('Regroup');
          return C('Tank Spotted',{ step:'approach', look:midway(b!,enemy), frameWith:enemy,
            description:'A tank is closing in on Bastion.', ...execute() });
        }
        const sight = s.teamSees('player',enemy);
        if (k.held) return resume(k);
        if (st.landed && !v.paused) {
          const hit = observe('land','Kestrel’s landing damaged the tank.',undefined,3);
          if (hit.text) return C('Jump Impact',{ ...hit,combatTip:true });
        }
        if (attacks(k,enemy) || k.path.length && !k.loop) return proceed('Intercept','Tap Execute to advance.');
        const landing = sight ? landingSpot(s,k,enemy) : undefined;
        if (!sight || (!landing && dist(k,enemy) > ABILITY.jump.range)) {
          const near = L(...(k.y < Y0+9 ? FIRST.nearN : FIRST.nearS));
          if (!there(k,near) && dist(k,L(...FIRST.raid)) >= 2) return move(near,'Close the Distance',
            sight ? `Jump Jets can carry Kestrel up to ${ABILITY.jump.range} tiles.` : 'Kestrel can spot the tank from the wall.',
            'Tap the gold ring to move closer.');
          if (!sight) return move(L(...FIRST.raid),'Find the Tank','The tank is out of sight.','Tap the gold ring to scout ahead.');
        }
        if (st.landed || !s.canUse(k) || !landing) {
          if (s.canShoot(k,enemy)) return proceed('Intercept');
          return attack(k,enemy,'Intercept','Kestrel can close in and fire its lasers.');
        }
        if (!only(k)) return select(k,'Defend Bastion','Kestrel can jump across the wall to intercept the tank.');
        const now = { step:'raid', look:midway(k,enemy), frameWith:enemy };
        if (v.armed === k) return C('Jump Jets',{ step:'land', look:landing,
          description:'Landing beside an enemy deals damage.', text:'Tap the gold ring to land.', at:landing,
          groundMark:'jump' });
        return C('Defend Bastion',{ ...now, description:st.shelling ? 'The tank is firing on Bastion.' : 'Kestrel can leap over obstacles.',
          text:'Tap Jump Jets.', btn:'ab0' });
      }
      if (part === 10) {
        if (!b || !mech || !s.teamSees('player',mech)) return proceed('Defend Bastion');
        const now = { step:'mech', look:midway(b,mech), frameWith:mech };
        if (b.held || b.holdFire) return resume(b);
        if (queued(b)) return proceed('Overcharge','Tap Execute to activate Overcharge.');
        if (b.fire || b.loop) return attack(b,mech,'Raider Spotted','Bastion has a clear shot.');
        if (!s.canShoot(b,mech)) {
          if (attacks(b,mech) || b.path.length && !b.loop) return proceed('Weapon Range','Tap Execute to reposition.');
          return attack(b,mech,'Weapon Range',s.tooClose(b,dist(b,mech))
            ? 'Bastion needs room to fire. Targeting the Raider makes it back up.'
            : 'Bastion will move into firing range.');
        }
        if (!st.charged && !b.over && s.canUse(b)) {
          if (!only(b)) return select(b,'Raider Spotted','An enemy mech is closing in on Bastion.');
          return C('Overcharge',{...now, description:`Bastion can reload twice as fast for ${OVERCHARGE_SECONDS} seconds.`,
            text:'Tap Overcharge.',btn:'ab1'});
        }
        if (v.paused) return C(b.over>0?'Overcharge Active':'Engage the Raider',{
          ...now,...execute('Tap Execute to fire.') });
        if (b.over>0 && st.fast) return C('Overcharge',{ ...now, combatTip:true,
          ...observe('boost','Watch the reload bar fill faster during Overcharge.',`gun-1-${Math.max(0,b.weapons.findIndex(w=>w.loc==='t'))}`) });
        return C('Engage the Raider',{...now,text:''});
      }
      if (boss && st.rearT !== undefined && s.time - st.rearT < 4 && !v.paused && !k.hot)
        return C(st.ambushed?'Ambush':'Rear Hit',{ rear: true, combatTip: true, text: st.ambushed?`An undetected rear salvo deals ${AMBUSH}× damage.`:`Shots from behind deal ${REAR}× damage.` });
      if (!boss || !boss.alive) return proceed('Regroup');
      const heat = { point:'heat-0' };
      if (k.shutdown > 0) return C(k.ventFrom === undefined ? 'Heat Shutdown' : 'Venting Coolant',{
        ...heat, step:'cool', look:k, ...(v.paused
          ? { description:'Kestrel will restart once it cools.', ...execute() }
          : { combatTip:true, text:'Kestrel will restart automatically at zero heat.' }) });
      if (!s.teamSees('player',boss)) return proceed('Regroup');
      const needsCooling = part === 11 && s.canVent(k);
      if (!needsCooling && s.silent(k)) {
        if (v.paused) return proceed('Lasers Offline','Tap Execute to access the weapons.');
        const gun=k.weapons.findIndex(w=>!w.off);
        return C('Lasers Offline',{description:'Both of Kestrel’s lasers are switched off.',
          text:'Tap a laser to switch it on.',btn:'gun-0-'+gun});
      }
      if (part === 11) {
        if (needsCooling) return C('Heat Warning',{step:'hot',look:k,
          description:'A full bar means shutdown is close. Vent briefly stops Kestrel and clears all heat.',
          text:'Tap Vent on Kestrel’s alert.',btn:'vent-0'});
        if (k.held || k.holdFire) return resume(k);
        if (!attacks(k,boss)) return attack(k,boss,'Warlord Spotted','Bring Kestrel’s lasers into the fight.');
        if (v.paused) return proceed('Engage the Warlord','Tap Execute to attack.');
        if (!st.lasers) return C('Closing In',{text:''});
        return C('Weapon Heat',{ ...heat, combatTip:true,
          ...observe('heat','Each laser shot adds heat. Watch the orange bar on Kestrel’s card.','heat-0',6) });
      }
      const now = {step:'flank',rear:true,look:midway(k,boss)};
      // Let the actual targeting score shift toward Bastion before flanking.
      if (!st.rear && !k.holdFire && boss.target===k && !s.fromRear(boss,k.x,k.y) && b?.alive && !b.holdFire && s.canShoot(b,boss)) {
        if (!only(k)) return select(k,'Draw Fire','Let Bastion draw the Warlord’s fire.');
        st.flankHold=true; st.wideDone=false; st.wide=undefined;
        return C('Draw Fire',{...now,description:'Firing draws attention. Let Bastion take over while Kestrel moves.',text:'Tap Hold Fire.',btn:'pause'});
      }
      if (k.holdFire && st.flankHold && b?.alive && !b.holdFire && !st.wideDone) {
        st.wide ??= wideApproach(s,k,b,boss);
        if (st.wide && !there(k,st.wide)) {
          if (bound(k,st.wide)) return proceed('Break Contact','Tap Execute to move wide.');
          return move(st.wide,'Break Contact','Move wide so Bastion can draw fire.',
            'Tap the gold ring to break contact.');
        }
        st.wideDone=true;
      }
      // Wait for the scout to settle behind the target. Opening fire as
      // she clips the edge of the arc can turn it before the next barrel.
      if (k.holdFire && ((!k.path.length && s.fromRear(boss,k.x,k.y)) ||
          !b?.alive || b.holdFire || !s.canShoot(b,boss))) return resume(k);
      if (k.jump || queued(k) || (k.path.length && !k.loop && k.dest && ((st.back && dist(k.dest,st.back)<.8) || s.fromRear(boss,k.dest.x,k.dest.y)))) {
        if (k.held && !k.jump) return resume(k);
        return C('Flank the Warlord',{...now,...execute('Tap Execute to flank the Warlord.')});
      }
      if (s.fromRear(boss,k.x,k.y) && s.canShoot(k,boss)) {
        if (k.held) return resume(k);
        return C('Rear Armor',{...now,...execute('Tap Execute to fire.')});
      }
      st.back = flankSpot(s,k,boss,st.back);
      if (!st.back) return attacks(k,boss) && !k.held ? proceed('Engage the Warlord') :
        attack(k,boss,'Engage the Warlord','Kestrel needs a clear shot.');
      return { ...move(st.back,'Flank the Warlord','The orange arc marks weaker rear armor.',
        'Tap the gold ring behind the Warlord.'),rear:true };
    },
  },

  tut1: crossing,
  tutAir: deadAir,

  // Firing arcs. Track the fitted torso weapon or the first available arm.
  tut2: {
    id: 'tut2', n: 4, title: 'Swing the guns', teaches: 'Line up your weapons with targets on different sides of Bastion.',
    steps: [
      'Black terrain is unexplored. Gray terrain is out of sight. Scout for four turrets.',
      'Select Bastion. Each weapon’s wedge shows where it can fire.',
      'Target a turret outside the wedge. Watch Bastion turn to line up the shot.',
      'Move closer if the turret is beyond the outer ring.',
      'Choose the next target as soon as a turret falls.',
    ],
    hint: 'Scout the black areas and tap a visible turret to line up the shot. Watch the firing arc of your torso weapon, or the first arm if the torso is empty.',
    squad: [{ c: 'Bastion', at: [14, 9], load: [...BASTION_START] }],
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
        crates: [[18.5, 6.5, 25]], extra: { noDrop: true },
      });
    },
    setup(s) { for (const e of s.enemies) e.group = 'all'; },
    ratio: 3,
    lesson: { name: 'Keep firing', target: 'Fire at least 70% of available shots with the torso weapon or first fitted arm', tip: 'Keep a turret in range and select the next one as soon as your target falls.' },
    track(s, st) {
      const b = s.player[0]; if (!b?.alive) return;
      const gun = b.weapons.find(w => w.loc === 't') ?? b.weapons[0];
      if (!gun || gun.off) return;
      if (s.enemies.some(e => e.alive && s.playerSees.has(e) && dist(e, b) <= gun.range && dist(e, b) >= gun.min)) {
        const cycle = gun.cd / (b.over > 0 ? 2 : 1) + (gun.itemId === PC14.id ? PC14.charge : 0);
        st.cycles = (st.cycles ?? 0) + DT / cycle;
      }
      for (const ev of s.events) if (ev.e === 'fire' && ev.u === b && ev.w === gun) st.fired = (st.fired ?? 0) + 1;
    },
    lessonVal(_s, st) {
      const could = Math.max(1, Math.floor(st.cycles ?? 0)), p = Math.min(100, pct(st.fired ?? 0, could));
      return { v: `${p}% (${st.fired ?? 0} of ${could})`, ok: p >= 70 };
    },
  },

  // 3. Cover: hold a line of barricades and a wall against a push, then a flanker from the west.
  tut3: {
    id: 'tut3', n: 5, title: 'Hold the line', teaches: 'Cover only works from one side, and how much it hides depends on chassis size',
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
        f.active = true; s.orderMove(f,L(13,16).x,L(13,16).y); s.events.push({ e: 'reinforce', x: f.x, y: f.y }); st.flankT = s.time;
      }
      // holding for two minutes counts as a win
      if (s.time >= 120 && s.player.some(u => u.alive)) s.finish('win');
    },
    lessonVal(s) { const p = pct(s.cov.blocked, s.cov.shots); return { v: `${p}% of ${s.cov.shots} shots`, ok: s.cov.shots > 0 && p >= 20 }; },
  },

  // 4. Walls and heights: a wall with one gap. Hug the wall and fire over it; missiles arc over anything.
  tut4: {
    id: 'tut4', n: 6, title: 'Over the wall', teaches: 'Walls block movement and shots, unless you hug them; missiles arc over',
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
    id: 'tut5', n: 7, title: 'Hammer and anvil', teaches: `Hits from behind a mech do ${REAR}x damage; enemies turn toward whoever they fight`,
    steps: [
      'The Warlord faces west. Its rear arc is the orange outline behind it.',
      'The Warden is the anvil: attack from the front, from cover, so the Warlord turns to face it.',
      'Use Hold Fire and send Kestrel around a side lane. Stay more than two tiles behind the Warlord and out of sight for five seconds.',
      `Tap Open Fire from behind. An undetected opening salvo deals ${AMBUSH}× damage. Other rear hits deal ${REAR}×.`,
    ],
    hint: `One mech draws the Warlord's fire from the front while the other gets behind it.\nThe orange arc marks its rear. An undetected direct-fire salvo deals ${AMBUSH}× damage. Firing reveals you.`,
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
    id: 'tut6', n: 8, title: 'Disarm', teaches: 'Limbs and their weapons can be shot off; losing a leg slows you down',
    steps: [
      'Hits land on a random part: torso 25%, each arm 20%, each leg 17.5%. Focus fire breaks limbs faster.',
      'Put both mechs on one Raider. When its right arm goes, its autocannon goes offline with it.',
      'Your Warden\'s left arm is nearly gone. When it breaks, its mounted weapon goes offline. Turn so your other guns bear.',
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
    id: 'tut7', n: 9, title: 'Slip the patrol', teaches: 'Wake rings, patrol loops, and that waking one enemy wakes its whole lance',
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
    id: 'tut8', n: 10, title: 'Smoke, jump, overcharge', teaches: 'The three chassis abilities, aimed with a live preview, combined into one push',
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
    id: 'tut9', n: 11, title: 'Three corners', teaches: 'Everything at once: you pick the order',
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
    lesson: { name: 'Full sweep', target: 'All three objectives, and at least half the salvage on the map', tip: 'Look for gears at wrecks and in the three corners. Walk over them before you extract; salvage is what research runs on.' },
    lessonVal(s, st) {
      const done = s.objectives.filter(o => o.kind !== 'extract' && o.done).length, p = pct(s.salvage, st.salvageMax ?? 1);
      return { v: `${done} of 3 objectives, ${p}% of salvage`, ok: done === 3 && p >= 50 };
    },
  },
};
export const TUT_LIST = Object.values(TUTS).sort((a, b) => a.n - b.n);
export const isTut = (id: string): id is TutId => id in TUTS;

// Keep lesson positions, armor and orders. Copy the owned chassis's fitted
// slots, including empty mounts. Loaners use the mission's issued equipment.
export function tutSquad(t: TutDef): RosterMech[] { return t.squad.map(squadOf); }
function squadOf(d: SquadDef): RosterMech {
  const parts = CHASSIS[d.c].parts, armor = {} as Record<Loc, number>;
  for (const l of LOCS) armor[l] = Math.round(parts[l] * (d.armor?.[l] ?? 1));
  const beh = { ...defaultBehavior(d.c) }; if (d.hold) beh.range = 'hold';
  const fitted = campaign().roster.find(m => m.chassis === d.c)?.loadout;
  return { chassis: d.c, loadout: (fitted ?? d.load ?? HARDPOINTS[d.c].stock).slice(), armor, beh };
}
// The guided opening requires each scripted attacker to shoot. Later
// exercises can still field an unarmed spotter alongside an armed teammate.
export function trainingRefit(t: TutDef) {
  const squad = t.id === 'tut0' ? [...t.squad, BASTION] : t.squad;
  const empty = squad.filter(d => !squadOf(d).loadout.some(Boolean));
  if (t.coach || empty.length === squad.length) return empty[0]?.c;
}
// place the squad where the vignette wants it and note how much salvage there is to win
export function setupTut(s: Sim, t: TutDef, st: TutState) {
  s.map.guidedTerrain = t.n < 3;
  t.squad.forEach((d, i) => { const u = s.player[i]; if (!u) return; const p = L(d.at[0], d.at[1]); u.x = u.px = p.x; u.y = u.py = p.y; });
  t.setup?.(s, st);
  if (t.id === 'tut0') startRecord(s, X0, Y0);
  st.salvageMax = s.enemies.reduce((a, e) => a + s.wreckValue(e, true), 0) + s.crates.reduce((a, c) => a + c.v, 0)
    + (s.map.switchyard ? 30 : s.objectives.filter(o => o.kind === 'hold').length * 120);
  s.updateVision();
}

// ---- grading ----
export interface TutResult { recovery?: { covered: number; due: number }; lossTitle?:string; lossHint?:string; retryLabel?:string; review?:boolean; replay?:boolean; banked?: number | null; id: TutId; win: boolean; ratio: number; perfect: boolean; dealt: number; taken: number; salvage: number; salvageMax: number; lesson: { v: string; ok: boolean }; stars: boolean[]; time: number }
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
export function resetTraining() {
  // Clear stars before the Bay checks legacy saves for a First Contact win.
  localStorage.removeItem(STARS_KEY);
  pending = null;
}
export function retryFrom(id: TutId, st: TutState) { pending = { id, mark: st.mark }; }
// put a fresh sim back at the checkpoint asked for, if there is one
export function takeCheckpoint(s: Sim, t: TutDef, st: TutState) {
  const p = pending; pending = null;
  if (!p || p.id !== t.id || !t.resume || !s.load(p.mark.sim)) return false;
  t.resume(st, p.mark);
  if(t.id==='tut1' && s.player[2])s.player[2].beh=null;
  return true;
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
export function showBrief(t: TutDef, onGo: () => void, onLeave: () => void, unarmed?: Chassis) {
  const el = host();
  if (unarmed) {
    el.innerHTML = `<div class="card"><h2>${unarmed} needs a weapon</h2>
      <p>Use Refit in the Bay to equip ${unarmed} before starting this mission.</p>
      <div class="acts"><button class="go" data-a="leave">Back to hangar</button></div></div>`;
    on(el, { leave: onLeave });
    return;
  }
  if (t.id === 'tutAir') {
    el.className='arrival crossing-brief air-brief';
    el.innerHTML=`<div class="card">
      <div class="canal-art">
        <div class="sector">Training 03 &nbsp; / &nbsp; Switchyard</div>
        <h2>Dead Air</h2>
      </div>
      <div class="canal-copy">
        <p>Hold Fire is on. Split up along the outer roads or use <strong>Sat ping</strong> to scout the crossing through the center.</p>
        <div class="air-tasks">
          <p><b>A</b><span><strong>Dispatch</strong> Cut power to the Lance and open the east shutter.</span></p>
          <p><b>B</b><span><strong>Freight</strong> Open the garage. Take up to 30 salvage if the lane is clear.</span></p>
          <p><b>C</b><span><strong>Raider</strong> Destroy the patrol mech. Strike from behind while unseen for ×2.5 damage.</span></p>
        </div>
        <p class="canal-objective">Any order. Hold each control for 4s, then bring the survivors home.</p>
        <div class="acts"><button data-a="leave">Back</button><button class="go" data-a="go">Start mission</button></div>
      </div>
    </div>`;
    on(el,{go:onGo,leave:onLeave});
    return;
  }
  if (t.id === 'tut1') {
    el.className = 'arrival crossing-brief';
    el.innerHTML = `<div class="card">
      <div class="canal-art">
        <div class="sector">Training 02 &nbsp; / &nbsp; Canal</div>
        <h2>${esc(t.title)}</h2>
      </div>
      <div class="canal-copy">
        <blockquote class="canal-call"><small>${radioWave()}${esc(opening.source)}</small>${esc(opening.message)}</blockquote>
        <p>${esc(t.steps[0])}</p>
        <p class="canal-objective">${esc(opening.objective)}</p>
        <div class="acts"><button data-a="leave">Back</button><button class="go" data-a="go">${esc(line(1).action!)}</button></div>
      </div>
    </div>`;
    on(el, { go: onGo, leave: onLeave });
    return;
  }
  if (t.id === 'tut0') {
    el.className = 'arrival';
    el.innerHTML = `<div class="card">
      <div><div class="sector">Training 01 &nbsp; / &nbsp; Scrapyard</div><h2>${esc(t.title)}</h2></div>
      <p>${esc(t.steps[0])}</p>
      <div class="acts"><button data-a="leave">Back</button><button class="go" data-a="go">Start mission</button></div>
    </div>`;
    on(el, { go: onGo, leave: onLeave });
    return;
  }
  el.innerHTML = `<div class="card">
    <div><div class="sub">Training ${t.n} of ${TUT_LIST.length}</div><h2>${esc(t.title)}</h2><div class="sub">${esc(t.teaches)}</div></div>
    <ol>${t.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <div class="rows">
      <div class="row">${star(true)}<span class="nm">Complete</span><span class="v">finish the objective</span></div>
      <div class="row">${star(true)}<span class="nm">${esc(t.lesson.name)}</span><span class="v">${esc(t.lesson.target)}</span></div>
      <div class="row">${star(true)}<span class="nm">Damage ratio</span><span class="v">deal at least ${t.ratio.toFixed(1)}x the damage you take</span></div>
    </div>
    <div class="sub">Collect salvage along the way. Look for gears at wrecks and in risky spots.</div>
    <div class="acts"><button data-a="leave">Back</button><button class="go" data-a="go">Start</button></div>
  </div>`;
  on(el, { go: onGo, leave: onLeave });
}
export function hideBrief() { document.getElementById('sbx')?.remove(); }

// after the fight: damage ratio first, salvage second, then the lesson and the rest
export function showTutReport(r: TutResult, t: TutDef, acts: { again: () => void; retry?: (() => void) | null; next: (() => void) | null; leave: () => void; breakdown?: () => void }) {
  const el = host(), n = r.stars.filter(Boolean).length;
  if(t.id==='tut1'){
    const {title,body,action}=line(46);
    const retry=acts.retry??acts.again;
    const aid = r.win && r.recovery;
    const repairs = aid ? `<p>The depot crew sent spare armor. Use Repair in the hangar to get Warden ready for deployment.</p>
      <div class="depot-aid"><span>Depot supplies <b>${aid.covered} salvage</b></span>
      <span>Your share <b>${aid.due ? aid.due + ' salvage' : 'Free'}</b></span></div>` : '';
    el.className='arrival';
    el.innerHTML=`<div class="card"><div><div class="sector">Training 02 &nbsp; / &nbsp; ${r.stars.map(star).join('')}</div>
      <h2>${esc(r.win?title:r.lossTitle??'Squad Lost')}</h2></div>
      <p>${esc(r.win?(r.review?body+' (Review only)':r.replay?'Warden made it home. Your hangar has kept its existing loadout and repairs.':body):r.lossHint??'Keep the squad together and try again.')}</p>
      ${repairs}
      <div class="acts">${r.win?'':'<button data-a="leave">Back to hangar</button>'}
      <button class="go" data-a="${r.win?'leave':'retry'}">${esc(r.win?action!:r.retryLabel??'Retry')}</button></div></div>`;
    on(el,{again:acts.again,leave:acts.leave,retry});
    return true;
  }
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
    ${r.banked!==undefined ? '<div class="sub">'+(r.banked===null?'Replay · Salvage already credited':r.banked+' salvage transferred to the Bay')+'</div>' : ''}
    ${acts.breakdown ? '<button class="dig" data-b="breakdown">Break it down</button>' : ''}
    <div class="rows">
      <div class="row">${ok(r.stars[0])}<span class="nm">Complete</span><span class="v">${r.win ? 'objective done' : 'squad lost'}</span></div>
      <div class="row">${ok(r.stars[1])}<span class="nm">${esc(t.lesson.name)}: ${esc(t.lesson.target)}</span><span class="v">${esc(r.lesson.v)}</span></div>
      <div class="row">${ok(r.stars[2])}<span class="nm">Damage ratio of ${t.ratio.toFixed(1)}x or better</span><span class="v">${fmtRatio(r)}</span></div>
    </div>
    ${tips.length ? `<div class="tip">${tips.map(esc).join('<br>')}</div>` : `<div class="sub">${n === 3 ? 'All three stars.' : ''}</div>`}
    <div class="acts"><button data-a="leave">Back to hangar</button><button data-a="again">Run it again</button>${acts.retry ? '<button class="go" data-a="retry">Retry fight</button>' : acts.next ? '<button class="go" data-a="next">Next mission</button>' : ''}</div>
  </div>`;
  on(el, { again: acts.again, leave: acts.leave, ...(acts.retry ? { retry: acts.retry } : {}), ...(acts.next ? { next: acts.next } : {}) });
  // opens on top of this sheet, which stays as it is underneath
  el.querySelector('[data-b="breakdown"]')?.addEventListener('click', () => acts.breakdown?.());
  return true;
}

// The first star records a win. Existing saves may have finished missions out of order.
export function nextTraining() {
  const stars = loadStars();
  return TUT_LIST.find(t => (stars[t.id] ?? 0) < 1);
}

export type { Unit };


