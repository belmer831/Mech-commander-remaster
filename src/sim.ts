import { walkMap, terrainStep, tooNarrow, lanePoint } from './clearance';
import { advanceGate, blocksJump } from './fortress/gate';
// Fixed-tick simulation. No Phaser here, so it stays deterministic and easy to snapshot later.
import { THREAT, enemyRadius, friendlyRadius, reserve, firstInterceptor, unitSize, shotHeight, HIT_ODDS, type Reservation } from './combatRules';
import { alarm, incomingSalvo, searchSalvo, engageContact, gunshot, investigate, onDuty, type EnemyMind } from './enemyAwareness';
import { ROOST, advanceWing, dispatchH3, lockH3, newWing, shootH3, visibleH3, type Wing, type Hummingbird } from './roost';
import { advanceRaid, airDistance, airSpotted, intercept, landingSite, shootAir, type Raid, type SwitchDrone } from './airRaid';
import { recordHit, recordPositions, type BattleRecord } from './debrief/record';
import { RELAY, leadOffset, linked, station, supplies } from './radar';
import { angDiff } from './iso';
import { hasShroud, observeBuildings, updateReports, footprint, type Sighting } from './recon';
import { avoided, evade, slide, type Slip } from './evade';
import type { GameMap, Building, Site, Spawn } from './map';
import { findPath, nearestFree, clearLine, isBlocked, isHot, crossesFire, nearestTile, FIRE_COST } from './path';
import { ITEMS, HARDPOINTS, PC14, fits } from './items';
import type { RosterMech } from './campaign';
import type { DistrictState, FacadeCombat, FacadeOrder, FacadeShot } from './demolition/combat';
import { defaultBehavior, normBeh, type Behavior, type Range } from './behavior';

export const TICK = 20, DT = 1 / TICK;
// Simulation seconds per real second at 1×. The fixed simulation step stays the same.
export const BASE_SPEED = 0.66;
export const chargeFraction = (w:Weapon, tick:number) =>
  w.charge ? Math.max(0, Math.min(1, (tick-w.charge.start)*DT / PC14.charge)) : 0;
const TRAVERSE_RATIO = 2; // mobile weapons traverse twice as fast as the chassis
export type Team = 'player' | 'enemy';
export type Kind = 'roost' | 'radar' | 'mech' | 'turret' | 'tank';
export type WKind = 'ballistic' | 'energy' | 'missile';
export type Order = 'idle' | 'move' | 'attack' | 'attackmove';
// one planned order: walk somewhere, attack an enemy, or use the mech's ability at a point
// (ask, askN: as on Unit, for a step that decides where the mech ends up)
export type Step = { k: 'move'; x: number; y: number; atk?: boolean; ask?: { x: number; y: number }; askN?: number } | { k: 'attack'; t: Unit; releaseHold?: boolean } | { k: 'ability'; x: number; y: number; ask?: { x: number; y: number }; askN?: number };

// A queued attack can promise a release, but only its active order can fire.
export function firePending(u:Unit) {
  return !!u.holdFire && (u.releaseOn!==undefined ||
    !!u.queue?.some(q=>q.k==='attack' && q.releaseHold && q.t.alive));
}

// one signature ability per chassis, on its own cooldown
export type Ability = 'jump' | 'smoke' | 'overcharge';
const JUMP_RANGE = 8;
const JET_HEAT = 20;
export const OVERCHARGE_SECONDS = 8;
export const SMOKE = { radius: 2.3, duration: 12 } as const;
export const ABILITY = {
  jump: { name: 'Jump jets', cd: 14, range: JUMP_RANGE, target: true, desc: `Leap up to ${JUMP_RANGE} tiles over obstacles to reach cover. Landing damages nearby enemies. Hold Jump Jets to toggle auto-evade. Both uses share a cooldown.` },
  smoke: { name: 'Smoke', cd: 24, range: 8, target: true, desc: `A smoke cloud for ${SMOKE.duration}s. Nothing can see or shoot into or through it.` },
  overcharge: { name: 'Overcharge', cd: 26, range: 0, target: false, desc: `Weapons cycle twice as fast at half heat for ${OVERCHARGE_SECONDS}s.` },
} as const;
// The bar fills before shutdown. Keep the excess in the simulation so a burst
// or jump can use up the remaining margin. Wait only stops movement and fire.
export const OVERHEAT = { warn: 70, calm: 50, full: 100, shutdown: 120, secs: 5, to: 0, passive: 0.85, ventSecs: 3, ventTo: 0, ventCD: 25 } as const;
// The heat sinks sit in the torso (Brent, 2026-12-23): cooling falls in step with torso armor, from all of `sink` down to this
// share of it. Same for enemy mechs. The answer is to switch single weapons off (Weapon.rest) or to Wait.
export const TORSO_COOL = 0.4;
export const coolShare = (torso: number) => TORSO_COOL + (1 - TORSO_COOL) * Math.max(0, Math.min(1, torso));
// satellite ping: a squad-wide scan aimed anywhere on the map. For a few seconds every enemy inside the circle shows
// as a plain pip (no type, no facing); after that each pip stays as a "last known" marker that fades out.
const PING_SECONDS = 8;
// A last-known position expires 24s after its last sighting, independently
// of how long the scan was active or when the enemy left its radius.
export const PING = { name: 'Sat ping', charges: 2, cd: 30, r: 6, live: PING_SECONDS, fade: 24,
  desc: `Scan a wide area anywhere on the map. Enemies inside show as plain pips for ${PING_SECONDS}s, then fade to last-known markers.` } as const;
// burning fuel: a destroyed fuel depot spills onto the tiles around it. The tiles next to it always catch, the ones beyond
// catch with a chance (far), and nothing spreads past reach or through walls and buildings. Fire creeps outward (spread =
// seconds per tile), burns for life seconds and does dps to anything standing in it, friend or foe; mechs take it on the legs.
export const FIRE = { reach: 2.3, far: 0.55, spread: 0.6, life: 10, dps: 10 } as const;
// one burning tile: t = seconds of fire left, wait = seconds until it catches, life = how long it burns in all,
// from = the side that blew the depot (its fire damage counts for them in the damage ratio)
export interface Fire { x: number; y: number; t: number; wait: number; life: number; from: Team }
export const PING_COL = 0x6fffd2; // satellite ping: button, scan ring and aim preview
export type Pip = { x: number; y: number; t: number };
export type Loc = 'la' | 'ra' | 't' | 'll' | 'rl';
export const LOCS: Loc[] = ['la', 'ra', 't', 'll', 'rl'];
// chance a hit lands on torso, left arm, right arm, left leg, right leg
export { HIT_ODDS };
// Cover. How much of a unit an obstacle hides depends on the obstacle's height (1 barricade, 2 wall or boulder, 3 building)
// and how tall the unit stands (1 Light mechs, tanks and turrets; 2 Medium; 3 Heavy). Direct-fire hits that would land on a
// hidden part strike the obstacle instead; arms show above everything a Medium or Heavy can fire over.
const LEGS: Loc[] = ['ll', 'rl'], LT: Loc[] = ['ll', 'rl', 't'], ALLP: Loc[] = ['la', 'ra', 't', 'll', 'rl'];
export const COVER_PARTS: Record<number, Record<number, Loc[]>> = {
  1: { 1: LT, 2: LEGS, 3: [] },
  2: { 1: ALLP, 2: LT, 3: LEGS },
  3: { 1: ALLP, 2: ALLP, 3: ALLP },
};
// cover level: 0 none, 1 light, 2 heavy, 3 hidden (no direct fire gets through)
export type CoverLvl = 0 | 1 | 2 | 3;
export const coverLvl = (parts: Loc[]): CoverLvl => parts.length === 0 ? 0 : parts.length === 2 ? 1 : parts.length === 3 ? 2 : 3;
export interface CoverInfo { x: number; y: number; h: number; parts: Loc[]; lvl: CoverLvl }
// missiles drop in from above: against a unit hugging a wall or building they lose this share of their damage
export const MISSILE_COVER = 0.25;
// min: closest it can hit (0 = point blank)
// arc: radians either side of where the torso points that the weapon can be brought to bear (Math.PI = all round)
// Round the on-screen timing at 1x to whole combat ticks so Plan and live fire agree.
const searchTicks=Math.round(.65*BASE_SPEED*TICK);
export const H1E = {
  search:searchTicks, scan:Math.round(2.25*BASE_SPEED*TICK)-searchTicks,
  damage:45, reload:6, speed:20,
} as const;
export interface Weapon {
  painter?:boolean;
  tracking?:number; // Valid sight held through reload, independent of scan progress.
  painting?:{target:number; start:number};
  itemId?: string;
  charge?: { start: number; target?: number; x: number; y: number };
  short?: string; name: string; kind: WKind; range: number; min: number; arc: number; cd: number; t: number; rate?: number; dmg: number; shots: number; heat: number; loc: Loc; off: boolean; rest?: boolean } // rate: how fast this reload fills (see RELOAD)
export interface Part { hp: number; max: number }
// the after action report's record: damage added up per second, attacker, target and how it landed, and every unit lost
export type HitHow = 'gunship' | 'behind' | 'cover' | 'open' | 'jump' | 'blast' | 'fire' | 'air';
export interface Actor { name: string; kind: Kind | 'fuel' | 'air'; team: Team; cls: string }
export interface HitLog { s: number; by: Actor; to: Actor; how: HitHow; n: number }
export interface LossLog { s: number; name: string; team: Team }
export interface Unit {
  scannedAt?:number;
  network?:string; satelliteOf?:string; signalOff?:boolean; offline?:boolean;
  vx?: number; vy?: number; // tiles/s on the last successful stride, used only while walking
  evadeArmed?: boolean; slip?: Slip;
  launchAt?:number; reloadAt?:number;
  id: number; kind: Kind; team: Team; name: string;
  x: number; y: number; px: number; py: number;
  face: number; pface: number; torso: number; ptorso: number;
  hp: number; maxHp: number; alive: boolean; active: boolean;
  speed: number; turn: number; torsoTurn: number; arc: number; radius: number; // arc is the fallback stance preference for the legs
  weapons: Weapon[]; maxRange: number; engage: number;
  order: Order; path: { x: number; y: number }[]; dest: { x: number; y: number } | null;
  // mech-only systems: armor by location, heat, AI state
  pace: number; // squad orders move at the slowest member's speed
  parts: Record<Loc, Part> | null; heat: number; sink: number; shutdown: number; cls: string;
  patrol: { x: number; y: number }[]; patrolI: number; retreatT: number; retreated: boolean;
  wps?: { x: number; y: number }[];
  // where the player asked its route to end, and when (a running count of orders). dest differs from it while a squadmate has that spot: see Sim.spread
  ask?: { x: number; y: number }; askN?: number;
  jam?: { left: number; t: number; n: number }; // see Sim.unjam
  // patrol: the route points it walks round and round (set by tapping a waypoint of its own route), and where its route began
  loop?: { x: number; y: number }[] | null; rs?: { x: number; y: number };
  // plan mode: orders that run one after another once the current one is done
  queue?: Step[];
  fixedRoute?: boolean; // Keep the scripted route during an enemy encounter.
  contactWave?: string; // Only units attacking together share a discovery pause.
  roster: number; group: string; ability: Ability | null; abT: number; over: number; jump: { sx: number; sy: number; tx: number; ty: number; t: number; dur: number } | null;
  // player mechs: their behavior profile and what it has them doing (auto = the current attack was picked by the mech itself)
  beh: Behavior | null; auto: boolean; holdT: number; fellBack: boolean; mv: '' | 'close' | 'spot'; kt?: number; watch?: number | null;
  rise?: number; // coming up out of a ground hatch: seconds until it is up and joins the squad (it isn't in the fight before that)
  guard?: number; // training: no part of it can drop below this share of its armor
  approach?: { x: number; y: number }; // scripted tank approach before normal pursuit
  noWreck?: boolean; hunts?: boolean; // leaves no salvage
  overloadUntil?: number; // absolute simulation tick, independent of heat shutdown
  held?: boolean; // held: told to wait by the player: keeps its orders but neither walks nor shoots until resumed
  hot?: boolean; // heat warning on (see OVERHEAT)
  down?: number; // how long the current shutdown lasts in all
  ventFrom?: number; // starting heat of a voluntary coolant flush; absent for forced shutdown
  ventCD?: number; // remaining emergency valve recharge, in simulation seconds
  // Undefined at rest. Keep the chosen gait through turns, replans and patrol laps.
  walkBack?: boolean;
  // watch: the bearing it keeps its guns on while walking // kt: when it last planned a back-off
  // facing point: where the torso keeps turning. Set when the unit engages an enemy (fires at it or is ordered to attack it), follows
  // that enemy while it is in sight, freezes where it was last seen, and is let go once the unit is FACE_RELEASE tiles from it.
  // It is also let go once the unit's side knows that enemy is dead (gone: the other side saw it go down, or its wreck).
  fp?: { x: number; y: number } | null; fpId?: number; gone?: boolean;
  // stick to cover: the spot in cover a player order put it on; the enemy that hit it there from a side the cover doesn't
  // protect (and when that enemy was last seen or hit it); how long its ordered target has been out of reach
  post?: { x: number; y: number } | null; flankBy?: number; flankT?: number; lostT?: number;
  // the enemy that last hit it, and when (the cover shield shows cover against that attacker first)
  holdFire?: boolean;
  releaseOn?: number; // ID of the explicitly ordered target, only while holding fire
  searchId?: number; // reacquire a designated contact only if it becomes visible again
  // What the opposing team remembers about this unit, never a live target reference.
  contact?: { x:number; y:number; time:number };
  flashUntil?: number;
  // Personal contacts sampled on the same tick as the squad's visibility union.
  spotted?: number[];
  awareness?: EnemyMind;
  volley?: { target:number; until:number; weapons:number[] };
  pressure?: { at:number; attacker:number; amount:number; indirect?:boolean }[];
  hitBy?: number; hitT?: number;
  // Current enemy lock. Cleared as soon as the contact drops.
  lock?: number;
  // the short walk out of burning ground it is on (it is that walk only while path is still this one)
  flee?: { x: number; y: number }[] | null;
  target: Unit | null; aim: Unit | null; fire: { x: number; y: number; b: Building | null; surface?: FacadeOrder } | null; repath: number; moving: boolean; stride: number;
}
// From rest, allow a retreat if the legs already favor reverse and the
// target is ahead of that stance (or nearly broadside). Once underway,
// changing aim cannot flip the legs or cancel a turn at a real cutback.
export function legTurn(face: number, heading: number, watch: Unit['watch'], gait?: boolean) {
  const forward = angDiff(face, heading);
  const backward = gait ?? (watch != null && Math.abs(forward) > Math.PI / 2 + 1e-10 &&
    Math.abs(angDiff(watch, heading)) >= Math.PI / 2 - .4);
  return { backward, delta: backward ? angDiff(face, heading + Math.PI) : forward };
}
// how far off where its legs point a tracking mech can walk (radians); further off, it turns its legs before stepping
export const LEG_SLACK = 0.5;
// how far past its missiles' minimum range a mech steps back when its target is too close for them (tiles)
export const STEP_BACK = 0.75;
const spacing = (a:Unit, b:Unit) => friendlyRadius(a) + friendlyRadius(b);
// how far from a frozen facing point (an enemy no longer in sight) a unit walks before its torso returns to its legs
export const FACE_RELEASE = 10;
// hits from behind a mech (more than REAR_ARC radians off where its torso points) do REAR times the damage
// once a mission is decided the battle runs on this long (sim seconds) before the end screen, so the last wreck can burn
// and its pilot get clear; nobody takes damage or picks up salvage in that time
export const OUTRO_S = 2.6;
// how long the ground hatch takes: the doors open, the lift comes up, the mech steps clear of the lock
export const RISE = { open: 1.4, lift: 3.4, lock: 0.7, get secs() { return this.open + this.lift + this.lock; } };
// The plate, mech and terrain reveal all follow the same eased lift height.
export function liftHeight(remaining = 0) {
  const t = Math.max(0, Math.min(1, (RISE.secs - remaining - RISE.open) / RISE.lift));
  return (1 - Math.cos(Math.PI * t)) / 2;
}
const CLOSE_SENSOR = 2;
export const LANDING_RADIUS = 1.4;
const SALVAGE_RADIUS = 1.7;
export const AMBUSH = 2.5, CONTACT_MEMORY = 5;
export const REAR = 1.75, REAR_ARC = Math.PI * 2 / 3;
export interface Proj {
  heavyCannon?:boolean;
  surface?: FacadeShot;
  weaponId?: string; // Keep the firing weapon through delayed impacts for the debrief.
  threat?: {id:number;x:number;y:number}; dodged?:boolean;
  assisted?:boolean; // credit the link at firing time, even after the relay falls
  id: number; kind: WKind; team: Team;
  x: number; y: number; px: number; py: number; z: number; pz: number;
  sx: number; sy: number; tx: number; ty: number; t: number; dur: number; delay: number;
  dmg: number; splash: number; arc: number; done: boolean; src?: number;
  // a direct-fire shell aimed at a unit: which unit, and the part it will strike if it lands on it
  tgt?: number; loc?: Loc; ambush?: boolean; heightRoll?: number;
  // The firing arm is independent of the target location, even on a miss.
  sourceArm?: number;
  // Rare missile guidance failure; the renderer uses the same committed destination.
  sidewinder?: 'corkscrew' | 'swerve';
  // Original aim at launch for the visual breakaway. tx/ty still resolve the impact.
  aimX?: number; aimY?: number;
}
export type Ev =
  | { e:'roost'; u:Unit }
  | { e:'strafe'; x:number; y:number }
  | { e:'screened'; u:Unit; protectedId:number }
  | { e:'intercept'; u:Unit; w:Weapon }
  | { e:'air'; cue:'impact'|'down'|'warning'|'crash'; x:number }
  | { e: 'thrust'; u: Unit; slide: Slip }
  | { e: 'avoided'; u: Unit; projectile: Proj; boosted: boolean }
  | { e: 'fire'; u: Unit; w: Weapon; target: Unit | null }
  | { e: 'launch'; projectile: Proj }
  | { e: 'beam'; surface?: FacadeShot; particle?: boolean; armor: boolean; x1: number; y1: number; x2: number; y2: number; hit: boolean; team: Team }
  | { e: 'impact'; x: number; y: number; hit: boolean; kind: WKind; projectile: Proj; target?: Unit; obstacleHeight: number }
  | { e: 'death'; u: Unit }
  | { e: 'wake'; u: Unit }
  | { e: 'collapse'; b: Building }
  | { e: 'blast'; x: number; y: number; rad: number }
  | { e: 'spill'; tiles: Fire[] }
  | { e: 'bhit'; b: Building }
  | { e: 'limb'; u: Unit; loc: Loc }
  | { e: 'overheat'; u: Unit } // heat warning
  | { e: 'shutdown'; u: Unit }
  | { e: 'vent'; u: Unit }
  | { e: 'cooling'; u: Unit } // torso armor has just dropped below half
  | { e: 'restart'; u: Unit } // running again after a shutdown
  | { e: 'ability'; u: Unit; a: Ability; x: number; y: number }
  | { e: 'land'; u: Unit; hits: number[] }
  | { e: 'obj'; o: Objective }
  | { e: 'salvage'; u: Unit; pallet?: boolean; v: number; x: number; y: number; sourceId?: number }
  | { e: 'reinforce'; x: number; y: number }
  | { e: 'hatch'; u: Unit } // a hatch starts opening with this mech below
  | { e: 'risen'; u: Unit }
  | { e: 'fallback'; u: Unit }
  | { e: 'rear'; u: Unit; n: number; src?: Unit; ambush?:boolean }
  | { e: 'ping'; x: number; y: number };
export interface Objective extends Site { done: boolean; prog: number; active: boolean }
// an enemy the squad knows about: in view now, or remembered where it was last seen
export interface Threat { u: Unit; x: number; y: number; reach: number; now: boolean }
export interface Crate { pallet?: boolean; id: number; x: number; y: number; v: number; sourceId?: number }

// Brent (2026-12-23): matching weapons (the Kestrel's two lasers) should go off slightly apart, not as one. Every reload fills
// up to `vary` faster or slower than the catalog says, rolled again each shot, so the average rate of fire stays the same.
// When two are ready on the same tick (the opening shots of a fight) the second follows `gap` seconds later.
export const RELOAD = { vary: 0.05, gap: [0.05, 0.2] };
const reloadRate = () => 1 + (Math.random() * 2 - 1) * RELOAD.vary;
const W = (name: string, kind: WKind, range: number, cd: number, dmg: number, shots = 1, heat = 0, loc: Loc = 't', arc = Math.PI): Weapon =>
  ({ name, kind, range, min: 0, arc, cd, t: Math.random() * cd * 0.5, rate: reloadRate(), dmg, shots, heat, loc, off: false });
// a weapon from the catalog, firing arc and all
export const IW = (id: string, loc: Loc): Weapon => { const I = ITEMS[id]; return { ...W(I.name, I.kind, I.range, I.cd, I.dmg, I.shots, I.heat, loc, I.arc * Math.PI / 180), min: I.min, short: I.short, itemId:id, ...(id===PC14.id ? {t:0,rate:1} : {}) }; };
const AC = (loc: Loc) => IW('ac', loc);
const LAS = (loc: Loc) => IW('las', loc);
const SRM = (n = 4) => IW(n > 4 ? 'srm6' : 'srm4', 't');

// chassis: armor per location (left arm, right arm, torso, left leg, right leg), mobility, heat sinks and weapons
export const CHASSIS = {
  Warden: { ability: 'smoke', cls: 'Medium', parts: { la: 60, ra: 60, t: 120, ll: 70, rl: 70 }, speed: 1.9, turn: 2.4, sink: 9, weapons: () => [AC('ra'), LAS('la'), SRM()] },
  Kestrel: { ability: 'jump', cls: 'Light', parts: { la: 45, ra: 45, t: 100, ll: 55, rl: 55 }, speed: 2.7, turn: 3.4, sink: 12, weapons: () => [LAS('la'), LAS('ra')] },
  Bastion: { ability: 'overcharge', cls: 'Heavy', parts: { la: 90, ra: 90, t: 170, ll: 100, rl: 100 }, speed: 1.35, turn: 1.7, sink: 8, weapons: () => [AC('ra'), AC('la'), SRM(6)] },
  Raider: { ability: null, cls: 'Medium', parts: { la: 55, ra: 55, t: 110, ll: 65, rl: 65 }, speed: 1.8, turn: 2.3, sink: 9, weapons: () => [AC('ra'), SRM()] },
  Warlord: { ability: null, cls: 'Heavy', parts: { la: 85, ra: 85, t: 160, ll: 95, rl: 95 }, speed: 1.3, turn: 1.6, sink: 8, weapons: () => [AC('ra'), SRM()] },
  Jackal: { ability: null, cls: 'Light', parts: { la: 35, ra: 35, t: 75, ll: 45, rl: 45 }, speed: 2.6, turn: 3.2, sink: 12, weapons: () => [LAS('la'), LAS('ra')] },
} as const;
export type ChassisName = keyof typeof CHASSIS;

