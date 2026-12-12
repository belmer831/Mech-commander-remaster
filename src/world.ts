import Phaser from 'phaser';
import { makeArt, buildingTex, SPR_CX, SPR_CY, SPR } from './art';
import { toScreen, toWorld, dirIndex, lerpAng, TW, TH, MAP_PX_W, MAP_PX_H } from './iso';
import { makeMap, G, type Building, type Prop } from './map';
import { Sim, DT, Unit } from './sim';
import type { UI } from './ui';

export const DPR = Math.min(window.devicePixelRatio || 1, 2);
const ZOOMS = [0.5, 0.75, 1, 1.5, 2];
const MOVE_PX = 10;

interface Bld { img: Phaser.GameObjects.Image; b: Building; x: number; y: number; top: number; base: number; bx: number; l: number; r: number }
interface PropV { p: Prop; img: Phaser.GameObjects.Image; down: boolean }
interface View { u: Unit; shadow: Phaser.GameObjects.Image; low: Phaser.GameObjects.Image; high: Phaser.GameObjects.Image; smokeT: number }
type Gesture = 'none' | 'pending' | 'pan' | 'pinch' | 'path';

export class World extends Phaser.Scene {
  sim!: Sim; views: View[] = []; blds: Bld[] = []; props: PropV[] = []; projViews = new Map<number, Phaser.GameObjects.Image>();
  ground!: Phaser.GameObjects.Graphics; top!: Phaser.GameObjects.Graphics; fx!: Phaser.GameObjects.Graphics;
  acc = 0; speed = 1; paused = false; alpha = 0; zoom = 1;
  sel: Unit | null = null; beams: { x1: number; y1: number; x2: number; y2: number; t: number; c: number }[] = [];
  markers: { x: number; y: number; t: number; c: number }[] = [];
  // gesture state
  g: Gesture = 'none'; downAt = { x: 0, y: 0 }; downT = 0; startScroll = { x: 0, y: 0 };
  pinch0 = 0; zoom0 = 1; drawn: { x: number; y: number }[] = []; uiPointers = new Set<number>();
  constructor() { super('world'); }
  get ui() { return this.scene.get('ui') as UI; }

