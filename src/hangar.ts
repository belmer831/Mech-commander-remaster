import { line } from './crossingCopy';
import { feedback, milestone } from './playtest';
import { bayReady } from './launch';
import { coverGame, frames } from './performance';
import { warmDesert } from './desertArt';
import { buildLabel, updates } from './updates';
import { music } from './music';
import { sfx } from './sound';
import './discovery/garage.css';
// The hangar frames the squad above the deck. In portrait, swipe sideways between bays.
// Phaser draws the space; the menus (repair, refit, research, deploy) are an HTML layer on top, which suits lists and touch.
import Phaser from 'phaser';
import { Hunter } from './hunter';
import { makeArt, SPR, SPR_CX, SPR_CY } from './art';
import { DPR, UIS, UI_SIZES, uiSizePref, saveStore, missionStore } from './world';
import { CHASSIS, LOCS, coolShare, OVERHEAT, type Loc } from './sim';
import { ITEMS, HARDPOINTS, LOC_NAME, type Item } from './items';
import {
  BAY_ORDER, campaign, restoreFirstContact, saveCampaign, resetCampaign, unlockMechs, serviceArms, PATCH_FRACTION, repair, REPAIR_PER_POINT, repairCost, repairCharge, wrecked, maxArmor, loadoutTons, damage, type RosterMech,
} from './campaign';
import { defaultBehavior, presetName, profileLabel, PRESETS } from './behavior';
import { openBehavior, closeBehavior } from './behaviorPanel';
import { loadStars, resetTraining, TUT_LIST } from './tutorials';
import { scenarioIds, selectExercise } from './range';
import { openRangePanel } from './rangePanel';
import { resetRuns } from './sandboxReport';
import { inspectSlot, loadoutStrip, bindArsenal, applyRefit, chooseWeapon, drawChoices, previewSlots, refitDock, selectSlot, visitDesign, type Refit } from './discovery/refit';
import { missionAccess, missionSheet } from './discovery/missions';
import { bayFrame, drawPad, ground } from './discovery/bay';
import { garageLabels, glyph } from './discovery/details';
import { garageChrome, type GarageTab, labCompletionPending, labSheet, renderLab } from './discovery/lab';

interface Crew { x: number; y: number; a: number; b: number; v: number; c: number; weld: number }
const MH = 105; // Height of the tallest mech at scale 1.

let simulatorLinkConsumed = false;
export class Hangar extends Phaser.Scene {
  private hunter?: Hunter;
  private kestrel?: Hunter;
  private bastion?: Hunter;
  static lastPage = 0;
  garageTab: GarageTab = 'bay';
  refit?:Refit;
  private focusedBay=false;
  private resizePending=false;
  W = 0; H = 0; HH = 0; floorY = 0; S = 4; bayX: number[] = []; bayW = 100; tall = false; page = 0;
  get wide() { return !this.tall && this.W >= 790; }
  live!: Phaser.GameObjects.Graphics; crew: Crew[] = []; crane = { x: 100, v: 26, carry: 0 };
  hud!: HTMLDivElement; open: { kind: 'mech'; i: number } | { kind: 'settings' } | null = null;
  drag: { x: number; y: number; sx: number; swiping: boolean } | null = null; sparkT = 0; msg = ''; msgT = 0;
  constructor() { super('hangar'); }

