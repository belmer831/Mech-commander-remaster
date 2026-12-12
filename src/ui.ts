import Phaser from 'phaser';
import { DPR, World } from './world';
import { ABILITY, type Unit } from './sim';

const FONT = '"Chakra Petch", system-ui, sans-serif';
interface Btn { id: string; x: number; y: number; w: number; h: number; on: () => void; show: () => boolean }
export const SAFE = { l: 0, r: 0, t: 0, b: 0 };
type Cmd = 'move' | 'attackmove' | 'fire' | 'stop';
const CMDS: Cmd[] = ['move', 'attackmove', 'fire', 'stop'];

function abIcon(g: Phaser.GameObjects.Graphics, a: string, x: number, y: number, col: number) {
  g.lineStyle(2, col, 1); g.fillStyle(col, 1);
  if (a === 'jump') { g.fillTriangle(x, y - 8, x - 6, y - 1, x + 6, y - 1); g.fillRect(x - 2, y - 1, 4, 5); g.lineBetween(x - 5, y + 5, x - 5, y + 8); g.lineBetween(x + 5, y + 5, x + 5, y + 8); g.lineBetween(x, y + 6, x, y + 9); }
  else if (a === 'smoke') { g.fillCircle(x - 4, y + 2, 4.5); g.fillCircle(x + 3, y - 2, 5.5); g.fillCircle(x + 5, y + 4, 3.5); }
  else { g.beginPath(); g.moveTo(x + 2, y - 9); g.lineTo(x - 5, y + 1); g.lineTo(x, y + 1); g.lineTo(x - 2, y + 9); g.lineTo(x + 5, y - 1); g.lineTo(x, y - 1); g.closePath(); g.fillPath(); }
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
  } else {
    g.fillRoundedRect(x - 8, y - 8, 16, 16, 2);
  }
}

export class UI extends Phaser.Scene {
  g!: Phaser.GameObjects.Graphics;
  btns: Btn[] = []; downBtn: string | null = null;
  texts: Record<string, Phaser.GameObjects.Text> = {};
  mode: 'move' | 'attackmove' | 'fire' | 'ability' = 'move'; abUnit: Unit | null = null;
  fpsOn = true; hintT = 9; W = 0; H = 0; cw = 112; narrow = false;
  constructor() { super('ui'); }
  get world() { return this.scene.get('world') as World; }