const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
// Cover uses edge neighbours only. Movement and pathfinding still use N8.
const COVER_SIDES = [[1,0],[0,1],[-1,0],[0,-1]] as const;

export class Sim {
  facades?: FacadeCombat;
  savedDistrict?: DistrictState;
  raid?:Raid;
  wing?:Wing;
  battle?: BattleRecord;
  units: Unit[] = []; projs: Proj[] = []; events: Ev[] = [];
  fires: Fire[] = [];
  // Cosmetic terrain damage only. These never change cover or pathing.
  scars: { x: number; y: number; hits: number }[] = [];
  time = 0; nid = 1; objectives: Objective[] = []; salvage = 0; crates: Crate[] = []; reinforced = false; smokes: { x: number; y: number; r: number; t: number }[] = []; result: null | 'win' | 'lose' = null; outro = 0; endTime = 0;
  // the end screen shows once the outro has played out
  pressureCap: number = THREAT.cap;
  // Repeatable exercises. The planner inherits this state without consuming live rolls.
  private seed=43;
  private random() {
    if (!this.map.awareness) return Math.random();
    this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;
    return this.seed/4294967296;
  }
  onOpening?: (u:Unit,target:Unit)=>void;
  rangeWave = 1;
  rangeCountdown = 0; // simulation ticks, so pause, planning and speed all stay consistent
  get over() { return !!this.result && this.outro <= 0; }
  // fog of war for the player's side, and which player units the enemy can currently see
  vis!: Uint8Array; explored!: Uint8Array; visVersion = 0; enemySees = new Set<Unit>(); playerSees = new Set<Unit>(); tick = 0;
  // where the squad last saw each enemy; kept after it slips back into the fog, dropped once that spot is seen empty
  lastSeen = new Map<number,Sighting>();
  observedHP: number[] = [];
  get shroud() { return hasShroud(this.map); }
  contactHistory: { seen: number[]; waves?: string[] } = { seen: [] };
  known = new Map<number, { u: Unit; x: number; y: number; t: number }>();
  roster?: RosterMech[];
  // satellite ping: charges left this mission, recharge time before the next, scans running now (t = seconds since it went off),
  // and an anonymous pip per enemy a scan caught, keyed by unit id (t = when it was last pinged)
  ping = { left: PING.charges as number, cd: 0 }; pings: { x: number; y: number; t: number }[] = []; pips = new Map<number, Pip>();
  // damage the squad has dealt, and how much of it landed from behind (the sandbox shows these)
  dealt = 0; rearDealt = 0;
  // damage the squad has taken, and each side's shots fired and shots that hit a unit (a missile in a volley counts as one shot)
  radarFire = { shots:0, hits:0 };
  taken = 0; shots = { player: 0, enemy: 0 }; hits = { player: 0, enemy: 0 };
  // enemy direct-fire shells aimed at the squad, and how many of them struck cover instead (tutorial: cover)
  cov = { shots: 0, blocked: 0 };
  // what made up dealt and taken, and who fell when (see damageReport)
  log: HitLog[] = []; losses: LossLog[] = [];
  // called for every weapon hit after rear damage is applied (tutorials use it to attribute damage)
  onHurt?: (u: Unit, n: number, sx: number, sy: number, from: Team) => void;
  constructor(public map: GameMap, squad?: RosterMech[]) {
    this.roster = squad; map.hot = new Uint8Array(map.w * map.h);
    this.vis = new Uint8Array(map.w * map.h); this.explored = new Uint8Array(map.w * map.h);
    const p = map.playerStart;
    const spots = [[0, 0], [1.4, -1.3], [-0.6, 1.5]];
    if (!squad) { this.mech('Warden', 'player', p.x, p.y); this.mech('Kestrel', 'player', p.x + 1.4, p.y - 1.3); this.mech('Bastion', 'player', p.x - 0.6, p.y + 1.5); }
    // the hangar's squad: their own loadouts and whatever damage they carried home (wrecks stay behind)
    else squad.forEach((r, i) => {
      if (r.armor.t <= 0 || r.rescued) return;
      const [dx, dy] = spots[this.player.length], u = this.mech(r.chassis, 'player', p.x + dx, p.y + dy);
      u.roster = i; this.equip(u, r);
    });
    for (const sp of map.spawns) this.spawn(sp);
    if (map.watchRadar) {
      // A repeatable moving target. Projectiles still use normal flight and collision.
      const w=this.player[0];
      w.guard=1; w.weapons=[]; w.maxRange=w.engage=0;
      this.orderMove(w,p.x+3,p.y-3,[{x:p.x-3,y:p.y+3}]);
      this.loopFrom(w,0);
    }
    this.objectives = map.sites.map(o => ({ ...o, done: false, prog: 0, active: o.kind !== 'extract' }));
    for (const c of map.crates ?? []) this.crates.push({ id: this.nid++, x: c.x, y: c.y, v: c.v });
  }
  // fit a squad mech out as the hangar left it: behavior, weapons, and the armor it has left
  equip(u: Unit, r: RosterMech) {
    u.beh = normBeh({ ...(r.beh ?? defaultBehavior(r.chassis)) });
    u.weapons = HARDPOINTS[r.chassis].slots.flatMap((sl, k) => {
      const id = r.loadout[k]; if (!id || (id===PC14.id && !fits(sl,ITEMS[id]))) return [];
      return [IW(id, sl.loc)];
    });
    for (const l of LOCS) { u.parts![l].hp = Math.max(0, Math.min(u.parts![l].max, r.armor[l])); if (u.parts![l].hp <= 0) for (const w of u.weapons) if (w.loc === l) w.off = true; }
    u.hp = LOCS.reduce((a, l) => a + u.parts![l].hp, 0);
    u.maxRange = Math.max(1, ...u.weapons.map(w => w.range)); u.engage = Math.min(...u.weapons.map(w => w.range), 99) * 0.9;
    if (!u.weapons.length) u.engage = 1;
  }
  // a squad mech arrives through a ground hatch at (x, y). Only terrain vision comes online before the lift locks.
  raise(r: RosterMech, x: number, y: number) {
    const u = this.mech(r.chassis, 'player', x, y);
    this.equip(u, r); u.face = u.pface = u.torso = u.ptorso = -Math.PI / 2; u.rise = RISE.secs;
    this.events.push({ e: 'hatch', u });
    return u;
  }
  // end the battle now (tutorials decide some results themselves)
  finish(r: 'win' | 'lose') { if (this.result) return; this.result = r; this.outro = OUTRO_S; this.endTime = this.time; }
  // salvage a wreck leaves; on limbSalvage maps each limb still attached adds to it
  wreckValue(u: Unit, best = false) {
    const v = u.noWreck ? 0 : u.kind==='roost' || u.kind === 'radar' || u.kind === 'turret' ? 10 : u.kind === 'tank' ? 30 : u.cls === 'Heavy' ? 60 : 40;
    if (!this.map.limbSalvage || !u.parts) return v;
    return v + 10 * (best ? 4 : LOCS.filter(l => l !== 't' && u.parts![l].hp > 0).length);
  }
  spawn(sp: Spawn) {
    let u: Unit;
    if (sp.type === 'roost') {
      this.wing ??= newWing();
      u=this.add('roost','enemy','Roost',sp.x,sp.y,{hp:ROOST.hp,active:true,weapons:[],radius:1.75});
    }
    else if (sp.type === 'radar') u = this.add('radar', 'enemy', station(sp).name, sp.x, sp.y, {
      network:sp.network, satelliteOf:sp.satelliteOf,
      hp: station(sp).hp, active: true, weapons: [],
    });
    else if (sp.type === 'turret') u = this.add('turret', 'enemy', 'Turret', sp.x, sp.y, {
      hp: 160, speed: 0, turn: 0, torsoTurn: 1.6, arc: 9, radius: 0.45, weapons: [W('Cannon', 'ballistic', 7.5, 1.5, 7)],
    });
    else if (sp.type === 'tank') { u = this.add('tank', 'enemy', 'Tank', sp.x, sp.y, {
      hp: 240, speed: 1.5, turn: 1.6, arc: 9, radius: 0.5, weapons: [W('Tank gun', 'ballistic', 6.5, 2, 15)],
    }); u.face = u.pface = u.torso = u.ptorso = Math.PI; }
    else u = this.mech(sp.type, 'enemy', sp.x, sp.y);
    if (sp.tankClass && u.kind==='tank') {
      u.cls=sp.tankClass;
      u.name=sp.tankClass+' tank';
      if(sp.tankClass==='Heavy' && this.map.theme==='garrison'){
        Object.assign(u.weapons[0],{painter:true,cd:H1E.reload,dmg:H1E.damage,name:'Heavy cannon'});
      }
      if(sp.tankClass==='Light') {
        u.speed=2; u.hp=u.maxHp=150; u.weapons[0].dmg=7;
      }
    }
    if (this.map.rangeWaves) {
      u.active = !this.map.passive;
      u.noWreck = true;
    }
    u.group = sp.group; u.contactWave = sp.contactWave;
    if (sp.patrol) { u.patrol = sp.patrol; u.patrolI = 0; }
    if (sp.tough && !u.parts) u.hp = u.maxHp = u.maxHp * sp.tough;
    if (sp.tough && u.parts) { for (const l of LOCS) { u.parts[l].max *= sp.tough; u.parts[l].hp = u.parts[l].max; } u.hp = u.maxHp = LOCS.reduce((a, l) => a + u.parts![l].hp, 0); }
    return u;
  }
  add(kind: Kind, team: Team, name: string, x: number, y: number, o: Partial<Unit> & { hp: number; weapons: Weapon[] }) {
    const u: Unit = {
      id: this.nid++, kind, team, name, x, y, px: x, py: y, face: 0, pface: 0, torso: 0, ptorso: 0,
      maxHp: o.hp, alive: true, active: team === 'player', speed: 0, turn: 0, torsoTurn: 0, arc: 1, radius: 0.45,
      maxRange: Math.max(0, ...o.weapons.map(w => w.range)), engage: o.weapons.length ? Math.min(...o.weapons.map(w => w.range)) * 0.9 : 0, order: 'idle', path: [], dest: null,
      pace: 0, parts: null, heat: 0, sink: 0, shutdown: 0, cls: '', patrol: [], patrolI: 0, retreatT: 0, retreated: false,
      roster: -1, beh: null, auto: false, holdT: 0, fellBack: false, mv: '', group: '', ability: null, abT: 0, over: 0, jump: null, target: null, aim: null, fire: null, repath: 0, moving: false, stride: 0, ...o,
    } as Unit;
    if (u.turn) u.torsoTurn = u.turn * TRAVERSE_RATIO;
    u.ptorso = u.torso = u.pface = u.face;
    this.units.push(u);
    return u;
  }
  mech(name: ChassisName, team: Team, x: number, y: number) {
    const c = CHASSIS[name];
    const parts = Object.fromEntries(LOCS.map(l => [l, { hp: c.parts[l], max: c.parts[l] }])) as Record<Loc, Part>;
    const hp = LOCS.reduce((a, l) => a + c.parts[l], 0);
    const u = this.add('mech', team, name, x, y, { hp, speed: c.speed, turn: c.turn, arc: 1.9, radius: enemyRadius(c.cls), weapons: c.weapons() as Weapon[], sink: c.sink, cls: c.cls });
    u.parts = parts; u.ability = c.ability as Ability | null;
    if (team === 'player') u.beh = defaultBehavior(name);
    u.face = team === 'player' ? 0 : Math.PI; u.pface = u.torso = u.ptorso = u.face;
    return u;
  }
  get player() { return this.units.filter(u => u.team === 'player' && !u.rise); }
  get enemies() { return this.units.filter(u => u.team === 'enemy'); }
  dist(a: { x: number; y: number }, b: { x: number; y: number }) { return Math.hypot(a.x - b.x, a.y - b.y); }

  // Previews use the same visibility rules as targeting. Physical steps always check every ground unit.
  private opposing(u: Unit) {
    return this.units.filter(o => o.alive && o.team !== u.team && !o.jump && !o.rise &&
      this.hasContact(u,o));
  }
  private occupied(u: Unit, x: number, y: number, foes: Unit[]) {
    return foes.some(o => Math.hypot(o.x - x, o.y - y) < u.radius + o.radius - 1e-6);
  }
  // Only route searches get the temporary grid. Leave sight, cover and permanent terrain alone.
  private movementMap(u: Unit, sx = u.x, sy = u.y, base = walkMap(this.map,u), foes = this.opposing(u)): GameMap {
    if (!foes.length) return base;
    const m = { ...base, blocked: base.blocked.slice() };
    for (const o of foes) {
      const r = u.radius + o.radius;
      for (let y = Math.max(0, Math.floor(o.y-r)); y <= Math.min(m.h-1, Math.floor(o.y+r)); y++)
        for (let x = Math.max(0, Math.floor(o.x-r)); x <= Math.min(m.w-1, Math.floor(o.x+r)); x++)
          if ((x === Math.floor(o.x) && y === Math.floor(o.y)) || Math.hypot(x+.5-o.x, y+.5-o.y) < r)
            m.blocked[y*m.w+x] = 1;
    }
    const x = Math.floor(sx), y = Math.floor(sy);
    if (x >= 0 && y >= 0 && x < m.w && y < m.h) m.blocked[y*m.w+x] = base.blocked[y*m.w+x];
    return m;
  }
  movePath(u: Unit, sx: number, sy: number, gx: number, gy: number, base = walkMap(this.map,u)) {
    // Refuse a pinched destination instead of letting nearestFree silently
    // order a move to a different side of the doorway.
    if (tooNarrow(this.map,u,gx,gy)) return [];
    const foes = this.opposing(u);
    if (!foes.length) return findPath(base, sx, sy, gx, gy);
    const m = this.movementMap(u, sx, sy, base, foes);
    const clear = (ax: number, ay: number, bx: number, by: number) =>
      this.stepClear(u, bx, by, ax, ay, foes, .04);
    const tx = Math.floor(gx), ty = Math.floor(gy);
    if (this.occupied(u, gx, gy, foes) || (!isBlocked(base, tx, ty) && isBlocked(m, tx, ty))) {
      const p = nearestTile(m, sx, sy, (x,y) => Math.hypot(x-gx,y-gy) <= 1.65 && !this.occupied(u,x,y,foes));
      if (p) return findPath(m, sx, sy, p.x, p.y, clear);
    } else {
      const path = findPath(m, sx, sy, gx, gy, clear);
      if (path.length || (Math.floor(sx) === tx && Math.floor(sy) === ty)) return path;
    }
    // A sealed passage: keep the reachable prefix and stop before the first collision.
    const prefix: Unit['path'] = [];
    for (const p of findPath(base, sx, sy, gx, gy)) {
      if (!clear(sx, sy, p.x, p.y)) {
        const length = Math.hypot(p.x-sx, p.y-sy);
        let lo = 0, hi = 1;
        for (let i=0; i<12; i++) {
          const t = (lo+hi)/2;
          if (clear(sx, sy, sx+(p.x-sx)*t, sy+(p.y-sy)*t)) lo = t;
          else hi = t;
        }
        if (lo*length > .08) prefix.push({ x: sx+(p.x-sx)*lo, y: sy+(p.y-sy)*lo });
        break;
      }
      prefix.push(p); sx = p.x; sy = p.y;
    }
    return prefix;
  }
  private stepClear(u: Unit, x: number, y: number, sx = u.x, sy = u.y, foes = this.units, margin = 0) {
    return terrainStep(this.map,u,sx,sy,x,y) && this.clearOfFoes(u,x,y,sx,sy,foes,margin);
  }
  // Sweep the full segment. When already touching, allow movement away from contact.
  private clearOfFoes(u: Unit, x: number, y: number, sx = u.x, sy = u.y, foes = this.units, margin = 0) {
    const dx = x-sx, dy = y-sy, len = dx*dx+dy*dy;
    for (const o of foes) {
      if (!o.alive || o.team === u.team || o.jump || o.rise) continue;
      const ax = sx-o.x, ay = sy-o.y, r = u.radius+o.radius+margin;
      const dot = ax*dx+ay*dy;
      if (dot >= 0) continue;
      const t = Math.min(1, -dot/len);
      if ((ax+t*dx)**2 + (ay+t*dy)**2 < (r-1e-6)**2) return false;
    }
    return true;
  }
  private stepWalk(u: Unit, x: number, y: number, stride: number) {
    if (this.stepClear(u,x,y)) {
      u.vx=(x-u.x)/DT; u.vy=(y-u.y)/DT;
      u.x=x; u.y=y; u.stride+=stride; u.moving=true; return;
    }
    this.reroute(u);
  }
  private reroute(u: Unit) {
    u.moving = false;
    // Preserve remaining waypoints when a moving unit blocks the current leg.
    const route = !!u.dest && (u.order === 'move' || u.order === 'attackmove');
    const stops = route ? [...(u.wps ?? []), u.dest!] : u.path.slice();
    const path: Unit['path'] = [], ends: Unit['path'] = [];
    let at: {x:number;y:number} = u;
    for (const p of stops) {
      const seg = this.movePath(u,at.x,at.y,p.x,p.y);
      if (!seg.length) continue;
      path.push(...seg); at=seg[seg.length-1]; ends.push(at);
    }
    // If no detour exists, stop safely. A patrol can try the next leg on its next lap.
    u.path=path;
    if (route) {
      u.dest=ends.pop() ?? null; u.wps=ends; u.ask=u.dest ? {...u.dest} : undefined;
      if (!path.length && !u.loop?.length) this.settle(u);
    }
  }

