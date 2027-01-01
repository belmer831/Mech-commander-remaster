import { tooNarrow } from './clearance';
import { floorMuzzle, headFrame, SEAT, S3_KEY } from './checkpoint/sentry';
import { SunLayer, sunlight, type Shade } from './sunlight';
import { levelSun, coverRise, buildingRise } from './levelSun';
import { AlarmView, preloadCheckpoint } from './checkpoint/view';
import { TripwireView, preloadTripwire } from './tripwire/view';
import { GateView } from './fortress/view';
import { firstLine as fc } from './firstContactText';
import {coversCaster,smokeAim,onSelf} from './smokeAim';
import {AirMission,type AirStart} from './ambush/mission';
import {preloadDock,drawDock,dockStack,dockBarrier,hitsDock,DOCK_SKY,squadView,survey} from './ambush/dockyard';
import { RoostView, WingView } from './roostView';
import { canIntercept } from './airRaid';
import { SwitchView } from './switchView';
import { drawCoverStop, type AttackLanes } from './fireLane';
import { awarenessAt, drawIntent, Handoffs, type CoverGoal } from './intentOverlay';
import { drawForecastFire, pulseOrigins } from './forecastFire';
import { type Outlook } from './intent';
import { lab, drillMap, drillSquad, deploy } from './awareness';
import { flyover } from './crossingFlyover';
import { RecoveryFlight } from './recoveryFlight';
import { MissionCity } from './demolition/mission';
import { blockName } from './demolition/combat';
import { CANAL_SKY, garrisonTextures, canalSkyline, drawCanalFog, lightCanalCover, garrisonBuilding, garrisonCover, hitsGarrison, placeGarrison, preloadGarrison } from './garrisonArt';
import { CrossingField } from './crossingField';
import { inside, zones, marks, pad, strandedWarden } from './crossing';
import { line } from './crossingCopy';
import { milestone } from './playtest';
import { TargetCards } from './targetCards';
import { makeSalvage, placeSalvage, preloadSalvage, salvagePoint, showSalvage } from './salvage';
import { stageSwitchReview, reviewBuild, beginReview, nextPrompt, leaveReviewStep, openCoverReview } from './reviewSteps';
import { music } from './music';
import { sfx } from './sound';
import { BattleSound } from './battleSound';
import { observeContacts, saveTacticalPause, tacticalPausePref } from './tacticalPause';
import { guard } from './guard';
import Phaser from 'phaser';
import { ContactMarkers } from './contactMarkers';
import { footprint, pinDistance, reportAt } from './recon';
import { drawDischarge } from './particleFX';
import { ParticleFields } from './pc14Fields';
import { PC14 } from './items';
import { PunchFX, type Punch } from './punch';
import { MissileFX } from './missiles';
import { EvadeFX } from './evadeFX';
import { AutocannonFX } from './autocannon';
import { prepareFragments, Hunter, jumpHeight, jumpPhase } from './hunter';
import { TankView } from './tank';
import { preloadHunter, RAIDER } from './hunterRenderer';
import { SmokeScreen } from './smokeScreen';
import { CombatReactor, reactorTint } from './combatReactor';
import { profileFor, wreckMask } from './reactorProfiles';
import { RUPTURE } from './reactorChoreography';
import { footShadow, makeArt, buildingKey, siteKey, wallKey, mechKey, SPR_CX, SPR_CY, SPR } from './art';
import { RepairView } from './repair/view';
import { GarageView } from './garage/view';
import { TerminalView } from './terminal/view';
import { toScreen, toWorld, dirIndex, angDiff, lerpAng, chassisScale, TW, TH, MAP_PX_W, MAP_PX_H, DIRS } from './iso';

// S3 / P2 drum sentry: rest 0..15, fixed foundation 16, barrel-only recoil poses 17..64.
const DRUM_TURRET = 'drum-s3-p2';
const DRUM_ATLAS_URL = new URL('./assets/drum-s3-p2.png', import.meta.url).href;
const DRUM_SCALE = 1.18;
const DRUM_RECOIL_TRAVEL = 4.5; // model units, matches the deepest baked pose
function drumRecoilPose(ms: number) { return ms < 45 ? 3 : ms < 95 ? 2 : ms < 155 ? 1 : 0; }
import { linked, powered, signalTiles, supplies } from './radar';
import { POST_TEXTURE, RadarField, RELAY_BASE, RELAY_TEXTURE, dishFrame, signalBadge } from './radarArt';
import { exercise, makeRange, practiceSquad, stageRingReview } from './range';
import { installRange, rangeWall } from './rangeArt';
import { MISSIONS, type MissionId, type Building, type Prop } from './map';
import { drawSight } from './tankSight';
import { Sim, H1E, DT, BASE_SPEED, chargeFraction, Unit, ABILITY, LANDING_RADIUS, SMOKE, PING, PING_COL, RISE, liftHeight, coolShare } from './sim';
import type { UI } from './ui';
import { recordRun } from './sandboxReport';
import { preloadDrums } from './discovery';
import { announceSentry } from './discovery/field';
import { advanceResearch } from './discovery/project';
import { recordPositions } from './debrief/record';
import { TUTS, isTut, tutSquad, trainingRefit, setupTut, takeCheckpoint, grade, recordTut, showBrief, hideBrief, type Coach, type TutDef, type TutId, type TutState, type TutResult } from './tutorials';
import { campaign, finishCrossing, finishDeadAir, finishFirstContact, finishMission, remainingArmor, type RosterMech } from './campaign';
import type { Loc, Proj } from './sim';
import { FORECAST_REST, planDuration, type Forecast } from './forecast';
import { Planner } from './planner';
import { frames } from './performance';
import { Routes } from './routes';
import { GroundGuides } from './ground';
import { cueBeat, moveCue, salvageCue, salvageRadius, selectCue } from './tutorialCue';
import { drawSelection, drawThreat, legHeading, rimLayout, rimRadius, type Rim, type Threat } from './commandRing';
import { commandStatus, drawStatus, interceptionStatus, interceptionMs, type StatusBox, type Status } from './commandStatus';
import { interceptionPlan } from './interceptionPlan';
import { CoverGuide } from './coverGuide';
import { CoverOverlay } from './coverOverlay';
import { detection, drawEye, exposedAt } from './visibility';
import { DESERT_COVER_PX } from './desertLayout';
import { desertFloor, desertWallKey, desertRockKey, desertBuildingKey, preloadDesertKit, desertArtScale, DESERT_HATCH_KEY } from './desertArt';

const SAVE_KEY = 'mech-proto-mission-v1';
// which mission the squad is on (set by the hangar when it deploys; a resumed mission reads it back)
const MISSION_KEY = 'mech-proto-mission-id';
export const missionStore = {
  // A linked tutorial and its follow-ups live in this tab only. Keep the
  // interrupted mission ID and its save together for the next normal launch.
  linkedTraining: null as TutId | null,
  practice: false,
  get(): Mid {
    if (this.practice) return 'sandbox';
    if (this.linkedTraining) return this.linkedTraining;
    try { const v = localStorage.getItem(MISSION_KEY); return v && (v in MISSIONS || isTut(v)) ? v as Mid : 'dustline'; } catch { return 'dustline'; }
  },
  set(v: Mid) {
    // Do not replace a campaign ID, even briefly, when opening free practice.
    this.practice = v === 'sandbox';
    if(this.practice) return;
    // Never attach an old saved drill to a new campaign deployment.
    try { if(localStorage.getItem(MISSION_KEY)==='sandbox') localStorage.removeItem(SAVE_KEY); }
    catch { /* storage blocked */ }
    if (this.linkedTraining && isTut(v)) { this.linkedTraining = v; return; }
    try { localStorage.setItem(MISSION_KEY, v); } catch { /* storage blocked */ }
  },
};
// the sandbox fields the hangar's mechs and loadouts at full armor, and nothing that happens there comes home
// a mission, the sandbox, or a training vignette
export type Mid = MissionId | TutId;
function squadFor(id: Mid): RosterMech[] {
  if (isTut(id)) return tutSquad(TUTS[id]);
  return id==='sandbox' ? practiceSquad() : campaign().roster;
}
export const saveStore = {
  get() {
    // Saves for the retired flank drill are incompatible with the new range.
    try { return localStorage.getItem(MISSION_KEY)==='sandbox' ? null : localStorage.getItem(SAVE_KEY); }
    catch { return null; }
  },
  set(v: string) { try { localStorage.setItem(SAVE_KEY, v); } catch { /* storage blocked: no resume */ } },
  clear() {
    if (missionStore.linkedTraining || missionStore.practice) return;
    try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
  },
};
// RES: canvas pixels per CSS pixel (full phone density, up to 3x).
// UIS: CSS pixels per layout pixel. Phones get a smaller UI so a short landscape screen still shows the map;
// it scales with the screen's short side, times the player's own size setting.
// DPR: canvas pixels per layout pixel, which every scene uses for its cameras and hit tests.
export const RES = Math.min(window.devicePixelRatio || 1, 3);
export const UI_SIZES = [0.8, 1, 1.2];
export function uiSizePref() { try { const v = +(localStorage.getItem('mech-ui-size') ?? 1); return v > 0 ? v : 1; } catch { return 1; } }
export function calcUIS() { const short = Math.min(window.innerWidth, window.innerHeight); return Math.min(1, Math.max(0.55, short / 500)) * uiSizePref(); }
export let UIS = calcUIS();
export let DPR = RES * UIS;
export function updateScale() { UIS = calcUIS(); DPR = RES * UIS; }
// zoom is fixed: one tuned distance for every screen (tweak here)
const crossingBeat=reviewBuild ? new URLSearchParams(location.search).get('beat') : null;
let crossingJump=Number(crossingBeat);
if(!Number.isInteger(crossingJump)||crossingJump<2||(crossingJump>46&&crossingJump!==53))crossingJump=0;
// Old route and wait review links now open the east tank warning.
if(crossingJump===23 || crossingJump===25)crossingJump=24;
if(crossingBeat==='radio')crossingJump=1;
export const ZOOM = 0.882;
export { BASE_SPEED };
const GAME_SPEEDS = [0.5, 1, 1.5];
const MOVE_PX = 10;

interface Bld { index:number; shadow?:Shade; img: Phaser.GameObjects.Image; b: Building; x: number; y: number; top: number; base: number; bx: number; l: number; r: number }
interface PropV { p: Prop; img: Phaser.GameObjects.Image; down: boolean }
interface View { screenUntil?:number; screenLabel?:Phaser.GameObjects.Text; commandLabel?: Phaser.GameObjects.Text; roost?:RoostView; overloadLabel?: Phaser.GameObjects.Text; reactor?: CombatReactor; wreckMasked?: boolean; hunter?: Hunter; tank?: TankView; jets?: Phaser.GameObjects.Graphics; u: Unit; shadow: Phaser.GameObjects.Image; low: Phaser.GameObjects.Image; high: Phaser.GameObjects.Image; smokeT: number; recoilAt?: number; dieAt?: number; pit?: Phaser.GameObjects.Graphics }
type Gesture = 'none' | 'pending' | 'pan' | 'pinch' | 'path' | 'place' | 'aim';

// seconds a freshly destroyed limb smokes heavily before settling to a thin wisp
const LIMB_SMOKE_S = 4;
// Legacy sprite mech death, on the effects clock (ms): death throes (jitter, flicker, internal pops), then the reactor blows at
// BLAST_MS and the torso topples onto the wreck over TOPPLE_MS. The wreck burns for BURN_MS after the blast.
const BLAST_MS = 620, TOPPLE_MS = 520, BURN_MS = 9000;
// Allow the rupture, the 1.35s Collapse clip and a brief look at the wreck.
const AIR_DEFEAT_MS = 1800;
// the kill that decides a mission plays in slow motion for this long (real ms), with the camera swung onto it
// the ground hatch: half its width in tiles, and how deep its lift starts (px)
const HATCH_R = 1.15, PIT_DEPTH = 125;
const FINALE_SLOW = 0.35, FINALE_MS = 2300;
export class World extends Phaser.Scene {
  private wireView?: TripwireView;
  private alarmView?: AlarmView;
  gateView?: GateView;
  sim!: Sim; mission: Mid = 'dustline';
  // training: the vignette, its tracker's scratch state, its grade once over, and whether its brief is still up (the battle waits)
  air?:AirMission;
  // Consume the review shortcut once so Guided replay can restore the lesson.
  nextAirMode?:AirStart=reviewBuild && crossingBeat==='solo' ? 'free' : undefined;
  canRefitAir=false;
  tut: TutDef | null = null; coach: Coach | null = null; tst: TutState = {}; tres: TutResult | null = null; briefing = false; rearT = new Map<number, number>(); limbAt = new Map<number, Partial<Record<Loc, number>>>(); views: View[] = []; blds: Bld[] = []; props: PropV[] = []; turretShots = new Map<number, { x: number; y: number }>();
  reactorNotice = '';
  reactorNoticeTime = 0;
  private lastImpulse = -1000;
  private reactorFlash!: Phaser.GameObjects.Graphics;
  get reduceForecastMotion() { return this.reducedMotion.matches; }
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  missiles!: MissileFX;
  punch!: PunchFX;
  private fields!: ParticleFields;
  autocannon!: AutocannonFX;
  private spotters!:Phaser.GameObjects.Graphics;
  evadeFX!: EvadeFX;
  crateViews = new Map<number, Phaser.GameObjects.Image>();
  fireViews = new Map<object, { lit: boolean; imgs: { img: Phaser.GameObjects.Image; s: number; ph: number }[] }>();
  private smokeViews = new Map<Sim['smokes'][number], SmokeScreen>();
  ground!: Phaser.GameObjects.Graphics; fog!: Phaser.GameObjects.Graphics; fogRT!: Phaser.GameObjects.RenderTexture; fogV = -1; rocks: { img: Phaser.GameObjects.Image; x: number; y: number }[] = []; top!: Phaser.GameObjects.Graphics; fx!: Phaser.GameObjects.Graphics;
  private desertHatch?: Phaser.GameObjects.Image;
  private desertShaft?: Phaser.GameObjects.Graphics;
  private routes!: Routes;
  private guides = new GroundGuides();
  private coverGuide = new CoverGuide();
  paid = false; hoverTile: { x: number; y: number } | null = null; fc: Forecast[] = []; fcKey = ''; fcClock = 0; fcHold = false; fcSpan = 0; fcTxt: Phaser.GameObjects.Text[] = []; private coverOverlay!: CoverOverlay; hover: Unit | null = null; hoverT = 0; resumed = false; saveT = 5; acc = 0; speed = 1; fxNow = 0; slow = 1; slowT = 0; finale = false; paused = false; alpha = 0; zoom = 1;
  selected: Unit[] = []; beams: { end?:{x:number;y:number}; pc?: {time:number; height:number}; punch?: Punch; source?: View; arm: number; x1: number; y1: number; x2: number; y2: number; t: number; c: number }[] = [];
  markers: { x: number; y: number; t: number; c: number }[] = [];
  // gesture state
  g: Gesture = 'none'; downAt = { x: 0, y: 0 }; downT = 0; startScroll = { x: 0, y: 0 };
  private groundTouch?: Phaser.Input.Pointer;
  private beaconPress?: string;
  pinch0 = 0; zoom0 = 1; drawn: { x: number; y: number }[] = []; uiPointers = new Set<number>();
  private audio!: BattleSound;
  constructor() { super('world'); }
  private targetCards = new TargetCards();
  get ui() { return this.scene.get('ui') as UI; }

  preload() {
    // Leave the bay on every deployment, including unscored missions.
    music.stop();
    preloadSalvage(this);
    if(missionStore.get()==='tut1' || (missionStore.get()==='sandbox' && lab.drill==='h1e')){
      preloadGarrison(this);
      preloadHunter('tanks/H1E');
    }
    if(missionStore.get()==='tutAir'){
      preloadDock(this);
      preloadHunter(RAIDER);preloadHunter('warlord/pc14');
    }
    // Jackals can enter mid-fight through a wave or a dropship.
    preloadHunter('jackal/g2');
    if(missionStore.get()==='sandbox' && exercise().mission==='roost')preloadDesertKit(this);
    if (missionStore.get()==='checkpoint') {
      preloadGarrison(this);
      preloadTripwire(this);
      preloadCheckpoint(this);
      preloadHunter('tanks/H1E');
    }
    if (missionStore.get()==='repair' || missionStore.get()==='garage' || missionStore.get()==='terminal' || missionStore.get()==='fortress') preloadGarrison(this);
    if (['tut0','tut1','gateDrill'].includes(missionStore.get())) {
      if (missionStore.get()!=='tut1') preloadDesertKit(this);
      preloadHunter(RAIDER); // scripted ambush and gate reinforcements
      preloadHunter('warlord/w1'); // scripted reinforcement
      preloadHunter('tanks/L1A'); // the light flankers join after the salvage lesson
    }
    if (missionStore.get()==='sandbox' && exercise().targets.includes('radar') && !this.textures.exists(RELAY_TEXTURE)) {
      this.load.image(POST_TEXTURE,new URL('./assets/relay-post.png',import.meta.url).href);
      this.load.spritesheet(RELAY_TEXTURE, new URL('./assets/relay-r1.png',import.meta.url).href, {frameWidth:SPR,frameHeight:SPR});
    }
    if (!this.textures.exists(DRUM_TURRET)) {
      this.load.spritesheet(DRUM_TURRET, DRUM_ATLAS_URL, { frameWidth: SPR, frameHeight: SPR });
    }
  }

