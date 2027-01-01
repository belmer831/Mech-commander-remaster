import { forecastTime } from './forecast';
import { SpawnBeaconView } from './spawnBeaconView';
import { shotTicks } from './forecastFire';
import { lab } from './awareness';
import { feedback, milestone } from './playtest';
import { rangeText } from './items';
import { EVADE_HOLD_MS } from './evade';
import { Portrait } from './portrait';
import { guard, lastErrors } from './guard';
import { sfx } from './sound';
import { coverGame } from './performance';
import Phaser from 'phaser';
import { DPR, UIS, World, saveStore, missionStore } from './world';
import { showMissionReport, showReport, hideReport } from './sandboxReport';
import { showDebrief } from './debrief';
import { showTutReport, nextTraining, retryFrom } from './tutorials';
import { showBreakdown, unitIcon } from './damageReport';
import { OVERHEAT, chargeFraction, firePending } from './sim';
import { exercise, instructions } from './range';
import { rangeHeading, rangeReadout } from './rangeScore';
import { openRoostPicker } from './roostPicker';
import { openRangePanel } from './rangePanel';
import { toScreen } from './iso';
import { ABILITY, OVERCHARGE_SECONDS, PING, PING_COL, type Unit } from './sim';
import { openBehavior, closeBehavior, behaviorOpen } from './behaviorPanel';
import { campaign, saveCampaign } from './campaign';

const FONT = '"Chakra Petch", system-ui, sans-serif';
interface Btn { id: string; x: number; y: number; w: number; h: number; on: () => void; show: () => boolean }
export const SAFE = { l: 0, r: 0, t: 0, b: 0 };
type Cmd = 'move' | 'attackmove' | 'fire' | 'stop' | 'pause';
const CMDS: Cmd[] = ['move', 'attackmove', 'fire', 'stop', 'pause'];
// weapon colours, shared with the range rings on the map
const KC = { ballistic: 0xffd07a, energy: 0x7fdcff, missile: 0xff7ab8 } as const;
// a destroyed weapon's bar: dark red, red hatching, and a flat line through the middle (a dead heartbeat)
const offBar = (g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number) => {
  g.fillStyle(0x3a1410, 1); g.fillRect(x, y, w, h);
  g.lineStyle(1, 0xff5a36, 0.8);
  for (let i = -h; i < w; i += 4) { const x0 = Math.max(x, x + i), x1 = Math.min(x + w, x + i + h); if (x1 > x0) g.lineBetween(x0, y + h - (x0 - x - i), x1, y + h - (x1 - x - i)); }
  g.lineStyle(1.5, 0xff7a5a, 1); g.lineBetween(x - 2, y + h / 2, x + w + 2, y + h / 2);
};
const SH: Record<string, string> = { Autocannon: 'AC', Laser: 'LAS', 'Missile rack': 'SRM' };

function abIcon(g: Phaser.GameObjects.Graphics, a: string, x: number, y: number, col: number) {
  g.lineStyle(2, col, 1); g.fillStyle(col, 1);
  if (a === 'jump') { g.fillTriangle(x, y - 8, x - 6, y - 1, x + 6, y - 1); g.fillRect(x - 2, y - 1, 4, 5); g.lineBetween(x - 5, y + 5, x - 5, y + 8); g.lineBetween(x + 5, y + 5, x + 5, y + 8); g.lineBetween(x, y + 6, x, y + 9); }
  else if (a === 'smoke') { g.fillCircle(x - 4, y + 2, 4.5); g.fillCircle(x + 3, y - 2, 5.5); g.fillCircle(x + 5, y + 4, 3.5); }
  else { g.beginPath(); g.moveTo(x + 2, y - 9); g.lineTo(x - 5, y + 1); g.lineTo(x, y + 1); g.lineTo(x - 2, y + 9); g.lineTo(x + 5, y - 1); g.lineTo(x, y - 1); g.closePath(); g.fillPath(); }
}
// satellite ping: a dish with signal arcs
function pingIcon(g: Phaser.GameObjects.Graphics, x: number, y: number, col: number) {
  g.lineStyle(2, col, 1); g.fillStyle(col, 1);
  g.beginPath(); g.arc(x - 3, y + 2, 7, Math.PI * 0.25, Math.PI * 1.25, false); g.closePath(); g.strokePath();
  g.lineBetween(x - 3, y + 2, x + 1, y - 2); g.fillCircle(x + 1, y - 2, 1.8);
  g.beginPath(); g.arc(x + 1, y - 2, 6, -Math.PI * 0.5, 0, false); g.strokePath();
  g.beginPath(); g.arc(x + 1, y - 2, 10, -Math.PI * 0.5, 0, false); g.strokePath();
}
// clean line icons drawn in code
function icon(g: Phaser.GameObjects.Graphics, c: Cmd, x: number, y: number, col: number) {
  g.lineStyle(2.5, col, 1); g.fillStyle(col, 1);
  if (c === 'move') {
    g.beginPath(); g.moveTo(x - 9, y + 9); g.lineTo(x + 6, y - 6); g.strokePath();
    g.fillTriangle(x + 11, y - 11, x - 1, y - 8, x + 8, y + 1);
  } else if (c === 'attackmove') {
    g.beginPath(); g.moveTo(x - 12, y + 12); g.lineTo(x - 1, y + 1); g.strokePath();
    g.fillTriangle(x + 3, y - 3, x - 6, y - 1, x + 1, y + 6);
    g.strokeCircle(x + 6, y - 6, 6);
  } else if (c === 'fire') {
    g.strokeCircle(x, y, 9);
    g.lineBetween(x - 14, y, x - 5, y); g.lineBetween(x + 5, y, x + 14, y);
    g.lineBetween(x, y - 14, x, y - 5); g.lineBetween(x, y + 5, x, y + 14);
    g.fillCircle(x, y, 2);
  } else if (c === 'pause') {
    g.fillRect(x - 8, y - 9, 5, 18); g.fillRect(x + 3, y - 9, 5, 18);
  } else {
    g.fillRoundedRect(x - 8, y - 8, 16, 16, 2);
  }
}
// resume: a play triangle (the pause button turns into this while the selected mechs are held)
function playIcon(g: Phaser.GameObjects.Graphics, x: number, y: number, col: number) { g.fillStyle(col, 1); g.fillTriangle(x - 6, y - 10, x - 6, y + 10, x + 10, y); }

// The landscape HUD uses a square canvas button. Trace its rounded edge
// with the same pair of counterposed lights as the portrait SVG.
function jetLights(g: Phaser.GameObjects.Graphics, b: Btn, time: number, ready: boolean) {
  const half = b.w / 2, flat = half - 10, quarter = flat * 2 + 5 * Math.PI;
  const pos = (time % 2700) / 2700 * 4 * quarter;
  for (let n = 6; n >= 0; n--) {
    const d = pos + 4 * quarter - 2 * n, edge = Math.floor(d / quarter) % 4;
    const t = d % quarter, a = Math.max(0, t - 2 * flat) / 10;
    const x = t < 2 * flat ? t - flat : flat + 10 * Math.sin(a);
    const y = -flat - 10 * Math.cos(a);
    const dx = [x, -y, -x, y][edge], dy = [y, x, -y, -x][edge];
    g.fillStyle(n < 2 ? 0xf2fffa : 0x53ffd0, (1 - n / 8) * (ready ? 1 : .48));
    for (const sign of [-1, 1]) g.fillCircle(b.x + half + dx * sign, b.y + half + dy * sign, 2.2 - .14 * n);
  }
}

export class UI extends Phaser.Scene {
  g!: Phaser.GameObjects.Graphics;
  btns: Btn[] = []; downBtn: string | null = null;
  texts: Record<string, Phaser.GameObjects.Text> = {};
  mode: 'move' | 'attackmove' | 'fire' | 'ability' | 'ping' = 'move'; abUnit: Unit | null = null;
  // ability aiming: the current aim point in tiles, and whether it is a drag out of the card
  aim: { x: number; y: number } | null = null; dragCast = false; downAt = { x: 0, y: 0 };
  sysOpen = false; sysFor: Unit | null = null; dbgOpen = false; cardHold: { i: number; t: number; swept: number[]; done: boolean; moved?: boolean } | null = null; abPrev = [0, 0, 0]; abFlash = [0, 0, 0]; pingFlash = 0;
  attackNotice = false;
  toastT = 0; objLines: number[] = []; fpsOn = false; hintT = 9; W = 0; H = 0; stackTop = 0; rowH = 48;
  // Plan timeline: where it sits, its track, and whether a finger is scrubbing it
  tl = { x: 0, y: 0, w: 0, h: 0, t0: 0, t1: 0 }; scrub = false;
  portrait?: Portrait;
  beacons?: SpawnBeaconView;
  constructor() { super('ui'); }
  clearAim() { this.mode = 'move'; this.abUnit = null; this.aim = null; this.dragCast = false; }
  toggleEvade(u: Unit) {
    if (!u.alive || u.ability !== 'jump' || this.world.sim.result) return;
    u.evadeArmed = !u.evadeArmed;
    this.clearAim();
    this.toast(u.evadeArmed ? 'Auto-evade armed' : 'Auto-evade off');
  }
  private checkJetHold(p: Phaser.Input.Pointer) {
    if (!this.downBtn?.startsWith('ab') || this.dragCast || p.wasCanceled ||
        p.getDuration() < EVADE_HOLD_MS || Math.hypot(p.x - this.downAt.x, p.y - this.downAt.y) / DPR > 12) return;
    const u = this.world.sim.player[+this.downBtn.slice(2)];
    if (u?.ability !== 'jump' || !this.btn(this.downBtn).show()) return;
    this.downBtn = null; // Consume the release so it cannot also start a jump.
    this.toggleEvade(u);
  }
  toggleCard(i: number) {
    const w = this.world, u = w.sim.player[i];
    if (!u?.alive) return;
    const has = w.selected.includes(u);
    const next = has ? w.live().filter(q=>q!==u) : [...w.live(), u];
    if (!next.length) return;
    w.selectSquad(next);
    this.toast(u.name + (has ? ' dropped from the group' : ' added to the group'));
  }
  get world() { return this.scene.get('world') as World; }

