// The hangar: a tall bay you swipe up and down through, with the squad standing huge over a tiny crew.
// Phaser draws the space; the menus (repair, refit, research, deploy) are an HTML layer on top, which suits lists and touch.
import { buildLabel, updates } from './updates';
import Phaser from 'phaser';
import { Hunter } from './hunter';
import { makeArt, SPR, SPR_CX, SPR_CY } from './art';
import { DPR, UIS, UI_SIZES, uiSizePref, saveStore, missionStore } from './world';
import { CHASSIS, LOCS, coolShare, OVERHEAT, type Loc } from './sim';
import { ITEMS, HARDPOINTS, LOC_NAME, fits, rangeText, type Item } from './items';
import {
  campaign, saveCampaign, resetCampaign, serviceArms, PATCH_FRACTION, repair, REPAIR_PER_POINT, repairCost, research, unlocked, wrecked, maxArmor, loadoutTons, damage, type RosterMech,
} from './campaign';
import { defaultBehavior, presetName, profileLabel, PRESETS } from './behavior';
import { openBehavior, closeBehavior } from './behaviorPanel';
import { music } from './music';
import { sfx } from './sound';
import { showTrainingList } from './tutorials';

interface Crew { x: number; y: number; a: number; b: number; v: number; c: number; weld: number }
const MH = 92; // a mech sprite's drawn height at scale 1 (Bastion's, the tallest)
const TYPE_NAME = { B: 'Ballistic', E: 'Energy', M: 'Missile' } as const;
const SIZE_NAME = ['', 'S', 'M', 'L'];

export class Hangar extends Phaser.Scene {
  private hunter?: Hunter;
  private kestrel?: Hunter;
  private bastion?: Hunter;
  static lastPage = 0;
  W = 0; H = 0; HH = 0; floorY = 0; S = 4; bayX: number[] = []; bayW = 100; tall = false; page = 0;
  live!: Phaser.GameObjects.Graphics; crew: Crew[] = []; crane = { x: 100, v: 26, carry: 0 };
  hud!: HTMLDivElement; open: { kind: 'mech'; i: number; slot: number } | { kind: 'research' } | { kind: 'settings' } | null = null;
  drag: { x: number; y: number; sx: number; sy: number; moved: boolean; axis: '' | 'x' | 'y' } | null = null; sparkT = 0; confirmReset = false; msg = ''; msgT = 0;
  constructor() { super('hangar'); }

