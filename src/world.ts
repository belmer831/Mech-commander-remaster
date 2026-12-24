import { guard } from './guard';
import Phaser from 'phaser';
import { MissileFX } from './missiles';
import { Hunter, jumpHeight, jumpPhase } from './hunter';
import { makeArt, buildingKey, siteKey, wallKey, mechKey, SPR_CX, SPR_CY, SPR } from './art';
import { toScreen, toWorld, dirIndex, angDiff, lerpAng, TW, TH, MAP_PX_W, MAP_PX_H } from './iso';
import { MISSIONS, makeDrill, DRILL_TARGETS, type DrillTarget, type MissionId, type Building, type Prop } from './map';
import { Sim, DT, Unit, ABILITY, REAR_ARC, PING, PING_COL, RISE, coolShare } from './sim';
import type { UI } from './ui';
import { recordRun } from './sandboxReport';
import { TUTS, isTut, tutSquad, setupTut, takeCheckpoint, grade, recordTut, showBrief, hideBrief, type Coach, type TutDef, type TutId, type TutState, type TutResult } from './tutorials';
import { campaign, finishMission, maxArmor, type RosterMech } from './campaign';
import { LOCS, type Loc } from './sim';
import { forecastAll, posAt, type Forecast } from './forecast';

const SAVE_KEY = 'mech-proto-mission-v1';
// which mission the squad is on (set by the hangar when it deploys; a resumed mission reads it back)
const MISSION_KEY = 'mech-proto-mission-id';
export const missionStore = {
  get(): Mid { try { const v = localStorage.getItem(MISSION_KEY); return v && (v in MISSIONS || isTut(v)) ? v as Mid : 'dustline'; } catch { return 'dustline'; } },
  set(v: Mid) { try { localStorage.setItem(MISSION_KEY, v); } catch { /* storage blocked */ } },
};
// the sandbox fields the hangar's mechs and loadouts at full armor, and nothing that happens there comes home
// a mission, the sandbox, or a training vignette
export type Mid = MissionId | TutId;
function squadFor(id: Mid): RosterMech[] {
  if (isTut(id)) return tutSquad(TUTS[id]);
  const r = campaign().roster;
  return id === 'sandbox' ? r.map(m => ({ ...m, armor: { ...maxArmor(m) } })) : r;
}
// which target the flank drill fields (kept on the device)
const DRILL_KEY = 'mech-drill-target';
export const drillStore = {
  get(): DrillTarget { try { return DRILL_TARGETS.find(d => d.id === localStorage.getItem(DRILL_KEY))?.id ?? 'Warlord'; } catch { return 'Warlord'; } },
  set(v: DrillTarget) { try { localStorage.setItem(DRILL_KEY, v); } catch { /* storage blocked: stays on the Warlord */ } },
};
export const saveStore = {
  get() { try { return localStorage.getItem(SAVE_KEY); } catch { return null; } },
  set(v: string) { try { localStorage.setItem(SAVE_KEY, v); } catch { /* storage blocked: no resume */ } },
  clear() { try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } },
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
export const ZOOM = 0.99;
// game clock at the 1x setting (Brent: the old 1x felt too fast; the new 1x is the old 0.75x and ½x is half of that)
export const BASE_SPEED = 0.75;
const MOVE_PX = 10;
// cover levels: none, light, heavy, hidden
const COVER_COL = [0x7d878f, 0xffd24a, 0x8fe388, 0x8fe388];
const COVER_CSS = ['#9ba5af', '#ffd24a', '#8fe388', '#c8ffc0'];
const COVER_NAME = ['', 'LIGHT COVER', 'HEAVY COVER', 'HIDDEN'];

interface Bld { img: Phaser.GameObjects.Image; b: Building; x: number; y: number; top: number; base: number; bx: number; l: number; r: number }
interface PropV { p: Prop; img: Phaser.GameObjects.Image; down: boolean }
interface View { hunter?: Hunter; jets?: Phaser.GameObjects.Graphics; u: Unit; shadow: Phaser.GameObjects.Image; low: Phaser.GameObjects.Image; high: Phaser.GameObjects.Image; smokeT: number; dieAt?: number; pit?: Phaser.GameObjects.Graphics }
type Gesture = 'none' | 'pending' | 'pan' | 'pinch' | 'path' | 'aim';

// seconds a freshly destroyed limb smokes heavily before settling to a thin wisp
const LIMB_SMOKE_S = 4;
// a mech's death, on the effects clock (ms): death throes (jitter, flicker, internal pops), then the reactor blows at
// BLAST_MS and the torso topples onto the wreck over TOPPLE_MS. The wreck burns for BURN_MS after the blast.
const BLAST_MS = 620, TOPPLE_MS = 520, BURN_MS = 9000;
// the kill that decides a mission plays in slow motion for this long (real ms), with the camera swung onto it
// the ground hatch: half its width in tiles, and how deep its lift starts (px)
const HATCH_R = 1.15, PIT_DEPTH = 125;
const FINALE_SLOW = 0.35, FINALE_MS = 2300;
export class World extends Phaser.Scene {
  sim!: Sim; mission: Mid = 'dustline';
  // training: the vignette, its tracker's scratch state, its grade once over, and whether its brief is still up (the battle waits)
  tut: TutDef | null = null; coach: Coach | null = null; tst: TutState = {}; tres: TutResult | null = null; briefing = false; rearT = new Map<number, number>(); limbAt = new Map<number, Partial<Record<Loc, number>>>(); views: View[] = []; blds: Bld[] = []; props: PropV[] = []; projViews = new Map<number, Phaser.GameObjects.Image>();
  missiles!: MissileFX;
  crateViews = new Map<number, Phaser.GameObjects.Image>();
  fireViews = new Map<object, { lit: boolean; imgs: { img: Phaser.GameObjects.Image; s: number; ph: number }[] }>();
  smokeViews: { sm: Sim['smokes'][number]; imgs: Phaser.GameObjects.Image[]; gone: boolean }[] = [];
  ground!: Phaser.GameObjects.Graphics; fog!: Phaser.GameObjects.Graphics; fogRT!: Phaser.GameObjects.RenderTexture; fogV = -1; rocks: { img: Phaser.GameObjects.Image; x: number; y: number }[] = []; top!: Phaser.GameObjects.Graphics; fx!: Phaser.GameObjects.Graphics;
  ringFx = new WeakMap<object, { t: number; p: number }>();
  paid = false; hoverTile: { x: number; y: number } | null = null; covTxt?: Phaser.GameObjects.Text; fc: Forecast[] = []; fcKey = ''; fcT = 0; fcClock = 0; fcHold = false; fcSpan = 0; fcTxt: Phaser.GameObjects.Text[] = []; covG?: Phaser.GameObjects.Graphics; hover: Unit | null = null; hoverT = 0; resumed = false; saveT = 5; acc = 0; speed = 1; fxNow = 0; slow = 1; slowT = 0; finale = false; paused = false; alpha = 0; zoom = 1;
  selected: Unit[] = []; beams: { source?: View; arm: number; x1: number; y1: number; x2: number; y2: number; t: number; c: number }[] = [];
  markers: { x: number; y: number; t: number; c: number }[] = [];
  // gesture state
  g: Gesture = 'none'; downAt = { x: 0, y: 0 }; downT = 0; startScroll = { x: 0, y: 0 };
  pinch0 = 0; zoom0 = 1; drawn: { x: number; y: number }[] = []; uiPointers = new Set<number>();
  constructor() { super('world'); }
  get ui() { return this.scene.get('ui') as UI; }

  create() {
    makeArt(this);
    this.mission = missionStore.get();
    this.tut = isTut(this.mission) ? TUTS[this.mission] : null; this.tst = {}; this.tres = null; this.coach = null;
    const make = this.tut ? this.tut.map : this.mission === 'sandbox' ? () => makeDrill(drillStore.get()) : MISSIONS[this.mission as MissionId];
    let map = make();
    this.sim = new Sim(map, squadFor(this.mission)); this.paid = false;
    // pick up an interrupted mission where it left off, paused (training always starts fresh)
    const saved = this.tut ? null : saveStore.get(); let resumed = false;
    if (saved) { try { resumed = this.sim.load(saved); } catch { resumed = false; } if (!resumed) { saveStore.clear(); this.sim = new Sim(make(), squadFor(this.mission)); } }
    const sim = this.sim; map = sim.map; this.saveT = 5;
    if (this.tut) {
      saveStore.clear(); setupTut(sim, this.tut, this.tst);
      this.briefing = !takeCheckpoint(sim, this.tut, this.tst);
      if (this.briefing) showBrief(this.tut, () => { this.briefing = false; this.ui?.showHint(); }, () => this.ui?.toHangar());
      this.events.once('shutdown', hideBrief);
    } else this.briefing = false;
    this.limbAt.clear(); this.rearT.clear();
    this.views = []; this.projViews.clear(); this.smokeViews = []; this.fireViews.clear(); this.crateViews.clear(); this.beams = []; this.markers = []; this.acc = 0;
    // every level opens in Plan: nothing moves until the player taps Execute. The clock hasn't run yet, so light up what the squad sees now
    sim.updateVision();
    this.paused = true; this.planned.clear(); this.speed = 1; this.resumed = resumed;
    this.fxNow = 0; this.slow = 1; this.slowT = 0; this.finale = false; this.tweens.timeScale = 1; this.time.timeScale = 1;
    // bake the ground into one texture
    const rt = this.add.renderTexture(0, 0, MAP_PX_W, MAP_PX_H).setOrigin(0).setDepth(-100);
    // one batch for the whole ground: thousands of separate draws stall slower GPUs
    rt.beginDraw();
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      const s = toScreen(x, y);
      rt.batchDraw(`tile${sim.map.ground[y * map.w + x]}_${(x * 7 + y * 13) % 3}`, s.x - TW / 2, s.y);
    }
    rt.endDraw();
    const edge = this.add.graphics().setDepth(-99);
    edge.lineStyle(2, 0x000000, 0.4); edge.strokePoints([toScreen(0, 0), toScreen(map.w, 0), toScreen(map.w, map.h), toScreen(0, map.h)], true, true);
    this.rocks = map.rocks.map(r => { const s = toScreen(r.x + 0.5, r.y + 0.5); return { img: this.add.image(s.x, s.y + 12, 'rock').setOrigin(0.5, 46 / 56).setDepth(s.y), x: r.x, y: r.y }; });
    // walls and barricades share the rock list so fog of war tints them the same way
    for (const wl of map.walls) {
      const q = toScreen(wl.x, wl.y);
      this.rocks.push({ img: this.add.image(q.x, q.y - (wl.h === 2 ? 24 : 14), wallKey(this, wl.h, wl.x * 3 + wl.y)).setOrigin(0.5, 0).setDepth(q.y + 16), x: wl.x, y: wl.y });
    }
    // buildings already flattened in a resumed mission are rubble
    for (const b of map.buildings) if (!b.alive) for (let yy = b.y; yy < b.y + b.d; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) {
      const q = toScreen(xx + 0.5, yy + 0.5); this.add.image(q.x, q.y + 16, 'rubble').setOrigin(0.5, 1).setDepth(q.y - 20);
    }
    this.blds = map.buildings.filter(b => b.alive).map(b => { const i = map.buildings.indexOf(b);
      const cen = toScreen(b.x + b.w / 2, b.y + b.d / 2), bot = toScreen(b.x + b.w, b.y + b.d);
      const key = b.kind === 'fuel' || b.kind === 'obelisk' ? siteKey(this, b.kind) : buildingKey(this, b.h, i);
      const img = this.add.image(cen.x, bot.y, key).setOrigin(0.5, 1).setDepth(cen.y);
      return { img, b, x: cen.x, y: cen.y, top: bot.y - img.height, base: bot.y, bx: bot.x, l: cen.x - 32 * b.w, r: cen.x + 32 * b.w };
    });
    for (const o of map.sites) if (o.kind === 'hold') { const q = toScreen(o.x, o.y); this.add.image(q.x, q.y + 8, siteKey(this, 'core')).setOrigin(0.5, 0.75).setDepth(q.y); }
    this.props = map.props.map(p => {
      const s = toScreen(p.x, p.y);
      const key = p.kind === 'barrier' || p.kind === 'truck' ? `${p.kind}_${p.rot ? 1 : 0}` : p.kind;
      const img = this.add.image(s.x, s.y, key);
      const oy: Record<string, number> = { tree: 48 / 54, lamp: 42 / 46, crate: 30 / 36, barrier: 30 / 40, truck: 50 / 72, mast: 92 / 96, dish: 60 / 64 };
      img.setOrigin(0.5, oy[p.kind] ?? 1).setDepth(s.y);
      return { p, img, down: false };
    });
    for (const u of this.sim.units) this.addView(u);
    const previousHurt = sim.onHurt;
    sim.onHurt = (u, n, sx, sy, from) => {
      previousHurt?.(u, n, sx, sy, from);
      this.views.find(v => v.u === u)?.hunter?.hit(angDiff(u.torso, Math.atan2(sy-u.y, sx-u.x)));
    };
    this.ground = this.add.graphics().setDepth(-60);
    this.fog = this.make.graphics({}, false); this.fogRT = this.add.renderTexture(0, 0, Math.ceil(MAP_PX_W / 2), Math.ceil(MAP_PX_H / 2)).setOrigin(0).setScale(2).setDepth(-40); this.fog.setScale(0.5); this.fogV = -1;
    this.missiles = new MissileFX(this, sim.scars);
    this.fx = this.add.graphics().setDepth(1e5);
    this.top = this.add.graphics().setDepth(2e5);
    this.selected = this.tut?.coach ? [] : this.sim.player.slice();

