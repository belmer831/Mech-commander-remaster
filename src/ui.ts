import Phaser from 'phaser';
import { DPR, World } from './world';
import type { Unit } from './sim';

const FONT = '"Chakra Petch", system-ui, sans-serif';
interface Btn { id: string; x: number; y: number; w: number; h: number; on: () => void; show: () => boolean }
export const SAFE = { l: 0, r: 0, t: 0, b: 0 };
type Cmd = 'move' | 'attackmove' | 'fire' | 'stop';
const CMDS: Cmd[] = ['move', 'attackmove', 'fire', 'stop'];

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
  } else {
    g.fillRoundedRect(x - 8, y - 8, 16, 16, 2);
  }
}

export class UI extends Phaser.Scene {
  g!: Phaser.GameObjects.Graphics;
  btns: Btn[] = []; downBtn: string | null = null;
  texts: Record<string, Phaser.GameObjects.Text> = {};
  mode: 'move' | 'attackmove' | 'fire' = 'move';
  fpsOn = true; hintT = 9; W = 0; H = 0;
  constructor() { super('ui'); }
  get world() { return this.scene.get('world') as World; }

  create() {
    this.cameras.main.setOrigin(0, 0).setZoom(DPR);
    this.g = this.add.graphics();
    const t = (k: string, size: number, color = '#e9ecef', align: 'left' | 'center' | 'right' = 'left') => {
      this.texts[k] = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: `${size}px`, color, align, fontStyle: '600' }).setResolution(this.game.renderer.type === Phaser.WEBGL ? DPR * 1.5 : 1);
      return this.texts[k];
    };
    t('fps', 12, '#9ba5af'); t('obj', 15); t('objSub', 13, '#c9cfd4'); t('name', 15); t('hp', 12, '#c9cfd4');
    t('w0', 12, '#c9cfd4'); t('w1', 12, '#c9cfd4'); t('w2', 12, '#c9cfd4');
    t('pause', 15, '#140804').setOrigin(0.5); t('slow', 13).setOrigin(0.5);
    t('banner', 16).setOrigin(0.5); t('end', 34).setOrigin(0.5); t('again', 17, '#140804').setOrigin(0.5);
    t('hint', 14, '#e9ecef', 'center').setOrigin(0.5);
    
    this.texts.hint.setText('Tap ground to move. Tap an enemy to attack.\nDrag from your mech to draw a path. Use the bar below for attack-move, force fire and stop.');
    this.hintT = 9; this.mode = 'move';
    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { this.downBtn = this.btnAt(p.x / DPR, p.y / DPR)?.id ?? null; });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const b = this.btnAt(p.x / DPR, p.y / DPR);
      if (b && b.id === this.downBtn) b.on();
      this.downBtn = null;
    });
    this.input.keyboard?.on('keydown-SPACE', () => this.world.togglePause());
  }

  layout() {
    this.W = this.scale.width / DPR; this.H = this.scale.height / DPR;
    this.cameras.main.setSize(this.scale.width, this.scale.height);
    const W = this.W, H = this.H, m = 14, l = m + SAFE.l, r = W - m - SAFE.r, b = H - m - SAFE.b;
    const end = () => !!this.world.sim?.result;
    this.btns = [
      { id: 'pause', x: r - 76, y: b - 76, w: 76, h: 76, on: () => this.world.togglePause(), show: () => !end() },
      { id: 'slow', x: W < 600 ? r - 68 : r - 76 - 12 - 60, y: W < 600 ? b - 76 - 12 - 60 : b - 60, w: 60, h: 60, on: () => this.world.toggleSlow(), show: () => !end() },
      { id: 'card', x: l, y: b - 84, w: 240, h: 84, on: () => this.onCard(), show: () => !end() },
      { id: 'fps', x: l, y: m + SAFE.t, w: 64, h: 28, on: () => { this.fpsOn = !this.fpsOn; }, show: () => true },
      { id: 'again', x: W / 2 - 90, y: H / 2 + 34, w: 180, h: 52, on: () => this.restart(), show: end },
      // command bar: tap an icon, then tap the map. Stop acts at once.
      ...CMDS.map((c, i) => ({ id: c, x: 0, y: 0, w: 52, h: 52, on: () => this.cmd(c), show: () => !end(), i })),
    ];
    // centre the bar between the unit card and the pause buttons; stack it above the card if too narrow
    const bw = CMDS.length * 52 + (CMDS.length - 1) * 8, left = l + 240 + 12, right = W < 600 ? r - 88 : r - 148 - 12;
    const fits = right - left >= bw;
    const bx = fits ? left + (right - left - bw) / 2 : l, by = fits ? b - 52 : b - 84 - 12 - 52;
    CMDS.forEach((c, i) => { const q = this.btn(c); q.x = bx + i * 60; q.y = by; });
    const T = this.texts;
    T.fps.setPosition(l + 4, m + SAFE.t + 6);
    T.pause.setPosition(r - 38, b - 38); { const sb = this.btn('slow'); T.slow.setPosition(sb.x + 30, sb.y + 30); }
    T.name.setPosition(l + 12, b - 78); T.hp.setPosition(l + 150, b - 76);
    ['w0', 'w1', 'w2'].forEach((k, i) => T[k].setPosition(l + 12, b - 54 + i * 16));
    T.end.setPosition(W / 2, H / 2 - 16); T.again.setPosition(W / 2, H / 2 + 60);
    T.hint.setWordWrapWidth(Math.min(620, W - 56)); T.hint.setPosition(W / 2, Math.min(by, b - 84) - 18 - T.hint.height / 2);
    T.banner.setPosition(W / 2, 78 + SAFE.t);
  }

  btn(id: string) { return this.btns.find(b => b.id === id)!; }
  btnAt(x: number, y: number) { return this.btns.find(b => b.show() && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h); }
  isOver(x: number, y: number) { return !!this.btnAt(x, y); }
  onCard() {
    const w = this.world; const u = w.sim.player.find(p => p.alive);
    if (!u) return;
    if (w.sel === u) w.centerOnSel(); else w.sel = u;
  }
  cmd(c: Cmd) {
    const w = this.world;
    if (c === 'stop') { if (w.sel?.alive) w.sim.orderStop(w.sel); this.mode = 'move'; return; }
    this.mode = this.mode === c ? 'move' : c;
  }
  restart() { this.world.scene.restart(); this.scene.restart(); }

  update(_t: number, dms: number) {
    const w = this.world, sim = w.sim; if (!sim) return;
    const g = this.g, T = this.texts; g.clear();
    const panel = (x: number, y: number, ww: number, h: number, a = 0.78) => { g.fillStyle(0x15181b, a); g.fillRoundedRect(x, y, ww, h, 8); g.lineStyle(1, 0x3a424b, 1); g.strokeRoundedRect(x, y, ww, h, 8); };
    // fps
    T.fps.setText(this.fpsOn ? `${Math.round(this.game.loop.actualFps)} fps` : 'fps').setVisible(true);
    // objective
    const turrets = sim.enemies.filter(e => e.kind === 'turret'), tLeft = turrets.filter(e => e.alive).length;
    const tank = sim.enemies.find(e => e.kind === 'tank');
    const objW = 280, ox = this.W / 2 - objW / 2, oy = 12 + SAFE.t;
    panel(ox, oy, objW, 46);
    T.obj.setPosition(ox + 12, oy + 5).setText(tLeft ? `Destroy the turrets  ${turrets.length - tLeft}/${turrets.length}` : tank?.alive ? 'Destroy the tank' : 'Area secure');
    T.objSub.setPosition(ox + 12, oy + 25).setText(tLeft ? (tank?.active ? 'Tank inbound' : 'Defenses in the town to the east') : tank?.alive ? 'It is hunting you' : 'Mission complete');
    g.fillStyle(0xff5a36); g.fillRect(ox, oy + 8, 3, 30);
    // paused banner
    const end = sim.result;
    const prompt = this.mode === 'fire' ? 'Force fire: tap a building or the ground' : this.mode === 'attackmove' ? 'Attack-move: tap where to go' : '';
    T.banner.setVisible(!end && (!!prompt || w.paused || w.speed < 1)).setText(prompt || (w.paused ? 'Paused. Give orders, then resume.' : 'Slow motion'));
    if (T.banner.visible) { panel(this.W / 2 - T.banner.width / 2 - 14, T.banner.y - 18, T.banner.width + 28, 36, 0.9); }
    // pause & slow buttons
    const pb = this.btn('pause'), sb = this.btn('slow');
    T.pause.setVisible(!end).setText(w.paused ? 'Resume' : 'Pause');
    T.slow.setVisible(!end).setText(w.speed < 1 ? '1x' : 'Slow');
    if (!end) {
      g.fillStyle(w.paused ? 0x8fe388 : 0xff5a36); g.fillCircle(pb.x + pb.w / 2, pb.y + pb.h / 2, pb.w / 2);
      if (!w.paused) { g.fillStyle(0x140804); }
      g.fillStyle(0x15181b, 0.85); g.fillCircle(sb.x + sb.w / 2, sb.y + sb.h / 2, sb.w / 2);
      g.lineStyle(2, w.speed < 1 ? 0x7fdcff : 0x3a424b); g.strokeCircle(sb.x + sb.w / 2, sb.y + sb.h / 2, sb.w / 2);
    }
    // unit card
    const u: Unit | undefined = sim.player[0];
    const cb = this.btn('card');
    ['name', 'hp', 'w0', 'w1', 'w2'].forEach(k => T[k].setVisible(!end && !!u));
    if (u && !end) {
      panel(cb.x, cb.y, cb.w, cb.h, 0.85);
      if (w.sel === u) { g.lineStyle(2, 0x8fe388); g.strokeRoundedRect(cb.x, cb.y, cb.w, cb.h, 8); }
      T.name.setText(u.name);
      const f = u.hp / u.maxHp;
      T.hp.setText(`${Math.ceil(u.hp)}/${u.maxHp}`);
      g.fillStyle(0x000000, 0.6); g.fillRect(cb.x + 72, cb.y + 10, 72, 8);
      g.fillStyle(f > 0.35 ? 0x8fe388 : 0xffc24a); g.fillRect(cb.x + 72, cb.y + 10, 72 * f, 8);
      u.weapons.forEach((wp, i) => {
        T[`w${i}`].setText(wp.name);
        const k = Math.max(0, Math.min(1, 1 - wp.t / wp.cd)), x = cb.x + 120, y = cb.y + 34 + i * 16;
        g.fillStyle(0x000000, 0.6); g.fillRect(x, y, 108, 6);
        g.fillStyle(k >= 1 ? ({ ballistic: 0xffd07a, energy: 0x7fdcff, missile: 0xff9a40 } as const)[wp.kind] : 0x5b636b); g.fillRect(x, y, 108 * k, 6);
      });
    }
    // command bar
    for (const c of CMDS) {
      const b = this.btn(c); if (!b.show()) continue;
      const on = this.mode === c;
      g.fillStyle(on ? 0x2a1b17 : 0x15181b, 0.88); g.fillRoundedRect(b.x, b.y, b.w, b.h, 10);
      g.lineStyle(on ? 2 : 1, on ? (c === 'move' ? 0x8fe388 : 0xff5a36) : 0x3a424b); g.strokeRoundedRect(b.x, b.y, b.w, b.h, 10);
      icon(g, c, b.x + b.w / 2, b.y + b.h / 2, on ? 0xffffff : 0xc9cfd4);
    }
    // hint
    this.hintT -= dms / 1000;
    T.hint.setVisible(this.hintT > 0 && !end).setAlpha(Math.min(1, this.hintT));
    if (T.hint.visible) panel(this.W / 2 - T.hint.width / 2 - 14, T.hint.y - T.hint.height / 2 - 8, T.hint.width + 28, T.hint.height + 16, 0.8 * Math.min(1, this.hintT));
    // end screen
    T.end.setVisible(!!end).setText(end === 'win' ? 'Mission complete' : 'Mech destroyed');
    T.again.setVisible(!!end).setText('Play again');
    if (end) {
      g.fillStyle(0x0b0d0f, 0.6); g.fillRect(0, 0, this.W, this.H);
      const a = this.btn('again'); g.fillStyle(0xff5a36); g.fillRoundedRect(a.x, a.y, a.w, a.h, 8);
    }
  }
}
