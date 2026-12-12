// The hangar: a tall bay you swipe up and down through, with the squad standing huge over a tiny crew.
// Phaser draws the space; the menus (repair, refit, research, deploy) are an HTML layer on top, which suits lists and touch.
import Phaser from 'phaser';
import { makeArt, SPR, SPR_CX, SPR_CY } from './art';
import { DPR, saveStore } from './world';
import { CHASSIS, LOCS, type Loc } from './sim';
import { ITEMS, HARDPOINTS, LOC_NAME, fits, type Item } from './items';
import {
  campaign, saveCampaign, resetCampaign, repair, repairCost, research, unlocked, wrecked, maxArmor, loadoutTons, damage, type RosterMech,
} from './campaign';

interface Crew { x: number; y: number; a: number; b: number; v: number; c: number; weld: number }
const MH = 140; // a mech sprite's drawn height at scale 1
const TYPE_NAME = { B: 'Ballistic', E: 'Energy', M: 'Missile' } as const;
const SIZE_NAME = ['', 'S', 'M', 'L'];

export class Hangar extends Phaser.Scene {
  W = 0; H = 0; HH = 0; floorY = 0; S = 4; bayX: number[] = [];
  live!: Phaser.GameObjects.Graphics; crew: Crew[] = []; crane = { x: 100, v: 26, carry: 0 };
  hud!: HTMLDivElement; open: { kind: 'mech'; i: number; slot: number } | { kind: 'research' } | null = null;
  drag: { y: number; sy: number; moved: boolean } | null = null; sparkT = 0; confirmReset = false; msg = ''; msgT = 0;
  constructor() { super('hangar'); }