  // ---- orders ----
  orderMove(u: Unit, x: number, y: number, via: { x: number; y: number }[] = []) {
    if (tooNarrow(this.map,u,x,y)) return;
    u.releaseOn=undefined;
    u.searchId=undefined;
    const pts = [...via, { x, y }];
    let path: { x: number; y: number }[] = [], cx = u.x, cy = u.y;
    const stops: Unit['path'] = [];
    for (const p of pts) {
      const seg = this.movePath(u, cx, cy, p.x, p.y);
      if (!seg.length) continue;
      path.push(...seg);
      const end = seg[seg.length - 1];
      stops.push(end); cx = end.x; cy = end.y;
    }
    u.path = path; u.order = path.length ? 'move' : 'idle'; u.target = null; u.fire = null; u.pace = 0; u.auto = false; u.mv = '';
    u.dest = stops.pop() ?? null; u.wps = stops; u.loop = null; u.rs = { x: u.x, y: u.y }; u.held = false; u.post = null;
    this.asked(u);
  }
  // the points of its current route: waypoints, then the end
  routePts(u: Unit) { return u.dest && u.path.length && (u.order === 'move' || u.order === 'attackmove') ? [...(u.wps ?? []), u.dest] : []; }
  // patrol: tapping point i of its own route loops the route from there to the end and back to point i, for good.
  // Tapping the end closes the whole route, back to where it began. Returns the loop, or null if there is no route.
  loopFrom(u: Unit, i: number) {
    const pts = this.routePts(u); if (!pts.length || i < 0 || i >= pts.length) return null;
    const loop = i < pts.length - 1 ? pts.slice(i) : [u.rs ?? { x: u.x, y: u.y }, ...pts];
    u.loop = loop.map(p => ({ x: p.x, y: p.y })); u.queue = []; u.held = false;
    return u.loop;
  }
  // patrol through where the mech stands now: its whole route, then back here. A mech already on patrol gets this spot added
  // to its loop, at the point of the lap it has reached. Returns the loop, or null if there is no route.
  loopHere(u: Unit) {
    const pts = this.routePts(u); if (!pts.length) return null;
    const old = u.loop ?? [], near = (a: { x: number; y: number }, b: { x: number; y: number }) => this.dist(a, b) < 0.5;
    if (old.some(p => near(p, u))) return old;
    const done = old.filter(p => !pts.some(q => near(p, q)));
    u.loop = [...done, { x: u.x, y: u.y }, ...pts].map(p => ({ x: p.x, y: p.y })); u.queue = []; u.held = false;
    return u.loop;
  }
  // one lap: from where it stands through every loop point (each one but the last becomes a waypoint)
  lap(u: Unit) {
    const L = u.loop!; let cx = u.x, cy = u.y, path: { x: number; y: number }[] = []; const wps: { x: number; y: number }[] = [];
    for (const p0 of L) { const p = this.cool(p0,u), seg = this.movePath(u, cx, cy, p.x, p.y); if (!seg.length) continue; path = path.concat(seg); const e = seg[seg.length - 1]; wps.push(e); cx = e.x; cy = e.y; }
    if (!path.length) { u.loop = null; return false; }
    u.path = path; u.dest = wps.pop()!; u.wps = wps; return true;
  }
  // plan mode: extend the current route to a new point; the old end becomes a waypoint
  appendMove(u: Unit, x: number, y: number, attack = false) {
    if (!u.dest || !u.path.length || (u.order !== 'move' && u.order !== 'attackmove')) { if (attack) this.orderAttackMove(u, x, y); else this.orderMove(u, x, y); return; }
    const seg = this.movePath(u, u.dest.x, u.dest.y, x, y); if (!seg.length) return;
    u.loop = null; (u.wps ??= []).push(u.dest); u.path = u.path.concat(seg); u.dest = seg[seg.length - 1];
    if (attack) u.order = 'attackmove';
    this.asked(u);
  }
  // ---- one mech to a spot ----
  // Two mechs sent to the same spot would shove each other off it for good, so only one gets it. A mech standing there
  // with nowhere to go keeps it, then whoever was sent there first; the others end on the nearest free tile. What each was
  // asked for is remembered, so when the spot comes free while a mech is still on its way, it gets it after all.
  private askCount = 0;
  private asked(u: Unit) {
    u.ask = u.dest ? { x: u.dest.x, y: u.dest.y } : undefined; u.askN = this.nextAsk(); u.jam = undefined;
    this.spread();
  }
  private nextAsk() { return this.askCount = Math.max(this.askCount, ...this.units.map(u => Math.max(u.askN ?? 0, ...(u.queue ?? []).map(q => q.k === 'attack' ? 0 : q.askN ?? 0)))) + 1; }
  // the queued step that decides where a mech ends up (its last walk or jump), if there is one
  private lastStop(u: Unit) {
    const q = u.queue ?? [];
    for (let i = q.length - 1; i >= 0; i--) { const s = q[i]; if (s.k === 'move' || (s.k === 'ability' && u.ability === 'jump')) return s; }
    return null;
  }
  // walking a route that ends somewhere (a patrol doesn't)
  private routed(u: Unit) { return !!u.dest && u.path.length > 0 && !u.loop?.length && (u.order === 'move' || u.order === 'attackmove'); }
  // standing still for now, whatever it has planned for later
  private parked(u: Unit) { return !u.jump && (!u.path.length || !!u.held || u.shutdown > 0 || (u.order === 'attackmove' && !u.moving && !!u.aim)); }
  // give every player mech its own spot to end on
  spread() {
    const us = this.player.filter(u => u.alive), taken: Reservation[] = [], movers: { u: Unit; n: number }[] = [];
    for (const u of us) {
      const st = this.lastStop(u);
      if (st) movers.push({ u, n: st.askN ?? 0 });
      else if (this.routed(u)) movers.push({ u, n: u.askN ?? 0 });
      else if (u.jump) taken.push(reserve(u,{ x: u.jump.tx, y: u.jump.ty }));
      else if (!u.loop?.length) taken.push(reserve(u,u.path.length ? u.path[u.path.length - 1] : u.post ?? u));
    }
    movers.sort((a, b) => a.n - b.n);
    for (const { u } of movers) {
      const st = this.lastStop(u);
      // a squadmate still standing on the end of the route when the mech is nearly there is in the way, wherever it is off to later
      if (this.routed(u)) {
        const ask = u.ask ?? u.dest!, near = this.dist(u, ask) < 3 ? us.filter(o => o !== u && this.parked(o)).map(o=>reserve(o,o)) : [];
        const to = this.ownSpot(u, ask, st ? near : [...taken, ...near], u.dest!);
        if (this.dist(to, u.dest!) > 0.05) this.endAt(u, to);
      }
      // A planned jump already reserves its previewed pad. Walking rules may
      // move it across the range limit or bias it toward cover.
      if (st?.k === 'move') { const to = this.ownSpot(u, st.ask ?? st, taken, st); if (this.dist(to, st) > 0.05) { st.ask ??= { x: st.x, y: st.y }; st.x = to.x; st.y = to.y; } }
      taken.push(reserve(u, st ?? u.dest!));
    }
  }
  // ask itself, or the nearest tile to it that is clear of every spot in taken: on the same side of any wall, in cover if the
  // spot asked for was, and on the mech's own side of it. now = the spot it has at present, kept unless another is clearly
  // better, so it doesn't change its mind on the way.
  private ownSpot(u: Unit, ask: { x: number; y: number }, taken: Reservation[], now: { x: number; y: number } = ask) {
    const foes = this.opposing(u);
    if (!taken.some(o => this.dist(o, ask) < friendlyRadius(u) + o.clearance - 1e-6) && !this.occupied(u,ask.x,ask.y,foes)) return ask;
    const m = walkMap(this.map,u), ax = Math.floor(ask.x), ay = Math.floor(ask.y), size = this.size(u), cover = this.hasCover(ask, size);
    let best = ask, bs = 1e9;
    for (let y = ay - 4; y <= ay + 4; y++) for (let x = ax - 4; x <= ax + 4; x++) {
      const c = lanePoint(m,x+.5,y+.5);
      if (isBlocked(m, x, y) || isHot(m, x, y) || taken.some(o => this.dist(o, c) < friendlyRadius(u) + o.clearance - 1e-6) || this.occupied(u,c.x,c.y,foes)) continue;
      const s = this.dist(c, ask) + (clearLine(m, ask.x, ask.y, c.x, c.y) ? 0 : 5) + (cover && !this.hasCover(c, size) ? 0.2 : 0) + 0.01 * this.dist(c, u) - (this.dist(c, now) < 0.05 ? 0.3 : 0);
      if (s < bs) { bs = s; best = c; }
    }
    return best;
  }
  // squadmates standing shoulder to shoulder can shut a mech out. When it has been up against one for 2 seconds without
  // getting any closer, it walks round them; if that doesn't work either and it is nearly there, it stops where it is.
  private unjam(u: Unit) {
    const mates = this.player.filter(o => o !== u && o.alive && this.parked(o));
    if (!this.routed(u) || this.parked(u) || !mates.some(o => this.dist(o, u) < spacing(u,o) + 0.1)) { if (u.jam) u.jam.t = this.time; return; }
    let left = 0, at: { x: number; y: number } = u; for (const p of u.path) { left += this.dist(at, p); at = p; }
    const j = u.jam ??= { left, t: this.time, n: 0 };
    if (left < j.left - 0.15) { j.left = left; j.t = this.time; return; }
    if (this.time - j.t < 2) return;
    j.t = this.time; j.n++;
    const terrain = walkMap(this.map,u), m = {...terrain,blocked:terrain.blocked.slice()};
    const i = mates.map(o => Math.floor(o.y) * m.w + Math.floor(o.x)).filter(k => !m.blocked[k] && k !== Math.floor(u.y) * m.w + Math.floor(u.x));
    if (j.n === 1) {
      const stops = [...(u.wps ?? []), u.dest!], path: { x: number; y: number }[] = [], ends: { x: number; y: number }[] = []; let ok = true, from: { x: number; y: number } = u;
      for (const k of i) m.blocked[k] = 1;
      for (const p of stops) { const seg = this.movePath(u, from.x, from.y, p.x, p.y, m), e = seg[seg.length - 1]; if (!e || this.dist(e, p) > 0.05) { ok = false; break; } path.push(...seg); ends.push(e); from = e; }
      if (ok) { u.path = path; u.dest = ends.pop()!; u.wps = ends; j.left = 1e9; return; }
    }
    if (this.dist(u, u.dest!) < 3) { const p = this.ownSpot(u, { x: u.x, y: u.y }, mates.map(o=>reserve(o,o))); u.wps = []; u.ask = { x: p.x, y: p.y }; this.endAt(u, p); j.left = 1e9; }
  }
  // move the end of a mech's route, keeping its waypoints
  private endAt(u: Unit, to: { x: number; y: number }) {
    const w = u.wps?.[u.wps.length - 1], i = w ? u.path.findIndex(p => this.dist(p, w) < 0.01) : -1, from = i >= 0 ? u.path[i] : u;
    let seg = this.movePath(u, from.x, from.y, to.x, to.y);
    // already on that tile
    if (!seg.length) { if (Math.floor(from.x) !== Math.floor(to.x) || Math.floor(from.y) !== Math.floor(to.y)) return; seg = [{ x: to.x, y: to.y }]; }
    u.path = [...u.path.slice(0, i + 1), ...seg]; u.dest = u.path[u.path.length - 1];
  }
  // Only a direct player designation can override an existing Hold Fire.
  // Scripted orders, auto-targets and reacquiring a lost contact cannot.
  designate(u:Unit,t:Unit|Hummingbird|SwitchDrone,append=false) {
    const releaseHold=!!u.holdFire && u.weapons.length>0;
    if ('entered' in t) {
      if(this.wing)delete this.wing.locks[u.id];
      if(this.raid)delete this.raid.locks[u.id];
      const flight=t.group==='h3' ? this.wing : this.raid;
      if(!flight)return;
      flight.locks[u.id]=t.id;
      u.releaseOn=releaseHold ? t.id : undefined;
      return;
    }
    // Reissuing an attack after manually holding fire must not queue it
    // behind a fight that cannot finish while the guns are held.
    const stalled=releaseHold && u.order==='attack' && u.releaseOn===undefined;
    if(append && !stalled) {
      const waiting=u.queue?.find(step=>step.k==='attack');
      if(releaseHold && waiting?.k==='attack' && !waiting.releaseHold) {
        // Retarget a held attack in place, preserving the route before it.
        waiting.t=t;
        waiting.releaseHold=true;
      } else this.plan(u,{k:'attack',t,releaseHold});
    } else {
      u.queue=[];
      this.orderAttack(u,t);
      if(releaseHold)u.releaseOn=t.id;
    }
  }

  // ---- plan mode: a queue of orders per mech ----
  // still carrying out its current order (walking a route, mid-jump, or attacking something alive)
  busy(u: Unit) { return !!u.jump || u.path.length > 0 || (u.order === 'attack' && (!!u.target?.alive || !!u.fire)); }
  // add a step: a walk straight after a walk extends the route (the old end becomes a waypoint); anything else waits its turn
  plan(u: Unit, s: Step) {
    if (s.k === 'move') {
      if (tooNarrow(this.map,u,s.x,s.y)) return;
      s={...s,...lanePoint(walkMap(this.map,u),s.x,s.y)};
    }
    const q = (u.queue ??= []);
    if (s.k === 'move' && !q.length && !u.jump && u.path.length && (u.order === 'move' || u.order === 'attackmove')) { this.appendMove(u, s.x, s.y, s.atk); return; }
    if (!q.length && !this.busy(u) && this.runStep(u, s)) return;
    if (s.k !== 'attack') s.askN = this.nextAsk();
    q.push(s); this.spread();
  }
  // start a step; false if it has to wait (its ability is still recharging)
  runStep(u: Unit, s: Step) {
    if (s.k === 'move') {
      const p = s.ask ?? s; if (s.atk) this.orderAttackMove(u, p.x, p.y); else this.orderMove(u, p.x, p.y);
      if (s.askN) { u.askN = s.askN; this.spread(); } // it keeps its place in line from when it was planned
      return true;
    }
    if (s.k === 'attack') {
      if (s.t.alive && this.hasContact(u,s.t)) {
        this.orderAttack(u,s.t);
        if(s.releaseHold && u.holdFire)u.releaseOn=s.t.id;
      }
      return true;
    }
    if (!this.canUse(u)) return false;
    this.useAbility(u, s.x, s.y); return true;
  }
  nextStep(u: Unit) {
    const q = u.queue; if (!q?.length) return;
    while (q.length && q[0].k === 'attack' && !(q[0] as { t: Unit }).t.alive) q.shift();
    if (q.length && this.runStep(u, q[0])) q.shift();
  }
  // auto: the mech picked this fight itself. A player's order on something it can't shoot from its cover calls it out of there.
  orderAttack(u: Unit, t: Unit, auto = false) {
    u.releaseOn=undefined;
    u.searchId=undefined;
    if(this.wing&&!auto)delete this.wing.locks[u.id];
    if(this.raid&&!auto)delete this.raid.locks[u.id];
    if (!auto && u.post && !this.canShoot(u, t)) u.post = null;
    u.lostT = 0; u.held = false; u.loop = null; this.engage(u, t);
    u.pace = 0; u.order = 'attack'; u.target = t; u.fire = null; u.repath = 0;
    u.dest = null; u.auto = auto; u.mv = '';
  }
  // force fire: shoot a building or a patch of ground until told otherwise
  orderFire(u: Unit, x: number, y: number, surface?: FacadeOrder, building?: Building) {
    u.releaseOn=undefined;
    u.searchId=undefined;
    const b = this.buildingAt(Math.floor(x), Math.floor(y));
    u.fire = surface ? { x, y, b:building??null, surface } :
      b ? { x: b.x + b.w / 2, y: b.y + b.d / 2, b } : { x, y, b: null };
    if (this.dist(u, u.fire) > u.engage || !this.los(u.x, u.y, u.fire.x, u.fire.y, 2, this.size(u))) u.post = null; // has to walk to it
    u.order = 'attack'; u.target = null; u.repath = 0; u.dest = null; u.path = []; u.auto = false; u.mv = ''; u.loop = null; u.held = false;
  }
  buildingAt(tx: number, ty: number) { return this.map.buildings.find(b => b.alive && tx >= b.x && tx < b.x + b.w && ty >= b.y && ty < b.y + b.d) ?? null; }
  orderAttackMove(u: Unit, x: number, y: number) { if (tooNarrow(this.map,u,x,y)) return; this.orderMove(u, x, y); if (u.path.length) u.order = 'attackmove'; }
  // keep a group together: everyone moves at the slowest member's pace until their next solo order
  setPace(us: Unit[]) { const p = us.length > 1 ? Math.min(...us.map(u => u.speed)) : 0; for (const u of us) u.pace = p; }
  // Range and visibility drive AI movement. A mech turning, cooling or reloading
  // can still have a good position, so those checks belong in shotStatus only.
  weaponStatus(u: Unit, w: Weapon, t: Unit | Hummingbird | SwitchDrone | NonNullable<Unit['fire']>): 'off' | 'rest' | 'far' | 'near' | 'blocked' | 'ok' {
    if (w.off) return 'off';
    if (w.rest && !this.guns(u).includes(w)) return 'rest';
    const d = 'entered' in t ? airDistance(u,t) : this.dist(u, t);
    if (d > w.range) return 'far';
    if (d < w.min) return 'near';
    if ('entered' in t && t.group==='h3') return w.kind==='missile'||!t.alive||!visibleH3(this,t)||!this.los(u.x,u.y,t.x,t.y,3)?'blocked':'ok';
    if ('drops' in t) return w.kind==='missile'||!t.alive||!t.entered||!airSpotted(this,t)?'blocked':'ok';
    if ('b' in t) {
      // Force fire at coordinates needs no spotter. Direct shots still need a clear path.
      if (w.kind !== 'missile' && !this.los(u.x, u.y, t.x, t.y, 2, this.size(u))) return 'blocked';
    } else if (!this.hasContact(u,t) || (w.kind !== 'missile' && !this.lof(u, u.x, u.y, t))) return 'blocked';
    return 'ok';
  }
  // Shared by the firing loop and the HUD. Reload is shown separately by the fill.
  shotStatus(u: Unit, w: Weapon, t: Unit | Hummingbird | SwitchDrone | NonNullable<Unit['fire']>) {
    if (w.rest && !w.off) return 'rest';
    const status = this.weaponStatus(u, w, t);
    if (status !== 'ok') return status;
    if (u.jump) return 'jump';
    if (u.overloadUntil) return 'overload';
    if (u.shutdown > 0) return 'heat';
    if (u.held) return 'wait';
    const brg = Math.atan2(t.y - u.y, t.x - u.x);
    if (Math.abs(angDiff(u.torso, brg)) > w.arc + 0.02) return 'arc';
    if (Math.abs(angDiff(u.torso, brg)) > 0.18) return 'aim';
    if (u.holdFire) return 'wait';
    return 'ok';
  }
  // the weapons a mech positions itself for: the working ones that are switched on. With all of them switched off it moves as if
  // they were on (so it doesn't walk up to an enemy it has nothing to fire at); they still don't shoot.
  guns(u: Unit) { const ws = u.weapons.filter(w => !w.off), on = ws.filter(w => !w.rest); return on.length ? on : ws; }
  // the player switches one weapon off or on; it stays that way through every order until switched back
  setRest(w: Weapon, on: boolean) { w.rest = on; if (on) w.charge=undefined; }
  // has it a working weapon, but every one of them switched off?
  silent(u: Unit) { const ws = u.weapons.filter(w => !w.off); return ws.length > 0 && ws.every(w => w.rest); }
  // cooling capacity (relative torso health)
  cooling(u: Unit) { return u.sink * (u.parts ? coolShare(u.parts.t.hp / u.parts.t.max) : 1); }
  // how long a shutdown lasts it: longer with a damaged torso
  downTime(u: Unit) { return OVERHEAT.secs * u.sink / this.cooling(u); }
  canVent(u: Unit) { return !u.overloadUntil && u.team === 'player' && u.alive && u.active && !!u.parts && !u.rise && !u.jump && !u.slip && u.shutdown <= 0 && (u.ventCD ?? 0) <= 0 && u.heat >= OVERHEAT.warn && u.heat < OVERHEAT.shutdown; }
  ventHeat(u: Unit) {
    if (!this.canVent(u)) return false;
    u.ventFrom = u.heat; u.ventCD = OVERHEAT.ventCD;
    for(const w of u.weapons) w.charge=undefined;
    u.shutdown = u.down = OVERHEAT.ventSecs * u.sink / Math.max(0.01, this.cooling(u));
    u.moving = false; u.over = 0; u.hot = true;
    this.events.push({ e: 'vent', u }); return true;
  }
  canUse(u: Unit) { return !u.overloadUntil && !!u.ability && u.alive && u.abT <= 0 && !u.jump && u.shutdown <= 0; }
  canEvade(u: Unit) {
    return !!u.evadeArmed && u.ability === 'jump' && this.canUse(u) && u.active && !u.rise && !u.held &&
      u.heat + JET_HEAT < OVERHEAT.shutdown && !u.queue?.some(q => q.k === 'ability') && !this.result;
  }
  // Keep the exact point on open ground. Only search nearby tiles when the pad
  // is obstructed. A jump can cross low walls, but cannot clear a fortress.
  private jumpPad(u: Unit, from: { x: number; y: number }, x: number, y: number, landing = false) {
    const gate = this.map.fortress;
    if (gate && blocksJump(gate, from, x, y)) return { x, y, ok: false };
    const range = ABILITY.jump.range;
    const foes = landing ? this.units.filter(o => o.team !== u.team && o.alive && !o.jump && !o.rise) : this.opposing(u);
    const taken: Reservation[] = [];
    for (const o of this.player) {
      if (o.id === u.id || !o.alive) continue;
      if (landing) {
        if (!o.jump) taken.push(reserve(o,o));
      } else if (!o.loop?.length) {
        const end = o.jump ? { x: o.jump.tx, y: o.jump.ty } : o.path[o.path.length - 1] ?? o.post ?? o;
        taken.push(reserve(o,this.lastStop(o) ?? end));
      }
    }
    const clear = (px: number, py: number) =>
      (!gate || !blocksJump(gate, from, px, py)) &&
      !tooNarrow(this.map,u,px,py) && clearLine(this.map, px, py, px, py) && !this.occupied(u, px, py, foes) &&
      !taken.some(o => Math.hypot(px - o.x, py - o.y) < friendlyRadius(u) + o.clearance - 1e-6);
    if (clear(x, y)) return { x, y, ok: true };

    // Reject distant substitutes at aim time. If a unit ran under us mid-flight,
    // allow the whole original disk for an emergency landing.
    let best = { x, y, ok: false }, distance = landing ? Infinity : 2.5;
    for (let ix = Math.floor(from.x - range); ix <= from.x + range; ix++) {
      for (let iy = Math.floor(from.y - range); iy <= from.y + range; iy++) {
        const px = ix + .5, py = iy + .5, d = Math.hypot(px - x, py - y);
        if (d >= distance || Math.hypot(px - from.x, py - from.y) > range || !clear(px, py)) continue;
        best = { x: px, y: py, ok: true };
        distance = d;
      }
    }
    return best;
  }
  // Shared by the aiming reticle, forecast and cast.
  abilityTarget(u: Unit, x: number, y: number) {
    const A = ABILITY[u.ability!];
    const d = Math.hypot(x - u.x, y - u.y);
    if (!Number.isFinite(d)) return { x: u.x, y: u.y, ok: false };
    if (d > A.range) { x = u.x + (x - u.x) / d * A.range; y = u.y + (y - u.y) / d * A.range; }
    if (u.ability === 'jump') return this.jumpPad(u, u, x, y);
    return { x, y, ok: x >= 0 && y >= 0 && x < this.map.w && y < this.map.h };
  }
  useAbility(u: Unit, x = u.x, y = u.y) {
    if (!this.canUse(u)) return false;
    const a = u.ability!, A = ABILITY[a];
    if (A.target) { const t = this.abilityTarget(u, x, y); if (!t.ok) return false; x = t.x; y = t.y; }
    if (a === 'jump') {
      // leap to a free tile; the landing jars nearby enemies
      const tx = x, ty = y;
      u.jump = { sx: u.x, sy: u.y, tx, ty, t: 0, dur: 0.6 + Math.hypot(tx - u.x, ty - u.y) * 0.08 };
      u.path = []; u.loop = null; u.post = null; u.order = u.target || u.fire ? u.order : 'idle'; u.dest = null; u.heat += JET_HEAT;
      u.walkBack = undefined;
      u.face = Math.atan2(ty - u.y, tx - u.x);
    } else if (a === 'smoke') {
      this.smokes.push({ x, y, r: SMOKE.radius, t: SMOKE.duration }); this.updateVision();
    } else u.over = OVERCHARGE_SECONDS;
    u.abT = A.cd;
    this.events.push({ e: 'ability', u, a, x, y });
    return true;
  }
  canPing() { return !this.result && !this.map.reveal && this.ping.left > 0 && this.ping.cd <= 0; }
  // the scan circle for an aim point: kept inside the map
  pingTarget(x: number, y: number) { return { x: Math.max(0, Math.min(this.map.w, x)), y: Math.max(0, Math.min(this.map.h, y)), ok: this.canPing() }; }
  usePing(x: number, y: number) {
    if (!this.canPing()) return false;
    const t = this.pingTarget(x, y);
    this.pings.push({ x: t.x, y: t.y, t: 0 }); this.ping.left--; this.ping.cd = PING.cd;
    this.scanPings(); this.events.push({ e: 'ping', x: t.x, y: t.y });
    return true;
  }
  // every live scan marks the enemies inside it; pips run out once faded, die with their unit, or go when that spot is seen empty
  scanPings() {
    const { w } = this.map;
    for (const pg of this.pings) for (const e of this.enemies)
      if (e.alive && e.x >= 0 && e.y >= 0 && Math.hypot(e.x - pg.x, e.y - pg.y) <= PING.r) this.pips.set(e.id, { x: e.x, y: e.y, t: this.time });
    for (const [id, pp] of this.pips) {
      const e = this.units.find(u => u.id === id);
      if (!e || !e.alive || this.time - pp.t > PING.fade) this.pips.delete(id);
      else if (this.time - pp.t > 0.2 && !this.playerSees.has(e) && this.vis[Math.floor(pp.y) * w + Math.floor(pp.x)]) this.pips.delete(id);
    }
  }
  // is this pip from a scan still running (bright, follows its enemy) or a last-known marker (0..1 how far it has faded)?
  pipState(pp: Pip) { const age = this.time - pp.t; return age <= 0.2 ? { live: true, fade: 0 } : { live: false, fade: Math.min(1, age / PING.fade) }; }
  // Hold Fire leaves movement and queued steps intact. A scripted wait also stops movement.
  setHoldFire(u: Unit, on: boolean) {
    if (u.held) this.setHeld(u,false); // resume a pre-upgrade save
    // A newer manual order always overrides every earlier permission.
    u.releaseOn=undefined;
    for(const step of u.queue??[])if(step.k==='attack')delete step.releaseHold;
    u.holdFire=on;
    if (on) for (const w of u.weapons) w.charge=undefined;
  }
  setHeld(u: Unit, on: boolean) {
    u.held = on;
    if (on) {
      u.moving = false;
      for (const w of u.weapons) w.charge=undefined;
    }
  }
  orderStop(u: Unit) {
    u.releaseOn=undefined;
    u.searchId=undefined;
    if(this.wing)delete this.wing.locks[u.id];
    if(this.raid)delete this.raid.locks[u.id];
    for(const w of u.weapons) w.charge=undefined;
    if (!this.atPost(u)) u.post = null; u.walkBack = undefined; u.held = false; u.loop = null; u.queue = []; u.order = 'idle'; u.path = []; u.wps = []; u.dest = null; u.ask = undefined; u.jam = undefined; u.pace = 0; u.target = null; u.aim = null; u.fire = null; u.fp = null; u.fpId = 0; u.watch = null; u.moving = false; u.auto = false; u.mv = ''; if (u.beh) u.holdT = 4;
  }