    // camera
    const cam = this.cameras.main;
    cam.setBackgroundColor('#1a1d1a');
    cam.setBounds(-200, -100, MAP_PX_W + 400, MAP_PX_H + 200);
    this.setZoom(ZOOM);
    const p = toScreen(this.sim.player[0].x + 3, this.sim.player[0].y);
    this.trayOffset = 0;
    cam.centerOn(p.x, p.y);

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

  onResize(size: Phaser.Structs.Size) {
    // Keep the current view when the canvas changes size (rotation or browser controls).
    const cam = this.cameras.main, {x, y} = cam.midPoint;
    cam.panEffect.reset();
    cam.setSize(size.width, size.height);
    this.setZoom(this.zoom);
    cam.centerOn(x, y - this.trayOffset);
    this.trayOffset = 0;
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
    this.paused = p; this.planned.clear();
    if (p) for (const u of this.sim.player) if (u.alive && (u.queue?.length || u.jump || ((u.order === 'move' || u.order === 'attackmove') && u.path.length))) this.planned.add(u);
  }
  togglePause() { this.setPaused(!this.paused); }
  // guided training: keep the instruction up to date; a new part can stop time and turn the camera to what it is about
  updateCoach() {
    if (!this.tut?.coach || this.briefing || this.sim.result) { this.coach = null; return; }
    const was: number = this.tst.part ?? 0, c = this.tut.coach(this.sim, { paused: this.paused, selected: this.live(), armed: this.ui?.mode === 'ability' ? this.ui.abUnit : null }, was, this.tst);
    this.coach = c;
    if (c.part === was && (c.step ?? '') === (this.tst.step ?? '')) {
      // a turn of the camera waits until the panel shows its new text, so it can centre on the map left clear below it
      if (this.tst.look) {
        if (this.time.now < this.tst.lookT) return;
        const p = toScreen(this.tst.look.x, this.tst.look.y), cam = this.cameras.main, top = this.ui?.portrait ? this.ui.portrait.coachBottom() / UIS : 0;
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
        const dx = x < 60 ? x - 60 : x > W - 60 ? x - W + 60 : 0, dy = y < head + 70 ? y - head - 70 : y > foot - 40 ? y - foot + 40 : 0;
        if (dx || dy) cam.pan(cam.midPoint.x + dx / this.zoom / UIS, cam.midPoint.y + dy / this.zoom / UIS, 300, 'Sine.easeOut');
      }
      this.tst.at = key;
      return;
    }
    this.tst.part = c.part; this.tst.step = c.step ?? ''; this.tst.at = '';
    if (c.pause) this.setPaused(true); else if (c.run) this.setPaused(false);
    if (c.select?.alive) this.selected = [c.select];
    this.tst.look = c.look ?? null; this.tst.lookT = this.time.now + 90;
  }
  // a tap near the coach's marker counts as a tap on it
  coachSnap(p: { x: number; y: number }) { const a = this.coach?.at; return a && Math.hypot(a.x - p.x, a.y - p.y) < 1.6 ? { x: a.x, y: a.y } : p; }
  // plan mode = paused; mechs given an order since entering it get further taps as waypoints
  planned = new Set<Unit>();
  toggleSlow() { this.speed = this.speed === 1 ? 0.5 : 1; }