  create() {
    // a mission interrupted mid-fight picks straight back up
    if (saveStore.get()) { this.scene.start('world'); this.scene.launch('ui'); return; }
    makeArt(this);
    this.W = this.scale.width / DPR; this.H = this.scale.height / DPR;
    this.cameras.main.setZoom(DPR).setOrigin(0, 0).setBackgroundColor('#101317');
    this.build();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { this.drag = { y: p.y, sy: this.cameras.main.scrollY, moved: false }; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag || !p.isDown) return;
      const dy = (p.y - this.drag.y) / DPR; if (Math.abs(dy) > 8) this.drag.moved = true;
      this.cameras.main.scrollY = Phaser.Math.Clamp(this.drag.sy - dy, 0, this.HH - this.H);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const d = this.drag; this.drag = null;
      if (!d || d.moved) return;
      // tap a mech to open its bay
      const x = p.x / DPR, y = p.y / DPR + this.cameras.main.scrollY;
      const i = this.bayX.findIndex(bx => Math.abs(x - bx) < this.W / 6 && y < this.floorY + 20 && y > this.floorY - MH * this.S);
      if (i >= 0) { this.open = { kind: 'mech', i, slot: -1 }; this.renderHud(); }
    });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => { const c = this.cameras.main; c.scrollY = Phaser.Math.Clamp(c.scrollY + dy * 0.5, 0, this.HH - this.H); });
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => { this.scale.off('resize', this.onResize, this); this.hud?.remove(); });
    this.makeHud();
    const last = campaign().last;
    if (last) { this.flash(last.result === 'win' ? `Mission complete. +${last.credits} credits, +${last.salvage} salvage.` : last.result === 'retreat' ? `The squad pulled out. No pay, +${last.salvage} salvage kept.` : `The squad was driven off. +${last.credits} credits, +${last.salvage} salvage.`); campaign().last = null; saveCampaign(); }
  }
  onResize() { this.scene.restart(); }

  // ---------- the space ----------
  build() {
    const W = this.W, H = this.H;
    this.HH = Math.max(H * 2.3, 860); this.crew = [];
    // mechs as tall as most of the screen, but three must fit side by side
    this.S = Math.max(1.4, Math.min(4, (W / 3) / 100, (H * 0.72) / MH));
    const mechH = MH * this.S;
    this.floorY = this.HH - 150;
    this.bayX = [0, 1, 2].map(i => W * (i + 0.5) / 3);
    const F = this.floorY, HH = this.HH;
    // back wall (parallax): ribs, catwalk bands, warning lights, giant bay numbers
    const back = this.add.graphics().setScrollFactor(0.55).setDepth(-10);
    const bh = HH * 0.55 + H;
    back.fillStyle(0x161a1f); back.fillRect(-40, 0, W + 80, bh);
    for (let x = -20; x < W + 40; x += 64) { back.fillStyle(0x1c2127); back.fillRect(x, 0, 14, bh); back.fillStyle(0x232930); back.fillRect(x + 2, 0, 3, bh); }
    for (const fy of [0.18, 0.42, 0.66]) {
      const y = bh * fy; back.fillStyle(0x262c33); back.fillRect(-40, y, W + 80, 10); back.fillStyle(0x0e1114); back.fillRect(-40, y + 10, W + 80, 4);
      back.lineStyle(1, 0x323a43); for (let x = -40; x < W + 40; x += 18) back.lineBetween(x, y - 14, x, y); back.lineBetween(-40, y - 14, W + 40, y - 14);
      for (let x = 20; x < W; x += 90) { back.fillStyle(0xffb050, 0.9); back.fillRect(x, y + 3, 4, 3); }
    }
    this.bayX.forEach((bx, i) => {
      this.add.text(bx, bh * 0.3, `0${i + 1}`, { fontFamily: '"Chakra Petch", sans-serif', fontSize: `${Math.round(30 * this.S)}px`, color: '#2a3139', fontStyle: '700' }).setOrigin(0.5).setScrollFactor(0.55).setDepth(-9);
    });
    // ceiling: crane rails and hanging lamps with soft light cones
    const top = this.add.graphics().setDepth(-5);
    for (const y of [36, 70]) { top.fillStyle(0x2c333b); top.fillRect(-10, y, W + 20, 12); top.fillStyle(0x3a434d); for (let x = 0; x < W; x += 24) top.fillRect(x, y + 4, 3, 3); }
    for (let x = W / 6; x < W; x += W / 3) {
      top.lineStyle(2, 0x2c333b); top.lineBetween(x, 82, x, 120);
      top.fillStyle(0x3a434d); top.fillTriangle(x - 16, 132, x + 16, 132, x, 118);
      top.fillStyle(0xfff2c0, 0.06); top.fillTriangle(x - 12, 132, x + 12, 132, x + 160, F); top.fillTriangle(x - 12, 132, x + 12, 132, x - 160, F);
      top.fillStyle(0xfff2c0); top.fillRect(x - 10, 131, 20, 3);
    }
    // floor with a striped pad under each mech
    const floor = this.add.graphics().setDepth(-4);
    floor.fillStyle(0x23282e); floor.fillRect(-10, F - 6, W + 20, HH - F + 20);
    floor.lineStyle(1, 0x2d343b); for (let y = F + 14; y < HH; y += 22) floor.lineBetween(0, y, W, y);
    for (const bx of this.bayX) {
      const pw = 80 * this.S;
      floor.fillStyle(0x2c3238); floor.fillRect(bx - pw / 2, F - 4, pw, 22);
      for (let x = bx - pw / 2; x < bx + pw / 2; x += 14) { floor.fillStyle(0xd0a040); floor.fillTriangle(x, F + 18, x + 7, F + 18, x + 12, F + 12); }
    }
    // crates and drums for scale
    for (let k = 0; k < 7; k++) { const x = 30 + k * (W - 60) / 6 + ((k * 37) % 23), y = F + 40 + ((k * 53) % 60); floor.fillStyle(k % 2 ? 0x6a5a3a : 0x4a5560); floor.fillRect(x, y - 10, 14, 10); floor.fillStyle(0x000000, 0.25); floor.fillRect(x, y, 14, 3); }
    // gantries either side of each bay, with catwalks at the knee and the shoulder
    const gan = this.add.graphics().setDepth(-3);
    const gw = Math.min(56 * this.S, W / 6 - 8);
    for (const bx of this.bayX) for (const side of [-1, 1]) {
      const gx = bx + side * gw, topY = F - mechH - 30;
      gan.lineStyle(3, 0x3a434d); gan.lineBetween(gx - 6, F, gx - 6, topY); gan.lineBetween(gx + 6, F, gx + 6, topY);
      gan.lineStyle(1.5, 0x4a545f); for (let y = F; y > topY; y -= 18) { gan.lineBetween(gx - 6, y, gx + 6, y - 18); gan.lineBetween(gx + 6, y, gx - 6, y - 18); }
      for (const fy of [0.35, 0.78]) {
        const y = F - mechH * fy, x0 = Math.min(gx, gx + side * -gw * 0.45), x1 = Math.max(gx, gx + side * -gw * 0.45);
        gan.fillStyle(0x3a434d); gan.fillRect(x0 - 8, y, x1 - x0 + 16, 4);
        gan.lineStyle(1, 0x5a6570); gan.lineBetween(x0 - 8, y - 9, x1 + 8, y - 9); for (let x = x0 - 8; x <= x1 + 8; x += 8) gan.lineBetween(x, y - 9, x, y);
        this.crew.push({ x: (x0 + x1) / 2, y, a: x0 - 4, b: x1 + 4, v: 6 + Math.random() * 8, c: 0xffb050, weld: Math.random() < 0.5 ? 1 + Math.random() * 3 : 0 });
      }
    }
    // the squad, huge; wrecked mechs slump dark in their bay
    campaign().roster.forEach((m, i) => {
      const bx = this.bayX[i], d = [3, 2, 1][i], k = this.S, wr = wrecked(m);
      this.add.image(bx, F + 6, 'shadow').setScale(k * 1.4, k * 0.9).setDepth(-2).setAlpha(0.6);
      const low = this.add.image(bx, F, `legs_player_${d}`).setOrigin(SPR_CX / SPR, SPR_CY / SPR).setScale(k * (m.chassis === 'Kestrel' ? 0.85 : m.chassis === 'Bastion' ? 1.1 : 1)).setDepth(-1);
      const high = this.add.image(bx, F, `torso_player_${d}`).setOrigin(SPR_CX / SPR, SPR_CY / SPR).setScale(low.scale).setDepth(-0.5);
      if (wr) { low.setTint(0x4a4644); high.setTint(0x3a3634).setAngle(8); }
      else if (damage(m) > 0) high.setTint(0xd8c8b8);
    });
    // floor crew
    for (let k = 0; k < 9; k++) this.crew.push({ x: Math.random() * W, y: F + 10 + Math.random() * 90, a: 10, b: W - 10, v: (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 10), c: [0xffb050, 0xd0d8e0, 0xff7a4a][k % 3], weld: 0 });
    // foreground pillars (parallax closer than the scene)
    const fg = this.add.graphics().setScrollFactor(1.2).setDepth(10);
    for (const x of [-6, W - 22]) { fg.fillStyle(0x0b0d10, 0.95); fg.fillRect(x, 0, 28, HH * 1.3); fg.fillStyle(0xd0a040, 0.6); for (let y = 40; y < HH * 1.3; y += 160) fg.fillRect(x + 4, y, 20, 6); }
    fg.lineStyle(2, 0x0b0d10, 0.9); fg.beginPath(); fg.moveTo(30, 0); for (let x = 30; x <= W - 30; x += 20) fg.lineTo(x, 40 + Math.sin((x - 30) / (W - 60) * Math.PI) * 70); fg.strokePath();
    this.live = this.add.graphics().setDepth(5);
    this.cameras.main.setScroll(0, Phaser.Math.Clamp(F - H + 105, 0, this.HH - H));
  }

  update(_t: number, dms: number) {
    if (!this.live) return;
    const dt = dms / 1000, g = this.live; g.clear();
    // crane trolley runs the rail, carrying a part on a long cable
    const cr = this.crane; cr.x += cr.v * dt; if (cr.x < 40 || cr.x > this.W - 40) cr.v *= -1;
    const hookY = this.floorY - MH * this.S - 50;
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
    if ((this.sparkT -= dt) <= 0) { this.sparkT = 0.25 + Math.random() * 0.5; const i = Math.floor(Math.random() * 3); this.spark(this.bayX[i] + (Math.random() - 0.5) * 30 * this.S, this.floorY - (0.3 + Math.random() * 0.5) * MH * this.S); }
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
#hud{position:fixed;inset:0;pointer-events:none;font:600 13px "Chakra Petch",system-ui,sans-serif;color:#e9ecef;z-index:3}
#hud *{box-sizing:border-box}
#hud .bar,#hud .bay,#hud .sheet,#hud .msg{pointer-events:auto}
#hud .bar{position:absolute;top:calc(10px + env(safe-area-inset-top));left:calc(12px + env(safe-area-inset-left));right:calc(12px + env(safe-area-inset-right));display:flex;flex-wrap:wrap;gap:8px;align-items:center}
#hud .pill{background:rgba(21,24,27,.88);border:1px solid #3a424b;border-radius:8px;padding:7px 10px;white-space:nowrap}
#hud .cr{color:#8fe388}#hud .sv{color:#ffd07a}
#hud button{font:inherit;color:#e9ecef;background:#2a3038;border:1px solid #4a535d;border-radius:8px;min-height:40px;padding:0 12px;cursor:pointer}
#hud button:disabled{opacity:.45;cursor:default}
#hud button.go{background:#ff5a36;border-color:#ff5a36;color:#140804;font-size:15px;padding:0 20px}
#hud button.sm{min-height:32px;padding:0 9px;font-size:12px}
#hud .grow{flex:1}
#hud .bay{position:absolute;bottom:calc(10px + env(safe-area-inset-bottom));width:min(31vw,230px);transform:translateX(-50%);background:rgba(21,24,27,.9);border:1px solid #3a424b;border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:5px}
#hud .bay .t{display:flex;justify-content:space-between;gap:6px}
#hud .meter{height:6px;background:#0c0e10;border-radius:3px;overflow:hidden}#hud .meter i{display:block;height:100%;background:#8fe388}
#hud .row{display:flex;gap:6px}
#hud .dim{color:#9ba5af;font-size:12px}#hud .bad{color:#ff7a5a}#hud .ok{color:#8fe388}
#hud .sheet{position:absolute;top:0;right:0;bottom:0;width:min(440px,100vw);background:rgba(15,18,21,.97);border-left:1px solid #3a424b;overflow-y:auto;padding:calc(14px + env(safe-area-inset-top)) calc(14px + env(safe-area-inset-right)) 24px 16px}
#hud .sheet h2{margin:0 0 2px;font-size:20px}#hud .sheet h3{margin:16px 0 6px;font-size:13px;color:#9ba5af;letter-spacing:.06em;text-transform:uppercase}
#hud .line{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #22282e}
#hud .line .meter{flex:1}
#hud .slot{border:1px solid #3a424b;border-radius:8px;padding:8px 10px;margin-bottom:6px;cursor:pointer;background:#181c20}
#hud .slot.sel{border-color:#7fdcff}
#hud .opt{display:flex;justify-content:space-between;gap:8px;padding:7px 8px;border-radius:6px;cursor:pointer}
#hud .opt:hover{background:#22282e}#hud .opt.cur{background:#1d3a2a}#hud .opt.no{opacity:.45;cursor:default}
#hud .tag{display:inline-block;padding:1px 6px;border-radius:4px;font-size:11px;color:#0b0d0f;margin-right:4px}
#hud .tB{background:#ffd07a}#hud .tE{background:#7fdcff}#hud .tM{background:#ff9a40}
#hud .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
#hud .stat{background:#181c20;border-radius:8px;padding:6px 8px}#hud .stat b{display:block;font-size:16px}
#hud .x{position:sticky;top:0;float:right}
#hud .msg{z-index:5;position:absolute;top:calc(60px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:rgba(21,24,27,.95);border:1px solid #8fe388;border-radius:8px;padding:8px 14px;max-width:90vw;text-align:center}
@media (max-height:420px){#hud .bay{padding:6px 8px;gap:3px}#hud .bay .hide-short{display:none}}
`;
      document.head.appendChild(st);
    }
    this.hud = document.createElement('div'); this.hud.id = 'hud';
    document.body.appendChild(this.hud);
    this.hud.addEventListener('click', e => this.onClick(e));
    // keep swipes on menus from scrolling the hangar behind them
    for (const ev of ['pointerdown', 'touchstart', 'wheel']) this.hud.addEventListener(ev, e => { if ((e.target as HTMLElement).closest('.sheet,.bay,.bar')) e.stopPropagation(); }, { passive: true });
    this.renderHud();
  }

  onClick(e: Event) {
    const el = (e.target as HTMLElement).closest('[data-a]') as HTMLElement | null; if (!el || (el as HTMLButtonElement).disabled) return;
    const a = el.dataset.a!, v = el.dataset.v ?? '', c = campaign();
    if (a === 'open') this.open = { kind: 'mech', i: +v, slot: -1 };
    else if (a === 'close') this.open = null;
    else if (a === 'research') this.open = { kind: 'research' };
    else if (a === 'repair') { const [i, l] = v.split(':'); repair(c.roster[+i], (l || undefined) as Loc | undefined); }
    else if (a === 'slot' && this.open?.kind === 'mech') this.open.slot = this.open.slot === +v ? -1 : +v;
    else if (a === 'fit' && this.open?.kind === 'mech') { c.roster[this.open.i].loadout[this.open.slot] = v || null; this.open.slot = -1; saveCampaign(); }
    else if (a === 'learn') { if (research(v)) this.flash(`${ITEMS[v].name} researched. Fit it in any ${TYPE_NAME[ITEMS[v].type].toLowerCase()} hardpoint that is big enough.`); }
    else if (a === 'patch') { for (const m of c.roster) if (wrecked(m)) for (const l of LOCS) m.armor[l] = Math.max(m.armor[l], Math.round(maxArmor(m)[l] * 0.3)); saveCampaign(); this.scene.restart(); return; }
    else if (a === 'reset') { if (this.confirmReset) { this.confirmReset = false; resetCampaign(); this.open = null; this.scene.restart(); return; } this.confirmReset = true; }
    else if (a === 'deploy') { this.scene.start('world'); this.scene.launch('ui'); return; }
    if (a === 'repair') this.scene.restart(); // re-tint repaired mechs
    else this.renderHud();
  }

  renderHud() {
    if (!this.hud) return;
    const c = campaign(), anyReady = c.roster.some(m => !wrecked(m));
    const broke = !anyReady && c.roster.every(m => repairCost(m) > c.credits);
    const bays = c.roster.map((m, i) => {
      const mx = maxArmor(m), tot = LOCS.reduce((a, l) => a + mx[l], 0), cur = LOCS.reduce((a, l) => a + m.armor[l], 0), cost = repairCost(m);
      const st = wrecked(m) ? '<span class="bad">Wrecked</span>' : cost ? `<span class="dim">${Math.round(cur / tot * 100)}% armor</span>` : '<span class="ok">Ready</span>';
      const wpn = m.loadout.map(id => id ? ITEMS[id].short : '').filter(Boolean).join(' · ');
      return `<div class="bay" style="left:${(this.bayX[i] / this.W) * 100}%">
        <div class="t"><b>${m.chassis}</b>${st}</div>
        <div class="meter"><i style="width:${cur / tot * 100}%;background:${wrecked(m) ? '#ff5a36' : cur / tot > 0.6 ? '#8fe388' : '#ffc24a'}"></i></div>
        <div class="dim hide-short">${CHASSIS[m.chassis].cls} · ${wpn}</div>
        <div class="row"><button class="sm" data-a="repair" data-v="${i}" ${!cost || cost > c.credits ? 'disabled' : ''}>Repair${cost ? ' ' + cost : ''}</button><button class="sm grow" data-a="open" data-v="${i}">Bay</button></div>
      </div>`;
    }).join('');
    const bar = `<div class="bar"><span class="pill">Hangar · mission ${c.missions + 1}</span><span class="pill cr">${c.credits} credits</span><span class="pill sv">${c.salvage} salvage</span><span class="grow"></span>
      <button data-a="research">Research</button>
      ${broke ? '<button class="go" data-a="patch">Emergency patch-up</button>' : `<button class="go" data-a="deploy" ${anyReady ? '' : 'disabled'}>Deploy</button>`}</div>`;
    const msg = this.msgT > 0 ? `<div class="msg">${this.msg}</div>` : '';
    this.hud.innerHTML = bar + (this.open ? '' : bays) + msg + (this.open ? this.sheet() : '');
  }

  sheet() {
    const c = campaign(), o = this.open!;
    if (o.kind === 'research') {
      const rows = Object.values(ITEMS).filter(i => i.research > 0).map(i => {
        const have = unlocked(i.id);
        return `<div class="line"><div class="grow"><span class="tag t${i.type}">${TYPE_NAME[i.type]} ${SIZE_NAME[i.size]}</span><b>${i.name}</b><div class="dim">${i.blurb}</div><div class="dim">${this.statLine(i)}</div></div>
          ${have ? '<span class="ok">Unlocked</span>' : `<button class="sm" data-a="learn" data-v="${i.id}" ${c.salvage < i.research ? 'disabled' : ''}>${i.research} salvage</button>`}</div>`;
      }).join('');
      return `<div class="sheet"><button class="x sm" data-a="close">Close</button><h2>Research</h2><div class="dim">Spend salvage from missions to unlock new weapons. You have <span class="sv">${c.salvage} salvage</span>.</div>
        <h3>Weapons</h3>${rows}<h3>Campaign</h3><button class="sm" data-a="reset">${this.confirmReset ? 'Tap again to wipe credits, salvage, research and loadouts' : 'Start a new campaign'}</button></div>`;
    }
    const m = c.roster[o.i], ch = CHASSIS[m.chassis], hp = HARDPOINTS[m.chassis], mx = maxArmor(m), tons = loadoutTons(m);
    const armor = LOCS.map(l => {
      const f = m.armor[l] / mx[l], cost = repairCost(m, l);
      return `<div class="line"><span style="width:76px">${LOC_NAME[l]}</span><div class="meter"><i style="width:${f * 100}%;background:${f <= 0 ? '#ff5a36' : f > 0.6 ? '#8fe388' : '#ffc24a'}"></i></div><span class="dim" style="width:58px;text-align:right">${m.armor[l]}/${mx[l]}</span>
        <button class="sm" data-a="repair" data-v="${o.i}:${l}" ${!cost || cost > c.credits ? 'disabled' : ''}>${cost ? cost : 'OK'}</button></div>`;
    }).join('');
    const slots = hp.slots.map((s, k) => {
      const cur = m.loadout[k] ? ITEMS[m.loadout[k]!] : null, open = o.slot === k;
      const off = m.armor[s.loc] <= 0 ? ' <span class="bad">(location destroyed, repair to use)</span>' : '';
      let list = '';
      if (open) {
        const others = tons - (cur?.tons ?? 0);
        list = `<div class="opt ${!cur ? 'cur' : ''}" data-a="fit" data-v=""><span>Empty</span><span class="dim">0 t</span></div>` + Object.values(ITEMS).filter(i => fits(s, i)).map(i => {
          const ok = unlocked(i.id), heavy = others + i.tons > hp.tons;
          return `<div class="opt ${cur?.id === i.id ? 'cur' : ''} ${!ok || heavy ? 'no' : ''}" ${ok && !heavy ? `data-a="fit" data-v="${i.id}"` : ''}><span><b>${i.name}</b><br><span class="dim">${this.statLine(i)}</span></span><span class="dim" style="text-align:right">${i.tons} t<br>${!ok ? 'Research' : heavy ? 'Too heavy' : ''}</span></div>`;
        }).join('');
      }
      return `<div class="slot ${open ? 'sel' : ''}" data-a="slot" data-v="${k}"><span class="tag t${s.type}">${TYPE_NAME[s.type]} ${SIZE_NAME[s.size]}</span><span class="dim">${LOC_NAME[s.loc]}</span>${off}<br><b>${cur ? cur.name : 'Empty'}</b> <span class="dim">${cur ? this.statLine(cur) : 'Tap to fit a weapon'}</span></div>${list ? `<div>${list}</div>` : ''}`;
    }).join('');
    // live stats for the current fit
    const ws = m.loadout.map(id => id ? ITEMS[id] : null).filter(Boolean) as Item[];
    const dps = ws.reduce((a, i) => a + i.dmg * i.shots / i.cd, 0) * 10, heat = ws.reduce((a, i) => a + i.heat / i.cd, 0) * 10, cool = ch.sink * 10;
    const rng = ws.length ? `${Math.min(...ws.map(i => i.range))} to ${Math.max(...ws.map(i => i.range))}` : '-';
    return `<div class="sheet"><button class="x sm" data-a="close">Close</button><h2>${m.chassis}</h2><div class="dim">${ch.cls} chassis · speed ${ch.speed} · ${wrecked(m) ? '<span class="bad">wrecked: repair the torso to deploy</span>' : 'ready to deploy'}</div>
      <h3>Loadout</h3>
      <div class="stats"><div class="stat"><span class="dim">Damage / 10s</span><b>${Math.round(dps)}</b></div><div class="stat"><span class="dim">Range</span><b>${rng}</b></div><div class="stat"><span class="dim">Heat / 10s</span><b class="${heat > cool ? 'bad' : ''}">${Math.round(heat)} <span class="dim">/ ${cool} cool</span></b></div></div>
      <div class="line"><span>Tonnage</span><div class="meter"><i style="width:${Math.min(100, tons / hp.tons * 100)}%;background:${tons > hp.tons ? '#ff5a36' : '#7fdcff'}"></i></div><span class="dim">${tons}/${hp.tons} t</span></div>
      ${slots}
      <h3>Armor</h3>${armor}
      <div class="row" style="margin-top:8px"><button data-a="repair" data-v="${o.i}" ${!repairCost(m) || repairCost(m) > c.credits ? 'disabled' : ''}>Repair all ${repairCost(m) || ''}</button><span class="dim" style="align-self:center">${c.credits} credits</span></div>
    </div>`;
  }
  statLine(i: Item) { return `${i.shots > 1 ? i.shots + 'x' : ''}${i.dmg} dmg · range ${i.range} · every ${i.cd}s · heat ${i.heat}`; }
}