  create() {
    makeArt(this);
    const map = makeMap();
    this.sim = new Sim(map);
    this.views = []; this.projViews.clear(); this.beams = []; this.markers = []; this.acc = 0;
    this.paused = false; this.speed = 1;
    // bake the ground, canal walls, bridge rails and island cliffs into one texture
    const rt = this.add.renderTexture(0, 0, MAP_PX_W, MAP_PX_H).setOrigin(0).setDepth(-100);
    const gat = (x: number, y: number) => (x < 0 || y < 0 || x >= map.w || y >= map.h ? G.Void : map.ground[y * map.w + x]);
    const wet = (g: number) => g === G.Water;
    const ov = this.make.graphics({}, false);
    const P = (a: number, b: number, z = 0) => { const q = toScreen(a, b); return { x: q.x, y: q.y - z }; };
    const face = (a: { x: number; y: number }, b: { x: number; y: number }, d0: number, d1: number, col: number) =>
      { ov.fillStyle(col); ov.fillPoints([{ x: a.x, y: a.y + d0 }, { x: b.x, y: b.y + d0 }, { x: b.x, y: b.y + d1 }, { x: a.x, y: a.y + d1 }], true); };
    const rr = (n: number) => ((Math.sin(n * 12.9898) * 43758.5453) % 1 + 1) % 1;
    const decorate = (x: number, y: number, gt: number) => {
      const land = !wet(gt);
      // the +x and +y faces are the ones the camera sees
      for (const [nx, ny, a, b] of [[x + 1, y, P(x + 1, y), P(x + 1, y + 1)], [x, y + 1, P(x, y + 1), P(x + 1, y + 1)]] as [number, number, { x: number; y: number }, { x: number; y: number }][]) {
        const ng = gat(nx, ny);
        const right = nx > x;
        if (land && wet(ng)) face(a, b, 0, 10, right ? 0x4a3e47 : 0x5a4c55); // canal wall or bridge side
        if (ng === G.Void) {
          if (wet(gt)) { face(a, b, 10, 64, 0x2d7393); for (let k = 0; k < 4; k++) { const t = rr(x * 9 + y * 5 + k); ov.fillStyle(0xbfe6f2, 0.6); ov.fillRect(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + 12, 1, 40); } continue; }
          const lip = gt === G.Grass ? 0x55621f : 0x5c5058;
          face(a, b, 0, 5, lip);
          face(a, b, 5, 34, right ? 0x5c3f33 : 0x6e4c3c);
          face(a, b, 34, 58, right ? 0x45302a : 0x553a30);
          for (let k = 0; k < 5; k++) { const t = rr(x * 31 + y * 17 + k), z = 8 + rr(x + y * 3 + k * 7) * 44; ov.fillStyle(0x7a6a62); ov.fillRect(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + z, 3, 2); }
        }
      }
      // bridge rails along water-facing edges
      if (gt === G.Bridge) {
        const edges: [number, number, { x: number; y: number }, { x: number; y: number }][] = [
          [x - 1, y, P(x, y), P(x, y + 1)], [x, y - 1, P(x, y), P(x + 1, y)], [x + 1, y, P(x + 1, y), P(x + 1, y + 1)], [x, y + 1, P(x, y + 1), P(x + 1, y + 1)]];
        for (const [nx, ny, a, b] of edges) if (wet(gat(nx, ny))) { face(a, b, -6, 0, 0x8c7c80); face(a, b, -7, -5, 0xa89a9c); }
      }
      // dashed centre lines on the two-lane roads
      if (gt === G.Road || gt === G.Bridge) {
        if ([9, 21, 31].includes(y - 1) && gat(x, y - 1) !== G.Void && (gat(x, y - 1) === G.Road || gat(x, y - 1) === G.Bridge) && x % 2 === 0) { const a = P(x + 0.25, y), b = P(x + 0.75, y); ov.lineStyle(2, 0xd9a441); ov.lineBetween(a.x, a.y, b.x, b.y); }
        if ([9, 21, 31].includes(x - 1) && (gat(x - 1, y) === G.Road || gat(x - 1, y) === G.Bridge) && y % 2 === 0) { const a = P(x, y + 0.25), b = P(x, y + 0.75); ov.lineStyle(2, 0xd9a441); ov.lineBetween(a.x, a.y, b.x, b.y); }
      }
        };
    for (let k = 0; k < map.w + map.h; k++) for (let x = 0; x <= k; x++) {
      const y = k - x; if (x >= map.w || y >= map.h) continue;
      const gt = gat(x, y); if (gt === G.Void) continue;
      const s = toScreen(x, y), v = (x * 7 + y * 13) % 3;
      if (gt === G.Water) rt.draw(`g6_${v}`, s.x - TW / 2, s.y + 10);
      else rt.draw(`g${gt === G.Bridge ? G.Road : gt}_${v}`, s.x - TW / 2, s.y);
    }
    // walls, rails, cliffs and road lines in one pass (the island outline is smooth, so cliffs never cover land)
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) { const gt = gat(x, y); if (gt !== G.Void) decorate(x, y, gt); }
    // helipad H
    { const pads: number[][] = []; for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (gat(x, y) === G.Pad) pads.push([x, y]);
      if (pads.length) { const cx = pads.reduce((a, p) => a + p[0], 0) / pads.length + 0.5, cy = pads.reduce((a, p) => a + p[1], 0) / pads.length + 0.5;
        ov.lineStyle(4, 0xe0a83a); const L = (a: number[], b: number[]) => { const p = P(cx + a[0], cy + a[1]), q = P(cx + b[0], cy + b[1]); ov.lineBetween(p.x, p.y, q.x, q.y); };
        L([-0.5, -0.45], [-0.5, 0.45]); L([0.5, -0.45], [0.5, 0.45]); L([-0.5, 0], [0.5, 0]); } }
    rt.draw(ov, 0, 0); ov.destroy();