  // ---------- gestures ----------
  activePtrs() { return this.input.manager.pointers.filter(p => p.isDown && !this.uiPointers.has(p.id)); }
  onDown(p: Phaser.Input.Pointer) {
    if (this.ui.isOver(p.x / DPR, p.y / DPR) || this.sim.result) { this.uiPointers.add(p.id); return; }
    const ps = this.activePtrs();
    if (ps.length >= 2) {
      this.g = 'pinch';
      this.pinch0 = Phaser.Math.Distance.Between(ps[0].x, ps[0].y, ps[1].x, ps[1].y); this.zoom0 = this.zoom;
      return;
    }
    // armed ability: the finger aims (preview follows), release uses it
    if ((this.ui.mode === 'ability' && this.ui.abUnit) || this.ui.mode === 'ping') { this.g = 'aim'; this.ui.aim = this.aimPoint(p); return; }
    if (p.wasTouch) this.hoverTile = null;
    if (p.wasTouch) { const e = this.unitAt(p.x, p.y); if (e && e.team === 'enemy' && e.alive) { this.hover = e; this.hoverT = 2; } }
    this.g = 'pending'; this.downAt = { x: p.x, y: p.y }; this.downT = this.time.now;
    this.startScroll = { x: this.cameras.main.scrollX, y: this.cameras.main.scrollY };
    this.drawn = [];
  }
  onMove(p: Phaser.Input.Pointer) {
    // mouse hover aims too
    if (!p.isDown && this.ui.mode !== 'ability' && this.ui.mode !== 'ping') { const e = this.ui.isOver(p.x / DPR, p.y / DPR) ? null : this.unitAt(p.x, p.y); this.hover = e && e.team === 'enemy' && e.alive ? e : null; this.hoverT = 0; this.hoverTile = p.wasTouch || this.ui.isOver(p.x / DPR, p.y / DPR) ? null : this.pickWorld(p.x, p.y); }
    if (!p.isDown && (this.ui.mode === 'ability' || this.ui.mode === 'ping') && !this.ui.dragCast) { this.ui.aim = this.ui.isOver(p.x / DPR, p.y / DPR) ? null : this.pickWorld(p.x, p.y); return; }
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
      const hit = this.unitAt(this.downAt.x, this.downAt.y);
      this.g = hit && this.selected.includes(hit) && hit.alive ? 'path' : 'pan';
    }
    if (this.g === 'pan') {
      cam.setScroll(this.startScroll.x - (p.x - this.downAt.x) / (this.zoom * DPR), this.startScroll.y - (p.y - this.downAt.y) / (this.zoom * DPR));
    } else if (this.g === 'path') {
      const w = this.pickWorld(p.x, p.y), last = this.drawn[this.drawn.length - 1];
      if (!last || Math.hypot(w.x - last.x, w.y - last.y) > 0.6) this.drawn.push(w);
    }
  }
  onUp(p: Phaser.Input.Pointer) {
    if (this.uiPointers.has(p.id)) { this.uiPointers.delete(p.id); return; }
    if (this.g === 'pinch') {
      if (this.activePtrs().length < 2) this.g = 'none';
      return;
    }
    if (this.ui.isOver(p.x / DPR, p.y / DPR)) {
      if (this.g === 'aim') this.ui.clearAim();
      this.g = 'none'; this.drawn = [];
      return;
    }
    if (this.g === 'aim') {
      const u = this.ui.abUnit, a = this.aimPoint(p), ping = this.ui.mode === 'ping';
      this.ui.mode = 'move'; this.ui.abUnit = null; this.ui.aim = null; this.g = 'none';
      if (ping) this.castPing(a.x, a.y); else if (u) this.castAt(u, a.x, a.y);
      return;
    }
    if (this.g === 'pending') this.tap(p.x, p.y);
    else if (this.g === 'path' && this.live().length && this.drawn.length) {
      const pts = this.drawn.filter((_, i) => i % 2 === 1 || i === this.drawn.length - 1);
      const end = pts.pop()!;
      if (this.ui.mode === 'fire') this.ui.clearAim();
      this.groupMove(end.x, end.y, pts);
      this.mark(end.x, end.y, 0x8fe388);
    }
    this.g = 'none'; this.drawn = [];
  }
  // frontmost standing building whose drawn box is under the finger
  buildingAtScreen(sx: number, sy: number) {
    const w = this.toWorldPx(sx, sy);
    let best: Bld | null = null;
    for (const b of this.blds) {
      if (!b.b.alive || w.x < b.l || w.x > b.r || w.y < b.top + 4 || w.y > b.base) continue;
      // above the two lower edges of the footprint
      const lim = w.x < b.bx ? b.base - (b.bx - w.x) / 2 : b.base - (w.x - b.bx) / 2;
      if (w.y > lim) continue;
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
      const s = toScreen(u.x, u.y), d = Math.hypot(s.x - w.x, s.y - 26 - w.y);
      if (d < bd) { bd = d; best = u; }
    }
    // guided training: a near miss of the unit the coach points at, or a tap on its arrow, counts as that unit
    // (it would otherwise be a move order to the ground beside it)
    const at = this.coach?.at;
    if (!best && at && 'hp' in at) {
      const s = toScreen(at.x, at.y), g = toWorld(w.x, w.y);
      if (Math.hypot(at.x - g.x, at.y - g.y) < 1.6 || (Math.abs(w.x - s.x) < r && w.y < s.y && w.y > s.y - 112)) best = this.sim.units.find(u => u === at) ?? null;
    }
    return best;
  }
  tap(sx: number, sy: number) {
    if (this.patrolSelf(sx, sy)) return;
    // guided training: a tap on the coach's marker is a move there, even with a mech standing right next to it
    const at = this.coach?.at, g = this.pickWorld(sx, sy), marked = !!at && !('hp' in at) && this.live().length > 0 && Math.hypot(at.x - g.x, at.y - g.y) < 0.8;
    const u = marked ? null : this.unitAt(sx, sy);
    if (u && u.team === 'player' && u.alive) {
      if (this.ui.mode === 'fire') this.ui.clearAim();
      this.selected = [u]; return;
    }
    const sel = this.live(); if (!sel.length) return;
    const mode = this.ui.mode; this.ui.mode = 'move';
    // in Plan, the attack joins each mech's queue after what it already has planned (a reticle marks the enemy)
    if (u && u.team === 'enemy' && this.paused) { for (const m of sel) { if (this.planned.has(m)) this.sim.plan(m, { k: 'attack', t: u }); else { m.queue = []; this.sim.orderAttack(m, u); } this.planned.add(m); } this.sim.setPace(sel); this.fcT = 0; u.active = true; this.mark(u.x, u.y, 0xff5a36); return; }
    if (u && u.team === 'enemy') { for (const m of sel) { m.queue = []; this.sim.orderAttack(m, u); } this.sim.setPace(sel); u.active = true; this.mark(u.x, u.y, 0xff5a36); return; }
    if (mode === 'fire') {
      const bl = this.buildingAtScreen(sx, sy);
      this.command('fire', bl ? { x: bl.b.x + bl.b.w / 2, y: bl.b.y + bl.b.d / 2 } : this.pickWorld(sx, sy));
      return;
    }
    const w = this.coachSnap(this.pickWorld(sx, sy));
    if (mode === 'move' && this.patrolTap(sx, sy)) return;
    if (mode === 'attackmove') { this.command('attackmove', w); return; }
    this.groupMove(w.x, w.y);
    this.mark(w.x, w.y, 0x8fe388);
  }
  // a tap (or move order) on a waypoint of a selected mech's own route turns that route into a patrol loop:
  // from the tapped point through the rest of the route and back again, until it gets another order
  patrolTap(sx: number, sy: number) {
    // guided training: a tap on the coach's marker is always the coached move, even where it lands on a waypoint
    if (this.onCoachMark(sx, sy)) return false;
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
  command(kind: 'attackmove' | 'stop' | 'move' | 'fire', w: { x: number; y: number }) {
    const sel = this.live(); if (!sel.length) return;
    if (kind === 'stop') for (const m of sel) this.sim.orderStop(m);
    else if (kind === 'fire') { for (const m of sel) { m.queue = []; this.sim.orderFire(m, w.x, w.y); } this.mark(w.x, w.y, 0xff5a36); }
    else if (kind === 'move') { this.groupMove(w.x, w.y); this.mark(w.x, w.y, 0x8fe388); }
    else { this.groupMove(w.x, w.y, [], true); this.mark(w.x, w.y, 0xff7a4a); }
  }
  // where a finger is aiming: on touch the aim point sits a little above the fingertip so the preview isn't hidden under it
  // (guided training: with the finger or the aim point on the coach's marker, it aims at the marker)
  aimPoint(p: Phaser.Input.Pointer) {
    const a = this.pickWorld(p.x, p.y - (p.wasTouch ? 56 * DPR : 0)), at = this.coach?.at;
    if (!at) return a;
    const under = this.coachSnap(this.pickWorld(p.x, p.y)), above = this.coachSnap(a);
    return under.x === at.x && under.y === at.y ? under : above;
  }
  // sprites for a unit; also called for units that join mid-mission (dropship reinforcements)
  addView(u: Unit) {
    const team = u.team;
    const shadow = this.add.image(0, 0, 'shadow').setDepth(-50).setScale(u.kind === 'tank' ? 1.5 : 1.3);
    const lowKey = u.kind === 'mech' ? `legs_${team}_0` : u.kind === 'tank' ? 'hull_0' : 'tbase';
    const highKey = u.kind === 'mech' ? `torso_${team}_0` : u.kind === 'tank' ? 'tturret_0' : 'tgun_0';
    const low = this.add.image(0, 0, lowKey).setOrigin(SPR_CX / SPR, SPR_CY / SPR);
    const high = this.add.image(0, 0, highKey).setOrigin(SPR_CX / SPR, SPR_CY / SPR);
    const k = this.scaleOf(u); low.setScale(k); high.setScale(k); shadow.setScale(shadow.scaleX * k);
    const hunter = u.team !== 'player' ? undefined
      : u.name === 'Warden' ? new Hunter(this, low, high)
      : u.name === 'Kestrel' ? new Hunter(this, low, high, false, 'kestrel/k02') : undefined;
    this.views.push({ u, shadow, low, high, hunter, smokeT: 0 });
  }
  // ---------- ground hatch ----------
  // how far below the ground a mech on the lift is, as a (negative) lift in px; masks its sprites to the opening on the way
  riseLift(v: View, s: { x: number; y: number }) {
    const t = v.u.rise ? RISE.secs - v.u.rise : RISE.secs, k = Phaser.Math.Clamp((t - RISE.open) / RISE.lift, 0, 1);
    if (k >= 1) { if (v.pit) { v.low.clearMask(); v.high.clearMask(); v.pit.destroy(); v.pit = undefined; } return 0; }
    if (!v.pit) {
      const rx = HATCH_R * TW, ry = rx / 2;
      v.pit = this.make.graphics({}, false);
      v.pit.fillStyle(0xffffff).fillPoints([{ x: s.x - rx, y: s.y - 400 }, { x: s.x + rx, y: s.y - 400 }, { x: s.x + rx, y: s.y }, { x: s.x, y: s.y + ry }, { x: s.x - rx, y: s.y }], true);
      const m = v.pit.createGeometryMask(); v.low.setMask(m); v.high.setMask(m);
    }
    return -PIT_DEPTH * (1 - Phaser.Math.Easing.Sine.InOut(k));
  }
  // two steel doors in the ground. They slide apart over a lit shaft, and the lift comes up to fill the gap
  drawHatch(gg: Phaser.GameObjects.Graphics) {
    const h = this.sim.map.hatch; if (!h || !this.tileState(h.x, h.y)) return;
    const R = HATCH_R, P = (dx: number, dy: number, down = 0) => { const q = toScreen(h.x + dx, h.y + dy); return { x: q.x, y: q.y + down }; };
    const quad = (x0: number, y0: number, x1: number, y1: number, c: number, down = 0) => { gg.fillStyle(c, 1); gg.fillPoints([P(x0, y0, down), P(x1, y0, down), P(x1, y1, down), P(x0, y1, down)], true); };
    const u = this.sim.units.find(q => q.rise), up = !u && this.sim.player.length > (this.tut?.squad.length ?? 9);
    const t = u ? RISE.secs - u.rise! : 0, open = u ? Phaser.Math.Easing.Sine.InOut(Math.min(1, t / RISE.open)) : up ? 1 : 0;
    const k = up ? 1 : Phaser.Math.Clamp((t - RISE.open) / RISE.lift, 0, 1), down = PIT_DEPTH * (1 - Phaser.Math.Easing.Sine.InOut(k));
    // rim
    quad(-R - 0.16, -R - 0.16, R + 0.16, R + 0.16, 0x23282b);
    for (let i = -4; i < 4; i++) for (const [a, b] of [[-R - 0.13, -R - 0.02], [R + 0.02, R + 0.13]]) {
      if (i % 2) continue; const c0 = i * R / 4, c1 = (i + 1) * R / 4;
      quad(c0, a, c1, b, 0xe0a63a); quad(a, c0, b, c1, 0xe0a63a);
    }
    quad(-R, -R, R, R, 0x07090b);
    if (open > 0) {
      // the two far walls of the shaft, down to the lift (the near ones face away from the camera). The lift's plate is only
      // drawn where the opening shows it: its near corner is always hidden until it is almost up
      const f = Math.min(1, down / (R * TW)), m = -R + 2 * R * f; // the plate shows as a smaller diamond at the near end
      gg.fillStyle(0x2c3338, 1); gg.fillPoints([P(-R, -R), P(-R, R), P(m, R), P(m, m)], true);
      gg.fillStyle(0x3a4349, 1); gg.fillPoints([P(-R, -R), P(R, -R), P(R, m), P(m, m)], true);
      if (f < 1) {
        quad(m, m, R, R, 0x4d565c);
        gg.lineStyle(2, 0xe0a63a, 0.9); gg.strokePoints([P(m + 0.12, m + 0.12), P(R - 0.12, m + 0.12), P(R - 0.12, R - 0.12), P(m + 0.12, R - 0.12)], true, true);
      }
    }
    if (open < 1) for (const s of [-1, 1]) {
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
  // use an ability now, or in Plan add it to the mech's queue after what it already has planned
  castAt(u: Unit, x: number, y: number) {
    if (this.paused && this.planned.has(u)) { this.sim.plan(u, { k: 'ability', x, y }); this.mark(x, y, 0x7fdcff); return true; }
    const t = this.sim.abilityTarget(u, x, y);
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
  scaleOf(u: Unit) { return u.cls === 'Light' ? 0.85 : u.cls === 'Heavy' ? 1.18 : 1; }
  // squad moves keep a loose wedge around the tapped point
  groupMove(x: number, y: number, via: { x: number; y: number }[] = [], attack = false) {
    const sel = this.live(), offs = [[0, 0], [-1.2, 1.2], [1.2, -1.2], [1.3, 1.3]];
    sel.forEach((m, i) => {
      const o = sel.length > 1 ? offs[i % offs.length] : [0, 0];
      const f = this.sim.freeSpot(x + o[0], y + o[1]) ?? { x: Math.floor(x), y: Math.floor(y) };
      const tx = i === 0 || sel.length === 1 ? x : f.x + 0.5, ty = i === 0 || sel.length === 1 ? y : f.y + 0.5;
      if (this.paused && this.planned.has(m) && !via.length) this.sim.plan(m, { k: 'move', x: tx, y: ty, atk: attack });
      else { m.queue = []; if (attack) this.sim.orderAttackMove(m, tx, ty); else this.sim.orderMove(m, tx, ty, via); }
      if (this.paused) this.planned.add(m);
    });
    this.sim.setPace(sel);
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
  smokeArea(gg: Phaser.GameObjects.Graphics, p: { x: number; y: number }, al = 1) {
    const q = toScreen(p.x, p.y);
    gg.fillStyle(0xc9cfd4, 0.22 * al); gg.fillEllipse(q.x, q.y, 2.3 * 2 * 45.25, 2.3 * 2 * 22.63);
    gg.lineStyle(2, 0xe9ecef, 0.9 * al); gg.strokeEllipse(q.x, q.y, 2.3 * 2 * 45.25, 2.3 * 2 * 22.63);
  }
  // Plan mode timing preview: a faint ghost pip walks each mech's planned route in real time (at normal speed), all on one
  // shared clock, so you can see who gets where first. An orange tick marks where a known enemy first comes in range,
  // with the seconds it takes; the route's end shows when the plan runs out. The loop restarts whenever the plan changes.
  drawForecast(gg: Phaser.GameObjects.Graphics, dt: number) {
    const on = this.paused && !this.sim.result;
    let used = 0;
    if (on) {
      // the forecast only changes when orders do; re-check a few times a second (every frame until there is a plan, so the first order shows at once)
      if ((this.fcT -= dt) <= 0 || !this.fc.length) {
        this.fcT = 0.25;
        const key = this.sim.player.filter(u => u.alive).map(u => [u.id, u.order, JSON.stringify(u.beh), u.path.length, u.dest?.x, u.dest?.y, u.target?.id, u.jump?.tx, (u.queue ?? []).map(q => q.k === 'attack' ? 'a' + q.t.id : `${q.k}${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(';')].join('|')).join('/');
        if (key !== this.fcKey) {
          // a scrubbed timeline stays at the moment being looked at while orders change; otherwise the loop restarts
          this.fcKey = key; if (!this.fcHold) this.fcClock = 0;
          this.fc = forecastAll(this.sim).filter(f => f.end > 0.3);
        }
      }
      const span = this.fcSpan = Math.max(0, ...this.fc.map(f => f.end));
      if (span > 0) {
        // play at the battle's normal pace, then rest a moment at the end before looping; the Plan timeline at the top
        // can hold the clock at any moment (scrubbing), and then the ghosts stay put there
        if (this.fcHold) this.fcClock = Math.min(this.fcClock, span);
        else this.fcClock = (this.fcClock + dt * BASE_SPEED) % (span + 1.2);
        const tc = Math.min(this.fcClock, span), sel = this.live();
        const label = (x: number, y: number, txt: string, col: string) => {
          let tx = this.fcTxt[used];
          if (!tx) { tx = this.add.text(0, 0, '', { fontFamily: '"Chakra Petch", system-ui, sans-serif', fontSize: '11px', fontStyle: '600', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 1).setDepth(2.4e5).setResolution(DPR); this.fcTxt.push(tx); }
          tx.setText(txt);
          // Use the actual label widths when several paths meet near the edge of a phone.
          const view = this.cameras.main.worldView, pad = tx.width / 2 + 6;
          if (this.ui.portrait && x >= view.left && x <= view.right) {
            x = Phaser.Math.Clamp(x, view.left + pad, view.right - pad);
          }
          for (let i = 0; i < used; i++) {
            const o = this.fcTxt[i];
            if (Math.abs(o.x - x) < (o.width + tx.width) / 2 + 4 && Math.abs(o.y - y) < tx.height + 2) {
              y = o.y - o.height - 2; i = -1;
            }
          }
          used++; tx.setVisible(true).setPosition(x, y).setColor(col).setAlpha(0.9);
        };
        for (const f of this.fc) {
          const mine = sel.includes(f.u), al = mine ? 1 : 0.6;
          for (const m of f.marks) {
            const q = toScreen(m.x, m.y), secs = m.t < 10 ? m.t.toFixed(1) : Math.round(m.t).toString();
            if (m.k === 'engage') {
              const hit = tc >= m.t;
              gg.lineStyle(2, 0xff7a4a, (hit ? 0.95 : 0.7) * al); gg.strokeEllipse(q.x, q.y, 16, 8);
              gg.fillStyle(0xff7a4a, (hit ? 0.9 : 0.5) * al); gg.fillTriangle(q.x - 5, q.y - 12, q.x + 5, q.y - 12, q.x, q.y - 5);
              if (mine) label(q.x, q.y - 13, `${f.u.name} in range ${secs}s`, '#ffb08a');
            } else if (m.k === 'end') {
              gg.lineStyle(1.5, 0xd8f6ff, 0.55 * al); gg.strokeEllipse(q.x, q.y, 12, 6);
              if (mine && !(this.ui.portrait && this.fcHold)) label(q.x, q.y - 8, `${f.u.name} ${secs}s`, '#d8f6ff');
            }
          }
          // the ghost: a small hollow pip with a short fading trail behind it, lifted off the ground mid-jump
          const p = posAt(f, tc), q = toScreen(p.x, p.y), lift = p.air * 40;
          for (let k = 1; k <= 4; k++) {
            const o = posAt(f, Math.max(0, tc - k * 0.25)), qo = toScreen(o.x, o.y);
            gg.fillStyle(0xd8f6ff, 0.22 * al * (1 - k / 5)); gg.fillCircle(qo.x, qo.y - o.air * 40, 4 - k * 0.5);
          }
          if (lift) { gg.fillStyle(0x000000, 0.25 * al); gg.fillEllipse(q.x, q.y, 10, 5); }
          gg.fillStyle(0xd8f6ff, 0.85 * al); gg.fillCircle(q.x, q.y - lift, 4);
          gg.lineStyle(1.5, 0x0d1a22, 0.8 * al); gg.strokeCircle(q.x, q.y - lift, 4);
          gg.lineStyle(1.5, 0xd8f6ff, 0.4 * al); gg.strokeEllipse(q.x, q.y, 18, 9);
          // held on a moment from the timeline: name every ghost so the squad's positions read at a glance
          if (this.fcHold) label(q.x, q.y - lift - 7, f.u.name, '#d8f6ff');
        }
      }
    } else if (this.fcKey) { this.fcKey = ''; this.fc = []; this.fcHold = false; this.fcSpan = 0; }
    for (let i = used; i < this.fcTxt.length; i++) this.fcTxt[i].setVisible(false);
  }
  // in Plan: the walk to its firing spot that an attack order calls for (step: place in the queue, -1 for the order under
  // way), or undefined when the mech will fire from where it already is
  attackWalk(u: Unit, step: number) { return this.paused ? this.fc.find(f => f.u === u)?.walks.find(w => w.step === step)?.path : undefined; }
  attackEnd(u: Unit, step: number) { const w = this.attackWalk(u, step); return w && w[w.length - 1]; }
  // that walk, drawn like any other route: green dots along it and a green ring where the mech will stand to fire
  drawAttackWalk(gg: Phaser.GameObjects.Graphics, path: { x: number; y: number }[], sel: boolean) {
    if (sel) {
      gg.fillStyle(0x8fe388, 0.8);
      let left = 0.5;
      for (let i = 1; i < path.length; i++) {
        const p = path[i - 1], n = path[i], d = Math.hypot(n.x - p.x, n.y - p.y); let k = left;
        for (; k <= d; k += 0.5) { const q = toScreen(p.x + (n.x - p.x) * k / d, p.y + (n.y - p.y) * k / d); gg.fillRect(q.x - 1.5, q.y - 1, 3, 2); }
        left = k - d;
      }
    }
    const e = path[path.length - 1], q = toScreen(e.x, e.y);
    gg.lineStyle(2, 0x8fe388, sel ? 1 : 0.5); gg.strokeEllipse(q.x, q.y, 22, 11);
  }
  // where a mech ends up after its current order and everything queued behind it
  planEnd(u: Unit) {
    let at: { x: number; y: number } = u.jump ? { x: u.jump.tx, y: u.jump.ty } : u.dest ?? this.attackEnd(u, -1) ?? u;
    for (const [i, st] of (u.queue ?? []).entries()) {
      if (st.k === 'move') at = st;
      else if (st.k === 'attack') at = this.attackEnd(u, i) ?? at;
      else if (u.ability === 'jump') { const t = this.sim.abilityTarget({ ...u, x: at.x, y: at.y } as Unit, st.x, st.y); at = { x: t.x, y: t.y }; }
    }
    return { x: at.x, y: at.y };
  }
  private trayOffset = 0;
  frameTray() {
    // Only shift the initial frame on short screens. Plan/Execute should keep the map still.
    if (this.trayOffset || this.ui.H * UIS >= 700) return;
    this.trayOffset = this.focusY(0);
    this.cameras.main.scrollY += this.trayOffset;
  }
  // The tactical tray can occupy half of a short phone. Center targets in the playable area.
  focusY(y: number) {
    const cam = this.cameras.main;
    if (cam.width >= cam.height) return y;
    return y + Math.max(0, cam.height / DPR - this.ui.stackTop - (this.ui.portrait?.mapTop ?? 0)) / (2 * this.zoom);
  }
  centerOnSel() { const u = this.live()[0]; if (!u) return; const s = toScreen(u.x, u.y); this.cameras.main.pan(s.x, this.focusY(s.y), 250, 'Sine.easeOut'); }

  // ---------- loop ----------
  update(t: number, dms: number) { guard('world', () => this.frame(t, dms), m => this.ui?.toast(m)); }
  frame(_t: number, dms: number) {
    const dt = Math.min(dms / 1000, 0.1);
    // effects clock: runs with the tweens (so slow motion slows both), and through Plan like the tweens do
    this.fxNow += dt * 1000 * this.slow;
    if (this.slowT > 0 && (this.slowT -= dt * 1000) <= 0) this.setSlow(1);
    // the outro has to play out, so a decided mission can't sit in Plan
    if (this.sim.result && this.paused) this.setPaused(false);
    this.updateCoach();
    if (this.paused) this.sim.spread(); // orders just changed may have freed or taken a spot
    if (!this.paused && !this.briefing) {
      this.acc += dt * this.speed * BASE_SPEED * this.slow;
      while (this.acc >= DT) { this.sim.step(); if (this.tut?.track && !this.sim.result) this.tut.track(this.sim, this.tst); this.acc -= DT; this.handleEvents(); }
      // autosave every few seconds of play; a finished mission clears it
      if ((this.saveT -= dt * this.speed * BASE_SPEED) <= 0 || this.sim.result) { this.saveT = 5; this.saveNow(); }
      this.settle();
    }
    this.alpha = this.acc / DT;
    this.render(dt);
  }

  // first frame after the mission ends: pay out and carry the squad's damage back to the hangar
  settle(force?: 'retreat') {
    if (this.paid || (!this.sim.result && !force)) return; this.paid = true;
    if (this.mission === 'sandbox') { if (!force) recordRun(this.sim); return; }
    if (this.tut) { if (!force) { this.tres = grade(this.sim, this.tut, this.tst); recordTut(this.tres); } return; }
    const armor: Record<Loc, number>[] = [];
    for (const u of this.sim.player) if (u.roster >= 0 && u.parts) armor[u.roster] = Object.fromEntries(LOCS.map(l => [l, u.alive ? u.parts![l].hp : 0])) as Record<Loc, number>;
    finishMission(force ?? this.sim.result!, this.sim.salvage, armor);
  }
  // slow motion for the whole scene: the battle clock, tweens and timers together
  setSlow(k: number) { this.slow = k; this.tweens.timeScale = k; this.time.timeScale = k; }
  saveNow() { if (this.tut) return; if (this.sim.result) saveStore.clear(); else saveStore.set(this.sim.save()); }
  handleEvents() {
    const LOC_NAME: Record<Loc, string> = { la: 'left arm', ra: 'right arm', t: 'torso', ll: 'left leg', rl: 'right leg' };
    let firing: View | undefined, arm = 0;
    for (const ev of this.sim.events) {
      if (ev.e === 'fire') {
        const u = ev.u;
        firing = this.views.find(v => v.u === u);
        arm = ev.w.loc === 'ra' ? 1 : 0;
        firing?.hunter?.fire(ev.w.kind, arm);
        if (ev.w.kind === 'missile') {
          this.missiles.startVolley(u.id);
          continue; // light each tube on actual ejection, after the rack has tilted
        }
        const offset = firing?.hunter?.muzzle(ev.w.kind, arm), pos = toScreen(u.x, u.y);
        const s = offset ? { x: pos.x+offset.x, y: pos.y+offset.y } : this.muzzle(u);
        this.flash(s.x, s.y, ev.w.kind === 'energy' ? 0x9fe8ff : 0xffe08a, 0.5);
      } else if (ev.e === 'beam') {
        this.beams.push({ arm, source: firing?.hunter ? firing : undefined, x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2, t: 0.14, c: ev.team === 'player' ? 0x7fdcff : 0xff6a50 });
        if (ev.hit) { const s = toScreen(ev.x2, ev.y2); this.sparks(s.x, s.y - 16, 0x9fe8ff, 4); }
      } else if (ev.e === 'impact') {
        const s = toScreen(ev.x, ev.y);
        if (ev.kind === 'missile') { this.missiles.impact(s.x, s.y, ev.hit, this.sim.time); this.knockProps(ev.x, ev.y, 0.8); }
        else this.sparks(s.x, s.y - (ev.hit ? 16 : 0), ev.hit ? 0xffd07a : 0xaaa08a, ev.hit ? 5 : 3);
      } else if (ev.e === 'death') {
        const s = toScreen(ev.u.x, ev.u.y), v = this.views.find(q => q.u === ev.u);
        if (v) v.dieAt = this.fxNow;
        if (ev.u.kind === 'mech') this.mechDeath(ev.u, s.x, s.y);
        else {
          this.flash(s.x, s.y - 14, 0xffb050, 3); this.flash(s.x + 10, s.y - 6, 0xff7030, 2);
          this.puffs(s.x, s.y - 10, 8, 0x4a4540); this.scorch(s.x, s.y, 0.8);
          this.cameras.main.shake(220, 0.006);
        }
        // the kill that decides the mission: slow motion, and the camera swings onto it
        if (this.sim.result && !this.finale) {
          this.finale = true; this.setSlow(FINALE_SLOW); this.slowT = FINALE_MS;
          this.cameras.main.pan(s.x, s.y - 30, 700, 'Sine.easeInOut');
        }
        if (this.selected.includes(ev.u) && this.ui.mode === 'fire') this.ui.clearAim();
        if (this.selected.includes(ev.u)) { this.selected = this.selected.filter(q => q !== ev.u); if (!this.selected.length) this.selected = this.sim.player.filter(q => q.alive); }
      } else if (ev.e === 'limb') {
        this.views.find(v => v.u === ev.u)?.hunter?.lose(ev.loc);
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
        const bl = this.blds.find(q => q.b === ev.b);
        if (bl) {
          const img = bl.img;
          this.blds = this.blds.filter(q => q !== bl);
          const b = ev.b, big = b.w * b.d;
          this.puffs(bl.x, bl.y, 8 + big * 3, 0x8a8174); this.flash(bl.x, bl.y - 10, 0xffb050, 2 + big * 0.5);
          this.cameras.main.shake(260, 0.006 + big * 0.002);
          this.tweens.add({ targets: img, scaleY: 0.05, duration: 650, ease: 'Quad.easeIn', onComplete: () => {
            img.destroy();
            for (let yy = b.y; yy < b.y + b.d; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) {
              const q = toScreen(xx + 0.5, yy + 0.5); this.add.image(q.x, q.y + 16, 'rubble').setOrigin(0.5, 1).setDepth(q.y - 20);
            }
          } });
          this.knockProps(b.x + b.w / 2, b.y + b.d / 2, Math.max(b.w, b.d) * 0.8 + 0.4);
        }
      } else if (ev.e === 'blast') {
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
        else {
          const sm = this.sim.smokes[this.sim.smokes.length - 1], imgs: Phaser.GameObjects.Image[] = [];
          for (let k = 0; k < 18; k++) {
            const r = Math.sqrt(Math.random()) * sm.r * 0.85, a = Math.random() * Math.PI * 2;
            const q = toScreen(sm.x + Math.cos(a) * r, sm.y + Math.sin(a) * r);
            const img = this.add.image(q.x, q.y - 10, 'puff').setTint(0xb9bcb8).setAlpha(0).setScale(0.6).setDepth(q.y + 20);
            this.tweens.add({ targets: img, alpha: 0.82, scale: 2.4 + Math.random() * 1.2, y: q.y - 18 - Math.random() * 14, duration: 700 + Math.random() * 500 });
            imgs.push(img);
          }
          this.smokeViews.push({ sm, imgs, gone: false });
          this.flash(s.x, s.y - 40, 0xffe08a, 0.6);
        }
      } else if (ev.e === 'salvage') {
        const s = toScreen(ev.u.x, ev.u.y); this.sparks(s.x, s.y - 20, 0xffd07a, 8); this.floatText(s.x, s.y - 90, `+${ev.v} salvage`, '#ffd07a');
      } else if (ev.e === 'reinforce') {
        const s = toScreen(ev.x, ev.y); this.flash(s.x, s.y, 0xffb050, 2.5); this.puffs(s.x, s.y, 6, 0x8a8174); this.mark(ev.x, ev.y, 0xff5a36);
      } else if (ev.e === 'obj') {
        this.ui.toast(ev.o.done ? (ev.o.kind === 'extract' ? 'Extraction complete' : `Done: ${ev.o.name}`) : 'Extraction is open. Get the squad to the pad.');
      } else if (ev.e === 'rear') {
        // a hit from behind: a short call-out over the target (at most a couple a second per unit)
        const now = this.time.now;
        if ((this.rearT.get(ev.u.id) ?? 0) < now) { this.rearT.set(ev.u.id, now + 600); const s = toScreen(ev.u.x, ev.u.y); this.floatText(s.x, s.y - 96, 'REAR HIT', '#ffb050', 14, 900); }
      } else if (ev.e === 'overheat' || ev.e === 'shutdown') {
        // over the mech for everyone in view; the portrait HUD also has its own alert above the squad cards, other layouts a toast
        const down = ev.e === 'shutdown', mine = ev.u.team === 'player', s = toScreen(ev.u.x, ev.u.y);
        if (down && (mine || this.sim.playerSees.has(ev.u))) { this.floatText(s.x, s.y - 110, 'SHUTDOWN', '#ff6a4a', 20, 1900); this.puffs(s.x, s.y - 40, 6, 0xd8dcdc); this.sparks(s.x, s.y - 36, 0xffb070, 8); }
        else if (mine && !down) this.floatText(s.x, s.y - 110, 'OVERHEATING', '#ffb050', 16, 1400);
        if (mine && !this.ui.portrait) this.ui.toast(down ? `${ev.u.name} overheated and shut down` : `${ev.u.name} is overheating. Make it wait to cool.`);
      } else if (ev.e === 'hatch') {
        const s = toScreen(ev.u.x, ev.u.y);
        this.floatText(s.x, s.y - 60, 'STAND CLEAR', '#ffc24a', 18, 2000); this.cameras.main.shake(260, 0.004);
        for (const dx of [-40, 0, 40]) this.puffs(s.x + dx, s.y + 6, 3, 0xb8b4a8);
      } else if (ev.e === 'risen') {
        const s = toScreen(ev.u.x, ev.u.y);
        this.floatText(s.x, s.y - 110, `${ev.u.name.toUpperCase()} ONLINE`, '#8fe388', 20, 1900);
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
      } else if (ev.e === 'wake' && ev.u.team === 'enemy') {
        this.mark(ev.u.x, ev.u.y, 0xff5a36);
      }
    }
    this.sim.events.length = 0;
  }
  // trees, lamps, crates and trucks get flattened by mechs, tanks and explosions
  knockProps(x: number, y: number, rad: number) {
    for (const pv of this.props) {
      if (pv.down || Math.hypot(pv.p.x - x, pv.p.y - y) > rad) continue;
      pv.down = true;
      const k = pv.p.kind, img = pv.img;
      if (k === 'crate' || k === 'barrier') { this.sparks(img.x, img.y - 8, 0xc9773a, 6); this.tweens.add({ targets: img, alpha: 0, scaleY: 0.3, duration: 250, onComplete: () => img.destroy() }); }
      else if (k === 'truck') { this.flash(img.x, img.y - 14, 0xff8a30, 2); this.puffs(img.x, img.y - 10, 4, 0x3a3436); img.setTint(0x3a3436); }
      else { const dir = Math.random() < 0.5 ? -1 : 1; this.tweens.add({ targets: img, angle: 82 * dir, duration: 380, ease: 'Quad.easeIn', onComplete: () => { img.setTint(0x6a6058); this.puffs(img.x + dir * 18, img.y, 2, 0x8a8174); } }); }
    }
  }
  // ---------- fog of war ----------
  seen(u: Unit) { return u.team === 'player' || this.sim.teamSees('player', u); }
  tileState(x: number, y: number) { const i = Math.floor(y) * this.sim.map.w + Math.floor(x); return this.sim.vis[i] ? 2 : this.sim.explored[i] ? 1 : 0; }
  tintBld(bl: Bld) {
    const b = bl.b, st = Math.max(...[[0, 0], [b.w - 1, 0], [0, b.d - 1], [b.w - 1, b.d - 1]].map(([dx, dy]) => this.tileState(b.x + dx, b.y + dy)));
    const f = (0.6 + 0.4 * b.hp / b.maxHp) * (st === 2 ? 1 : st === 1 ? 0.62 : 0.3), c = Math.round(255 * f);
    bl.img.setTint(Phaser.Display.Color.GetColor(c, c, Math.min(255, c + 10)));
  }
  // burning tiles: a glowing diamond marks exactly which ground burns, with flames licking over it. They flicker in Plan too,
  // so the fire still reads as a hazard while the player routes round it.
  drawFires(gg: Phaser.GameObjects.Graphics, dt: number) {
    const now = this.time.now, live = new Set<object>(this.sim.fires);
    for (const f of this.sim.fires) {
      const seen = this.tileState(f.x, f.y) > 0;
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
  drawFog() {
    const { w, h } = this.sim.map, fg = this.fog; fg.clear();
    // one parallelogram per run of same-state tiles along x, baked into a texture so frames don't redraw it
    for (let y = 0; y < h; y++) for (let x = 0; x < w;) {
      const st = this.tileState(x, y); let e = x + 1;
      while (e < w && this.tileState(e, y) === st) e++;
      if (st !== 2) {
        fg.fillStyle(0x05070a, st === 1 ? 0.42 : 0.82);
        const a = toScreen(x, y), b = toScreen(e, y), c = toScreen(e, y + 1), d = toScreen(x, y + 1);
        fg.fillPoints([{ x: a.x, y: a.y - 0.5 }, { x: b.x + 0.5, y: b.y }, { x: c.x, y: c.y + 0.5 }, { x: d.x - 0.5, y: d.y }], true);
      }
      x = e;
    }
    this.fogRT.clear(); this.fogRT.draw(fg);
    for (const bl of this.blds) this.tintBld(bl);
    for (const r of this.rocks) { const st = this.tileState(r.x, r.y); r.img.setTint(st === 2 ? 0xffffff : st === 1 ? 0x9a9a9a : 0x4a4a4a); }
  }
  // Cover compass: a ring on the ground round a tile, each side lit by the cover an obstacle there gives a unit of this size
  // (green heavy, yellow light, white-rimmed green hidden). A label names the best of it. Returns that best level.
  coverRing(gg: Phaser.GameObjects.Graphics, x: number, y: number, size: number, al = 1) {
    const tx = Math.floor(x), ty = Math.floor(y), cx = tx + 0.5, cy = ty + 0.5, lv = this.sim.sides(tx, ty, size);
    if (this.sim.solid(tx, ty) || !lv.some(l => l > 0)) return 0;
    const pt = (a: number, r: number) => toScreen(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    gg.lineStyle(2, 0xffffff, 0.35 * al); gg.beginPath();
    for (let k = 0; k <= 32; k++) { const q = pt(Math.PI * 2 * k / 32, 0.55); if (k) gg.lineTo(q.x, q.y); else gg.moveTo(q.x, q.y); }
    gg.strokePath();
    lv.forEach((l, i) => {
      if (!l) return;
      const a0 = i * Math.PI / 4 - Math.PI / 8 + 0.06, a1 = a0 + Math.PI / 4 - 0.12;
      gg.lineStyle(l === 3 ? 10 : 8, l === 3 ? 0xffffff : 0x000000, (l === 3 ? 0.9 : 0.5) * al); gg.beginPath(); for (let k = 0; k <= 8; k++) { const q = pt(a0 + (a1 - a0) * k / 8, 0.55); if (k) gg.lineTo(q.x, q.y); else gg.moveTo(q.x, q.y); } gg.strokePath();
      gg.lineStyle(6, COVER_COL[l], al); gg.beginPath();
      for (let k = 0; k <= 8; k++) { const q = pt(a0 + (a1 - a0) * k / 8, 0.55); if (k) gg.lineTo(q.x, q.y); else gg.moveTo(q.x, q.y); }
      gg.strokePath();
    });
    return Math.max(...lv);
  }
  // where the selected mechs are headed (or, while a route is being drawn, where the finger is; with a mouse, the tile
  // under the pointer): the cover compass for the lead mech's size, with a label. A selected mech standing still gets a
  // fainter ring on its own tile, so you can see which sides it's covered from.
  drawCoverPreviews(gg: Phaser.GameObjects.Graphics) {
    const sel = this.live(), lead = sel[0];
    let label: { x: number; y: number; lvl: number } | null = null;
    if (lead) {
      const size = this.sim.size(lead);
      let at: { x: number; y: number } | null = null;
      if (this.g === 'path' && this.drawn.length) at = this.drawn[this.drawn.length - 1];
      else if (this.hoverTile && this.ui.mode === 'move' && !this.hover) at = this.hoverTile;
      if (at) { const l = this.coverRing(gg, at.x, at.y, size); if (l) label = { x: at.x, y: at.y, lvl: l }; }
      for (const m of sel) {
        const end = this.paused && this.planned.has(m) ? this.planEnd(m) : m.path.length && m.dest ? m.dest : null;
        if (end && (!at || Math.floor(end.x) !== Math.floor(at.x) || Math.floor(end.y) !== Math.floor(at.y))) {
          const l = this.coverRing(gg, end.x, end.y, this.sim.size(m), 0.85);
          if (l && !label) label = { x: end.x, y: end.y, lvl: l };
        } else if (!end && !m.moving) this.coverRing(gg, m.x, m.y, this.sim.size(m), 0.45);
      }
    }
    if (!this.covTxt) this.covTxt = this.add.text(0, 0, '', { fontFamily: '"Chakra Petch", system-ui, sans-serif', fontSize: '12px', fontStyle: '600', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 1).setDepth(2.4e5).setResolution(DPR);
    if (label) {
      const q = toScreen(Math.floor(label.x) + 0.5, Math.floor(label.y) + 0.5);
      this.covTxt.setVisible(true).setPosition(q.x, q.y - 22).setText(COVER_NAME[label.lvl]).setColor(COVER_CSS[label.lvl]);
    } else this.covTxt.setVisible(false);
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
  muzzle(u: Unit) {
    const s = toScreen(u.x + Math.cos(u.torso) * 0.35, u.y + Math.sin(u.torso) * 0.35);
    return { x: s.x, y: s.y - (u.kind === 'mech' ? 44 : u.kind === 'tank' ? 19 : 26) };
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
  flash(x: number, y: number, c: number, sc: number) {
    const i = this.add.image(x, y, 'puff').setTint(c).setScale(sc * 0.5).setDepth(1.5e5).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: i, scale: sc, alpha: 0, duration: 180 + sc * 60, onComplete: () => i.destroy() });
  }
  sparks(x: number, y: number, c: number, n: number) {
    for (let k = 0; k < n; k++) {
      const i = this.add.image(x, y, 'spark').setTint(c).setDepth(1.5e5).setScale(0.6);
      this.tweens.add({ targets: i, x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.7) * 22, alpha: 0, duration: 220 + Math.random() * 160, onComplete: () => i.destroy() });
    }
  }
  puffs(x: number, y: number, n: number, c: number) {
    for (let k = 0; k < n; k++) {
      const i = this.add.image(x + (Math.random() - 0.5) * 16, y, 'puff').setTint(c).setAlpha(0.7).setScale(0.5).setDepth(y + 30);
      this.tweens.add({ targets: i, y: y - 30 - Math.random() * 30, x: i.x + 8 + Math.random() * 10, scale: 1.6 + Math.random(), alpha: 0, duration: 900 + Math.random() * 700, onComplete: () => i.destroy() });
    }
  }

  render(dt: number) {
    const a = this.alpha;
    const sec = this.paused ? 0 : dt * this.speed * BASE_SPEED;
    if (this.views.length < this.sim.units.length) for (const u of this.sim.units.slice(this.views.length)) this.addView(u);
    if (this.fogV !== this.sim.visVersion) { this.fogV = this.sim.visVersion; this.drawFog(); }
    for (const v of this.views) {
      const u = v.u;
      if (u.team === 'enemy') {
        // live enemies show only while seen; wrecks stay once their tile has been explored
        const show = u.alive ? this.seen(u) : this.tileState(u.x, u.y) > 0;
        v.low.setVisible(show); v.high.setVisible(show); v.shadow.setVisible(show);
        if (!show) continue;
      }
      const x = u.px + (u.x - u.px) * a, y = u.py + (u.y - u.py) * a;
      const s = toScreen(x, y);
      const face = lerpAng(u.pface, u.face, a), torso = lerpAng(u.ptorso, u.torso, a);
      const fi = dirIndex(face), ti = dirIndex(torso);
      const age = v.dieAt === undefined ? 1e9 : this.fxNow - v.dieAt;
      const hunter = v.hunter?.battle(this.sim, u, this.briefing ? 0 : sec*this.slow, face, torso, age/1000, this.zoom*UIS*this.scaleOf(u), a);
      let bob = 0;
      if (u.kind === 'mech') {
        // lost limbs stay visible: charred stumps on the sprite, and a thin smoke trail from a mech that has lost one
        const P = u.parts, legs = P ? (P.ll.hp <= 0 ? 1 : 0) | (P.rl.hp <= 0 ? 2 : 0) : 0, arms = P ? (P.la.hp <= 0 ? 1 : 0) | (P.ra.hp <= 0 ? 2 : 0) : 0;
        if (!hunter) {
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
      } else if (u.kind === 'tank') { v.low.setTexture(`hull_${fi}`); v.high.setTexture(`tturret_${ti}`); }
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
      v.shadow.setVisible((!u.rise || u.team === 'enemy') && (!hunter || !u.alive || !!u.jump));
      v.shadow.setPosition(s.x, s.y + 2).setScale((u.kind === 'tank' ? 1.5 : 1.3) * this.scaleOf(u) * (1 - Math.max(0, lift) / 300));
      v.low.setPosition(s.x, s.y - lift).setDepth(s.y + (lift > 0 ? 60 : 0));
      v.high.setPosition(s.x, s.y - bob - lift).setDepth(s.y + 0.5 + (lift > 0 ? 60 : 0));
      if (u.alive && u.parts) { if (u.over > 0) v.high.setTint(Math.sin(this.time.now / 90) > 0 ? 0xbfefff : 0xffffff); else v.high.clearTint(); }
      if (!u.alive) {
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
    // see-through buildings: fade any building standing in front of a live unit
    for (const b of this.blds) b.img.setAlpha(1);
    for (const v of this.views) {
      if (!v.u.alive) continue;
      const s = toScreen(v.u.x, v.u.y);
      if (v.u.moving && v.u.kind !== 'turret') this.knockProps(v.u.x, v.u.y, 0.5);
      for (const b of this.blds) {
        if (b.y <= s.y || s.x < b.l - 10 || s.x > b.r + 10) continue;
        if (s.y - 70 < b.base && s.y > b.top) b.img.setAlpha(0.35);
      }
    }
    // salvage crates on the ground (seen once explored)
    for (const c of this.sim.crates) if (!this.crateViews.has(c.id)) { const q = toScreen(c.x, c.y); this.crateViews.set(c.id, this.add.image(q.x + 10, q.y + 6, 'crate').setOrigin(0.5, 30 / 36).setDepth(q.y + 1).setScale(0.8)); }
    for (const [id, img] of this.crateViews) {
      const c = this.sim.crates.find(q => q.id === id);
      if (!c) { img.destroy(); this.crateViews.delete(id); continue; }
      img.setVisible(this.tileState(c.x, c.y) > 0).setTint(Math.sin(this.time.now / 200) > 0 ? 0xffe6a0 : 0xffffff);
    }
    // projectiles
    const live = new Set<number>();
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
      live.add(p.id);
      let img = this.projViews.get(p.id);
      if (!img) { img = this.add.image(0, 0, 'tracer'); this.projViews.set(p.id, img); }
      const x = p.px + (p.x - p.px) * a, y = p.py + (p.y - p.py) * a;
      const s = toScreen(x, y), lift = 22;
      // Follow the weapon socket at launch, then converge on the simulated path.
      const mount = p.team === 'player' && p.t < .25 ? this.views.find(v => v.u.id === p.src)?.hunter?.muzzle(p.kind) : undefined;
      if (mount) {
        const blend = Math.max(0, 1 - p.t / Math.min(.25, p.dur || .25));
        s.x += mount.x * blend; s.y += (mount.y + 22) * blend;
      }
      img.setPosition(s.x, s.y - lift).setDepth(s.y + 40);
      const e = toScreen(p.tx, p.ty), st = toScreen(p.sx, p.sy);
      img.setRotation(Math.atan2(e.y - st.y, e.x - st.x));
    }
    this.missiles.draw(this.sim.time+this.acc);
    for (const [id, img] of this.projViews) if (!live.has(id)) { img.destroy(); this.projViews.delete(id); }

    // ground overlays: selection, path, markers
    const gg = this.ground; gg.clear();
    this.drawHatch(gg);
    // Paint contacts under the existing selection ring and path overlays.
    for (const v of this.views) if (v.hunter && !v.shadow.visible && !v.u.rise)
      v.hunter.groundShadow(gg);
    // overcharged mechs: a pulsing ring on the ground under them for as long as it runs
    for (const u of this.sim.player) {
      if (!u.alive || u.over <= 0) continue;
      const s = toScreen(u.px + (u.x - u.px) * a, u.py + (u.y - u.py) * a), ph = (this.time.now / 500) % 1;
      gg.lineStyle(3, 0x7fdcff, 0.9); gg.strokeEllipse(s.x, s.y, 64, 32);
      gg.lineStyle(2, 0x9fe8ff, 1 - ph); gg.strokeEllipse(s.x, s.y, 64 + ph * 40, 32 + ph * 20);
    }
    // paused mechs: an amber ring and a small pause mark on the ground beside them
    for (const u of this.sim.player) {
      if (!u.alive || !u.held) continue;
      const s = toScreen(u.px + (u.x - u.px) * a, u.py + (u.y - u.py) * a), k = this.scaleOf(u);
      gg.lineStyle(2, 0xffc24a, 0.9); gg.strokeEllipse(s.x, s.y, 84 * k, 40 * k);
      gg.fillStyle(0xffc24a, 0.95); gg.fillRect(s.x + 44 * k, s.y - 8, 4, 14); gg.fillRect(s.x + 51 * k, s.y - 8, 4, 14);
    }
    for (const u of this.live()) {
      const s = toScreen(u.px + (u.x - u.px) * a, u.py + (u.y - u.py) * a);
      gg.lineStyle(2, 0x8fe388, 0.9); gg.strokeEllipse(s.x, s.y, 72 * this.scaleOf(u), 34 * this.scaleOf(u));
      let prev = { x: u.x, y: u.y };
      gg.fillStyle(u.order === 'attackmove' ? 0xff7a4a : 0x8fe388, 0.8);
      // (an attack's route in Plan is worked out by the forecast and drawn below: u.path only catches up once the battle runs)
      for (const wp of this.paused && u.order === 'attack' && u.target ? [] : u.path) {
        const d = Math.hypot(wp.x - prev.x, wp.y - prev.y), n = Math.floor(d / 0.5);
        for (let k = 1; k <= n; k++) { const q = toScreen(prev.x + (wp.x - prev.x) * k / n, prev.y + (wp.y - prev.y) * k / n); gg.fillRect(q.x - 1.5, q.y - 1, 3, 2); }
        prev = wp;
      }
      for (const wq of u.path.length ? u.wps ?? [] : []) { const q = toScreen(wq.x, wq.y); gg.lineStyle(2, u.order === 'attackmove' ? 0xff7a4a : 0x8fe388, 0.8); gg.strokeEllipse(q.x, q.y, 14, 7); gg.fillStyle(u.order === 'attackmove' ? 0xff7a4a : 0x8fe388, 0.9); gg.fillEllipse(q.x, q.y, 6, 3); }
      if (u.dest) { const q = toScreen(u.dest.x, u.dest.y); gg.lineStyle(2, u.order === 'attackmove' ? 0xff7a4a : 0x8fe388); gg.strokeEllipse(q.x, q.y, 22, 11); }
      // patrol: a dashed leg from the end of the lap back to where the loop starts, and turning arrows on each loop point
      if (u.loop?.length && u.dest) {
        const c = u.order === 'attackmove' ? 0xff7a4a : 0x8fe388, p0 = toScreen(u.dest.x, u.dest.y), p1 = toScreen(u.loop[0].x, u.loop[0].y);
        gg.lineStyle(2, c, 0.7); for (let k = 0; k < 20; k += 2) gg.lineBetween(p0.x + (p1.x - p0.x) * k / 20, p0.y + (p1.y - p0.y) * k / 20, p0.x + (p1.x - p0.x) * (k + 1) / 20, p0.y + (p1.y - p0.y) * (k + 1) / 20);
        const spin = this.time.now / 600;
        for (const lp of u.loop) {
          const q = toScreen(lp.x, lp.y); gg.lineStyle(2, c, 0.95); gg.beginPath();
          for (let k = 0; k <= 10; k++) { const a = spin + k / 10 * Math.PI * 1.5, x = q.x + Math.cos(a) * 15, y = q.y + Math.sin(a) * 7.5; if (k) gg.lineTo(x, y); else gg.moveTo(x, y); }
          gg.strokePath();
          const a = spin + Math.PI * 1.5, hx = q.x + Math.cos(a) * 15, hy = q.y + Math.sin(a) * 7.5, ta = a + Math.PI / 2;
          gg.fillStyle(c, 0.95); gg.fillTriangle(hx + Math.cos(ta) * 5, hy + Math.sin(ta) * 2.5, hx + Math.cos(ta + 2.3) * 4, hy + Math.sin(ta + 2.3) * 2, hx + Math.cos(ta - 2.3) * 4, hy + Math.sin(ta - 2.3) * 2);
        }
      }
    }
    // Plan: where the rest of the squad is headed, so a spot that is already spoken for shows
    if (this.paused) for (const u of this.sim.player) if (u.alive && u.dest && u.path.length && !this.live().includes(u)) {
      const q = toScreen(u.dest.x, u.dest.y); gg.lineStyle(2, u.order === 'attackmove' ? 0xff7a4a : 0x8fe388, 0.5); gg.strokeEllipse(q.x, q.y, 22, 11);
    }
    // guided training: a pulsing ring under what to tap (its arrow is drawn on top of everything, below)
    if (this.coach?.at) {
      const t = this.coach.at as Unit, moving = t.px !== undefined, x = moving ? t.px + (t.x - t.px) * a : t.x, y = moving ? t.py + (t.y - t.py) * a : t.y;
      const q = toScreen(x, y), k = (this.time.now % 1200) / 1200;
      gg.lineStyle(3, 0xffc24a, 0.95); gg.strokeEllipse(q.x, q.y, 52, 26);
      gg.lineStyle(2, 0xffc24a, 1 - k); gg.strokeEllipse(q.x, q.y, 52 + k * 44, 26 + k * 22);
    }
    // awareness: an enemy that hasn't noticed the squad yet wakes when a player unit comes inside this ring with a clear line of sight
    // (tanks within 11 tiles, sight or not). A faint dashed red ring on each one in view; it goes once the enemy is fighting.
    for (const e of this.sim.enemies) {
      if (!e.alive || e.active || !this.seen(e)) continue;
      const R = e.kind === 'tank' ? 11 : 9, ex = e.px + (e.x - e.px) * a, ey = e.py + (e.y - e.py) * a, c = toScreen(ex, ey);
      gg.lineStyle(2, 0xff5a36, 0.75);
      for (let k = 0; k < 64; k += 2) { const a0 = k / 64 * Math.PI * 2, a1 = (k + 1) / 64 * Math.PI * 2; gg.lineBetween(c.x + Math.cos(a0) * R * 45.25, c.y + Math.sin(a0) * R * 22.63, c.x + Math.cos(a1) * R * 45.25, c.y + Math.sin(a1) * R * 22.63); }
    }
    // enemy mechs' rear arcs (hits from there do extra damage): an outline behind each one in view, shown in Plan and in the sandbox
    if (this.paused || this.mission === 'sandbox' || this.tut?.rearArcs || this.coach?.rear) for (const e of this.sim.enemies) {
      if (!e.alive || !this.sim.hasRear(e) || !this.seen(e)) continue;
      const ex = e.px + (e.x - e.px) * a, ey = e.py + (e.y - e.py) * a, back = e.torso + Math.PI, half = Math.PI - REAR_ARC, R = 1.6;
      const pt = (ang: number, r: number) => toScreen(ex + Math.cos(ang) * r, ey + Math.sin(ang) * r);
      if (this.coach?.rear) { gg.fillStyle(0xffb050, 0.16 + 0.12 * Math.sin(this.time.now / 200)); gg.beginPath(); const c0 = pt(back, 0); gg.moveTo(c0.x, c0.y); for (let k = 0; k <= 12; k++) { const q = pt(back - half + 2 * half * k / 12, R); gg.lineTo(q.x, q.y); } gg.closePath(); gg.fillPath(); }
      gg.lineStyle(2, 0xffb050, 0.85); gg.beginPath();
      for (let k = 0; k <= 12; k++) { const q = pt(back - half + 2 * half * k / 12, R); if (k) gg.lineTo(q.x, q.y); else gg.moveTo(q.x, q.y); }
      gg.strokePath();
      for (const sd of [-1, 1]) { const q0 = pt(back + sd * half, 0.6), q1 = pt(back + sd * half, R); gg.lineStyle(1.5, 0xffb050, 0.6); gg.lineBetween(q0.x, q0.y, q1.x, q1.y); }
    }
    // Plan mode queues: walks get a dashed leg from where the order before ends and a green ring, abilities a blue ring (jump
    // jets show the landing spot), attacks a spinning red reticle on the ground
    // under the enemy with no line to it, plus the walk to the firing spot if there is one.
    const reticled = new Set<Unit>(), dash = (p0: { x: number; y: number }, p1: { x: number; y: number }, c: number) => {
      gg.lineStyle(2, c, 0.75); for (let k = 0; k < 16; k += 2) gg.lineBetween(p0.x + (p1.x - p0.x) * k / 16, p0.y + (p1.y - p0.y) * k / 16, p0.x + (p1.x - p0.x) * (k + 1) / 16, p0.y + (p1.y - p0.y) * (k + 1) / 16);
    };
    for (const u of this.sim.player) if (u.alive && u.jump) this.jumpArc(gg, { x: u.jump.sx, y: u.jump.sy }, { x: u.jump.tx, y: u.jump.ty }, 0x7fdcff, this.paused ? 1 : 0.6);
    for (const u of this.sim.player) {
      if (!u.alive) continue;
      const sel = this.live().includes(u), now = this.attackWalk(u, -1);
      if (now) this.drawAttackWalk(gg, now, sel);
      if (!u.queue?.length) continue;
      let at: { x: number; y: number } = u.jump ? { x: u.jump.tx, y: u.jump.ty } : u.dest ?? this.attackEnd(u, -1) ?? u;
      for (const [i, st] of u.queue.entries()) {
        const p0 = toScreen(at.x, at.y);
        if (st.k === 'attack') {
          const t = st.t; if (!t.alive) continue;
          const q1 = toScreen(t.px + (t.x - t.px) * a, t.py + (t.y - t.py) * a);
          if (!reticled.has(t)) {
            reticled.add(t); const spin = this.time.now / 900;
            gg.lineStyle(2.5, 0xff5a36, 0.95); gg.strokeEllipse(q1.x, q1.y, 60, 30);
            for (let k = 0; k < 4; k++) { const an = spin + k * Math.PI / 2, c = Math.cos(an), sn = Math.sin(an); gg.lineBetween(q1.x + c * 22, q1.y + sn * 11, q1.x + c * 40, q1.y + sn * 20); }
            gg.fillStyle(0xff5a36, 0.9); gg.fillEllipse(q1.x, q1.y, 6, 3);
          }
          const wk = this.attackWalk(u, i);
          if (wk) { this.drawAttackWalk(gg, wk, sel); at = wk[wk.length - 1]; }
        } else if (st.k === 'move') {
          const q1 = toScreen(st.x, st.y), c = st.atk ? 0xff7a4a : 0x8fe388;
          if (sel) dash(p0, q1, c);
          gg.lineStyle(2, c, sel ? 0.9 : 0.5); gg.strokeEllipse(q1.x, q1.y, 22, 11);
          at = st;
        } else {
          const ab = u.ability; if (!ab) continue;
          if (ABILITY[ab].target) {
            const t = this.sim.abilityTarget({ ...u, x: at.x, y: at.y } as Unit, st.x, st.y);
            if (ab === 'jump') { this.jumpArc(gg, at, t, 0x7fdcff, sel ? 1 : 0.55); at = { x: t.x, y: t.y }; }
            else { const q1 = toScreen(t.x, t.y); if (sel) gg.lineStyle(1.5, 0xe9ecef, 0.5), gg.lineBetween(p0.x, p0.y - 40, q1.x, q1.y); this.smokeArea(gg, t, sel ? 1 : 0.55); }
          } else {
            gg.lineStyle(2.5, 0x7fdcff, sel ? 0.95 : 0.55); gg.strokeEllipse(p0.x, p0.y, 44, 22); gg.strokeEllipse(p0.x, p0.y, 30, 15);
          }
        }
      }
    }
    this.drawForecast(gg, dt);
    for (const m of this.markers) {
      m.t -= dt; const q = toScreen(m.x, m.y), k = 1 - m.t / 0.9;
      gg.lineStyle(2, m.c, Math.max(0, m.t)); gg.strokeEllipse(q.x, q.y, 20 + k * 40, 10 + k * 20);
    }
    this.markers = this.markers.filter(m => m.t > 0);
    for (const sv of this.smokeViews) if (!sv.gone && !this.sim.smokes.includes(sv.sm)) {
      sv.gone = true;
      for (const img of sv.imgs) this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 1.3, duration: 900, onComplete: () => img.destroy() });
    }
    this.smokeViews = this.smokeViews.filter(sv => !sv.gone);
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
    // weapon reach for the selected mechs: one ring per weapon range, coloured like the card pips; brighter while an enemy is previewed
    if (this.hoverT > 0) { this.hoverT -= dt; if (this.hoverT <= 0) this.hover = null; }
    if (this.hover && (!this.hover.alive || !this.seen(this.hover))) this.hover = null;
    const KC = { ballistic: 0xffd07a, energy: 0x7fdcff, missile: 0xff7ab8 } as const;
    for (const m of this.live()) {
      const c = toScreen(m.px + (m.x - m.px) * a, m.py + (m.y - m.py) * a), seen = new Set<string>();
      // a ring flares and swells for a moment when one of its weapons fires (a weapon fired when its reload timer jumps back up)
      // keyed like the arcs below, so a shot flares only its own weapon's arc, not every ring of that range
      const flare = new Map<string, number>(), arcKey = (wp: { range: number; min: number; arc: number; kind: string }) => `${wp.min}|${wp.range}|${wp.arc.toFixed(3)}|${wp.kind}`;
      for (const wp of m.weapons) {
        const st = this.ringFx.get(wp) ?? { t: wp.t, p: 0 };
        if (wp.t > st.t + 0.05) st.p = 1;
        st.t = wp.t; st.p = Math.max(0, st.p - sec * 2.2); this.ringFx.set(wp, st);
        if (!wp.off && !wp.rest) flare.set(arcKey(wp), Math.max(flare.get(arcKey(wp)) ?? 0, st.p));
      }
      // firing arcs: each weapon has its own, measured either side of where the legs point. Its ring is drawn faintly all
      // round, the part inside its arc as the bright outline, and two edge lines close that outline back to the mech.
      // A weapon with a minimum range is a band instead: the outline closes along the minimum, leaving the dead zone round the mech empty.
      const fc = lerpAng(m.pface, m.face, a);
      const arcPt = (r: number, o: number) => toScreen(m.px + (m.x - m.px) * a + Math.cos(fc + o) * r, m.py + (m.y - m.py) * a + Math.sin(fc + o) * r);
      for (const wp of [...m.weapons].sort((p, q) => q.range - p.range)) {
        const key = arcKey(wp);
        if (wp.off || wp.rest || seen.has(key)) continue; seen.add(key);
        const p = flare.get(key) ?? 0, rx = wp.range * 2 * 45.25, ry = wp.range * 2 * 22.63;
        const al = Math.min(1, (this.hover ? 0.6 : 0.35) + p * 0.6), full = wp.arc >= Math.PI - 0.01;
        // only a full-circle weapon's ring flares all round; a limited arc keeps its faint ring thin and flares its arc shape
        gg.lineStyle(full ? 1.5 + p * 3 : 1.5, KC[wp.kind], full ? al : (this.hover ? 0.6 : 0.35) * 0.3); gg.strokeEllipse(c.x, c.y, rx, ry);
        if (wp.min) { gg.lineStyle(1.5, KC[wp.kind], full ? al : (this.hover ? 0.6 : 0.35) * 0.3); gg.strokeEllipse(c.x, c.y, wp.min * 2 * 45.25, wp.min * 2 * 22.63); }
        const inner = wp.min || 0.7; // where the edge lines start
        if (!full) {
          gg.lineStyle(2 + p * 3, KC[wp.kind], Math.min(1, al + 0.25)); gg.beginPath();
          for (let k = 0; k <= 32; k++) { const q = arcPt(wp.range, -wp.arc + 2 * wp.arc * k / 32); if (k) gg.lineTo(q.x, q.y); else gg.moveTo(q.x, q.y); }
          gg.strokePath();
          if (wp.min) {
            gg.beginPath();
            for (let k = 0; k <= 16; k++) { const q = arcPt(wp.min, -wp.arc + 2 * wp.arc * k / 16); if (k) gg.lineTo(q.x, q.y); else gg.moveTo(q.x, q.y); }
            gg.strokePath();
          }
          gg.lineStyle(1.5, KC[wp.kind], al * 0.75);
          for (const o of [-wp.arc, wp.arc]) { const q0 = arcPt(inner, o), q1 = arcPt(wp.range, o); gg.lineBetween(q0.x, q0.y, q1.x, q1.y); }
        }
        // the swell after a shot: a copy of the same shape that grows and fades (the whole ring, or the arc wedge)
        if (p > 0) {
          const k = 1 + (1 - p) * 0.08; gg.lineStyle(2, KC[wp.kind], p * 0.7);
          if (full) gg.strokeEllipse(c.x, c.y, rx * k, ry * k);
          else {
            const r = wp.range * k; gg.beginPath();
            const q0 = arcPt(inner, -wp.arc); gg.moveTo(q0.x, q0.y);
            for (let j = 0; j <= 32; j++) { const q = arcPt(r, -wp.arc + 2 * wp.arc * j / 32); gg.lineTo(q.x, q.y); }
            const q1 = arcPt(inner, wp.arc); gg.lineTo(q1.x, q1.y); gg.strokePath();
          }
        }
      }
    }
    // armed ability: reach ring, then a live preview of exactly what it will do at the aim point
    // in Plan, aim from where the mech will be once its queued orders are done
    const au0 = this.ui.mode === 'ability' ? this.ui.abUnit : null;
    const au = au0 && this.paused && this.planned.has(au0) ? { ...au0, ...this.planEnd(au0) } as Unit : au0;
    if (au?.ability) {
      const R = ABILITY[au.ability].range, c = toScreen(au.x, au.y);
      gg.lineStyle(2, 0x7fdcff, 0.6); gg.strokeEllipse(c.x, c.y, R * 2 * 45.25, R * 2 * 22.63);
      const aim = this.ui.aim ?? this.coach?.at; // guided training shows what the marked spot would do
      if (aim) {
        const t = this.sim.abilityTarget(au, aim.x, aim.y), q = toScreen(t.x, t.y), col = t.ok ? 0x7fdcff : 0xff5a36;
        if (au.ability === 'jump') {
          // flight arc in screen space, landing pad, and the impact radius with enemies inside it marked
          this.jumpArc(gg, au, t, col);
          for (const e of this.sim.enemies) if (e.alive && this.seen(e) && Math.hypot(e.x - t.x, e.y - t.y) < 1.4) { const s2 = toScreen(e.x, e.y); gg.lineStyle(3, 0xff5a36, 1); gg.strokeEllipse(s2.x, s2.y, 60, 30); }
        } else if (au.ability === 'smoke') {
          gg.fillStyle(0xc9cfd4, 0.22); gg.fillEllipse(q.x, q.y, 2.3 * 2 * 45.25, 2.3 * 2 * 22.63);
          gg.lineStyle(2, t.ok ? 0xe9ecef : 0xff5a36, 0.9); gg.strokeEllipse(q.x, q.y, 2.3 * 2 * 45.25, 2.3 * 2 * 22.63);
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
    // drawn path preview
    if (this.g === 'path' && this.drawn.length && this.live().length) {
      gg.lineStyle(3, 0x8fe388, 0.8); gg.beginPath();
      const s0 = toScreen(this.live()[0].x, this.live()[0].y); gg.moveTo(s0.x, s0.y);
      for (const d of this.drawn) { const q = toScreen(d.x, d.y); gg.lineTo(q.x, q.y); }
      gg.strokePath();
    }
    if (!this.covG) this.covG = this.add.graphics().setDepth(1.5e5); // over walls and units, so a side is never hidden behind the obstacle that gives it
    this.covG.clear(); this.drawCoverPreviews(this.covG);

    // beams
    const fx = this.fx; fx.clear();
    for (const b of this.beams) {
      b.t -= dt;
      const mount = b.source?.hunter?.muzzle('energy', b.arm);
      const s1 = toScreen(b.x1, b.y1), s2 = toScreen(b.x2, b.y2);
      if (mount && b.source) { s1.x = b.source.high.x + mount.x; s1.y = b.source.high.y + mount.y + 44; }
      fx.lineStyle(4, b.c, 0.35 * Math.max(0, b.t / 0.14)); fx.lineBetween(s1.x, s1.y - 44, s2.x, s2.y - 22);
      fx.lineStyle(1.5, 0xffffff, Math.max(0, b.t / 0.14)); fx.lineBetween(s1.x, s1.y - 44, s2.x, s2.y - 22);
    }
    this.beams = this.beams.filter(b => b.t > 0);

    // health bars and target brackets
    const tg = this.top; tg.clear();
    if (this.coach?.at) {
      const t = this.coach.at, q = toScreen(t.x, t.y), up = ('hp' in t ? 78 : 26) + Math.abs(Math.sin(this.time.now / 260)) * 10;
      tg.fillStyle(0xffc24a, 1); tg.fillTriangle(q.x - 13, q.y - up - 16, q.x + 13, q.y - up - 16, q.x, q.y - up);
    }
    for (const v of this.views) {
      const u = v.u; if (!u.alive || u.rise) continue;
      if (u.team === 'enemy' && ((!u.active && u.hp === u.maxHp) || !this.seen(u))) continue;
      const s = toScreen(u.px + (u.x - u.px) * a, u.py + (u.y - u.py) * a);
      // Keep the health bar clear of Hunter's elevated launcher at every heading.
      const w = 40, y = s.y - (v.hunter && u.name === 'Warden' ? 96 : u.kind === 'mech' ? 84 : 58);
      tg.fillStyle(0x000000, 0.6); tg.fillRect(s.x - w / 2 - 1, y - 1, w + 2, 5);
      const f = u.hp / u.maxHp;
      tg.fillStyle(u.team === 'player' ? (f > 0.35 ? 0x8fe388 : 0xffc24a) : 0xff5a36); tg.fillRect(s.x - w / 2, y, w * f, 3);
      // a small red crosshair beside the bar: an enemy in view is locked on to this mech
      if (u.team === 'player' && this.sim.enemies.some(e => e.alive && e.active && e.lock === u.id && this.seen(e))) {
        const px = s.x - w / 2 - 10, py = y + 1;
        tg.fillStyle(0x000000, 0.65); tg.fillRect(px - 7, py - 7, 14, 14);
        tg.lineStyle(1.5, 0xff5a36, 1); tg.strokeCircle(px, py, 3.5);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) tg.lineBetween(px + dx * 2, py + dy * 2, px + dx * 6, py + dy * 6);
      }
      const cs = u.kind === 'mech' ? this.sim.coverState(u) : null;
      if (cs && (cs.lvl > 0 || u.team === 'player')) {
        // shield beside the bar: cover against the enemy that matters most right now. Green heavy, yellow light,
        // green with a white rim when fully hidden from it, red outline when that enemy has a clear shot past its cover
        const px = s.x + w / 2 + 8, py = y + 1;
        if (this.coach?.shield === u) { const r = 14 + 3 * Math.sin(this.time.now / 180); tg.lineStyle(5, 0x000000, 0.45); tg.strokeCircle(px, py, r); tg.lineStyle(3, 0xffc24a, 1); tg.strokeCircle(px, py, r); }
        tg.fillStyle(0x000000, 0.65); tg.fillRect(px - 6, py - 6, 12, 13);
        if (cs.flank) { tg.lineStyle(1.5, 0xff5a36, 1); tg.strokeTriangle(px - 4, py - 4, px + 4, py - 4, px, py + 5); tg.lineBetween(px - 4, py - 4, px + 4, py - 4); }
        else {
          tg.fillStyle(COVER_COL[cs.lvl]); tg.fillTriangle(px - 4, py - 4, px + 4, py - 4, px, py + 5); tg.fillRect(px - 4, py - 4, 8, 4);
          if (cs.lvl === 3) { tg.lineStyle(1, 0xffffff, 1); tg.strokeRect(px - 6, py - 6, 12, 13); }
        }
      }
    }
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
      const s = toScreen(ff.x, ff.y), yy = s.y - (ff.b ? 24 : 0);
      tg.lineStyle(2, 0xff5a36, 1); tg.strokeCircle(s.x, yy, 14);
      tg.lineBetween(s.x - 22, yy, s.x - 8, yy); tg.lineBetween(s.x + 8, yy, s.x + 22, yy);
      tg.lineBetween(s.x, yy - 22, s.x, yy - 8); tg.lineBetween(s.x, yy + 8, s.x, yy + 22);
      if (ff.b) {
        const bl = this.blds.find(q => q.b === ff.b);
        if (bl) { const f = ff.b.hp / ff.b.maxHp, by = bl.top - 8; tg.fillStyle(0x000000, 0.6); tg.fillRect(bl.x - 21, by - 1, 42, 5); tg.fillStyle(0xffc24a); tg.fillRect(bl.x - 20, by, 40 * f, 3); }
      }
    }
    for (const aim of new Set(this.live().map(m => m.target ?? m.aim))) {
      if (!aim || !aim.alive || !this.seen(aim)) continue;
      const s = toScreen(aim.x, aim.y), r = 30, yy = s.y - 26, k = 7;
      tg.lineStyle(2, 0xff5a36, 1);
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        tg.beginPath(); tg.moveTo(s.x + sx * r, yy + sy * r - sy * k); tg.lineTo(s.x + sx * r, yy + sy * r); tg.lineTo(s.x + sx * r - sx * k, yy + sy * r); tg.strokePath();
      }
    }
  }
}