  // ---- tick ----
  step(paintFog=true) {
    if (this.result && this.outro <= 0) return;
    if (this.result) this.outro -= DT;
    this.time += DT;
    if (this.map.fortress?.opening && advanceGate(this.map, DT)) this.updateVision();
    for (const sm of this.smokes) sm.t -= DT;
    if (this.smokes.some(sm => sm.t <= 0)) { this.smokes = this.smokes.filter(sm => sm.t > 0); this.updateVision(); }
    // Sample contacts every combat tick. Only redraw the terrain fog at 5 Hz.
    this.updateVision(this.tick++ % 4 === 0 && paintFog);
    this.ping.cd = Math.max(0, this.ping.cd - DT);
    for (const pg of this.pings) pg.t += DT;
    this.pings = this.pings.filter(pg => pg.t < PING.live - 1e-8);
    if (this.pings.length || this.pips.size) this.scanPings();
    if(this.raid)advanceRaid(this);
    if(this.wing)advanceWing(this,DT);
    for (const u of this.units) {
      if (u.overloadUntil && this.tick>=u.overloadUntil) u.overloadUntil=undefined;
      u.px = u.x; u.py = u.y; u.pface = u.face; u.ptorso = u.torso;
    }
    for (const p of this.projs) { p.px = p.x; p.py = p.y; p.pz = p.z; }
    for (const u of this.units) if (u.rise && (u.rise -= DT) <= 0) { u.rise = undefined; this.events.push({ e: 'risen', u }); this.updateVision(); }
    if (this.tick % 4 === 0) { for (const u of this.player) if (u.alive) this.unjam(u); this.spread(); }
    for (const u of this.units) if (u.alive && !u.rise) {
      this.think(u);
      // Apply the boost through its last full tick, including queued activations.
      if (u.active && u.over > 0) u.over = Math.max(0, Math.round(u.over * TICK) - 1) / TICK;
    }
    this.separate();
    for (const p of this.projs) evade(this, p, DT, JET_HEAT, ABILITY.jump.cd);
    for (const p of this.projs) this.moveProj(p);
    this.projs = this.projs.filter(p => !p.done);
    this.burnFires();
    if (!this.result) {
      this.updateMission();
      if (!this.player.some(u => u.alive)) this.result = 'lose';
      if (this.result) { this.outro = OUTRO_S; this.endTime = this.time; }
      if (this.battle) recordPositions(this.battle, this);
    }
  }

  think(u: Unit) {
    // Negative IDs are explicit airborne locks. A lost lock never transfers
    // its permission to the next drone or a ground target.
    if(u.releaseOn!==undefined && u.releaseOn<0 &&
       this.wing?.locks[u.id]!==u.releaseOn && this.raid?.locks[u.id]!==u.releaseOn)u.releaseOn=undefined;
    if (u.overloadUntil) {
      for(const w of u.weapons) if(w.painter) w.tracking=w.painting=undefined;
      return;
    }
    if (u.kind==='roost') { dispatchH3(this,u); return; }
    if (u.kind==='radar') return; // stationary support, no lock or attack orders
    const foes = this.units.filter(o => o.alive && !o.rise && o.team !== u.team &&
      this.hasContact(u,o));
    if (u.searchId && u.order==='move') {
      const found=foes.find(f=>f.id===u.searchId);
      if (found && !u.held) this.orderAttack(u,found);
    } else u.searchId=undefined;
    if (u.lock && !foes.some(f=>f.id===u.lock)) u.lock=undefined;
    if (u.aim && !foes.includes(u.aim)) u.aim=null;
    if (u.target && !foes.includes(u.target)) {
      // Contact broke. A pointed attack must never keep following the hidden unit.
      const lost=u.target;
      const search = u.team==='player' && u.target.alive && !u.auto && u.order==='attack' && u.fpId===u.target.id ? u.fp : null;
      u.target = u.aim = null;
      if (search) {
        // Investigate from a legal firing position on this side of cover.
        // The only enemy data needed is its size and the last known point.
        const spot=this.firingSpot(u,u,lost,search,Math.min(this.sight(u)-.5,u.beh?this.standoff(u):u.engage),false);
        const goal=spot ?? search;
        this.orderMove(u,goal.x,goal.y);
        u.searchId=lost.id;
      }
      if (u.order === 'attack') { u.path=[]; u.order='idle'; u.auto=false; }
    }
    if(u.releaseOn!==undefined && u.releaseOn>=0 && u.target?.id!==u.releaseOn)u.releaseOn=undefined;
    if (u.team === 'enemy') {
      if (this.map.passive) return;
      // Live defenders share the same perception loop in every mission and wave.
      // Waiting for visual contact here would freeze a sound-only investigation.
      this.enemyAI(u, foes);
    }
    if (!u.active) {
      if(u.weapons[0]?.painter) u.weapons[0].tracking=u.weapons[0].painting=undefined;
      return;
    }
    if (u.abT > 0) u.abT -= DT;
    if ((u.ventCD ?? 0) > 0) u.ventCD = Math.max(0, u.ventCD! - DT);
    if (u.slip) { slide(this,u,DT); return; }
    if (u.jump) {
      const j = u.jump; j.t += DT; const k = Math.min(1, j.t / j.dur);
      u.x = j.sx + (j.tx - j.sx) * k; u.y = j.sy + (j.ty - j.sy) * k; u.moving = false;
      this.reload(u);
      if (k >= 1) {
        u.jump = null;
        const pad = this.jumpPad(u, { x: j.sx, y: j.sy }, j.tx, j.ty, true);
        if (pad.ok) { u.x = pad.x; u.y = pad.y; }
        this.settle(u);
        const hits:number[]=[];
        this.events.push({ e: 'land', u, hits });
        for (const f of this.units) if (f.alive && f.team !== u.team && Math.hypot(f.x - u.x, f.y - u.y) < LANDING_RADIUS) { hits.push(f.id); this.tally(f, 12, u.team, u, 'jump'); this.damage(f, 12); }
      }
      return;
    }
    if (u.parts) {
      if (u.shutdown > 0) {
        // End on the intended tick even when repeated subtraction leaves a tiny remainder.
        u.shutdown = u.shutdown <= DT + 1e-9 ? 0 : u.shutdown - DT;
        u.moving = false; this.reload(u);
        const from = u.ventFrom ?? OVERHEAT.full, to = u.ventFrom === undefined ? OVERHEAT.to : OVERHEAT.ventTo;
        u.heat = to + (from - to) * u.shutdown / (u.down ?? OVERHEAT.secs);
        if (!u.shutdown) { u.hot = false; u.ventFrom = undefined; this.events.push({ e: 'restart', u }); }
        return;
      }
      if (this.checkHeat(u)) return; // a jump can push it over; it shuts down once it lands
      u.heat = Math.max(0, u.heat - this.cooling(u) * DT * OVERHEAT.passive);
    }
    if (u.target && !u.target.alive) { u.target = null; u.mv = ''; if (u.order === 'attack' && !u.fire) u.order = 'idle'; }
    if (u.fire?.b && !u.fire.b.alive) { u.fire = null; if (u.order === 'attack') u.order = 'idle'; }
    // a held mech keeps its route and queued steps but stands still with its guns quiet, cooling, until resumed
    if (u.queue?.length && !this.busy(u) && !u.held) this.nextStep(u);
    if (u.target && !this.hasContact(u,u.target)) {
      u.target=null; u.order='idle'; u.path=[];
    }
    const flee = this.dodgeFire(u);
    if (u.beh && u.team === 'player' && !u.held && !u.holdFire && !flee && !this.map.awareness) this.playerAI(u, foes);
    const spot = u.fire;
    const eng = this.updateFacing(u);
    // pick what to shoot: ordered target first, then the enemy it is already engaging while that one is in reach, else nearest in reach
    // (a mech sticking to cover shoots others while its ordered target is out of its reach)
    let aim = u.target;
    if (aim && this.sticking(u) && !this.canShoot(u, aim)) aim = null;
    if (!aim && !spot) {
      if (eng && this.dist(u, eng) <= u.maxRange + 0.01 && this.canTarget(u, eng)) aim = eng;
      else if (!u.lock) {
        let best = u.maxRange + 0.01;
        // Auto-fire answers armed threats first. A deliberate order can
        // always single out the dish, even while its defenders are firing.
        let relay:Unit|null=null, nearestRelay=best;
        for (const f of foes) {
          const d=this.dist(u,f);
          if (d>=best || !this.canTarget(u,f)) continue;
          if (f.kind==='roost'||f.kind==='radar') {
            if (d<nearestRelay) { relay=f; nearestRelay=d; }
          } else { best=d; aim=f; }
        }
        aim ??= relay;
      }
    }
    // Air defense turns the torso without replacing a route or chasing the flight.
    const air=u.team!=='player'||spot ? undefined :
      (this.wing && (!aim || this.wing.locks[u.id] || (aim.kind==='roost'&&!u.target)) ? lockH3(this,u) : undefined)
      ?? (this.raid && (!aim || this.raid.locks[u.id]) ? intercept(this,u) : undefined);
    u.aim = air ? null : aim;
    // where the torso looks: a ground spot it was told to shell, else what it can shoot now, else its facing point
    // (an ordered target still out of reach gives way to the facing point, which may be an attacker it turned to)
    const look: { x: number; y: number } | null = air ?? spot ?? (aim && (!u.fp || this.dist(u, aim) <= u.maxRange + 0.01) ? aim : u.fp ?? aim);
    // while walking, a mech keeps its guns toward that point; with none it faces where it walks
    u.watch = u.kind === 'mech' && look ? Math.atan2(look.y - u.y, look.x - u.x) : null;
    // movement (hold: on attack-move with something to shoot in reach, it stands and fights)
    let hold = false;
    if (u.speed > 0) {
      const goal = u.target ?? spot;
      if (flee) { /* getting out of the fire comes first; it keeps shooting on the way */ }
      else if (u.beh && u.order === 'attack' && u.target) this.engageMove(u, u.target);
      else if (u.order === 'attack' && goal) {
        const d = this.dist(u, goal);
        // keep closing in while walls block a clear shot (missiles fly over them: any spot in range will do)
        // and a target inside their minimum range calls for a step back, unless a gun can take it on
        const arc = !!spot && this.guns(u).some(w => w.kind === 'missile'), near = arc && d < this.minMissile(u);
        const gun = near && this.guns(u).some(w => w.kind !== 'missile') && this.los(u.x, u.y, goal.x, goal.y, 2, this.size(u));
        const lob = arc && !near, back = near && !gun, clear = back ? this.minMissile(u) + STEP_BACK : 0;
        const blind = u.target ? !this.canTarget(u, u.target, true) : !!spot && !lob && !gun && !this.los(u.x, u.y, spot.x, spot.y, 2, this.size(u));
        if (d > u.engage || blind || back) {
          if ((u.repath -= DT) <= 0) {
            const spotOk = (x: number, y: number) => { const r = Math.hypot(goal.x - x, goal.y - y); return r <= u.engage && r >= clear; };
            const p = (arc && nearestTile(walkMap(this.map,u), u.x, u.y, spotOk)) || (back ? null : goal);
            u.path = p ? this.movePath(u, u.x, u.y, p.x, p.y) : []; u.repath = 1;
          }
        }
        else u.path = [];
      }
      hold = !!(u.order === 'attackmove' && aim && !u.holdFire) && !this.inFire(u) && this.dist(u, aim) <= (u.beh ? this.standoff(u) : u.engage);
      u.moving = false;
      if (!hold && !u.held && u.path.length) this.walk(u);
      else if (!u.path.length && (u.order === 'move' || u.order === 'attackmove') && !(u.loop?.length && this.lap(u))) { u.order = 'idle'; u.dest = null; }
    }
    const want = look ? Math.atan2(look.y - u.y, look.x - u.x) : this.travelHeading(u);
    const tgt = air ?? aim ?? spot;
    // The last waypoint of a lap is still a corner. Don't turn toward
    // the target for a tick while waiting for lap() to refill the path.
    const stopped = !u.moving && ((!u.path.length && !u.loop?.length) || u.held || hold);
    if (stopped) u.walkBack = undefined;
    if (look && u.speed > 0 && stopped) {
      const delta = angDiff(u.face, want), mt = u.turn * DT;
      if (Math.abs(delta) > this.preferredStanceArc(u, tgt) * 0.7) u.face += Math.max(-mt, Math.min(mt, delta));
    }
    this.turnTorso(u, want);
    // fire
    this.reload(u, u.over > 0 ? 2 : 1);
    for (const w of u.weapons) {
      if (spot?.surface && u.fire!==spot) break; // a previous beam demolished its target
      // Track through reload, but a different mech or a broken line of sight
      // must earn a fresh acquisition. A live lock never shortens the warning.
      if (w.tracking!==undefined && (!aim?.alive || aim.id!==w.tracking ||
          this.weaponStatus(u,w,aim)!=='ok')) w.tracking=undefined;
      let status=tgt && w.t<=0 ? this.shotStatus(u,w,tgt) : undefined;
      // 'wait' is the final check after range, sight, aim, reload and heat.
      // Release on the requested shot (or charge), never a fallback target.
      if(status==='wait' && !u.held && u.holdFire && u.releaseOn!==undefined &&
          (air ?? aim)?.id===u.releaseOn) {
        this.setHoldFire(u,false);
        status='ok';
      }
      if (!tgt || status!=='ok') {
        // An idle PC-14 cannot fire on release until its charge completes.
        if (this.onOpening && status==='wait' && u.holdFire && !air && aim &&
            w.itemId!==PC14.id && w.kind!=='missile' && this.canAmbush(u,aim)) this.onOpening(u,aim);
        if (w.charge) w.charge=undefined;
        if (w.painting) w.painting=undefined;
        continue;
      }
      if (w.painter) {
        // A new target must get a complete warning. The normal shot gates
        // above cancel acquisition on a broken sight line, smoke or lost aim.
        if (!aim?.alive) { w.painting=undefined; continue; }
        if (w.painting?.target!==aim.id) {
          w.painting={start:this.tick,target:aim.id};
          continue;
        }
        if (this.tick-w.painting.start<H1E.search+H1E.scan) continue;
        w.painting=undefined;
        w.tracking=aim.id;
        aim.scannedAt=this.tick;
        // Fall through to fire() so every existing ballistic rule still applies.
      }
      // A drone has a negative ID, distinct from the ground target an air
      // lock can temporarily supersede. Only fixed fire orders track x/y.
      if (w.itemId===PC14.id) {
        const target=air ?? aim, c=w.charge;
        if (target && !target.alive) { w.charge=undefined; continue; }
        if (!c || c.target!==target?.id || (!target && (c.x!==tgt.x || c.y!==tgt.y))) {
          w.charge={start:this.tick,target:target?.id,x:tgt.x,y:tgt.y};
          continue;
        }
        if (this.tick-c.start < PC14.charge*TICK) continue;
        w.charge=undefined;
      }
      if(air) {
        this.discharge(u,w,null);
        if(air.group==='h3')shootH3(this,u,w,air);
        else shootAir(this,u,w,air);
      }
      else {
        if (aim && aim.id !== u.fpId) this.engage(u, aim);
        this.fire(u, w, tgt.x, tgt.y, aim);
      }
      // the part of a tick it ran over counts toward the next reload, so whole ticks don't slow the average down
      if (w.itemId===PC14.id) { w.t=w.cd; w.rate=1; }
      else { w.t = w.cd + Math.max(w.t, -DT); w.rate = this.map.awareness ? 1+(this.random()*2-1)*RELOAD.vary : reloadRate(); }
      for (const o of u.weapons) if (o !== w && o.name === w.name && o.t <= 0) o.t = RELOAD.gap[0] + this.random() * (RELOAD.gap[1] - RELOAD.gap[0]);
      if (u.parts) { u.heat += w.heat * (u.over > 0 ? 0.5 : 1); if (this.checkHeat(u)) break; }
    }
  }
  // one tick of reloading, `k` times as fast as usual
  reload(u: Unit, k = 1) {
    for (const w of u.weapons) {
      w.t -= DT * k * (w.rate ?? 1);
      if (w.itemId===PC14.id && w.t<1e-8) w.t=0;
    }
  }
  // heat warning and shutdown; true if the mech has just shut down
  checkHeat(u: Unit) {
    if (u.heat >= OVERHEAT.shutdown) {
      for(const w of u.weapons) w.charge=undefined;
      u.heat = OVERHEAT.full; u.ventFrom = undefined; u.shutdown = u.down = this.downTime(u); u.over = 0; u.hot = true; u.moving = false;
      this.events.push({ e: 'shutdown', u }); return true;
    }
    if (!u.hot && u.heat >= OVERHEAT.warn) { u.hot = true; this.events.push({ e: 'overheat', u }); }
    else if (u.hot && u.heat < OVERHEAT.calm) u.hot = false;
    return false;
  }

  // Narrow weapons prefer a more centered stance. Only the torso bearing affects firing.
  private preferredStanceArc(u: Unit, t: { x: number; y: number } | null) {
    const d = t ? this.dist(u, t) : 0, a = this.guns(u).filter(w => w.range >= d && w.min <= d).map(w => w.arc);
    return a.length ? Math.min(...a) : u.arc;
  }
  // the unit engages an enemy: its facing point jumps to it and follows it while it is in sight
  engage(u: Unit, e: Unit) { u.fpId = e.id; u.fp = { x: e.x, y: e.y }; }
  // keep the facing point on the engaged enemy while it is in sight; otherwise it stays where that enemy was last seen,
  // until memory expires, it moves FACE_RELEASE tiles away or the squad sees the wreck.
  updateFacing(u: Unit) {
    if (!u.fpId && !u.fp) return null;
    const e = u.fpId ? this.units.find(o => o.id === u.fpId) : undefined;
    if (e && !e.alive) {
      // killed out of sight: the side finds out when it next has eyes on the wreck
      if (!e.gone && this.units.some(o => o.alive && o.team === u.team && this.observes(o,e))) e.gone = true;
      if (e.gone) { u.fp = null; u.fpId = 0; return null; }
    }
    const live = e && e.alive ? e : null;
    if (live && u.fp && this.hasContact(u,live)) { u.fp.x = live.x; u.fp.y = live.y; return live; }
    if (u.fp && this.dist(u, u.fp) > FACE_RELEASE) { u.fp = null; u.fpId = 0; return null; }
    if (u.fpId && (!e || !this.remembered(e))) { u.fp=null; u.fpId=0; }
    return null;
  }
  // hit by an enemy it isn't facing while its own target is out of reach: it turns toward the attacker
  struck(u: Unit, src: Unit) {
    if (u.alive && src.alive && src.team !== u.team) {
      u.hitBy = src.id; u.hitT = this.time;
      // hit in its cover from a side that isn't covered: against this attacker it counts as being in the open
      if (this.atPost(u) && !this.flanker(u) && !this.coverInfo(u, src.x, src.y)?.lvl) { u.flankBy = src.id; u.flankT = this.time; }
    }
    if (!u.alive || !src.alive || src.team === u.team || src.id === u.fpId) return;
    if (!this.hasContact(u,src)) return;
    const cur = u.target ?? (u.fpId ? this.units.find(o => o.id === u.fpId && o.alive) : null);
    if (cur && this.dist(u, cur) <= u.maxRange + 0.01 && this.canTarget(u, cur)) return;
    this.engage(u, src);
  }