    this.blds = map.buildings.map((b, i) => {
      const t = buildingTex(this, b, i);
      const bot = toScreen(b.x + b.w, b.y + b.d), cen = toScreen(b.x + b.w / 2, b.y + b.d / 2);
      const img = this.add.image(bot.x, bot.y, t.key).setOrigin(b.w * 32 / t.w, 1).setDepth(cen.y);
      return { img, b, x: cen.x, y: cen.y, top: bot.y - t.h, base: bot.y, bx: bot.x, l: bot.x - b.w * 32, r: bot.x + b.d * 32 };
    });
    this.props = map.props.map(p => {
      const s = toScreen(p.x, p.y);
      const key = p.kind === 'barrier' || p.kind === 'truck' ? `${p.kind}_${p.rot ? 1 : 0}` : p.kind;
      const img = this.add.image(s.x, s.y, key);
      const oy: Record<string, number> = { tree: 48 / 54, lamp: 42 / 46, crate: 30 / 36, barrier: 30 / 40, truck: 50 / 72, mast: 92 / 96, dish: 60 / 64 };
      img.setOrigin(0.5, oy[p.kind] ?? 1).setDepth(s.y);
      return { p, img, down: false };
    });
    for (const u of this.sim.units) {
      const team = u.team;
      const shadow = this.add.image(0, 0, 'shadow').setDepth(-50).setScale(u.kind === 'tank' ? 1.5 : 1.3);
      const lowKey = u.kind === 'mech' ? `legs_${team}_0` : u.kind === 'tank' ? 'hull_0' : 'tbase';
      const highKey = u.kind === 'mech' ? `torso_${team}_0` : u.kind === 'tank' ? 'tturret_0' : 'tgun_0';
      const low = this.add.image(0, 0, lowKey).setOrigin(SPR_CX / SPR, SPR_CY / SPR);
      const high = this.add.image(0, 0, highKey).setOrigin(SPR_CX / SPR, SPR_CY / SPR);
      this.views.push({ u, shadow, low, high, smokeT: 0 });
    }
    this.ground = this.add.graphics().setDepth(-60);
    this.fx = this.add.graphics().setDepth(1e5);
    this.top = this.add.graphics().setDepth(2e5);
    this.sel = this.sim.player[0];

    // camera
    const cam = this.cameras.main;
    cam.setBackgroundColor('#141725');
    cam.setBounds(-200, -100, MAP_PX_W + 400, MAP_PX_H + 200);
    this.setZoom(1);
    const p = toScreen(this.sel.x + 3, this.sel.y);
    cam.centerOn(p.x, p.y);