  create() {
    // Let the desert assets and tutorial load before the HUD reads the
    // opening hint. A direct visit can start with an empty texture cache.
    if (missionStore.linkedTraining) {
      const world = this.scene.get('world');
      world.events.once(Phaser.Scenes.Events.CREATE, () => world.scene.launch('ui'));
      this.scene.start('world');
      return;
    }
    // a mission interrupted mid-fight picks straight back up
    if (saveStore.get()) { this.scene.start('world'); this.scene.launch('ui'); return; }
    music.start(this.sound, 'hangar');
    const patched = serviceArms();
    makeArt(this);
    this.W = this.scale.width / DPR; this.H = this.scale.height / DPR;
    this.tall = this.H > this.W; this.page = Math.min(Hangar.lastPage, 2);
    this.cameras.main.setZoom(DPR).setOrigin(0, 0).setBackgroundColor('#0d1013');
    this.build();
    // drag: vertical scrolls the hangar's height; in portrait a sideways swipe pages between bays
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { const c = this.cameras.main; this.drag = { x: p.x, y: p.y, sx: c.scrollX, sy: c.scrollY, moved: false, axis: '' }; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const d = this.drag; if (!d || !p.isDown) return;
      const dx = (p.x - d.x) / DPR, dy = (p.y - d.y) / DPR, c = this.cameras.main;
      if (!d.axis && Math.hypot(dx, dy) > 8) { d.moved = true; d.axis = this.tall && Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; }
      if (d.axis === 'y') c.scrollY = Phaser.Math.Clamp(d.sy - dy, 0, this.HH - this.H);
      if (d.axis === 'x') c.scrollX = Phaser.Math.Clamp(d.sx - dx, -40, this.W * 2 + 40);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const d = this.drag; this.drag = null;
      if (!d) return;
      if (d.axis === 'x') { const dx = (p.x - d.x) / DPR; this.goPage(Math.abs(dx) > 50 ? this.page - Math.sign(dx) : this.page); return; }
      if (d.moved) return;
      // tap a mech to open its bay
      const x = p.x / DPR + this.cameras.main.scrollX, y = p.y / DPR + this.cameras.main.scrollY;
      const i = this.bayX.findIndex(bx => Math.abs(x - bx) < this.bayW / 2 && y < this.floorY + 20 && y > this.floorY - MH * this.S - 20);
      if (i >= 0) { this.open = { kind: 'mech', i, slot: -1 }; this.renderHud(); }
    });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => { const c = this.cameras.main; c.scrollY = Phaser.Math.Clamp(c.scrollY + dy * 0.5, 0, this.HH - this.H); });
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => { this.scale.off('resize', this.onResize, this); this.hud?.remove(); closeBehavior(); });
    this.makeHud();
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
    if (patched) notices.push(`Arms patched to ${Math.round(PATCH_FRACTION * 100)}% at no charge.`);
    if (notices.length) this.flash(notices.join(' '));
  }
  onResize() { this.scene.restart(); }
  goPage(n: number) {
    this.page = Hangar.lastPage = Phaser.Math.Clamp(n, 0, 2);
    if (!this.tall) return;
    this.tweens.add({ targets: this.cameras.main, scrollX: this.page * this.W, duration: 260, ease: 'Cubic.easeOut' });
    this.renderHud();
  }

  // ---------- the space ----------
  build() {
    const W = this.W, H = this.H, tall = this.tall;
    // screen space the HTML takes: top bar, and the plates (plus tabs and Deploy in portrait) at the bottom
    const barH = tall ? 64 : 44, dockH = tall ? Math.min(H * .59, (H * UIS <= 675 ? 280 : 345) / UIS) : 112;
    this.bayW = tall ? W : W / 3;
    const worldW = this.bayW * 3;
    this.bayX = [0, 1, 2].map(i => this.bayW * (i + 0.5));
    // mechs as big as the space between the bar and the plates allows
    this.S = Phaser.Math.Clamp(Math.min(this.bayW * 0.8 / 75, (H - barH - dockH - 16) / MH), 1.2, tall ? 4.5 : 4);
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
    floor.fillStyle(0x1d2126); floor.fillRect(-10, F - 6, worldW + 20, HH - F + 20);
    floor.lineStyle(1, 0x262b31); for (let y = F + 14; y < HH; y += 22) floor.lineBetween(-10, y, worldW + 10, y);
    this.bayX.forEach((bx, i) => {
      const pw = Math.min(this.bayW - 24, 80 * this.S);
      floor.fillStyle(0xfff2c0, 0.07); floor.fillEllipse(bx, F + 4, pw * 1.3, 34);
      floor.fillStyle(0x2a3036); floor.fillRect(bx - pw / 2, F - 4, pw, 14);
      for (let x = bx - pw / 2; x < bx + pw / 2 - 8; x += 14) { floor.fillStyle(0xc89a3c); floor.fillTriangle(x, F + 10, x + 7, F + 10, x + 12, F + 4); }
      this.add.text(bx - pw / 2 + 2, F - 18, `BAY 0${i + 1}`, { fontFamily: '"Chakra Petch", sans-serif', fontSize: '11px', color: '#6b7680', fontStyle: '700' }).setDepth(-3.5).setOrigin(0, 1);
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
    campaign().roster.forEach((m, i) => {
      const bx = this.bayX[i], d = [3, 2, 1][i], k = this.S, wr = wrecked(m);
      this.add.image(bx, F + 6, 'shadow').setScale(k * 1.4, k * 0.9).setDepth(-2).setAlpha(0.6);
      const low = this.add.image(bx, F, `legs_player_${d}`).setOrigin(SPR_CX / SPR, SPR_CY / SPR).setScale(k * (m.chassis === 'Kestrel' ? 0.85 : m.chassis === 'Bastion' ? Math.min(1.1, this.bayW / (119 * k)) : 1)).setDepth(-1);
      const high = this.add.image(bx, F, `torso_player_${d}`).setOrigin(SPR_CX / SPR, SPR_CY / SPR).setScale(low.scale).setDepth(-0.5);
      if (m.chassis === 'Warden') this.hunter = new Hunter(this, low, high, true);
      if (m.chassis === 'Kestrel') this.kestrel = new Hunter(this, low, high, true, 'kestrel/k02');
      if (m.chassis === 'Bastion') this.bastion = new Hunter(this, low, high, true, 'bastion/h1-07a');
      if (wr) { low.setTint(0x4a4644); high.setTint(0x3a3634).setAngle(8); }
      else if (damage(m) > 0) high.setTint(0xd8c8b8);
    });
    // floor crew, kept to the strip in front of the pads
    for (let k = 0; k < 8; k++) this.crew.push({ x: Math.random() * worldW, y: F + 14 + Math.random() * 14, a: 10, b: worldW - 10, v: (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 10), c: [0xffb050, 0xd0d8e0, 0xff7a4a][k % 3], weld: 0 });
    // foreground pillars, fixed to the screen's sides and nearer than the scene
    const fg = this.add.graphics().setScrollFactor(0, 1.2).setDepth(10);
    for (const x of [-10, W - 18]) { fg.fillStyle(0x090b0d, 0.95); fg.fillRect(x, 0, 28, HH * 1.3); fg.fillStyle(0xc89a3c, 0.45); for (let y = 40; y < HH * 1.3; y += 160) fg.fillRect(x + 4, y, 20, 5); }
    this.live = this.add.graphics().setDepth(5);
    const c = this.cameras.main;
    c.setScroll(tall ? this.page * W : 0, this.HH - H);
  }

  update(_t: number, dms: number) {
    if (!this.live) return;
    const dt = dms / 1000, g = this.live; g.clear();
    if (this.hunter && (!this.tall || this.page === 0 || this.drag)) {
      const m = campaign().roster.find(m => m.chassis === 'Warden');
      if (m) this.hunter.hangar(dt, m.armor, m.loadout);
    }
    if (this.kestrel && (!this.tall || this.page === 1 || this.drag)) {
      const m = campaign().roster.find(m => m.chassis === 'Kestrel');
      if (m) this.kestrel.hangar(dt, m.armor, m.loadout);
    }
    if (this.bastion && (!this.tall || this.page === 2 || this.drag)) {
      const m = campaign().roster.find(m => m.chassis === 'Bastion');
      if (m) this.bastion.hangar(dt, m.armor, m.loadout);
    }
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
    if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) this.renderHud(); }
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
    this.hud.classList.toggle('portrait', this.tall); this.hud.classList.toggle('narrow', this.tall || this.W < 640); this.hud.classList.toggle('short', this.H < 420);
    document.body.appendChild(this.hud);
    this.hud.addEventListener('click', e => this.onClick(e));
    // keep swipes on menus from scrolling the hangar behind them
    for (const ev of ['pointerdown', 'touchstart', 'wheel']) this.hud.addEventListener(ev, e => { if ((e.target as HTMLElement).closest('.sheet,.scrim,.bay,.bar,.dock,.build-notice')) e.stopPropagation(); }, { passive: true });
    this.renderHud();
  }

  onClick(e: Event) {
    const el = (e.target as HTMLElement).closest('[data-a]') as HTMLElement | null; if (!el || (el as HTMLButtonElement).disabled) return;
    const a = el.dataset.a!, v = el.dataset.v ?? '', c = campaign();
    if (a === 'update') { updates.activate(); return; }
    if (a === 'later') { updates.later(); return; }
    if (a === 'open') this.open = { kind: 'mech', i: +v, slot: -1 };
    else if (a === 'close') this.open = null;
    else if (a === 'page') { this.goPage(+v); return; }
    else if (a === 'research') this.open = { kind: 'research' };
    else if (a === 'sfx') sfx.setEnabled(v === 'on');
    else if (a === 'music') music.setEnabled(v === 'on');
    else if (a === 'settings') this.open = { kind: 'settings' };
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
    else if (a === 'repair') { const [i, l] = v.split(':'); repair(c.roster[+i], (l || undefined) as Loc | undefined); }
    else if (a === 'slot' && this.open?.kind === 'mech') this.open.slot = this.open.slot === +v ? -1 : +v;
    else if (a === 'fit' && this.open?.kind === 'mech') { c.roster[this.open.i].loadout[this.open.slot] = v || null; this.open.slot = -1; saveCampaign(); }
    else if (a === 'learn') { if (research(v)) this.flash(`${ITEMS[v].name} researched. Fit it in any ${TYPE_NAME[ITEMS[v].type].toLowerCase()} hardpoint that is big enough.`); }
    else if (a === 'patch') { for (const m of c.roster) if (wrecked(m)) for (const l of LOCS) m.armor[l] = Math.max(m.armor[l], Math.round(maxArmor(m)[l] * PATCH_FRACTION)); saveCampaign(); this.scene.restart(); return; }
    else if (a === 'reset') { if (this.confirmReset) { this.confirmReset = false; resetCampaign(); this.open = null; this.scene.restart(); return; } this.confirmReset = true; }
    else if (a === 'training') {
      showTrainingList(id => {
        missionStore.set(id);
        // Match direct links. The HUD reads the world's simulation in create().
        const world = this.scene.get('world');
        world.events.once(Phaser.Scenes.Events.CREATE, () => world.scene.launch('ui'));
        this.scene.start('world');
      }, () => this.renderHud());
      return;
    }
    else if (a === 'deploy' || a === 'sandbox') { missionStore.set(a === 'sandbox' ? 'sandbox' : 'dustline'); this.scene.start('world'); this.scene.launch('ui'); return; }
    if (a === 'repair') this.scene.restart(); // re-tint repaired mechs
    else this.renderHud();
  }

  // armor state of a roster mech, for the plates, tabs and sheet header
  state(m: RosterMech) {
    const mx = maxArmor(m), tot = LOCS.reduce((a, l) => a + mx[l], 0), cur = LOCS.reduce((a, l) => a + m.armor[l], 0), f = cur / tot;
    const cls = wrecked(m) ? 'bad' : repairCost(m) ? 'warn' : '';
    const label = wrecked(m) ? 'Wrecked' : repairCost(m) ? `${Math.round(f * 100)}% armor` : 'Ready';
    return { f, cls, label, bar: wrecked(m) ? '#ff5a36' : f > 0.6 ? '#8fe388' : '#ffc24a' };
  }

  plate(i: number, pos: string) {
    const c = campaign(), m = c.roster[i], st = this.state(m), cost = repairCost(m);
    const slots = HARDPOINTS[m.chassis].slots;
    const tags = m.loadout.map((id,k) => id ? `<span class="tag t${ITEMS[id].type} ${m.armor[slots[k].loc] <= 0 ? 'broken':''}">${ITEMS[id].short}</span>` : '').join('');
    return `<div class="bay" data-a="open" data-v="${i}" ${pos}>
      <div class="t"><b>${m.chassis}</b><span class="dim">${CHASSIS[m.chassis].cls}${m.chassis === 'Warden' ? ' · P1 Ranger' : ''}</span><span class="chip ${st.cls}">${st.label}</span></div>
      <div class="meter"><i style="width:${st.f * 100}%;background:${st.bar}"></i></div>
      <div class="row">${tags}${cost ? `<button class="sm fix" style="margin-left:auto" data-a="repair" data-v="${i}" ${cost > c.credits ? 'disabled' : ''}>Repair ${cost}</button>` : '<span class="open">Refit ›</span>'}</div>
    </div>`;
  }

  renderHud() {
    if (!this.hud) return;
    music.setPanelOpen(this.open !== null);
    const c = campaign(), anyReady = c.roster.some(m => !wrecked(m));
    const broke = !anyReady && c.roster.every(m => repairCost(m) > c.credits);
    const go = broke ? '<button class="go" data-a="patch">Emergency patch-up</button>' : `<button class="go" data-a="deploy" ${anyReady ? '' : 'disabled'}>${this.tall?'Deploy squad':'Deploy'}</button>`;
    const res = `<div class="res"><span class="ttl">Mission ${c.missions + 1}</span><span class="sep"></span><span><b class="cr">${c.credits}</b><small>credits</small></span><span><b class="sv">${c.salvage}</b><small>salvage</small></span></div>`;
    let body: string;
    if (this.tall) {
      const ready = c.roster.filter(m=>!wrecked(m)).length;
      const tabs = c.roster.map((m, i) => `<button class="${i === this.page ? 'on' : ''}" data-a="page" data-v="${i}"><span class="dot ${this.state(m).cls}"></span>${m.chassis}</button>`).join('');
      body = `<div class="bar">${res}<button class="icon" data-a="settings" aria-label="Settings">⚙</button></div>` + (this.open ? '' : `<div class="dock"><div class="baytitle">MECH BAY 0${this.page+1}<span>${ready} / ${c.roster.length} ready</span></div><div class="tabs">${tabs}</div>${this.plate(this.page, '')}<div class="acts"><button data-a="research">Research</button><button data-a="training">Training</button><button data-a="sandbox">Sandbox</button></div>${go}</div>`);
    } else {
      body = `<div class="bar">${res}<span class="grow"></span><button class="icon" data-a="settings" aria-label="Settings">⚙</button><button data-a="research">Research</button><button data-a="training">Training</button><button data-a="sandbox">Sandbox</button>${go}</div>` + (this.open ? '' : c.roster.map((_, i) => this.plate(i, `style="left:${(this.bayX[i] / this.W) * 100}%"`)).join(''));
    }
    const msg = this.msgT > 0 ? `<div class="msg">${this.msg}</div>` : '';
    this.hud.innerHTML = body + msg + (this.open ? `<div class="scrim" data-a="close"></div>${this.sheet()}` : '<aside aria-live="polite"></aside>');
    this.renderUpdate();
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
    const close = '<button class="sm" style="margin-left:auto" data-a="close">Close</button>';
    if (o.kind === 'settings') {
      const cur = uiSizePref(), names = ['Small', 'Standard', 'Large'];
      const sizes = UI_SIZES.map((v, k) => `<button class="${Math.abs(v - cur) < 0.01 ? 'on' : ''}" data-a="uisize" data-v="${v}">${names[k]}</button>`).join('');
      return `<div class="sheet"><div class="hd"><h2>Settings</h2>${close}</div>
        <aside aria-live="polite"></aside>
        <h3>Sound effects</h3><div class="seg">${['On','Off'].map((label,i) => `<button class="${sfx.enabled === (i === 0) ? 'on' : ''}" aria-pressed="${sfx.enabled === (i === 0)}" data-a="sfx" data-v="${label.toLowerCase()}">${label}</button>`).join('')}</div>
        <h3>Music</h3><div class="seg">${['On','Off'].map((label,i) => `<button class="${music.enabled === (i === 0) ? 'on' : ''}" aria-pressed="${music.enabled === (i === 0)}" data-a="music" data-v="${label.toLowerCase()}">${label}</button>`).join('')}</div>
        <h3>Interface size</h3><div class="dim" style="margin-bottom:8px">Scales buttons, panels and text, and how much of the battlefield fits on screen. It already adapts to your screen; this nudges it.</div><div class="seg">${sizes}</div>
        <h3>Campaign</h3><button class="sm" data-a="reset">${this.confirmReset ? 'Tap again to wipe credits, salvage, research and loadouts' : 'Start a new campaign'}</button></div>`;
    }
    if (o.kind === 'research') {
      const rows = Object.values(ITEMS).filter(i => i.research > 0).map(i => {
        const have = unlocked(i.id);
        return `<div class="rcard"><div class="grow"><div class="row"><b style="font-size:16px">${i.name}</b><span class="tag t${i.type}">${TYPE_NAME[i.type]} ${SIZE_NAME[i.size]}</span><span class="dim">${i.tons} t</span></div>
          <div class="dim">${i.blurb}</div><div class="dim">${this.statLine(i)}</div></div>
          ${have ? '<span class="chip">Unlocked</span>' : `<button class="sm" data-a="learn" data-v="${i.id}" ${c.salvage < i.research ? 'disabled' : ''}><span class="sv">${i.research}</span> salvage</button>`}</div>`;
      }).join('');
      return `<div class="sheet"><div class="hd"><h2>Research</h2><span class="dim">You have <b class="sv">${c.salvage}</b> salvage</span>${close}</div>
        <div class="dim">Spend salvage from missions to unlock new weapons, then fit them in the mech bays.</div>
        <h3>Weapons</h3>${rows}</div>`;
    }
    const m = c.roster[o.i], ch = CHASSIS[m.chassis], hp = HARDPOINTS[m.chassis], mx = maxArmor(m), tons = loadoutTons(m), st = this.state(m), all = repairCost(m);
    const armor = LOCS.map(l => {
      const f = m.armor[l] / mx[l], cost = repairCost(m, l);
      return `<div class="line"><span style="width:84px">${LOC_NAME[l]}</span><div class="meter"><i style="width:${f * 100}%;background:${f <= 0 ? '#ff5a36' : f > 0.6 ? '#8fe388' : '#ffc24a'}"></i></div><span class="dim" style="width:56px;text-align:right">${m.armor[l]}/${mx[l]}</span>
        ${cost ? `<button class="sm fix" style="width:64px" data-a="repair" data-v="${o.i}:${l}" ${cost > c.credits ? 'disabled' : ''}>${cost}</button>` : '<span class="ok" style="width:64px;text-align:center">OK</span>'}</div>`;
    }).join('');
    const slots = hp.slots.map((s, k) => {
      const cur = m.loadout[k] ? ITEMS[m.loadout[k]!] : null, open = o.slot === k;
      const off = m.armor[s.loc] <= 0 ? ' <span class="bad">destroyed, repair to use</span>' : '';
      let list = '';
      if (open) {
        const others = tons - (cur?.tons ?? 0);
        list = `<div class="opt ${!cur ? 'cur' : ''}" data-a="fit" data-v=""><span>Empty</span><span class="dim">0 t</span></div>` + Object.values(ITEMS).filter(i => fits(s, i)).map(i => {
          const ok = unlocked(i.id), heavy = others + i.tons > hp.tons;
          return `<div class="opt ${cur?.id === i.id ? 'cur' : ''} ${!ok || heavy ? 'no' : ''}" ${ok && !heavy ? `data-a="fit" data-v="${i.id}"` : ''}><span><b>${i.name}</b><br><span class="dim">${this.statLine(i)}</span></span><span class="dim" style="text-align:right;white-space:nowrap">${i.tons} t<br>${!ok ? 'Research' : heavy ? 'Too heavy' : ''}</span></div>`;
        }).join('');
      }
      return `<div class="slot ${open ? 'sel' : ''}" data-a="slot" data-v="${k}"><div class="row"><span class="dim">${LOC_NAME[s.loc]}</span><span class="tag t${s.type}">${TYPE_NAME[s.type]} ${SIZE_NAME[s.size]}</span>${off}<span class="open">${open ? 'Choose below' : 'Change'}</span></div>
        <div class="nm">${cur ? `<b>${cur.name}</b>` : '<span class="dim">Empty</span>'}</div>${cur ? `<div class="dim">${this.statLine(cur)}</div>` : ''}</div>${list ? `<div class="opts">${list}</div>` : ''}`;
    }).join('');
    // live stats for the current fit
    const ws = m.loadout.map(id => id ? ITEMS[id] : null).filter(Boolean) as Item[];
    const dps = ws.reduce((a, i) => a + i.dmg * i.shots / i.cd, 0) * 10, heat = ws.reduce((a, i) => a + i.heat / i.cd, 0) * 10, share = coolShare(m.armor.t / mx.t), cool = Math.round(ch.sink * share * OVERHEAT.passive * 10);
    const rng = ws.length ? `${Math.min(...ws.map(i => i.range))}–${Math.max(...ws.map(i => i.range))}` : '-';
    return `<div class="sheet"><div class="hd"><h2>${m.chassis}</h2><span class="dim">${ch.cls} · speed ${ch.speed}</span><span class="chip ${st.cls}" style="margin-left:0">${st.label}</span>${close}</div>
      ${wrecked(m) ? '<div class="bad" style="margin:6px 0">Wrecked: repair the torso before this mech can deploy.</div>' : ''}
      <div class="cols"><div>
        <h3>Weapons</h3>
        <div class="stats"><div class="stat"><span class="dim">Damage / 10s</span><b>${Math.round(dps)}</b></div><div class="stat"><span class="dim">Range</span><b>${rng}</b></div><div class="stat"><span class="dim">Heat / 10s</span><b class="${heat > cool ? 'bad' : ''}">${Math.round(heat)}<span class="dim"> / ${cool} cool</span></b></div></div>${share < 0.995 && !wrecked(m) ? `<div class="bad" style="margin:6px 0">Torso damage: cooling at ${Math.round(share * 100)}%. Repair the torso to restore it.</div>` : ''}
        <div class="line"><span>Tonnage</span><div class="meter"><i style="width:${Math.min(100, tons / hp.tons * 100)}%;background:${tons > hp.tons ? '#ff5a36' : '#7fdcff'}"></i></div><span class="dim">${tons} / ${hp.tons} t</span></div>
        <div style="margin-top:10px">${slots}</div>
      </div><div>
        <h3>Armor</h3>${armor}
        <div class="row" style="margin-top:12px">${all ? `<button class="fix grow" data-a="repair" data-v="${o.i}" ${all > c.credits ? 'disabled' : ''}>Repair all · ${all}</button>` : '<span class="ok">Fully repaired</span>'}</div>
        <div class="dim" style="margin-top:6px">${c.credits} credits available · ${REPAIR_PER_POINT} per armor point</div>
        <h3>Behavior</h3>
        <div class="row"><span><b>${profileLabel(m.beh ?? defaultBehavior(m.chassis))}</b><br><span class="dim">${PRESETS.find(p => p.name === presetName(m.beh ?? defaultBehavior(m.chassis)))?.desc ?? 'Your own mix of settings'}</span></span><button class="sm" style="margin-left:auto" data-a="beh" data-v="${o.i}">Change</button></div>
      </div></div>
    </div>`;
  }
  statLine(i: Item) { return `${i.shots > 1 ? i.shots + 'x' : ''}${i.dmg} dmg · range ${rangeText(i)} · arc ${i.arc * 2}° · every ${i.cd}s · heat ${i.heat}`; }
}