  create() {
    // A simulator link opens setup once, and never interrupts a mission in progress.
    const entry = simulatorLinkConsumed ? null : new URLSearchParams(location.search).get('sim');
    simulatorLinkConsumed = true;
    // Let the desert assets and tutorial load before the HUD reads the
    // opening hint. A direct visit can start with an empty texture cache.
    if (missionStore.linkedTraining) {
      const world = this.scene.get('world');
      world.events.once(Phaser.Scenes.Events.CREATE, () => world.scene.launch('ui'));
      this.scene.start('world');
      return;
    }
    // a mission interrupted mid-fight picks straight back up
    if (!(import.meta.env.MODE==='review' && this.recoveryReview()) && saveStore.get()) { this.scene.start('world'); this.scene.launch('ui'); return; }
    const preset = scenarioIds.find(id => id === entry);
    const setup = entry === 'setup' || entry === 'practice' || !!preset;
    if (setup) this.garageTab = 'missions';
    this.resizePending=false;
    // Preserve the selected hardpoint across real layout changes.
    if (this.open || this.garageTab!=='bay') this.refit=undefined;
    this.focusedBay=false;
    this.warmAt = this.time.now + 500;
    this.drag=null;
    music.start(this.sound, 'hangar');
    if (loadStars().tut0) restoreFirstContact();
    const recovered=campaign().roster.findIndex(m=>m.rescued);
    if(recovered>=0 && !this.open && !this.refit && this.garageTab==='bay')Hangar.lastPage=recovered;
    const patched = serviceArms();
    makeArt(this);
    this.W = this.scale.width / DPR; this.H = this.scale.height / DPR;
    this.tall = this.H > this.W; this.page = Math.min(Hangar.lastPage, campaign().roster.length - 1);
    this.cameras.main.setZoom(DPR).setOrigin(0, 0).setBackgroundColor('#0d1013');
    const canvas=this.game.canvas, filter=canvas.style.imageRendering;
    canvas.style.imageRendering='auto';
    this.events.once('shutdown',()=>{ canvas.style.imageRendering=filter; });
    this.build();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.open || this.garageTab !== 'bay') return;
      this.drag = { x: p.x, y: p.y, sx: this.cameras.main.scrollX, swiping: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const d = this.drag; if (!d || !p.isDown) return;
      const dx = (p.x - d.x) / DPR, dy = (p.y - d.y) / DPR;
      if (!d.swiping) {
        if (Math.hypot(dx, dy) <= 8) return;
        // Discard vertical drags entirely so releasing over a mech cannot open it.
        if (this.refit || !this.tall || campaign().roster.length === 1 || Math.abs(dx) <= Math.abs(dy)) { this.drag = null; return; }
        d.swiping = true;
      }
      this.cameras.main.scrollX = Phaser.Math.Clamp(d.sx - dx, this.scrollFor(0) - 40, this.scrollFor(campaign().roster.length - 1) + 40);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const d = this.drag; this.drag = null;
      if (!d) return;
      const dx = (p.x - d.x) / DPR, dy = (p.y - d.y) / DPR;
      if (d.swiping) {
        const change = !p.wasCanceled && Math.abs(dx) > Math.max(50, Math.abs(dy));
        this.goPage(change ? this.page - Math.sign(dx) : this.page);
        return;
      }
      if (p.wasCanceled || Math.hypot(dx, dy) > 8) return;
      // tap a mech to open its bay
      const {x,y}=this.cameras.main.getWorldPoint(p.x,p.y);
      const i = campaign().roster.findIndex(m => Math.abs(x - this.bayX[BAY_ORDER.indexOf(m.chassis)]) < this.bayW / 2 && y < this.floorY + 20 && y > this.floorY - MH * this.S - 20);
      if (i >= 0 && (!this.refit || this.refit.i===i)) {
        const m=campaign().roster[i], model=this.modelFor(m.chassis);
        const slot=model?.weaponAt(x,y,previewSlots(m,this.refit),9/UIS*DPR/this.cameras.main.zoom)??-1;
        if(slot>=0) { this.inspectMount(i,slot); return; }
        if (this.refit) return;
        this.refit=selectSlot(i);
        if(this.page!==i) { this.goPage(i); return; }
        this.renderHud();
      }
    });
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => { this.scale.off('resize', this.onResize, this); this.hud?.remove(); closeBehavior(); });
    const inspector = () => coverGame(this.game, this.garageTab!=='bay' || !!document.querySelector('dialog.s3[open]'));
    window.addEventListener('bay-inspector', inspector);
    this.events.once('shutdown', () => window.removeEventListener('bay-inspector', inspector));
    this.makeHud();
    if (setup) openRangePanel(() => this.launchSimulator(), undefined, false,
      preset ?? (entry === 'practice' ? 'practice' : 'missions'));
    const showUpdate = () => this.renderUpdate();
    updates.addEventListener('change', showUpdate);
    this.events.once('shutdown', () => updates.removeEventListener('change', showUpdate));
    const last = campaign().last;
    const notices: string[] = [];
    if (last) {
      const result = last.result === 'win' ? 'Mission complete' : 'Squad driven off';
      notices.push(last.result === 'retreat'
        ? `Retreated. No pay, +${last.salvage} salvage kept.`
        : `${result}. +${last.credits} credits, +${last.salvage} salvage.`);
      campaign().last = null;
      saveCampaign();
    }
    if (this.garageTab==='bay' && !this.open && labCompletionPending()) {
      notices.push(`Research complete. Open the ${garageLabels.research} to reveal your new weapon.`);
    }
    if (patched) notices.push(`Arms patched to ${Math.round(PATCH_FRACTION * 100)}% at no charge.`);
    if (notices.length) this.flash(notices.join(' '));
  }
  onResize() {
    // Phaser also emits RESIZE when polling a shifted canvas after a dialog
    // closes. Rebuilding at the same size resets the crew, rigs and Refit tween.
    if (this.resizePending || (this.W===this.scale.width/DPR && this.H===this.scale.height/DPR)) return;
    this.resizePending=true;
    coverGame(this.game,false);
    this.scene.restart();
  }
  // Page indices address the owned roster. Each chassis keeps its physical bay.
  private scrollFor(i:number) { return BAY_ORDER.indexOf(campaign().roster[i].chassis) * this.W; }
  private modelFor(chassis:RosterMech['chassis']) {
    return chassis === 'Warden' ? this.hunter : chassis === 'Kestrel' ? this.kestrel : this.bastion;
  }
  goPage(n: number) {
    this.page = Hangar.lastPage = Phaser.Math.Clamp(n, 0, campaign().roster.length - 1);
    if (this.tall && !this.refit) {
      const c=this.cameras.main;
      this.tweens.killTweensOf(c);
      const scrollX=this.scrollFor(this.page);
      if(matchMedia('(prefers-reduced-motion: reduce)').matches) c.setScroll(scrollX,c.scrollY).setZoom(DPR);
      else this.tweens.add({targets:c,scrollX,zoom:DPR,duration:260,ease:'Cubic.easeOut'});
    }
    this.renderHud();
  }

  // ---------- the space ----------
  build() {
    const W = this.W, H = this.H, tall = this.tall;
    // The portrait HUD is in CSS pixels. Landscape uses the scene's scale.
    const barH = tall ? 72 / UIS : 64;
    const dockH = tall ? Math.min(H * .59, (H * UIS <= 675 ? 280 : 345) / UIS) : this.wide ? 218 : 300;
    this.bayW = tall ? W : W / 3;
    const worldW = this.bayW * 3;
    this.bayX = [0, 1, 2].map(i => this.bayW * (i + 0.5));
    // mechs as big as the space between the bar and the plates allows
    this.S = Phaser.Math.Clamp(Math.min(this.bayW * 0.8 / 75, (H - barH - dockH - 16) / MH), 1.2, tall ? 4.5 : 4);
    if (tall) {
      // Reserve the handset's status area and the tallest dock before the
      // rig is created. Its size stays fixed through all weapon selections.
      const style=getComputedStyle(document.documentElement);
      const inset=(key:string)=>parseFloat(style.getPropertyValue(key))||0;
      const allowance=(H*UIS<=690 ? 338 : 405)+inset('--safe-top')+inset('--safe-bottom');
      this.S=Math.max(1.2,Math.min(this.S,(H-allowance/UIS)/108));
    }
    const mechH = MH * this.S;
    this.HH = Math.max(H * 2.2, 860); this.crew = [];
    this.floorY = this.HH - dockH;
    const F = this.floorY, HH = this.HH;
    // back wall (parallax), kept low-contrast so it reads as distance, not detail
    const back = this.add.graphics().setScrollFactor(0.55).setDepth(-10);
    const bh = HH * 0.55 + H, bw = worldW + W;
    back.fillStyle(0x13171b); back.fillRect(-40, 0, bw, bh);
    for (let x = -20; x < bw; x += 72) { back.fillStyle(0x161a1f); back.fillRect(x, 0, 16, bh); }
    for (const fy of [0.22, 0.5]) {
      const y = bh * fy; back.fillStyle(0x1a1f24); back.fillRect(-40, y, bw, 8);
      for (let x = 30; x < bw; x += 110) { back.fillStyle(0xffb050, 0.45); back.fillRect(x, y + 2, 3, 3); }
    }
    // ceiling crane rails
    const top = this.add.graphics().setDepth(-6);
    for (const y of [36, 70]) { top.fillStyle(0x262c33); top.fillRect(-10, y, worldW + 20, 10); }
    // per bay: a lamp, a soft cone straight down, a glow behind the mech and a pool of light on the floor
    const glow = this.add.graphics().setDepth(-7);
    for (const bx of this.bayX) {
      const lampY = Math.max(140, F - mechH - 120), cw = 60 * this.S;
      top.lineStyle(2, 0x262c33); top.lineBetween(bx, 80, bx, lampY - 12);
      top.fillStyle(0x3a434d); top.fillTriangle(bx - 18, lampY, bx + 18, lampY, bx, lampY - 14);
      top.fillStyle(0xfff2c0); top.fillRect(bx - 12, lampY - 1, 24, 3);
      glow.fillStyle(0xfff2c0, 0.035); glow.fillTriangle(bx - 14, lampY, bx + 14, lampY, bx - cw, F); glow.fillTriangle(bx + 14, lampY, bx + cw, F, bx - cw, F);
      for (let k = 14; k >= 1; k--) { glow.fillStyle(0x5a7890, 0.016); glow.fillEllipse(bx, F - mechH * 0.5, cw * 1.6 * k / 14 + 40, mechH * 1.2 * k / 14 + 40); }
    }
    // floor, a lit pad under each mech with hazard stripes and a painted bay number
    const floor = this.add.graphics().setDepth(-4);
    const apron = -ground(0,-6,this.S).y;
    floor.fillStyle(0x1d2126); floor.fillRect(-10, F - apron, worldW + 20, HH - F + apron + 14);
    floor.lineStyle(1, 0x262b31); for (let y = F + 14; y < HH; y += 22) floor.lineBetween(-10, y, worldW + 10, y);
    this.bayX.forEach((bx, i) => {
      drawPad(floor,bx,F,this.S,this.bayW);
      this.add.text(bx, F + ground(0,3.25,this.S).y + 4, `BAY 0${i + 1}`,
        { fontFamily: '"Chakra Petch", sans-serif', fontSize:'13px', color:'#889296',fontStyle:'700' })
        .setDepth(-3.5).setOrigin(.5,0);
    });
    // gantry towers between the bays, behind the mechs, with a short catwalk at knee and shoulder height
    const gan = this.add.graphics().setDepth(-3);
    for (let k = 0; k <= 3; k++) {
      const gx = k * this.bayW, topY = F - mechH - 40;
      if ((k === 0 || k === 3) && !tall) continue; // the foreground pillars frame the outer edges
      gan.lineStyle(2, 0x2c333b); gan.lineBetween(gx - 5, F, gx - 5, topY); gan.lineBetween(gx + 5, F, gx + 5, topY);
      gan.lineStyle(1, 0x2c333b); for (let y = F; y > topY; y -= 16) { gan.lineBetween(gx - 5, y, gx + 5, y - 16); gan.lineBetween(gx + 5, y, gx - 5, y - 16); }
      for (const fy of [0.3, 0.8]) {
        const y = F - mechH * fy, x0 = gx - 22, x1 = gx + 22;
        gan.fillStyle(0x323a42); gan.fillRect(x0, y, x1 - x0, 3);
        gan.lineStyle(1, 0x3a434d); gan.lineBetween(x0, y - 8, x1, y - 8);
        this.crew.push({ x: gx, y, a: x0 + 3, b: x1 - 3, v: 5 + Math.random() * 6, c: 0xffb050, weld: 0 });
      }
    }
    this.hunter = undefined; this.kestrel = undefined; this.bastion = undefined;
    // the squad, huge; wrecked mechs slump dark in their bay
    campaign().roster.forEach(m => {
      const i = BAY_ORDER.indexOf(m.chassis);
      const d = [3, 2, 1][i], wr = wrecked(m);
      // Leave headroom for Bastion's launcher on short screens and fit the
      // full weapon span on narrow ones. Keep the same scale through Refit.
      const k = m.chassis === 'Bastion' ? Math.min(this.S * 0.95, this.bayW / bayFrame) : this.S;
      // Leave room for guns projecting past the left shoulder.
      const bx = this.bayX[i] + [3, 1, 7][i] * k;
      for (let r=10; r>0; r--) floor.fillStyle(0x080e12,.062).fillEllipse(bx,F,(32+3.4*r)*k,(6+1.2*r)*k);
      const low = this.add.image(bx, F, `legs_player_${d}`).setOrigin(SPR_CX / SPR, SPR_CY / SPR).setScale(k * (m.chassis === 'Kestrel' ? 0.85 : 1)).setDepth(-1);
      const high = this.add.image(bx, F, `torso_player_${d}`).setOrigin(SPR_CX / SPR, SPR_CY / SPR).setScale(low.scale).setDepth(-0.5);
      if (m.chassis === 'Warden') this.hunter = new Hunter(this, low, high, true);
      if (m.chassis === 'Kestrel') this.kestrel = new Hunter(this, low, high, true, 'kestrel/k02');
      if (m.chassis === 'Bastion') this.bastion = new Hunter(this, low, high, true, 'bastion/h1-07a');
      if (wr) { low.setTint(0x4a4644); high.setTint(0x3a3634).setAngle(8); }
      else if (damage(m) > 0) high.setTint(0xd8c8b8);
    });
    // floor crew, kept to the strip in front of the pads
    const walkway = ground(0,3.25,this.S).y + 12;
    for (let k = 0; k < 8; k++) this.crew.push({ x: Math.random() * worldW, y: F + walkway + Math.random() * 14, a: 10, b: worldW - 10, v: (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 10), c: [0xffb050, 0xd0d8e0, 0xff7a4a][k % 3], weld: 0 });
    // foreground pillars, fixed to the screen's sides and nearer than the scene
    const fg = this.add.graphics().setScrollFactor(0, 1.2).setDepth(10);
    for (const x of [-10, W - 18]) { fg.fillStyle(0x090b0d, 0.95); fg.fillRect(x, 0, 28, HH * 1.3); fg.fillStyle(0xc89a3c, 0.45); for (let y = 40; y < HH * 1.3; y += 160) fg.fillRect(x + 4, y, 20, 5); }
    this.live = this.add.graphics().setDepth(5);
    const c = this.cameras.main;
    c.setScroll(tall ? this.scrollFor(this.page) : 0, this.HH - H);
  }

  private warmAt = 0;
  update(_t: number, dms: number) {
    if (this.garageTab !== 'bay') return;
    const start = frames.begin();
    if (!this.live) return;
    const dt = dms / 1000, g = this.live; g.clear();
    campaign().roster.forEach((m,i) => {
      const model = this.modelFor(m.chassis);
      if (model && (!this.tall || this.page === i || (this.drag && !model.modelReady))) {
        model.hangar(dt, m.armor, previewSlots(m,this.refit));
        if (i === this.page && model.modelReady) bayReady();
      }
    });
    // Prepare one adjacent pose at a time, after the selected mech is visible.
    if (this.tall && !this.drag && !this.open && !this.refit && _t >= this.warmAt &&
        this.modelFor(campaign().roster[this.page].chassis)?.modelReady) {
      this.warmAt = _t + 350;
      const next = campaign().roster.find((m,i) => i !== this.page && !this.modelFor(m.chassis)?.modelReady);
      if (next) this.modelFor(next.chassis)?.hangar(0,next.armor,previewSlots(next,undefined));
    }
    frames.drawDone(start);
    // crane trolley runs the rail, carrying a part on a long cable
    const cr = this.crane; cr.x += cr.v * dt; if (cr.x < 40 || cr.x > this.bayW * 3 - 40) cr.v *= -1;
    const hookY = this.floorY - MH * this.S - 70;
    g.fillStyle(0x4a545f); g.fillRect(cr.x - 18, 46, 36, 18); g.fillStyle(0xd0a040); g.fillRect(cr.x - 18, 46, 36, 4);
    g.lineStyle(1, 0x8a939c); g.lineBetween(cr.x - 3, 64, cr.x - 3, hookY); g.lineBetween(cr.x + 3, 64, cr.x + 3, hookY);
    g.fillStyle(0x5a646e); g.fillRect(cr.x - 16, hookY, 32, 20); g.fillStyle(0x3a434d); g.fillRect(cr.x - 16, hookY + 16, 32, 4);
    // tiny crew: walking, and some stopping to weld (sparks)
    for (const c of this.crew) {
      if (c.weld > 0) { c.weld -= dt; if (Math.random() < 0.2) this.spark(c.x + 4, c.y - 5); }
      else { c.x += c.v * dt; if (c.x < c.a || c.x > c.b) { c.v *= -1; c.x = Phaser.Math.Clamp(c.x, c.a, c.b); if (Math.random() < 0.4) c.weld = 1.5 + Math.random() * 3; } }
      const bob = c.weld > 0 ? 0 : Math.abs(Math.sin(c.x * 0.6)) * 0.8;
      g.fillStyle(0x1a1d22); g.fillRect(c.x - 1.5, c.y - 3.5, 1.4, 3.5); g.fillRect(c.x + 0.2, c.y - 3.5, 1.4, 3.5);
      g.fillStyle(c.c); g.fillRect(c.x - 2, c.y - 8 - bob, 4, 4.5);
      g.fillStyle(0xe8c9a0); g.fillRect(c.x - 1.2, c.y - 10.5 - bob, 2.4, 2.4);
    }
    // occasional welding flare on a mech
    if ((this.sparkT -= dt) <= 0) { this.sparkT = 0.25 + Math.random() * 0.5; const i = Math.floor(Math.random() * 3); this.spark(this.bayX[i] + (Math.random() - 0.5) * 30 * this.S, this.floorY - (0.2 + Math.random() * 0.6) * MH * this.S); }
    if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) this.hud?.querySelector('.msg')?.remove(); }
  }
  spark(x: number, y: number) {
    const s = this.add.image(x, y, 'spark').setTint(0xffe8a0).setScale(0.35).setDepth(6).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: s, x: x + (Math.random() - 0.5) * 14, y: y + 6 + Math.random() * 10, alpha: 0, duration: 300 + Math.random() * 200, onComplete: () => s.destroy() });
  }
  flash(m: string) { this.msg = m; this.msgT = 4; this.renderHud(); }

  // ---------- menus (HTML) ----------
  makeHud() {
    if (!document.getElementById('hud-css')) {
      const st = document.createElement('style'); st.id = 'hud-css';
      st.textContent = `
#hud{position:fixed;left:0;top:0;transform-origin:0 0;pointer-events:none;font:600 14px/1.35 "Chakra Petch",system-ui,sans-serif;color:#eef1f4;z-index:3}
#hud *{box-sizing:border-box}
#hud .bar,#hud .bay,#hud .dock,#hud .scrim,#hud .sheet,#hud .msg{pointer-events:auto}
#hud .bar{position:absolute;top:calc(8px + env(safe-area-inset-top));left:calc(12px + env(safe-area-inset-left));right:calc(12px + env(safe-area-inset-right));display:flex;gap:8px;align-items:center}
#hud .res{display:flex;align-items:center;gap:12px;background:rgba(13,16,19,.88);border:1px solid #333b44;border-radius:10px;padding:0 12px;height:40px;white-space:nowrap}
#hud .res .ttl{font-size:12px;letter-spacing:.08em;color:#b6bfc8;text-transform:uppercase}
#hud .res .sep{width:1px;align-self:stretch;margin:9px 0;background:#333b44}
#hud .res b{font-size:16px}#hud .res small{font-size:12px;color:#b6bfc8;margin-left:3px}
#hud .cr{color:#8fe388}#hud .sv{color:#ffd07a}
#hud button{font:inherit;color:#eef1f4;background:#252b32;border:1px solid #46505a;border-radius:9px;min-height:40px;padding:0 14px;cursor:pointer}
#hud button:disabled{opacity:.4;cursor:default}
#hud button.go{background:#ff5a36;border-color:#ff7a5a;color:#170904;font-size:16px;font-weight:700;padding:0 26px;letter-spacing:.04em}
#hud button.sm{min-height:34px;padding:0 10px;font-size:13px}
#hud button.fix{background:#2b2618;border-color:#7a6430;color:#ffd07a}
#hud .grow{flex:1}
#hud .seg{display:flex;gap:6px}#hud .seg button{flex:1;max-width:160px}#hud .seg button.on{border-color:#7fdcff;color:#7fdcff}
#hud button.icon{width:40px;padding:0;font-size:18px}
#hud .bay{position:absolute;bottom:calc(8px + var(--control-bottom));width:calc(33.3% - 14px);max-width:270px;transform:translateX(-50%);background:rgba(13,16,19,.92);border:1px solid #333b44;border-radius:12px;padding:9px 12px 10px;display:flex;flex-direction:column;gap:7px;cursor:pointer}
#hud .bay:hover{border-color:#5a6570}
#hud .bay .t{display:flex;align-items:baseline;gap:8px}
#hud .bay .t b{font-size:17px}
#hud .chip{margin-left:auto;font-size:12px;padding:2px 8px;border-radius:20px;background:#1b2a1d;color:#8fe388;white-space:nowrap}
#hud .chip.warn{background:#2e2713;color:#ffc24a}#hud .chip.bad{background:#341a14;color:#ff7a5a}
#hud .meter{height:6px;background:#06080a;border-radius:3px;overflow:hidden}#hud .meter i{display:block;height:100%;background:#8fe388}
#hud .row{display:flex;gap:6px;align-items:center;min-height:34px}
#hud .dim{color:#b6bfc8;font-size:13px}#hud .bad{color:#ff7a5a}#hud .ok{color:#8fe388}
#hud .tag{display:inline-block;padding:1px 6px;border-radius:4px;font-size:12px;color:#0b0d0f;font-weight:700}
#hud .tB{background:#ffd07a}#hud .tE{background:#7fdcff}#hud .tM{background:#ff7ab8}
#hud .open{margin-left:auto;color:#b6bfc8;font-size:13px;white-space:nowrap}
#hud .dock{position:absolute;left:0;right:0;bottom:0;padding:0 calc(12px + env(safe-area-inset-right)) calc(10px + var(--control-bottom)) calc(12px + env(safe-area-inset-left));display:flex;flex-direction:column;gap:8px}
#hud .dock .bay{position:static;transform:none;width:auto;max-width:none}
#hud .tabs{display:flex;gap:6px}
#hud .tabs button{flex:1;min-height:36px;font-size:13px;background:rgba(13,16,19,.85);border-color:#333b44;display:flex;align-items:center;justify-content:center;gap:6px}
#hud .tabs button.on{border-color:#7fdcff;color:#7fdcff}
#hud .dot{width:7px;height:7px;border-radius:50%;background:#8fe388}#hud .dot.warn{background:#ffc24a}#hud .dot.bad{background:#ff5a36}
#hud .dock .acts{display:flex;gap:8px}#hud .dock .acts .go{flex:1;min-height:48px}
#hud .scrim{position:absolute;inset:0;background:rgba(4,6,8,.62)}
#hud .sheet{position:absolute;left:50%;top:calc(8px + env(safe-area-inset-top));bottom:calc(8px + var(--control-bottom));transform:translateX(-50%);width:min(820px,calc(100% - 24px));background:#11151a;border:1px solid #3a424b;border-radius:14px;overflow-y:auto;padding:0 18px 18px}
#hud .hd{position:sticky;top:0;z-index:1;background:#11151a;display:flex;align-items:center;gap:12px;padding:12px 0 10px;border-bottom:1px solid #262d34;margin-bottom:6px}
#hud .hd h2{margin:0;font-size:22px;line-height:1.1}
#hud .cols{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:22px}
#hud h3{margin:14px 0 8px;font-size:12px;color:#b6bfc8;letter-spacing:.1em;text-transform:uppercase}
#hud .line{display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid #1f252b}
#hud .line .meter{flex:1}
#hud .slot{border:1px solid #333b44;border-radius:10px;padding:9px 12px;margin-bottom:8px;cursor:pointer;background:#171c21}
#hud .slot:hover{border-color:#5a6570}#hud .slot.sel{border-color:#7fdcff}
#hud .slot .nm{font-size:16px}
#hud .opts{margin:-4px 0 10px;border:1px solid #2a3239;border-radius:10px;padding:4px;background:#0d1013}
#hud .opt{display:flex;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:7px;cursor:pointer}
#hud .opt:hover{background:#1f252b}#hud .opt.cur{background:#183224}#hud .opt.no{opacity:.45;cursor:default}
#hud .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
#hud .stat{background:#171c21;border-radius:10px;padding:7px 10px}#hud .stat b{display:block;font-size:18px}
#hud .rcard{display:flex;gap:12px;align-items:center;padding:10px 12px;margin-bottom:8px;background:#171c21;border:1px solid #2a3239;border-radius:10px}
#hud .msg{z-index:5;position:absolute;top:calc(58px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:rgba(13,16,19,.96);border:1px solid #8fe388;border-radius:10px;padding:9px 16px;max-width:90%;text-align:center}
  #hud.narrow .sheet{left:0;right:0;top:0;bottom:0;transform:none;width:auto;border-radius:0;border:0;padding:0 calc(14px + env(safe-area-inset-right)) 24px calc(14px + env(safe-area-inset-left))}
  #hud.narrow .hd{padding-top:calc(12px + env(safe-area-inset-top))}
  #hud.narrow .cols{grid-template-columns:1fr;gap:0}
  #hud.narrow .res{flex:1;justify-content:space-between}
#hud.short .bay{padding:7px 10px 8px;gap:5px}#hud.short .bay .t b{font-size:16px}
`;
      document.head.appendChild(st);
    }
    this.hud = document.createElement('div'); this.hud.id = 'hud';
    // Portrait sheets use CSS pixels for touch targets.
    const scale = this.tall ? 1 : UIS;
    Object.assign(this.hud.style, { width: `${this.W * UIS / scale}px`, height: `${this.H * UIS / scale}px`, transform: scale === 1 ? "none" : `scale(${scale})` });
    this.hud.classList.add('s3-garage');
    this.hud.classList.toggle('s3-wide',this.wide);
    this.hud.classList.toggle('portrait', this.tall); this.hud.classList.toggle('narrow', this.tall || this.W < 640); this.hud.classList.toggle('short', this.H < 420);
    document.body.appendChild(this.hud);
    this.hud.addEventListener('click', e => this.onClick(e));
    // Keep gestures on menus from reaching the hangar behind them.
    for (const ev of ['pointerdown', 'touchstart', 'wheel']) this.hud.addEventListener(ev, e => { if ((e.target as HTMLElement).closest('.sheet,.scrim,.bay,.bar,.dock,.garage-tabs,.build-notice')) e.stopPropagation(); }, { passive: true });
    this.renderHud(true);
    // On narrow phones the fallback font can wrap the nameplate. Settle the
    // deck when the fonts load so the first sideways swipe won't shift it.
    const hud = this.hud;
    if (document.fonts.status === 'loading') document.fonts.ready.then(() => {
      if (hud.isConnected) this.alignPad();
    });
  }

  private inspectMount(i:number,slot:number,trigger?:HTMLButtonElement) {
    inspectSlot(this.hud,i,slot,this.refit,trigger).catch(()=>this.flash('Weapon details unavailable. Tap to retry.'));
  }

  // The same camera follows the selected pad into Refit. Size the shot from
  // the actual space above the tray, or to its left in landscape.
  private alignPad(immediate=false) {
    const dock=this.hud.querySelector<HTMLElement>('.dock');
    if(!dock) return;
    // Use the catalog's short label only when the full name won't fit.
    for(const name of dock.querySelectorAll<HTMLElement>('.bay-loadout b[data-short]')) {
      if(name.scrollWidth>name.clientWidth) name.textContent=name.dataset.short!;
    }
    const c=this.cameras.main, base=this.HH-this.H, scale=this.tall?UIS:1;

    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const move=(scrollX:number,scrollY:number,zoom:number)=>{
      this.tweens.killTweensOf(c);
      if(immediate || reduced) c.setScroll(scrollX,scrollY).setZoom(zoom);
      else this.tweens.add({targets:c,scrollX,scrollY,zoom,duration:340,ease:'Sine.easeInOut'});
    };
    if(this.refit) {
      if(this.focusedBay) return; // previews and loadout changes must not restart the shot
      this.focusedBay=true;
      const width=this.tall?this.W:dock.offsetLeft;
      const height=this.tall?dock.offsetTop/scale:this.H;
      const inset=parseFloat(getComputedStyle(this.hud).getPropertyValue('--safe-top'))||0;
      const top=(inset+16)/UIS;
      const room=height-top-10/UIS;
      // Allow for the shoulder rack, light aerials and the Bastion’s raised launcher.
      const bay=BAY_ORDER.indexOf(campaign().roster[this.refit.i].chassis);
      const head=[91,78,103][bay]*this.S;
      const deck=ground(0,3.25,this.S).y+17;
      const zoom=Math.min(this.tall?1.18:2.25,room/(head+deck),width/([78,72,94][bay]*this.S));
      const foot=top+(room+(head-deck)*zoom)/2;
      move(this.bayX[bay]-width/(2*zoom),this.floorY-foot/zoom,DPR*zoom);
      return;
    }
    const clearance=ground(0,3.25,this.S).y + 12/scale;
    const preferred=this.tall ? (this.H*UIS<=675 ? 23 : 34)/UIS : 0;
    const lift=Math.max(preferred,this.floorY-base+clearance-dock.offsetTop/scale);
    // Match Phaser's pixel rounding on both direct entry and the return from Refit.
    const scrollY=c.roundPixels ? Math.floor(base+lift) : base+lift;
    if(this.focusedBay) {
      move(this.tall?this.scrollFor(this.page):0,scrollY,DPR);
      this.focusedBay=false;
    } else c.scrollY=scrollY;
  }

  private launchSimulator() {
    this.open=null;
    this.refit=undefined;
    this.garageTab='bay';
    coverGame(this.game,false);
    missionStore.set('sandbox');
    // Wait for the range to exist before constructing the combat HUD, including on cold launches.
    const world=this.scene.get('world');
    world.events.once(Phaser.Scenes.Events.CREATE,()=>world.scene.launch('ui'));
    this.scene.start('world');
  }
  onClick(e: Event) {
    const el = (e.target as HTMLElement).closest('[data-a]') as HTMLElement | null; if (!el || (el as HTMLButtonElement).disabled) return;
    const a = el.dataset.a!, v = el.dataset.v ?? '', c = campaign();
    if (a === 'feedback') return feedback(this.game);
    if (a === 'update') { updates.activate(); return; }
    if (a === 'later') { updates.later(); return; }
    if(import.meta.env.MODE==='review' && this.recoveryReview() && a==='replay-crossing'){
      location.assign('?training=crossing');return;
    }
    if (a === 'bay' || a === 'missions' || a === 'research') {
      this.showReady=false;
      this.refit=undefined;
      this.garageTab = a;
      this.open = null;
      this.msgT = 0;
      this.renderHud();
      return;
    }
    if (a==='inspect-slot') {
      this.inspectMount(this.refit?.i??this.page,+v,el as HTMLButtonElement);
      return;
    }
    if (a==='try-on' && this.refit?.choice===v) {
      this.inspectMount(this.refit.i,this.refit.slot,el as HTMLButtonElement);
      return;
    }
    if (a==='empty-slot') this.refit=selectSlot(this.page,+v);
    else if (a==='refit') this.refit=selectSlot(this.page);
    else if (a==='back-bay') this.refit=undefined;
    else if (a==='hardpoint' && this.refit) this.refit=selectSlot(this.refit.i,+v);
    else if (a==='try-on' && this.refit) chooseWeapon(this.refit,v);
    else if ((a==='equip'||a==='remove') && this.refit) applyRefit(this.refit,a);
    else if (a === 'open') this.open = { kind: 'mech', i: +v };
    else if (a === 'close') this.open = null;
    else if (a === 'page') { this.goPage(+v); return; }
    else if (a === 'performance') frames.toggle();
    else if (a === 'sfx') sfx.setEnabled(v === 'on');
    else if (a === 'music') music.setEnabled(v === 'on');
    else if (a === 'settings') { this.refit=undefined; this.open = { kind: 'settings' }; }
    else if (a === 'uisize') { try { localStorage.setItem('mech-ui-size', v); } catch { /* storage blocked */ } window.dispatchEvent(new Event('resize')); this.scene.restart(); return; }
    else if (a === 'beh') {
      // the behavior sheet edits this mech's roster entry; it is remembered for every mission after
      const m = c.roster[+v];
      openBehavior({
        mechs: [{ name: m.chassis, cls: CHASSIS[m.chassis].cls, beh: { ...(m.beh ?? defaultBehavior(m.chassis)) }, weapons: m.loadout.flatMap(id => id ? [{ ...ITEMS[id], off: false }] : []) }],
        onChange: b => { m.beh = { ...b }; saveCampaign(); }, onClose: () => this.renderHud(),
      });
      return;
    }
    else if (a === 'repair') {
      const [i,l]=v.split(':'),m=c.roster[+i],rescued=m.rescued;
      if(repair(m,(l||undefined) as Loc|undefined) && rescued && !m.rescued){
        this.open=null;Hangar.lastPage=+i;this.showReady=true;
      }
    }
    else if(a==='replay-crossing'){
      this.showReady=false;this.garageTab='bay';coverGame(this.game,false);
      missionStore.set('tut1');
      const world=this.scene.get('world');
      world.events.once(Phaser.Scenes.Events.CREATE,()=>world.scene.launch('ui'));
      this.scene.start('world');return;
    }
    else if (a === 'patch') { for (const m of c.roster) if (wrecked(m)) for (const l of LOCS) m.armor[l] = Math.max(m.armor[l], Math.round(maxArmor(m)[l] * PATCH_FRACTION)); saveCampaign(); this.scene.restart(); return; }
    else if (a === 'unlock-mechs') {
      const selected = c.roster[this.page];
      unlockMechs(...BAY_ORDER);
      Hangar.lastPage = c.roster.indexOf(selected);
      this.scene.restart();
      return;
    }
    else if (a === 'reset') {
      // Closing or rebuilding Settings discards the confirmation with this button.
      if (!el.dataset.confirm) {
        el.dataset.confirm = 'true';
        el.textContent = 'Tap again to erase all progress, training and settings';
        return;
      }
      try {
        resetTraining();
        resetRuns();
        selectExercise();
        // The audio setters also persist their values. Restore the live defaults
        // before removing the preference records along with the campaign.
        sfx.setEnabled(true);
        music.setEnabled(true);
        resetCampaign();
        milestone('reset');
      } catch {
        delete el.dataset.confirm;
        el.textContent = 'Could not finish reset. Check storage and try again.';
        return;
      }
      missionStore.linkedTraining = null;
      this.garageTab = 'bay';
      Hangar.lastPage = 0;
      this.showReady=false;
      this.open = null;
      this.refit = undefined;
      this.msgT = 0;
      window.dispatchEvent(new Event('resize'));
      this.scene.restart();
      return;
    }
    else if (a === 'training') {
      const { next } = missionAccess();
      const replay = this.hud.querySelector<HTMLSelectElement>('.training-replay select')?.value;
      const mission = next ?? TUT_LIST.find(t => t.id === replay);
      if (!mission || mission.id !== (replay ?? v)) { this.renderHud(); return; }
      this.garageTab='bay';
      coverGame(this.game,false);
      missionStore.set(mission.id);
      // Match direct links. The HUD reads the world's simulation in create().
      const world = this.scene.get('world');
      world.events.once(Phaser.Scenes.Events.CREATE, () => world.scene.launch('ui'));
      this.scene.start('world');
      return;
    }
    else if (a === 'sim-setup') { openRangePanel(()=>this.launchSimulator()); return; }
    else if (a === 'sandbox') { selectExercise(); this.launchSimulator(); return; }
    else if (a === 'deploy') {
      if (missionAccess().locked) { this.renderHud(); return; }
      this.garageTab='bay';
      coverGame(this.game,false);
      missionStore.set('dustline');
      this.scene.start('world'); this.scene.launch('ui'); return;
    }
    if (a === 'repair') this.scene.restart(); // re-tint repaired mechs
    else this.renderHud();
  }

  // armor state of a roster mech, for the plates, tabs and sheet header
  private showReady=import.meta.env.MODE==='review' && new URLSearchParams(location.search).get('training')==='crossing' &&
    new URLSearchParams(location.search).get('beat')==='48';
  private recoveryReview(){
    const q=new URLSearchParams(location.search);
    return q.get('training')==='crossing' && ['47','48'].includes(q.get('beat')??'');
  }
  private rescueNotice(m:RosterMech){
    const {title,body,action}=line(m.rescued?47:48),charge=repairCharge(m);
    return `<div class="rescue-note"><b>${title}${import.meta.env.MODE==='review' && this.recoveryReview()?' · Preview':''}</b><p>${body}</p>
      ${m.rescued?'<p>Depot supplies cover '+(repairCost(m)-charge)+' cr.</p>':''}
      <button class="go" data-a="${m.rescued?'repair':'replay-crossing'}" data-v="${this.page}">${action}${m.rescued?' · '+charge+' cr':''}</button></div>`;
  }
  state(m: RosterMech) {
    const mx = maxArmor(m), tot = LOCS.reduce((a, l) => a + mx[l], 0), cur = LOCS.reduce((a, l) => a + m.armor[l], 0), f = cur / tot;
    const cls = wrecked(m) ? 'bad' : repairCost(m) ? 'warn' : '';
    const label = wrecked(m) ? 'Wrecked' : repairCost(m) ? `${Math.round(f * 100)}% armor` : 'Ready';
    return { f, cls, label, bar: wrecked(m) ? '#ff5a36' : f > 0.6 ? '#8fe388' : '#ffc24a' };
  }

  renderHud(initial=false) {
    if (!this.hud) return;
    music.setPanelOpen(this.open !== null || !!this.refit || this.garageTab !== 'bay');
    const c = campaign(), anyReady = c.roster.some(m => !wrecked(m) && !m.rescued);
    const broke = !anyReady && c.roster.every(m => repairCharge(m) > c.credits);
    const go = broke ? '<button class="go" data-a="patch">Emergency patch-up</button>' : `<button class="go" data-a="deploy" ${anyReady ? '' : 'disabled'}>${this.tall?'Deploy squad':'Deploy'}</button>`;
    const tab = this.garageTab;
    if (this.open?.kind!=='settings') milestone(this.open?'repair':this.refit?'refit':tab);
    let content = '';
    if (tab === 'research') content = labSheet();
    else if (tab === 'missions') content = missionSheet(go);
    else if (this.refit) content=refitDock(this.refit);
    else if (!this.open) {
      const m=c.roster[this.page], st=this.state(m), cost=repairCharge(m);
      const tabs = BAY_ORDER.map(name => {
        const i = c.roster.findIndex(m => m.chassis === name);
        if (i < 0) {
          const hint = name === 'Bastion' ? 'Complete First Contact to unlock Bastion' : 'Complete Pinned at the Crossing to unlock Warden';
          return `<button disabled aria-label="${hint}" title="${hint}">${glyph('lock')}${name}</button>`;
        }
        return `<button class="${i===this.page?'on':''}" aria-pressed="${i===this.page}" data-a="page" data-v="${i}"><span class="dot ${this.state(c.roster[i]).cls}"></span>${name}</button>`;
      }).join('');
      content = `<section class="dock s3-bay" aria-label="Mech Bay">
        <div class="tabs">${tabs}</div>
        <div class="identity"><b>${m.chassis}</b><span>${CHASSIS[m.chassis].cls}${m.chassis==='Warden'?' · P1 Ranger':''}</span>
          <strong class="${st.cls}">${Math.round(100*st.f)}% armor</strong></div>
        <div class="meter"><i style="width:${100*st.f}%;background:${st.bar}"></i></div>
        ${m.rescued || (m.chassis==='Warden' && this.showReady) ? this.rescueNotice(m) : loadoutStrip(m)}
        <div class="bay-actions">
          <button data-a="refit">${glyph('refit')}Refit</button>
          <button data-a="open" data-v="${this.page}">${glyph('repair')}Repair${cost?`<small>${cost} cr</small>`:''}</button>
        </div>
      </section>`;
    }
    const message = this.msgT>0 ? `<div class="msg" role="status">${this.msg}</div>` : '';
    const overlay = this.open ? `<div class="scrim" data-a="close"></div>${this.sheet()}` : '';
    const notice = !this.open && !this.refit && tab==='bay' ? '<aside aria-live="polite"></aside>' : '';
    const entering=!initial && !!this.refit && !this.focusedBay;
    const leaving=!this.refit && this.focusedBay;
    this.hud.innerHTML = (this.refit?'':garageChrome(tab)) + content + message + overlay + notice;
    if(this.open) {
      this.hud.querySelector('.garage-tabs')?.remove();
      this.hud.querySelector('.garage-bar')?.setAttribute('inert','');
      this.hud.querySelector('.garage-page')?.setAttribute('inert','');
    }
    if(this.refit) bindArsenal(this.hud,this.refit);
    if(entering || leaving) {
      this.hud.querySelector('.dock')?.classList.add('arriving');
      this.hud.querySelector<HTMLElement>(entering?'.mounts [aria-pressed=true]':'[data-a=refit]')?.focus({preventScroll:true});
    }
    this.renderUpdate();
    coverGame(this.game,(tab!=='bay' && !this.open) || !!document.querySelector('dialog.s3[open]'));
    if (tab === 'missions' && ['tut0','tut1'].includes(missionAccess().next?.id??'')) warmDesert();
    if (tab==='bay') {
      drawChoices(this.hud);
      this.alignPad(initial);
    }
    if (!this.open && !this.refit && tab==='research') renderLab(this.hud, (action,design) => {
      if (!this.hud?.isConnected || this.garageTab !== 'research') return;
      this.garageTab = action === 'refresh' ? 'research' : action;
      if (action === 'bay') {
        this.refit=visitDesign(design,this.page);
        this.goPage(this.refit?.i ?? this.page);
        return;
      }
      this.renderHud();
    });
  }

  // Only the hangar offers to refresh. Leave active missions and other sheets alone.
  private renderUpdate() {
    const slot = this.hud.querySelector('aside');
    if (!slot) return;
    const action = `<button class="build-action" data-a="update" ${updates.checking ? 'disabled' : ''}>${updates.action}</button>`;
    if (this.open?.kind === 'settings') {
      slot.innerHTML = `<div class="build-row"><div><b>${buildLabel}</b>${updates.enabled ? `<div class="dim">${updates.status}</div>` : ''}</div>${updates.enabled ? action : ''}</div>`;
    } else {
      slot.innerHTML = updates.prompt && this.msgT <= 0 ? `<div class="build-notice build-row"><div><b>Update available</b><div class="dim">Build ${updates.available}</div></div><button data-a="later">Later</button>${action}</div>` : '';
    }
  }

  sheet() {
    const c = campaign(), o = this.open!;
    const parent = garageLabels[this.garageTab];
    const back = `<button class="garage-back" data-a="close" aria-label="Back to ${parent}">${glyph('down')}Back to ${parent}</button>`;
    const returnBar = (action='')=>`<footer class="sheet-return">${action}${back}</footer>`;
    if (o.kind === 'settings') {
      const allOwned = c.roster.length === BAY_ORDER.length;
      const cur = uiSizePref(), names = ['Small', 'Standard', 'Large'];
      const sizes = UI_SIZES.map((v, k) => `<button class="${Math.abs(v - cur) < 0.01 ? 'on' : ''}" data-a="uisize" data-v="${v}">${names[k]}</button>`).join('');
      return `<div class="sheet"><div class="hd"><h2>Settings</h2></div>
        <aside aria-live="polite"></aside>
        <button class="sm" style="width:100%;min-height:46px;color:#ffcf77" data-a="feedback">Submit feedback</button>
        <h3>Sound effects</h3><div class="seg">${['On','Off'].map((label,i) => `<button class="${sfx.enabled === (i === 0) ? 'on' : ''}" aria-pressed="${sfx.enabled === (i === 0)}" data-a="sfx" data-v="${label.toLowerCase()}">${label}</button>`).join('')}</div>
        <h3>Music</h3><div class="seg">${['On','Off'].map((label,i) => `<button class="${music.enabled === (i === 0) ? 'on' : ''}" aria-pressed="${music.enabled === (i === 0)}" data-a="music" data-v="${label.toLowerCase()}">${label}</button>`).join('')}</div>
        <h3>Interface size</h3><div class="dim" style="margin-bottom:8px">Scales buttons, panels and text, and how much of the battlefield fits on screen. It already adapts to your screen; this nudges it.</div><div class="seg">${sizes}</div>
        <h3>Practice</h3><button class="sm" style="min-height:44px;color:#8defff;width:100%" data-a="sim-setup">Combat simulator</button>
        <h3>Debug</h3><button class="sm" data-a="performance" aria-pressed="${frames.enabled}">${frames.enabled?'Hide':'Show'} performance</button>
        <button class="sm" data-a="unlock-mechs" ${allOwned ? 'disabled' : ''}>${allOwned ? 'All mechs unlocked' : 'Unlock all mechs'}</button>
        <h3>Campaign</h3><button class="sm" data-a="reset">Start a new campaign</button>${returnBar()}</div>`;
    }
    const m = c.roster[o.i], ch = CHASSIS[m.chassis], hp = HARDPOINTS[m.chassis], mx = maxArmor(m), tons = loadoutTons(m), st = this.state(m), all = repairCost(m);
    const allAction=m.rescued ? `<button class="fix grow" data-a="repair" data-v="${o.i}">Repair Warden · ${repairCharge(m)} cr</button>` : all ? `<button class="fix grow" data-a="repair" data-v="${o.i}" ${all > c.credits ? 'disabled' : ''} aria-label="Repair all · ${all} credits">Repair all · ${all} cr</button>` : '<span class="ok">Fully repaired</span>';
    const armor = LOCS.map(l => {
      const f = m.armor[l] / mx[l], cost = repairCharge(m, l);
      return `<div class="line"><span style="width:84px">${LOC_NAME[l]}</span><div class="meter"><i style="width:${f * 100}%;background:${f <= 0 ? '#ff5a36' : f > 0.6 ? '#8fe388' : '#ffc24a'}"></i></div><span class="dim" style="width:56px;text-align:right">${m.armor[l]}/${mx[l]}</span>
        ${f < 1 ? `<button class="sm fix" style="width:64px" data-a="repair" data-v="${o.i}:${l}" aria-label="Repair ${LOC_NAME[l]} for ${cost} credits" ${cost > c.credits ? 'disabled' : ''}>${glyph('repair')}${cost}</button>` : '<span class="ok" style="width:64px;text-align:center">OK</span>'}</div>`;
    }).join('');
    // live stats for the current fit
    const ws = m.loadout.map(id => id ? ITEMS[id] : null).filter(Boolean) as Item[];
    const dps = ws.reduce((a, i) => a + i.dmg * i.shots / i.cd, 0) * 10, heat = ws.reduce((a, i) => a + i.heat / i.cd, 0) * 10, share = coolShare(m.armor.t / mx.t), cool = Math.round(ch.sink * share * OVERHEAT.passive * 10);
    const rng = ws.length ? `${Math.min(...ws.map(i => i.range))}–${Math.max(...ws.map(i => i.range))}` : '-';
    return `<div class="sheet"><div class="hd"><h2>Repair ${m.chassis}</h2><span class="dim">${ch.cls} · speed ${ch.speed}</span><span class="chip ${st.cls}" style="margin-left:0">${st.label}</span></div>
      ${wrecked(m) ? '<div class="bad" style="margin:6px 0">Wrecked: repair the torso before this mech can deploy.</div>' : ''}
      <div class="cols service"><div>
        <h3>Loadout</h3>
        <div class="stats"><div class="stat"><span class="dim">Damage / 10s</span><b>${Math.round(dps)}</b></div><div class="stat"><span class="dim">Range</span><b>${rng}</b></div><div class="stat"><span class="dim">Heat / 10s</span><b class="${heat > cool ? 'bad' : ''}">${Math.round(heat)}<span class="dim"> / ${cool} cool</span></b></div></div>${share < 0.995 && !wrecked(m) ? `<div class="bad" style="margin:6px 0">Torso damage: cooling at ${Math.round(share * 100)}%. Repair the torso to restore it.</div>` : ''}
        <div class="line"><span>Tonnage</span><div class="meter"><i style="width:${Math.min(100, tons / hp.tons * 100)}%;background:${tons > hp.tons ? '#ff5a36' : '#7fdcff'}"></i></div><span class="dim">${tons} / ${hp.tons} tons</span></div>
      </div><div>
        <h3>Armor</h3>${armor}
        <div class="dim" style="margin-top:6px">${c.credits} credits available · ${m.rescued ? `Depot supplies cover ${all-repairCharge(m)} cr` : `${REPAIR_PER_POINT} per armor point`}</div>
        <h3>Behavior</h3>
        <div class="row"><span><b>${profileLabel(m.beh ?? defaultBehavior(m.chassis))}</b><br><span class="dim">${PRESETS.find(p => p.name === presetName(m.beh ?? defaultBehavior(m.chassis)))?.desc ?? 'Your own mix of settings'}</span></span><button class="sm" style="margin-left:auto" data-a="beh" data-v="${o.i}">Change</button></div>
      </div></div>
      ${returnBar(allAction)}
    </div>`;
  }
}