    // input
    this.input.addPointer(2);
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);
    this.input.on('wheel', (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      const i = ZOOMS.indexOf(this.zoom) + (dy > 0 ? -1 : 1);
      this.zoomAt(ZOOMS[Phaser.Math.Clamp(i, 0, ZOOMS.length - 1)], this.input.activePointer.x, this.input.activePointer.y);
    });
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.onResize, this));
    const vis = () => { if (document.hidden) this.setPaused(true); };
    document.addEventListener('visibilitychange', vis);
    this.events.once('shutdown', () => document.removeEventListener('visibilitychange', vis));
  }

  onResize(size: Phaser.Structs.Size) { this.cameras.main.setSize(size.width, size.height); }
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
  setPaused(p: boolean) { this.paused = p; }
  togglePause() { this.setPaused(!this.paused); }
  toggleSlow() { this.speed = this.speed === 1 ? 0.35 : 1; }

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
    this.g = 'pending'; this.downAt = { x: p.x, y: p.y }; this.downT = this.time.now;
    this.startScroll = { x: this.cameras.main.scrollX, y: this.cameras.main.scrollY };
    this.drawn = [];
  }
  onMove(p: Phaser.Input.Pointer) {
    if (this.uiPointers.has(p.id) || !p.isDown) return;
    const cam = this.cameras.main;
    if (this.g === 'pinch') {
      const ps = this.activePtrs(); if (ps.length < 2) return;
      const d = Phaser.Math.Distance.Between(ps[0].x, ps[0].y, ps[1].x, ps[1].y);
      const z = Phaser.Math.Clamp(this.zoom0 * d / this.pinch0, ZOOMS[0], ZOOMS[ZOOMS.length - 1]);
      this.zoomAt(z, (ps[0].x + ps[1].x) / 2, (ps[0].y + ps[1].y) / 2);
      // two-finger pan follows the midpoint
      const mid = { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2 };
      const pm = { x: (ps[0].prevPosition.x + ps[1].prevPosition.x) / 2, y: (ps[0].prevPosition.y + ps[1].prevPosition.y) / 2 };
      cam.scrollX -= (mid.x - pm.x) / (this.zoom * DPR) / 2; cam.scrollY -= (mid.y - pm.y) / (this.zoom * DPR) / 2;
      return;
    }
    const moved = Phaser.Math.Distance.Between(p.x, p.y, this.downAt.x, this.downAt.y) / DPR;
    if (this.g === 'pending' && moved > MOVE_PX) {
      // dragging that starts on the selected mech draws a path; anywhere else pans
      const hit = this.unitAt(this.downAt.x, this.downAt.y);
      this.g = hit && hit === this.sel && hit.alive ? 'path' : 'pan';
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
      if (this.activePtrs().length < 2) {
        const z = ZOOMS.reduce((a, b) => Math.abs(b - this.zoom) < Math.abs(a - this.zoom) ? b : a);
        this.zoomAt(z, this.cameras.main.width / 2, this.cameras.main.height / 2);
        this.g = 'none';
      }
      return;
    }
    if (this.g === 'pending') this.tap(p.x, p.y);
    else if (this.g === 'path' && this.sel && this.drawn.length) {
      const pts = this.drawn.filter((_, i) => i % 2 === 1 || i === this.drawn.length - 1);
      const end = pts.pop()!;
      this.sim.orderMove(this.sel, end.x, end.y, pts);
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
      if (!u.alive && u.team === 'enemy') continue;
      const s = toScreen(u.x, u.y), d = Math.hypot(s.x - w.x, s.y - 26 - w.y);
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }
  tap(sx: number, sy: number) {
    const u = this.unitAt(sx, sy);
    if (u && u.team === 'player' && u.alive) { this.sel = u; return; }
    if (!this.sel || !this.sel.alive) return;
    const mode = this.ui.mode; this.ui.mode = 'move';
    if (u && u.team === 'enemy') { this.sim.orderAttack(this.sel, u); u.active = true; return; }
    if (mode === 'fire') {
      const bl = this.buildingAtScreen(sx, sy);
      this.command('fire', bl ? { x: bl.b.x + 0.5, y: bl.b.y + 0.5 } : this.pickWorld(sx, sy));
      return;
    }
    const w = this.pickWorld(sx, sy);
    if (mode === 'attackmove') { this.command('attackmove', w); return; }
    this.sim.orderMove(this.sel, w.x, w.y);
    if (this.sel.dest) this.mark(this.sel.dest.x, this.sel.dest.y, 0x8fe388);
  }
  command(kind: 'attackmove' | 'stop' | 'move' | 'fire', w: { x: number; y: number }) {
    if (!this.sel || !this.sel.alive) return;
    if (kind === 'stop') this.sim.orderStop(this.sel);
    else if (kind === 'fire') { this.sim.orderFire(this.sel, w.x, w.y); this.mark(w.x, w.y, 0xff5a36); }
    else if (kind === 'move') { this.sim.orderMove(this.sel, w.x, w.y); if (this.sel.dest) this.mark(this.sel.dest.x, this.sel.dest.y, 0x8fe388); }
    else { this.sim.orderAttackMove(this.sel, w.x, w.y); if (this.sel.dest) this.mark(this.sel.dest.x, this.sel.dest.y, 0xff7a4a); }
  }
  mark(x: number, y: number, c: number) { this.markers.push({ x, y, t: 0.9, c }); }
  centerOnSel() { if (!this.sel) return; const s = toScreen(this.sel.x, this.sel.y); this.cameras.main.pan(s.x, s.y, 250, 'Sine.easeOut'); }

  // ---------- loop ----------
  update(_t: number, dms: number) {
    const dt = Math.min(dms / 1000, 0.1);
    if (!this.paused) {
      this.acc += dt * this.speed;
      while (this.acc >= DT) { this.sim.step(); this.acc -= DT; this.handleEvents(); }
    }
    this.alpha = this.acc / DT;
    this.render(dt);
  }

  handleEvents() {
    for (const ev of this.sim.events) {
      if (ev.e === 'fire') {
        const u = ev.u, s = this.muzzle(u);
        this.flash(s.x, s.y, ev.w.kind === 'energy' ? 0x9fe8ff : 0xffe08a, 0.5);
      } else if (ev.e === 'beam') {
        this.beams.push({ x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2, t: 0.14, c: ev.team === 'player' ? 0x7fdcff : 0xff6a50 });
        if (ev.hit) { const s = toScreen(ev.x2, ev.y2); this.sparks(s.x, s.y - 16, 0x9fe8ff, 4); }
      } else if (ev.e === 'impact') {
        const s = toScreen(ev.x, ev.y);
        if (ev.kind === 'missile') { this.flash(s.x, s.y - 4, 0xff9a40, 1.3); this.puffs(s.x, s.y, 2, 0x777066); this.knockProps(ev.x, ev.y, 0.8); }
        else this.sparks(s.x, s.y - (ev.hit ? 16 : 0), ev.hit ? 0xffd07a : 0xaaa08a, ev.hit ? 5 : 3);
      } else if (ev.e === 'death') {
        const s = toScreen(ev.u.x, ev.u.y);
        this.flash(s.x, s.y - 14, 0xffb050, 3); this.flash(s.x + 10, s.y - 6, 0xff7030, 2);
        this.puffs(s.x, s.y - 10, 8, 0x4a4540);
        this.cameras.main.shake(220, 0.006);
        if (this.sel === ev.u) this.sel = this.sim.player.find(u => u.alive) ?? null;
      } else if (ev.e === 'bhit') {
        const bl = this.blds.find(q => q.b === ev.b);
        if (bl) { const f = ev.b.hp / ev.b.maxHp, c = Math.round(150 + 105 * f); bl.img.setTint(Phaser.Display.Color.GetColor(c, c, c)); }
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
  muzzle(u: Unit) {
    const s = toScreen(u.x + Math.cos(u.torso) * 0.35, u.y + Math.sin(u.torso) * 0.35);
    return { x: s.x, y: s.y - (u.kind === 'mech' ? 44 : u.kind === 'tank' ? 19 : 26) };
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
    const sec = this.paused ? 0 : dt * this.speed;
    for (const v of this.views) {
      const u = v.u;
      const x = u.px + (u.x - u.px) * a, y = u.py + (u.y - u.py) * a;
      const s = toScreen(x, y);
      const face = lerpAng(u.pface, u.face, a), torso = lerpAng(u.ptorso, u.torso, a);
      const fi = dirIndex(face), ti = dirIndex(torso);
      let bob = 0;
      if (u.kind === 'mech') {
        v.low.setTexture(`legs_${u.team}_${fi}`); v.high.setTexture(`torso_${u.team}_${ti}`);
        bob = u.moving ? Math.abs(Math.sin(u.stride * 3.2)) * 3 : 0;
      } else if (u.kind === 'tank') { v.low.setTexture(`hull_${fi}`); v.high.setTexture(`tturret_${ti}`); }
      else v.high.setTexture(`tgun_${ti}`);
      v.shadow.setPosition(s.x, s.y + 2);
      v.low.setPosition(s.x, s.y).setDepth(s.y);
      v.high.setPosition(s.x, s.y - bob).setDepth(s.y + 0.5);
      if (!u.alive) {
        v.low.setTint(0x3a3633); v.high.setTint(0x2e2a28);
        if (u.kind === 'mech') v.high.setPosition(s.x + 6, s.y + 18).setAngle(12);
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
    // projectiles
    const live = new Set<number>();
    for (const p of this.sim.projs) {
      if (p.delay > 0) continue;
      live.add(p.id);
      let img = this.projViews.get(p.id);
      if (!img) { img = this.add.image(0, 0, p.kind === 'missile' ? 'missile' : 'tracer'); this.projViews.set(p.id, img); }
      const x = p.px + (p.x - p.px) * a, y = p.py + (p.y - p.py) * a, z = p.pz + (p.z - p.pz) * a;
      const s = toScreen(x, y), lift = p.kind === 'missile' ? 22 + z * 32 : 22;
      img.setPosition(s.x, s.y - lift).setDepth(s.y + 40);
      const e = toScreen(p.tx, p.ty), st = toScreen(p.sx, p.sy);
      img.setRotation(Math.atan2(e.y - st.y, e.x - st.x));
      if (p.kind === 'missile' && Math.random() < 0.5 && sec > 0) {
        const t = this.add.image(s.x, s.y - lift, 'puff').setTint(0xbbb5a8).setAlpha(0.5).setScale(0.3).setDepth(s.y + 39);
        this.tweens.add({ targets: t, alpha: 0, scale: 0.8, duration: 500, onComplete: () => t.destroy() });
      }
    }
    for (const [id, img] of this.projViews) if (!live.has(id)) { img.destroy(); this.projViews.delete(id); }

    // ground overlays: selection, path, markers
    const gg = this.ground; gg.clear();
    if (this.sel && this.sel.alive) {
      const u = this.sel, s = toScreen(u.px + (u.x - u.px) * a, u.py + (u.y - u.py) * a);
      gg.lineStyle(2, 0x8fe388, 0.9); gg.strokeEllipse(s.x, s.y, 72, 34);
      // path dots
      let prev = { x: u.x, y: u.y };
      gg.fillStyle(u.order === 'attackmove' ? 0xff7a4a : 0x8fe388, 0.8);
      for (const wp of u.path) {
        const d = Math.hypot(wp.x - prev.x, wp.y - prev.y), n = Math.floor(d / 0.5);
        for (let k = 1; k <= n; k++) { const q = toScreen(prev.x + (wp.x - prev.x) * k / n, prev.y + (wp.y - prev.y) * k / n); gg.fillRect(q.x - 1.5, q.y - 1, 3, 2); }
        prev = wp;
      }
      if (u.dest) { const q = toScreen(u.dest.x, u.dest.y); gg.lineStyle(2, u.order === 'attackmove' ? 0xff7a4a : 0x8fe388); gg.strokeEllipse(q.x, q.y, 22, 11); }
    }
    for (const m of this.markers) {
      m.t -= dt; const q = toScreen(m.x, m.y), k = 1 - m.t / 0.9;
      gg.lineStyle(2, m.c, Math.max(0, m.t)); gg.strokeEllipse(q.x, q.y, 20 + k * 40, 10 + k * 20);
    }
    this.markers = this.markers.filter(m => m.t > 0);
    // drawn path preview
    if (this.g === 'path' && this.drawn.length && this.sel) {
      gg.lineStyle(3, 0x8fe388, 0.8); gg.beginPath();
      const s0 = toScreen(this.sel.x, this.sel.y); gg.moveTo(s0.x, s0.y);
      for (const d of this.drawn) { const q = toScreen(d.x, d.y); gg.lineTo(q.x, q.y); }
      gg.strokePath();
    }

    // beams
    const fx = this.fx; fx.clear();
    for (const b of this.beams) {
      b.t -= dt;
      const s1 = toScreen(b.x1, b.y1), s2 = toScreen(b.x2, b.y2);
      fx.lineStyle(4, b.c, 0.35 * Math.max(0, b.t / 0.14)); fx.lineBetween(s1.x, s1.y - 44, s2.x, s2.y - 22);
      fx.lineStyle(1.5, 0xffffff, Math.max(0, b.t / 0.14)); fx.lineBetween(s1.x, s1.y - 44, s2.x, s2.y - 22);
    }
    this.beams = this.beams.filter(b => b.t > 0);

    // health bars and target brackets
    const tg = this.top; tg.clear();
    for (const v of this.views) {
      const u = v.u; if (!u.alive) continue;
      if (u.team === 'enemy' && !u.active && u.hp === u.maxHp) continue;
      const s = toScreen(u.px + (u.x - u.px) * a, u.py + (u.y - u.py) * a);
      const w = 40, y = s.y - (u.kind === 'mech' ? 84 : 58);
      tg.fillStyle(0x000000, 0.6); tg.fillRect(s.x - w / 2 - 1, y - 1, w + 2, 5);
      const f = u.hp / u.maxHp;
      tg.fillStyle(u.team === 'player' ? (f > 0.35 ? 0x8fe388 : 0xffc24a) : 0xff5a36); tg.fillRect(s.x - w / 2, y, w * f, 3);
    }
    const ff = this.sel?.alive ? this.sel.fire : null;
    if (ff) {
      const s = toScreen(ff.x, ff.y), yy = s.y - (ff.b ? 24 : 0);
      tg.lineStyle(2, 0xff5a36, 1); tg.strokeCircle(s.x, yy, 14);
      tg.lineBetween(s.x - 22, yy, s.x - 8, yy); tg.lineBetween(s.x + 8, yy, s.x + 22, yy);
      tg.lineBetween(s.x, yy - 22, s.x, yy - 8); tg.lineBetween(s.x, yy + 8, s.x, yy + 22);
      if (ff.b) {
        const bl = this.blds.find(q => q.b === ff.b);
        if (bl) { const f = ff.b.hp / ff.b.maxHp, by = bl.top - 8; tg.fillStyle(0x000000, 0.6); tg.fillRect(bl.x - 21, by - 1, 42, 5); tg.fillStyle(0xffc24a); tg.fillRect(bl.x - 20, by, 40 * f, 3); }
      }
    }
    const aim = this.sel?.alive ? (this.sel.target ?? this.sel.aim) : null;
    if (aim && aim.alive) {
      const s = toScreen(aim.x, aim.y), r = 30, yy = s.y - 26, k = 7;
      tg.lineStyle(2, 0xff5a36, 1);
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        tg.beginPath(); tg.moveTo(s.x + sx * r, yy + sy * r - sy * k); tg.lineTo(s.x + sx * r, yy + sy * r); tg.lineTo(s.x + sx * r - sx * k, yy + sy * r); tg.strokePath();
      }
    }
  }
}