  // ---- player mech behavior profiles ----
  // the profile's engage setting, except that a mech that has fallen back keeps its distance from then on
  effRange(u: Unit): Range { const r = u.beh!.range; return r === 'close' ? 'all' : r; }
  // how far from its target the mech wants to stand
  standoff(u: Unit) {
    const ws = this.guns(u);
    if (!ws.length) return 1.5;
    const lo = Math.min(...ws.map(w => w.range)), hi = Math.max(...ws.map(w => w.range)), r = this.effRange(u);
    return r === 'long' ? hi * 0.92 : r === 'close' ? Math.min(2.5, lo * 0.9) : lo * 0.9;
  }
  // does any working weapon have a shot at t from (x, y), maximum range aside? (missiles need the team to
  // see it and their minimum range, guns a clear line)
  canHitFrom(u: Unit, x: number, y: number, t: Unit) {
    return this.guns(u).some(w => (w.kind === 'missile' ? Math.hypot(t.x - x, t.y - y) >= w.min && this.teamSees(u.team, t) : this.lof(u, x, y, t)));
  }
  // can a working weapon hit t from where the unit stands, range included?
  canShoot(u: Unit, t: Unit) { return u.weapons.some(w => this.weaponStatus(u, w, t) === 'ok'); }
  // the closest its working missiles can hit (Infinity without any), and whether a target is too close for everything it has:
  // only a mech with nothing but missiles working has to step back to fight something at its feet
  minMissile(u: Unit) { return Math.min(...this.guns(u).filter(w => w.kind === 'missile').map(w => w.min)); }
  tooClose(u: Unit, d: number) { const ws = this.guns(u); return ws.length > 0 && ws.every(w => d < w.min); }
  // the spot nearest to `from` (by walking) that has t within reach and a shot at it, so an attack order never walks further
  // than it needs to: missiles go over a wall, so the near side of it will do. While nobody on the team sees t, missiles
  // need a spot the mech can see it from itself. null when there is no such spot, or it is already standing on it.
  firingSpot(u: Unit, from: { x: number; y: number }, t: Unit, at: { x: number; y: number } = t, reach = this.standoff(u), seen = this.teamSees(u.team, t)) {
    const ws = this.guns(u), missile = ws.some(w => w.kind === 'missile'), gun = ws.some(w => w.kind !== 'missile'), eyes = this.sight(u) - 0.5, min = this.minMissile(u);
    const clear = min > 0 ? min + STEP_BACK : 0; // some room to spare, so one step by the target doesn't put it out of reach again
    const taken = this.units.filter(o => o !== u && o.alive && o.team === u.team).map(o => o.path.length ? o.path[o.path.length - 1] : o);
    const p = nearestTile(walkMap(this.map,u), from.x, from.y, (x, y) => {
      const d = Math.hypot(at.x - x, at.y - y);
      if (d > reach || taken.some(o => Math.hypot(o.x - x, o.y - y) < 0.9)) return false; // leave a squadmate's spot to them
      return (missile && d >= clear && (seen || (d <= eyes && this.los(x, y, at.x, at.y, this.eye(u)))))
        || (gun && this.los(x, y, at.x, at.y, 2, this.size(u), this.size(t)));
    });
    return p && (Math.floor(p.x) !== Math.floor(from.x) || Math.floor(p.y) !== Math.floor(from.y)) ? p : null;
  }
  // a missile mech (nothing but missiles working) that can already hit t from here: an order to attack it calls for no walking.
  // Guns still close in to their standoff distance, so a target can't slip out of reach with one step.
  missilesBear(u: Unit, t: Unit) { const ws = this.guns(u); return ws.length > 0 && ws.every(w => w.kind === 'missile' && this.weaponStatus(u, w, t) === 'ok'); }
  // ---- stick to cover ----
  // is there cover on any side of this tile for a unit of this size?
  hasCover(p: { x: number; y: number }, size: number) { return this.sides(Math.floor(p.x), Math.floor(p.y), size).some(l => l > 0); }
  sticks(u: Unit) { return u.team === 'player' && !!u.beh && u.beh.range !== 'hold' && u.beh.stick !== false; }
  // a player order just finished here: if the spot has cover, the mech is assigned to it until its next order
  settle(u: Unit) { u.flankBy = 0; u.post = this.sticks(u) && this.hasCover(u, this.size(u)) ? { x: u.x, y: u.y } : null; }
  atPost(u: Unit) { return !!u.post && Math.floor(u.x) === Math.floor(u.post.x) && Math.floor(u.y) === Math.floor(u.post.y); }
  // the enemy that got at it past its cover, for as long as it could still do so: alive, seen in the last 3 seconds, and with
  // the assigned spot in its reach from a side that isn't covered
  flanker(u: Unit): Unit | null {
    if (!u.post || !u.flankBy) return null;
    const f = this.units.find(o => o.id === u.flankBy);
    if (f?.alive && this.dist(f, u.post) <= f.maxRange + 1 && !this.coverInfo(u.post, f.x, f.y, this.size(u))?.lvl) {
      if (this.hasContact(u,f)) u.flankT = this.time;
      if (this.time - (u.flankT ?? -99) < 3) return f;
    }
    u.flankBy = 0; return null;
  }
  sticking(u: Unit) { return !!u.post && !this.flanker(u); }
  // stand on the assigned spot, or walk back to it after dealing with a flanker
  holdPost(u: Unit) {
    if (this.atPost(u)) { u.path = []; u.mv = ''; return; }
    const p = u.post!, end = u.path[u.path.length - 1];
    if (end && this.dist(end, p) < 0.3) return;
    // the spot is on fire: wait it out nearby
    if (isHot(this.map, p.x, p.y)) { u.path = []; u.mv = ''; return; }
    // a squadmate has taken the spot since, or there is no way back
    const taken = this.player.some(o => o !== u && o.alive && !(o.path.length && !o.post) && this.dist(o.post ?? o, p) < 0.9);
    u.path = taken ? [] : this.movePath(u, u.x, u.y, p.x, p.y); u.mv = u.path.length ? 'spot' : '';
    if (!u.path.length) u.post = null;
  }
  playerAI(u: Unit, foes: Unit[]) {
    const b = u.beh!;
    if (u.holdT > 0) u.holdT -= DT;
    // switched off, or its cover has been shot away
    if (u.post && (!this.sticks(u) || !this.hasCover(u.post, this.size(u)))) u.post = null;
    const seen = foes.filter(f => this.hasContact(u,f));
    let near: Unit | null = null, nd = 1e9;
    for (const f of seen) { const d = this.dist(u, f); if (d < nd) { nd = d; near = f; } }
    // fall back when armor drops below the threshold: break off, get out of reach of every enemy it knows about and stay out.
    // It still shoots whatever wanders into range, but picks no fights; a player order sends it back in.
    // Hold never moves on its own, so it never falls back either (only a player order moves it)
    if (b.fallback > 0 && b.range !== 'hold' && !u.fellBack && u.hp / u.maxHp < b.fallback && (u.order !== 'move' || u.loop)) {
      u.fellBack = true; u.repath = 0; u.post = null;
      if (u.loop) { u.loop = null; u.order = 'idle'; u.path = []; u.dest = null; u.wps = []; }
      if (u.order === 'attack' && !u.queue?.length) { u.order = 'idle'; u.target = null; u.path = []; u.mv = ''; }
      this.events.push({ e: 'fallback', u });
    }
    // assigned to cover: it stays there and shoots what it can reach, and picks no fights it would have to walk to.
    // An enemy hitting it from an uncovered side is fought as if it stood in the open; afterwards it goes back.
    if (u.post) {
      const fl = this.flanker(u), own = u.auto && u.order === 'attack';
      if (own && (!fl || !this.teamSees(u.team, fl))) { u.order = 'idle'; u.target = null; u.path = []; u.mv = ''; u.auto = false; }
      if (!fl) { if (u.order === 'idle' && !u.queue?.length) this.holdPost(u); return; }
      if (!u.fellBack) {
        if ((u.order === 'idle' || own) && u.target !== fl && !u.queue?.length && u.holdT <= 0 && this.teamSees(u.team, fl)) { u.path = []; this.orderAttack(u, fl, true); }
        return;
      }
    }
    if (u.fellBack && u.order === 'idle' && !u.queue?.length) {
      if ((u.repath -= DT) <= 0) {
        u.repath = 1;
        // It moves only when it has to: standing where some known enemy can hit it, or walking to a spot that has stopped being safe.
        const th = this.knownThreats(), end = u.path.length ? u.path[u.path.length - 1] : u;
        if (th.some(e => this.covers(e, end.x, end.y, 1))) {
          const p = this.safeRoute(u, th);
          if (p && p.length) { u.path = p; u.mv = 'spot'; } else if (p) { u.path = []; u.mv = ''; }
        }
      }
      return;
    }
    // keep distance: a mech with no move of its own (holding, or idle) still steps back from an enemy inside its range setting
    if (u.mv === 'spot' && !u.path.length) { u.mv = ''; u.repath = 0; }
    if (u.order === 'idle' && u.mv === 'spot' && this.kiteStale(u, this.standoff(u))) { u.path = []; u.mv = ''; u.repath = 0; }
    // (checked every tick; only the route planning is rate-limited)
    if (this.kites(u) && u.order === 'idle' && !u.path.length && !u.queue?.length && near && near.active) {
      const want = this.standoff(u);
      if (nd < this.kiteAt(u, want, nd)) { if ((u.repath -= DT) <= 0) { u.repath = 0.5; this.backOff(u, near, want); } } else u.repath = 0;
    }
    // an attack the mech picked for itself is dropped when the target slips out of sight
    if (u.auto && u.order === 'attack' && u.target && (!u.target.alive || !this.teamSees(u.team, u.target))) { u.order = 'idle'; u.target = null; u.path = []; u.mv = ''; }
    // idle mechs pick a fight with an enemy the squad can see, unless told to hold: the one that takes the least walking
    // to bring under its guns (already in reach with a clear shot beats a nearer one behind a wall)
    const want = this.standoff(u);
    const need = (f: Unit) => { const d = this.dist(u, f); return Math.max(0, d - want) + (this.canHitFrom(u, u.x, u.y, f) ? 0 : 2) + 0.1 * d; };
    if (u.order === 'idle' && !u.fire && !this.silent(u) && b.range !== 'hold' && u.holdT <= 0 && near && nd <= this.sight(u) + 2) {
      let pick = near, pn = need(near);
      for (const f of seen) if (f !== near && this.dist(u, f) <= this.sight(u) + 2) { const n = need(f); if (n < pn - 0.01) { pn = n; pick = f; } }
      this.orderAttack(u, pick, true);
    }
    // a self-picked target gives way to a much closer one, or, while it would still have to walk, to one it can shoot from where it stands
    else if (u.auto && u.order === 'attack' && u.target) {
      const t = u.target, td = this.dist(u, t);
      if (near && near !== t && nd < td - 2.5) this.orderAttack(u, near, true);
      else if (b.range !== 'hold' && (td > want + 0.3 || !this.canHitFrom(u, u.x, u.y, t))) {
        const easy = seen.filter(f => f !== t && this.dist(u, f) <= want && this.canHitFrom(u, u.x, u.y, f)).sort((x, y) => this.dist(u, x) - this.dist(u, y))[0];
        if (easy) this.orderAttack(u, easy, true);
      }
    }
  }
  // Dry run of an attack order for the Plan preview: the walk `u` would make from `from` to fight t, following engageMove (the
  // same firing spot, the same detour into cover) with everyone else standing still. fresh = a new order; otherwise it carries
  // on from the route it is on. Returns the corners of the walk, empty when it would fight from where it stands, and the spot
  // it first heads for (squadmates keep clear of that one). `u` itself is left exactly as it was.
  attackRoute(u: Unit, from: { x: number; y: number }, t: Unit, face: number, fresh: boolean, post: Unit['post'], secs: number) {
    from = { x: from.x, y: from.y };
    const was = { ...u }, pts: { x: number; y: number }[] = []; let goal: { x: number; y: number } | null = null;
    const corner = () => { const l = pts[pts.length - 1] ?? from; if (this.dist(l, u) > 0.05) pts.push({ x: u.x, y: u.y }); };
    try {
      Object.assign(u, { x: from.x, y: from.y, face, order: 'attack', target: t, fire: null, post, path: fresh ? [] : [...u.path] });
      if (fresh) { u.mv = ''; u.auto = false; u.kt = undefined; u.lostT = 0; }
      if (fresh || !u.path.length) u.repath = 0;
      for (let i = 0; i < secs / DT; i++) {
        const route = u.path; this.engageMove(u, t);
        if (u.path !== route) corner(); // changed its mind: the walk turns here
        if (!u.path.length) {
          if (u.post || u.repath === 1) break; // it has looked, and stays
          u.repath = 0; continue;
        }
        goal ??= u.path[u.path.length - 1];
        // legs and torso as in a real step: it keeps its guns on t while it walks, and turns before it strides off
        u.watch = u.kind === 'mech' ? Math.atan2(t.y - u.y, t.x - u.x) : null;
        const n = u.path.length; this.walk(u);
        if (u.path.length !== n) corner();
      }
      corner();
    } finally {
      for (const k of Object.keys(u)) if (!(k in was)) delete (u as unknown as Record<string, unknown>)[k];
      Object.assign(u, was);
    }
    return { pts, goal };
  }
  // movement while attacking a unit, per the profile: close to the standoff distance, back off if rushed (max range), use cover
  engageMove(u: Unit, t: Unit) {
    const b = u.beh!, r = this.effRange(u), d = this.dist(u, t), want = this.standoff(u);
    // in assigned cover: fight from there. Only the enemy that got round its cover makes it move. When its target has been
    // out of reach for a while the order ends, and it stays put rather than give chase.
    if (u.post && this.flanker(u) !== t) {
      this.holdPost(u);
      u.lostT = this.canShoot(u, t) ? 0 : (u.lostT ?? 0) + DT;
      if (u.lostT > 3) {
        if(u.releaseOn===t.id)u.releaseOn=undefined;
        u.order = 'idle'; u.target = null; u.lostT = 0;
      }
      return;
    }
    const blind = !this.canHitFrom(u, u.x, u.y, t);
    // walking toward the target: stop as soon as it is in reach with a clear shot
    if (u.mv === 'close' && d <= want && !blind) { u.path = []; u.mv = ''; }
    if (u.mv && !u.path.length) { u.mv = ''; u.repath = 0; } // arrived: look again straight away
    if ((u.repath -= DT) > 0) return;
    u.repath = 1;
    if (r === 'hold') {
      // hold: never moves on its own; an order to attack something out of reach or out of sight still walks it in
      if (u.auto) { u.path = []; return; }
    }
    const go = (x: number, y: number, mv: 'close' | 'spot') => { const p = this.movePath(u, u.x, u.y, x, y); if (p.length) { u.path = p; u.mv = mv; return true; } return false; };
    if (u.mv === 'spot' && u.path.length && !this.kiteStale(u, want)) return; // already heading to a chosen spot
    // keep distance: whichever enemy has closed inside the range setting (not just the target), back away from it first
    const th = this.kites(u) ? this.threat(u) : null;
    if (th && this.dist(u, th) < this.kiteAt(u, want, this.dist(u, th)) && this.backOff(u, th, want)) return;
    if (blind || (d > want + 0.3 && (u.auto || t.moving || !this.missilesBear(u, t)))) {
      // approaching: duck into cover in the firing band if there is some on the way
      if (b.cover && r !== 'hold' && d <= want + 4) { const c = this.findCover(u, t, want, 5); if (c && go(c.x, c.y, 'spot')) return; }
      // else the nearest spot it can fire from; straight at the target only when there is none. (A mech with guns that
      // picked the fight itself goes straight in: it may as well bring them to bear as settle behind a wall.)
      const s = u.auto && this.guns(u).some(w => w.kind !== 'missile') ? null : this.firingSpot(u, u, t);
      // too close for its missiles: back to where they reach (all the way, not just over the line), and never onto the target
      if (this.tooClose(u, d)) { if (!s || !go(s.x, s.y, 'spot')) { u.path = []; u.mv = ''; } return; }
      if (!s || !go(s.x, s.y, 'close')) go(t.x, t.y, 'close');
      return;
    }
    // not in cover from the target, or only light cover: look close by for better (heavy beats light)
    const cl = Math.min(2, this.coverInfo(u, t.x, t.y)?.lvl ?? 0);
    if (b.cover && r !== 'hold' && cl < 2) { const c = this.findCover(u, t, want, 3, undefined, cl + 1); if (c && go(c.x, c.y, 'spot')) return; }
    u.path = []; u.mv = '';
  }
  // a back-off route that is no longer working: the enemy has closed well inside the range setting anyway
  kiteStale(u: Unit, want: number) {
    if (u.kt === undefined || this.time - u.kt < 0.6 || !this.kites(u)) return false;
    const th = this.threat(u); return !!th && this.dist(u, th) < want - 3;
  }
  // how close an enemy may get before it backs off; once it is backing off it keeps going until it is back at the full distance
  kiteAt(u: Unit, want: number, d: number) { if (d >= want) u.kt = undefined; return u.kt !== undefined ? want : want - 1; }
  // Hold overrides keep distance: a holding mech never steps back on its own
  kites(u: Unit) { return !!u.beh && u.beh.range !== 'hold' && !!normBeh(u.beh).kite; }
  // a player mech on Hold or in its assigned cover, standing on its spot (no route of its own): squadmates can't shove it off it
  anchored(u: Unit) { return u.team === 'player' && (u.beh?.range === 'hold' || this.atPost(u)) && !u.path.length && !u.jump; }
  // every enemy the squad knows about: the ones in view, plus the others where they were last seen.
  // A walker that has been out of sight a while may have moved, so its reach is padded a little.
  knownThreats(): Threat[] {
    const out: Threat[] = [];
    for (const k of this.known.values()) {
      if (!k.u.alive || k.u.kind==='radar') continue;
      const now = this.teamSees('player', k.u);
      out.push({ u: k.u, x: now ? k.u.x : k.x, y: now ? k.u.y : k.y, now, reach: k.u.maxRange + (now || k.u.speed === 0 ? 0 : Math.min(3, (this.time - k.t) * 0.25)) });
    }
    return out;
  }
  // can this enemy hit that point (with some slack)? Walkers can step round a corner, so their whole reach counts;
  // a gun emplacement only covers ground it has a line of fire to.
  covers(t: Threat, x: number, y: number, pad: number) {
    if (Math.hypot(x - t.x, y - t.y) >= t.reach + pad) return false;
    return t.u.speed > 0 || t.u.weapons.some(w => w.kind === 'missile' && !w.off) || this.los(t.x, t.y, x, y, 2, this.size(t.u));
  }
  // how exposed a point is: one for every known enemy that can reach it, more if it has a clear line of fire
  exposure(th: Threat[], x: number, y: number) {
    let e = 0;
    for (const t of th) if (this.covers(t, x, y, 1.5)) e += this.los(t.x, t.y, x, y, 2, this.size(t.u)) ? 1.6 : 1;
    return e;
  }
  // Cheapest routes outward from a mech over the tiles within R. A tile costs more to cross the more enemies cover it
  // (and a little more if nobody has scouted it), so routes bend around known fights instead of through them.
  // bar: tiles the route may not use at all.
  flood(u: Unit, R: number, th: Threat[], bar?: (x: number, y: number) => boolean) {
    const m = this.movementMap(u), S = 2 * R + 1, ox = Math.floor(u.x) - R, oy = Math.floor(u.y) - R, n = S * S;
    const cost = new Float32Array(n).fill(Infinity), came = new Int32Array(n).fill(-1), exp = new Float32Array(n).fill(-1), closed = new Uint8Array(n);
    const ex = (i: number) => exp[i] >= 0 ? exp[i] : (exp[i] = this.exposure(th, ox + (i % S) + 0.5, oy + ((i / S) | 0) + 0.5));
    const s = R * S + R, open: number[] = [s]; cost[s] = 0;
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (cost[open[i]] < cost[open[bi]]) bi = i;
      const c = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (closed[c]) continue; closed[c] = 1;
      const lx = c % S, ly = (c / S) | 0;
      for (const [dx, dy] of N8) {
        const nx = lx + dx, ny = ly + dy; if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
        const mx = ox + nx, my = oy + ny;
        if (isBlocked(m, mx, my) || (dx && dy && (isBlocked(m, mx, oy + ly) || isBlocked(m, ox + lx, my)))) continue;
        if (bar && bar(mx + 0.5, my + 0.5)) continue;
        const ni = ny * S + nx, ng = cost[c] + (dx && dy ? 1.414 : 1) * (1 + 2.5 * ex(ni) + (this.explored[my * m.w + mx] ? 0 : 0.3)) + (isHot(m, mx, my) ? FIRE_COST : 0);
        if (ng < cost[ni]) { cost[ni] = ng; came[ni] = c; open.push(ni); }
      }
    }
    // the walkable route to tile i, straightened wherever the short cut is no more exposed than the tiles it skips
    const path = (i: number) => {
      const raw: number[] = []; for (let c = i; c !== s && c !== -1; c = came[c]) raw.push(c); raw.reverse();
      const pt = (c: number) => lanePoint(m,ox + (c % S) + .5,oy + ((c / S) | 0) + .5);
      const lineOk = (ax: number, ay: number, b: { x: number; y: number }, cap: number) => {
        if (!clearLine(m, ax, ay, b.x, b.y) || crossesFire(m, ax, ay, b.x, b.y)) return false;
        const d = Math.hypot(b.x - ax, b.y - ay), k = Math.ceil(d / 0.5);
        for (let q = 1; q < k; q++) {
          const x = ax + (b.x - ax) * q / k, y = ay + (b.y - ay) * q / k, lx = Math.floor(x) - ox, ly = Math.floor(y) - oy;
          if (lx < 0 || ly < 0 || lx >= S || ly >= S || ex(ly * S + lx) > cap + 0.01 || (bar && bar(x, y))) return false;
        }
        return true;
      };
      const out: { x: number; y: number }[] = []; let ax = u.x, ay = u.y, a = 0;
      while (a < raw.length) {
        let j = raw.length - 1, cap = 0; for (let q = a; q <= j; q++) cap = Math.max(cap, ex(raw[q]));
        while (j > a && !lineOk(ax, ay, pt(raw[j]), cap)) j--;
        const p = pt(raw[j]); out.push(p); ax = p.x; ay = p.y; a = j + 1;
      }
      return out;
    };
    return { cost, S, ox, oy, s, path };
  }
  // Falling back: the cheapest walk to a tile no known enemy can hit. Cheapest counts the ground crossed on the way, so it
  // neither runs further than it must nor cuts through (or ends in) another fight it knows about. Ties lean toward spots
  // enemies can't see, scouted ground and the way home. [] = already as safe as it gets; null = nothing known to run from.
  safeRoute(u: Unit, th = this.knownThreats()) {
    if (!th.length) return null;
    const R = 16, f = this.flood(u, R, th), home = this.map.playerStart, w = this.map.w;
    let best = -1, bs = 1e9, alt = -1, am = -1e9;
    for (let i = 0; i < f.cost.length; i++) {
      if (f.cost[i] === Infinity) continue;
      const x = f.ox + (i % f.S), y = f.oy + ((i / f.S) | 0), cx = x + 0.5, cy = y + 0.5;
      let margin = 1e9, safe = true, seen = false;
      for (const e of th) {
        margin = Math.min(margin, Math.hypot(cx - e.x, cy - e.y) - (e.reach + 1.5));
        if (safe && this.covers(e, cx, cy, 1.5)) safe = false;
        if (!seen && this.enemyCanSee(e.u,{x:cx,y:cy})) seen = true;
      }
      if (isHot(this.map, x, y)) continue;
      if (margin > am) { am = margin; alt = i; }
      if (!safe) continue;
      if (this.units.some(o => { if (o === u || !o.alive || o.team !== u.team) return false; const e = o.path.length ? o.path[o.path.length - 1] : o; return Math.hypot(e.x - cx, e.y - cy) < 0.9; })) continue;
      const sc = f.cost[i] + (seen ? 3 : 0) + (this.explored[y * w + x] ? 0 : 1.5) + 0.1 * Math.hypot(cx - home.x, cy - home.y);
      if (sc < bs) { bs = sc; best = i; }
    }
    const pick = best >= 0 ? best : alt;
    return pick < 0 || pick === f.s ? [] : f.path(pick);
  }
  // nearest awake enemy the squad can see
  threat(u: Unit) {
    let best: Unit | null = null, bd = 1e9;
    for (const f of this.units) if (f.alive && f.kind!=='radar' && f.team !== u.team && f.active && this.hasContact(u,f)) { const d = this.dist(u, f); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  // Step back out to the range setting, away from an enemy that got too close. It takes the cheapest walk that restores the
  // distance (a walker gets a little extra room since it will keep coming), never dips toward that enemy on the way,
  // and weighs every other known enemy too, so it won't back out of one fight into another. Spots that keep a shot,
  // and cover if the profile asks for it, are worth a slightly longer walk.
  backOff(u: Unit, th: Unit, want: number) {
    const dNow = this.dist(u, th), all = this.knownThreats().filter(o => o.u !== th), m = this.map;
    const lo = want + (th.speed > 0 ? 1.5 : 0.2), far = (x: number, y: number) => Math.hypot(x - th.x, y - th.y);
    const f = this.flood(u, 10, all, (x, y) => far(x, y) < dNow - 0.6);
    const edge = (x: number, y: number) => x < 3 || y < 3 || x > m.w - 4 || y > m.h - 4;
    let best = -1, bs = 1e9;
    for (let i = 0; i < f.cost.length; i++) {
      if (f.cost[i] === Infinity || i === f.s) continue;
      const x = f.ox + (i % f.S), y = f.oy + ((i / f.S) | 0), cx = x + 0.5, cy = y + 0.5, dt = far(cx, cy);
      if (dt < dNow + 0.5 || isHot(m, x, y)) continue;
      if (this.units.some(o => { if (o === u || !o.alive || o.team !== u.team) return false; const e = o.path.length ? o.path[o.path.length - 1] : o; return Math.hypot(e.x - cx, e.y - cy) < 0.9; })) continue;
      // short of the wanted distance (boxed in): still better than standing still, the further the better
      let sc = f.cost[i] + (dt < lo ? 6 + 3 * (lo - dt) : 0.3 * (dt - lo)) + (edge(x, y) ? 4 : 0);
      // keep some room from the other enemies it knows of, so the next step back isn't into their guns
      for (const o of all) sc += 0.6 * Math.max(0, o.reach + 5 - Math.hypot(cx - o.x, cy - o.y));
      if (!this.canHitFrom(u, cx, cy, th) || dt > u.maxRange) sc += 3;
      else if (u.beh!.cover) sc -= Math.min(2, this.coverInfo({ x: cx, y: cy }, th.x, th.y, this.size(u))?.lvl ?? 0);
      if (sc < bs) { bs = sc; best = i; }
    }
    if (best < 0) return false;
    const p = f.path(best); if (!p.length) return false;
    u.path = p; u.mv = 'spot'; u.kt = this.time; return true;
  }
  // the best nearby tile that is in the firing band, has cover (at least minLvl, for this mech's size) between it and the
  // target, and still has a shot. Heavy cover is worth a longer walk than light.
  findCover(u: Unit, t: Unit, want: number, R: number, min?: number, minLvl = 1) {
    const r = this.effRange(u), lo = min ?? (r === 'long' ? want - 2.5 : r === 'close' ? 0.8 : Math.max(1.2, want - 3.5));
    let best: { x: number; y: number } | null = null, bs = 1e9;
    const m = walkMap(this.map,u);
    const ux = Math.floor(u.x), uy = Math.floor(u.y);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = ux + dx, y = uy + dy;
      if (isBlocked(m,x,y) || isHot(m,x,y)) continue;
      const {x:cx,y:cy}=lanePoint(m,x+.5,y+.5), dt = Math.hypot(cx - t.x, cy - t.y), walk = Math.hypot(cx - u.x, cy - u.y);
      if (walk > R + 0.5 || dt > want + 0.3 || dt < lo) continue;
      const lvl = Math.min(2, this.coverInfo({ x: cx, y: cy }, t.x, t.y, this.size(u))?.lvl ?? 0);
      if (lvl < minLvl || !this.canHitFrom(u, cx, cy, t)) continue;
      // leave a squadmate's spot to them
      if (this.units.some(o => { if (o === u || !o.alive || o.team !== u.team) return false; const e = o.path.length ? o.path[o.path.length - 1] : o; return Math.hypot(e.x - cx, e.y - cy) < 0.9; })) continue;
      const sc = walk + 0.4 * Math.abs(dt - want) - (lvl - 1) * 2;
      if (sc < bs) { bs = sc; best = { x: cx, y: cy }; }
    }
    return best;
  }

  // ---- sight, fog of war and cover ----
  // obstacle heights: 0 open, 1 low (barricades), 2 medium (walls, boulders), 3 tall (buildings). Off the map counts as tall.
  hgt(x: number, y: number) { return x < 0 || y < 0 || x >= this.map.w || y >= this.map.h ? 3 : this.map.height[y * this.map.w + x]; }
  solid(x: number, y: number) { return this.hgt(x, y) > 0; }
  // clear line between two points, ignoring the tiles at either end. block = lowest obstacle height that stops it:
  // 2 for direct fire (walls and up), 3 for sight (mechs see over walls, not over buildings).
  // For direct fire, as and bs are how tall the units at either end stand: a Medium or Heavy mech right up against a wall
  // fires over it, and can be fired at over it (a wall beside a short unit hides it, whoever is shooting).
  los(ax: number, ay: number, bx: number, by: number, block = 2, as = 0, bs = 0) {
    const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 0.25);
    const sx = Math.floor(ax), sy = Math.floor(ay), ex = Math.floor(bx), ey = Math.floor(by);
    let lastX = sx, lastY = sy;
    for (let i = 1; i < n; i++) {
      const x = Math.floor(ax + (bx - ax) * i / n), y = Math.floor(ay + (by - ay) * i / n);
      // Terrain is constant within each tile. Smoke still needs every sub-tile sample.
      if (!this.smokes.length && x === lastX && y === lastY) continue;
      lastX = x; lastY = y;
      if ((x === sx && y === sy) || (x === ex && y === ey)) continue;
      const h = this.hgt(x, y);
      if (h >= block) {
        if (h !== 2 || block !== 2) return false;
        const nearB = Math.max(Math.abs(x - ex), Math.abs(y - ey)) <= 1, nearA = Math.max(Math.abs(x - sx), Math.abs(y - sy)) <= 1;
        if (nearB ? bs < 2 : !(nearA && as >= 2)) return false;
      }
      // smoke hides anything in or behind it; a unit standing inside a cloud can still see out
      for (const sm of this.smokes) {
        const px = ax + (bx - ax) * i / n, py = ay + (by - ay) * i / n;
        if (Math.hypot(px - sm.x, py - sm.y) < sm.r && Math.hypot(ax - sm.x, ay - sm.y) > sm.r) return false;
      }
    }
    return true;
  }
  // eye level: the lowest obstacle tier that blocks this unit's view. Mechs stand tall and see over walls (only buildings block);
  // tanks and turrets sit low, so walls blind them too. Guns are the same for everyone: walls and up block direct fire.
  eye(u: Unit) { return u.kind === 'mech' ? 3 : 2; }
  sight(u: Unit) { return u.kind==='roost'?ROOST.detect:u.kind==='radar' ? 0 : u.cls === 'Light' ? 10 : u.kind === 'tank' ? 7 : 8.5; }
  // Kill objectives follow a unit internally. Never expose an unseen target
  // through an edge pin or a camera pan from the objective list.
  objectivePoint(o:Objective) {
    if(!this.shroud || o.kind!=='kill') return o;
    return this.enemies.find(e=>e.alive && e.group===o.grp && this.playerSees.has(e));
  }
  teamSees(team: Team, f: Unit) {
    return (team==='player' ? this.playerSees : this.enemySees).has(f);
  }
  // Shared visibility drives the player's sensors and ambush cooldown. A radio
  // report can steer a defender, but never satisfies its weapon's sight check.
  hasContact(u:Unit,f:Unit) {
    return this.teamSees(u.team,f) && (u.team==='player' || !!u.spotted?.includes(f.id));
  }
  canTarget(u: Unit, f: Unit, strict = false) {
    if (!this.hasContact(u,f)) return false;
    if (this.guns(u).some(w => w.kind !== 'missile') && this.lof(u, u.x, u.y, f)) return true;
    return !strict && this.guns(u).some(w => w.kind === 'missile' && this.dist(u, f) >= w.min);
  }
  // The centre of the chassis determines its tile. A shared edge covers
  // the entire quarter facing it, regardless of distance within the tile.
  // Off-map bounds block movement but cannot grant a cover bonus.
  private coverHeight(x: number,y: number) {
    return x<0 || y<0 || x>=this.map.w || y>=this.map.h ? 0 : Math.min(3,this.hgt(x,y));
  }
  coverFrom(t: { x: number; y: number }, sx: number, sy: number) {
    const x=Math.floor(t.x), y=Math.floor(t.y), dx=sx-t.x, dy=sy-t.y;
    if ((!dx && !dy) || this.solid(x,y)) return null;
    const col=x+Math.sign(dx), row=y+Math.sign(dy);
    // On the exact seam, credit the taller of the two touching edges.
    // Never sample the tile across the corner.
    const across = Math.abs(dx)>Math.abs(dy) || (Math.abs(dx)===Math.abs(dy)
      && this.coverHeight(col,y)>=this.coverHeight(x,row));
    const cx=across ? col : x, cy=across ? y : row;
    return this.coverHeight(cx,cy) ? {x:cx,y:cy} : null;
  }
  // how tall a unit stands against cover: 1 Light mechs, tanks and turrets; 2 Medium; 3 Heavy
  size(u: { kind?: Kind; cls?: string }) { return unitSize(u); }
  // direct-fire line from u standing at (x, y) to t, counting both units' heights for walls they stand against
  lof(u: Unit, x: number, y: number, t: Unit) { return this.los(x, y, t.x, t.y, 2, this.size(u), this.size(t)); }
  // the cover t has against a shot from (sx, sy): the obstacle beside it on that side, and which of its parts it hides
  coverInfo(t: { x: number; y: number; kind?: Kind; cls?: string }, sx: number, sy: number, size = this.size(t)): CoverInfo | null {
    const c = this.coverFrom(t, sx, sy); if (!c) return null;
    const h = Math.min(3, this.hgt(c.x, c.y)), parts = COVER_PARTS[h][size];
    return { x: c.x, y: c.y, h, parts, lvl: coverLvl(parts) };
  }
  // Four quarters in bearing order, east first. Shared by AI and the guide.
  sides(tx: number, ty: number, size: number): CoverLvl[] {
    return COVER_SIDES.map(([dx,dy]) => {
      const h=this.coverHeight(tx+dx,ty+dy);
      return h ? coverLvl(COVER_PARTS[h][size]) : 0;
    });
  }
  // the cover a unit has right now against the enemy that matters most: the one that just hit it, else the one it is
  // fighting, else the nearest awake one in reach. flank: that enemy has a clear shot although it has cover on another side.
  coverState(u: Unit): { lvl: CoverLvl; flank: boolean } | null {
    const ok = (f: Unit | null | undefined) => !!f && f.alive && f.kind!=='radar' && f.team !== u.team && f.active && this.dist(u, f) < 14;
    let foe: Unit | null = null;
    if (u.hitBy && this.time - (u.hitT ?? -99) < 4) { const f = this.units.find(o => o.id === u.hitBy); if (ok(f)) foe = f!; }
    if (!foe && ok(u.target)) foe = u.target;
    if (!foe) { let nd = 12; for (const f of this.units) if (ok(f)) { const d = this.dist(u, f); if (d < nd) { nd = d; foe = f; } } }
    if (!foe) return null;
    const lvl = this.coverInfo(u, foe.x, foe.y)?.lvl ?? 0;
    if (lvl > 0) return { lvl, flank: false };
    return this.sides(Math.floor(u.x), Math.floor(u.y), this.size(u)).some(l => l > 0) ? { lvl: 0, flank: true } : null;
  }
  // where a hit lands: torso 25%, each arm 20%, each leg 17.5%
  rollLoc(roll=this.random()): Loc {
    const order: Loc[] = ['t', 'la', 'ra', 'll', 'rl'];
    let acc = 0; for (let i = 0; i < 5; i++) { acc += HIT_ODDS[i]; if (roll < acc) return order[i]; }
    return 't';
  }
  // Only the torso's current bearing matters. The close sensor still respects terrain.
  sensorArc(u:Unit,x:number,y:number) {
    const dx=x-u.x, dy=y-u.y;
    return u.kind!=='mech' || dx*dx+dy*dy<=CLOSE_SENSOR*CLOSE_SENSOR || dx*Math.cos(u.torso)+dy*Math.sin(u.torso)>=-1e-8;
  }
  observes(u:Unit,p:{x:number;y:number}) {
    return u.alive && !u.rise && u.kind!=='radar' && this.dist(u,p)<=this.sight(u) && this.sensorArc(u,p.x,p.y) && this.los(u.x,u.y,p.x,p.y,this.eye(u));
  }
  remembered(u:Unit) { return !!u.contact && this.time-u.contact.time < CONTACT_MEMORY-1e-8; }
  unseen(u:Unit) {
    return !this.teamSees(u.team==='player'?'enemy':'player',u) && !this.remembered(u);
  }
  private markContact(u:Unit) {
    (u.team==='player' ? this.enemySees : this.playerSees).add(u);
    u.contact={x:u.x,y:u.y,time:this.time};
  }
  canAmbush(u:Unit,t:Unit) {
    return u.alive && t.alive && t.team!==u.team && this.hasContact(u,t)
      && this.fromRear(t,u.x,u.y) && this.unseen(u)
      && !this.units.some(o=>o.team!==u.team && o.alive && !o.rise && this.observes(o,u));
  }
  // A first shot, even a miss, reveals its origin. Staggered barrels may finish
  // that one salvo on the same target. Reloading a barrel never extends it.
  private discharge(u:Unit,w:Weapon,t:Unit|null) {
    const barrel=u.weapons.indexOf(w);
    const first=!!t && w.kind!=='missile' && this.canAmbush(u,t);
    if (first) {
      // A charging weapon only creates an opening when it actually fires.
      this.onOpening?.(u,t!);
      u.volley={target:t!.id,until:this.time+.3,weapons:[]};
    }
    const v=u.volley;
    const ambush=!!v && t?.id===v.target && w.kind!=='missile' && this.time<=v.until+1e-8 && !v.weapons.includes(barrel);
    if (ambush) v!.weapons.push(barrel);
    u.flashUntil=this.time+1;
    if (u.team==='player') {
      // Enemies who can see the muzzle flash can react on this very tick.
      for (const e of this.enemies) if (this.seesFlash(e,u)) this.spot(e,u);
      gunshot(this,u);
      // A blind shot still spends surprise without granting a live location.
      u.contact={x:u.x,y:u.y,time:this.time};
    } else this.markContact(u);
    return ambush;
  }
  pressureFrom(u:Unit,id:number) {
    let sum=0;
    for (const hit of u.pressure ?? []) {
      if (hit.attacker!==id) continue;
      const age=this.time-hit.at;
      if (age<THREAT.seconds-1e-8) sum+=hit.amount*(1-age/THREAT.seconds);
    }
    return Math.min(this.pressureCap,sum/THREAT.damage);
  }
  pressure(u:Unit,f:Unit) { return this.pressureFrom(u,f.id); }
  targetScore(u:Unit,f:Unit) {
    return THREAT.distance*this.dist(u,f)+THREAT.armor*f.hp/f.maxHp
      -(f===u.target?THREAT.current:0)-this.pressure(u,f);
  }
  // Shared by real enemy spotting and the visible-observers-only plan preview.
  enemyCanSee(e: Unit, p: {x:number;y:number}) {
    return this.observes(e,p);
  }
  private seesFlash(observer:Unit,shooter:Unit) {
    return (shooter.flashUntil??-1)>this.time && observer.alive && !observer.rise && observer.kind!=='radar' &&
      this.dist(observer,shooter)<=this.sight(observer) && this.los(observer.x,observer.y,shooter.x,shooter.y,this.eye(observer));
  }
  private spot(e:Unit,p:Unit) {
    this.enemySees.add(p);
    const ids=e.spotted??=[];
    if (!ids.includes(p.id)) ids.push(p.id);
  }
  updateVision(tiles=true) {
    const { w, h } = this.map, vis = this.vis;
    // Revealing the terrain never grants a target lock through walls or behind a mech.
    if (tiles) vis.fill(this.map.reveal ? 1 : 0);
    if (tiles && this.map.reveal) this.explored.fill(1);
    const players=this.player, enemies=this.enemies;
    // Light the hatch as the doors open, then extend the regular sensor arc
    // with the lift. Keep contacts and targeting on the active squad below.
    if (tiles && !this.map.reveal) for (const u of this.units) {
      if (!u.alive || u.team !== 'player') continue;
      const range = this.sight(u);
      const r = u.rise ? CLOSE_SENSOR + (range - CLOSE_SENSOR) * liftHeight(u.rise) : range;
      const x0 = Math.max(0, Math.floor(u.x - r)), x1 = Math.min(w - 1, Math.floor(u.x + r));
      const y0 = Math.max(0, Math.floor(u.y - r)), y1 = Math.min(h - 1, Math.floor(u.y + r));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (vis[y * w + x] || Math.hypot(x + 0.5 - u.x, y + 0.5 - u.y) > r) continue;
        if (!this.sensorArc(u,x+.5,y+.5)) continue;
        if (this.los(u.x, u.y, x + 0.5, y + 0.5, this.eye(u))) { vis[y * w + x] = 1; this.explored[y * w + x] = 1; }
      }
    }
    this.enemySees.clear(); this.playerSees.clear();
    for (const e of enemies) {
      if (e.spotted) e.spotted.length=0;
      if (!e.alive) continue;
      for (const p of players) if (p.alive) {
        if (this.observes(p,e) || this.seesFlash(p,e)) {
          this.playerSees.add(e);
          // Keep the contacted tile in sync between terrain refreshes.
          const i=Math.floor(e.y)*w+Math.floor(e.x);
          vis[i]=this.explored[i]=1;
        }
        if (this.observes(e,p) || this.seesFlash(e,p)) this.spot(e,p);
      }
    }
    for (const u of this.units) {
      if (!u.alive || u.rise) continue;
      const seen=this.teamSees(u.team==='player'?'enemy':'player',u);
      if (seen) this.markContact(u);
      else if (!this.remembered(u)) u.contact=undefined;
    }
    // remember where enemies were seen; forget a remembered spot once the squad can see it is empty
    for (const e of enemies) {
      if (!e.alive) { this.known.delete(e.id); continue; }
      const k = this.known.get(e.id);
      if (e.x >= 0 && e.y >= 0 && this.teamSees('player',e)) this.known.set(e.id, { u: e, x: e.x, y: e.y, t: this.time });
      // Scouted emplacements stay on the route hazard map. This gives no live sight or firing lock.
      else if (e.kind!=='turret' && !this.remembered(e)) this.known.delete(e.id);
      else if (k && e.speed > 0 && vis[Math.floor(k.y) * w + Math.floor(k.x)]) this.known.delete(e.id);
    }
    if(this.shroud) {
      updateReports(this,players,enemies);
      if(tiles) observeBuildings(this);
    }
    this.visVersion++;
  }
  private onAdjacentPad(idle: Unit, mover: Unit) {
    if (idle.team !== 'player' || idle.order !== 'idle' || idle.path.length || !this.routed(mover)) return false;
    const gap = this.dist(idle, mover.dest!);
    return gap >= spacing(idle,mover) - 1e-6 && gap < 1.5;
  }
  // gently push overlapping walkers apart so a squad doesn't stack on one tile
  separate() {
    const ms = this.units.filter(u => u.alive && u.speed > 0 && !u.jump && !u.rise);
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
      const a = ms[i], b = ms[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, min = spacing(a,b);
      if (a.team !== b.team || d >= min) continue;
      const k = (min - d) * 0.25 / d;
      const free = (x: number, y: number) => !this.map.blocked[Math.floor(y) * this.map.w + Math.floor(x)];
      // Keep a settled mech on its pad while a squadmate walks onto an
      // adjacent pad. Pushing it across that destination triggers a replan.
      const ha = !!a.overloadUntil || this.anchored(a) || this.onAdjacentPad(a, b);
      const hb = !!b.overloadUntil || this.anchored(b) || this.onAdjacentPad(b, a);
      const ka = ha && !hb ? 0 : hb && !ha ? 2 * k : k, kb = hb && !ha ? 0 : ha && !hb ? 2 * k : k;
      if (!a.overloadUntil && ka && free(a.x - dx * ka, a.y - dy * ka) && this.stepClear(a,a.x-dx*ka,a.y-dy*ka)) { a.x -= dx * ka; a.y -= dy * ka; }
      if (!b.overloadUntil && kb && free(b.x + dx * kb, b.y + dy * kb) && this.stepClear(b,b.x+dx*kb,b.y+dy*kb)) { b.x += dx * kb; b.y += dy * kb; }
      // a mech walking into one that holds its spot slides round it, on the side it is already leaning to, rather than jam against it
      if (ha !== hb) {
        const m = ha ? b : a, o = ha ? a : b, g = m.path[0]; if (!g) continue;
        // the corner it was making for is taken: go on to the next point as soon as there is a clear way to it
        if (m.path.length > 1 && this.dist(g, o) < min && clearLine(walkMap(this.map,m), m.x, m.y, m.path[1].x, m.path[1].y)) { m.path.shift(); if (m.wps?.[0] === g) m.wps.shift(); continue; }
        const gx = g.x - m.x, gy = g.y - m.y, gl = Math.hypot(gx, gy) || 1, nx = -gy / gl, ny = gx / gl;
        if ((o.x - m.x) * gx + (o.y - m.y) * gy <= 0) continue; // already past it
        const side = (m.x - o.x) * nx + (m.y - o.y) * ny < 0 ? -0.06 : 0.06;
        for (const q of [side, -side]) if (free(m.x + nx * q, m.y + ny * q) && this.stepClear(m,m.x+nx*q,m.y+ny*q)) { m.x += nx * q; m.y += ny * q; break; }
      }
    }
  }
  private walkSpeed(u: Unit) {
    const legs = u.parts ? (u.parts.ll.hp > 0 ? 0.5 : 0) + (u.parts.rl.hp > 0 ? 0.5 : 0) : 1;
    return (u.pace ? Math.min(u.speed, u.pace) : u.speed) * (0.35 + 0.65 * legs);
  }

  // Read the route without setting watch: a travel heading must never make the legs backpedal.
  private travelHeading(u: Unit) {
    const [wp, next] = u.path;
    if (!wp && u.awareness?.state==='unaware' && !u.patrol.length && !u.fixedRoute && !u.approach)
      return u.awareness.post.facing;
    if (!wp || u.held) return u.face;
    const dx = wp.x - u.x, dy = wp.y - u.y, d = Math.hypot(dx, dy);
    const heading = d < .08 ? u.face : Math.atan2(dy, dx);
    if (!next || Math.abs(angDiff(u.face, heading)) > .35) return heading;
    // Ease into a bend over the last fifth of a second, independent of stride phase.
    const lead = this.walkSpeed(u) * .2;
    if (d >= lead) return heading;
    const bend = angDiff(heading, Math.atan2(next.y - wp.y, next.x - wp.x));
    // For a reversal, wait for the legs to choose their side of the turn.
    if (Math.abs(bend) > Math.PI * .85) return heading;
    const t = 1 - d / lead;
    return heading + bend * t*t*(3 - 2*t);
  }

  private turnTorso(u: Unit, want: number) {
    const mx = u.torsoTurn * DT;
    // Full rotation on every chassis. Measure from the current world bearing, even across the rear.
    u.torso += Math.max(-mx, Math.min(mx, angDiff(u.torso, want)));
  }

  walk(u: Unit) {
    const wp = u.path[0];
    const dx = wp.x - u.x, dy = wp.y - u.y, d = Math.hypot(dx, dy);
    // the end of the route is close enough once a squadmate standing beside it is what keeps the mech off it
    const there = d < 0.25 && u.path.length === 1 && this.units.some(o => o !== u && o.alive && o.team === u.team && this.parked(o) && this.dist(o, u) < spacing(u,o) + 0.02);
    // A walk aimed just inside cover must cross the tile boundary before
    // the arrival tolerance can finish it. A squadmate can still block it.
    const arrived = d < 0.08 && (u.path.length > 1 ||
      (Math.floor(wp.x)===Math.floor(u.x) && Math.floor(wp.y)===Math.floor(u.y)));
    if (arrived || there) { const r = u.path.shift(); if (r && u.wps?.length && u.wps[0] === r) u.wps.shift(); if (!u.path.length) { u.wps = []; if (!u.loop?.length && (u.order === 'move' || u.order === 'attackmove')) this.settle(u); } return; }
    // Look ahead for moving enemies. A turning tank follows its hull, so
    // check terrain on the actual stride in stepWalk, not this projection.
    if (d > .1 && !this.clearOfFoes(u, u.x+dx*Math.min(1,.65/d), u.y+dy*Math.min(1,.65/d))) {
      this.reroute(u);
      return;
    }
    const want = Math.atan2(dy, dx), mx = u.turn * DT;
    const spd = this.walkSpeed(u);
    if (u.kind === 'mech') {
      const { delta, backward } = legTurn(u.face, want, u.watch, u.walkBack);
      u.walkBack = backward;
      const tracking = u.watch != null || backward;
      u.face += Math.max(-mx, Math.min(mx, delta));
      const off = Math.max(0, Math.abs(delta) - mx);
      if (tracking ? off > LEG_SLACK : Math.abs(delta) >= .9) return;
      const pace = tracking ? (backward ? .8 : 1) * (1 - .3 * off / LEG_SLACK) : Math.cos(delta) ** 3;
      const step = Math.min(d, spd * DT * pace);
      // Follow the route even on the first stride. Stepping along the unfinished
      // pivot moves a nearby waypoint sideways and forces a second correction.
      this.stepWalk(u, u.x + dx/d*step, u.y + dy/d*step, step);
      return;
    }
    const diff = angDiff(u.face, want);
    u.face += Math.max(-mx, Math.min(mx, diff));
    // Vehicles steer along the hull heading.
    const k = Math.max(0, Math.cos(diff)) ** 3;
    if (Math.abs(diff) < 0.9) {
      const step = Math.min(d, spd * DT * k);
      // keep exact track when nearly aligned so vehicles don't wobble off the path
      const x = Math.abs(diff) < .05 ? wp.x-dx/d*(d-step) : u.x+Math.cos(u.face)*step;
      const y = Math.abs(diff) < .05 ? wp.y-dy/d*(d-step) : u.y+Math.sin(u.face)*step;
      this.stepWalk(u,x,y,step);
    }
  }

  enemyAI(u: Unit, foes: Unit[]) {
    const near = foes.reduce<Unit | null>((b, f) => (!b || this.dist(u, f) < this.dist(u, b) ? f : b), null);
    const searching=searchSalvo(this,u,foes);
    if (searching && !u.approach) return;
    const t=searching ? u.target : near && this.lockTarget(u,foes,near);
    if (!searching) {
      if (t) engageContact(this,u,foes,t);
      else investigate(this,u);
    }

    // Authored vehicle routes take priority over movement, never over visibility.
    if (u.active && u.kind==='tank' && u.approach) {
      if (this.dist(u,u.approach) < .15) { u.path = []; u.order = 'idle'; }
      else if (!u.path.length || (u.repath -= DT) <= 0) {
        u.path = this.movePath(u,u.x,u.y,u.approach.x,u.approach.y);
        u.repath = 1.5; u.order = 'move';
      }
    }
    if (u.fixedRoute || u.approach) {
      if (t) { u.target=t; this.engage(u,t); }
      return;
    }
    if (!near || !t) {
      if (!onDuty(u)) return;
      if (u.patrol.length && !u.path.length) {
        const wp = u.patrol[u.patrolI++ % u.patrol.length];
        u.path = this.movePath(u, u.x, u.y, wp.x + (u.id % 2) * 0.8, wp.y + (u.id % 2) * 0.8);
        u.order = 'move';
      }
      // Dormant patrols do not enter the common combat movement loop.
      if (!u.active) {
        u.moving=false;
        if (u.path.length) this.walk(u);
        const post=u.awareness?.post;
        if (post && !u.patrol.length && !u.path.length) {
          u.face+=Math.max(-u.turn*DT,Math.min(u.turn*DT,angDiff(u.face,post.facing)));
          this.turnTorso(u,post.facing);
        } else this.turnTorso(u,this.travelHeading(u));
      }
      return;
    }
    if (u.kind === 'mech') { this.lanceAI(u,t,near); return; }
    if (this.map.lockOn) { if (u.target !== t) this.orderAttack(u, t); return; }
    if (u.target!==t) { u.target=t; this.engage(u,t); }
    if (u.kind === 'tank' && u.speed>0) {
      if (u.flee && u.path === u.flee && u.path.length) return; // driving out of a fire
      if (this.dist(u,t) > 5 || (u.hunts && !this.lof(u, u.x, u.y, t))) { if ((u.repath -= DT) <= 0) { u.path = this.movePath(u, u.x, u.y, t.x, t.y); u.repath = 1.5; u.order = 'move'; } }
      else { u.path = []; u.order = 'idle'; }
    }
  }

  // Enemy mechs pursue the selected contact and pull back once when badly hurt.
  lanceAI(u: Unit, pick: Unit, near: Unit) {
    // A disarmed training target must not chase a missile-only squad forever
    // inside its minimum range. It still has to be destroyed to clear the wave.
    if (this.map.rangeWaves && u.weapons.every(w => w.off)) {
      if (u.order !== 'idle' || u.path.length) this.orderStop(u);
      u.lock = undefined;
      return;
    }
    if (u.retreatT > 0) { u.retreatT -= DT; return; }
    if (!u.retreated && u.hp / u.maxHp < 0.3) {
      u.retreated = true; u.retreatT = 5;
      const ax = u.x - near.x, ay = u.y - near.y, k = 6 / (Math.hypot(ax, ay) || 1);
      u.target = null; u.path = this.movePath(u, u.x, u.y, u.x + ax * k, u.y + ay * k); u.order = 'move';
      return;
    }
    if (u.target!==pick) this.orderAttack(u,pick);
  }
  // Only contacts are eligible. A recent attacker can pull a lock even when
  // the current target is still in range. Fall back to the nearest contact.
  lockTarget(u: Unit, foes: Unit[], near: Unit): Unit {
    let pick:Unit|undefined;
    for (const f of foes) if (this.hasContact(u,f) && this.dist(u,f)<u.maxRange+3 &&
      (!pick || this.targetScore(u,f)<this.targetScore(u,pick))) pick=f;
    pick ??= near;
    u.lock=pick.id;
    return pick;
  }
  fire(u: Unit, w: Weapon, txx: number, tyy: number, unit: Unit | null) {
    const ambush=this.discharge(u,w,unit);
    this.events.push({ e: 'fire', u, w, target: unit });
    const t = { x: txx, y: tyy };
    const d = this.dist(u, t);
    const assisted = unit && unit.team!==u.team && linked(this.units,u);
    // Only a player's deliberate surface order can tag a shot. A unit
    // target, an ordinary coordinate or an accidental collision never can.
    const lock=!unit && u.team==='player' && u.order==='attack' && u.fire?.surface;
    if (w.kind === 'energy') {
      if (lock) {
        const surface=this.facades?.shot(lock,w.kind,u.id);
        if (!surface) return;
        this.events.push({e:'beam',surface,particle:w.itemId===PC14.id,armor:false,x1:u.x,y1:u.y,x2:t.x,y2:t.y,hit:true,team:u.team});
        this.shots[u.team]++;
        this.facades!.impact(surface,w.kind);
        return;
      }
      // A hit on a part the cover hides still strikes the cover.
      const cov = unit ? this.coverInfo(unit, u.x, u.y) : null;
      const roll=this.random(), loc = this.rollLoc(roll), blocked = !!cov && cov.parts.includes(loc);
      const particle=w.itemId===PC14.id;
      const hit = (particle || this.random() < (assisted ? RELAY.beamHit : .9)) && !blocked;
      let ex = hit ? t.x : t.x + (this.random() - 0.5) * 1.6, ey = hit ? t.y : t.y + (this.random() - 0.5) * 1.6;
      if (blocked) { ex = cov!.x + 0.5; ey = cov!.y + 0.5; }
      const shield = hit && unit && firstInterceptor(this.units,u.team,unit,u.x,u.y,ex,ey,shotHeight(loc,roll));
      if (shield) { ex=shield.x; ey=shield.y; }
      this.events.push({ e: 'beam', particle, armor: hit && !!unit, x1: u.x, y1: u.y, x2: ex, y2: ey, hit, team: u.team });
      this.shots[u.team]++; if (hit && unit) this.hits[u.team]++;
      if (assisted) { this.radarFire.shots++; if(hit)this.radarFire.hits++; }
      if (hit && unit) {
        const victim=shield ? shield.unit : unit;
        this.hurt(victim, w.dmg, u.x, u.y, u.team, loc, u, !shield && ambush, w.itemId);
        if(shield)this.events.push({e:'screened',u:victim,protectedId:unit.id});
        this.struck(victim, u);
        if (particle && victim.alive && victim.kind==='mech' && !this.result) {
          victim.overloadUntil=this.tick+PC14.overload*TICK;
          victim.moving=false;
          for (const gun of victim.weapons) gun.charge=undefined;
        }
      }
      else this.hitBuilding(ex, ey, w.dmg, u.team);
      return;
    }
    // At most one wandering rocket per salvo. Preserve the normal spread for
    // every other rocket and don't touch the direct-fire random sequence.
    const wander = !lock && w.kind === 'missile' && this.random() < 0.34
      ? Math.floor(this.random() * w.shots) : -1;
    // Allow a few midrange misses outside the .7 splash radius. Preserve the
    // tighter grouping at the outer ring and the independent Sidewinder roll.
    let spread = .55 * (d / w.range);
    if (w.kind === 'missile') {
      const t = Math.max(0, Math.min(1, (d - w.min) / Math.max(.01, w.range - w.min)));
      spread = 1.2 - .48 * t ** 2.5;
    }
    if (assisted) spread *= RELAY.spread;
    const speed = w.kind === 'missile' ? 7 : w.painter ? H1E.speed : 15;
    for (let i = 0; i < w.shots; i++) {
      const delay = i * .12;
      const surface=lock ? this.facades?.shot(lock,w.kind,u.id) : undefined;
      if (lock && !surface) break;
      let tx = surface ? t.x : t.x + (this.random() - 0.5) * spread;
      let ty = surface ? t.y : t.y + (this.random() - 0.5) * spread;
      let sidewinder: Proj['sidewinder'];
      if (i === wander) {
        sidewinder = this.random() < 0.65 ? 'corkscrew' : 'swerve';
        const radius = 1.05 + this.random() * 0.7, angle = this.random() * Math.PI * 2;
        // Aim for a genuine off-target impact, including when firing toward map edges.
        // Rotate the outlier around the target until its destination is on the map.
        for (let j = 0; j < 8; j++) {
          const a = angle + j * Math.PI / 4;
          const x = t.x + Math.cos(a) * radius, y = t.y + Math.sin(a) * radius;
          if (x >= 0 && y >= 0 && x < this.map.w && y < this.map.h) {
            tx = x; ty = y; break;
          }
        }
      }
      // each shell is headed for one part of the target; one headed for a part the cover hides smacks into the cover
      let loc: Loc | undefined, heightRoll:number|undefined;
      if (unit && w.kind !== 'missile') {
        const cov = this.coverInfo(unit, u.x, u.y), roll=this.random();
        loc=this.rollLoc(roll); heightRoll=shotHeight(loc,roll);
        const blocked = !!cov && cov.parts.includes(loc);
        if (u.team === 'enemy' && unit.team === 'player') { this.cov.shots++; if (blocked) this.cov.blocked++; }
        if (blocked) { tx = cov!.x + 0.5; ty = cov!.y + 0.5; loc = undefined; }
      }
      // Leave cover impacts and intentional Sidewinder misses untouched.
      if (assisted && !sidewinder && (loc || w.kind==='missile')) {
        const lead=leadOffset(unit,d/speed+delay,w.kind==='missile');
        tx=Math.max(0,Math.min(this.map.w-.001,tx+lead.x));
        ty=Math.max(0,Math.min(this.map.h-.001,ty+lead.y));
      }
      this.projs.push({
        ...(surface ? { surface } : {}),
        ...(w.painter ? { heavyCannon:true } : {}),
        weaponId: this.battle && u.team === 'player' ? w.itemId : undefined,
        id: this.nid++, kind: w.kind, team: u.team, x: u.x, y: u.y, px: u.x, py: u.y, z: 0, pz: 0,
        sx: u.x, sy: u.y, tx, ty, t: 0, dur: Math.hypot(tx - u.x, ty - u.y) / speed * (sidewinder ? 1.16 : 1), delay,
        ambush, dmg: w.dmg, splash: w.kind === 'missile' ? 0.7 : 0.5, arc: w.kind === 'missile' ? 1.4 + this.random() * 0.6 : 0, done: false, src: u.id,
        tgt: loc ? unit!.id : undefined, loc, heightRoll,
        threat: unit?.team==='player' && u.team==='enemy' && (loc || w.kind==='missile')
          ? {id:unit.id,x:unit.x,y:unit.y} : undefined,
        sidewinder, assisted:assisted || undefined,
        ...(sidewinder ? { aimX: t.x, aimY: t.y } : {}),
        sourceArm: w.kind === 'ballistic' ? (w.loc === 'ra' ? 1 : 0) : undefined,
      });
    }
  }

  moveProj(p: Proj) {
    if (p.delay > 0) { p.delay -= DT; return; }
    if (p.t === 0) this.events.push({ e: 'launch', projectile: p });
    const x0=p.x, y0=p.y;
    p.t += DT;
    const k = Math.min(1, p.t / p.dur);
    p.x = p.sx + (p.tx - p.sx) * k; p.y = p.sy + (p.ty - p.sy) * k; p.z = 4 * p.arc * k * (1 - k);
    // Resolve the first interposing hull before the endpoint splash loop.
    // Keep the original aim on the fire event, but credit exactly one actual victim.
    if (p.kind==='ballistic' && p.tgt!=null) {
      const intended=this.units.find(o=>o.id===p.tgt);
      const shield=intended && firstInterceptor(this.units,p.team,intended,x0,y0,p.x,p.y,p.heightRoll??.90,true);
      if (shield) {
        const target=shield.unit, source=this.units.find(o=>o.id===p.src);
        p.done=true; p.x=p.tx=shield.x; p.y=p.ty=shield.y;
        this.hurt(target,p.dmg,p.sx,p.sy,p.team,p.loc,source,false,p.weaponId);
        this.events.push({e:'screened',u:target,protectedId:p.tgt});
        if (source) this.struck(target,source);
        this.shots[p.team]++; this.hits[p.team]++;
        if (p.assisted) { this.radarFire.shots++; this.radarFire.hits++; }
        this.events.push({e:'impact',x:p.x,y:p.y,hit:true,kind:p.kind,projectile:p,target,obstacleHeight:0});
        return;
      }
    }
    if (k < 1) return;
    p.done = true;
    if (p.surface) {
      // A wall hit cannot also detonate on a unit under the projected point.
      this.shots[p.team]++;
      this.facades?.impact(p.surface,p.kind);
      this.events.push({e:'impact',x:p.x,y:p.y,hit:true,kind:p.kind,projectile:p,obstacleHeight:0});
      return;
    }
    let hit = false, struckUnit = false, target: Unit | undefined;
    for (const u of this.units) {
      if (!u.alive || u.rise || u.team === p.team) continue;
      // The swept test already resolved every intervening mech. Do not let a
      // near miss get a second chance through the endpoint's splash radius.
      if (p.kind==='ballistic' && p.tgt!=null && u.kind==='mech' && u.id!==p.tgt) continue;
      if (Math.hypot(u.x - p.x, u.y - p.y) <= p.splash) {
        // missiles drop in from above: a unit hugging a wall or building on that side takes less
        const dmg = p.kind === 'missile' && (this.coverInfo(u, p.sx, p.sy)?.h ?? 0) >= 2 ? p.dmg * (1 - MISSILE_COVER) : p.dmg;
        const s = p.src != null ? this.units.find(o => o.id === p.src) : undefined; this.hurt(u, dmg, p.sx, p.sy, p.team, u.id === p.tgt ? p.loc : undefined, s, p.ambush && u.id===p.tgt, p.weaponId, p.kind==='missile'); if (s) this.struck(u, s); hit = true; struckUnit = true; target = u; if (p.kind !== 'missile') break; }
    }
    this.shots[p.team]++; if (struckUnit) this.hits[p.team]++;
    if (p.assisted) { this.radarFire.shots++; if(struckUnit)this.radarFire.hits++; }
    const ix = Math.floor(p.x), iy = Math.floor(p.y);
    const obstacleHeight = ix >= 0 && iy >= 0 && ix < this.map.w && iy < this.map.h ? this.map.height[iy * this.map.w + ix] : 0;
    if (this.hitBuilding(p.x, p.y, p.dmg, p.team)) hit = true;
    if (p.kind === 'missile') this.markBlast(p.x, p.y);
    this.events.push({ e: 'impact', x: p.x, y: p.y, hit, kind: p.kind, projectile: p, target, obstacleHeight });
    avoided(this,p,hit,obstacleHeight);
  }

  // A tight salvo digs into a shared crater. Keep the most recent sites
  // so a long firefight cannot grow the save or the sprite pool forever.
  private markBlast(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.map.w || y >= this.map.h) return;
    let nearest = -1, distance = 0.46 ** 2;
    for (let i = 0; i < this.scars.length; i++) {
      const m = this.scars[i], d = (x - m.x) ** 2 + (y - m.y) ** 2;
      if (d < distance) { nearest = i; distance = d; }
    }
    if (nearest >= 0) {
      const [mark] = this.scars.splice(nearest, 1);
      mark.hits = Math.min(4, mark.hits + 1);
      this.scars.push(mark);
    } else {
      if (this.scars.length >= 128) this.scars.shift();
      this.scars.push({ x, y, hits: 1 });
    }
  }

  // anything that lands on a building's tile chips at it; at zero it collapses into walkable rubble
  hitBuilding(x: number, y: number, dmg: number, from: Team) {
    const b = this.buildingAt(Math.floor(x), Math.floor(y));
    if (!b) return false;
    b.hp -= dmg;
    if(this.shroud && footprint(this,b)===2)
      this.observedHP[this.map.buildings.indexOf(b)]=Math.max(0,b.hp);
    if (b.hp <= 0) {
      b.hp = 0; b.alive = false;
      for (let yy = b.y; yy < b.y + b.d; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) { this.map.blocked[yy * this.map.w + xx] = 0; this.map.height[yy * this.map.w + xx] = 0; }
      this.events.push({ e: 'collapse', b });
      if (b.kind === 'fuel') { this.explode(b.x + 0.5, b.y + 0.5, 2.3, 45, from); this.spill(b.x + 0.5, b.y + 0.5, from); }
    } else this.events.push({ e: 'bhit', b });
    return true;
  }

  // is a shot from (sx, sy) coming at this mech from behind?
  // (mechs, and tanks on lock-on maps: behind is always away from where its guns point. Turrets are armored all round)
  hasRear(u: Unit) { return u.kind === 'mech' || (u.kind === 'tank' && !!this.map.lockOn); }
  fromRear(u: Unit, sx: number, sy: number) { return this.hasRear(u) && Math.abs(angDiff(u.torso, Math.atan2(sy - u.y, sx - u.x))) > REAR_ARC; }
  // the damage ratio: what the squad deals to the enemy (weapons, jump landings, fuel tanks it sets off), and everything
  // the squad loses, whoever caused it (its own fuel blasts included)
  tally(u: Unit, n: number, from: Team, src: Unit | undefined, how: HitHow, weaponId?: string) {
    if (!u.alive || this.result) return;
    if (u.guard) n = Math.min(n, Math.max(0, u.hp - u.guard * u.maxHp));
    if (u.team === 'player') { n = Math.min(n, u.hp); this.taken += n; }
    else if (from === 'player') this.dealt += n;
    else return;
    if (n > 0) this.note(u, n, from, src, how, weaponId);
  }
  // one line per second for each attacker, target and way of being hit, so the record stays small in a saved mission
  private note(u: Unit, n: number, from: Team, src: Unit | undefined, how: HitHow, weaponId?: string) {
    const s = Math.floor(this.time), who = (o: Unit): Actor => ({ name: o.name, kind: o.kind, team: o.team, cls: o.cls });
    const by: Actor = how==='gunship'?{name:'H3 Hummingbird',team:'enemy',kind:'air',cls:''}:how==='air' ? {name:'D7 Switch',team:'enemy',kind:'air',cls:''} : src ? who(src) : { name: how === 'fire' ? 'Fuel fire' : how === 'blast' ? 'Fuel blast' : from === 'player' ? 'Your squad' : 'Enemy', kind: 'fuel', team: from, cls: '' };
    if (this.battle) recordHit(this.battle, this.time, u, n, src, by.name, how, weaponId);
    for (let i = this.log.length - 1; i >= 0 && this.log[i].s === s; i--) {
      const h = this.log[i];
      if (h.how === how && h.by.name === by.name && h.by.team === by.team && h.to.name === u.name && h.to.team === u.team) { h.n += n; return; }
    }
    this.log.push({ s, by, to: who(u), how, n });
  }
  // a weapon hit: extra damage from behind, and a tally of what the squad deals
  hurt(u: Unit, n: number, sx: number, sy: number, from: Team, loc?: Loc, src?: Unit, ambush=false, weaponId?: string, missile=false) {
    if (!u.alive || this.result) return;
    const rear = ambush || this.fromRear(u, sx, sy);
    if (rear) { n *= ambush ? AMBUSH : REAR; this.events.push({ e: 'rear', u, n, src, ambush }); }
    const before=u.hp;
    this.tally(u, n, from, src, rear ? 'behind' : this.coverInfo(u, sx, sy)?.lvl ? 'cover' : 'open', weaponId); if (rear && from === 'player' && u.team === 'enemy') this.rearDealt += n;
    this.onHurt?.(u, n, sx, sy, from);
    this.damage(u, n, loc, from==='player' ? {x:sx,y:sy} : undefined);
    if (src && src.team!==u.team && before>u.hp) {
      u.pressure=(u.pressure??[]).filter(h=>this.time-h.at<THREAT.seconds);
      const indirect=missile && u.team==='enemy' && !this.hasContact(u,src);
      u.pressure.push({attacker:src.id,at:this.time,amount:before-u.hp,indirect});
      if (indirect) incomingSalvo(this,u,src.id,{x:sx,y:sy});
    }
  }
  // A blast covers the whole chassis. Share it across surviving armor, with
  // the torso last so a lethal blast still records the limb losses.
  bombDamage(u:Unit,n:number){
    if(!u.parts){ this.damage(u,n); return; }
    const fraction=Math.min(1,n/u.hp);
    for(const loc of LOCS){
      if(loc==='t'||!u.parts[loc].hp)continue;
      this.damage(u,u.parts[loc].hp*fraction,loc);
    }
    this.damage(u,u.parts.t.hp*fraction,'t');
  }
  damage(u: Unit, n: number, at?: Loc, origin?: {x:number;y:number}) {
    if (!u.alive || this.result) return;
    if (n>0 && u.team==='enemy') alarm(this,u,origin);
    if (u.parts) {
      // hits land on a random location (torso 25%, each arm 20%, each leg 17.5%, so arms and their weapons can go before the mech dies);
      // damage past a destroyed location spills into the torso
      const torso = u.parts.t.hp;
      let loc: Loc = at ?? this.rollLoc();
      let part = u.parts[loc];
      if (part.hp <= 0) { loc = 't'; part = u.parts.t; }
      const before = part.hp;
      part.hp = Math.max(Math.min(before, (u.guard ?? 0) * part.max), part.hp - n);
      const spill = u.guard ? 0 : n - (before - part.hp);
      if (before > 0 && part.hp === 0) {
        this.events.push({ e: 'limb', u, loc });
        for (const wp of u.weapons) if (wp.loc === loc) wp.off = true;
      }
      if (spill > 0 && loc !== 't') u.parts.t.hp = Math.max(0, u.parts.t.hp - spill);
      u.hp = LOCS.reduce((a, l) => a + u.parts![l].hp, 0);
      if (u.parts.t.hp <= 0) this.kill(u);
      else if (torso >= u.parts.t.max / 2 && u.parts.t.hp < u.parts.t.max / 2) this.events.push({ e: 'cooling', u });
      return;
    }
    u.hp = Math.max(Math.min(u.hp, (u.guard ?? 0) * u.maxHp), u.hp - n);
    if (u.hp <= 0) this.kill(u);
  }
  kill(u: Unit) {
    for(const w of u.weapons) w.tracking=w.painting=undefined;
    for(const e of this.enemies) for(const w of e.weapons)
      if(w.tracking===u.id || w.painting?.target===u.id) w.tracking=w.painting=undefined;
    u.overloadUntil=undefined;
    for(const w of u.weapons) w.charge=undefined;
    u.gone = this.teamSees(u.team === 'player' ? 'enemy' : 'player', u);
    if(u.team==='enemy' && u.gone) this.lastSeen.delete(u.id);
    u.hp = 0; u.alive = false; u.slip = undefined; u.path = []; u.moving = false; u.jump = null; this.events.push({ e: 'death', u });
    this.losses.push({ s: this.time, name: u.name, team: u.team });
    // An unpowered post is no longer a combat target. No kill, wreck or salvage.
    if (u.network) for(const post of this.enemies) if(post.alive && supplies(u,post)) {
      post.offline=true; post.active=false; post.alive=false;
    }
    // enemy wrecks leave salvage to pick up
    if (u.team === 'enemy' && !u.noWreck) this.crates.push({ id: this.nid++, x: u.x, y: u.y, v: this.wreckValue(u), sourceId: u.id });
  }

  // A later wave can arrive after the squad has occupied its original pad.
  // Use the nearest clear tile, keeping a buffer around the squad and other arrivals.
  private rangeArrival(sp:Spawn) {
    const m=this.map;
    const clear=(p:{x:number;y:number})=>this.units.every(u=>!u.alive || this.dist(p,u)>=(u.team==='player'?4:1.3));
    let point={x:sp.x,y:sp.y};
    if(!clear(sp)){
      let best=Infinity;
      for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++){
        if(m.blocked[y*m.w+x])continue;
        const p={x:x+.5,y:y+.5},d=this.dist(p,sp);
        if(d<best && clear(p)){point=p;best=d;}
      }
    }
    const enemy=this.spawn({...sp,...point});
    const near=this.player.filter(p=>p.alive).sort((a,b)=>this.dist(enemy,a)-this.dist(enemy,b))[0];
    enemy.face=enemy.pface=enemy.torso=enemy.ptorso=Math.atan2(near.y-enemy.y,near.x-enemy.x);
    return enemy;
  }

  // ---- mission: objectives, salvage, extraction ----
  updateMission() {
    const live = this.player.filter(u => u.alive && !u.jump);
    for (const c of this.crates) {
      // Check the path to the item itself, without the walking hull's clearance.
      const m = live.find(u => this.dist(u, c) <= SALVAGE_RADIUS &&
        clearLine(this.map, u.x, u.y, c.x, c.y, 0));
      if (m) { this.salvage += c.v; this.events.push({ e: 'salvage', u: m, pallet: c.pallet, v: c.v, x: c.x, y: c.y, sourceId: c.sourceId }); c.v = 0; }
    }
    this.crates = this.crates.filter(c => c.v > 0);
    for (const o of this.objectives) {
      if (o.done || !o.active) continue;
      const inside = live.filter(u => Math.hypot(u.x - o.x, u.y - o.y) <= o.r);
      if (o.kind === 'destroy') o.prog = o.blds.filter(i => !this.map.buildings[i].alive).length;
      else if (o.kind === 'kill') {
        const grp = this.units.filter(e => e.team === 'enemy' && e.group === o.grp), up = grp.filter(e => e.alive);
        const waves=this.map.rangeWaves;
        if(!waves) o.need=grp.length;
        o.prog = grp.length - up.length;
        // The range objective spans all waves. An empty arena between groups isn't a win.
        if(waves && !up.length && this.rangeWave<waves.length && this.player.some(u=>u.alive)) {
          if(!this.rangeCountdown) this.rangeCountdown=4*TICK;
          else if(--this.rangeCountdown===0){
            for(const sp of waves[this.rangeWave])up.push(this.rangeArrival(sp));
            this.rangeWave++;
            this.updateVision();
          }
        }
        if (up.length) { o.x = up[0].x; o.y = up[0].y; }
      }
      else if (o.kind === 'hold') { if (inside.length) o.prog += DT; }
      else {
        // extraction: everyone still standing has to be on the pad; enemy reinforcements drop in when you first arrive
        if (inside.length && !this.reinforced && !this.map.noDrop) this.reinforce(o);
        if (live.length && inside.length === live.length) o.prog += DT;
      }
      if (o.prog >= o.need) {
        o.done = true; o.prog = o.need; this.events.push({ e: 'obj', o });
        if (o.kind === 'hold') this.salvage += 120;
        if (o.kind === 'extract') this.result = 'win';
      }
    }
    const ex = this.objectives.find(o => o.kind === 'extract');
    // a mission with no extraction is won once every primary is done
    if (!ex && this.objectives.length && this.objectives.every(o => o.optional || o.done)) this.result = 'win';
    const nd = this.map.needDone, ready = nd ? this.objectives.filter(o => o.kind !== 'extract' && o.done).length >= nd : this.objectives.every(o => o.optional || o.kind === 'extract' || o.done);
    if (ex && !ex.active && ready) { ex.active = true; this.events.push({ e: 'obj', o: ex }); }
  }
  reinforce(o: Objective) {
    this.reinforced = true;
    for (const p of [{ x: o.x + 13, y: o.y - 6 }]) {
      const f = nearestFree(this.map, p.x, p.y); if (!f) continue;
      const u = this.spawn({ type: 'Jackal', x: f.x + 0.5, y: f.y + 0.5, group: 'drop' });
      u.active = true; this.orderMove(u,o.x,o.y); this.events.push({ e: 'reinforce', x: u.x, y: u.y });
    }
  }


  // fuel tanks go up in a fireball that hurts anything close, including other tanks and buildings
  explode(x: number, y: number, rad: number, dmg: number, from: Team) {
    this.events.push({ e: 'blast', x, y, rad });
    for (const u of this.units) if (u.alive && Math.hypot(u.x - x, u.y - y) < rad) { this.tally(u, dmg, from, undefined, 'blast'); this.damage(u, dmg); }
    for (const b of this.map.buildings) {
      if (!b.alive) continue;
      const cx = b.x + b.w / 2, cy = b.y + b.d / 2;
      if (Math.hypot(cx - x, cy - y) < rad + 0.5) this.hitBuilding(cx, cy, dmg, from);
    }
  }

  // ---- burning fuel ----
  inFire(u: { x: number; y: number }) { return isHot(this.map, u.x, u.y); }
  // the fuel from a wrecked depot runs outward over open ground from (x, y) and burns
  spill(x: number, y: number, from: Team) {
    const m = this.map, x0 = Math.floor(x), y0 = Math.floor(y), seen = new Set<number>([y0 * m.w + x0]), open = [[x0, y0]], tiles: Fire[] = [];
    while (open.length) {
      const [cx, cy] = open.shift()!, d = Math.hypot(cx - x0, cy - y0), life = FIRE.life * (d < 1.5 ? 1 : 0.6 + this.random() * 0.3);
      const old = this.fires.find(f => f.x === cx && f.y === cy), f: Fire = { x: cx, y: cy, t: life, wait: d * FIRE.spread, life, from };
      // fresh fuel on a tile that already burns keeps it going
      if (old) { old.t = Math.max(old.t, life); old.life = Math.max(old.life, old.t); } else { this.fires.push(f); tiles.push(f); }
      for (const [dx, dy] of N8) {
        const nx = cx + dx, ny = cy + dy, i = ny * m.w + nx, nd = Math.hypot(nx - x0, ny - y0);
        if (nd > FIRE.reach || seen.has(i) || isBlocked(m, nx, ny)) continue;
        // no squeezing diagonally between two walls
        if (dx && dy && isBlocked(m, cx + dx, cy) && isBlocked(m, cx, cy + dy)) continue;
        seen.add(i);
        if (nd < 1.5 || this.random() < FIRE.far) open.push([nx, ny]);
      }
    }
    this.heatMap(); this.events.push({ e: 'spill', tiles });
    // anyone whose route now runs through the flames goes round instead
    for (const u of this.units) if (u.alive && !u.jump && u.path.length) this.goRound(u);
  }
  // redraw the map's burning tiles from the list of fires
  heatMap() { const m = this.map; (m.hot ??= new Uint8Array(m.w * m.h)).fill(0); for (const f of this.fires) m.hot[f.y * m.w + f.x] = 1; }
  // the fires burn down, and burn whatever stands in them
  burnFires() {
    if (!this.fires.length) return;
    const lit = new Map<number, Team>(); let out = false;
    for (const f of this.fires) {
      if (f.wait > 0) { f.wait -= DT; continue; }
      f.t -= DT; if (f.t <= 0) out = true; else lit.set(f.y * this.map.w + f.x, f.from);
    }
    if (out) { this.fires = this.fires.filter(f => f.t > 0); this.heatMap(); }
    for (const u of this.units) {
      const from = u.alive && !u.jump && !this.result ? lit.get(Math.floor(u.y) * this.map.w + Math.floor(u.x)) : undefined;
      if (from) { this.tally(u, FIRE.dps * DT, from, undefined, 'fire'); this.damage(u, FIRE.dps * DT, this.random() < 0.5 ? 'll' : 'rl'); }
    }
  }
  // the nearest open tile to p that isn't burning (p itself when it is fine)
  cool(p: { x: number; y: number }, u?: Unit) {
    if (!isHot(this.map, p.x, p.y)) return p;
    const m = u ? walkMap(this.map,u) : this.map;
    const px = Math.floor(p.x), py = Math.floor(p.y); let best: { x: number; y: number } | null = null, bs = 1e9;
    for (let y = py - 6; y <= py + 6; y++) for (let x = px - 6; x <= px + 6; x++) {
      if (isBlocked(m, x, y) || isHot(m, x, y)) continue;
      const c = lanePoint(m,x+.5,y+.5);
      // straight out beats round a corner; leave squadmates' spots to them
      const s = this.dist(c, p) + (clearLine(m, p.x, p.y, c.x, c.y) ? 0 : 5) + (this.units.some(o => o !== u && o.alive && this.dist(o.path.length ? o.path[o.path.length - 1] : o, c) < 0.9) ? 3 : 0);
      if (s < bs) { bs = s; best = c; }
    }
    return best ?? p;
  }
  // a unit left standing on burning ground walks off it. Returns whether it is doing so. A mech on Hold or paused by the
  // player stays put: those never move on their own.
  dodgeFire(u: Unit) {
    if (u.flee) { if (u.path === u.flee && u.path.length && !u.held) return true; if (u.path === u.flee) u.mv = ''; u.flee = null; }
    if (u.path.length || u.speed <= 0 || u.held || u.order === 'move' || u.order === 'attackmove' || u.beh?.range === 'hold' || !this.inFire(u)) return false;
    const c = this.cool(u, u), p = c === u ? [] : this.movePath(u, u.x, u.y, c.x, c.y);
    if (!p.length) return false;
    u.path = u.flee = p; u.mv = 'spot'; return true;
  }
  // plan the unit's route again if it crosses burning tiles, keeping its waypoints; one that ends in the fire stops short of it
  goRound(u: Unit, blockedRoute = false) {
    let ax = u.x, ay = u.y, hit = false;
    for (const p of u.path) { if (crossesFire(this.map, ax, ay, p.x, p.y)) { hit = true; break; } ax = p.x; ay = p.y; }
    if (!hit && !blockedRoute) return;
    const route = (u.order === 'move' || u.order === 'attackmove') && !!u.dest, pts = [...(route ? u.wps ?? [] : []), u.path[u.path.length - 1]];
    const path: { x: number; y: number }[] = [], ends: { x: number; y: number }[] = []; let cx = u.x, cy = u.y;
    for (const p0 of pts) {
      const p = this.cool(p0, u), seg = this.movePath(u, cx, cy, p.x, p.y); if (!seg.length) continue;
      path.push(...seg); const e = seg[seg.length - 1]; ends.push(e); cx = e.x; cy = e.y;
    }
    u.path = path;
    if (route) { u.dest = ends.pop() ?? null; u.wps = ends; if (u.dest) u.ask = { x: u.dest.x, y: u.dest.y }; }
  }
  // ---- suspend / resume: everything needed to carry on a mission, as plain JSON ----
  save() {
    const ref = (u: Unit | null) => u ? u.id : null;
    return JSON.stringify({
      v: 1, heatTuning: 2, battle: this.battle, time: this.time, nid: this.nid, tick: this.tick, salvage: this.salvage, reinforced: this.reinforced, dealt: this.dealt, rearDealt: this.rearDealt, taken: this.taken, log: this.log, losses: this.losses, shots: this.shots, hits: this.hits,
      units: this.units.map(u => ({ ...u, target: ref(u.target), aim: ref(u.aim), queue: (u.queue ?? []).map(s => s.k === 'attack' ? { ...s, t: s.t.id } : s), fire: u.fire ? { ...u.fire, b: u.fire.b ? this.map.buildings.indexOf(u.fire.b) : -1 } : null })),
      blds: this.map.buildings.map(b => [b.hp, b.alive ? 1 : 0]),
      district: this.facades?.save() ?? this.savedDistrict,
      explored: Array.from(this.explored.reduce<number[]>((a, v, i) => (v && a.push(i), a), [])),
      contactHistory: this.contactHistory, raid:this.raid, wing:this.wing,
      lastSeen:[...this.lastSeen], observedHP:this.observedHP,
      ping: this.ping, pings: this.pings, pips: [...this.pips],
      smokes: this.smokes, fires: this.fires, scars: this.scars, crates: this.crates, objectives: this.objectives.map(o => [o.prog, o.done ? 1 : 0, o.active ? 1 : 0]),
    });
  }
  load(json: string) {
    const d = JSON.parse(json);
    if (d.v !== 1 || d.units.length < 3 || d.blds.length !== this.map.buildings.length || d.objectives.length !== this.objectives.length) return false;
    Object.assign(this, { time: d.time, nid: d.nid, tick: d.tick, salvage: d.salvage, reinforced: d.reinforced, smokes: d.smokes, crates: d.crates, dealt: d.dealt ?? 0, rearDealt: d.rearDealt ?? 0, taken: d.taken ?? 0, log: d.log ?? [], losses: d.losses ?? [], shots: d.shots ?? { player: 0, enemy: 0 }, hits: d.hits ?? { player: 0, enemy: 0 } });
    this.battle = d.battle;
    this.savedDistrict=d.district;
    this.scars = d.scars ?? [];
    this.fires = d.fires ?? []; this.heatMap();
    this.raid=d.raid;
    this.wing=d.wing;
    if(this.raid&&!this.raid.wrecks){
      this.raid.wrecks=this.raid.drones.filter(u=>u.down!==undefined).map(u=>{
        const site=landingSite(this,u);
        return {...site,sounded:site.time<=this.time};
      });
    }
    this.contactHistory = d.contactHistory ?? { seen: [] };
    this.ping = d.ping ?? { left: PING.charges, cd: 0 }; this.pings = d.pings ?? []; this.pips = new Map(d.pips ?? []);
    d.blds.forEach(([hp, alive]: number[], i: number) => {
      const b = this.map.buildings[i]; b.hp = hp; b.alive = !!alive;
      if (!alive) for (let yy = b.y; yy < b.y + b.d; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) { this.map.blocked[yy * this.map.w + xx] = 0; this.map.height[yy * this.map.w + xx] = 0; }
    });
    this.units = d.units;
    const byId = new Map(this.units.map(u => [u.id, u]));
    for (const u of this.units as (Unit & { target: unknown; aim: unknown })[]) {
      if (u.kind==='mech') u.radius=enemyRadius(u.cls);
      if (u.turn) u.torsoTurn = u.turn * TRAVERSE_RATIO; // refresh pre-lead saves
      // Older Crossing saves used a long retreat timer for the scripted flanker.
      if (u.group==='flank' && u.retreatT>1e5) { u.fixedRoute=true; u.retreatT=0; }
      u.target = byId.get(u.target as unknown as number) ?? null; u.aim = byId.get(u.aim as unknown as number) ?? null; u.queue = ((u.queue ?? []) as unknown as ({ k: string; t?: number })[]).map(s => s.k === 'attack' ? { ...s, t: byId.get(s.t as number) } : s).filter(s => s.k !== 'attack' || s.t) as Step[];
      const f = u.fire as unknown as { x: number; y: number; b: number; surface?: FacadeOrder } | null;
      u.fire = f ? { ...f, b: f.b >= 0 ? this.map.buildings[f.b] : null } : null;
    }
    // Existing saves have the old per-shot catalog heat values. Refresh them once on load.
    if (d.heatTuning !== 2) for (const u of this.units) for (const w of u.weapons) {
      const item = Object.values(ITEMS).find(i => i.short === w.short); if (item) w.heat = item.heat;
    }
    // In-progress missions serialize weapon stats and the chassis reach derived from them.
    for (const u of this.units) {
      const old=u.weapons.filter(w=>w.short===ITEMS.lrm.short && w.range!==ITEMS.lrm.range);
      if (!old.length) continue;
      for (const w of old) w.range=ITEMS.lrm.range;
      u.maxRange=Math.max(...u.weapons.map(w=>w.range));
      u.engage=Math.min(...u.weapons.map(w=>w.range))*.9;
    }
    // missions saved before minimum ranges existed: take them from the catalog
    for (const u of this.units) for (const w of u.weapons) w.min ??= Object.values(ITEMS).find(i => i.short === w.short)?.min ?? 0;
    // missions saved before behavior profiles existed: give the squad their profiles now
    for (const u of this.units) if (u.team === 'player' && u.kind === 'mech') {
      u.beh = normBeh({ ...(u.beh ?? this.roster?.[u.roster]?.beh ?? defaultBehavior(u.name)) });
      u.auto ??= false; u.holdT ??= 0; u.fellBack ??= false; u.mv ??= '';
    }
    this.lastSeen = new Map(d.lastSeen ?? []);
    this.observedHP = d.observedHP ?? [];
    this.explored.fill(0); for (const i of d.explored) this.explored[i] = 1;
    d.objectives.forEach(([prog, done, active]: number[], i: number) => Object.assign(this.objectives[i], { prog, done: !!done, active: !!active }));
    // An older save may have parked a heavy unit in a one-tile alley.
    // Follow connected ground to the nearest legal cell before restoring sight.
    for (const u of this.units) {
      if (!u.alive || !u.speed || u.jump || u.rise || !tooNarrow(this.map,u,u.x,u.y)) continue;
      const others=this.units.filter(o=>o!==u && o.alive && !o.jump && !o.rise);
      const cell=nearestTile(this.map,u.x,u.y,(x,y)=>!tooNarrow(this.map,u,x,y) && !this.occupied(u,x,y,others));
      if (cell) {
        const p=lanePoint(walkMap(this.map,u),cell.x,cell.y);
        u.x=u.px=p.x; u.y=u.py=p.y; u.post=null;
      }
    }
    // Recompute sight from saved bearings. Discard old omnidirectional locks
    // before the first paused frame, including queued attacks on hidden units.
    this.known.clear();
    this.updateVision();
    for (const u of this.units) {
      if (u.target && !this.hasContact(u,u.target)) {
        if (u.order==='attack') { u.order='idle'; u.path=[]; u.auto=false; }
        u.target=null;
      }
      if (u.aim && !this.hasContact(u,u.aim)) u.aim=null;
      if (u.lock && !this.hasContact(u,byId.get(u.lock)!)) u.lock=undefined;
      if (u.fpId && !this.hasContact(u,byId.get(u.fpId)!)) this.updateFacing(u);
      u.queue=u.queue?.filter(q=>q.k==='attack' ? this.hasContact(u,q.t) :
        q.k!=='move' || !tooNarrow(this.map,u,q.x,q.y));
      if (u.alive && u.speed && !u.jump && u.path.some((p,i)=>{
        const a=u.path[i-1] ?? u;
        return !terrainStep(this.map,u,a.x,a.y,p.x,p.y);
      })) this.reroute(u);
      if(u.releaseOn!==undefined && u.releaseOn>=0 && u.target?.id!==u.releaseOn)u.releaseOn=undefined;
    }
    return true;
  }
  freeSpot(x: number, y: number, u?:Unit) { return nearestFree(u ? walkMap(this.map,u) : this.map, x, y); }
}