  create() {
    this.beacons = undefined;
    this.clearAim(); this.scrub = false; this.cardHold = null; this.downBtn = null; this.toastT = 0;
    this.report = false; if (!this.world?.briefing) hideReport();
    this.cameras.main.setOrigin(0, 0).setZoom(DPR);
    this.g = this.add.graphics();
    const t = (k: string, size: number, color = '#e9ecef', align: 'left' | 'center' | 'right' = 'left') => {
      this.texts[k] = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: `${size}px`, color, align, fontStyle: '600' }).setResolution(this.game.renderer.type === Phaser.WEBGL ? DPR * 1.5 : 1);
      return this.texts[k];
    };
    t('reactor', 16, '#ff9578').setOrigin(.5,0).setPadding(13,7).setBackgroundColor('#10191e').setDepth(10).setVisible(false);
    t('fps', 12, '#9ba5af'); t('sal', 12, '#ffd07a'); t('toast', 15).setOrigin(0.5);
    t('approach', 13, '#0b0d0f').setOrigin(0.5).setVisible(false);
    for (let i = 0; i < 8; i++) { t(`ob${i}`, 12); t(`pin${i}`, 13, '#0b0d0f').setOrigin(0.5); }
    for (let i = 0; i < 3; i++) { t(`cn${i}`, 12); t(`cc${i}`, 10, '#9ba5af'); }
    t('all', 12).setOrigin(0.5); t('vent', 11, '#d7f5ff').setOrigin(0.5);
    // Plan timeline: lane names, the 0 and end times, the playhead time and an empty-plan note
    for (let i = 0; i < 3; i++) t(`tlN${i}`, 10, '#b6bfc8').setOrigin(0, 0.5);
    t('tlA', 9, '#8f99a3').setOrigin(0, 0); t('tlB', 9, '#8f99a3').setOrigin(1, 0); t('tlC', 10, '#ffc24a').setOrigin(0.5, 0); t('tlE', 11, '#b6bfc8').setOrigin(0.5);
    t('pausedFlag', 14, '#ffc663').setOrigin(0.5); t('mode', 15).setOrigin(0.5); t('slow', 15).setOrigin(0.5);
    t('banner', 16, '#e9ecef', 'center').setOrigin(0.5);
    t('hint', 14, '#e9ecef', 'center').setOrigin(0.5);

    t('sysT', 13); t('sysC', 14, '#b6bfc8').setOrigin(0.5); t('sysH', 11, '#b6bfc8', 'right').setOrigin(1, 0); t('sysF', 11, '#b6bfc8');
    for (let j = 0; j < 4; j++) { t(`sysQ${j}`, 10); t(`sysN${j}`, 12); t(`sysR${j}`, 11, '#b6bfc8'); t(`sysS${j}`, 11, '#b6bfc8', 'right').setOrigin(1, 0); }
    this.texts.hint.setText('Tap a card or mech to select, or All for the squad. Tap ground to move, an enemy to attack.\nDrag to draw a path. Hold a card to add or drop that mech, or slide across cards to pick several. Tap an objective to look at it.');
    if (this.world.mission === 'sandbox') this.texts.hint.setText(instructions(exercise()));
    this.hintT = this.scale.height > this.scale.width && this.world.mission === 'dustline' ? 0 : 9; this.mode = 'move';
    if(this.world.mission==='sandbox') this.hintT=this.scale.height>this.scale.width && window.innerHeight<640?0:5;
    if (this.world.sim.map.awareness) this.hintT=0;
    if (this.world.tut) { this.texts.hint.setText(this.world.tut.hint); this.hintT = this.world.mission==='repair' || this.world.mission==='garage' || this.world.briefing || this.world.air?.mode==='free' ? 0 : 14; }
    if (this.world.resumed) { this.hintT = 0; this.toast('Mission resumed where you left off'); }
    t('feedback', 12).setOrigin(0.5);
    t('tactical', 12).setOrigin(0.5);
    for(const id of ['range','resetSim','exitSim']) t(id,13,'#a0eeff').setOrigin(.5).setVisible(false);
    t('restart', 12).setOrigin(0.5); t('retreat', 12).setOrigin(0.5); t('fpsb', 12).setOrigin(0.5); t('errb', 12).setOrigin(0.5); t('sfx', 12).setOrigin(0.5); t('dbg', 16).setOrigin(0.5);
    for (let i = 0; i < 3; i++) t(`abS${i}`, 10, '#b6bfc8').setOrigin(0.5);
    t('pingS', 10, '#b6bfc8').setOrigin(0.5); this.pingFlash = 0;
    this.dbgOpen = false; this.sysFor = null; this.sysOpen = false; this.abFlash = [0, 0, 0]; this.abPrev = (this.world.sim?.player ?? []).map(u => u.abT);
    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => { this.scale.off('resize', this.layout, this); this.portrait?.destroy(); this.portrait = undefined; closeBehavior(); });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { this.downBtn = this.btnAt(p.x / DPR, p.y / DPR)?.id ?? null; if (this.downBtn !== 'sys' && this.downBtn !== 'sysp') this.sysOpen = false; this.downAt = { x: p.x, y: p.y }; this.dragCast = false;
      this.cardHold = this.downBtn?.startsWith('card') ? { i: +this.downBtn.slice(4), t: this.time.now, swept: [+this.downBtn.slice(4)], done: false } : null;
      // a touch on the timeline's track grabs the playhead; the button at its left end is a plain tap
      if (this.downBtn === 'tl' && p.x / DPR >= this.tl.t0 - 8 && this.world.fcSpan > 0) { this.scrub = true; this.scrubTo(p.x / DPR); }
    });
    // drag out of an ability chip onto the map: the preview follows the finger, release to use, back onto the cards to cancel
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.scrub && p.isDown) { this.scrubTo(p.x / DPR); return; }
      // sliding a finger across the squad cards selects every mech it passes over
      if (p.isDown) this.sweep(p);
      if (p.isDown && this.downBtn === 'ping') {
        if (!this.dragCast && Math.hypot(p.x - this.downAt.x, p.y - this.downAt.y) / DPR > 12 && this.world.sim.canPing()) { this.dragCast = true; this.mode = 'ping'; }
        if (this.dragCast) this.aim = this.isOver(p.x / DPR, p.y / DPR) ? null : this.world.aimPoint(p);
        return;
      }
      if (!p.isDown || !this.downBtn?.startsWith('ab')) return;
      if (!this.dragCast && Math.hypot(p.x - this.downAt.x, p.y - this.downAt.y) / DPR > 12) {
        const u = this.world.sim.player[+this.downBtn.slice(2)];
        if (u?.ability && ABILITY[u.ability].target && this.world.sim.canUse(u)) { this.dragCast = true; this.mode = 'ability'; this.abUnit = u; if (!this.world.selected.includes(u)) this.world.selected = [u]; }
      }
      if (this.dragCast) this.aim = this.isOver(p.x / DPR, p.y / DPR) ? null : this.world.aimPoint(p);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.scrub) { this.scrub = false; this.downBtn = null; return; }
      if (this.dragCast) {
        this.downBtn = null;
        const u = this.abUnit, ping = this.mode === 'ping';
        // The final pointer position can differ from the last move event.
        const a = this.world.aimPoint(p);
        this.clearAim();
        if (a && !this.isOver(p.x / DPR, p.y / DPR)) { if (ping) this.world.castPing(a.x, a.y); else if (u) this.world.castAt(u, a.x, a.y); }
        return;
      }
      this.checkJetHold(p);
      const ch = this.cardHold; this.cardHold = null;
      if (ch && (ch.done || ch.swept.length > 1 || ch.moved)) { this.downBtn = null; return; } // a hold or a slide already chose
      const b = this.btnAt(p.x / DPR, p.y / DPR);
      if (b && b.id === this.downBtn) b.on();
      this.downBtn = null;
    });
    this.input.keyboard?.on('keydown-SPACE', (event: KeyboardEvent) => {
      // Focused controls already handle Space via the browser's native click.
      if (event.repeat || (event.target instanceof Element && event.target.closest('button, input, textarea, select, [contenteditable]'))) return;
      if (!behaviorOpen() && !this.world.briefing && !this.world.sim.result) this.world.togglePause();
    });
  }

  layout() {
    this.W = this.scale.width / DPR; this.H = this.scale.height / DPR;
    this.cameras.main.setSize(this.scale.width, this.scale.height).setZoom(DPR);
    this.portrait?.destroy();
    this.portrait = undefined;
    this.cardHold = null; this.scrub = false; this.downBtn = null;
    // Browser controls can resize the canvas just as a guided jump opens.
    // Drop the old pointer position while keeping the landing ring armed.
    if (this.world.paused && this.world.coach?.groundMark === 'jump' &&
        this.mode === 'ability' && this.abUnit?.ability === 'jump' && !this.dragCast) this.aim = null;
    else this.clearAim();
    // Guided steps use the HTML coach for Continue and other required actions.
    if (this.world.air || this.world.sim.map.awareness || this.H > this.W || this.world.sim.map.watchRadar || this.world.mission === 'tut0' || this.world.mission === 'tut1' || this.world.mission === 'gateDrill' || this.world.mission === 'repair' || this.world.mission === 'garage' || this.world.mission === 'terminal' || this.world.mission === 'fortress' || this.world.mission === 'checkpoint') {
      for (const t of Object.values(this.texts)) t.setVisible(false);
      this.portrait = new Portrait(this);
    }
    const W = this.W, H = this.H, m = 14, l = m + SAFE.l, r = W - m - SAFE.r, b = H - m - SAFE.b;
    const end = () => !!this.world.sim?.result;
    // top right: speed, a battle clock toggle and a small debug button; the debug menu opens below them
    const top = m + SAFE.t, dbx = r - 36, pbx = dbx - 8 - 148, sbx = pbx - 8 - 52;
    // the bottom row (cards, All, commands, abilities) is placed every frame by row(), since what it holds changes
    this.btns = [
      ...['range','resetSim','exitSim'].map((id,i)=>({id,x:l+i*82,y:top+49,w:76,h:40,
        on:()=> i===0 ? this.configureRange() : i===1 ? this.restart() : this.toHangar(),
        show:()=>this.world.mission==='sandbox' && !end()})),
      // Plan pauses the battle: orders queue up and extra taps add waypoints. Execute runs it.
      { id: 'mode', x: pbx, y: top, w: 148, h: 40, on: () => { this.world.togglePause(); this.hintT = 0; }, show: () => !end() },
      { id: 'slow', x: sbx, y: top, w: 52, h: 40, on: () => this.world.cycleSpeed(), show: () => !end() },
      { id: 'debug', x: dbx - 4, y: top, w: 40, h: 40, on: () => { this.dbgOpen = !this.dbgOpen; }, show: () => !end() },
      // debug menu: restart, retreat (keeps damage and salvage so far), fps counter
      { id: 'restart', x: r - 150, y: top + 48, w: 150, h: 36, on: () => { this.dbgOpen = false; this.restart(); }, show: () => !end() && this.dbgOpen },
      { id: 'retreat', x: r - 150, y: top + 88, w: 150, h: 36, on: () => { this.dbgOpen = false; this.world.settle('retreat'); this.toHangar(); }, show: () => !end() && this.dbgOpen },
      { id: 'fps', x: r - 150, y: top + 128, w: 150, h: 36, on: () => { this.fpsOn = !this.fpsOn; }, show: () => !end() && this.dbgOpen },
      // last error the game recovered from (also copied to the clipboard, to paste into a bug report)
      { id: 'sfx', x: r - 150, y: top + 208, w: 150, h: 36, on: () => sfx.setEnabled(!sfx.enabled), show: () => !end() && this.dbgOpen },
      { id:'feedback', x:r-150, y:top+248, w:150, h:36, on:()=>{this.dbgOpen=false;feedback(this.game)}, show:()=>!end() && this.dbgOpen },
      { id: 'tactical', x: r - 150, y: top + 288, w: 150, h: 36, on: () => this.world.toggleTacticalPause(), show: () => !end() && this.dbgOpen && this.world.supportsTacticalPause },
      { id: 'err', x: r - 150, y: top + 168, w: 150, h: 36, on: () => this.showLastError(), show: () => !end() && this.dbgOpen },
      // Plan timeline across the top (placed each frame): drag along it to scrub the ghost forecast, tap its left button
      // to let it play on its own again
      { id: 'tl', x: 0, y: 0, w: 0, h: 0, on: () => { if (!this.world.fcHold) this.world.fcClock=forecastTime(this.world); this.world.fcHold = !this.world.fcHold; }, show: () => !end() && !!this.world.paused },
      // mech systems readout (one mech selected) and behavior sheet: icon buttons at the end of the row
      { id: 'sys', x: 0, y: 0, w: 0, h: 0, on: () => { this.sysOpen = !this.sysOpen; }, show: () => !end() && this.sysUnit() !== null },
      // the open readout itself: tap it to close
      { id: 'sysp', x: 0, y: 0, w: 0, h: 0, on: () => { this.sysOpen = false; }, show: () => !end() && this.sysOpen && this.sysUnit() !== null },
      { id: 'beh', x: 0, y: 0, w: 0, h: 0, on: () => this.openBeh(), show: () => !end() && this.world.live().some(u => !!u.beh) },
      ...[0, 1, 2].map(i => ({ id: `card${i}`, x: 0, y: 0, w: 0, h: 0, on: () => this.onCard(i), show: () => !end() && !!this.world.sim?.player[i] })),
      { id: 'allbtn', x: 0, y: 0, w: 0, h: 0, on: () => { this.world.selectSquad(this.world.sim.player.filter(u => u.alive)); }, show: () => !end() },
      // objective list rows: tap one to look at that site
      ...[0, 1, 2, 3].map(i => ({ id: `obrow${i}`, x: l, y: m + SAFE.t + 4 + i * 18, w: 240, h: 18, on: () => this.lookAt(i), show: () => !end() && this.objLines[i] !== undefined })),
      // command bar: tap an icon, then tap the map. Stop acts at once.
      ...CMDS.map(c => ({ id: c, x: 0, y: 0, w: 0, h: 0, on: () => this.cmd(c), show: () => !end() })),
      // ability buttons follow the commands: only the selected mechs' abilities (laid out each frame)
      ...[0, 1, 2].map(i => ({ id: `ab${i}`, x: 0, y: 0, w: 0, h: 0, on: () => this.onAbility(i), show: () => { const u = this.world.sim?.player[i]; return !end() && !!u?.alive && !!u.ability && this.world.selected.includes(u); } })),
      { id: 'vent', x: 0, y: 0, w: 0, h: 0, on: () => this.emergencyVent(this.world.live()), show: () => !end() && this.ventAllowed() && this.world.live().some(u => this.world.sim.canVent(u)) },
      // satellite ping: a squad ability, always at the end of the row (not on maps without fog)
      { id: 'ping', x: 0, y: 0, w: 0, h: 0, on: () => this.onPing(), show: () => !end() && !!this.world.sim && !this.world.sim.map.reveal },
    ];
    const T = this.texts;
    T.fps.setPosition(sbx - 60, top + 12);
    const sb = this.btn('slow');
    T.slow.setPosition(sb.x + sb.w / 2, sb.y + sb.h / 2);
    T.hint.setWordWrapWidth(Math.min(620, W - 56)).setX(W / 2);
    T.banner.setPosition(W / 2, 78 + SAFE.t);
  }

  // The whole HUD sits in one row along the bottom: squad cards, All, the commands, the selected mechs' abilities, the
  // satellite ping, then the systems readout and behavior buttons. Cards and buttons shrink together to fit the width;
  // only a screen too narrow for that (a portrait phone) puts the buttons on a second row above the cards.
  row() {
    const W = this.W, m = 10, l = m + SAFE.l, r = W - m - SAFE.r, b = this.H - m - SAFE.b, gap = 4, aw = 40;
    const ids = [...CMDS, 'vent', 'ab0', 'ab1', 'ab2', 'ping', 'sys', 'beh'].filter(id => this.btn(id).show());
    for (const id of ['vent', 'ab0', 'ab1', 'ab2', 'ping', 'sys', 'beh']) if (!ids.includes(id)) this.btn(id).w = 0;
    const n = ids.length, extra = 10; // a little more space between the squad and the commands
    const cwFor = (s: number) => Math.min(108, (r - l - 3 * gap - aw - extra - n * (s + gap)) / 3);
    let s = 48; while (s > 38 && cwFor(s) < 92) s -= 2;
    let cw = cwFor(s), two = false;
    if (cw < 74) { two = true; s = 44; cw = Math.min(108, (r - l - 3 * gap - aw) / 3); }
    const h = this.rowH = Math.max(s, 48), y = b - h;
    for (let i = 0; i < 3; i++) Object.assign(this.btn(`card${i}`), { x: l + i * (cw + gap), y, w: cw, h });
    Object.assign(this.btn('allbtn'), { x: l + 3 * (cw + gap), y, w: aw, h });
    let x = two ? l : l + 3 * (cw + gap) + aw + gap + extra; const by = two ? y - 8 - s : y + (h - s) / 2;
    for (const id of ids) { Object.assign(this.btn(id), { x, y: by, w: s, h: s }); x += s + gap; }
    this.stackTop = Math.min(y, by);
  }
  // Plan timeline, the main thing at the top while planning: one lane per mech with orders, showing how long its plan
  // runs, each waypoint it reaches (green), when it first comes in range of a known enemy (orange) and when it uses an
  // ability (cyan). The amber playhead is
  // the ghost forecast's clock: it sweeps on its own, or drag it to look at any moment. Returns where the space below starts.
  timeline(panel: (x: number, y: number, w: number, h: number, a?: number) => void, xw: number, yn: number): number | undefined {
    const w = this.world, T = this.texts, g = this.g, q = this.btn('tl');
    const keys = ['tlA', 'tlB', 'tlC', 'tlE', 'tlN0', 'tlN1', 'tlN2'];
    for (const k of keys) T[k].setVisible(false);
    if (!q.show()) { q.w = 0; this.scrub = false; return undefined; }
    const narrow = this.W < 600, x = narrow ? 14 + SAFE.l : xw, y = narrow ? yn : 14 + SAFE.t;
    const right = narrow ? this.W - 14 - SAFE.r : this.btn('slow').x - 10, ww = Math.max(180, right - x);
    const units = w.sim.player.slice(0,3), span = w.fcSpan, lanes = Math.max(1, units.length), h = Math.max(44, 8 + lanes * 13 + 14);
    Object.assign(q, { x, y, w: ww, h });
    const t0 = x + 88, t1 = x + ww - 14; this.tl = { x, y, w: ww, h, t0, t1 };
    panel(x, y, ww, h, 0.9);
    g.fillStyle(0xffc24a); g.fillRect(x, y + 6, 3, h - 12);
    // play / hold: amber play triangle while held at a moment, pause bars while it sweeps on its own
    const bx = x + 22, bc = y + h / 2;
    if (span > 0) {
      g.fillStyle(0x1c2126, 1); g.fillCircle(bx, bc, 13); g.lineStyle(1, w.fcHold ? 0xffc24a : 0x3a424b); g.strokeCircle(bx, bc, 13);
      if (w.fcHold) { g.fillStyle(0xffc24a); g.fillTriangle(bx - 4, bc - 6, bx - 4, bc + 6, bx + 6, bc); }
      else { g.fillStyle(0xc9cfd4); g.fillRect(bx - 5, bc - 5, 3.5, 10); g.fillRect(bx + 1.5, bc - 5, 3.5, 10); }
    }
    if (span <= 0) {
      T.tlE.setVisible(true).setPosition(x + ww / 2, bc).setText('PLAN  ·  Tap the map to give orders, then tap EXECUTE.');
      return y + h + 6;
    }
    const tc = forecastTime(w), px = t0 + (t1 - t0) * tc / span, sel = w.live();
    const tx = (t: number) => t0 + (t1 - t0) * Math.min(1, t / span);
    // second ticks: every 5s (10s on long plans)
    const step = span > 40 ? 10 : 5, ay = y + 8 + lanes * 13;
    g.fillStyle(0x4a525a, 1);
    for (let t = step; t < span; t += step) g.fillRect(tx(t) - 0.5, ay - 2, 1, 4);
    units.forEach((u,i) => {
      const f=w.fc.find(f=>f.u===u) ?? {u,end:0,marks:[]};
      const ly = y + 8 + i * 13, mine = sel.includes(f.u), al = mine ? 1 : 0.6;
      T[`tlN${i}`].setVisible(true).setPosition(x + 40, ly + 4).setText(f.u.name.slice(0, 7)).setColor(mine ? '#e9ecef' : '#8f99a3');
      g.fillStyle(0x23292f, 1); g.fillRect(t0, ly + 1, t1 - t0, 6);
      g.fillStyle(0xd8f6ff, 0.28 * al); g.fillRect(t0, ly, tx(f.end) - t0, 8);
      g.fillStyle(0xd8f6ff, 0.7 * al); g.fillRect(t0, ly, Math.min(tx(f.end), px) - t0, 8);
      g.fillStyle(0xd8f6ff, 0.9 * al); g.fillRect(tx(f.end) - 1, ly - 2, 2, 12);
      for (const m of f.marks) {
        if (m.k === 'engage') { g.fillStyle(0xff7a4a, al); g.fillRect(tx(m.t) - 1.5, ly - 2, 3, 12); }
        else if (m.k === 'ability') { g.fillStyle(0x7fdcff, al); g.fillCircle(tx(m.t), ly + 4, 4); }
        else if (m.k === 'way') {
          // waypoint: a green diamond, the same green as the route's waypoint rings on the map
          const wx = tx(m.t), wy = ly + 4;
          g.fillStyle(0x0f1215, 1); g.fillTriangle(wx - 6, wy, wx, wy - 6, wx + 6, wy); g.fillTriangle(wx - 6, wy, wx, wy + 6, wx + 6, wy);
          g.fillStyle(0x8fe388, al); g.fillTriangle(wx - 4.5, wy, wx, wy - 4.5, wx + 4.5, wy); g.fillTriangle(wx - 4.5, wy, wx, wy + 4.5, wx + 4.5, wy);
        }
      }
      for (const a of shotTicks(w.outlook,u.id,'Key')) {
        g.fillStyle(0x74edff,al); g.fillRect(tx(a.t)-1,ly+5,2,5);
      }
      for (const a of w.outlook?.shifts ?? []) if (a.target===u.id && a.t>0) {
        g.fillStyle(0xff514b,al); g.fillRect(tx(a.t)-1,ly-1,2,10);
      }
      for (const a of w.outlook?.openings ?? []) if (a.actor===u.id) {
        g.fillStyle(0xffc24a,al); g.fillCircle(tx(a.t),ly+4,3);
      }
    });
    const near = (a: number) => Math.abs(px - a) < 30;
    T.tlA.setVisible(!near(t0)).setPosition(t0, ay + 1).setText('0s');
    T.tlB.setVisible(!near(t1)).setPosition(t1, ay + 1).setText(`${span < 10 ? span.toFixed(1) : Math.round(span)}s`);
    // playhead
    g.fillStyle(0xffc24a, 1); g.fillRect(px - 1, y + 4, 2, ay - y - 2);
    g.fillTriangle(px - 5, y + 2, px + 5, y + 2, px, y + 8);
    if (this.scrub) { g.lineStyle(2, 0xffc24a, 0.5); g.strokeCircle(px, ay - 4, 9); }
    T.tlC.setVisible(true).setPosition(Phaser.Math.Clamp(px, t0 + 10, t1 - 10), ay).setText(`${tc.toFixed(1)}s`);
    return y + h + 6;
  }
  // put the forecast clock where the finger is on the timeline track, and hold it there
  scrubTo(x: number) {
    const w = this.world, k = Phaser.Math.Clamp((x - this.tl.t0) / Math.max(1, this.tl.t1 - this.tl.t0), 0, 1);
    w.fcHold = true; w.fcClock = k * w.fcSpan;
  }
  showLastError() {
    const all = lastErrors();
    if (!all.length) { this.toast('No errors logged'); return; }
    this.toast(all[0].split('\n').slice(0, 2).join('\n').slice(0, 220) + '\n(copied)');
    navigator.clipboard?.writeText(all.join('\n\n')).catch(() => {});
  }
  toast(msg: string, kind?:'attack') {
    this.attackNotice=kind==='attack';
    this.texts.toast.setText(msg);
    this.toastT=3.2;
  }
  lookAt(i: number) {
    const o = this.world.sim.objectives[this.objLines[i]]; if (!o) return;
    const point=this.world.sim.objectivePoint(o);
    if(!point) { this.toast('Scout to locate the target'); return; }
    const s = toScreen(point.x, point.y); this.world.cameras.main.pan(s.x, s.y, 350, 'Sine.easeOut');
  }
  btn(id: string) { return this.btns.find(b => b.id === id)!; }
  btnAt(x: number, y: number) { if (this.portrait) return undefined; return this.btns.find(b => b.show() && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h); }
  isOver(x: number, y: number) { return this.portrait ? this.portrait.covers(x,y) : !!this.btnAt(x, y); }
  // a finger held on the cards: every card it slides onto joins the selection
  sweep(p: Phaser.Input.Pointer) {
    const ch = this.cardHold; if (!ch || ch.done) return;
    if (Math.hypot(p.x - this.downAt.x, p.y - this.downAt.y) / DPR > 10) ch.moved = true;
    const id = this.btnAt(p.x / DPR, p.y / DPR)?.id;
    if (id?.startsWith('card') && !ch.swept.includes(+id.slice(4))) {
      ch.swept.push(+id.slice(4));
      const sel = ch.swept.map(k => this.world.sim.player[k]).filter(u => u?.alive);
      if (sel.length) this.world.selectSquad(sel);
    }
  }
  sysUnit() { const sel = this.world.selected.filter(u => u.alive); return sel.length === 1 ? sel[0] : null; }
  onCard(i: number) {
    const w = this.world, u = w.sim.player[i];
    if (!u || !u.alive) return;
    if (w.selected.length === 1 && w.selected[0] === u) w.centerOnSel(); else w.selectSquad([u]);
  }
  onAbility(i: number) {
    const w = this.world, u = w.sim.player[i];
    if (!u || !u.alive || !u.ability) return;
    if (this.mode === 'ability' && this.abUnit === u) { this.mode = 'move'; this.abUnit = null; return; }
    if (!w.sim.canUse(u)) return;
    if (!ABILITY[u.ability].target) { if (w.castAt(u, u.x, u.y)) this.toast(`${ABILITY[u.ability].name}: ${ABILITY[u.ability].desc}`); return; }
    this.mode = 'ability'; this.abUnit = u; this.aim = null;
    if (!w.selected.includes(u)) w.selectSquad([u]);
  }
  onPing() {
    if (this.mode === 'ping') { this.mode = 'move'; this.aim = null; return; }
    const sim = this.world.sim;
    if (!sim.canPing()) { this.toast(sim.ping.left <= 0 ? 'No satellite pings left this mission' : `Satellite ping recharging: ${Math.ceil(sim.ping.cd)}s`); return; }
    this.mode = 'ping'; this.abUnit = null; this.aim = null;
  }
  // Do not introduce thermal controls before the guided heat lesson.
  ventAllowed() { return !this.world.tut?.coach || !!this.world.coach?.heat || !!this.world.coach?.free; }
  emergencyVent(mechs: Unit[]) {
    const w = this.world;
    if (!this.ventAllowed() || w.briefing || w.sim.result) return;
    const vented = mechs.filter(u => w.sim.ventHeat(u));
    if (vented.length) { this.clearAim(); this.mode = 'move'; this.toast(`${vented.length > 1 ? 'Squad' : vented[0].name}: emergency vent. Resuming automatically.`); }
  }
  allHeld() {
    const sel=this.world.live();
    // Guided Open Fire steps explicitly ask for immediate release. Keep the
    // button consistent with those instructions even after a target tap.
    const guided=this.world.coach?.btn==='pause';
    return sel.some(u=>u.weapons.length) && sel.every(u=>!u.weapons.length || u.held ||
      (u.holdFire && (guided || !firePending(u))));
  }
  cmd(c: Cmd) {
    const w = this.world;
    if (c === 'stop') { w.stopSelected(); this.clearAim(); this.mode = 'move'; return; }
    if (c==='pause') {
      const on=!this.allHeld();
      const units=w.live();
      const pending=units.some(firePending);
      for (const u of units) if (u.weapons.length) w.sim.setHoldFire(u,on);
      if(pending)this.toast(on?'Hold Fire stays on.':'Hold Fire off.', 'attack');
      this.mode='move';
      return;
    }
    this.mode = this.mode === c ? 'move' : c;
  }
  // behavior sheet for the squad, opened on the selected mech; the game pauses while it is up
  openBeh() {
    // programs the selected mechs (together, if several are selected)
    const w = this.world, mechs = w.live().filter(u => u.beh);
    if (!mechs.length) return;
    // set the flag directly: setPaused would drop routes being planned in plan mode
    const was = w.paused; w.paused = true;
    openBehavior({
      mechs: mechs.map(u => ({ name: u.name, cls: u.cls, beh: { ...u.beh! }, weapons: u.weapons })),
      onChange: b => {
        for (const u of mechs) {
          // switched on while it stands in cover: that is the cover it sticks to
          const stuck = w.sim.sticks(u);
          u.beh = { ...b }; u.repath = 0; u.mv = '';
          if (!stuck && w.sim.sticks(u) && !u.path.length && !u.jump) w.sim.settle(u);
          // remembered for the next mission too
          if (!w.tut && w.mission !== 'sandbox') {
            const r = campaign().roster[u.roster]; if (r) r.beh = { ...b };
          }
        }
        if (!w.tut && w.mission !== 'sandbox') saveCampaign();
      },
      onClose: () => { w.paused = was; },
    });
  }
  report = false;
  configureRange() {
    if(this.world.mission!=='sandbox')return;
    const w=this.world, was=w.paused;
    w.paused=true;
    const start=()=>{lab.drill=undefined;this.restart();};
    const cancel=()=>{if(!document.hidden)w.paused=was;};
    const setup=()=>openRangePanel(start,cancel,!w.sim.result,'current');
    if(!w.sim.map.awareness && exercise().mission==='roost'){
      openRoostPicker(start,{cancel,setup,active:exercise().solo,inProgress:!w.sim.result && w.sim.time>0});
    } else setup();
  }
  toHangar() {
    coverGame(this.game,false);
    hideReport();
    if(this.world.mission==='sandbox') missionStore.practice=false;
    else if (missionStore.linkedTraining) missionStore.linkedTraining = null;
    else saveStore.clear();
    this.world.scene.stop(); this.scene.stop(); this.scene.start('hangar');
  }
  showHint() { if (this.texts?.hint) this.hintT = 14; }
  restart() {
    // Keep uncoached retries local to this mission. A fresh deployment from
    // the hangar still uses the regular lesson.
    if(this.world.air?.start==='free')this.world.nextAirMode??='free';
    if(this.world.mission!=='sandbox'){
      if(!this.world.tst.reviewed)milestone(this.world.mission+'.retry');
      saveStore.clear();
    }
    coverGame(this.game,false); hideReport();
    if(this.world.mission==='sandbox'){
      // Switching drills may preload new assets. Build the HUD from the new
      // squad and mode only after the simulation exists, as on garage entry.
      const world=this.world;
      this.scene.stop();
      world.events.once(Phaser.Scenes.Events.CREATE,()=>world.scene.launch('ui'));
      world.scene.restart();
      return;
    }
    this.world.scene.restart(); this.scene.restart();
  }

  update(t: number, dms: number) { guard('ui', () => this.frame(t, dms), m => this.toast(m)); }
  frame(_t: number, dms: number) {
    const w = this.world, sim = w.sim; if (!sim) return;
    const g = this.g, T = this.texts; g.clear();
    const panel = (x: number, y: number, ww: number, h: number, a = 0.84) => { g.fillStyle(0x0f1215, a); g.fillRoundedRect(x, y, ww, h, 6); g.lineStyle(1, 0x2f363d, 1); g.strokeRoundedRect(x, y, ww, h, 6); };
    // the HUD clears as soon as the mission is decided; the end screen waits for the outro
    const end = sim.result;
    // A dedicated notice avoids overwriting mission objectives or heat warnings.
    const notice=T.reactor;
    notice.setVisible(w.reactorNoticeTime>0&&!sim.over);
    if(notice.visible) {
      notice.setText(w.reactorNotice.toUpperCase()).setX(this.W/2)
        .setAlpha(Math.min(1,w.reactorNoticeTime/.32)).setScale(Math.min(1,(this.W-28)/notice.width));
    }
    // paused banner
    if (this.mode === 'ability' && (!this.abUnit?.alive || !sim.canUse(this.abUnit))) { this.mode = 'move'; this.abUnit = null; this.aim = null; this.dragCast = false; }
    if (this.mode === 'ping' && !sim.canPing()) { this.mode = 'move'; this.aim = null; this.dragCast = false; }
    const AB = this.abUnit?.ability ? ABILITY[this.abUnit.ability] : null;
    const how = this.dragCast ? 'Release to use it. Drag back onto the buttons to cancel.' : 'Touch and hold the map to aim, release to use. Tap the icon again to cancel.';
    const prompt = this.mode === 'ping' ? `${PING.name} (${sim.ping.left} left): ${PING.desc}\n${how}` : this.mode === 'ability' && AB ? `${AB.name}: ${AB.desc}\n${how}` : this.mode === 'fire' ? 'Force fire: tap a building or the ground' : this.mode === 'attackmove' ? 'Attack-move: tap where to go' : '';
    if (this.portrait) {
      this.portrait.frame(_t, dms / 1000, prompt);
      if(notice.visible)notice.setY(this.portrait.lossNoticeTop());
      this.battlefield(this.portrait.mapTop, 0, 0, 0, 0);
      this.finish();
      return;
    }
    if (!sim.result) this.row();
    if (this.input.activePointer.isDown) this.checkJetHold(this.input.activePointer);
    T.fps.setText(`${Math.round(this.game.loop.actualFps)} fps`).setVisible(this.fpsOn && !sim.result);
    // objectives: one row each, extraction appears once it opens; salvage below
    const objs = sim.objectives, rows = objs.map((o, k) => k).filter(k => objs[k].active || objs[k].done);
    this.objLines = rows;
    const objW = 240, ox = 14 + SAFE.l, oy = 14 + SAFE.t, oh = 10 + rows.length * 18 + 16;
    panel(ox, oy, objW, oh);
    g.fillStyle(w.mission==='sandbox' ? 0x75d9ff : 0xff5a36); g.fillRect(ox, oy + 8, 3, oh - 16);
    for (let i = 0; i < 8; i++) {
      const tx = T[`ob${i}`], k = rows[i]; tx.setVisible(k !== undefined && !end);
      if (k === undefined || end) continue;
      const o = objs[k], y = oy + 4 + i * 18;
      const prog = o.kind === 'destroy' || o.kind === 'kill' ? `  ${o.prog}/${o.need}` : o.kind === 'hold' || o.kind === 'extract' ? (o.prog > 0 && !o.done ? `  ${Math.ceil(o.need - o.prog)}s` : '') : '';
      tx.setPosition(ox + 28, y + 1).setText(`${o.optional ? 'Optional: ' : ''}${o.name}${prog}`).setColor(o.done ? '#7d878f' : o.optional ? '#9fd8ff' : '#e9ecef');
      const col = o.kind === 'extract' ? 0x8fe388 : o.optional ? 0x7fdcff : 0xffc24a;
      g.lineStyle(1.5, col); g.strokeRect(ox + 11, y + 4, 10, 10);
      if (o.done) { g.lineStyle(2, 0x8fe388); g.lineBetween(ox + 12, y + 9, ox + 16, y + 12); g.lineBetween(ox + 16, y + 12, ox + 23, y + 2); }
    }
    const isSb = w.mission === 'sandbox', clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    if(isSb && !end) {
      const c=exercise();
      T.ob0.setColor('#99edff').setText('SIM  /  '+rangeHeading(c));
      for(const [id,label] of [['range',c.mission==='roost'?'Mechs':'Setup'],['resetSim','Reset'],['exitSim','Exit']]) {
        const b=this.btn(id);panel(b.x,b.y,b.w,b.h);
        T[id].setVisible(true).setText(label).setPosition(b.x+b.w/2,b.y+b.h/2);
      }
    } else for(const id of ['range','resetSim','exitSim'])T[id].setVisible(false);
    T.sal.setVisible(!end).setPosition(ox + 28, oy + 4 + rows.length * 18 + 2).setText(isSb ? rangeReadout(sim,exercise(),clock(sim.time)) : w.tut ? `Salvage ${sim.salvage} / ${w.tst.salvageMax ?? 0}   Ratio ${sim.taken > 0 ? (sim.dealt / sim.taken).toFixed(1) + 'x' : sim.dealt > 0 ? 'clean' : '-'}` : `Salvage ${sim.salvage}`);
    g.fillStyle(isSb ? 0xffb050 : 0xffd07a); g.fillRect(ox + 12, oy + 4 + rows.length * 18 + 6, 8, 8);
    let topY = this.W < 600 ? oy + oh + 6 : 14 + SAFE.t;
    topY = this.timeline(panel, ox + objW + 10, oy + oh + 6) ?? topY;
    T.banner.setY(topY + 18);
    // toast under the banner
    this.toastT -= dms / 1000;
    T.toast.setVisible(this.toastT > 0 && !end).setAlpha(Math.min(1, this.toastT)).setPosition(this.W / 2, topY + 58);
    if (T.toast.visible) panel(this.W / 2 - T.toast.width / 2 - 14, T.toast.y - 17, T.toast.width + 28, 34, 0.9 * Math.min(1, this.toastT));
    this.battlefield(topY, ox, oy, objW, oh);
    T.banner.setVisible(!end && (!!prompt || (!w.paused && w.speed < 1))).setText(prompt || 'Slow motion');
    // banner sits in the free space right of the objective panel (below it on narrow screens)
    const under = this.W < 600 || this.btn('tl').show(), bL = this.W < 600 ? 14 + SAFE.l : under ? this.tl.x : 14 + SAFE.l + 240 + 12, bR = this.W < 600 ? this.W - 14 : under ? this.tl.x + this.tl.w : this.W - 14 - SAFE.r - 268;
    T.banner.setWordWrapWidth(Math.min(560, bR - bL - 28)).setFontSize(this.mode === 'ability' || this.mode === 'ping' ? 14 : 16).setX((bL + bR) / 2).setY(T.banner.y + T.banner.height / 2 - 18);
    if (T.banner.visible) { panel(T.banner.x - T.banner.width / 2 - 14, T.banner.y - T.banner.height / 2 - 9, T.banner.width + 28, T.banner.height + 18, 0.9); }
    if(notice.visible)notice.setY(Math.max(70+SAFE.t, T.toast.visible ? T.toast.y+23 : 0,
      T.banner.visible ? T.banner.y+T.banner.height/2+15 : 0));
    // debug button (small circle, top right) and its menu
    const db = this.btn('debug');
    T.dbg.setVisible(!end).setText('⋯').setPosition(db.x + db.w / 2, db.y + db.h / 2 - 2).setColor(this.dbgOpen ? '#0b0d0f' : '#9ba5af');
    if (!end) { g.fillStyle(this.dbgOpen ? 0xc9cfd4 : 0x0f1215, this.dbgOpen ? 1 : 0.7); g.fillCircle(db.x + db.w / 2, db.y + db.h / 2, 15); g.lineStyle(1, 0x3a424b); g.strokeCircle(db.x + db.w / 2, db.y + db.h / 2, 15); }
    const items: [string, string][] = [['restart', isSb?'Reset drill':'Restart mission'], ['retreat', isSb?'Exit simulator':'Retreat to hangar'], ['fpsb', this.fpsOn ? 'Hide fps counter' : 'Show fps counter'], ['errb', 'Last error'], ['sfx', sfx.enabled ? 'Mute sound effects' : 'Enable sound effects']];
    items.push(['feedback','Submit feedback'], ['tactical', 'Tactical pause · ' + (w.tacticalPause ? 'On' : 'Off')]);
    for (const [k, label] of items) {
      const q = this.btn(k === 'fpsb' ? 'fps' : k === 'errb' ? 'err' : k);
      T[k].setVisible(q.show()).setText(label).setPosition(q.x + q.w / 2, q.y + q.h / 2);
      if (q.show()) panel(q.x, q.y, q.w, q.h, 0.92);
    }
    // State sits outside the control. The icon and verb describe the action.
    const mode = this.btn('mode'), sb = this.btn('slow');
    const cx = mode.x + mode.w / 2, cy = mode.y + mode.h / 2;
    const flag = !end && w.paused && !this.dbgOpen && !w.briefing;
    T.pausedFlag.setVisible(flag).setText('PAUSED').setPosition(cx + 10, cy + 40);
    T.mode.setVisible(!end).setText(w.paused ? 'EXECUTE' : 'PAUSE').setColor('#10191e').setPosition(cx + 10, cy);
    T.slow.setVisible(!end).setText(w.speedLabel).setColor(w.speed < 1 ? '#7fdcff' : w.speed > 1 ? '#f6c471' : '#eef1f4');
    if (!end) {
      g.fillStyle(w.paused ? 0xa5dca3 : 0xf6c471, 1);
      g.fillRoundedRect(mode.x, mode.y, mode.w, mode.h, 6);
      const ix = cx - T.mode.width / 2 - 6;
      g.fillStyle(0x10191e);
      if (w.paused) g.fillTriangle(ix-5, cy-7, ix-5, cy+7, ix+6, cy);
      else { g.fillRect(ix-6, cy-7, 4, 14); g.fillRect(ix+2, cy-7, 4, 14); }
      if (flag) {
        g.fillStyle(0x10191e, .97); g.fillRoundedRect(cx-58, cy+25, 116, 30, 4);
        g.lineStyle(1.5, 0xffc663); g.strokeRoundedRect(cx-58, cy+25, 116, 30, 4);
        g.fillStyle(0xffc663); g.fillRect(cx-38, cy+33, 4, 14); g.fillRect(cx-30, cy+33, 4, 14);
      }
      panel(sb.x, sb.y, sb.w, sb.h, 0.9);
      if (w.speed !== 1) { g.lineStyle(2, w.speed < 1 ? 0x7fdcff : 0xf6c471); g.strokeRoundedRect(sb.x, sb.y, sb.w, sb.h, 6); }
    }
    // squad cards: paper-doll armor on the left, name and status, then armor and heat bars and one reload bar per weapon
    // in its class colour (bright = ready, dim and filling = reloading, red hatching = destroyed)
    for (let i = 0; i < 3; i++) {
      const u: Unit | undefined = sim.player[i], cb = this.btn(`card${i}`);
      const vis = !end && !!u;
      T[`cn${i}`].setVisible(vis); T[`cc${i}`].setVisible(vis);
      if (!vis || !u) continue;
      panel(cb.x, cb.y, cb.w, cb.h, u.alive ? 0.86 : 0.5);
      if (w.selected.includes(u) && u.alive) { g.lineStyle(2, 0x8fe388); g.strokeRoundedRect(cb.x, cb.y, cb.w, cb.h, 6); }
      const k = Math.min(1, (cb.h - 10) / 35), tx = cb.x + 7 + 24 * k + 6, bw = cb.x + cb.w - 6 - tx;
      T[`cn${i}`].setPosition(tx, cb.y + 3).setText(u.name).setAlpha(u.alive ? 1 : 0.5);
      // a lost weapon replaces the class line: "AC OFF" (what used to sit in the weapon strip)
      const offW = u.weapons.filter(wp => wp.off || wp.rest).map(wp => `${wp.short ?? SH[wp.name] ?? wp.name.slice(0, 3)} OFF`).join(' ');
      T[`cc${i}`].setPosition(tx, cb.y + 17).setText(!u.alive ? 'Destroyed' : u.shutdown > 0 ? `${u.ventFrom === undefined ? 'Shutdown' : 'Vent'} ${Math.ceil(u.shutdown)}s` : u.heat >= OVERHEAT.full ? 'HEAT FULL' : u.hot ? 'Overheating' : u.held ? 'Waiting' : firePending(u) ? 'Fire queued' : u.holdFire ? 'Fire held' : offW || (w.sim.sticking(u) && w.sim.atPost(u) ? 'In cover' : u.cls)).setColor(!u.alive ? '#ff5a36' : u.held ? '#ffc24a' : offW ? '#ff7a5a' : '#9ba5af');
      if (u.parts) {
        const dx = cb.x + 6, dy = cb.y + (cb.h - 35 * k) / 2;
        const box: Record<string, number[]> = { la: [0, 3, 6, 14], t: [7, 0, 10, 18], ra: [18, 3, 6, 14], ll: [6, 19, 5, 16], rl: [13, 19, 5, 16] };
        for (const [kk, [x, y, ww, hh]] of Object.entries(box)) {
          const p = u.parts[kk as keyof typeof u.parts], f = p.hp / p.max;
          g.fillStyle(f <= 0 ? 0x2a2e33 : f > 0.66 ? 0x8fe388 : f > 0.33 ? 0xffc24a : 0xff5a36); g.fillRect(dx + x * k, dy + y * k, ww * k, hh * k);
        }
      }
      if (!u.alive) continue;
      const yb = cb.y + cb.h - 19;
      g.fillStyle(0x000000, 0.6); g.fillRect(tx, yb, bw, 4); g.fillRect(tx, yb + 6, bw, 3);
      const f = u.hp / u.maxHp; g.fillStyle(f > 0.35 ? 0x8fe388 : 0xffc24a); g.fillRect(tx, yb, bw * f, 4);
      const ht = Math.min(1, u.heat / OVERHEAT.full); g.fillStyle(ht > 0.8 ? 0xff5a36 : 0xff9a40); g.fillRect(tx, yb + 6, bw * ht, 3);
      const nw = Math.max(1, Math.min(4, u.weapons.length)), ww = (bw - (nw - 1) * 3) / nw;
      u.weapons.slice(0, 4).forEach((wp, j) => {
        const x = tx + j * (ww + 3), y = yb + 12;
        if (wp.off) { offBar(g, x, y, ww, 5); return; }
        if (wp.rest) { g.lineStyle(1, 0x7d878f, 0.8); g.strokeRect(x, y, ww, 5); return; }
        const rf = Math.max(0, Math.min(1, wp.charge ? chargeFraction(wp,sim.tick) : 1 - wp.t / wp.cd)), ready = rf >= 1;
        g.fillStyle(0x000000, 0.6); g.fillRect(x, y, ww, 5);
        g.fillStyle(KC[wp.kind], ready ? 1 : 0.45); g.fillRect(x, y, ww * rf, 5);
      });
    }
    // holding a card adds that mech to the selection, or drops it (never leaving nobody selected)
    { if (this.cardHold && this.input.activePointer.isDown) this.sweep(this.input.activePointer);
      const ch = this.cardHold;
      if (ch && !ch.done && ch.swept.length === 1 && !ch.moved) {
        const k = (this.time.now - ch.t) / 380, cb = this.btn(`card${ch.i}`);
        if (k >= 1) {
          ch.done = true; this.toggleCard(ch.i);
        } else if (k > 0.25) { g.fillStyle(0x8fe388, 0.25); g.fillRect(cb.x, cb.y + cb.h - 4, cb.w * k, 4); }
      }
    }
    const ab = this.btn('allbtn');
    T.all.setVisible(!end).setText('All').setPosition(ab.x + ab.w / 2, ab.y + ab.h / 2 + 8);
    if (!end) {
      const allSel = sim.player.filter(u => u.alive).every(u => w.selected.includes(u));
      panel(ab.x, ab.y, ab.w, ab.h, 0.86);
      if (allSel) { g.lineStyle(2, 0x8fe388); g.strokeRoundedRect(ab.x, ab.y, ab.w, ab.h, 6); }
      g.fillStyle(0xc9cfd4); for (let k = 0; k < 3; k++) g.fillCircle(ab.x + ab.w / 2 - 9 + k * 9, ab.y + ab.h / 2 - 7, 2.5);
    }
    // command bar
    for (const c of CMDS) {
      const b = this.btn(c); if (!b.show()) continue;
      if (c === 'pause') {
        // Show Open Fire when all selected mechs are holding fire.
        const res = this.allHeld();
        g.fillStyle(res ? 0x2a2312 : 0x15181b, 0.88); g.fillRoundedRect(b.x, b.y, b.w, b.h, 10);
        g.lineStyle(res ? 2 : 1, res ? 0xffc24a : 0x3a424b); g.strokeRoundedRect(b.x, b.y, b.w, b.h, 10);
        if (res) playIcon(g, b.x + b.w / 2, b.y + b.h / 2, 0xffc24a); else icon(g, c, b.x + b.w / 2, b.y + b.h / 2, 0xc9cfd4);
        continue;
      }
      const on = this.mode === c;
      g.fillStyle(on ? 0x2a1b17 : 0x15181b, 0.88); g.fillRoundedRect(b.x, b.y, b.w, b.h, 10);
      g.lineStyle(on ? 2 : 1, on ? (c === 'move' ? 0x8fe388 : 0xff5a36) : 0x3a424b); g.strokeRoundedRect(b.x, b.y, b.w, b.h, 10);
      icon(g, c, b.x + b.w / 2, b.y + b.h / 2, on ? 0xffffff : 0xc9cfd4);
    }
    const vent = this.btn('vent'); T.vent.setVisible(vent.show() && !end).setPosition(vent.x + vent.w / 2, vent.y + vent.h / 2).setText('VENT');
    if (vent.show() && !end) { g.fillStyle(0x15485b, 0.95); g.fillRoundedRect(vent.x, vent.y, vent.w, vent.h, 8); g.lineStyle(2, 0x90d8f4); g.strokeRoundedRect(vent.x, vent.y, vent.w, vent.h, 8); }
    // ability buttons: same size as the commands. Using one flashes the button; while it runs it shows a draining
    // cyan bar and the seconds left, then it refills from the bottom with the recharge countdown
    for (let i = 0; i < 3; i++) {
      const q = this.btn(`ab${i}`), u = sim.player[i], S = T[`abS${i}`];
      if (u && u.abT > (this.abPrev[i] ?? 0) + 0.5) this.abFlash[i] = 0.7;
      this.abPrev[i] = u?.abT ?? 0; this.abFlash[i] = Math.max(0, this.abFlash[i] - dms / 1000);
      if (!q.show() || !u?.ability) { q.w = 0; S.setVisible(false); continue; }
      const A = ABILITY[u.ability], ready = sim.canUse(u), armed = this.mode === 'ability' && this.abUnit === u;
      const live = u.over > 0 || !!u.jump, fl = this.abFlash[i] / 0.7;
      g.fillStyle(armed ? 0x1d3a2a : 0x101c24, 0.9); g.fillRoundedRect(q.x, q.y, q.w, q.h, 10);
      if (live) {
        const f = u.over > 0 ? u.over / OVERCHARGE_SECONDS : 1;
        g.fillStyle(0x2a7fa8, 0.9); g.fillRect(q.x + 3, q.y + q.h - 3 - (q.h - 6) * f, q.w - 6, (q.h - 6) * f);
      } else if (!ready) {
        const f = Math.max(0, 1 - u.abT / A.cd); g.fillStyle(0x2c3a46, 1); g.fillRect(q.x + 3, q.y + q.h - 3 - (q.h - 6) * f, q.w - 6, (q.h - 6) * f);
      }
      if (fl > 0) {
        g.fillStyle(0xe9f7ff, fl * 0.85); g.fillRoundedRect(q.x, q.y, q.w, q.h, 10);
        g.lineStyle(3, 0x7fdcff, fl); g.strokeRoundedRect(q.x - (1 - fl) * 12, q.y - (1 - fl) * 12, q.w + (1 - fl) * 24, q.h + (1 - fl) * 24, 14);
      }
      g.lineStyle(armed || live || ready ? 2 : 1, armed ? 0x8fe388 : ready || live ? 0x7fdcff : 0x3a424b); g.strokeRoundedRect(q.x, q.y, q.w, q.h, 10);
      if (u.evadeArmed) {
        const available = sim.canEvade(u);
        jetLights(g, q, available ? this.time.now : 0, available);
      }
      const sub = live && u.over > 0 ? `${Math.ceil(u.over)}s` : !ready && !live && u.abT > 0 ? `${Math.ceil(u.abT)}s` : '';
      abIcon(g, u.ability, q.x + q.w / 2, q.y + q.h / 2 - (sub ? 5 : 0), ready || live ? 0xe9f7ff : 0x6a737c);
      S.setVisible(!!sub).setText(sub).setColor(live ? '#e9f7ff' : '#8f99a3').setPosition(q.x + q.w / 2, q.y + q.h - 10);
    }
    // satellite ping button: last in the row. Charges left as pips along the bottom; recharge fills from the bottom
    {
      const q = this.btn('ping'), S = T.pingS, pg = sim.ping;
      this.pingFlash = Math.max(0, this.pingFlash - dms / 1000);
      if (!q.show()) { q.w = 0; S.setVisible(false); }
      else {
        const ready = sim.canPing(), armed = this.mode === 'ping', fl = this.pingFlash / 0.7;
        g.fillStyle(armed ? 0x1d3a2a : 0x0f1f1b, 0.9); g.fillRoundedRect(q.x, q.y, q.w, q.h, 10);
        if (!ready && pg.left > 0) { const f = Math.max(0, 1 - pg.cd / PING.cd); g.fillStyle(0x24413a, 1); g.fillRect(q.x + 3, q.y + q.h - 3 - (q.h - 6) * f, q.w - 6, (q.h - 6) * f); }
        if (fl > 0) { g.fillStyle(0xe9fff8, fl * 0.85); g.fillRoundedRect(q.x, q.y, q.w, q.h, 10); g.lineStyle(3, PING_COL, fl); g.strokeRoundedRect(q.x - (1 - fl) * 12, q.y - (1 - fl) * 12, q.w + (1 - fl) * 24, q.h + (1 - fl) * 24, 14); }
        g.lineStyle(armed || ready ? 2 : 1, armed ? 0x8fe388 : ready ? PING_COL : 0x3a424b); g.strokeRoundedRect(q.x, q.y, q.w, q.h, 10);
        const sub = !ready && pg.left > 0 ? `${Math.ceil(pg.cd)}s` : pg.left <= 0 ? 'EMPTY' : '';
        pingIcon(g, q.x + q.w / 2, q.y + q.h / 2 - 6, ready ? 0xe9fff8 : 0x6a737c);
        for (let k = 0; k < PING.charges; k++) { const cx = q.x + q.w / 2 + (k - (PING.charges - 1) / 2) * 9, cy = q.y + q.h - 9; if (sub) break; g.fillStyle(k < pg.left ? PING_COL : 0x3a424b, 1); g.fillRect(cx - 3, cy - 2, 6, 4); }
        S.setVisible(!!sub).setText(sub).setColor('#8f99a3').setPosition(q.x + q.w / 2, q.y + q.h - 10);
      }
    }
    // systems panel for a single selected mech: every weapon's reach, damage, reload and whether it can hit what it is aiming at
    let sysH = 0;
    {
      const sel = w.selected.filter(u => u.alive), u = sel.length === 1 && !end ? sel[0] : null;
      const keys = ['sysT', 'sysC', 'sysQ0', 'sysQ1', 'sysQ2', 'sysQ3', 'sysH', 'sysF', ...[0, 1, 2, 3].flatMap(j => [`sysN${j}`, `sysR${j}`, `sysS${j}`])];
      for (const k of keys) T[k].setVisible(false);
      if (u !== this.sysFor) { this.sysFor = u; this.sysOpen = false; }
      // the row button: three readout lines, lit while the readout is open
      const sb = this.btn('sys'), sp = this.btn('sysp'); sp.w = 0;
      if (sb.show() && sb.w > 0) {
        g.fillStyle(this.sysOpen ? 0x1d2a33 : 0x15181b, 0.88); g.fillRoundedRect(sb.x, sb.y, sb.w, sb.h, 10);
        g.lineStyle(this.sysOpen ? 2 : 1, this.sysOpen ? 0x7fdcff : 0x3a424b); g.strokeRoundedRect(sb.x, sb.y, sb.w, sb.h, 10);
        const cx = sb.x + sb.w / 2, cy = sb.y + sb.h / 2, col = this.sysOpen ? 0xe9f7ff : 0xc9cfd4;
        for (let k = -1; k <= 1; k++) { g.fillStyle(col); g.fillCircle(cx - 8, cy + k * 7, 2); g.fillRect(cx - 4, cy + k * 7 - 1.25, 13, 2.5); }
      }
      // open: the full readout above the row (closed, the cards already show each weapon's reload)
      if (u && u.parts && this.sysOpen) {
        const pw = Math.min(390, this.W - 28 - SAFE.l - SAFE.r), n = Math.min(4, u.weapons.length), ph = 32 + n * 20 + 22;
        const px = 10 + SAFE.l, py = this.stackTop - 8 - ph; sysH = ph + 8;
        Object.assign(sp, { x: px, y: py, w: pw, h: ph });
        panel(px, py, pw, ph, 0.88);
        T.sysT.setVisible(true).setPosition(px + 10, py + 7).setText(`${u.name.toUpperCase()}  ·  ${u.cls}`);
        T.sysC.setVisible(true).setPosition(px + pw - 16, py + 14).setText('▾');
        // heat bar in the header
        const hf = Math.min(1, u.heat / OVERHEAT.full), hx = px + pw - 116;
        T.sysH.setVisible(true).setPosition(hx - 6, py + 8).setText(u.shutdown > 0 ? (u.ventFrom === undefined ? 'SHUTDOWN' : 'VENTING') : 'Heat').setColor(u.shutdown > 0 ? '#ff7a5a' : '#b6bfc8');
        g.fillStyle(0x000000, 0.6); g.fillRect(hx, py + 12, 80, 6); g.fillStyle(hf > 0.8 ? 0xff5a36 : 0xff9a40); g.fillRect(hx, py + 12, 80 * hf, 6);
        g.fillStyle(0x2f363d); g.fillRect(px + 8, py + 27, pw - 16, 1);
        const tgt = u.target?.alive ? u.target : u.aim?.alive ? u.aim : null;
        u.weapons.slice(0, n).forEach((wp, j) => {
          const y = py + 32 + j * 20;
          g.fillStyle(wp.off ? 0x3a3f45 : KC[wp.kind]); g.fillRect(px + 10, y + 3, 4, 12);
          T[`sysN${j}`].setVisible(true).setPosition(px + 20, y + 1).setText(wp.name).setColor(wp.off ? '#7d878f' : '#eef1f4');
          T[`sysR${j}`].setVisible(true).setPosition(px + 112, y + 2).setText(`rng ${rangeText(wp)}  ·  ${wp.shots > 1 ? wp.shots + '×' : ''}${wp.dmg} dmg`);
          // reload bar
          const rx = px + pw - 148, rf = wp.off ? 0 : Math.max(0, Math.min(1, wp.charge ? chargeFraction(wp,sim.tick) : 1 - wp.t / wp.cd));
          if (wp.off) offBar(g, rx, y + 5, 40, 8);
          else { g.fillStyle(0x000000, 0.6); g.fillRect(rx, y + 7, 40, 4); g.fillStyle(rf >= 1 ? KC[wp.kind] : 0x5a646e); g.fillRect(rx, y + 7, 40 * rf, 4); }
          const st = wp.off ? 'off' : tgt ? this.world.sim.weaponStatus(u, wp, tgt) : null;
          const [txt, col] = wp.off ? ['OFFLINE', '#ff7a5a'] : wp.rest ? ['Switched off', '#9aa3ab'] : st === 'far' ? ['Out of range', '#9aa3ab'] : st === 'near' ? ['Too close', '#9aa3ab'] : st === 'blocked' ? ['No line of fire', '#ffc24a'] : wp.charge ? ['Charging', '#85f0fb'] : wp.t > 0 ? [`Reload ${wp.t.toFixed(1)}s`, '#b6bfc8'] : st === 'ok' ? ['Firing', '#8fe388'] : ['Ready', '#8fe388'];
          T[`sysS${j}`].setVisible(true).setPosition(px + pw - 10, y + 2).setText(txt).setColor(col);
        });
        const mx = u.parts ? Object.values(u.parts).reduce((a, p) => a + p.max, 0) : 0, cur = u.parts ? Object.values(u.parts).reduce((a, p) => a + Math.max(0, p.hp), 0) : 0;
        const AB2 = u.ability ? ABILITY[u.ability] : null;
        T.sysF.setVisible(true).setPosition(px + 10, py + ph - 18).setText(`Armor ${Math.round(cur)}/${mx}${tgt ? `   ·   Target: ${tgt.name}` : ''}${AB2 ? `   ·   ${AB2.name} ${this.world.sim.canUse(u) ? 'ready' : u.abT > 0 ? Math.ceil(u.abT) + 's' : ''}` : ''}`);
      }
    }
    // behavior button: a gear (opens the behavior sheet for the selected mechs)
    {
      const q = this.btn('beh');
      if (q.show() && q.w > 0) {
        g.fillStyle(0x15181b, 0.88); g.fillRoundedRect(q.x, q.y, q.w, q.h, 10); g.lineStyle(1, 0x3a424b); g.strokeRoundedRect(q.x, q.y, q.w, q.h, 10);
        const gx = q.x + q.w / 2, gy = q.y + q.h / 2;
        g.fillStyle(0x9fd8ff); g.fillCircle(gx, gy, 7);
        for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.fillRect(gx + Math.cos(a) * 8 - 2.2, gy + Math.sin(a) * 8 - 2.2, 4.4, 4.4); }
        g.fillStyle(0x15181b); g.fillCircle(gx, gy, 3);
      }
    }
    // hint
    this.hintT -= dms / 1000;
    T.hint.setVisible(this.hintT > 0 && !end).setAlpha(Math.min(1, this.hintT)).setY(this.stackTop - 18 - T.hint.height / 2 - sysH);
    if (T.hint.visible) panel(this.W / 2 - T.hint.width / 2 - 14, T.hint.y - T.hint.height / 2 - 8, T.hint.width + 28, T.hint.height + 16, 0.8 * Math.min(1, this.hintT));
    this.finish();
  }

  private battlefield(topY: number, ox: number, oy: number, objW: number, oh: number) {
    const w = this.world, sim = w.sim, end = sim.result, objs = sim.objectives, T = this.texts, g = this.g;
    if (w.tut?.beacons) {
      const arrivals = end || w.briefing ? [] : w.tut.beacons(sim,w.tst);
      if (arrivals.length || this.beacons?.active) {
        const left=SAFE.l*UIS, width=(this.W-SAFE.l-SAFE.r)*UIS;
        const area=this.portrait?.beaconArea(left,width) ??
          {left,width,top:topY*UIS,height:(this.stackTop-topY)*UIS};
        this.beacons ??= new SpawnBeaconView(this);
        this.beacons.draw(arrivals,area);
      }
    }
    // site pins: over the site when on screen, pinned to the screen edge with a pointer when not
    const cam = w.cameras.main, wv = cam.worldView, placed: { x: number; y: number }[] = [];
    const drawPin = (lab:Phaser.GameObjects.Text, o:{x:number;y:number;id:string;kind?:string;optional?:boolean}, approach?:{x:number;y:number}) => {
      const site = approach ?? o, scale = approach ? 1.18 / UIS : 1;
      const s0 = toScreen(site.x, site.y), sx = (s0.x - wv.x) * cam.zoom / DPR, sy = (s0.y - (o.kind === 'kill' ? 118 : 60) - wv.y) * cam.zoom / DPR;
      const minY = this.portrait ? Math.max(topY + 20, (approach || w.coach?.free) && w.coach?.text ? this.portrait.coachBottom() / UIS + 22*scale : 0) : Math.max(sx < ox + objW + 24 ? oy + oh + 20 : (T.banner.visible ? 100 : 30) + SAFE.t, topY + 20), maxY = this.stackTop - 24*scale, minX = 22*scale, maxX = this.W - 22*scale;
      let px = Phaser.Math.Clamp(sx, minX, maxX), py = Phaser.Math.Clamp(sy, minY, maxY);
      const off = px !== sx || py !== sy;
      // pins stacked on the same stretch of edge slide apart
      for (let tries = 0; tries < 4 && placed.some(q => Math.hypot(q.x - px, q.y - py) < 28); tries++) {
        if (px <= minX || px >= maxX) py = py + 30 > maxY ? py - 30 : py + 30; else px = px + 30 > maxX ? px - 30 : px + 30;
      }
      if (!this.portrait && px > this.W - 290) py = Math.max(py, (this.dbgOpen ? 196 : 76) + SAFE.t); // keep clear of the time controls and debug menu
      placed.push({ x: px, y: py });
      // A visible practice target already has a projected pad and a health bar.
      if(w.mission==='sandbox'){
        const target=sim.enemies.find(u=>u.alive);
        if(!target || (!off && sim.teamSees('player',target))){lab.setVisible(false);return;}
      }
      const col = o.kind === 'extract' ? 0x8fe388 : o.optional ? 0x7fdcff : 0xffc24a;
      g.save().translateCanvas(px, py).scaleCanvas(scale, scale);
      if (off) {
        const a = Math.atan2(sy - py, sx - px);
        g.fillStyle(col, 0.95);
        g.fillTriangle(Math.cos(a)*20, Math.sin(a)*20, Math.cos(a+.5)*13, Math.sin(a+.5)*13, Math.cos(a-.5)*13, Math.sin(a-.5)*13);
      } else { g.lineStyle(2, col, 0.9); g.lineBetween(0, 11, 0, 26); }
      g.fillStyle(0x0b0d0f, 0.7); g.fillCircle(0, 0, 13); g.fillStyle(col); g.fillCircle(0, 0, 11);
      g.restore();
      lab.setPosition(px, py).setScale(scale).setText(o.kind === 'extract' ? 'EX' : o.id);
    };
    const cue=w.coach;
    // Temporary approaches have their own labels. For example, C is the
    // Raider entrance even though the completed cover objective is also C.
    const transient = !!cue?.pinAt && !cue.free;
    objs.forEach((o,i)=>{
      const lab=T[`pin${i}`], guided=!transient && cue?.pin===o.id;
      // The two marked lanes already locate gate A during each countdown.
      if(w.mission==='gateDrill' && o.id==='A' && this.beacons?.active){lab.setVisible(false);return;}
      // Dead Air's numbered targets move with the mechs. Keep their numbers
      // in Objectives so the pins never cover armor bars, even in free play.
      if(w.air && o.kind==='kill'){lab.setVisible(false);return;}
      const show=!end && ((o.active && !o.done && (!w.tut?.coach || !!cue?.free)) || guided);
      const point=guided?o:sim.objectivePoint(o);
      lab.setVisible(show && !!point);
      if(show && point)drawPin(lab,{...o,x:point.x,y:point.y},guided?cue?.pinAt:undefined);
    });
    // A warning can point to a road without registering a mission objective.
    const warning=T.approach;
    if(!end && cue?.pin && cue.pinAt && (transient || !objs.some(o=>o.id===cue.pin))){
      drawPin(warning.setVisible(true),{...cue.pinAt,id:cue.pin},cue.pinAt);
    } else warning.setVisible(false);
  }

  private finish() {
    const w = this.world, sim = w.sim, fin = sim.over ? sim.result : null;
    // the sandbox shows its own score sheet (an HTML panel) instead
    const sbEnd = !!fin && (w.mission === 'sandbox' || !!w.tut);
    // (once the world has recorded the run, which can be a frame after the result)
    if (sbEnd && !this.report && w.paid) {
      if (w.tut && w.tres) {
        if (w.tres.win && sim.battle) {
          if (w.tut.id === 'tut0' && !w.tst.reviewed) milestone('debrief');
          const reviewHangar = import.meta.env.MODE === 'review' && w.tut.id === 'tut1' && w.tres.review;
          const close = showDebrief(sim, w.tres, w.tut, () => {
            if (reviewHangar) location.assign('?training=crossing&beat=47');
            else this.toHangar();
          });
          this.events.once('shutdown', close);
          coverGame(this.game,true);
          this.report = true;
          return;
        }
        const nx = w.tut.id !== 'gateDrill' && w.tres.win && !(w.air&&w.tst.reviewed) ? nextTraining()?.id : undefined;
        const offerReplay=w.tres.win && w.air?.mode==='lesson';
        this.report = showTutReport(w.tres, w.tut, {
          solo: offerReplay ? () => { w.nextAirMode='free'; this.restart(); } : undefined,
          again: () => { if(offerReplay)w.nextAirMode='lesson'; this.restart(); },
          leave: () => this.toHangar(),
          breakdown: w.tut.id === 'tut0' && sim.log.length ? () => showBreakdown(sim, a => unitIcon(this.textures, a)) : undefined,
          retry: !w.tres.win && w.tst.mark ? () => { retryFrom(w.tut!.id, w.tst); this.restart(); } : null,
          next: nx ? () => { missionStore.set(nx); this.restart(); } : null
        });
      } else if (!w.tut) this.report = showReport(() => this.restart(), () => this.toHangar(), () => this.configureRange());
    }
    if (fin && !sbEnd && w.paid && !this.report) {
      this.report = showMissionReport(sim, () => this.toHangar());
    }
  }
}