  create() {
    makeArt(this);
    makeSalvage(this);
    const frame = reviewBuild ? beginReview() : undefined;
    this.reviewHeld = false;
    this.g = 'none'; this.groundTouch = undefined; this.hoverTile = null;
    this.mission = missionStore.get();
    this.tacticalPause = tacticalPausePref();
    this.recovery=undefined;
    this.tut = isTut(this.mission) ? TUTS[this.mission] : null; this.tst = {}; this.tres = null; this.coach = null;
    const practice=this.mission==='sandbox';
    const drill=practice?lab.drill:undefined;
    const squad=drill?drillSquad(drill):squadFor(this.mission);
    // First Contact's reinforcement arrives after the initial squad is built.
    if ((this.tut ? campaign().roster : squad).some(m => m.loadout.includes('drum'))) {
      preloadDrums().catch(()=>{});
    }
    const make = this.tut ? this.tut.map : drill ? () => drillMap(drill) : practice ? () => makeRange(exercise()) : MISSIONS[this.mission as MissionId];
    const airStart=this.nextAirMode;
    this.air=this.mission==='tutAir'?new AirMission(airStart):undefined;
    this.nextAirMode=undefined;
    this.canRefitAir=!!this.air && squad.every(m=>m.loadout.some(Boolean));
    if(this.air){
      this.tst.air=this.air;
      if(this.air.mode==='demo'||(reviewBuild&&missionStore.linkedTraining==='tutAir'))this.tst.reviewed=true;
    }
    let map = this.air?.ex.s.map ?? make();
    this.sim = this.air?.ex.s ?? new Sim(map, squad); this.paid = false;
    if (drill) deploy(this.sim,drill);
    else if (practice) {
      const p=map.playerStart,t=map.practiceCamp??map.spawns[0];
      const facing=Math.atan2(t.y-p.y,t.x-p.x);
      for(const u of this.sim.units){
        const angle=u.team==='player' ? (map.watchRadar ? 3*Math.PI/4 : facing) : facing+Math.PI;
        u.face=u.pface=u.torso=u.ptorso=angle;
      }
    }
    const rings=practice && !drill && exercise().rings;
    if (rings) stageRingReview(this.sim);
    // pick up an interrupted mission where it left off, paused (training always starts fresh)
    const saved = this.tut || practice ? null : saveStore.get(); let resumed = false;
    if (saved) { try { resumed = this.sim.load(saved); } catch { resumed = false; } if (!resumed) { saveStore.clear(); this.sim = new Sim(make(), squadFor(this.mission)); } }
    const sim = this.sim; this.saveT = 5;
    if (this.tut) {
      saveStore.clear(); setupTut(sim, this.tut, this.tst);
      // Land on the playable yard with the opening coach and fog intact.
      if (frame) {
        // Keep the fresh damage callback bound to this sim and tracker.
        Object.assign(sim, frame.sim);
        Object.assign(this.tst, frame.state, { reviewed: true, look: frame.focus, at: '', lookT: this.time.now + 60 });
      }
      const unarmed = trainingRefit(this.tut);
      this.briefing = this.mission !== 'repair' && this.mission !== 'garage' && this.mission !== 'checkpoint' && this.mission !== 'fortress' && this.mission !== 'terminal' && this.mission !== 'gateDrill' && !frame && !takeCheckpoint(sim, this.tut, this.tst) && (!!unarmed || missionStore.linkedTraining !== 'tut0');
      if(reviewBuild && this.mission==='tut1' && !frame && crossingBeat==='d7'){
        stageSwitchReview(sim,this.tst);
        this.briefing=false;
      }
      if(reviewBuild && this.mission==='tut1' && this.briefing && crossingJump){
        this.tst.jump=crossingJump;
        this.tst.reviewed=true;
        crossingJump=0;
        this.briefing=false;
      }
      // A deliberate replay always starts at deployment, even on a review link.
      if(this.air && !airStart && reviewBuild && (crossingBeat==='ambush'||crossingBeat==='charge'||crossingBeat==='smoke')){
        this.air.checkpoint(crossingBeat);
        this.briefing=false;
        this.tst.reviewed=true;
      }
      if(this.air?.start==='free'||this.air?.start==='demo')this.briefing=false;
      if(this.air&&!this.briefing)this.air.sweep=1;
      if (this.briefing) showBrief(this.tut, () => {
        if(this.air?.start==='bay' && this.canRefitAir){
          sim.roster=squad;
          sim.player.forEach((u,i)=>sim.equip(u,squad[i]));
          this.selected=[sim.player[0]];
          sim.updateVision();
        }
        const start = () => {
          this.briefing = false;
          if(this.air){this.air.sweep=1;this.fogV=-1;this.updateCoach()}
          milestone(this.mission+'.start');
          sfx.deploy();
          this.ui?.showHint();
          if ((this.mission === 'tut0'||this.mission === 'tut1') && this.ui?.portrait) {
            this.updateCoach();
            this.ui.portrait.frame(this.time.now, 0, '');
          }
        };
        if (this.mission === 'tut0' || this.mission === 'tut1') music.start(this.sound, 'first-contact');
        if(this.air && !matchMedia('(prefers-reduced-motion: reduce)').matches)survey(this,start,BASE_SPEED);
        else if(this.mission==='tut1' && !matchMedia('(prefers-reduced-motion: reduce)').matches)flyover(this,start);
        else start();
      }, () => this.ui?.toHangar(), unarmed);
      if (this.briefing && !unarmed && this.mission === 'tut1') sfx.warden('bridge');
      this.events.once('shutdown', hideBrief);
    } else this.briefing = false;
    if (!practice && !this.tst.reviewed) milestone(this.mission+(this.briefing?'.briefing':resumed?'.resume':'.start'));
    map = sim.map;
    this.limbAt.clear(); this.rearT.clear();
    this.views = []; this.turretShots.clear(); this.fireViews.clear(); this.crateViews.clear(); this.beams = []; this.markers = []; this.acc = 0;
    // every level opens in Plan: nothing moves until the player taps Execute. The clock hasn't run yet, so light up what the squad sees now
    if (!frame) {
      sim.updateVision();
      if (!sim.map.reveal && !practice) observeContacts(sim);
    }
    this.audio = new BattleSound(sim, this.cameras.main.worldView);
    if (!frame && !this.briefing && !resumed) sfx.deploy();
    if (this.mission === 'tut0'||this.mission === 'tut1') {
      if (!this.briefing) music.start(this.sound, 'first-contact');
      this.events.once('shutdown', () => music.stop());
    }
    this.events.once('shutdown', () => sfx.stop());
    this.coverOverlay = new CoverOverlay(this);
    this.contacts = new ContactMarkers(this);
    this.paused = !map.watchRadar && this.air?.mode!=='demo'; this.planned.clear(); this.speed = 1; this.resumed = resumed;
    this.rewardUntil = 0; this.fxNow = 0; this.slow = 1; this.slowT = 0; this.finale = false; this.tweens.timeScale = 1; this.time.timeScale = 1;
    const island = this.drawTerrain(map);
    const trial = this.mission==='checkpoint' ? this.tst.checkpoint : undefined;
    this.alarmView = trial ? new AlarmView(this,trial) : undefined;
    this.gateView = map.fortress ? new GateView(this, map.fortress) : undefined;
    this.wireView = trial ? new TripwireView(this,trial.wire,false) : undefined;
    this.repairView = this.mission==='repair' ? new RepairView(this,this.tst.repair) : undefined;
    this.garageView = this.mission==='garage' ? new GarageView(this,this.tst.garage) : undefined;
    const link = trial ?? this.garageView?.bay;
    this.terminalView = link ? new TerminalView(this,link,false) : this.mission==='terminal' ? new TerminalView(this,this.tst.garage) : undefined;
    this.wingView=sim.wing?new WingView(this):undefined;
    for (const u of this.sim.units) this.addView(u);
    const previousHurt = sim.onHurt;
    sim.onHurt = (u, n, sx, sy, from) => {
      previousHurt?.(u, n, sx, sy, from);
      this.views.find(v => v.u === u)?.hunter?.hit(angDiff(u.torso, Math.atan2(sy-u.y, sx-u.x)));
    };
    this.routes = new Routes(this);
    this.events.once('shutdown', () => this.planner.destroy());
    // Give the briefing and opening camera the first frame.
    this.time.delayedCall(350, () => {
      prepareFragments();
      this.planner.warm();
    });
    this.outlook=undefined; this.fcTxt = []; this.fcKey = ''; this.fc = []; this.fcSpan = this.fcClock = 0; this.fcHold = false;
    this.ground = this.add.graphics().setDepth(-60);
    this.fog = this.make.graphics({}, false); this.fogRT = this.add.renderTexture(0, 0, Math.ceil(MAP_PX_W / 2), Math.ceil(MAP_PX_H / 2)).setOrigin(0).setScale(2).setDepth(-40); this.fog.setScale(0.5); this.fogV = -1;
    this.missiles = new MissileFX(this, sim.scars);
    this.punch = new PunchFX(this);
    this.fields = new ParticleFields(this);
    this.autocannon = new AutocannonFX(this);
    this.spotters = this.add.graphics().setDepth(90002); // Let muzzle fire obscure the sight.
    this.evadeFX = new EvadeFX(this);
    this.fx = this.add.graphics().setDepth(1e5);
    this.top = this.add.graphics().setDepth(2e5);
    this.reactorFlash = this.add.graphics().setDepth(200010);
    this.reactorNotice = ''; this.reactorNoticeTime = 0; this.lastImpulse = -1000;
    this.events.once('shutdown', () => {
      this.targetCards.clear();
      this.particles.length = 0;
      for (const screen of this.smokeViews.values()) screen.destroy();
      this.smokeViews.clear();
      for (const v of this.views) { v.reactor?.destroy(); v.reactor = undefined; }
    });
    this.selected = drill ? [sim.player[drill==='rescue'?1:0]] : this.tut?.coach || map.watchRadar ? [] : this.sim.player.slice();
    if (rings) this.selected=[sim.player[0]];
    if (practice && !drill && exercise().fieldTest) {
      const heavy=sim.player.find(u=>u.weapons.some(w=>w.itemId==='pc14'));
      if (heavy && sim.enemies[0]) {
        this.selected=[heavy];
        sim.orderAttack(heavy,sim.enemies[0]);
      }
    }

    // camera
    const cam = this.cameras.main;
    cam.setBackgroundColor(this.air ? DOCK_SKY : practice ? '#071622' : map.theme==='garrison' ? CANAL_SKY : island ? '#262e36' : '#1a1d1a');
    cam.setBounds(-200, -100, MAP_PX_W + 400, MAP_PX_H + 200);
    // Tutorial cues can pan at the deployment scale. Reserve zoom changes for flyovers.
    this.setZoom(this.air||this.mission==='tut1'?0.76:ZOOM);
    const p = this.terminalView ? toScreen(this.terminalView.trial.terminal.pad.x-1, this.terminalView.trial.terminal.pad.y) :
      this.air && (this.briefing || this.air.start==='free') ? squadView(this) :
      this.air && ['stage','screen'].includes(this.air.lesson.beat)?toScreen(19,21):toScreen(this.sim.player[0].x + 3, this.sim.player[0].y);
    this.trayOffset = 0; this.rangeFramed=false;
    if (trial) {
      this.selected=[sim.player[0]];
      this.frameCheckpoint();
    } else if (this.repairView) {
      this.frameRepair(true);
    } else if (this.garageView) {
      this.frameGarage(true);
    } else if (this.mission === 'fortress') {
      this.speed = .8;
      this.gateView!.frame();
    } else if (practice) {
      this.frameRange();
    } else if(reviewBuild && !frame && sim.raid){
      const depot=toScreen(zones[1].center.x,zones[1].center.y);
      cam.centerOn(depot.x,depot.y);
    } else cam.centerOn(p.x, p.y);
    if (frame) {
      this.selected = frame.selected;
      this.planned = frame.planned;
      this.paused = frame.paused;
      this.reviewHeld = !frame.paused;
      this.speed = frame.speed;
      this.setZoom(frame.zoom);
      cam.setScroll(frame.x, frame.y);
      this.hover = this.hoverTile = null;
      this.events.once('preupdate', () => {
        this.ui.mode = frame.mode;
        this.ui.abUnit = frame.armed;
      });
    }

    // input
    this.input.addPointer(2);
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.onResize, this));
    const vis = () => { if (document.hidden) { this.setPaused(true); this.saveNow(); } };
    document.addEventListener('visibilitychange', vis);
    this.events.once('shutdown', () => document.removeEventListener('visibilitychange', vis));
  }

  private repairView?: RepairView;
  private garageView?: GarageView;
  private terminalView?: TerminalView;
  private crossingField?:CrossingField;
  private dockHaze?:()=>void;
  private demolition?:MissionCity;
  private district?: ReturnType<typeof canalSkyline>;
  private recovery?:RecoveryFlight;
  private switches?:SwitchView;
  private wingView?:WingView;
  protected drawTerrain(map: Sim['map']) {
    const sim = this.sim;
    const shadows = new SunLayer(this,map,toScreen,levelSun(map,this.mission));
    const city = map.theme === 'garrison' && placeGarrison(this);
    this.district = city ? canalSkyline(this,map) : undefined;
    const desert = !city && (map.theme === 'desert' || map.theme === 'garrison') && !!map.island;
    this.crossingField=undefined;
    this.switches=undefined;
    this.desertHatch=undefined;this.desertShaft=undefined;
    this.switches=undefined;
    const range=map.theme==='range';
    this.dockHaze=this.air ? drawDock(this,map) : undefined;
    const dock=!!this.dockHaze;
    if(range) installRange(this,map,exercise());
    else if (desert || city) {
      if (desert) desertFloor(this,map);
      if(this.mission==='tut1'){
        this.crossingField=new CrossingField(this,city);
        this.switches=new SwitchView(this);
      }
      if(map.hatch&&this.textures.exists(DESERT_HATCH_KEY)){
        const q=toScreen(map.hatch.x,map.hatch.y);
        this.desertShaft=this.add.graphics().setDepth(-72);
        this.desertHatch=this.add.image(q.x,q.y,DESERT_HATCH_KEY,0).setOrigin(.5,58/112).setScale(.5).setDepth(-71).setVisible(false);
      }
    }
    else if (!dock) {
      const rt = this.add.renderTexture(0, 0, MAP_PX_W, MAP_PX_H).setOrigin(0).setDepth(-100);
      rt.beginDraw();
      for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
        const s = toScreen(x, y);
        rt.batchDraw(`tile${sim.map.ground[y * map.w + x]}_${(x * 7 + y * 13) % 3}`, s.x - TW / 2, s.y);
      }
      rt.endDraw();
      const edge = this.add.graphics().setDepth(-99);
      edge.lineStyle(2, 0x000000, 0.4); edge.strokePoints([toScreen(0, 0), toScreen(map.w, 0), toScreen(map.w, map.h), toScreen(0, map.h)], true, true);
    }
    this.rocks = map.rocks.map(r => {
      if (city) return {img:garrisonCover(this,r.x,r.y,2),x:r.x,y:r.y};
      const s = toScreen(r.x + 0.5, r.y + 0.5);
      const img = desert
        ? this.add.image(s.x, s.y - 16 - DESERT_COVER_PX[2], desertRockKey(this, r.x*7+r.y,map.desert?.scrap?.find(d=>d.x===r.x&&d.y===r.y)?.style)).setOrigin(0.5,0)
        : this.add.image(s.x, s.y + 12, 'rock').setOrigin(0.5,46/56);
      return {img:img.setDepth(s.y).setScale(desert ? desertArtScale(img.texture.key) : 1),x:r.x,y:r.y};
    });
    // walls and barricades share the rock list so fog of war tints them the same way
    for (const wl of map.walls) {
      if (dock) {
        this.rocks.push({img:dockBarrier(this,wl.x,wl.y),x:wl.x,y:wl.y});
        continue;
      }
      if (city) {
        this.rocks.push({img:garrisonCover(this,wl.x,wl.y,wl.h),x:wl.x,y:wl.y});
        continue;
      }
      const q = toScreen(wl.x, wl.y), hh=desert ? DESERT_COVER_PX[wl.h] : wl.h===2 ? (range?29:24) : 14;
      const k=range ? rangeWall(wl.h) : desert ? desertWallKey(this,wl.h,wl.x*5+wl.y) : wallKey(this,wl.h,wl.x*3+wl.y);
      this.rocks.push({ img:this.add.image(q.x,q.y-hh,k).setOrigin(.5,0).setDepth(q.y+16).setScale(range ? .5 : desert?desertArtScale(k):1),x:wl.x,y:wl.y });
    }
    for (const {img,x,y} of this.rocks) {
      shadows.add({x,y,w:1,d:1},coverRise(map,x,y,img,city,desert,dock),img);
    }
    const destructible=city && this.textures.exists(garrisonTextures.skyline);
    // A collapse outside friendly vision must not change the remembered skyline.
    const standing=(b:Building,i:number)=> !sim.shroud ?
      b.alive || !!(destructible && sim.savedDistrict?.[blockName(i)]) :
      (sim.observedHP[i] ?? b.hp)>0;
    // buildings already flattened in a resumed mission are rubble
    map.buildings.forEach((b,i)=>{if(!standing(b,i))this.rubble(b);});
    this.blds = map.buildings.filter(standing).map(b => { const i = map.buildings.indexOf(b);
      const cen = toScreen(b.x + b.w / 2, b.y + b.d / 2), bot = toScreen(b.x + b.w, b.y + b.d);
      let img: Phaser.GameObjects.Image;
      if(dock)img=dockStack(this,b);
      else if (city) img = garrisonBuilding(this, b);
      else {
        const key = desert ? desertBuildingKey(this, b, i, this.mission==='tut1')
          : b.kind === 'fuel' || b.kind === 'obelisk' ? siteKey(this, b.kind) : buildingKey(this, b.h, i);
        img = this.add.image(cen.x, bot.y, key).setOrigin(.5, 1).setDepth(cen.y).setScale(desert ? desertArtScale(key) : 1);
      }
      const shadow=shadows.add(b,buildingRise(b,img,city,dock),img);
      // Antennas above the old depot roof stay outside its tap box.
      const hitH=dock?bot.y-img.y+img.displayOriginY*img.scaleY:img.texture.key==='desert-mesh-workshop' ? 182 : img.displayHeight;
      const halfWidth = dock?16*(b.w+b.d):city ? img.displayWidth / 2 : 32 * b.w;
      return { img, shadow, index:i, b, x: cen.x, y: cen.y, top: bot.y - hitH, base: bot.y, bx: bot.x, l: cen.x - halfWidth, r: cen.x + halfWidth };
    });
    for (const o of map.sites) if (o.kind === 'hold') {
      const q = toScreen(o.x, o.y);
      const img=this.add.image(q.x, q.y + 8, siteKey(this, 'core')).setOrigin(0.5, 0.75).setDepth(q.y);
      if(sim.shroud)this.rocks.push({img,x:o.x,y:o.y});
    }
    this.demolition=destructible && (sim.savedDistrict || sim.player.some(u=>u.fire?.surface) ||
      sim.projs.some(p=>p.surface)) ? new MissionCity(this) : undefined;
    this.props = map.props.map(p => {
      const s = toScreen(p.x, p.y);
      const key = p.kind === 'barrier' || p.kind === 'truck' ? `${p.kind}_${p.rot ? 1 : 0}` : p.kind;
      const img = this.add.image(s.x, s.y, key);
      const oy: Record<string, number> = { tree: 48 / 54, lamp: 42 / 46, crate: 30 / 36, barrier: 30 / 40, truck: 50 / 72, mast: 92 / 96, dish: 60 / 64 };
      img.setOrigin(0.5, oy[p.kind] ?? 1).setDepth(s.y);
      shadows.add({x:p.x-.36,y:p.y-.36,w:.72,d:.72},img.displayHeight*.72,img);
      return { p, img, down: false };
    });
    return desert || city;
  }

  onResize(size: Phaser.Structs.Size) {
    // Keep the current view when the canvas changes size (rotation or browser controls).
    const cam = this.cameras.main, {x, y} = cam.midPoint;
    cam.panEffect.reset();
    cam.setSize(size.width, size.height);
    this.setZoom(this.zoom);
    if (this.repairView) this.frameRepair(this.repairView.detail);
    else if (this.garageView) this.frameGarage(this.garageView.detail);
    else cam.centerOn(x, y - this.trayOffset);
    this.trayOffset = 0;
    if(this.mission==='sandbox') {
      this.rangeFramed=false;
      this.rangeBounds(0);
      if(!this.sim.time)this.frameRange();
    }
  }
  setZoom(z: number) { this.zoom = z; this.cameras.main.setZoom(z * DPR); }
  // screen (game px) -> world px, computed directly so it is right mid-gesture
  toWorldPx(sx: number, sy: number, zoom = this.zoom, sc = this.cameras.main) {
    const z = zoom * DPR, cx = sc.width / 2, cy = sc.height / 2;
    return { x: sc.scrollX + cx + (sx - cx) / z, y: sc.scrollY + cy + (sy - cy) / z };
  }
  zoomAt(z: number, sx: number, sy: number) {
    const cam = this.cameras.main, before = this.toWorldPx(sx, sy);
    this.setZoom(z);
    const zz = z * DPR, cx = cam.width / 2, cy = cam.height / 2;
    cam.setScroll(before.x - cx - (sx - cx) / zz, before.y - cy - (sy - cy) / zz);
  }
  // entering Plan keeps routes already under way: a mech still walking (or mid-jump, or with orders queued) gets new taps chained on
  setPaused(p: boolean) {
    if (!p) { this.planner.cancel(); this.fcKey = ''; this.fc = []; this.fcHold = false; this.fcSpan = 0; }
    this.outlook=undefined;
    this.paused = p; this.planned.clear();
    if (!p) delete this.tst.pauseContact;
    if (p) for (const u of this.sim.player) if (u.alive && (u.queue?.length || u.jump || ((u.order === 'move' || u.order === 'attackmove') && u.path.length))) this.planned.add(u);
  }
  takeCommand(){
    if(!this.air)return;
    this.air.defeat=undefined;
    this.air.mode='free';
    this.ui.clearAim();
    this.setPaused(true);
    this.updateCoach();
  }
  togglePause() {
    if(this.air?.defeat)return;
    if(this.air?.mode==='lesson' && this.paused){
      this.updateCoach();
      if(this.coach?.btn!=='mode' && !this.coach?.free)return;
      this.air.lesson.execute();
      this.ui.clearAim();
    }
    if (this.coach?.pauseLesson) return;
    if(this.mission==='tut1' && this.paused && this.coach && this.coach.btn!=='mode' && !this.coach.free && !this.tst.pauseContact){
      this.ui.toast(this.coach.text);return;
    }
    this.setPaused(!this.paused);
    if (!this.paused) sfx.play('execute');
  }
  selectSquad(units: Unit[]) {
    if (units.length !== this.selected.length || units.some(u => !this.selected.includes(u))) sfx.play('select');
    this.selected = units;
  }

  private focusInset(u: Unit | undefined, pickup = false) {
    const scale = this.zoom * UIS;
    if (pickup) return Math.ceil(40 + 10 * scale);
    // Include the outermost pulse and a few pixels of clearance at the screen edge.
    return u ? Math.ceil(rimRadius(u,1/scale)*scale)+21 : 60;
  }

  // Reserve vertical clearance for the unit and its health bar.
  private focusHeight(unit?: Unit) {
    return unit?.satelliteOf || unit?.kind === 'turret' ? 58 : unit?.kind === 'mech' && unit.cls === 'Heavy' ? 121 : unit?.name === 'Warden' || unit?.name === 'Raider' ? 96 : 84;
  }

  private drawFocus(at: {x:number; y:number} | undefined, alpha: number) {
    const frame = this.ui?.portrait?.focusMark;
    if (!frame) return;
    if (frame.hidden === !!at) frame.hidden = !at;
    if (!at) return;
    const pickup = !!this.coach?.pickup, cover = !!this.coach?.coverMark;
    frame.classList.toggle('cover-focus', cover);
    frame.classList.toggle('salvage-focus', pickup);
    const unit = pickup || cover ? undefined : at as Unit;
    frame.classList.toggle('enemy-focus', unit?.team === 'enemy');
    const pos = pickup ? salvagePoint(at) : unit ? toScreen(unit.px+(unit.x-unit.px)*alpha,unit.py+(unit.y-unit.py)*alpha) : toScreen(at.x,at.y);
    const origin = this.toWorldPx(0,0), scale = this.zoom * UIS;
    const x = Math.round((pos.x-origin.x)*scale), y = Math.round((pos.y-origin.y)*scale);
    const px=1/scale;
    const r=unit ? rimRadius(unit,px) : salvageRadius(px);
    const half=cover ? 22 : Math.ceil(r*scale+18);
    const above=Math.ceil(half/2), below=above;
    if (unit || pickup) {
      // Mask against the unit sprites while keeping the cue legible on the terrain.
      const beat=cueBeat(this.time.now,this.reducedMotion.matches);
      this.coverOverlay.begin(pos,r,px);
      const pen=this.coverLayer(pos.y-.1);
      if (pickup) salvageCue(pen,pos,px,beat);
      else selectCue(pen,pos,px,r,beat);
      this.coverOverlay.end();
    }
    const placement = [x,y,half,above,below].join(',');
    if (frame.dataset.placement === placement) return;
    frame.dataset.placement = placement;
    frame.style.width = (half*2)+'px';
    frame.style.height = (above+below)+'px';
    frame.style.transform = `translate(${x-half}px,${y-above}px)`;
  }

  // guided training: keep the instruction up to date; a new part can stop time and turn the camera to what it is about
  updateCoach(skipping = false) {
    if (!this.tut?.coach || this.briefing || this.sim.result) { this.coach = null; return; }
    const was: number = this.tst.part ?? 0, coach = this.tut.coach;
    const read = (part: number) => coach(this.sim, { paused: this.paused, selected: this.live(), scanning: this.ui?.mode==='ping', armed: this.ui?.mode === 'ability' ? this.ui.abUnit : null }, part, this.tst);
    const previous = this.coach, c = read(was);
    this.coach = c;
    if (c.part === was && (c.step ?? '') === (this.tst.step ?? '')) {
      if (skipping) return;
      // a turn of the camera waits until the panel shows its new text, so it can centre on the map left clear below it
      if (this.tst.look) {
        if (this.time.now < this.tst.lookT) return;
        const p = toScreen(this.tst.look.x, this.tst.look.y), cam = this.cameras.main, top = this.ui?.portrait ? this.ui.portrait.coachBottom() / UIS : 0;
        // Clamp the pan so the tap target clears the HUD. Never rescale the battlefield.
        const subject = c.frameWaypoint ?? c.frameWith ?? (c.frameTarget || c.groundMark ? c.at : undefined);
        if (subject && this.ui.portrait) {
          const target = toScreen(subject.x, subject.y), scale = this.zoom*UIS;
          // Give the second waypoint a few pixels of tolerance for rounding at the screen edges.
          const inset = c.frameWaypoint ? 34 : c.coverMark || c.groundMark ? 32 : this.focusInset(c.pickup ? undefined : subject as Unit, c.pickup);
          const half = Math.max(0,cam.width/RES/2-inset)/scale;
          p.x = Phaser.Math.Clamp(p.x, target.x-half, target.x+half);
          const room = (this.ui.stackTop-top)*UIS;
          // A distant tank has no tap marker during recon. Allow room for
          // its health bar while keeping the scout below it on short screens.
          const topInset = c.frameWaypoint || c.coverMark || c.groundMark ? 56 : c.btn?.startsWith('card') ? this.focusHeight(subject as Unit)*scale+76
            : c.frameWith?.kind === 'tank' ? 44*scale+5 : this.focusHeight(subject as Unit)*scale+48;
          const margin = Math.min(room-42,c.pickup ? 112 : topInset);
          const bottomInset = c.frameWaypoint ? 44 : 40;
          p.y = Phaser.Math.Clamp(p.y, target.y-(room/2-bottomInset)/scale, target.y+(room/2-margin)/scale);
        }
        this.tst.look = null;
        cam.pan(p.x, p.y + (cam.height / DPR - this.ui.stackTop - top) / (2 * this.zoom), 600, 'Sine.easeInOut');
        return;
      }
      // bring what to tap clear of the panels and the screen edges when it changes
      const key = c.at ? `${c.text}${Math.round(c.at.x)},${Math.round(c.at.y)}` : '';
      if (this.cameras.main.panEffect.isRunning) return;
      if (key && key !== this.tst.at && this.ui?.portrait) {
        const cam = this.cameras.main, q = toScreen(c.at!.x, c.at!.y), o = this.toWorldPx(0, 0);
        const x = (q.x - o.x) * this.zoom * UIS, y = (q.y - o.y) * this.zoom * UIS, W = cam.width / RES;
        const head = this.ui.portrait.coachBottom(), foot = this.ui.stackTop * UIS;
        const edge = c.coverMark || c.groundMark ? 32 : c.frameTarget ? this.focusInset(c.pickup ? undefined : c.at as Unit, c.pickup)-1 : 60;
        const unit = c.btn?.startsWith('card') ? c.at as Unit : undefined;
        const height = this.focusHeight(c.at as Unit)*this.zoom*UIS;
        const margin = Math.min(foot-head-42, c.coverMark || c.groundMark ? 56 : c.pickup ? 112 : c.frameTarget ? height+48 : unit ? height+76 : 70);
        const dx = x < edge ? x - edge : x > W - edge ? x - W + edge : 0;
        const dy = y < head + margin ? y - head - margin : y > foot - 40 ? y - foot + 40 : 0;
        if (dx || dy) cam.pan(cam.midPoint.x + dx / this.zoom / UIS, cam.midPoint.y + dy / this.zoom / UIS, 300, 'Sine.easeOut');
      }
      this.tst.at = key;
      return;
    }
    if(this.mission==='tut0'&&!this.tst.reviewed){
      if(c.part!==was)milestone('lesson'+c.part);
      if(c.part===2&&c.step==='loot')milestone('turretDown');
    }
    this.tst.part = c.part; this.tst.step = c.step ?? ''; this.tst.at = '';
    // A player can arm Kestrel's jets between venting and the Warlord's shutdown.
    if (c.part !== was && was >= 9 && this.ui?.mode === 'ability' && !this.ui.dragCast &&
        this.ui.abUnit !== c.select) this.ui.clearAim();
    if (c.pause) this.setPaused(true); else if (c.run) this.setPaused(false);
    if (c.select?.alive) this.selected = [c.select];
    if (c.pause || c.run || c.select) this.coach = read(c.part);
    // Rapid taps can arrive before the initial pan starts. Leave it scheduled.
    if (c.frameWaypoint && previous?.frameWaypoint === c.frameWaypoint && previous.look === c.look) return;
    this.tst.look = c.look ?? null; this.tst.lookT = this.time.now + 90;
  }
  // a tap near the coach's marker counts as a tap on it
  coachSnap(p: { x: number; y: number }) { const a = this.coach?.at; return a && Math.hypot(a.x - p.x, a.y - p.y) < 1.6 ? { x: a.x, y: a.y } : p; }
  // plan mode = paused; mechs given an order since entering it get further taps as waypoints
  planned = new Set<Unit>();
  get speedLabel() { return this.speed + '×'; }
  get nextSpeed() { return GAME_SPEEDS[(GAME_SPEEDS.indexOf(this.speed) + 1) % GAME_SPEEDS.length]; }
  cycleSpeed() { this.speed = this.nextSpeed; }

  // ---------- gestures ----------
  activePtrs() { return this.input.manager.pointers.filter(p => p.isDown && !this.uiPointers.has(p.id)); }
  onDown(p: Phaser.Input.Pointer) {
    if (this.coach?.pauseLesson || this.air?.defeat || this.ui.isOver(p.x / DPR, p.y / DPR) || this.sim.result) { this.uiPointers.add(p.id); return; }
    this.beaconPress = undefined;
    if (reviewBuild) leaveReviewStep();
    this.reviewHeld = false;
    this.hoverTile = null;
    this.groundTouch = undefined;
    const ps = this.activePtrs();
    if (ps.length >= 2) {
      this.g = 'pinch';
      this.pinch0 = Phaser.Math.Distance.Between(ps[0].x, ps[0].y, ps[1].x, ps[1].y); this.zoom0 = this.zoom;
      return;
    }
    // armed ability: the finger aims (preview follows), release uses it
    if ((this.ui.mode === 'ability' && this.ui.abUnit) || this.ui.mode === 'ping') { this.g = 'aim'; this.ui.aim = this.aimPoint(p); return; }
    if (this.ui.mode==='move') this.beaconPress=this.ui.beacons?.hit(p.x,p.y);
    if (p.wasTouch && !this.beaconPress) {
      const e = this.unitAt(p.x, p.y);
      if (e && e.team === 'enemy' && e.alive) { this.hover = e; this.hoverT = 2; }
      if (!e && this.ui.mode === 'move' && this.live().length) this.groundTouch = p;
    }
    this.g = 'pending'; this.downAt = { x: p.x, y: p.y }; this.downT = this.time.now;
    this.startScroll = { x: this.cameras.main.scrollX, y: this.cameras.main.scrollY };
    this.drawn = [];
  }
  onMove(p: Phaser.Input.Pointer) {
    // mouse hover aims too
    if (!p.isDown && this.ui.mode !== 'ability' && this.ui.mode !== 'ping') { const e = this.ui.isOver(p.x / DPR, p.y / DPR) ? null : this.unitAt(p.x, p.y); this.hover = e && e.team === 'enemy' && e.alive ? e : null; this.hoverT = 0; this.hoverTile = p.wasTouch || this.ui.isOver(p.x / DPR, p.y / DPR) ? null : this.pickWorld(p.x, p.y); }
    if (!p.isDown && (this.ui.mode === 'ability' || this.ui.mode === 'ping') && !this.ui.dragCast) { this.ui.aim = this.ui.isOver(p.x / DPR, p.y / DPR) ? null : this.aimPoint(p); return; }
    if (this.uiPointers.has(p.id) || !p.isDown) return;
    if (this.g === 'aim') { this.ui.aim = this.aimPoint(p); return; }
    const cam = this.cameras.main;
    if (this.g === 'pinch') {
      const ps = this.activePtrs(); if (ps.length < 2) return;
      // two fingers just pan (zoom is fixed)
      const mid = { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2 };
      const pm = { x: (ps[0].prevPosition.x + ps[1].prevPosition.x) / 2, y: (ps[0].prevPosition.y + ps[1].prevPosition.y) / 2 };
      cam.scrollX -= (mid.x - pm.x) / (this.zoom * DPR) / 2; cam.scrollY -= (mid.y - pm.y) / (this.zoom * DPR) / 2;
      return;
    }
    const moved = Phaser.Math.Distance.Between(p.x, p.y, this.downAt.x, this.downAt.y) / DPR;
    if (this.g === 'pending' && moved > MOVE_PX) {
      // dragging that starts on the selected mech draws a path; anywhere else pans
      const hit = !this.beaconPress && this.unitAt(this.downAt.x, this.downAt.y);
      this.g = hit && this.selected.includes(hit) && hit.alive ? 'path' : 'pan';
    }
    if (this.g === 'pan') {
      cam.setScroll(this.startScroll.x - (p.x - this.downAt.x) / (this.zoom * DPR), this.startScroll.y - (p.y - this.downAt.y) / (this.zoom * DPR));
    } else if (this.g === 'path') {
      const w = this.pickWorld(p.x, p.y), last = this.drawn[this.drawn.length - 1];
      if (!last || Math.hypot(w.x - last.x, w.y - last.y) > 0.6) this.drawn.push(w);
    }
  }
  toggleSignal(u: Unit) {
    if (!this.sim.map.watchRadar || u.kind!=='radar' || !u.alive) return;
    if(u.satelliteOf && !this.sim.units.some(h=>supplies(h,u) && powered(this.sim.units,h))) {
      this.ui.toast('Turn on the hub first'); return;
    }
    u.signalOff=!u.signalOff;
  }
  onUp(p: Phaser.Input.Pointer) {
    if (this.uiPointers.has(p.id)) { this.uiPointers.delete(p.id); return; }
    if (this.g === 'pinch') {
      if (this.activePtrs().length < 2) this.g = 'none';
      return;
    }
    this.groundTouch = undefined;
    const cam = this.cameras.main;
    if (p.wasCanceled || p.x < 0 || p.y < 0 || p.x >= cam.width || p.y >= cam.height || this.ui.isOver(p.x / DPR, p.y / DPR)) {
      if (this.g === 'aim') this.ui.clearAim();
      this.g = 'none'; this.drawn = [];
      return;
    }
    if(this.air?.mode==='demo'||this.air?.defeat){this.g='none';this.drawn=[];return}
    if (this.sim.map.watchRadar) {
      const hit=this.g==='pending' && this.unitAt(p.x,p.y);
      if(hit) this.toggleSignal(hit);
      this.g='none'; return;
    }
    if (this.g === 'aim') {
      const u = this.ui.abUnit, a = this.aimPoint(p), ping = this.ui.mode === 'ping';
      this.ui.mode = 'move'; this.ui.abUnit = null; this.ui.aim = null; this.g = 'none';
      if (ping) this.castPing(a.x, a.y); else if (u) this.castAt(u, a.x, a.y);
      return;
    }
    if (this.g === 'place') {
      // Sliding past a unit or a patrol waypoint must not change the order type.
      if (this.ui.mode === 'move' && this.live().length && !this.sim.result)
        this.command('move', this.coachSnap(this.pickWorld(p.x,p.y)));
    } else if (this.g === 'pending') {
      // An expired warning still consumes its tap. Never issue a move behind it.
      if (this.beaconPress) this.ui.beacons?.focus(this.beaconPress);
      else this.tap(p.x, p.y);
    } else if (this.g === 'path' && this.live().length && this.drawn.length) {
      const pts = this.drawn.filter((_, i) => i % 2 === 1 || i === this.drawn.length - 1);
      const end = pts.pop()!;
      if (this.ui.mode === 'fire') this.ui.clearAim();
      this.groupMove(end.x, end.y, pts);
    }
    this.g = 'none'; this.drawn = [];
  }
  // frontmost standing building whose drawn box is under the finger
  buildingAtScreen(sx: number, sy: number) {
    const w = this.toWorldPx(sx, sy);
    let best: Bld | null = null;
    for (const b of this.blds) {
      if (!b.img.visible || w.x < b.l || w.x > b.r || w.y < b.top + 4 || w.y > b.base) continue;
      // above the two lower edges of the footprint
      const lim = w.x < b.bx ? b.base - (b.bx - w.x) / 2 : b.base - (w.x - b.bx) / 2;
      if (w.y > lim || !hitsGarrison(b.img, w.x, w.y) || !hitsDock(b.img,w.x,w.y)) continue;
      if (!best || b.y > best.y) best = b;
    }
    return best;
  }
  pickWorld(sx: number, sy: number) { const w = this.toWorldPx(sx, sy); return toWorld(w.x, w.y); }
  // forgiving hit test: nearest unit body within ~34 css px of the finger
  unitAt(sx: number, sy: number) {
    const w = this.toWorldPx(sx, sy), r = 34 / this.zoom;
    let best: Unit | null = null, bd = r;
    for (const u of this.sim.units) {
      if (u.rise || (u.team === 'enemy' && (!u.alive || !this.seen(u)))) continue;
      const s = toScreen(u.x, u.y);
      // Both the dish and its base should accept a tap even at close zoom.
      if(u.kind==='roost' && Math.hypot(w.x-s.x,2*(w.y-s.y+10))<83)return u;
      const height=u.kind==='radar' ? Math.max(8,Math.min(u.satelliteOf?40:56,s.y-w.y)) : 26;
      const d = Math.hypot(s.x - w.x, s.y - height - w.y);
      if (d < bd) { bd = d; best = u; }
    }
    // At close zoom the Bastion roof and tank tracks can extend outside
    // the normal hit radius. Only accept visible, live silhouettes.
    if(!best) for(const v of this.views) {
      if(!v.u.alive || v.u.rise)continue;
      if(((v.u.name==='Bastion' || (v.u.team==='enemy' && this.seen(v.u))) && v.hunter?.covers(w.x,w.y)) ||
         (v.tank && this.seen(v.u) && v.tank.covers(w.x,w.y))) {
        best=v.u; break;
      }
    }
    // In training, count a near miss on a highlighted unit as a tap on its ring.
    // (it would otherwise be a move order to the ground beside it)
    const at = this.coach?.at;
    if (!best && at && 'hp' in at) {
      const s = toScreen(at.x, at.y), g = toWorld(w.x, w.y);
      if (Math.hypot(at.x - g.x, at.y - g.y) < 1.6 || (Math.abs(w.x - s.x) < r && w.y < s.y && w.y > s.y - 112)) best = this.sim.units.find(u => u === at) ?? null;
    }
    return best;
  }
  // A squad gets one confirmation. Each mech keeps its own pending badge.
  private confirmAttack(units:Unit[]) {
    if(units.some(u=>u.holdFire && u.weapons.length))
      this.ui.toast('Hold Fire lifts in range.', 'attack');
  }
  targetEnemy(u: Unit) {
    const sel = this.live();
    for (const m of sel) {
      this.sim.designate(m,u,this.paused && this.planned.has(m));
      if (this.paused) this.planned.add(m);
    }
    this.sim.setPace(sel);
    this.confirmAttack(sel);
    u.active = true;
  }
  // Anonymous pips have the same move gesture. Never read a hidden unit's
  // current coordinates to resolve a tap on its satellite return.
  private pingAt(point:{x:number;y:number}) {
    let nearest, distance=Infinity;
    for(const [id,pip] of this.sim.pips) {
      const unit=this.sim.units.find(u=>u.id===id);
      if(!unit || this.seen(unit))continue;
      const p=toScreen(pip.x,pip.y);
      const d=Math.hypot(point.x-p.x,point.y-p.y+18)*this.zoom*UIS;
      if(d<=14 && d<distance){nearest=pip;distance=d;}
    }
    return nearest;
  }
  tap(sx: number, sy: number) {
    if(this.wingView && this.sim.wing && this.ui.mode==='move' && !this.onCoachMark(sx,sy)){
      const target=this.wingView.pick(this.toWorldPx(sx,sy),Math.max(30,24/(this.zoom*UIS)));
      if(target){
        const guns=this.live().filter(canIntercept);
        if(!guns.length)this.ui.toast('Select a mech with an active laser or autocannon.');
        for(const u of guns)this.sim.designate(u,target);
        this.confirmAttack(guns);
        return;
      }
    }
    const r=this.sim.raid;
    if(r&&!r.ended&&this.ui.mode==='move'&&!this.onCoachMark(sx,sy)){
      const d=this.switches?.pick(this.toWorldPx(sx,sy),24/(this.zoom*UIS));
      if(d){
        const shooters=this.live().filter(canIntercept);
        if(!shooters.length)this.ui.toast('Select a mech with an active laser or autocannon.');
        for(const u of shooters)this.sim.designate(u,d);
        this.confirmAttack(shooters);
        return;
      }
    }
    // A marker sits above the world. Resolve it before the generous unit
    // tap radius so a nearby mech cannot steal the move or change selection.
    const action=this.ui.mode;
    const sos=this.mission==='tut1' && action==='move' && strandedWarden(this.sim,this.canalOverview)==='reported';
    if((sos || this.sim.lastSeen.size || this.sim.pips.size) && (action==='move'||action==='attackmove'||action==='fire')) {
      const point=this.toWorldPx(sx,sy);
      const last=reportAt(this.sim.lastSeen,point,this.zoom*UIS) ?? this.contacts.poseAt(point)
        ?? this.pingAt(point) ?? (sos && pinDistance(marks.SOS,point,this.zoom*UIS)<=14 ? marks.SOS : undefined);
      if(last && this.live().length) {
        this.ui.mode='move';
        this.command(action,{x:last.x,y:last.y});return;
      }
    }
    if (this.repairView && action==='move' && this.live().length) {
      const rig=this.repairView.rig;
      if (rig.near(this.pickWorld(sx,sy))) {
        this.groupMove(rig.center.x,rig.center.y);
        this.mark(rig.center.x,rig.center.y,0x8fe388);
        return;
      }
    }
    if (this.terminalView && action==='move' && this.live().length) {
      const cell=this.pickWorld(sx,sy);
      const t=this.mission==='checkpoint' ? this.tst.checkpoint.padAt(cell) : this.terminalView.trial.terminal;
      if (t?.onPad(cell) && !(this.garageView && t.complete)) {
        this.groupMove(t.pad.x,t.pad.y);
        return;
      }
    }
    if (this.patrolSelf(sx, sy)) return;
    // guided training: a tap on the coach's marker is a move there, even with a mech standing right next to it
    const at = this.coach?.at, g = this.pickWorld(sx, sy), marked = !!at && !('hp' in at) && this.live().length > 0 && Math.hypot(at.x - g.x, at.y - g.y) < 0.8;
    const u = marked ? null : this.unitAt(sx, sy);
    if (u && u.team === 'player' && u.alive) {
      if (this.ui.mode === 'fire') this.ui.clearAim();
      this.selectSquad([u]); return;
    }
    const sel = this.live(); if (!sel.length) return;
    const mode = this.ui.mode; this.ui.mode = 'move';
    if (u && u.team === 'enemy') { this.targetEnemy(u); return; }
    if (mode === 'fire') {
      // The existing location command is the sole entry point. Unit taps
      // and last-known contacts have already resolved above.
      if(this.district?.length && this.sim.map.theme==='garrison'){
        this.demolition??=new MissionCity(this);
        if(this.demolition.assign(sel,this.toWorldPx(sx,sy)))return;
      }
      const bl = this.buildingAtScreen(sx, sy);
      this.command('fire', bl ? { x: bl.b.x + bl.b.w / 2, y: bl.b.y + bl.b.d / 2 } : this.pickWorld(sx, sy));
      return;
    }
    let w = this.coachSnap(g);
    if (mode === 'move' && this.patrolTap(sx, sy)) return;
    // Resolve taps on the offset gear or its ground ring to the pickup center.
    if (mode === 'move' && !marked) {
      const p = this.toWorldPx(sx, sy);
      let best = Infinity;
      for (const c of this.sim.crates) {
        const img = this.crateViews.get(c.id);
        if (!img?.visible) continue;
        const dx = Math.abs(p.x - img.x), dy = p.y - img.y;
        if ((dx <= 23 && dy >= -31 && dy <= 13) || Math.hypot(dx,2*dy)<=salvageRadius(1/(this.zoom*UIS))+2) {
          const d = Math.hypot(dx, dy + 8);
          if (d < best) { w = { x: c.x, y: c.y }; best = d; }
        }
      }
    }
    if (mode === 'attackmove') { this.command('attackmove', w); return; }
    this.groupMove(w.x, w.y);
  }
  // a tap (or move order) on a waypoint of a selected mech's own route turns that route into a patrol loop:
  // from the tapped point through the rest of the route and back again, until it gets another order
  patrolTap(sx: number, sy: number) {
    // guided training: a tap on the coach's marker is always the coached move, even where it lands on a waypoint
    if (this.onCoachMark(sx, sy) && !(this.mission==='tut1' && [7,30].includes(this.coach!.part))) return false;
    const sel = this.live(), wp = this.toWorldPx(sx, sy), r = 26 / this.zoom;
    let hit = -1, hn = 0, bd = r;
    for (const m of sel) this.sim.routePts(m).forEach((p, i, a) => { const q = toScreen(p.x, p.y), d = Math.hypot(q.x - wp.x, q.y - wp.y); if (d < bd) { bd = d; hit = i; hn = a.length; } });
    if (hit < 0) return false;
    // the squad's routes run side by side, so the same point on each mech's route counts as tapped
    let n = 0;
    for (const m of sel) if (this.sim.routePts(m).length === hn && this.sim.loopFrom(m, hit)) { n++; if (this.paused) this.planned.add(m); }
    if (!n) return false;
    this.patrolSet(sel.find(m => m.loop)!.loop!);
    return true;
  }
  // tapping the one selected mech again (Plan or Execute) makes where it stands a patrol point of its route.
  // Works in every level; in guided training only a tap the coach isn't asking for (its marker is elsewhere).
  patrolSelf(sx: number, sy: number) {
    const sel = this.live(), m = sel[0];
    if (this.ui.mode !== 'move' || sel.length !== 1 || this.coach?.at === m || this.onCoachMark(sx, sy) || this.unitAt(sx, sy) !== m || !this.sim.loopHere(m)) return false;
    if (this.paused) this.planned.add(m); this.patrolSet(m.loop!); return true;
  }
  onCoachMark(sx: number, sy: number) { const at = this.coach?.at; if (!at) return false; const g = this.pickWorld(sx, sy); return Math.hypot(at.x - g.x, at.y - g.y) < 1.6; }
  patrolSet(L: { x: number; y: number }[]) {
    for (const p of L) this.mark(p.x, p.y, 0x8fe388);
    this.ui.toast(`Patrol: ${L.length === 2 ? 'back and forth between 2 points' : `looping ${L.length} points`}`);
  }
  stopSelected() {
    for (const m of this.live()) { this.sim.orderStop(m); this.planned.delete(m); }
    this.planner.cancel();
    this.fcKey = ''; this.fc = []; this.fcSpan = 0; this.fcClock = 0; this.fcHold = false;
  }
  command(kind: 'attackmove' | 'stop' | 'move' | 'fire', w: { x: number; y: number }) {
    const sel = this.live(); if (!sel.length) return;
    if (kind === 'stop') this.stopSelected();
    else if (kind === 'fire') { for (const m of sel) { m.queue = []; this.sim.orderFire(m, w.x, w.y); } this.mark(w.x, w.y, 0xff5a36); }
    else this.groupMove(w.x,w.y,[],kind!=='move');
  }
  // A tap inside the tutorial ring gets the same landing as the preview.
  jumpAim(x: number, y: number) {
    const p = this.pickWorld(x,y), c = this.coach;
    return c?.groundMark === 'jump' && c.at && Math.hypot(p.x-c.at.x,p.y-c.at.y)<.8 ? c.at : p;
  }
  aimPoint(p: Phaser.Input.Pointer) {
    return this.aimAt(p.x,p.y,p.wasTouch, this.ui.dragCast);
  }
  aimAt(x:number,y:number,touch:boolean,drag:boolean) {
    const u=this.ui.mode==='ability'?this.ui.abUnit:null;
    if (u?.ability==='jump') return this.jumpAim(x,y);
    const under=this.pickWorld(x,y);
    const raised=touch ? this.pickWorld(x,y-(drag?44*RES:56*DPR)) : under;
    if(u?.ability==='smoke'){
      const at=this.coach?.at;
      if(at && this.coach?.groundMark && Math.hypot(under.x-at.x,under.y-at.y)<.72)return at;
      const aimed=smokeAim(u,under,this.unitAt(x,y)===u,drag?raised:under);
      if(onSelf(u,aimed))return aimed;
      if(this.coach?.at && this.onCoachMark(x,y))return this.coachSnap(under);
      return this.coachSnap(aimed);
    }
    return this.onCoachMark(x,y)?this.coachSnap(under):this.coachSnap(raised);
  }
  // sprites for a unit; also called for units that join mid-mission (dropship reinforcements)
  addView(u: Unit) {
    const team = u.team;
    const shadow = this.add.image(0, 0, 'shadow').setDepth(-50).setScale(u.kind === 'tank' ? 1.5 : 1.3);
    const relay = u.kind === 'radar';
    const drum = u.kind === 'turret' && this.textures.exists(DRUM_TURRET);
    const floorSentry = drum && u.group === 'checkpoint' && this.textures.exists(S3_KEY);
    const lowKey = u.satelliteOf ? POST_TEXTURE : relay ? RELAY_TEXTURE : u.kind === 'mech' ? `legs_${team}_0` : u.kind === 'tank' ? 'hull_0' : drum ? DRUM_TURRET : 'tbase';
    const highKey = relay ? RELAY_TEXTURE : u.kind === 'mech' ? `torso_${team}_0` : u.kind === 'tank' ? 'tturret_0' : drum ? DRUM_TURRET : 'tgun_0';
    const low = this.add.image(0, 0, lowKey, relay && !u.satelliteOf ? RELAY_BASE : drum ? DIRS : undefined).setOrigin(SPR_CX / SPR, SPR_CY / SPR);
    const high = this.add.image(0, 0, highKey, relay || drum ? 0 : undefined).setOrigin(SPR_CX / SPR, SPR_CY / SPR);
    const k = this.scaleOf(u); low.setScale(k); high.setScale(k); shadow.setScale(shadow.scaleX * k);
    // The drum sits directly on its footing. Keep the contact patch close to
    // the casting and match the warm, light shadow of the surrounding cover.
    if (relay || u.kind === 'turret') shadow.setScale(.93 * k, 1.04 * k).setTintFill(0x35251d).setAlpha(.48);
    if (floorSentry) {
      low.setTexture(S3_KEY,SEAT).setScale(.5).setOrigin(.5,2/3);
      high.setTexture(S3_KEY,headFrame(u.torso,0)).setScale(.5).setOrigin(.5,2/3);
      shadow.setAlpha(0); // The square footing includes a contact shadow.
    }
    const hunter = u.name === 'Raider' ? new Hunter(this, low, high, false, RAIDER)
      : u.name === 'Jackal' ? new Hunter(this, low, high, false, 'jackal/g2')
      : u.name === 'Warlord' ? new Hunter(this, low, high, false, u.weapons.some(w=>w.itemId==='pc14')?'warlord/pc14':'warlord/w1')
      : u.team !== 'player' ? undefined
      : u.name === 'Warden' ? new Hunter(this, low, high)
      : u.name === 'Kestrel' ? new Hunter(this, low, high, false, 'kestrel/k02')
      : u.name === 'Bastion' ? new Hunter(this, low, high, false, 'bastion/h1-07a') : undefined;
    if (hunter) shadow.setVisible(false);
    const tank = u.kind === 'tank' ? new TankView(this,low,high,u.cls==='Heavy') : undefined;
    const roost=u.kind==='roost'?new RoostView(this,u):undefined;
    this.views.push({ u, roost, shadow, low, high, hunter, tank, smokeT: 0 });
  }
  // ---------- ground hatch ----------
  // how far below the ground a mech on the lift is, as a (negative) lift in px; masks its sprites to the opening on the way
  riseLift(v: View, s: { x: number; y: number }) {
    const k = liftHeight(v.u.rise);
    if (k >= 1) { if (v.pit) { v.low.clearMask(); v.high.clearMask(); v.pit.destroy(); v.pit = undefined; } return 0; }
    if (!v.pit) {
      const rx = HATCH_R * TW, ry = rx / 2;
      v.pit = this.make.graphics({}, false);
      v.pit.fillStyle(0xffffff).fillPoints([{ x: s.x - rx, y: s.y - 400 }, { x: s.x + rx, y: s.y - 400 }, { x: s.x + rx, y: s.y }, { x: s.x, y: s.y + ry }, { x: s.x - rx, y: s.y }], true);
      const m = v.pit.createGeometryMask(); v.low.setMask(m); v.high.setMask(m);
    }
    return -PIT_DEPTH * (1 - k);
  }
  // two steel doors in the ground. They slide apart over a lit shaft, and the lift comes up to fill the gap
  drawHatch(gg: Phaser.GameObjects.Graphics) {
    const h = this.sim.map.hatch,art=this.desertHatch,pit=this.desertShaft;
    pit?.clear();
    if (!h || !this.tileState(h.x,h.y)){art?.setVisible(false);return;}
    // The shaft and lift use the original geometry and timings. A rendered
    // top layer replaces the flat hatch doors but never clips the mech mask.
    const g=art&&pit?pit:gg;
    const R = HATCH_R, P = (dx: number, dy: number, down = 0) => { const q = toScreen(h.x + dx, h.y + dy); return { x: q.x, y: q.y + down }; };
    const quad = (x0: number, y0: number, x1: number, y1: number, c: number, down = 0) => { g.fillStyle(c, 1); g.fillPoints([P(x0, y0, down), P(x1, y0, down), P(x1, y1, down), P(x0, y1, down)], true); };
    const u = this.sim.units.find(q => q.rise), up = !u && this.sim.player.length > (this.tut?.squad.length ?? 9);
    const t = u ? RISE.secs - u.rise! : 0, open = u ? Phaser.Math.Easing.Sine.InOut(Math.min(1, t / RISE.open)) : up ? 1 : 0;
    const down = PIT_DEPTH * (1 - (u ? liftHeight(u.rise) : up ? 1 : 0));
    if(art&&pit)art.setVisible(true).setFrame(Math.round(open*8));
    // Fallback rim for other training maps and missing sprite assets.
    if(!art){
    quad(-R - 0.16, -R - 0.16, R + 0.16, R + 0.16, 0x23282b);
    for (let i = -4; i < 4; i++) for (const [a, b] of [[-R - 0.13, -R - 0.02], [R + 0.02, R + 0.13]]) {
      if (i % 2) continue; const c0 = i * R / 4, c1 = (i + 1) * R / 4;
      quad(c0, a, c1, b, 0xe0a63a); quad(a, c0, b, c1, 0xe0a63a);
    }
    }
    quad(-R, -R, R, R, 0x07090b);
    if (open > 0) {
      // the two far walls of the shaft, down to the lift (the near ones face away from the camera). The lift's plate is only
      // drawn where the opening shows it: its near corner is always hidden until it is almost up
      const f = Math.min(1, down / (R * TW)), m = -R + 2 * R * f; // the plate shows as a smaller diamond at the near end
      g.fillStyle(0x2c3338, 1); g.fillPoints([P(-R, -R), P(-R, R), P(m, R), P(m, m)], true);
      g.fillStyle(0x3a4349, 1); g.fillPoints([P(-R, -R), P(R, -R), P(R, m), P(m, m)], true);
      if(art){
        for(let j=1;j<6;j++){
          const pos=-R+(m+R)*j/6;
          const a=P(-R,pos),b=P(pos,m);g.lineStyle(1.4,0x20262a,.8);g.lineBetween(a.x,a.y,b.x,b.y);
          const c=P(pos,-R),d=P(m,pos);g.lineBetween(c.x,c.y,d.x,d.y);
        }
      }
      if (f < 1) {
        quad(m,m,R,R,0x4d565c);
        if(art&&R-m>.25){
          for(let t=m+.17;t<R-.09;t+=.22){
            const a=P(t,m+.08),b=P(t,R-.08);g.lineStyle(1.4,0x343b3e,.85);g.lineBetween(a.x,a.y,b.x,b.y);
          }
        }
        g.lineStyle(2, 0xe0a63a, 0.9); g.strokePoints([P(m + 0.12, m + 0.12), P(R - 0.12, m + 0.12), P(R - 0.12, R - 0.12), P(m + 0.12, R - 0.12)], true, true);
      }
    }
    if (!art && open < 1) for (const s of [-1, 1]) {
      const a = s * R * open, b = s * R; quad(Math.min(a, b), -R, Math.max(a, b), R, s < 0 ? 0x59636a : 0x525c63);
      const e0 = P(a, -R), e1 = P(a, R); gg.lineStyle(3, 0xe0a63a, 1); gg.lineBetween(e0.x, e0.y, e1.x, e1.y);
      const m = P((a + b) / 2, 0); gg.lineStyle(1.5, 0x3a4349, 1); gg.strokeEllipse(m.x, m.y, 16, 8);
    }
    // warning lights at the corners flash until the lift has locked
    const on = !!u && Math.floor(this.time.now / 220) % 2 === 0;
    for (const [i, [dx, dy]] of [[-1, -1], [1, -1], [1, 1], [-1, 1]].entries()) {
      const q = P(dx * (R + 0.08), dy * (R + 0.08)), lit = u && on === (i % 2 === 0);
      if (lit) { gg.fillStyle(0xff7a2a, 0.28); gg.fillEllipse(q.x, q.y, 58, 29); }
      gg.fillStyle(lit ? 0xffc24a : up ? 0x8fe388 : 0x6b4a20, 1); gg.fillCircle(q.x, q.y - 3, 4);
    }
  }
  private abilityOrigin(u: Unit) {
    return this.paused && this.planned.has(u) ? { ...u, ...this.planEnd(u) } : u;
  }
  // use an ability now, or in Plan add it to the mech's queue after what it already has planned
  castAt(u: Unit, x: number, y: number) {
    // Ground orders in Plan follow the route. A tap on Warden himself
    // screens his current position immediately, preserving that entire route.
    if(coversCaster(u,{x,y},SMOKE.radius)){
      if(!this.sim.useAbility(u,x,y))return false;
      this.mark(x,y,0x7fdcff);
      return true;
    }
    const t = this.sim.abilityTarget(this.abilityOrigin(u), x, y);
    if (u.ability === 'jump') {
      if (!t.ok) { this.ui.toast('No clear landing nearby'); return false; }
      // Reserve and mark the displayed pad, even if the tap was outside the ring.
      x = t.x; y = t.y;
    }
    if (this.paused && this.planned.has(u)) {
      this.sim.plan(u, { k: 'ability', x, y });
      this.mark(x, y, 0x7fdcff); return true;
    }
    if (!this.sim.useAbility(u, x, y)) return false;
    u.queue = []; if (this.paused) this.planned.add(u);
    this.mark(t.x, t.y, 0x7fdcff); return true;
  }
  // satellite ping: goes off at once, in Plan too (the scan itself only runs while time runs)
  castPing(x: number, y: number) {
    if (!this.sim.usePing(x, y)) return false;
    this.ui.pingFlash = 0.7; return true;
  }
  mark(x: number, y: number, c: number) { this.markers.push({ x, y, t: 0.9, c }); }
  live() { return this.selected.filter(u => u.alive); }
  scaleOf(u: Unit) { return u.kind === 'turret' ? DRUM_SCALE : chassisScale(u.cls); }
  // squad moves keep a loose wedge around the tapped point
  groupMove(x: number, y: number, via: { x: number; y: number }[] = [], attack = false) {
    if(this.mission==='tut1' && !attack && !via.length && this.live().length===1){
      const unit=this.live()[0],beat=this.coach?.part;
      if(unit===this.sim.player[0] && (beat===7||beat===30) && this.coach?.at &&
          Math.hypot(x-this.coach.at.x,y-this.coach.at.y)<1.6){
        const idx=this.sim.routePts(unit).findIndex(p=>Math.hypot(p.x-x,p.y-y)<1);
        if((idx>=0?this.sim.loopFrom(unit,idx):this.sim.loopHere(unit))){this.patrolSet(unit.loop!);return;}
      }
      const zone=zones[this.tst.secured];
      if(unit.name==='Warden' && zone?.radius && Math.hypot(x-pad.x,y-pad.y)<=pad.deck){
        x=pad.x; y=pad.y;
      }else if(unit.name==='Warden' && zone && inside({x,y},zone)){
        if(this.tst.secured===0){x=zone.center.x;y=zone.center.y;}
        else{x=Phaser.Math.Clamp(x,zone.x+.35,zone.x+2.65);y=Phaser.Math.Clamp(y,zone.y+.35,zone.y+1.65);}
      }
      if(this.tst.phase==='depot'){
        const point=unit.name==='Kestrel'?marks.scout:unit.name==='Bastion'?marks.support:null;
        if(point && Math.hypot(x-point.x,y-point.y)<.85){x=point.x;y=point.y;}
      }
    }
    // Test the actual tap before applying formation offsets or clearing orders.
    const selected = this.live();
    const blocked = selected.filter(u => tooNarrow(this.sim.map,u,x,y));
    if (blocked.length) {
      this.ui.toast('Too narrow for ' + blocked.map(u => u.name).join(', '));
      this.mark(x,y,0xff5a36);
      if (blocked.length===selected.length) return;
    }
    const sel = selected.filter(u => !blocked.includes(u)), offs = [[0, 0], [-1.2, 1.2], [1.2, -1.2], [1.3, 1.3]];
    sel.forEach((m, i) => {
      const o = sel.length > 1 ? offs[i % offs.length] : [0, 0];
      const f = i ? this.sim.freeSpot(x + o[0], y + o[1], m) : null;
      const tx = f ? f.x + .5 : x, ty = f ? f.y + .5 : y;
      if (this.paused && this.planned.has(m) && !via.length) this.sim.plan(m, { k: 'move', x: tx, y: ty, atk: attack });
      else { m.queue = []; if (attack) this.sim.orderAttackMove(m, tx, ty); else this.sim.orderMove(m, tx, ty, via); }
      if (this.paused) this.planned.add(m);
    });
    this.sim.setPace(sel);
    if (!blocked.length) this.mark(x,y,attack ? 0xff7a4a : 0x8fe388);
  }
  // jump jets: dotted flight arc from a to b (tile coords), the landing pad and the area the landing jars
  jumpArc(gg: Phaser.GameObjects.Graphics, a: { x: number; y: number }, b: { x: number; y: number }, col: number, al = 1) {
    const c = toScreen(a.x, a.y), q = toScreen(b.x, b.y), d = Math.hypot(b.x - a.x, b.y - a.y), hgt = 40 + (0.6 + d * 0.08) * 30;
    for (let k = 1; k < 24; k += 2) {
      const f = k / 24, x = c.x + (q.x - c.x) * f, y = c.y + (q.y - c.y) * f - jumpHeight(f) * hgt;
      gg.fillStyle(col, 0.9 * al); gg.fillCircle(x, y, 2.2);
    }
    gg.lineStyle(2, col, al); gg.strokeEllipse(q.x, q.y, 46, 23);
    gg.fillStyle(0xff7a4a, 0.18 * al); gg.fillEllipse(q.x, q.y, 1.4 * 2 * 45.25, 1.4 * 2 * 22.63);
    gg.lineStyle(2, 0xff7a4a, 0.8 * al); gg.strokeEllipse(q.x, q.y, 1.4 * 2 * 45.25, 1.4 * 2 * 22.63);
    return q;
  }
  // smoke: the cloud's footprint at a point
  smokeArea(gg: Phaser.GameObjects.Graphics, p: { x: number; y: number }, al = 1, ok = true) {
    const q = toScreen(p.x, p.y);
    gg.fillStyle(0xc9cfd4, 0.22 * al); gg.fillEllipse(q.x, q.y, SMOKE.radius * TW * Math.SQRT2, SMOKE.radius * TH * Math.SQRT2);
    gg.lineStyle(2, ok ? 0xe9ecef : 0xff5a36, 0.9 * al); gg.strokeEllipse(q.x, q.y, SMOKE.radius * TW * Math.SQRT2, SMOKE.radius * TH * Math.SQRT2);
  }
  // The timeline and all ground indicators share one forecast and playhead.
  outlook?:Outlook;
  private handoffs = new Handoffs();
  private justRewound = false;
  private planner = new Planner();
  updateForecast(dt: number) {
    // During a Dead Air explanation keep the real red tether on the
    // actual units. Predicted retargeting resumes with the next order.
    const observing=this.air && this.coach?.pauseLesson;
    if(observing)this.outlook=undefined;
    const on = this.paused && !this.sim.result && !observing;
    if (on) {
      // Check for edits before drawing. Closing a loop changes neither the
      // order type nor the destination, but it changes the preview immediately.
      const key = JSON.stringify(this.sim.player.filter(u => u.alive).map(u => [
        u.id, u.order, u.auto, u.beh, u.pace, u.holdFire, u.releaseOn, this.sim.wing?.locks[u.id], this.sim.raid?.locks[u.id], u.fire?.x, u.fire?.y,
        this.sim.pressureCap,u.held,u.heat,u.shutdown,u.over,u.evadeArmed, u.path, u.wps, u.loop, u.dest, u.target?.id, u.jump?.tx, u.jump?.ty,
        u.weapons.map(w => w.off ? 0 : w.rest ? 1 : w.charge ?? 2),
        u.queue?.map(q => q.k === 'attack' ? ['attack', q.t.id, q.releaseHold] : [q.k, q.x, q.y, q.k === 'move' && q.atk])
      ]));
      if (key !== this.fcKey) {
        // Keep a scrubbed moment while editing. A playing preview restarts.
        this.justRewound=false;
        this.fcKey = key;
        if (!this.fcHold) this.fcClock = 0;
        this.fc = [];
        this.fcSpan = 0;
        this.outlook=undefined;
        this.planner.request(this.sim, (plans,outlook) => {
          if (this.fcKey === key && this.paused) {
            this.fc = plans.filter(f => f.end > 0);
            this.fcSpan = planDuration(plans) || outlook?.end || 0;
            if (!this.fcSpan) { this.fcClock = 0; this.fcHold = false; }
            this.outlook=outlook;
          }
        });
      }
      const span = this.fcSpan;
      if (span > 0) {
        // play at the battle's normal pace, then rest a moment at the end before looping; the Plan timeline at the top
        // can hold the clock at any moment (scrubbing), and then the ghosts stay put there
        if (this.fcHold) {
          this.fcClock = Math.min(this.fcClock, span);
          this.justRewound=false;
        } else {
          const period=span+FORECAST_REST;
          const next=this.fcClock+dt*BASE_SPEED;
          this.fcClock=next%period;
          this.justRewound=next>=period || (this.justRewound && this.fcClock<.16);
        }
      }
    } else if (this.fcKey) { this.planner.cancel(); this.fcKey = ''; this.fc = []; this.fcHold = false; this.fcSpan = 0; }
  }
  // in Plan: the walk to its firing spot that an attack order calls for (step: place in the queue, -1 for the order under
  // way), or undefined when the mech will fire from where it already is
  attackWalk(u: Unit, step: number) { return this.paused ? this.fc.find(f => f.u === u)?.walks.find(w => w.step === step)?.path : undefined; }
  attackEnd(u: Unit, step: number) { const w = this.attackWalk(u, step); return w && w[w.length - 1]; }
  // where a mech ends up after its current order and everything queued behind it
  planEnd(u: Unit) {
    let at: { x: number; y: number } = u.jump ? { x: u.jump.tx, y: u.jump.ty } : u.dest ?? this.attackEnd(u, -1) ?? u;
    for (const [i, st] of (u.queue ?? []).entries()) {
      if (st.k === 'move') at = st;
      else if (st.k === 'attack') at = this.attackEnd(u, i) ?? at;
      else if (u.ability === 'jump') { const t = this.sim.abilityTarget({ ...u, x: at.x, y: at.y } as Unit, st.x, st.y); if (t.ok) at = { x: t.x, y: t.y }; }
    }
    return { x: at.x, y: at.y };
  }
  private trayOffset = 0;
  private radarField = new RadarField();
  private rangeFramed=false;
  private rangeBounds(lift:number) {
    // Phaser clamps the whole canvas, including the part behind the opaque order tray.
    // Keep the playable center pannable across the platform even on a very tall phone.
    const cam=this.cameras.main, hub=this.sim.map.awareness==='h1e'?toScreen(20.5,29):toScreen(28.5,28.5);
    const halfW=Math.max(620,cam.displayWidth/2+215);
    const halfH=cam.displayHeight/2+260;
    cam.setBounds(hub.x-halfW,hub.y+lift-halfH,2*halfW,2*halfH);
  }
  private frameRange(available?:number) {
    const {playerStart,spawns,practiceCamp}=this.sim.map;
    const center=practiceCamp??spawns[0];
    const p=toScreen(playerStart.x,playerStart.y), t=this.sim.map.awareness && this.sim.map.awareness!=='h1e'?toScreen(26.5,24.5):toScreen(center.x,center.y);
    // Include the rear rank without letting a later wave change the camera.
    const relay=spawns[0].type==='radar' && !practiceCamp;
    if(practiceCamp || relay)t.y=Math.min(...spawns.map(u=>toScreen(u.x,u.y).y));
    const h=this.scale.height/DPR;
    // Reserve the hint above and paused flag below. Never zoom as waves or orders change.
    const room=available===undefined ? h*.63 : available-(this.scale.height/RES<640?42:80)/UIS;
    let fit=.94,top=31;
    if(exercise().rings && !this.sim.map.awareness) {
      fit=Math.min(1.48,this.scale.width/DPR/288); top=12;
    }
    if(exercise().mission==='roost'&&!this.sim.map.awareness){fit=Math.min(1.54,this.scale.width/DPR/252);top=64;}
    if(relay) {
      // Frame all powered tiles on entry. Switching off a post must not move the camera.
      const tiles=signalTiles(this.sim.map,spawns.filter(s=>s.type==='radar'));
      let halfWidth=0;
      for(const tile of tiles) {
        const at=toScreen(tile.x,tile.y);
        halfWidth=Math.max(halfWidth,Math.abs(at.x-t.x)+TW/2);
        top=Math.max(top,t.y-at.y);
      }
      fit=Math.min(1.12,(this.scale.width/DPR-12)/(2*halfWidth));
      top/=2;
    }
    const maneuver=this.sim.map.awareness==='maneuver';
    this.setZoom(this.sim.map.awareness
      ? Math.max(.42,Math.min(1.38,room/(maneuver?330:305),this.scale.width/DPR/(maneuver?310:284)))
      : Math.min(fit,Math.max(practiceCamp ? .29 : .37,room/(p.y-t.y+(relay?2*top+90:exercise().mission==='roost'?207:168)))));
    const lift=available===undefined?0:this.focusY(0)+(this.scale.height/RES<640?19/UIS/this.zoom:0);
    this.rangeBounds(lift);
    const offset=this.sim.map.awareness==='h1e'?-26:maneuver?8:this.sim.map.awareness==='rescue'?-9:top;
    this.cameras.main.centerOn((p.x+t.x)/2,(p.y+t.y)/2-offset+lift);
  }
  frameRepair(detail:boolean) {
    if (!this.repairView) return;
    this.repairView.detail=detail;
    const cam=this.cameras.main, pad=this.repairView.rig.center;
    cam.panEffect.reset();
    const z=Math.max(.42,Math.min(detail?3.6:ZOOM,cam.width/DPR/168,Math.max(120,cam.height/RES-235)/249/UIS));
    this.setZoom(z);
    const p=toScreen(pad.x,pad.y);
    cam.centerOn(p.x,p.y+17+58/(z*UIS));
  }
  frameGarage(detail: boolean) {
    if (!this.garageView) return;
    this.garageView.detail=detail;
    const cam=this.cameras.main, pad=this.garageView.bay.terminal.pad;
    cam.panEffect.reset();
    // Leave room for the entire roof and Kestrel above the planning tray.
    const fit=Math.max(.51/UIS, (cam.height/RES-240)/319/UIS);
    const z=Math.min(detail ? 2.25 : ZOOM, cam.width/DPR/305, fit);
    this.setZoom(z);
    const p=toScreen(pad.x-1.43,pad.y+.18);
    cam.centerOn(p.x,p.y-49+64/(z*UIS));
  }
  private frameCheckpoint() {
    const cam=this.cameras.main, wire=this.tst.checkpoint.wire;
    const top=this.ui?.portrait?.mapTop ?? 54/UIS;
    const bottom=this.ui?.stackTop || cam.height/DPR-210/UIS;
    const p=toScreen(wire.source.x+3.85,wire.source.y-.35);
    const z=Math.max(.42,Math.min(1.12,cam.width/DPR/530,(bottom-top)/480));
    this.setZoom(z);
    cam.centerOn(p.x,p.y-43+(cam.height/DPR-top-bottom)/(2*z));
  }
  frameTray() {
    // Dead Air's opening and coach targets already own the camera. Mounting
    // the command tray must not bump the squad shot on short phones.
    if(this.air)return;
    if(this.garageView || this.repairView)return;
    if(this.mission==='checkpoint'){
      if(!this.rangeFramed && !this.sim.time){ this.frameCheckpoint(); this.rangeFramed=true; }
      return;
    }
    if(this.mission==='fortress' && this.gateView){
      if(!this.rangeFramed && !this.sim.time){ this.gateView.frame(); this.rangeFramed=true; }
      return;
    }
    if(this.mission==='sandbox'){
      if(!this.rangeFramed && (!this.sim.time || this.sim.map.watchRadar)) {
        this.frameRange(this.ui.stackTop-(this.ui.portrait?.mapTop??0));
        this.rangeFramed=true;
      }
      return;
    }
    // Only shift the initial frame on short screens. Plan/Execute should keep the map still.
    if (this.trayOffset || this.ui.H * UIS >= 700) return;
    this.trayOffset = this.focusY(0);
    this.cameras.main.scrollY += this.trayOffset;
  }
  // The tactical tray can occupy half of a short phone. Center targets in the playable area.
  focusY(y: number) {
    const cam = this.cameras.main;
    if (cam.width >= cam.height && !this.sim.map.awareness) return y;
    return y + Math.max(0, cam.height / DPR - this.ui.stackTop - (this.ui.portrait?.mapTop ?? 0)) / (2 * this.zoom);
  }
  centerOnSel() { const u = this.live()[0]; if (!u) return; const s = toScreen(u.x, u.y); this.cameras.main.pan(s.x, this.focusY(s.y), 250, 'Sine.easeOut'); }

  tacticalPause = true;
  get supportsTacticalPause() {
    return this.mission !== 'sandbox' && !this.sim.map.reveal &&
      (!this.tut || (this.air?.mode==='free') || this.mission === 'tut0' || this.mission === 'tut1' || this.mission === 'gateDrill');
  }
  toggleTacticalPause() {
    this.tacticalPause = !this.tacticalPause;
    saveTacticalPause(this.tacticalPause);
  }

  // ---------- loop ----------
  private frameAirDefeat(unit:Unit) {
    const cam=this.cameras.main, p=toScreen(unit.x,unit.y);
    cam.panEffect.reset();
    // Keep the player's shot if the whole mech is already in frame.
    const origin=this.toWorldPx(0,0), x=(p.x-origin.x)*this.zoom, y=(p.y-origin.y)*this.zoom;
    const edge=50*this.zoom, top=this.ui.portrait?.mapTop??0;
    if(x<edge || x>cam.width/DPR-edge || y<top+this.focusHeight(unit)*this.zoom || y>this.ui.stackTop-edge)
      cam.pan(p.x,this.focusY(p.y-35),250,'Sine.easeOut');
  }

  // A review hold stops only the simulation clock, preserving the real Plan/Execute state.
  reviewHeld = false;
  private get combatHeld(){return this.paused || this.briefing || this.reviewHeld || !!this.air?.defeat}
  simulationTick(skipping = false) {
    const prompted=this.air?.tick();
    if(!this.air)this.sim.step();
    if (!skipping) for (const u of this.sim.units) if (u.team === 'player' && u.kind === 'mech') this.audio.move(u);
    if (this.tut?.track && !this.sim.result) {
      const before = this.tst.phase;
      this.tut.track(this.sim, this.tst);
      // Crossing's rescue transition already checks Kestrel's distance and
      // the bridge guards. Restoring a checkpoint or rereading a card is silent.
      if (!skipping && this.mission === 'tut1' && before !== 'rescue' && this.tst.phase === 'rescue')
        sfx.warden('ruins');
    }
    // Keep contact history and alerts current even when automatic pausing is off.
    const enemy = this.mission!=='sandbox' && !this.sim.result && !this.sim.map.reveal ? observeContacts(this.sim) : null;
    if (skipping) this.sim.events.length = 0;
    else {
      if (enemy) sfx.play('contact');
      this.handleEvents();
    }
    if(this.air?.defeat)return true;
    if(prompted){this.setPaused(true);return true}
    if (!enemy || !this.supportsTacticalPause || !this.tacticalPause) return false;
    if (this.tut&&!this.air) {
      this.tst.pauseContact = enemy.id;
      if (this.mission === 'tut0' && enemy === this.sim.enemies[0]) this.tst.turretPaused = true;
    } else {
      this.ui.toast(`Tactical pause · ${enemy.name} spotted`);
    }
    this.setPaused(true);
    return true;
  }

  update(t: number, dms: number) { guard('world', () => this.frame(t, dms), m => this.ui?.toast(m)); }
  frame(_t: number, dms: number) {
    const dt = Math.min(dms / 1000, 0.1);
    // Hold empty ground to aim a move. A swipe before the hold still pans.
    if (this.g === 'pending' && this.groundTouch?.isDown && this.time.now - this.downT >= 280)
      this.g = 'place';
    // effects clock: runs with the tweens (so slow motion slows both), and through Plan like the tweens do
    this.fxNow += dt * 1000 * this.slow;
    if(this.air?.defeat && this.fxNow>=this.air.defeat.until){
      this.air.defeat=undefined;
      if(this.air.mode==='lesson')this.setPaused(true);
    }
    if (this.slowT > 0 && (this.slowT -= dt * 1000) <= 0) this.setSlow(1);
    // the outro has to play out, so a decided mission can't sit in Plan
    if (this.sim.result && this.paused) this.setPaused(false);
    this.updateCoach();
    if (reviewBuild) {
      openCoverReview(this);
      if(this.mission==='tut1' && this.tst.jump && this.coach && this.ui?.portrait){
        const n=this.tst.jump;
        delete this.tst.jump;
        for(let i=0;i<80 && this.coach && this.coach.part!==n && !this.sim.result;i++){
          const last:Coach=this.coach;
          nextPrompt(this);
          if(this.coach?.step===last.step && this.coach.part===last.part)break;
        }
      }
    }
    if (this.paused && this.air?.mode!=='demo') this.sim.spread(); // orders just changed may have freed or taken a spot
    if (!this.combatHeld) {
      const simulationStart = frames.begin();
      // Keep airborne rounds and their trails moving during the real-time lift.
      this.acc += this.recovery ? dt : dt * this.speed * BASE_SPEED * this.slow;
      while (this.acc >= DT) {
        this.acc -= DT;
        if (this.simulationTick() || (!this.recovery && this.mission==='tut1' && this.sim.result==='win')) {
          this.acc = 0;
          this.updateCoach();
          break;
        }
      }
      frames.simulationDone(simulationStart);
      // autosave every few seconds of play; a finished mission clears it
      if ((this.saveT -= dt * this.speed * BASE_SPEED) <= 0 || this.sim.result) { this.saveT = 5; this.saveNow(); }
      this.settle();
    }
    if (this.mission === 'tut0'||this.mission === 'tut1') {
      const held = this.paused || this.reviewHeld || this.briefing;
      const remaining = this.sim.units.find(u => u.team === 'player' && u.name === 'Bastion' && u.rise)?.rise;
      const phase = !remaining ? undefined : remaining <= RISE.lock ? 'lock'
        : remaining <= RISE.lock + RISE.lift ? 'ascent' : 'doors';
      const raid=this.sim.raid;
      if(raid && !this.recovery){
        const leader=raid.drones.find(d=>d.alive&&d.x<raid.exit);
        sfx.flyby(held||!leader||raid.ended?undefined:(leader.x-raid.entry-9)/9);
      }
      sfx.updateLift(phase, held);
      music.update(this.sim, held, phase);
    }
    this.alpha = this.acc / DT;
    const drawStart = frames.begin();
    this.updateReactors(dt);
    this.render(dt);
    this.recovery?.draw(DPR);
    frames.drawDone(drawStart);
  }

  // first frame after the mission ends: pay out and carry the squad's damage back to the hangar
  settle(force?: 'retreat') {
    if (this.paid || (!this.sim.result && !force)) return; this.paid = true;
    if (this.mission!=='sandbox' && !this.tst.reviewed) milestone(this.mission+'.'+(force??this.sim.result));
    if (this.mission === 'tut0' || this.mission === 'tut1') music.stop();
    if (this.mission === 'sandbox') { if (!force) recordRun(this.sim); return; }
    if (!force && this.mission !== 'gateDrill' && !this.tst.reviewed && this.sim.result === 'win') advanceResearch();
    if (this.tut) {
      if (!force) {
        if (this.sim.battle) recordPositions(this.sim.battle, this.sim, true);
        this.tres = grade(this.sim, this.tut, this.tst);
        if(this.tut.id==='tut1'){
          const phase=this.tst.phase,loss=phase==='air'?65:phase==='pad'?60:phase==='depot'?59:phase==='bridge'?58:0;
          this.tres.review=!!this.tst.reviewed;
          if(this.tst.reviewed)delete this.tst.mark;
          this.tres.lossTitle=(this.tst.lost??'Squad')+' Lost';
          if(loss){
            this.tres.lossHint=loss===58&&!this.tst.solo?'Send Kestrel ahead to draw fire from the west road.':line(loss).body;
            this.tres.retryLabel=line(loss).action;
          }else if(this.tst.mark)this.tres.retryLabel=phase==='fight'?'Retry breakout':'Retry crossing';
        }
        if (!this.tst.reviewed && this.tut.id !== 'gateDrill') {
          if (this.tut.id === 'tut1' && this.tres.win) {
            const recovery = finishCrossing(this.sim);
            if (recovery) this.tres.recovery = recovery;
            else this.tres.replay = true;
          }
          if (this.tut.id === 'tutAir') finishDeadAir(this.sim);
          recordTut(this.tres);
          if (this.tut.id === 'tut0' && this.tres.win) this.tres.banked = finishFirstContact(this.sim);
        }
        if(this.tut.id==='tut1' && this.tres.win && this.sim.outro>0)this.recovery=new RecoveryFlight(this);
      }
      return;
    }
    const armor: Record<Loc, number>[] = [];
    for (const u of this.sim.player) if (u.roster >= 0 && u.parts) armor[u.roster] = remainingArmor(u);
    finishMission(force ?? this.sim.result!, this.sim.salvage, armor);
  }
  // slow motion for the whole scene: the battle clock, tweens and timers together
  setSlow(k: number) { this.slow = k; this.tweens.timeScale = k; this.time.timeScale = k; }
  saveNow() { if (this.tut || this.mission==='sandbox') return; if (this.sim.result) saveStore.clear(); else saveStore.set(this.sim.save()); }
  handleEvents() {
    const LOC_NAME: Record<Loc, string> = { la: 'left arm', ra: 'right arm', t: 'torso', ll: 'left leg', rl: 'right leg' };
    let firing: View | undefined, arm = 0;
    let punch: Punch | undefined, pcHeight=0;
    for (const ev of this.sim.events) {
      if(this.sim.shroud) {
        if(ev.e==='impact' && this.tileState(ev.x,ev.y)!==2)continue;
        if((ev.e==='wake'||ev.e==='rear'||ev.e==='land'||ev.e==='vent'||ev.e==='limb') && !this.seen(ev.u))continue;
      }
      this.audio.event(ev);
      if(ev.e==='screened' && (ev.u.team==='player'||this.seen(ev.u))){
        const view=this.views.find(v=>v.u===ev.u);
        if(view)view.screenUntil=this.fxNow+interceptionMs;
      }
      if(ev.e==='intercept'){
        const view=this.views.find(v=>v.u===ev.u);
        view?.hunter?.fire(ev.w.kind,ev.w.loc==='ra'?1:0);
      }
      if(ev.e==='air'){
        const pan=Phaser.Math.Clamp((ev.x-15)/7,-1,1);
        if(ev.cue==='warning')sfx.play('contact',.85,pan);
        else if(ev.cue==='down')sfx.play('component',.7,pan);
        else if(ev.cue==='crash')sfx.play('detonation',.94,pan);
        else sfx.play('detonation',.35,pan,0,.5);
      }
      if(ev.e==='thrust') this.evadeFX.thrust(ev.u,ev.slide,this.sim.time);
      if(ev.e==='avoided') this.evadeFX.miss(ev.u,ev.projectile,ev.boosted,this.sim.time);
      if (ev.e === 'fire') {
        const u = ev.u;
        if (!this.sim.map.awareness) this.coverGuide.fired(this.sim,u,ev.target);
        firing = this.views.find(v => v.u === u);
        arm = ev.w.itemId===PC14.id ? 2 : ev.w.loc === 'ra' ? 1 : 0;
        firing?.hunter?.fire(ev.w.kind, arm);
        punch = undefined;
        if (ev.w.itemId===PC14.id) {
          const t=ev.target;
          pcHeight=t?.kind==='mech'?49*this.scaleOf(t):t?.kind==='tank'?18:26;
          continue;
        }
        if (firing && u.kind === 'turret' && ev.w.kind === 'ballistic' && this.textures.exists(DRUM_TURRET)) {
          // Use the same quantized direction and retracted tip as the first visible recoil frame.
          firing.recoilAt = this.fxNow;
          const tip = this.muzzle(u, DRUM_RECOIL_TRAVEL);
          for (const p of this.sim.projs) if (p.src === u.id && p.kind === 'ballistic' && p.t <= DT + 1e-6)
            this.turretShots.set(p.id, tip);
          continue;
        }
        if ((u.name === 'Kestrel' || u.name === 'Jackal' || ev.w.itemId==='focus') && ev.w.kind === 'energy') {
          // Sim.fire emits the resolved beam immediately after the fire event.
          const target = ev.target;
          const height = !target ? 22 : target.kind === 'mech' ? 46*this.scaleOf(target)
            : target.kind === 'tank' ? 18 : 23;
          punch = { start: this.fxNow, height, hit: false, hostile: u.team === 'enemy', focus: ev.w.itemId==='focus' };
          continue;
        }
        if (ev.w.kind === 'missile') {
          this.missiles.startVolley(u.id);
          continue; // light each tube on actual ejection, after the rack has tilted
        }
        if (ev.w.kind === 'ballistic') continue; // each shell flashes on its actual ejection
        const offset = firing?.hunter?.muzzle(ev.w.kind, arm), pos = toScreen(u.x, u.y);
        const s = offset ? { x: pos.x+offset.x, y: pos.y+offset.y } : this.muzzle(u);
        this.flash(s.x, s.y, 0x9fe8ff, 0.5);
      } else if (ev.e === 'beam') {
        if (punch) punch.hit = ev.hit;
        const pc=ev.particle ? {time:this.sim.time,height:ev.armor ? pcHeight : 0} : undefined;
        this.beams.push({ end:ev.surface?.end, pc, punch, arm, source: firing?.hunter ? firing : undefined, x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2, t: 0.14, c: ev.team === 'player' ? 0x7fdcff : 0xff6a50 });
        if (pc && !matchMedia('(prefers-reduced-motion: reduce)').matches) this.cameras.main.shake(165,.004);
        if (!ev.surface && !pc && !punch && ev.hit) { const s = toScreen(ev.x2, ev.y2); this.sparks(s.x, s.y - 16, 0x9fe8ff, 4); }
      } else if (ev.e === 'launch' && ev.projectile.kind === 'ballistic') {
        this.views.find(v=>v.u.id===ev.projectile.src)?.tank?.fire(ev.projectile,this.sim.time);
      } else if (ev.e === 'impact') {
        if(ev.projectile.surface)continue;
        const s = toScreen(ev.x, ev.y);
        if (ev.kind === 'missile') { this.missiles.impact(s.x, s.y, ev.hit, this.sim.time); this.knockProps(ev.x, ev.y, 0.8); }
        else if (ev.kind === 'ballistic') {
          const p=ev.projectile, end=this.ballisticPoint(p,ev.target,ev.obstacleHeight);
          this.autocannon.impact(p,end,ev.target?'armor':ev.obstacleHeight||ev.hit?'solid':'ground',this.sim.time,this.ballisticOrigin(p));
        }
      } else if (ev.e === 'death') {
        const s = toScreen(ev.u.x, ev.u.y), v = this.views.find(q => q.u === ev.u);
        if (v) v.dieAt = this.fxNow;
        if (ev.u.kind==='radar' && ev.u.gone) {
          this.floatText(s.x,s.y-70,ev.u.satelliteOf?'POST OFFLINE':ev.u.network?'NETWORK OFFLINE':'RELAY OFFLINE','#ffda87',16,1600);
        }
        // Each articulated chassis uses its own fracture ranges.
        if(this.air?.liveDefeat===ev.u)this.updateCoach();
        if ((v?.hunter || this.sim.shroud) && !this.seen(ev.u)) continue; // render a cold wreck when discovered
        // Frame the Jackal without stopping combat. Hold the clock only when
        // the next order is already waiting, or in the timed demonstration.
        if (this.air && !this.sim.result && ev.u.team==='enemy' && ev.u.kind==='mech' && this.seen(ev.u)) {
          if(this.air.mode==='demo' || (this.air.mode==='lesson' && this.air.lesson.planning))
            this.air.defeat={unit:ev.u,until:this.fxNow+AIR_DEFEAT_MS};
          if(this.air.defeat || this.air.liveDefeat===ev.u)this.frameAirDefeat(ev.u);
        }
        if (v?.hunter) {
          const seed=ev.u.id*113+this.sim.tick*79;
          v.reactor ??= new CombatReactor(this,ev.u,v.hunter,s.x,s.y,this.scaleOf(ev.u),seed);
        } else if (ev.u.kind === 'mech') this.mechDeath(ev.u, s.x, s.y);
        else {
          this.flash(s.x, s.y - 14, 0xffb050, 3); this.flash(s.x + 10, s.y - 6, 0xff7030, 2);
          this.puffs(s.x, s.y - 10, 8, 0x4a4540); this.scorch(s.x, s.y, 0.8);
          this.cameras.main.shake(220, 0.006);
        }
        // the kill that decides the mission: slow motion, and the camera swings onto it
        if (this.sim.result && !this.finale && !(this.mission==='tut1' && this.sim.result==='win')) {
          this.finale = true; this.setSlow(FINALE_SLOW); this.slowT = FINALE_MS;
          if(this.air){
            this.coach=null;
            this.tst.look=null;
            this.cameras.main.panEffect.reset();
          }
          this.cameras.main.pan(s.x, s.y - 30, 700, 'Sine.easeInOut');
        }
        if (this.selected.includes(ev.u) && this.ui.mode === 'fire') this.ui.clearAim();
        if (this.selected.includes(ev.u)) { this.selected = this.selected.filter(q => q !== ev.u); if (!this.selected.length) this.selected = this.sim.player.filter(q => q.alive); }
      } else if (ev.e === 'limb') {
        const rig = this.views.find(v => v.u === ev.u)?.hunter;
        // A fatal hit can queue both limb and death in the same tick.
        if(rig && (!ev.u.alive || !this.seen(ev.u)))continue;
        rig?.lose(ev.loc);
        const s = toScreen(ev.u.x, ev.u.y);
        this.limbAt.set(ev.u.id, { ...this.limbAt.get(ev.u.id), [ev.loc]: this.time.now });
        this.flash(s.x, s.y - 30, 0xffb050, 1.6); this.sparks(s.x, s.y - 30, 0xffd07a, 10); this.puffs(s.x, s.y - 20, 3, 0x4a4540);
        // say which part went and which guns went with it: a callout over the mech, and a toast for the squad's own mechs
        const part = LOC_NAME[ev.loc], lost = ev.u.weapons.filter(w => w.loc === ev.loc).map(w => w.short ?? w.name);
        if (ev.u.team === 'player' || this.sim.playerSees.has(ev.u)) this.floatText(s.x, s.y - 110, `${part.toUpperCase()} DESTROYED`, '#ff8a5a', 15, 1800);
        if (ev.u.team === 'player') this.ui.toast(`${ev.u.name}: ${part} destroyed${lost.length ? `, ${lost.join(' + ')} offline` : ev.loc === 'll' || ev.loc === 'rl' ? ', slowed' : ''}`);
      } else if (ev.e === 'bhit') {
        const bl = this.blds.find(q => q.b === ev.b);
        if (bl) this.tintBld(bl);
      } else if (ev.e === 'collapse') {
        if(this.sim.shroud && footprint(this.sim,ev.b)!==2) continue;
        const bl = this.blds.find(q => q.b === ev.b);
        if (bl) {
          const img = bl.img;
          this.blds = this.blds.filter(q => q !== bl);
          const b = ev.b, big = b.w * b.d;
          this.puffs(bl.x, bl.y, 8 + big * 3, 0x8a8174); this.flash(bl.x, bl.y - 10, 0xffb050, 2 + big * 0.5);
          this.cameras.main.shake(260, 0.006 + big * 0.002);
          const initialScale=img.scaleY;
          this.tweens.add({ targets: img, scaleY: 0.05, duration: 650, ease: 'Quad.easeIn',
            onUpdate:()=>bl.shadow?.setAlpha(img.scaleY/initialScale), onComplete: () => {
            img.destroy();
            this.rubble(b);
          } });
          this.knockProps(b.x + b.w / 2, b.y + b.d / 2, Math.max(b.w, b.d) * 0.8 + 0.4);
        }
      } else if (ev.e === 'blast') {
        if(this.sim.shroud && this.tileState(ev.x,ev.y)!==2)continue;
        const q = toScreen(ev.x, ev.y);
        this.flash(q.x, q.y - 20, 0xffd070, 6); this.flash(q.x, q.y - 10, 0xff6a20, 5);
        this.puffs(q.x, q.y - 20, 16, 0x2e2a2c); this.cameras.main.shake(420, 0.016);
        this.knockProps(ev.x, ev.y, ev.rad);
      } else if (ev.e === 'spill') {
        for (const f of ev.tiles) this.knockProps(f.x + 0.5, f.y + 0.5, 0.6);
      } else if (ev.e === 'ping') {
        const s = toScreen(ev.x, ev.y);
        this.floatText(s.x, s.y - 40, 'SATELLITE PING', '#a8ffe6', 18, 1600);
        this.shock(s.x, s.y, PING_COL);
      } else if (ev.e === 'ability') {
        const s = toScreen(ev.u.x, ev.u.y);
        this.floatText(s.x, s.y - 100, ABILITY[ev.a as keyof typeof ABILITY].name.toUpperCase() + '!', '#9fe8ff', 20, 1900);
        this.shock(s.x, s.y, 0x7fdcff);
        if (ev.a === 'jump') { this.flash(s.x, s.y, 0xffb050, 1.6); this.puffs(s.x, s.y, 5, 0x8a8174); }
        else if (ev.a === 'overcharge') { this.flash(s.x, s.y - 36, 0x7fdcff, 2.2); this.sparks(s.x, s.y - 36, 0x9fe8ff, 12); }
        else this.flash(s.x, s.y - 40, 0xffe08a, 0.6);
      } else if (ev.e === 'salvage') {
        const s = salvagePoint(ev);
        this.sparks(s.x, s.y - 12, 0xffd07a, 8);
        this.salvageReward(s.x, s.y, ev.v);
        if (this.mission === 'tut0' && !this.tst.reviewed && !campaign().s3Banked &&
            this.sim.enemies.some(u => u.id === ev.sourceId && u.kind === 'turret' && u.group === 'gun')) {
          announceSentry(this.ui?.portrait?.root);
        }
      } else if (ev.e === 'reinforce') {
        const s = toScreen(ev.x, ev.y); this.flash(s.x, s.y, 0xffb050, 2.5); this.puffs(s.x, s.y, 6, 0x8a8174); this.mark(ev.x, ev.y, 0xff5a36);
      } else if (ev.e === 'obj') {
        this.ui.toast(ev.o.done ? (ev.o.kind === 'extract' ? 'Extraction complete' : `Done: ${ev.o.name}`) : 'Extraction is open. Get the squad to the pad.');
      } else if (ev.e === 'rear') {
        // a hit from behind: a short call-out over the target (at most a couple a second per unit)
        const now = this.time.now;
        if ((this.rearT.get(ev.u.id) ?? 0) < now) { this.rearT.set(ev.u.id, now + 600); const s = toScreen(ev.u.x, ev.u.y); this.floatText(s.x, s.y - 96, ev.ambush ? 'AMBUSH ×2.5' : 'REAR HIT', ev.ambush ? '#85ffcf' : '#ffb050', ev.ambush?17:14, ev.ambush?1400:900); }
      } else if (ev.e === 'vent') {
        const s = toScreen(ev.u.x, ev.u.y); this.floatText(s.x, s.y - 110, 'EMERGENCY VENT', '#90d8f4', 16, 1300);
        for (const dx of [-24, 24]) this.puffs(s.x + dx, s.y - 36, 5, 0xd1edf5);
      } else if (ev.e === 'overheat' || ev.e === 'shutdown') {
        // over the mech for everyone in view; the portrait HUD also has its own alert above the squad cards, other layouts a toast
        const down = ev.e === 'shutdown', mine = ev.u.team === 'player', s = toScreen(ev.u.x, ev.u.y);
        if (down && (mine || this.sim.playerSees.has(ev.u))) { this.floatText(s.x, s.y - 110, 'SHUTDOWN', '#ff6a4a', 20, 1900); this.puffs(s.x, s.y - 40, 6, 0xd8dcdc); this.sparks(s.x, s.y - 36, 0xffb070, 8); }
        else if (mine && !down) this.floatText(s.x, s.y - 110, 'OVERHEATING', '#ffb050', 16, 1400);
        if (mine && !this.ui.portrait) this.ui.toast(down ? `${ev.u.name} overheated and shut down` : `${ev.u.name} is overheating. Vent before shutdown.`);
      } else if (ev.e === 'hatch') {
        const s = toScreen(ev.u.x, ev.u.y);
        this.floatText(s.x, s.y - 60, this.mission === 'tut0' ? fc('liftWarning') : 'STAND CLEAR', '#ffc24a', 18, 2000); this.cameras.main.shake(260, 0.004);
        for (const dx of [-40, 0, 40]) this.puffs(s.x + dx, s.y + 6, 3, 0xb8b4a8);
      } else if (ev.e === 'risen') {
        const s = toScreen(ev.u.x, ev.u.y);
        this.floatText(s.x, s.y - 110, this.mission === 'tut0' && ev.u.name === 'Bastion' ? fc('liftArrival') : `${ev.u.name.toUpperCase()} ONLINE`, '#8fe388', 20, 1900);
        this.shock(s.x, s.y, 0xffc24a); this.puffs(s.x, s.y + 8, 6, 0xb8b4a8); this.cameras.main.shake(180, 0.007);
      } else if (ev.e === 'cooling') {
        if (ev.u.team === 'player') this.ui.toast(`${ev.u.name}: torso damaged, cooling down to ${Math.round(coolShare(ev.u.parts!.t.hp / ev.u.parts!.t.max) * 100)}%`);
      } else if (ev.e === 'fallback') {
        this.ui.toast(`${ev.u.name} is falling back`);
      } else if (ev.e === 'land') {
        const s = toScreen(ev.u.x, ev.u.y);
        // A low dust skirt expands from the planted feet at impact.
        for (let j=0;j<12;j++) {
          const theta=j*Math.PI/6, x=Math.cos(theta), y=Math.sin(theta)*.5;
          const dust=this.add.image(s.x+x*11,s.y+y*11,'puff').setDepth(s.y+Math.sign(y))
            .setTint(0xb7a487).setAlpha(.67).setScale(.42);
          this.tweens.add({targets:dust,x:s.x+x*45,y:s.y+y*45-3,alpha:0,scale:1.5,
            ease:'Quad.Out',duration:370,onComplete:()=>dust.destroy()});
        }
        this.puffs(s.x, s.y, 4, 0x8a8174); this.sparks(s.x, s.y, 0xffd07a, 6); this.cameras.main.shake(160, 0.005);
      } else if (ev.e === 'wake' && ev.u.team === 'enemy' && this.seen(ev.u)) {
        this.mark(ev.u.x, ev.u.y, 0xff5a36);
      }
    }
    this.sim.events.length = 0;
  }
  // trees, lamps, crates and trucks get flattened by mechs, tanks and explosions
  knockProps(x: number, y: number, rad: number) {
    for (const pv of this.props) {
      if(this.sim.shroud && this.tileState(pv.p.x,pv.p.y)!==2)continue;
      if (pv.down || Math.hypot(pv.p.x - x, pv.p.y - y) > rad) continue;
      pv.down = true;
      sunlight(this).forSprite(pv.img)?.destroy();
      const k = pv.p.kind, img = pv.img;
      if (k === 'crate' || k === 'barrier') { this.sparks(img.x, img.y - 8, 0xc9773a, 6); this.tweens.add({ targets: img, alpha: 0, scaleY: 0.3, duration: 250, onComplete: () => img.destroy() }); }
      else if (k === 'truck') { this.flash(img.x, img.y - 14, 0xff8a30, 2); this.puffs(img.x, img.y - 10, 4, 0x3a3436); img.setTint(0x3a3436); }
      else { const dir = Math.random() < 0.5 ? -1 : 1; this.tweens.add({ targets: img, angle: 82 * dir, duration: 380, ease: 'Quad.easeIn', onComplete: () => { img.setTint(0x6a6058); this.puffs(img.x + dir * 18, img.y, 2, 0x8a8174); } }); }
    }
  }
  // ---------- fog of war ----------
  // The briefing owns the camera until the last flyover frame or Skip.
  // Only presentation changes. Never turn the preview into a sensor contact.
  get canalOverview() { return this.mission === 'tut1' && this.briefing; }
  seen(u: Unit) { return u.team === 'player' || (this.air && this.briefing && (u.x+u.y)/75>this.air.sweep) || (!this.canalOverview && this.sim.teamSees('player', u)); }
  tileState(x: number, y: number) {
    if(this.air && this.briefing && (x+y+1)/75>this.air.sweep)return 2;
    const i = Math.floor(y) * this.sim.map.w + Math.floor(x); return this.sim.vis[i] ? 2 : this.sim.explored[i] ? 1 : 0; }
  private rubble(b:Building) {
    for(let y=b.y;y<b.y+b.d;y++) for(let x=b.x;x<b.x+b.w;x++){
      const q=toScreen(x+.5,y+.5);
      this.add.image(q.x,q.y+16,'rubble').setOrigin(.5,1).setDepth(this.sim.shroud?-70:q.y-20);
    }
  }
  tintBld(bl: Bld) {
    if (this.sim.map.theme === 'garrison') {
      const c = Math.round(255 * (.6 + .4 * bl.b.hp / bl.b.maxHp));
      bl.img.setTint(Phaser.Display.Color.GetColor(c,c,c));
      lightCanalCover(bl.img, footprint(this.sim, bl.b) === 2);
      return;
    }
    if(this.air&&this.briefing&&this.tileState(bl.b.x+bl.b.w/2,bl.b.y+bl.b.d/2)===2){
      bl.img.setVisible(true).clearTint();bl.shadow?.setVisible(true);return;
    }
    if(this.sim.shroud) {
      const st=footprint(this.sim,bl.b);
      bl.img.setVisible(st>0);
      bl.shadow?.setVisible(st>0);
      if(st===0)return;
      const hp=this.sim.observedHP[bl.index]??bl.b.maxHp;
      const light=(.6+.4*hp/bl.b.maxHp)*(st===2?1:.6);
      const c=Math.round(255*light);
      bl.img.setTint(Phaser.Display.Color.GetColor(c,c,Math.min(255,c+(st===2?0:12))));
      return;
    }
    const b = bl.b, st = Math.max(...[[0, 0], [b.w - 1, 0], [0, b.d - 1], [b.w - 1, b.d - 1]].map(([dx, dy]) => this.tileState(b.x + dx, b.y + dy)));
    const f = (0.6 + 0.4 * b.hp / b.maxHp) * (st === 2 ? 1 : st === 1 ? 0.62 : 0.3), c = Math.round(255 * f);
    bl.img.setTint(Phaser.Display.Color.GetColor(c, c, Math.min(255, c + 10)));
  }
  // burning tiles: a glowing diamond marks exactly which ground burns, with flames licking over it. They flicker in Plan too,
  // so the fire still reads as a hazard while the player routes round it.
  drawFires(gg: Phaser.GameObjects.Graphics, dt: number) {
    const now = this.time.now, live = new Set<object>(this.sim.fires);
    for (const f of this.sim.fires) {
      const seen = this.tileState(f.x, f.y) >= (this.sim.shroud?2:1);
      // full height once it has caught, dying down over the last two seconds
      const k = f.wait > 0 ? 0 : Math.min(1, (f.life - f.t) / 0.5 + 0.15, f.t / 2);
      let v = this.fireViews.get(f);
      if (!v) {
        v = { lit: false, imgs: [] };
        for (const [ox, oy] of [[0.25, 0.3], [0.72, 0.22], [0.5, 0.55], [0.26, 0.78], [0.78, 0.74]]) {
          const q = toScreen(f.x + ox + (Math.random() - 0.5) * 0.16, f.y + oy + (Math.random() - 0.5) * 0.16);
          v.imgs.push({ img: this.add.image(q.x, q.y + 3, 'flame').setOrigin(0.5, 1).setDepth(q.y), s: 0.75 + Math.random() * 0.45, ph: Math.random() * 6.28 });
        }
        this.fireViews.set(f, v);
      }
      // the ground chars as it catches, and stays charred
      if (k > 0 && !v.lit) { v.lit = true; const q = toScreen(f.x + 0.5, f.y + 0.5); this.scorch(q.x, q.y, 0.6); }
      if (seen && k > 0) {
        const pt = [toScreen(f.x, f.y), toScreen(f.x + 1, f.y), toScreen(f.x + 1, f.y + 1), toScreen(f.x, f.y + 1)];
        gg.fillStyle(0xff5a1a, (0.34 + 0.08 * Math.sin(now / 130 + f.x * 2 + f.y)) * k); gg.fillPoints(pt, true);
        if (dt > 0 && !this.paused && Math.random() < dt * 0.9) { const q = toScreen(f.x + 0.5, f.y + 0.5); this.puffs(q.x, q.y - 22, 1, 0x2e2a2c); }
      }
      for (const { img, s, ph } of v.imgs) {
        const w = Math.sin(now / 90 + ph) * 0.5 + Math.sin(now / 47 + ph * 2.3) * 0.5;
        img.setVisible(seen && k > 0).setScale(s * (0.9 - 0.12 * w) * (0.5 + 0.5 * k), s * (1 + 0.24 * w) * k).setAngle(4 * Math.sin(now / 160 + ph));
      }
    }
    for (const [f, v] of this.fireViews) if (!live.has(f)) { for (const q of v.imgs) q.img.destroy(); this.fireViews.delete(f); }
  }
  private contacts!: ContactMarkers;
  private fogTiles = new Uint8Array();
  drawFog() {
    this.dockHaze?.();
    if (this.sim.map.theme === 'garrison') {
      drawCanalFog(this.sim.map, this.sim.vis, this.fog, this.fogRT, this.district);
      for (const bl of this.blds) this.tintBld(bl);
      for (const r of this.rocks) lightCanalCover(r.img, this.tileState(r.x,r.y) === 2);
      return;
    }
    const { w, h, island } = this.sim.map, fg = this.fog; fg.clear();
    // one parallelogram per run of same-state tiles along x, baked into a texture so frames don't redraw it
    for (let y = 0; y < h; y++) for (let x = 0; x < w;) {
      if (island && !island[y*w+x]) { x++; continue; }
      const st = this.tileState(x, y); let e = x + 1;
      while (e < w && (!island || island[y*w+e]) && this.tileState(e, y) === st) e++;
      if (st !== 2) {
        if(this.sim.shroud) fg.fillStyle(st===0?0x030609:0x19242f,st===0?1:.58);
        else fg.fillStyle(0x05070a, island ? (st === 1 ? 0.32 : 0.57) : (st === 1 ? 0.42 : 0.82));
        const a = toScreen(x, y), b = toScreen(e, y), c = toScreen(e, y + 1), d = toScreen(x, y + 1);
        fg.fillPoints([{ x: a.x, y: a.y - 0.5 }, { x: b.x + 0.5, y: b.y }, { x: c.x, y: c.y + 0.5 }, { x: d.x - 0.5, y: d.y }], true);
      }
      x = e;
    }
    this.fogRT.clear(); this.fogRT.draw(fg);
    if(this.sim.shroud) {
      // On rediscovery show the wreckage silently. Never replay an old collapse.
      this.blds=this.blds.filter(bl=>{
        if(bl.b.alive || footprint(this.sim,bl.b)!==2)return true;
        bl.img.destroy(); this.rubble(bl.b); return false;
      });
      for(const {img,p,down} of this.props) {
        if(!img.active)continue;
        const st=this.tileState(p.x,p.y);
        img.setVisible(st>0);
        sunlight(this).forSprite(img)?.setVisible(st>0);
        if(!down) img.setTint(st===2?0xffffff:0x8b96a1);
      }
    }
    for (const bl of this.blds) this.tintBld(bl);
    for (const r of this.rocks) { const st = this.tileState(r.x, r.y); sunlight(this).forSprite(r.img)?.setVisible(!this.sim.shroud || st>0); r.img.setVisible(!this.sim.shroud || st>0).setTint(st === 2 ? 0xffffff : st === 1 ? 0x9a9a9a : 0x4a4a4a); }
  }
  // Overlay depth is resolved against visible unit silhouettes independently
  // of terrain, which keeps the cover annotation legible over the wall itself.
  private coverLayer(y:number) { return this.coverOverlay.layer(y); }
  // Mirror the ground ring clear of a fingertip. Only the readout moves,
  // so letting go still orders a move to the exact point under the finger.
  private touchCover(u: Unit, goal: {x:number;y:number}, px: number) {
    const q=toScreen(goal.x,goal.y), o=this.toWorldPx(0,0), g=this.top;
    const x=o.x+Phaser.Math.Clamp((q.x-o.x)/px,50,this.cameras.main.width/RES-50)*px;
    const top=(this.ui.portrait?.coachBottom() ?? 0)+31, bottom=this.ui.stackTop*UIS-31;
    const y=o.y+Phaser.Math.Clamp((q.y-o.y)/px + ((q.y-o.y)/px-top>84 ? -84 : 84),top,bottom)*px;
    g.lineStyle(1.5*px,0xd3ece8,.8).lineBetween(q.x,q.y,x,y);
    g.fillStyle(0x102027,.94).fillEllipse(x,y,96*px,53*px);
    g.fillStyle(0xe0f2f1).fillCircle(x,y,2.5*px);
    this.coverGuide.draw(g,this.sim,u,goal,px,28*px,true,true,undefined,toWorld(x,y));
  }
  private prepareCoverGoals(sel:Unit[]) {
    const lead=sel[0], goals=new Map<Unit,CoverGoal>();
    const dragging=this.g==='path' && this.drawn.length>0;
    const touch=this.g==='place' ? this.groundTouch : undefined;
    if (this.sim.map.awareness && !touch && !dragging) return goals;
    const aim=touch ? (this.ui.isOver(touch.x/DPR,touch.y/DPR) ? null : this.coachSnap(this.pickWorld(touch.x,touch.y)))
      : dragging ? this.drawn[this.drawn.length-1]
      : this.ui.mode==='move' && !this.hover ? this.hoverTile : null;
    const sameTile=(a:{x:number;y:number},b:{x:number;y:number}) =>
      Math.floor(a.x)===Math.floor(b.x) && Math.floor(a.y)===Math.floor(b.y);
    for (const u of sel) {
      if (u.rise || u.jump) continue;
      // Keep the last ordered stop visible across Plan → Execute. Ignore
      // temporary chase targets and patrols, which have no final stop.
      const last=u.queue?.[u.queue.length-1];
      const end=u.loop ? null : this.paused && this.planned.has(u) ? this.planEnd(u)
        : last?.k==='move' ? last : u.path.length && (u.order==='move'||u.order==='attackmove') ? u.dest : null;
      const cursor=u===lead && (dragging || touch || !end) ? aim : null;
      const goal=cursor ?? end;
      if (touch && cursor) this.touchCover(u,cursor,1/(this.zoom*UIS));
      if (goal && !sameTile(u,goal)) goals.set(u,{at:goal,route:!!(dragging || touch || end)});
    }
    return goals;
  }
  drawCoverPreviews(g: Phaser.GameObjects.Graphics, blend: number, threats: Map<Unit,Threat>, goals:Map<Unit,CoverGoal>) {
    const sel=this.live(), px=1/(this.zoom*UIS), rims=new Map<Unit,Rim>();
    const paintThreat=(c:{x:number;y:number},r:number,t:Threat)=>{
      drawThreat(g,c,r,px,t,y=>this.coverLayer(y));
      if(t.stops)for(const lane of t.stops)drawCoverStop(this.coverLayer(lane.end.y),lane,px,t.alpha);
    };
    for (const u of this.sim.player) {
      if (!u.alive || u.rise || u.jump) continue;
      const selected=sel.includes(u), radius=37*this.scaleOf(u);
      const preview=goals.get(u);
      if (preview) {
        const {at:goal,threat}=preview;
        const q=toScreen(goal.x,goal.y), r=rimRadius(u,px);
        this.coverOverlay.begin(q,r,px);
        const rim=threat && rimLayout(r,px,threat.angles,undefined,threat.sides);
        if(threat)paintThreat(q,r,threat);
        const shown=this.coverGuide.draw(g,this.sim,u,goal,px,r,true,true,y=>this.coverLayer(y),goal,undefined,rim);
        // Float the eye above both projected rails, only for an actual route.
        if (preview.route && exposedAt(this.sim,goal)) {
          const lift=shown ? r/2+13*px : 14*px;
          drawEye(this.coverLayer(q.y),q.x,q.y-lift,px,true);
        }
        this.coverOverlay.end();
      }
      if (this.sim.map.awareness) continue;
      // The live ring is independent of any projected endpoint.
      const rendered = { x: u.px+(u.x-u.px)*blend, y: u.py+(u.y-u.py)*blend };
      const threat=threats.get(u);
      const sides=threat?.sides ?? (selected && !this.sim.solid(Math.floor(u.x),Math.floor(u.y))
        ? this.sim.sides(Math.floor(u.x),Math.floor(u.y),this.sim.size(u)) : []);
      const rim=selected || threat?.sides?.some(Boolean)
        ? rimLayout(rimRadius(u,px),px,threat?.angles??[],selected ? legHeading(u,blend) : undefined,sides) : undefined;
      if (selected && rim) rims.set(u,rim);
      this.coverOverlay.begin(toScreen(rendered.x,rendered.y),radius,px);
      if (rim && threat) paintThreat(toScreen(rendered.x,rendered.y),rim.radius,threat);
      this.coverGuide.draw(g,this.sim,u,u,px,radius,
          this.coach?.shield===u || selected,false,y=>this.coverLayer(y),rendered,
          this.coach?.shield===u ? this.coach.coverCue : undefined,rim);
      this.coverOverlay.end();
    }
    return rims;
  }
  // A nearby mech can collect the gear in passing. Keep its value over the
  // pickup, clear of the coach that opens immediately after the first one.
  rewardUntil = 0;
  private salvageReward(x: number, y: number, value: number) {
    this.rewardUntil = this.fxNow + 1200;
    // Canvas takes its source resolution at construction, unlike WebGL.
    const label = this.add.text(x, y, `+${value} scrap`, {
      fontFamily: 'system-ui, sans-serif', fontStyle: 'bold', fontSize: '18px',
      stroke: '#102023', strokeThickness: 4, color: '#9bffce', resolution: RES,
    }).setOrigin(.5).setDepth(250001);
    // Reserve the full pop width so the label stays still at the screen edges.
    const pop = .1, inset = label.width * (1 + pop) / 2 + 6;
    const place = (t: number) => {
      const scale = this.zoom * UIS, origin = this.toWorldPx(0, 0);
      const top = this.ui.portrait?.coachBottom() ?? 0;
      const lift = Math.min(1, t / .73);
      const room = (y - origin.y) * scale - top - 17;
      const dy = Math.min(35, room * .55) + (1 - (1-lift)**2) * 30;
      label.setScale((1 + pop * Math.sin(Math.PI * Math.min(1, t * 5))) / scale);
      const px = (x - origin.x) * scale, width = this.cameras.main.width / RES;
      label.x = px >= 0 && px <= width ? origin.x + Phaser.Math.Clamp(px, inset, width - inset) / scale : x;
      label.y = y - (y >= origin.y ? Math.min(room, Math.max(12, dy)) : 12) / scale;
      label.setAlpha(Math.min(1, (1 - t) * 3.5));
    };
    place(0);
    this.tweens.addCounter({ from: 0, to: 1, duration: 1650,
      onUpdate: tween => place(tween.getValue() ?? 0), onComplete: () => label.destroy() });
  }
  floatText(x: number, y: number, t: string, c: string, size = 15, dur = 1400) {
    const tx = this.add.text(x, y, t, { fontFamily: '"Chakra Petch", system-ui, sans-serif', fontSize: `${size}px`, color: c, fontStyle: '600', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5).setDepth(2.5e5).setResolution(DPR);
    this.tweens.add({ targets: tx, y: y - 30, alpha: 0, duration: dur, ease: 'Quad.easeIn', onComplete: () => tx.destroy() });
  }
  // a flat ring that spreads out along the ground from a point
  shock(x: number, y: number, c: number) {
    const o = { k: 0 }, gr = this.add.graphics().setDepth(y + 1);
    this.tweens.add({ targets: o, k: 1, duration: 650, ease: 'Cubic.easeOut', onUpdate: () => { gr.clear(); gr.lineStyle(4 * (1 - o.k) + 1, c, 1 - o.k); gr.strokeEllipse(x, y, 30 + o.k * 150, 15 + o.k * 75); }, onComplete: () => gr.destroy() });
  }
  muzzle(u: Unit, recoil = 0) {
    // The S3 baked cannon tip is x=24.4, y=0, z=12.6 in model units.
    // Match the displayed 16-way head and its centered barrel.
    if (u.kind === 'turret' && this.textures.exists(DRUM_TURRET)) {
      if (u.group === 'checkpoint' && this.textures.exists(S3_KEY))
        return floorMuzzle(u.x,u.y,u.torso,3*recoil/DRUM_RECOIL_TRAVEL);
      const th = dirIndex(u.torso) * 2 * Math.PI / DIRS;
      const c = Math.cos(th), n = Math.sin(th);
      const k = this.scaleOf(u);
      const reach = 0.652 - recoil * (0.652 / 24.4);
      const s = toScreen(u.x + reach * c * k, u.y + reach * n * k);
      return { x: s.x, y: s.y - 13.20 * k };
    }
    const s = toScreen(u.x + Math.cos(u.torso) * 0.35, u.y + Math.sin(u.torso) * 0.35);
    return { x: s.x, y: s.y - (u.kind === 'mech' ? 44 : u.kind === 'tank' ? 19 : 26) };
  }
  // Match the model's muzzle socket and the actual material the shell struck.
  private ballisticOrigin(p:Proj) {
    const turretTip=this.turretShots.get(p.id);
    if(turretTip)return turretTip;
    const src=this.views.find(v=>v.u.id===p.src), pos=toScreen(p.sx,p.sy);
    if(!src)return {x:pos.x,y:pos.y-22};
    const tip=src.tank?.muzzle();
    if(tip)return tip;
    const mount=src.hunter?.muzzle('ballistic',p.sourceArm);
    if(mount)return {x:pos.x+mount.x,y:pos.y+mount.y};
    const muzzle=this.muzzle(src.u,src.u.kind==='turret'?DRUM_RECOIL_TRAVEL:0), base=toScreen(src.u.x,src.u.y);
    return {x:pos.x+muzzle.x-base.x,y:pos.y+muzzle.y-base.y};
  }
  private ballisticPoint(p:Proj,target?:Unit,obstacleHeight?:number) {
    if(p.surface)return p.surface.end;
    const pt=toScreen(p.tx,p.ty);
    if(target) {
      const leg=target.id===p.tgt&&(p.loc==='ll'||p.loc==='rl');
      pt.y-=target.kind==='mech'?(leg?15:45)*this.scaleOf(target):target.kind==='tank'?18:14*this.scaleOf(target);
      return pt;
    }
    const ix=Math.floor(p.tx),iy=Math.floor(p.ty), map=this.sim.map;
    const h=obstacleHeight??(ix>=0&&iy>=0&&ix<map.w&&iy<map.h?map.height[iy*map.w+ix]:0);
    // Mid-face on cover, rather than a spark floating at the wall's roof.
    if(h>0)pt.y-=map.desert ? (h===1?20:h===2?32:55) : (h===1?8:h===2?15:33);
    return pt;
  }
  // The pilot, breakup and collapse share a clock. HUD feedback is brief
  // in real time so a slow-motion finale cannot hold a full-screen flash.
  private updateReactors(dt:number) {
    const cam=this.cameras.main;
    const step=this.combatHeld ? 0 : dt*this.slow*this.speed;
    const lost:string[]=[];
    let size=0;
    for(const v of this.views){
      const r=v.reactor;
      if(!r)continue;
      if(r.advance(this.air?.defeat?.unit===v.u ? dt : step)){
        this.audio.rupture(v.u);
        if (v.u.team==='player') lost.push(v.u.name);
        if(cam.worldView.contains(r.x,r.y-45*r.profile.size))size=Math.max(size,r.profile.size);
      }
      if(r.done){ r.destroy(true); v.reactor=undefined; }
    }
    this.reactorNoticeTime=Math.max(0,this.reactorNoticeTime-dt);
    if(lost.length){
      // A light and a heavy can rupture a few frames apart from one hit.
      if(this.reactorNoticeTime>1.48)lost.unshift(this.reactorNotice.slice(0,-5));
      this.reactorNotice=lost.join(' + ')+' LOST';
      this.reactorNoticeTime=1.75;
    }
    if(size && !this.reducedMotion.matches && this.time.now-this.lastImpulse>=235) {
      this.lastImpulse=this.time.now;
      const kick=4.2*DPR*size;
      cam.shake(235,new Phaser.Math.Vector2(kick/cam.width,kick/cam.height));
    }
    const elapsed=this.time.now-this.lastImpulse;
    this.reactorFlash.clear();
    if(elapsed>=0 && elapsed<105 && !this.reducedMotion.matches) {
      const v=cam.worldView;
      this.reactorFlash.fillStyle(0xfff3d9,.17*(1-elapsed/105))
        .fillRect(v.x-64,v.y-64,v.width+128,v.height+128);
    }
  }

  // a mech going down: it shudders and sparks as internal fires reach the ammo, the pilot punches out, then the reactor
  // goes in a fireball that throws debris and scorches the ground, and the torso topples onto the wreck (see render)
  mechDeath(u: Unit, x: number, y: number) {
    const k = this.scaleOf(u), seen = u.team === 'player' || this.tileState(u.x, u.y) === 2;
    this.flash(x, y - 34 * k, 0xffd07a, 1.6); this.sparks(x, y - 34 * k, 0xffd07a, 8);
    this.cameras.main.shake(160, 0.004);
    if (seen) this.ejectPilot(x, y);
    for (const [t, dx, dy] of [[180, -9, -40], [380, 8, -28], [520, -2, -46]]) this.time.delayedCall(t, () => {
      this.flash(x + dx * k, y + dy * k, 0xff9a40, 1.1); this.sparks(x + dx * k, y + dy * k, 0xffc070, 6); this.puffs(x + dx * k, y + dy * k, 1, 0x3e3a36);
    });
    this.time.delayedCall(BLAST_MS, () => {
      if (seen) this.audio.rupture(u);
      const cy = y - 26 * k;
      this.flash(x, cy, 0xfff4d0, 5 * k); this.flash(x, cy + 6, 0xff7a20, 4.2 * k); this.flash(x + 12, cy + 12, 0xff5a10, 3 * k);
      // fireball: hot puffs that swell and drift up as they cool
      for (let i = 0; i < 9; i++) {
        const f = this.add.image(x + (Math.random() - 0.5) * 26 * k, cy + (Math.random() - 0.5) * 18 * k, 'puff').setTint(i < 4 ? 0xffd070 : 0xff7a2a).setScale(0.8).setDepth(1.5e5).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: f, y: f.y - 20 - Math.random() * 24, scale: 2.4 + Math.random() * 1.6, alpha: 0, duration: 550 + Math.random() * 450, ease: 'Cubic.easeOut', onComplete: () => f.destroy() });
      }
      this.shock(x, y, 0xff9a40);
      // debris: dark plates and glowing bits thrown out in arcs
      for (let i = 0; i < 14; i++) {
        const hot = i % 3 === 0, d = this.add.image(x, cy, 'spark').setTint(hot ? 0xffa040 : 0x2c2826).setScale(hot ? 0.7 : 0.9 + Math.random() * 0.9).setDepth(1.5e5);
        if (hot) d.setBlendMode(Phaser.BlendModes.ADD);
        const vx = (Math.random() - 0.5) * 150 * k, up = (40 + Math.random() * 60) * k, fall = 30 + Math.random() * 25, o = { t: 0 }, spin = (Math.random() - 0.5) * 720;
        this.tweens.add({ targets: o, t: 1, duration: 650 + Math.random() * 350, onUpdate: () => { d.setPosition(x + vx * o.t, cy - up * 4 * o.t * (1 - o.t) + fall * o.t); d.setAngle(spin * o.t); }, onComplete: () => {
          if (hot) d.destroy(); else this.tweens.add({ targets: d, alpha: 0, duration: 1600, delay: 600, onComplete: () => d.destroy() });
        } });
      }
      this.puffs(x, y - 14, 10, 0x2e2a28); this.scorch(x, y, 1.15 * k);
      this.cameras.main.shake(380, 0.012);
    });
  }
  // a dark blast mark on the ground under a wreck
  scorch(x: number, y: number, k: number) {
    const g = this.add.graphics().setDepth(-49).setAlpha(0);
    g.fillStyle(0x0e0c0b, 0.35); g.fillEllipse(x, y + 2, 92 * k, 46 * k);
    g.fillStyle(0x0e0c0b, 0.45); g.fillEllipse(x + 4, y + 3, 60 * k, 30 * k);
    this.tweens.add({ targets: g, alpha: 1, duration: 300 });
  }
  // the pilot punches out of a dying mech: canopy pop, a short kick clear of the wreck, then a rocket burn straight up out of sight
  ejectPilot(x: number, y: number) {
    const y0 = y - 50;
    this.flash(x, y0, 0xfff1c0, 1); this.sparks(x, y0, 0xd8d4cc, 4);
    const pl = this.add.image(x, y0, 'pilot').setName('pilot').setOrigin(0.5, 1).setDepth(2.4e5);
    // a puff of exhaust every few pixels of climb, so the smoke reads as one unbroken column however fast it goes
    let lastY = y0, lastF = 0;
    const trail = () => {
      if (this.time.now - lastF > 30) {
        lastF = this.time.now;
        const f = this.add.image(pl.x + (Math.random() - 0.5) * 1.5, pl.y + 2, 'puff').setTint(0xffb050).setScale(0.22).setDepth(2.39e5).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: f, y: f.y + 8, scale: 0.08, alpha: 0, duration: 160, onComplete: () => f.destroy() });
      }
      for (let k = 0; lastY - pl.y >= 3 && k < 40; k++) {
        lastY -= 3;
        const sm = this.add.image(pl.x + (Math.random() - 0.5) * 2, lastY + 4, 'puff').setTint(0xcfcac2).setAlpha(0.45).setScale(0.18).setDepth(2.38e5);
        this.tweens.add({ targets: sm, x: sm.x + (Math.random() - 0.5) * 6, scale: 0.5 + Math.random() * 0.3, alpha: 0, duration: 900 + Math.random() * 500, onComplete: () => sm.destroy() });
      }
    };
    this.tweens.chain({ targets: pl, tweens: [
      { y: y0 - 14, duration: 220, ease: 'Quad.easeOut' },
      { y: y0 - 10, duration: 160, ease: 'Sine.easeInOut' },
      { y: y0 - 1100, duration: 2300, ease: 'Cubic.easeIn', onStart: () => { lastY = pl.y; this.flash(pl.x, pl.y + 2, 0xffd070, 0.7); }, onUpdate: trail },
    ], onComplete: () => pl.destroy() });
  }
  // Recycle only the small additive flashes and smoke/sparks. All tweens
  // finish before reuse and scene shutdown owns the actual display objects.
  private particles: Phaser.GameObjects.Image[] = [];
  private particle(x:number,y:number,key:string) {
    const img = this.particles.pop();
    if (!img) return this.add.image(x,y,key);
    return img.setActive(true).setVisible(true).setTexture(key).setPosition(x,y)
      .setScale(1).setAlpha(1).setBlendMode(Phaser.BlendModes.NORMAL);
  }
  private recycle(img:Phaser.GameObjects.Image) {
    if (this.particles.length >= 80) img.destroy();
    else this.particles.push(img.setVisible(false).setActive(false));
  }
  flash(x: number, y: number, c: number, sc: number) {
    const i = this.particle(x, y, 'puff').setTint(c).setScale(sc * 0.5).setDepth(1.5e5).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: i, scale: sc, alpha: 0, duration: 180 + sc * 60, onComplete: () => this.recycle(i) });
  }
  sparks(x: number, y: number, c: number, n: number) {
    if (frames.busy && n>4) n = Math.ceil(n*.7);
    for (let k = 0; k < n; k++) {
      const i = this.particle(x, y, 'spark').setTint(c).setDepth(1.5e5).setScale(0.6);
      this.tweens.add({ targets: i, x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.7) * 22, alpha: 0, duration: 220 + Math.random() * 160, onComplete: () => this.recycle(i) });
    }
  }
  puffs(x: number, y: number, n: number, c: number) {
    if (frames.busy && n>3) n = Math.ceil(n*.7);
    for (let k = 0; k < n; k++) {
      const i = this.particle(x + (Math.random() - 0.5) * 16, y, 'puff').setTint(c).setAlpha(0.7).setScale(0.5).setDepth(y + 30);
      this.tweens.add({ targets: i, y: y - 30 - Math.random() * 30, x: i.x + 8 + Math.random() * 10, scale: 1.6 + Math.random(), alpha: 0, duration: 900 + Math.random() * 700, onComplete: () => this.recycle(i) });
    }
  }

  private drawStatuses(a:number) {
    const boxes:StatusBox[]=[], k=1/(this.zoom*UIS);
    const view=this.cameras.main.worldView, screens=interceptionPlan(this);
    const put=(v:View,slot:'commandLabel'|'screenLabel',status:Status,x:number,y:number,row=0)=>{
      const s=toScreen(x,y);
      if(!view.contains(s.x,s.y))return;
      const label=v[slot] ??= this.add.text(0,0,'',{
        fontFamily:'"Chakra Petch", system-ui, sans-serif',fontSize:'11px',fontStyle:'bold',
        color:'#131d23',resolution:RES
      }).setOrigin(.5).setDepth(250001);
      drawStatus(this.top,label,status,s.x,s.y+rimRadius(v.u,k)/2+(20+25*row)*k,k,boxes);
    };
    for(const v of this.views) {
      const u=v.u;
      if(!this.seen(u))continue;
      const x=u.px+(u.x-u.px)*a, y=u.py+(u.y-u.py)*a;
      // Dormant patrols can be visible and unaware even before their health bar appears.
      const status=u.alive && !u.rise && commandStatus(u,u.team==='enemy' ? awarenessAt(this,u) : undefined);
      if(status)put(v,'commandLabel',status,x,y);
      // Interception feedback can coexist with a command or awareness state.
      const caught=(v.screenUntil??0)>this.fxNow;
      const plan=caught ? undefined : screens.get(u.id);
      if(caught || plan)put(v,'screenLabel',interceptionStatus(plan?.chance),plan?.x??x,plan?.y??y,status?1:0);
    }
    return boxes;
  }

  private drawParticleFields(a:number) {
    const tick=this.sim.tick+a;
    let charging:number|undefined, shorting:number|undefined;
    for (const v of this.views) {
      const u=v.u;
      const visible=u.alive && v.high.visible && (u.team!=='enemy' || this.seen(u));
      v.commandLabel?.setVisible(false);
      v.screenLabel?.setVisible(false);
      if(v.overloadLabel && (!visible || !u.overloadUntil)) {
        v.overloadLabel.destroy();
        v.overloadLabel=undefined;
      }
      if(!visible)continue;
      if(u.overloadUntil) {
        const left=Math.max(0,(u.overloadUntil-tick)*DT);
        // Don't lay an opaque caption over the first flash of the beam.
        // Plan always shows the exact timer, even on the frame of impact.
        shorting=PC14.overload-left;
        const label=v.overloadLabel ??= this.add.text(0,0,'',{
          fontFamily:'"Chakra Petch", system-ui, sans-serif',fontSize:'12px',fontStyle:'bold',
          backgroundColor:'#072230',color:'#92f8ff',padding:{x:5,y:2},resolution:RES
        }).setOrigin(.5,0).setDepth(250001);
        const k=1/this.zoom;
        label.setText('SYSTEM OVERLOAD  '+(Math.ceil(left*10)/10).toFixed(1)+'s')
          .setAlpha(this.paused?1:Phaser.Math.Clamp((shorting-.21)/.11,0,1))
          .setScale(k).setPosition(v.high.x,v.high.y+this.scaleOf(u)*19+4*k);
        this.fields.overload(v.high.x,v.high.y,this.scaleOf(u),u.id,shorting,v.hunter?.contactsForOverload());
      }
      // The Warlord carries the same PC-14 as a refitted Bastion.
      const gun=u.weapons.find(w=>w.itemId===PC14.id && w.charge);
      if(gun?.charge) {
        charging=(tick-gun.charge.start)*DT;
        if(!v.hunter?.placeCharge()) {
          const heading=dirIndex(lerpAng(u.ptorso,u.torso,a))*Math.PI*2/DIRS;
          this.fields.spriteCharge(v.high,heading,chargeFraction(gun,tick));
        }
      }
    }
    this.fields.finish();
    const rate=this.combatHeld ? 0 : this.speed*BASE_SPEED*this.slow;
    sfx.syncPhase('pc_charge',charging,rate);
    sfx.syncPhase('pc_arc',shorting,rate);
  }

  render(dt: number) {
    const tour=this.air?.survey;
    const a = tour?.alpha ?? this.alpha;
    const sec = this.paused || this.reviewHeld || this.air?.defeat ? 0 : dt * this.speed * BASE_SPEED;
    this.demolition?.update(sec*this.slow);
    if (this.views.length < this.sim.units.length) for (const u of this.sim.units.slice(this.views.length)) this.addView(u);
    // A fresh scene starts with a clear fog texture and daylight sprites.
    // Leave fogV invalid until play begins, even if time is still paused.
    const clearSurvey=this.air && this.briefing && this.air.sweep===0;
    if(this.air)this.fogRT.setVisible(!clearSurvey);
    if (!this.canalOverview && !clearSurvey && this.fogV !== this.sim.visVersion) {
      const {vis,explored} = this.sim;
      let changed = this.fogV < 0;
      if (this.fogTiles.length !== vis.length) this.fogTiles = new Uint8Array(vis.length);
      for(let i=0;i<vis.length;i++) {
        const state = vis[i] ? 2 : explored[i];
        if (state !== this.fogTiles[i]) { changed = true; this.fogTiles[i] = state; }
      }
      this.fogV = this.sim.visVersion;
      if (changed) this.drawFog();
    }
    const clock=this.sim.tick+a;
    // Two H1Es can paint the same mech. Show the nearest release on its armor.
    const scans=new Map<number,number>();
    let firstShotAge=-1, retained=false;
    for(const e of this.sim.enemies) {
      const lock=e.weapons[0]?.painting;
      if(!lock || !e.alive) continue; // Warn the target even when the shooter is in fog.
      const age=clock-lock.start, locked=e.weapons[0].tracking===lock.target;
      const u=locked ? age/(H1E.search+H1E.scan) : (age-H1E.search)/H1E.scan;
      if(u>=0) scans.set(lock.target,Math.max(scans.get(lock.target)??0,u));
      // Keep one warning for the earliest launch, even with several scanners.
      if(age>firstShotAge) { firstShotAge=age; retained=locked; }
    }
    sfx.syncScan(firstShotAge<0 ? undefined : firstShotAge*DT/BASE_SPEED,retained,
      this.combatHeld ? 0 : this.speed*this.slow);
    const radarTime=this.sim.time+this.acc;
    const relays:Unit[]=[], receivers:Unit[]=[];
    for (const v of this.views) {
      const u = tour?.actors.get(v.u.id) ?? v.u;
      if (u.team === 'enemy') {
        if(v.roost){
          v.low.setVisible(false);v.high.setVisible(false);v.shadow.setVisible(false);
          v.roost.draw(u,radarTime,u.alive?this.seen(u):this.tileState(u.x,u.y)>=1);
          continue;
        }
        if (!tour && !this.canalOverview) this.contacts.sync(this.sim,u.id,v);
        const show = u.alive ? this.seen(u) : !this.canalOverview && this.tileState(u.x,u.y)>=(this.sim.shroud?2:1);
        v.low.setVisible(show); v.high.setVisible(show); v.shadow.setVisible(show);
        if (!show) { v.hunter?.leaveVision(); continue; }
        if (u.alive && u.active && !u.rise && u.kind!=='radar') receivers.push(u);
      }
      const x = u.px + (u.x - u.px) * a, y = u.py + (u.y - u.py) * a;
      const s = toScreen(x, y);
      const face = lerpAng(u.pface, u.face, a), torso = lerpAng(u.ptorso, u.torso, a);
      const fi = dirIndex(face), ti = dirIndex(torso);
      const age = v.dieAt === undefined ? 1e9 : this.fxNow - v.dieAt;
      const wreck=!u.alive && !!v.hunter;
      const reactorAge=v.reactor?.age??10.4;
      // A save contains the destroyed chassis, never a pending cinematic.
      // Reapply its stripped geometry once the model is available.
      if(wreck && !v.wreckMasked && v.hunter) {
        const {waves}=profileFor(u);
        if(reactorAge>=waves[waves.length-1].at)
          v.wreckMasked=v.hunter.removeArmor(wreckMask(u),true);
      }
      const collapse=wreck?Math.max(0,reactorAge-RUPTURE):age/1000;
      // Keep the pre-rupture pose during the two vent bursts, as in the V7 scene.
      // Gameplay still treats the mech as destroyed from the lethal hit onwards.
      const pose=v.reactor && reactorAge<RUPTURE ? {...u,alive:true} : u;
      // Leave a generous margin for a pan, a jump and the tallest chassis.
      // Keep transforms, fire events, debris and visibility independent of culling.
      const view = this.cameras.main.worldView;
      const outside = view.width > 0 && (s.x < view.left-160 || s.x > view.right+160 ||
        s.y < view.top-160 || s.y > view.bottom+280);
      const poseDt=this.air?.defeat?.unit===u ? dt : tour?.dt ?? (this.briefing ? 0 : sec*this.slow);
      if(v.hunter && u.team==='player') {
        const flash=u.alive && u.scannedAt!==undefined ? Math.max(0,1-(clock-u.scannedAt)*DT/(.105*BASE_SPEED)) : 0;
        v.hunter.setScan(flash>0 ? 1 : scans.get(u.id)??-1,flash);
      }
      if(this.repairView && v.hunter && u.team==='player') this.repairView.bind(v.hunter,u);
      const hunter = v.hunter?.battle(tour?.sim ?? this.sim, pose, poseDt,
        face, torso, collapse, this.zoom*UIS*this.scaleOf(u), a, outside && !v.reactor);
      const gun=v.tank && u.weapons[0];
      const tank = v.tank?.battle(x,y,face,torso,this.zoom*UIS,this.sim.time+this.acc,u.alive,gun?.painter);
      let bob = 0;
      if (u.kind === 'mech') {
        // lost limbs stay visible: charred stumps on the sprite, and a thin smoke trail from a mech that has lost one
        const P = u.parts, legs = P ? (P.ll.hp <= 0 ? 1 : 0) | (P.rl.hp <= 0 ? 2 : 0) : 0, arms = P ? (P.la.hp <= 0 ? 1 : 0) | (P.ra.hp <= 0 ? 2 : 0) : 0;
        // A pending model has no sprite yet. Only animate the two-piece
        // sprites for unmodelled units or an explicit renderer fallback.
        if (!hunter && v.high.visible) {
          v.low.setTexture(mechKey(this, 'legs', u.team, fi, u.alive ? legs : 0));
          v.high.setTexture(mechKey(this, 'torso', u.team, ti, u.alive ? arms : 0));
          if (v.hunter) { v.low.setVisible(true); v.high.setScale(v.low.scaleX); }
        }
        // smoke rises from each stump: a thicker plume for the first few seconds after the limb goes, then a thin wisp
        if (u.alive && (legs || arms) && sec > 0) for (const l of ['la', 'ra', 'll', 'rl'] as Loc[]) {
          if (P![l].hp > 0) continue;
          const age = (this.time.now - (this.limbAt.get(u.id)?.[l] ?? -1e9)) / 1000, fresh = age < LIMB_SMOKE_S;
          if (Math.random() > (fresh ? 0.45 : 0.07)) continue;
          const arm = l === 'la' || l === 'ra', side = l === 'la' || l === 'll' ? -1 : 1, th = arm ? torso : face, k = this.scaleOf(u) * 1.45;
          const lx = arm ? -2 : 0, ly = side * (arm ? 13 : 7), c = Math.cos(th), sn = Math.sin(th), wx = lx * c - ly * sn, wy = lx * sn + ly * c;
          const x0 = s.x + (wx - wy) * 0.72 * k, y0 = s.y + (wx + wy) * 0.36 * k - (arm ? 31 : 9) * k - (arm ? bob : 0);
          const t = this.add.image(x0 + (Math.random() - 0.5) * 3, y0, 'puff').setTint(fresh ? 0x5a5550 : 0x3a3633).setAlpha(fresh ? 0.6 : 0.4).setScale(fresh ? 0.4 : 0.25).setDepth(s.y + 1);
          this.tweens.add({ targets: t, alpha: 0, y: y0 - (fresh ? 34 : 22), x: x0 + 5 + Math.random() * 4, scale: fresh ? 1.1 : 0.7, duration: fresh ? 1300 : 1000, onComplete: () => t.destroy() });
        }
        bob = !hunter && u.moving ? Math.abs(Math.sin(u.stride * 3.2)) * 3 : 0;
      } else if (u.kind === 'tank') {
        if (!tank) {
          v.low.setVisible(true).setTexture(`hull_${fi}`);
          v.high.setTexture(`tturret_${ti}`).setScale(v.low.scaleX);
        }
      }
      else if (u.kind==='radar') {
        const on=powered(this.sim.units,u);
        v.high.setVisible(!u.satelliteOf && u.alive);
        if (on) {
          relays.push(u);
          if (!u.satelliteOf) v.high.setFrame(dishFrame(radarTime));
        }
        const tint=on?0xffffff:0x576576;
        // Canvas ignores tint. Keep inactive transmitters legible there too.
        const opacity=on?1:.48;
        v.low.setTint(tint).setAlpha(opacity); v.high.setTint(tint).setAlpha(opacity);
      }
      else if (this.textures.exists(DRUM_TURRET)) {
        const direction = dirIndex(u.torso); // match muzzle direction even between simulation ticks
        const pose = u.alive && v.recoilAt !== undefined ? drumRecoilPose(this.fxNow - v.recoilAt) : 0;
        if (v.low.texture.key === S3_KEY) v.high.setFrame(headFrame(u.torso,pose));
        else v.high.setTexture(DRUM_TURRET, pose ? DIRS + 1 + (pose - 1) * DIRS + direction : direction);
      }
      else v.high.setTexture(`tgun_${ti}`);
      // jump jets: an arc above the ground with a jet trail; the shadow stays on the ground
      let lift = 0;
      v.jets?.clear();
      if (u.jump) {
        const k = jumpPhase(u.jump, a);
        lift = jumpHeight(k) * (40 + u.jump.dur * 30);
        if (hunter && v.hunter) {
          const jets = v.jets ??= this.add.graphics();
          v.hunter.jumpJets(jets.setDepth(s.y + 59), s.x, s.y - lift, k);
        } else if (sec > 0 && Math.random() < 0.7) { const t = this.add.image(s.x + (Math.random() - 0.5) * 10, s.y - lift + 4, 'puff').setTint(0xffb050).setScale(0.5).setDepth(s.y - 1).setBlendMode(Phaser.BlendModes.ADD); this.tweens.add({ targets: t, alpha: 0, y: t.y + 14, scale: 1.1, duration: 300, onComplete: () => t.destroy() }); }
      }
      // coming up through the hatch: below ground to start with, and hidden by the ground in front of the opening
      if (u.rise || v.pit) lift = this.riseLift(v, s);
      v.shadow.setVisible((!v.hunter || v.high.visible) && !tank && (!u.rise || u.team === 'enemy') && (!hunter || !u.alive || !!u.jump));
      if (u.kind === 'mech' && v.shadow.visible) {
        v.shadow.setTexture(footShadow(this,fi)).setPosition(s.x,s.y+1).setScale(this.scaleOf(u));
        v.shadow.setAlpha(Math.max(.18,1-Math.max(0,lift)/110));
      } else v.shadow.setPosition(s.x,s.y+2);
      v.low.setPosition(s.x, s.y - lift).setDepth(s.y + (lift > 0 ? 60 : 0));
      v.high.setPosition(s.x, s.y - bob - lift).setDepth(s.y + 0.5 + (lift > 0 ? 60 : 0));
      const burst=tank && v.tank?.support(this.sim.time+this.acc);
      if(burst) {
        const target=this.sim.units.find(t=>t.id===burst.p.tgt);
        this.autocannon.support(burst.p,burst.origin,this.ballisticPoint(burst.p,target),burst.start);
      }
      if (u.alive && u.parts) { if (u.over > 0) v.high.setTint(Math.sin(this.time.now / 90) > 0 ? 0xbfefff : 0xffffff); else v.high.clearTint(); }
      if (wreck && hunter) {
        v.shadow.setVisible(false);
        v.high.setTint(reactorTint(reactorAge));
      } else if (!u.alive && !u.offline) {
        if (u.kind === 'mech' && age < BLAST_MS) {
          // death throes: the mech shudders and flickers hot until the reactor goes
          const j = (Math.random() - 0.5) * 3.5, hot = Math.sin(age / 35) > 0;
          if (!hunter) { v.low.setPosition(s.x + j, s.y).clearTint(); v.high.setPosition(s.x + j * 1.5, s.y - (Math.random() - 0.5) * 2).setAngle(j * 1.2).setTint(hot ? 0xffb490 : 0xffffff); }
        } else {
          v.low.setTint(0x3a3633); v.high.setTint(0x2e2a28);
          if (u.kind === 'mech' && !hunter) {
            // the torso topples onto the wreck, with a small bounce as it lands
            const e = Phaser.Math.Easing.Bounce.Out(Math.min(1, (age - BLAST_MS) / TOPPLE_MS));
            v.high.setPosition(s.x + 6 * e, s.y + 18 * e).setAngle(12 * e);
          }
          // fresh wrecks burn for a while: flickering flames over the hull
          const burn = age - BLAST_MS;
          if (burn < BURN_MS && sec > 0 && Math.random() < (burn < 2500 ? 0.55 : 0.25)) {
            const f = this.add.image(s.x + (Math.random() - 0.5) * 18, s.y - 6 - Math.random() * 10, 'puff').setTint(Math.random() < 0.5 ? 0xff9a40 : 0xffd070).setScale(0.35).setDepth(s.y + 1).setBlendMode(Phaser.BlendModes.ADD);
            this.tweens.add({ targets: f, y: f.y - 14 - Math.random() * 10, scale: 0.1, alpha: 0, duration: 380 + Math.random() * 240, onComplete: () => f.destroy() });
          }
        }
        v.smokeT -= sec;
        if (v.smokeT <= 0 && sec > 0) { v.smokeT = 0.35 + Math.random() * 0.3; this.puffs(s.x, s.y - 8, 1, 0x3e3a36); }
      }
    }
    this.gateView?.draw();
    this.alarmView?.draw(this.combatHeld ? 0 : this.speed*this.slow);
    this.wireView?.draw(this);
    // see-through buildings: fade any building standing in front of a live unit
    for (const b of this.blds) b.img.setAlpha(1);
    for (const v of this.views) {
      const u=tour?.actors.get(v.u.id) ?? v.u;
      if (!u.alive || ((tour || this.sim.shroud || this.mission==='tut1') && !this.seen(u))) continue;
      const s = toScreen(u.x, u.y);
      if (!tour && u.moving && u.kind !== 'turret') this.knockProps(u.x, u.y, 0.5);
      for (const b of this.blds) {
        if (b.y <= s.y || s.x < b.l - 10 || s.x > b.r + 10) continue;
        if (s.y - 70 < b.base && s.y > b.top) b.img.setAlpha(0.35);
      }
    }
    // projectiles
    for (const p of this.sim.projs) {
      if (p.delay > 0) continue;
      if (p.kind === 'missile') {
        if (p.t>0 && !this.missiles.has(p)) {
          const src=this.views.find(v=>v.u.id===p.src);
          const offset=src?.hunter?.muzzle('missile',this.missiles.nextPort(src.u.id));
          const start=offset && src ? {x:src.high.x+offset.x,y:src.high.y+offset.y}
            : src ? this.muzzle(src.u) : toScreen(p.sx,p.sy);
          this.missiles.launch(p,start,this.sim.time);
        }
        continue;
      }
      if(p.kind==='ballistic') {
        const target=this.sim.units.find(u=>u.alive&&!u.rise&&u.team!==p.team&&Math.hypot(u.x-p.tx,u.y-p.ty)<=p.splash);
        const end=this.ballisticPoint(p,target);
        if(p.t>0&&!this.autocannon.has(p))this.autocannon.launch(p,this.ballisticOrigin(p),end,this.sim.time);
        this.autocannon.aim(p,end);
      }
    }
    this.missiles.draw(this.sim.time+this.acc);
    this.autocannon.draw(this.sim.time+this.acc);
    this.evadeFX.draw(this.sim.time+this.acc,this.zoom*UIS,a);
    for (const id of this.turretShots.keys()) if (!this.sim.projs.some(p => p.id === id)) this.turretShots.delete(id);

    // ground overlays: selection, path, markers
    const drill = !!this.sim.map.awareness;
    const gg = this.ground; gg.clear();
    this.drawHatch(gg);
    // Guided terrain keeps explored salvage. Elsewhere pickups need live sight.
    for (const c of this.sim.crates) {
      if (!this.crateViews.has(c.id)) this.crateViews.set(c.id, placeSalvage(this, c));
    }
    let pickupVisible=!this.coach?.pickup;
    const salvagePx=1/(this.zoom*UIS), screen=this.cameras.main.worldView;
    for (const [id, img] of this.crateViews) {
      const c = this.sim.crates.find(q => q.id === id);
      if (!c) { img.destroy(); this.crateViews.delete(id); continue; }
      const guided = !!this.ui.portrait && !!this.coach?.pickup && this.coach.at === c;
      showSalvage(img, this.tileState(c.x, c.y)>=(this.sim.shroud?2:1), guided);
      if(guided)pickupVisible=img.visible;
      if(img.visible && !guided && img.x>=screen.left-64 && img.x<=screen.right+64 &&
          img.y>=screen.top-48 && img.y<=screen.bottom+48) salvageCue(gg,img,salvagePx);
    }
    this.radarField.draw(gg,this.sim.map,relays,receivers,radarTime,a,1/(this.zoom*UIS));
    // Paint contacts under the existing selection ring and path overlays.
    for (const v of this.views) {
      if(this.recovery && v.u===this.sim.player[2])continue;
      if(v.hunter && v.high.visible && !v.shadow.visible && !v.u.rise)v.hunter.groundShadow(gg);
    }
    for (const v of this.views) v.tank?.groundShadow(gg);
    // overcharged mechs: a pulsing ring on the ground under them for as long as it runs
    for (const u of this.sim.player) {
      if (drill || !u.alive || u.over <= 0) continue;
      const s = toScreen(u.px + (u.x - u.px) * a, u.py + (u.y - u.py) * a), ph = (this.time.now / 500) % 1;
      gg.lineStyle(3, 0x7fdcff, 0.9); gg.strokeEllipse(s.x, s.y, 64, 32);
      gg.lineStyle(2, 0x9fe8ff, 1 - ph); gg.strokeEllipse(s.x, s.y, 64 + ph * 40, 32 + ph * 20);
    }
    // paused mechs: an amber ring and a small pause mark on the ground beside them
    for (const u of this.sim.player) {
      if (drill || !u.alive || !u.held) continue;
      const s = toScreen(u.px + (u.x - u.px) * a, u.py + (u.y - u.py) * a), k = this.scaleOf(u);
      gg.lineStyle(2, 0xffc24a, 0.9); gg.strokeEllipse(s.x, s.y, 84 * k, 40 * k);
      gg.fillStyle(0xffc24a, 0.95); gg.fillRect(s.x + 44 * k, s.y - 8, 4, 14); gg.fillRect(s.x + 51 * k, s.y - 8, 4, 14);
    }
    this.updateForecast(dt);
    // Cover uses the same movement cue, drawn above the barricade instead of behind it.
    const tg = this.top; tg.clear();
    this.spotters.clear();
    // Both sockets need this frame's transforms, including walk and jump height.
    for(const v of this.views) {
      const u=v.u, gun=v.tank && u.weapons[0];
      // A retained lock lets the next scan skip the sweep. Only painting lights the laser.
      if(!gun?.painting || !u.alive || !this.seen(u)) continue;
      const {target:id,start}=gun.painting;
      const turret=v.tank?.muzzle('Turret');
      const target=this.views.find(other=>other.u.id===id && other.u.alive);
      if(turret && target) drawSight(this.spotters,turret,lerpAng(u.ptorso,u.torso,a),
        {x:target.high.x,y:target.high.y-49*this.scaleOf(target.u)},
        clock-start,this.zoom*UIS,gun.tracking===id);
    }
    const coach=this.coach;
    // Some lessons identify the unit only by its squad card. Resolve it for
    // rendering without changing the coach's camera or input coordinates.
    const card=coach?.btn?.startsWith('card') ? this.sim.player[Number(coach.btn.slice(4))] : undefined;
    const focus=this.ui?.portrait && pickupVisible ? card ?? (coach?.frameTarget ? coach.at : undefined) : undefined;
    const hint=coach?.at;
    const destination=hint && (!focus || coach?.coverMark) && !coach?.pickup && coach?.btn!=='mode'
      && !(this.mission==='tut1' && coach?.label) && !('hp' in hint);
    if (destination) {
      const ring = this.coach?.coverMark || this.coach?.groundMark ? tg : gg;
      moveCue(ring,toScreen(hint.x,hint.y),1/(this.zoom*UIS),cueBeat(this.time.now,this.reducedMotion.matches));
    }
    if(this.air&&this.paused&&!this.briefing&&!this.sim.result){
      const {map,vis,playerSees}=this.sim;
      const visible=[...playerSees].filter(e=>e.alive);
      if(visible.length){
        gg.fillStyle(0xff6047,.20);
        for(let i=0;i<vis.length;i++)if(vis[i]&&!map.blocked[i]){
          const x=i%map.w,y=Math.floor(i/map.w);
          if(visible.some(e=>this.sim.observes(e,{x:x+.5,y:y+.5}))){
            gg.fillPoints([toScreen(x,y),toScreen(x+1,y),toScreen(x+1,y+1),toScreen(x,y+1)],true);
          }
        }
      }
    }
    const focused = this.live();
    const deferred = drill ? [] : this.sim.player.filter(u=>u.alive && !u.jump && !u.rise &&
      (focused.includes(u) || this.sim.hasCover(u,this.sim.size(u))));
    const lanes:AttackLanes=new Map();
    const goals=this.prepareCoverGoals(focused);
    const threats = this.canalOverview ? new Map<Unit,Threat>() : drawIntent(this,1/(this.zoom*UIS),this.handoffs,dt,deferred,lanes,goals);
    this.routes.draw(1 / (this.zoom * UIS));
    if (this.paused && !this.sim.result) {
      const pixel=1/(this.zoom*UIS);
      if (this.fcSpan) drawForecastFire(this,pixel,drill ? lab.shotStyle : undefined,lanes);
      if (this.justRewound && this.fc.some(f=>f.end>0)) pulseOrigins(gg,this.sim.player,this.fcClock,pixel);
    }
    // Only explicit attack orders get the matching blue rim. Auto-aim can change without a player command.
    const assigned = new Set<Unit>();
    for (const u of this.sim.player) if (u.alive && u.jump) this.jumpArc(gg, { x: u.jump.sx, y: u.jump.sy }, { x: u.jump.tx, y: u.jump.ty }, 0x7fdcff, this.paused ? 1 : 0.6);
    for (const u of this.sim.player) {
      if (!u.alive) continue;
      if (u.order === 'attack' && !u.auto && u.target) assigned.add(u.target);
      const sel = this.live().includes(u);
      if (!u.queue?.length) continue;
      let at: { x: number; y: number } = u.jump ? { x: u.jump.tx, y: u.jump.ty } : u.dest ?? this.attackEnd(u, -1) ?? u;
      for (const [i, st] of u.queue.entries()) {
        const p0 = toScreen(at.x, at.y);
        if (st.k === 'attack') {
          const t = st.t; if (!t.alive) continue;
          assigned.add(t);
          const wk = this.attackWalk(u, i);
          if (wk) at = wk[wk.length - 1];
        } else if (st.k === 'move') {
          if (!this.sim.result && (sel || this.paused) && !this.fc.find(f => f.u === u)?.moves.has(i)) {
            this.routes.queuedMove(u, at, st, !!st.atk, sel);
          }
          at = st;
        } else {
          const ab = u.ability; if (!ab) continue;
          if (ABILITY[ab].target) {
            const t = this.sim.abilityTarget({ ...u, x: at.x, y: at.y } as Unit, st.x, st.y);
            if (ab === 'jump') { this.jumpArc(gg, at, t, t.ok ? 0x7fdcff : 0xff5a36, sel ? 1 : 0.55); if (t.ok) at = { x: t.x, y: t.y }; }
            else { const q1 = toScreen(t.x, t.y); if (sel) gg.lineStyle(1.5, 0xe9ecef, 0.5), gg.lineBetween(p0.x, p0.y - 40, q1.x, q1.y); this.smokeArea(gg, t, sel ? 1 : 0.55); }
          } else {
            gg.lineStyle(2.5, 0x7fdcff, sel ? 0.95 : 0.55); gg.strokeEllipse(p0.x, p0.y, 44, 22); gg.strokeEllipse(p0.x, p0.y, 30, 15);
          }
        }
      }
    }
    if (!drill) for (const t of assigned) {
      if (!t.alive || !this.seen(t)) continue;
      const q = toScreen(t.px+(t.x-t.px)*a,t.py+(t.y-t.py)*a), px=1/(this.zoom*UIS);
      drawSelection(gg,q,rimLayout(rimRadius(t,px),px,threats.get(t)?.angles??[]),px);
    }
    for (const m of this.markers) {
      m.t -= dt; const q = toScreen(m.x, m.y), k = 1 - m.t / 0.9;
      gg.lineStyle(2, m.c, Math.max(0, m.t)); gg.strokeEllipse(q.x, q.y, 20 + k * 40, 10 + k * 20);
    }
    this.markers = this.markers.filter(m => m.t > 0);
    // Follow the actual obstructions, including simultaneous drops and saved games.
    for (const [sm,screen] of this.smokeViews) if (!this.sim.smokes.includes(sm)) {
      screen.destroy(); this.smokeViews.delete(sm);
    }
    for (const sm of this.sim.smokes) {
      let screen=this.smokeViews.get(sm);
      if (!screen) { screen=new SmokeScreen(this,sm); this.smokeViews.set(sm,screen); }
      const age=SMOKE.duration-sm.t+this.alpha*DT;
      if (this.paused && age<.42) this.smokeArea(gg,sm);
      screen.update(age,this.sim.player);
    }
    this.drawFires(gg, dt);
    // hold and extraction zones: a ring that fills as the timer runs
    for (const o of this.sim.objectives) {
      if (o.done || !o.active || o.kind === 'destroy' || o.kind === 'kill') continue;
      const c = toScreen(o.x, o.y), col = o.kind === 'extract' ? 0x8fe388 : 0x7fdcff, rx = o.r * 45.25, ry = o.r * 22.63;
      gg.lineStyle(2, col, 0.35 + 0.25 * Math.sin(this.time.now / 300)); gg.strokeEllipse(c.x, c.y, rx * 2, ry * 2);
      if (o.prog > 0) {
        gg.lineStyle(4, col, 0.95); gg.beginPath();
        const f = o.prog / o.need, n = Math.max(2, Math.ceil(48 * f));
        for (let k = 0; k <= n; k++) { const a = -Math.PI / 2 + f * Math.PI * 2 * k / n, x = c.x + Math.cos(a) * rx, y = c.y + Math.sin(a) * ry; if (k) gg.lineTo(x, y); else gg.moveTo(x, y); }
        gg.strokePath();
      }
    }
    // The hull drives the selection index; the independently rotating torso drives weapon limits.
    if (this.hoverT > 0) { this.hoverT -= dt; if (this.hoverT <= 0) this.hover = null; }
    if (this.hover && (!this.hover.alive || !this.seen(this.hover))) this.hover = null;
    this.coverOverlay.frame([
      ...this.rocks.map(r=>({img:r.img,unit:false})),
      ...this.blds.map(b=>({img:b.img,unit:false})),
      ...this.props.filter(p=>!p.down).map(p=>({img:p.img,unit:false})),
      ...this.views.flatMap(v=>{
        // The lift's geometry mask limits which part of a rising unit is visible.
        const c=toScreen(v.u.x,v.u.y), rx=HATCH_R*TW, ry=rx/2;
        const clip=v.pit?[{x:c.x-rx,y:c.y-400},{x:c.x+rx,y:c.y-400},{x:c.x+rx,y:c.y},{x:c.x,y:c.y+ry},{x:c.x-rx,y:c.y}]:undefined;
        return [v.low,v.high].map(img=>({img,unit:true,clip}));
      }),
    ]);
    const rims=this.drawCoverPreviews(gg,a,threats,goals);
    if (!drill) for (const u of focused) {
      this.guides.draw(gg,u,a,sec,1 / (this.zoom * UIS),!!this.hover,focused.length > 1,rims.get(u));
    }
    // armed ability: reach ring, then a live preview of exactly what it will do at the aim point
    // in Plan, aim from where the mech will be once its queued orders are done
    const au0 = this.ui.mode === 'ability' ? this.ui.abUnit : null;
    const au = au0 && (coversCaster(au0,this.ui.aim ?? this.coach?.at,SMOKE.radius) ? au0 : this.abilityOrigin(au0));
    if (au?.ability) {
      const R = ABILITY[au.ability].range, c = toScreen(au.x, au.y);
      gg.lineStyle(2, 0x7fdcff, 0.6); gg.strokeEllipse(c.x, c.y, R * TW * Math.SQRT2, R * TH * Math.SQRT2);
      const aim = this.ui.aim ?? this.coach?.at; // guided training shows what the marked spot would do
      if (aim) {
        const t = this.sim.abilityTarget(au, aim.x, aim.y), q = toScreen(t.x, t.y), col = t.ok ? 0x7fdcff : 0xff5a36;
        if (au.ability === 'jump') {
          // flight arc in screen space, landing pad, and the impact radius with enemies inside it marked
          this.jumpArc(gg, au, t, col);
          for (const e of this.sim.enemies) if (e.alive && this.seen(e) && Math.hypot(e.x - t.x, e.y - t.y) < LANDING_RADIUS) { const s2 = toScreen(e.x, e.y); gg.lineStyle(3, 0xff5a36, 1); gg.strokeEllipse(s2.x, s2.y, 60, 30); }
        } else if (au.ability === 'smoke') {
          this.smokeArea(gg,t,1,t.ok);
          gg.lineStyle(1.5, 0xe9ecef, 0.5); gg.lineBetween(c.x, c.y - 40, q.x, q.y);
        }
      }
    }
    // satellite ping aim: the scan circle wherever the finger is (any distance); red when no charge is ready
    if (this.ui.mode === 'ping' && this.ui.aim) {
      const t = this.sim.pingTarget(this.ui.aim.x, this.ui.aim.y), q = toScreen(t.x, t.y), col = t.ok ? PING_COL : 0xff5a36;
      const rx = PING.r * 45.25, ry = PING.r * 22.63;
      gg.fillStyle(col, 0.1); gg.fillEllipse(q.x, q.y, rx * 2, ry * 2);
      gg.lineStyle(2, col, 0.9); gg.strokeEllipse(q.x, q.y, rx * 2, ry * 2);
      gg.lineStyle(1.5, col, 0.6); gg.lineBetween(q.x - 14, q.y, q.x + 14, q.y); gg.lineBetween(q.x, q.y - 7, q.x, q.y + 7);
    }

    // beams
    const fx = this.fx; fx.clear();
    this.drawParticleFields(a);
    this.punch.begin();
    for (const b of this.beams) {
      const mount = b.source?.high.visible ? b.source.hunter?.muzzle('energy', b.arm) : undefined;
      const s1 = toScreen(b.x1, b.y1), s2 = b.end ?? toScreen(b.x2, b.y2);
      if (mount && b.source) { s1.x = b.source.high.x + mount.x; s1.y = b.source.high.y + mount.y + 44; }
      if (b.pc) {
        const age=Math.max(0,this.sim.time+a*DT-b.pc.time);
        b.t=.61-age;
        if (b.t>0) drawDischarge(fx,s1.x,s1.y-(mount ? 44 : 74),s2.x,s2.y-(b.end?0:b.pc.height),age);
        continue;
      }
      if (b.punch) {
        // The muzzle follows the rig. Sparks stay where the hit occurred.
        const age = (this.fxNow - b.punch.start) / 1000;
        b.t = this.punch.draw(b.punch, age, b.arm, s1.x, s1.y-44, s2.x, s2.y-(b.punch.hit && !b.end ? b.punch.height : 0));
        continue;
      }
      b.t -= dt;
      fx.lineStyle(4, b.c, 0.35 * Math.max(0, b.t / 0.14)); fx.lineBetween(s1.x, s1.y - 44, s2.x, s2.y - (b.end ? 0 : 22));
      fx.lineStyle(1.5, 0xffffff, Math.max(0, b.t / 0.14)); fx.lineBetween(s1.x, s1.y - 44, s2.x, s2.y - (b.end ? 0 : 22));
    }
    this.punch.finish();
    this.beams = this.beams.filter(b => b.t > 0);

    this.repairView?.draw();
    this.garageView?.draw();
    this.terminalView?.draw(1/(this.zoom*UIS));
    if(this.mission==='tut1')this.crossingField?.draw(this,gg,tg,1/(this.zoom*UIS));
    if (this.canalOverview || (this.air&&this.briefing)) return; // No combat labels, radar pips or contacts on the tour.
    // Cards replace the health bar alone. Keep the same foot label on either side of Plan.
    const badges=this.recovery ? [] : this.drawStatuses(a);
    const cardUnits = drill || this.sim.map.watchRadar ? undefined : this.targetCards.draw(this,a,UIS,RES,badges);
    // health bars and target brackets
    this.wingView?.draw(this,gg,tg,RES,cardUnits);
    this.switches?.draw(this,gg,BASE_SPEED*this.speed,1/(this.zoom*UIS));
    if(this.recovery){tg.clear();return;}
    this.drawFocus(focus,a);
    for (const v of this.views) {
      const u = v.u;
      if (!u.alive || u.rise) continue;
      if (cardUnits?.has(u) || (this.sim.map.watchRadar && u.kind==='radar')) continue;
      if (u.team === 'enemy' && ((!u.active && u.hp === u.maxHp) || !this.seen(u))) continue;
      const s = toScreen(u.px + (u.x - u.px) * a, u.py + (u.y - u.py) * a);
      // Keep the tile identifiable and tappable even on a slow download.
      // Observe the same visibility rules as the health bar above it.
      if (v.hunter && !v.high.visible) {
        const y=s.y-26;
        tg.fillStyle(0x0c171d,.9).fillCircle(s.x,y,11);
        tg.lineStyle(2,u.team==='player'?0x8fe388:0xff5a36).strokeCircle(s.x,y,8);
        tg.fillStyle(0xffffff).fillCircle(s.x,y,3);
      }
      // Keep the health bar clear of the roof, antenna and launcher at every heading.
      const w = 40, y = s.y - (u.kind === 'mech' || u.kind==='radar' ? this.focusHeight(u) : 58);
      if (!v.roost) {
        tg.fillStyle(0x000000, 0.6); tg.fillRect(s.x - w / 2 - 1, y - 1, w + 2, 5);
        const f = u.hp / u.maxHp;
        tg.fillStyle(u.team === 'player' ? (f > 0.35 ? 0x77ff63 : 0xffc24a) : 0xff5a36); tg.fillRect(s.x - w / 2, y, w * f, 3);
      }
      if (drill) {
        // Put selection and explicit attack orders beside armor. The squad
        // tracks already carry sight, lock counts and the ambush window.
        if (focused.includes(u) || assigned.has(u)) {
          const k=1/(this.zoom*UIS), x=s.x-w/2-4*k;
          tg.fillStyle(0x0c141d,.92).fillTriangle(x+k,y+1.5,x-9*k,y+1.5-7*k,x-9*k,y+1.5+7*k);
          tg.fillStyle(u.team==='player'?0x86ffbd:0xff7963,1).fillTriangle(x,y+1.5,x-8*k,y+1.5-5*k,x-8*k,y+1.5+5*k);
        }
        continue;
      }
      if (linked(this.sim.units,u)) {
        const k=1/(this.zoom*UIS);
        signalBadge(tg,s.x-w/2-12*k,y+1.5,k,radarTime);
      }
      // Only a visible observer with a personal contact can disclose a lock.
      if (u.team==='player' && !this.sim.map.watchRadar) {
        const k=1/(this.zoom*UIS), cy=y+1.5;
        if (detection(this.sim,u).seen) {
          const cx=s.x-w/2-12*k;
          tg.fillStyle(0x101d22,.96).fillRoundedRect(cx-10*k,cy-8*k,20*k,16*k,6*k);
          drawEye(tg,cx,cy,k);
        }
      }
      // An enemy's compact shield stays beside its health. Friendly cover
      // and fire directions are shown at the position they describe.
      if (u.team === 'enemy' && u.kind === 'mech') {
        const cs=this.sim.coverState(u);
        if (cs?.lvl) {
          const px=s.x+w/2+8, py=y+1;
          tg.fillStyle(0x000000,.65); tg.fillRect(px-6,py-6,12,13);
          tg.fillStyle(cs.lvl===1 ? 0xffcf7e : 0x94e6bf);
          tg.fillTriangle(px-4,py-4,px+4,py-4,px,py+5); tg.fillRect(px-4,py-4,8,4);
          if (cs.lvl===3) { tg.lineStyle(1,0xffffff); tg.strokeRect(px-6,py-6,12,13); }
        }
      }
    }
    this.contacts.draw(tg,this.sim.time,this.paused,this.zoom*UIS);
    // satellite ping: scans running now sweep a ring outward, then each pip it caught: a solid red pulsing diamond while the scan runs,
    // a hollow fading one ("last known") after. Pips of enemies in plain view are hidden (the mech itself shows).
    const now = this.sim.time;
    for (const pg of this.sim.pings) {
      const q = toScreen(pg.x, pg.y), rx = PING.r * 45.25, ry = PING.r * 22.63, k = (pg.t % 1.3) / 1.3, fade = 1 - pg.t / PING.live;
      tg.lineStyle(2, PING_COL, 0.7 * fade + 0.2); tg.strokeEllipse(q.x, q.y, rx * 2, ry * 2);
      tg.lineStyle(3, PING_COL, (1 - k) * 0.8); tg.strokeEllipse(q.x, q.y, rx * 2 * k, ry * 2 * k);
    }
    for (const [id, pp] of this.sim.pips) {
      const e = this.sim.units.find(u => u.id === id);
      if (!e || this.seen(e)) continue;
      const st = this.sim.pipState(pp), q = toScreen(pp.x, pp.y), y = q.y - 18;
      if (st.live) {
        const pulse = 0.5 + 0.5 * Math.sin(now * 8);
        tg.lineStyle(2, 0xff5a36, 0.5 * (1 - pulse)); tg.strokeCircle(q.x, y, 10 + pulse * 10);
        tg.fillStyle(0x000000, 0.6); tg.fillTriangle(q.x, y - 10, q.x + 10, y, q.x, y + 10); tg.fillTriangle(q.x, y - 10, q.x - 10, y, q.x, y + 10);
        tg.fillStyle(0xff5a36, 1); tg.fillTriangle(q.x, y - 8, q.x + 8, y, q.x, y + 8); tg.fillTriangle(q.x, y - 8, q.x - 8, y, q.x, y + 8);
      } else {
        const al = 0.9 * (1 - st.fade) + 0.1;
        tg.lineStyle(3.5, 0x000000, al * 0.6); tg.strokePoints([{ x: q.x, y: y - 8 }, { x: q.x + 8, y }, { x: q.x, y: y + 8 }, { x: q.x - 8, y }], true);
        tg.lineStyle(2, 0xff5a36, al); tg.strokePoints([{ x: q.x, y: y - 8 }, { x: q.x + 8, y }, { x: q.x, y: y + 8 }, { x: q.x - 8, y }], true);
      }
    }
    for (const ff of new Set(this.live().map(m => m.fire).filter(Boolean) as NonNullable<Unit['fire']>[])) {
      const s = ff.surface?.marker ?? toScreen(ff.x, ff.y), yy = s.y - (!ff.surface && ff.b && (!this.sim.shroud || footprint(this.sim,ff.b)>0) ? 24 : 0);
      tg.lineStyle(2, 0xff5a36, 1); tg.strokeCircle(s.x, yy, 14);
      tg.lineBetween(s.x - 22, yy, s.x - 8, yy); tg.lineBetween(s.x + 8, yy, s.x + 22, yy);
      tg.lineBetween(s.x, yy - 22, s.x, yy - 8); tg.lineBetween(s.x, yy + 8, s.x, yy + 22);
      if (ff.b) {
        const bl = this.blds.find(q => q.b === ff.b);
        if (bl && (!this.sim.shroud || footprint(this.sim,ff.b)===2)) { const f = ff.b.hp / ff.b.maxHp, by = bl.top - 8; tg.fillStyle(0x000000, 0.6); tg.fillRect(bl.x - 21, by - 1, 42, 5); tg.fillStyle(0xffc24a); tg.fillRect(bl.x - 20, by, 40 * f, 3); }
      }
    }
  }
}