  create() {
    this.cameras.main.setOrigin(0, 0).setZoom(DPR);
    this.g = this.add.graphics();
    const t = (k: string, size: number, color = '#e9ecef', align: 'left' | 'center' | 'right' = 'left') => {
      this.texts[k] = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: `${size}px`, color, align, fontStyle: '600' }).setResolution(this.game.renderer.type === Phaser.WEBGL ? DPR * 1.5 : 1);
      return this.texts[k];
    };
    t('fps', 12, '#9ba5af'); t('obj', 15); t('objSub', 13, '#c9cfd4');
    for (let i = 0; i < 3; i++) { t(`cn${i}`, 13); t(`cc${i}`, 11, '#9ba5af'); }
    t('all', 14).setOrigin(0.5);
    t('pause', 15, '#140804').setOrigin(0.5); t('slow', 13).setOrigin(0.5);
    t('banner', 16).setOrigin(0.5); t('end', 34).setOrigin(0.5); t('again', 17, '#140804').setOrigin(0.5);
    t('hint', 14, '#e9ecef', 'center').setOrigin(0.5);
    
    this.texts.hint.setText('Tap a card or mech to select, or All for the squad. Tap ground to move, an enemy to attack.\nDrag from a selected mech to draw a path. The corner chip on each card is that mech\'s ability.');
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
    // portrait phones get slimmer cards (the class label is dropped to make room for the ability chip)
    this.narrow = W < 440; const cw = this.cw = this.narrow ? 96 : 112, cs = cw + 6, aw = this.narrow ? 46 : 52;
    this.btns = [
      { id: 'pause', x: r - 76, y: this.narrow ? b - 72 - 12 - 76 : b - 76, w: 76, h: 76, on: () => this.world.togglePause(), show: () => !end() },
      { id: 'slow', x: W < 600 ? r - 68 : r - 76 - 12 - 60, y: this.narrow ? b - 72 - 12 - 76 - 12 - 60 : W < 600 ? b - 76 - 12 - 60 : b - 60, w: 60, h: 60, on: () => this.world.toggleSlow(), show: () => !end() },
      // ability chip in each card's corner: arms that mech's ability (listed before the cards so it wins the tap)
      ...[0, 1, 2].map(i => ({ id: `ab${i}`, x: l + i * cs + cw - 30, y: b - 72 + 4, w: 26, h: 26, on: () => this.onAbility(i), show: () => !end() && !!this.world.sim?.player[i]?.alive && !!this.world.sim.player[i].ability })),
      ...[0, 1, 2].map(i => ({ id: `card${i}`, x: l + i * cs, y: b - 72, w: cw, h: 72, on: () => this.onCard(i), show: () => !end() && !!this.world.sim?.player[i] })),
      { id: 'allbtn', x: l + 3 * cs, y: b - 72, w: aw, h: 72, on: () => { this.world.selected = this.world.sim.player.filter(u => u.alive); }, show: () => !end() },
      { id: 'fps', x: l, y: m + SAFE.t, w: 64, h: 28, on: () => { this.fpsOn = !this.fpsOn; }, show: () => true },
      { id: 'again', x: W / 2 - 90, y: H / 2 + 34, w: 180, h: 52, on: () => this.restart(), show: end },
      // command bar: tap an icon, then tap the map. Stop acts at once.
      ...CMDS.map((c, i) => ({ id: c, x: 0, y: 0, w: 52, h: 52, on: () => this.cmd(c), show: () => !end(), i })),
    ];
    // centre the bar between the unit card and the pause buttons; stack it above the card if too narrow
    const bw = CMDS.length * 52 + (CMDS.length - 1) * 8, left = l + 3 * cs + aw + 12, right = W < 600 ? r - 88 : r - 148 - 12;
    const fits = right - left >= bw;
    const bx = fits ? left + (right - left - bw) / 2 : l, by = fits ? b - 52 : b - 72 - 12 - 52;
    CMDS.forEach((c, i) => { const q = this.btn(c); q.x = bx + i * 60; q.y = by; });
    const T = this.texts;
    T.fps.setPosition(l + 4, m + SAFE.t + 6);
    { const pb = this.btn('pause'); T.pause.setPosition(pb.x + 38, pb.y + 38); } { const sb = this.btn('slow'); T.slow.setPosition(sb.x + 30, sb.y + 30); }
    for (let i = 0; i < 3; i++) { T[`cn${i}`].setPosition(l + i * cs + 8, b - 68); T[`cc${i}`].setPosition(l + i * cs + 40, b - 50); }
    T.all.setPosition(l + 3 * cs + aw / 2, b - 36);
    T.end.setPosition(W / 2, H / 2 - 16); T.again.setPosition(W / 2, H / 2 + 60);
    T.hint.setWordWrapWidth(Math.min(620, W - 56)); T.hint.setPosition(W / 2, Math.min(by, b - 72) - 18 - T.hint.height / 2);
    T.banner.setPosition(W / 2, 78 + SAFE.t);
  }

  btn(id: string) { return this.btns.find(b => b.id === id)!; }
  btnAt(x: number, y: number) { return this.btns.find(b => b.show() && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h); }
  isOver(x: number, y: number) { return !!this.btnAt(x, y); }
  onCard(i: number) {
    const w = this.world, u = w.sim.player[i];
    if (!u || !u.alive) return;
    if (w.selected.length === 1 && w.selected[0] === u) w.centerOnSel(); else w.selected = [u];
  }
  onAbility(i: number) {
    const w = this.world, u = w.sim.player[i];
    if (!u || !u.alive || !u.ability) return;
    if (this.mode === 'ability' && this.abUnit === u) { this.mode = 'move'; this.abUnit = null; return; }
    if (!w.sim.canUse(u)) return;
    if (!ABILITY[u.ability].target) { w.sim.useAbility(u); return; }
    this.mode = 'ability'; this.abUnit = u;
    if (!w.selected.includes(u)) w.selected = [u];
  }
  cmd(c: Cmd) {
    const w = this.world;
    if (c === 'stop') { for (const u of w.live()) w.sim.orderStop(u); this.mode = 'move'; return; }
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
    const foes = sim.enemies, left = foes.filter(e => e.alive).length;
    const lance = foes.filter(e => e.kind === 'mech' && e.alive), tank = foes.find(e => e.kind === 'tank');
    const objW = 290, ox = this.W / 2 - objW / 2, oy = 12 + SAFE.t;
    panel(ox, oy, objW, 46);
    T.obj.setPosition(ox + 12, oy + 5).setText(left ? `Clear the town  ${foes.length - left}/${foes.length} destroyed` : 'Area secure');
    T.objSub.setPosition(ox + 12, oy + 25).setText(!left ? 'Mission complete' : lance.length ? (lance.some(e => e.active) ? 'Enemy lance engaged' : 'Enemy lance on patrol in town') : tank?.alive && tank.active ? 'Tank inbound' : 'Turrets and a tank remain');
    g.fillStyle(0xff5a36); g.fillRect(ox, oy + 8, 3, 30);
    // paused banner
    const end = sim.result;
    if (this.mode === 'ability' && (!this.abUnit?.alive || !sim.canUse(this.abUnit))) { this.mode = 'move'; this.abUnit = null; }
    const prompt = this.mode === 'ability' && this.abUnit ? `${ABILITY[this.abUnit.ability!].name}: tap ${this.abUnit.ability === 'jump' ? 'where to land' : 'where to drop smoke'}` : this.mode === 'fire' ? 'Force fire: tap a building or the ground' : this.mode === 'attackmove' ? 'Attack-move: tap where to go' : '';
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
    // squad cards: name, paper-doll armor, armor and heat bars, weapon readiness
    for (let i = 0; i < 3; i++) {
      const u: Unit | undefined = sim.player[i], cb = this.btn(`card${i}`);
      const vis = !end && !!u;
      T[`cn${i}`].setVisible(vis); T[`cc${i}`].setVisible(vis);
      if (!vis || !u) continue;
      panel(cb.x, cb.y, cb.w, cb.h, u.alive ? 0.86 : 0.5);
      if (w.selected.includes(u) && u.alive) { g.lineStyle(2, 0x8fe388); g.strokeRoundedRect(cb.x, cb.y, cb.w, cb.h, 8); }
      T[`cn${i}`].setText(u.name).setAlpha(u.alive ? 1 : 0.5);
      T[`cc${i}`].setVisible(!(this.narrow && u.alive && u.ability)).setText(u.alive ? u.cls : 'Destroyed').setColor(u.alive ? '#9ba5af' : '#ff5a36');
      if (u.parts) {
        const dx = cb.x + 8, dy = cb.y + 26;
        const box: Record<string, number[]> = { la: [0, 3, 6, 14], t: [7, 0, 10, 18], ra: [18, 3, 6, 14], ll: [6, 19, 5, 16], rl: [13, 19, 5, 16] };
        for (const [k, [x, y, ww, hh]] of Object.entries(box)) {
          const p = u.parts[k as keyof typeof u.parts], f = p.hp / p.max;
          g.fillStyle(f <= 0 ? 0x2a2e33 : f > 0.66 ? 0x8fe388 : f > 0.33 ? 0xffc24a : 0xff5a36); g.fillRect(dx + x, dy + y, ww, hh);
        }
      }
      if (!u.alive) continue;
      const bx = cb.x + 40, bw = cb.w - 48;
      g.fillStyle(0x000000, 0.6); g.fillRect(bx, cb.y + 36, bw, 5); g.fillRect(bx, cb.y + 47, bw, 5);
      const f = u.hp / u.maxHp; g.fillStyle(f > 0.35 ? 0x8fe388 : 0xffc24a); g.fillRect(bx, cb.y + 36, bw * f, 5);
      const h = Math.min(1, u.heat / 100); g.fillStyle(h > 0.8 ? 0xff5a36 : 0xff9a40); g.fillRect(bx, cb.y + 47, bw * h, 5);
      u.weapons.forEach((wp, j) => {
        const x = bx + j * 12, y = cb.y + 58;
        if (wp.off) { g.lineStyle(2, 0xff5a36); g.lineBetween(x, y, x + 8, y + 6); g.lineBetween(x + 8, y, x, y + 6); return; }
        const ready = wp.t <= 0;
        g.fillStyle(ready ? ({ ballistic: 0xffd07a, energy: 0x7fdcff, missile: 0xff9a40 } as const)[wp.kind] : 0x4a525a); g.fillRect(x, y, 8, 6);
      });
      if (u.ability) {
        // ability chip: fills up as it recharges, glows when armed or running
        const q = this.btn(`ab${i}`), A = ABILITY[u.ability], ready = sim.canUse(u), armed = this.mode === 'ability' && this.abUnit === u;
        const live = u.over > 0 || !!u.jump;
        g.fillStyle(armed ? 0x1d3a2a : 0x0e1113, 1); g.fillRoundedRect(q.x, q.y, q.w, q.h, 6);
        if (!ready) { const f = Math.max(0, 1 - u.abT / A.cd); g.fillStyle(0x2c343c, 1); g.fillRect(q.x + 2, q.y + q.h - 2 - (q.h - 4) * f, q.w - 4, (q.h - 4) * f); }
        g.lineStyle(armed || live ? 2 : 1, armed ? 0x8fe388 : live ? 0x7fdcff : ready ? 0x7fdcff : 0x3a424b); g.strokeRoundedRect(q.x, q.y, q.w, q.h, 6);
        abIcon(g, u.ability, q.x + q.w / 2, q.y + q.h / 2, ready || live ? 0xe9f7ff : 0x6a737c);
      }
    }
    const ab = this.btn('allbtn');
    T.all.setVisible(!end).setText('All');
    if (!end) {
      const allSel = sim.player.filter(u => u.alive).every(u => w.selected.includes(u));
      panel(ab.x, ab.y, ab.w, ab.h, 0.86);
      if (allSel) { g.lineStyle(2, 0x8fe388); g.strokeRoundedRect(ab.x, ab.y, ab.w, ab.h, 8); }
      g.fillStyle(0xc9cfd4); for (let k = 0; k < 3; k++) g.fillCircle(ab.x + ab.w / 2 - 10 + k * 10, ab.y + 20, 3);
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
    T.end.setVisible(!!end).setText(end === 'win' ? 'Mission complete' : 'Squad destroyed');
    T.again.setVisible(!!end).setText('Play again');
    if (end) {
      g.fillStyle(0x0b0d0f, 0.6); g.fillRect(0, 0, this.W, this.H);
      const a = this.btn('again'); g.fillStyle(0xff5a36); g.fillRoundedRect(a.x, a.y, a.w, a.h, 8);
    }
  }
}
