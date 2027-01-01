import { lab, drillFromQuery } from './awareness';
import { feedback, milestone } from './playtest';
import { bayReady } from './launch';
import { coverGame, frames } from './performance';
import { warmDesert } from './desertArt';
import { buildLabel, updates } from './updates';
import { music } from './music';
import { sfx } from './sound';
import { saveTacticalPause, tacticalPausePref } from './tacticalPause';
import './discovery/garage.css';
import { line as recoveryLine } from './crossingCopy';
import { wardenArrival } from './discovery/wardenArrival';
import './discovery/rebuild.css';
// The hangar frames the squad above the deck. In portrait, swipe sideways between bays.
// Phaser draws the space; the menus (repair, refit, research, deploy) are an HTML layer on top, which suits lists and touch.
import Phaser from 'phaser';
import { Hunter } from './hunter';
import { makeArt, SPR, SPR_CX, SPR_CY } from './art';
import { DPR, UIS, UI_SIZES, uiSizePref, saveStore, missionStore } from './world';
import { CHASSIS, LOCS, coolShare, OVERHEAT, type Loc } from './sim';
import { ITEMS, HARDPOINTS, LOC_NAME, type Item } from './items';
import {
  BAY_ORDER, enableExperimentals, campaign, restoreFirstContact, saveCampaign, resetCampaign, unlockMechs, repairStep, repair, patchUp, needsPatch, repairCost, repairCharge, wrecked, maxArmor, loadoutTons, damage, type RosterMech,
} from './campaign';
import { loadStars, resetTraining, TUT_LIST } from './tutorials';
import { openRoostPicker } from './roostPicker';
import { scenarioIds, selectExercise, fieldTest } from './range';
import { openRangePanel } from './rangePanel';
import { resetRuns } from './sandboxReport';
import { inspectWeapon, loadoutStrip, warmLoadout, bindArsenal, changeWeapon, confirmRefit, drawChoices, switchSlot, refitDock, selectSlot, visitDesign, type Refit } from './discovery/refit';
import { missionAccess, missionSheet } from './discovery/missions';
import { buildStation, preloadStation } from './discovery/station';
import { bayAnchor, bayPlacement, lens, rigScale, standardHeadroom, stationFraming } from './discovery/bay';
import { garageLabels, glyph } from './discovery/details';
import { garageResources, garageTabs, type GarageTab, labCompletionPending, labSheet, renderLab } from './discovery/lab';

const REFIT_MS=340;
const REFIT_MOTION={duration:REFIT_MS,ease:'Sine.easeInOut'};
let simulatorLinkConsumed = false;
export class Hangar extends Phaser.Scene {
  private hunter?: Hunter;
  private lift?:ReturnType<typeof wardenArrival>;
  private welcome=false;
  private serviced=false;
  private lastJob?:{i:number;part?:Loc;rebuilt:boolean};
  private kestrel?: Hunter;
  private bastion?: Hunter;
  static lastPage = 0;
  garageTab: GarageTab = 'bay';
  refit?:Refit;
  private focusedBay=false;
  private resourceBar!:HTMLElement;
  private panels!:HTMLDivElement;
  private barSlide={offset:0};
  private resizePending=false;
  W = 0; H = 0; floorY = 0; S = 4; bayX: number[] = []; bayW = 100; tall = false; page = 0;
  get wide() { return !this.tall && this.W >= 790; }
  private station!: ReturnType<typeof buildStation>;
  hud!: HTMLDivElement; open: { kind: 'mech'; i: number } | { kind: 'settings' } | null = null;
  private pan?: Phaser.Tweens.Tween;
  drag: { x:number; y:number; sx:number; swiping:boolean; caught:boolean; last:number; velocity:number } | null = null;
  msg = ''; msgT = 0;
  constructor() { super('hangar'); }

  private resuming() {
    return !(import.meta.env.MODE === 'review' && this.recoveryReview()) && !!saveStore.get();
  }

  private drillLink() {
    if (simulatorLinkConsumed || missionStore.linkedTraining) return;
    const drill=drillFromQuery(new URLSearchParams(location.search),import.meta.env.MODE==='ambush');
    if (drill && (drill==='h1e' || import.meta.env.MODE==='ambush' || !this.resuming())) return drill;
  }

  private roostReview() {
    if (import.meta.env.MODE!=='roost' || simulatorLinkConsumed || missionStore.linkedTraining) return false;
    return (new URLSearchParams(location.search).get('sim')??'roost')==='roost';
  }

  preload() {
    if (this.drillLink() || this.roostReview()) return;
    if (!missionStore.linkedTraining && !this.resuming()) preloadStation(this);
  }

  create() {
    // On a normal build, saved missions take precedence over simulator links.
    const entry = simulatorLinkConsumed ? null : new URLSearchParams(location.search).get('sim');
    const roost=this.roostReview();
    if (!simulatorLinkConsumed && new URLSearchParams(location.search).get('lab')==='pc14') this.garageTab='research';
    const d=this.drillLink();
    simulatorLinkConsumed = true;
    lab.drill=undefined;
    if (d) { lab.select(d); this.launchSimulator(); return; }
    if (import.meta.env.MODE==='review' && entry==='rings' && !this.resuming() && !missionStore.linkedTraining) {
      selectExercise({course:'cover',targets:['Raider','tank'],live:true,trial:true,fog:false,rings:true});
      this.launchSimulator();
      return;
    }
    if (roost) {
      // Keep the 3D bay idle while the flight test waits for a deployment.
      this.garageTab='missions';
      coverGame(this.game,true);
      openRoostPicker(()=>this.launchSimulator());
      return;
    }
    if (missionStore.linkedTraining || this.resuming()) return this.launchWorld();
    const preset = scenarioIds.find(id => id === entry);
    const setup = entry === 'setup' || entry === 'practice' || !!preset;
    if (setup) this.garageTab = 'missions';
    this.resizePending=false;
    // Preserve the selected hardpoint across real layout changes.
    if (this.open || this.garageTab!=='bay') this.refit=undefined;
    this.focusedBay=false;
    this.warmAt = this.time.now + 180;
    this.pan=undefined;
    this.tweens.setLagSmooth(500,33);
    this.drag=null;
    music.start(this.sound, 'hangar');
    if (loadStars().tut0) restoreFirstContact();
    const recovered=campaign().roster.findIndex(m=>m.rescued);
    if(recovered>=0 && !this.open && !this.refit && this.garageTab==='bay')Hangar.lastPage=recovered;
    this.lift=undefined;
    this.serviced=false;
    this.lastJob=undefined;
    this.welcome=!!campaign().wardenArrival && recovered>=0 && !this.open && !this.refit && this.garageTab==='bay';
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
      this.lift?.finish();
      // Let a second finger stroke catch the moving camera at its current position.
      const caught=this.pan?.isPlaying() ?? false;
      if(caught) this.pan?.stop();
      this.drag = { x:p.x, y:p.y, sx:this.cameras.main.scrollX, swiping:false,
        caught, last:p.downTime, velocity:0 };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const d = this.drag; if (!d || !p.isDown) return;
      const dx = (p.x - d.x) / DPR, dy = (p.y - d.y) / DPR;
      if (!d.swiping) {
        if (Math.hypot(dx, dy) <= 8) return;
        // Discard vertical drags entirely so releasing over a mech cannot open it.
        if (this.refit || !this.tall || campaign().roster.length === 1 || Math.abs(dx) <= Math.abs(dy)) {
          this.cancelDrag(); return;
        }
      }
      const c=this.cameras.main;
      const x=Phaser.Math.Clamp(d.sx - dx, this.scrollFor(0) - 40, this.scrollFor(campaign().roster.length - 1) + 40);
      const dt=Math.max(1,p.moveTime-d.last);
      const speed=(x-c.scrollX)/dt;
      d.velocity=d.swiping ? Phaser.Math.Linear(d.velocity,speed,1-Math.exp(-dt/32)) : speed;
      d.last=p.moveTime;
      d.swiping=true;
      c.scrollX=x;
    });
    this.input.on('pointerupoutside',this.cancelDrag,this);
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const d = this.drag; this.drag = null;
      if (!d) return;
      const dx = (p.x - d.x) / DPR, dy = (p.y - d.y) / DPR;
      if (d.swiping || d.caught) {
        const change = d.swiping && !p.wasCanceled && Math.abs(dx) > Math.max(50, Math.abs(dy));
        const next=change ? this.page - Math.sign(dx) : this.page;
        if (next===this.page || !campaign().roster[next]) this.panToPage(0);
        else this.goPage(next,p.upTime-d.last>80 ? 0 : d.velocity);
        return;
      }
      if (p.wasCanceled || Math.hypot(dx, dy) > 8) return;
      // tap a mech to open its bay
      const {x,y}=this.cameras.main.getWorldPoint(p.x,p.y);
      const i = campaign().roster.findIndex(m => Math.abs(x - this.bayX[BAY_ORDER.indexOf(m.chassis)]) < this.bayW / 2 && y < this.floorY + 20 && y > this.floorY - bayAnchor * this.S - 20);
      if (i >= 0 && (!this.refit || this.refit.i===i)) {
        const m=campaign().roster[i], model=this.modelFor(m.chassis);
        const slot=model?.weaponAt(x,y,m.loadout,9/UIS*DPR/this.cameras.main.zoom)??-1;
        if (slot>=0 || !this.refit) this.openRefit(i,slot>=0 ? slot : undefined);
      }
    });
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => { this.scale.off('resize', this.onResize, this); this.hud?.remove(); });
    const inspector = () => coverGame(this.game, this.open?.kind==='mech' || this.garageTab!=='bay' || !!document.querySelector('dialog.s3[open]'));
    window.addEventListener('bay-inspector', inspector);
    this.events.once('shutdown', () => window.removeEventListener('bay-inspector', inspector));
    this.makeHud();
    const warden=campaign().roster[recovered];
    if(warden && this.hunter){
      this.lift=wardenArrival(this,this.station.pads[BAY_ORDER.indexOf('Warden')],this.hunter,warden,this.tall,this.welcome,()=>{
        delete campaign().wardenArrival;
        saveCampaign();
        this.hud.querySelector('.second-chance')?.classList.add('landed');
        // Fonts can settle during the lift. Reuse the current bay framing.
        this.alignPad(true);
      });
    }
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
        ? `Retreated. +${last.salvage} salvage kept.`
        : `${result}. +${last.salvage} salvage.`);
      campaign().last = null;
      saveCampaign();
    }
    if (this.garageTab==='bay' && !this.open && labCompletionPending()) {
      notices.push(`Research complete. Open the ${garageLabels.research} to reveal your new weapon.`);
    }
    if (notices.length && !this.welcome) this.flash(notices.join(' '));
  }
  onResize() {
    // Phaser also emits RESIZE when polling a shifted canvas after a dialog
    // closes. Rebuilding at the same size resets the bay, rigs and Refit tween.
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
  private cancelDrag() {
    const d=this.drag;
    this.drag=null;
    if(d?.caught || d?.swiping) this.panToPage(0);
  }
  private panToPage(velocity:number) {
    const c=this.cameras.main;
    this.tweens.killTweensOf(c);
    const scrollX=this.scrollFor(this.page), distance=scrollX-c.scrollX;
    if(Math.abs(distance)<.01 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      c.setScroll(scrollX,c.scrollY).setZoom(DPR);
      return;
    }
    // Cubic Hermite interpolation matches release speed and brakes to rest.
    // Limit the tangent so even a fast flick can't pass the destination.
    const duration=160+140*Math.min(1.35,Math.abs(distance)/this.W);
    const slope=Phaser.Math.Clamp(velocity*duration/distance,0,2.5);
    const ease=(t:number)=>t*t*(3-2*t)+slope*t*(1-t)*(1-t);
    // A delayed browser frame shouldn't spend the entire glide in one step.
    // Limit this to the hangar pan and restore Phaser's defaults on landing.
    this.tweens.setLagSmooth(50,33);
    this.pan=this.tweens.add({targets:c,scrollX,zoom:DPR,duration,ease});
    // Phaser normally consumes the first update just sampling the start value.
    this.pan.update(0);
  }
  goPage(n: number, velocity=0) {
    this.page = Hangar.lastPage = Phaser.Math.Clamp(n, 0, campaign().roster.length - 1);
    if (this.tall && !this.refit) this.panToPage(velocity);
    const dock=this.panels.querySelector<HTMLElement>('.dock.s3-bay');
    if (dock && this.garageTab==='bay' && !this.refit && !this.open && !this.focusedBay) {
      // Switching mechs only changes the tray. Keep the tabs, resources and
      // notifications mounted, including their focus and any active timers.
      dock.outerHTML=this.bayDock();
      drawChoices(this.panels);
      this.alignPad();
    } else this.renderHud();
  }

  // ---------- the space ----------
  build() {
    this.bayW = this.tall ? this.W : this.W / 3;
    this.bayX = BAY_ORDER.map((_,i) => this.bayW * (i + .5));
    this.floorY = this.H;
    this.station = buildStation(this, this.bayX, this.bayW, this.floorY, this.tall, BAY_ORDER.indexOf('Bastion'));
    this.fitStation(this.H);
    this.hunter = undefined; this.kestrel = undefined; this.bastion = undefined;
    // the squad, huge; wrecked mechs slump dark in their bay
    campaign().roster.forEach(m => {
      const i = BAY_ORDER.indexOf(m.chassis);
      const d = [3, 2, 1][i], wr = wrecked(m);
      const pad = this.station.pads[i];
      const floor = this.add.graphics().setDepth(-2);
      const placement = bayPlacement(CHASSIS[m.chassis].cls);
      const bx = placement.side * lens.pixelsPerUnit;
      // Flatten the light pools onto the same nearly edge-on deck as the soles.
      for (let r=10; r>0; r--) {
        floor.fillStyle(0x080e12,.062).fillEllipse(bx,0,(28+3*r)*rigScale*placement.size,(1.5+.39*r)*rigScale*placement.size);
      }
      const fallbackScale = rigScale * placement.size;
      const low = this.add.image(0, 0, 'legs_player_' + d).setOrigin(SPR_CX / SPR, SPR_CY / SPR).setScale(fallbackScale).setDepth(-1);
      const high = this.add.image(0, 0, 'torso_player_' + d).setOrigin(SPR_CX / SPR, SPR_CY / SPR).setScale(fallbackScale).setDepth(-.5);
      pad.add([floor,low,high]).sort('depth');
      if (wr) { low.setTint(0x4a4644); high.setTint(0x3a3634).setAngle(8); }
      else if (damage(m) > 0) high.setTint(0xd8c8b8);
      if (m.chassis === 'Warden') this.hunter = new Hunter(this, low, high, placement);
      if (m.chassis === 'Kestrel') this.kestrel = new Hunter(this, low, high, placement, 'kestrel/k02');
      if (m.chassis === 'Bastion') this.bastion = new Hunter(this, low, high, placement, 'bastion/h1-07a');
    });
    this.cameras.main.setScroll(this.tall ? this.scrollFor(this.page) : 0, 0);
    this.station.update(0);
  }

  private fitStation(height: number) {
    const { scale, extension } = stationFraming(this.bayW, height, this.tall && !this.refit);
    this.S = rigScale * scale;
    this.station.fit(scale, extension);
    return scale;
  }

  private warmAt = 0;
  update(_t: number, dms: number) {
    if (this.garageTab !== 'bay') return;
    const start = frames.begin();
    const dt = dms / 1000;
    this.station.update(dt);
    // The camera can move the cached full-resolution poses without rerendering
    // the rigs, pilots and weapons or copying their textures between contexts.
    // Include the landing frame so the last camera step reaches the display
    // before any cost of resuming the idle animation.
    const panning=this.tall && !this.refit && (this.drag || this.pan);
    if(this.pan && !this.pan.isPlaying()) {
      this.tweens.setLagSmooth(500,33);
      this.pan=undefined;
    }
    const roster=campaign().roster;
    roster.forEach((m,i) => {
      const model = this.modelFor(m.chassis);
      if (model && (!this.tall || (this.page===i && !panning))) {
        model.hangar(dt, m.armor, m.loadout);
        if (i === this.page && model.bayVisible) bayReady();
      }
    });
    this.lift?.update(dt,!!roster[this.page]?.rescued && !panning && !this.open && !this.refit);
    // Warm the nearest remaining mech first. Time-slice the first draws,
    // and never prepare the other bays in response to a touch. A failed
    // model with a visible fallback mustn't block the remaining bays.
    if (this.tall && !panning && !this.open && !this.refit && _t >= this.warmAt &&
        this.modelFor(roster[this.page].chassis)?.bayVisible) {
      const pending=roster.filter(m=>!this.modelFor(m.chassis)?.bayVisible);
      const next=this.page===roster.length-1 ? pending[pending.length-1] : pending[0];
      if (next) {
        const model=this.modelFor(next.chassis)!;
        model.hangar(0,next.armor,next.loadout);
        if (model.modelReady) warmLoadout(next);
        this.warmAt=_t+(model.modelReady ? 150 : 65);
      } else this.warmAt=Infinity;
    }
    frames.drawDone(start);
    if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) this.hud?.querySelector('.msg')?.remove(); }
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
    // Keep the resource bar mounted when Refit rebuilds its weapon list.
    this.resourceBar=document.createElement('header');
    this.resourceBar.className='bar garage-bar';
    this.panels=document.createElement('div');
    this.hud.append(this.resourceBar,this.panels);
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

  private openRefit(i:number,slot?:number) {
    if (this.refit?.i===i && slot!==undefined) {
      if (this.refit.slot===slot) return;
      switchSlot(this.refit,slot);
    } else this.refit=selectSlot(i,slot);
    if(this.page!==i) this.goPage(i);
    else this.renderHud();
  }

  // The same camera follows the selected pad into Refit. Size the shot from
  // the actual space above the tray, or to its left in landscape.
  private alignPad(immediate=false) {
    const dock=this.hud.querySelector<HTMLElement>('.dock');
    if(!dock) return;
    // Use the catalog's short label only when the full name won't fit.
    const names=Array.from(dock.querySelectorAll<HTMLElement>('.bay-loadout b[data-short]'));
    const clipped=names.filter(name=>name.scrollWidth>name.clientWidth);
    for(const name of clipped) name.textContent=name.dataset.short!;
    const c=this.cameras.main, scale=this.tall?UIS:1;

    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const move=(scrollX:number,scrollY:number,zoom:number)=>{
      this.tweens.killTweensOf(c);
      if(immediate || reduced) c.setScroll(scrollX,scrollY).setZoom(zoom);
      else this.tweens.add({targets:c,scrollX,scrollY,zoom,...REFIT_MOTION});
    };
    if(this.refit) {
      if(this.focusedBay) return; // previews and loadout changes must not restart the shot
      this.focusedBay=true;
      const width=this.tall?this.W:dock.offsetLeft;
      const height=this.tall?dock.offsetTop/scale:this.H;
      const inset=parseFloat(getComputedStyle(this.hud).getPropertyValue('--safe-top'))||0;
      const top=(inset+16)/UIS;
      const room=height-top-10/UIS;
      // Use one Refit shot for the squad. Leave room for the raised launcher
      // and the full idle sweep of the two longest guns on Bastion.
      const bay=BAY_ORDER.indexOf(campaign().roster[this.refit.i].chassis);
      if (immediate) this.fitStation(room);
      const head=(campaign().experimentalWeapons && BAY_ORDER[bay]==='Bastion' ? bayAnchor : standardHeadroom)*this.S;
      const deck=(lens.bottom-lens.deck)*this.S/rigScale;
      const zoom=Math.min(this.tall?1.18:2.25,room/(head+deck),width/(104*this.S));
      const foot=top+(room+(head-deck)*zoom)/2;
      move(this.bayX[bay]-width/(2*zoom),this.floorY-foot/zoom,DPR*zoom);
      return;
    }
    // Measure the actual HUD rails, including safe areas and wrapped text.
    // Measure the final layout before starting the dock transition.
    const top=(this.resourceBar.offsetTop+this.resourceBar.offsetHeight)/scale;
    const bottom=dock.offsetTop/scale;
    const fit=this.fitStation(bottom - top);
    const spare=Math.max(0,bottom-top-(lens.bottom-lens.top)*fit);
    const foot=bottom-(lens.bottom-lens.deck)*fit-Math.min(spare*.4,60*fit);
    const scrollY=this.floorY-foot;
    if(this.focusedBay) {
      move(this.tall?this.scrollFor(this.page):0,scrollY,DPR);
      this.focusedBay=false;
    } else c.scrollY=scrollY;
  }

  private launchSimulator() {
    this.open=null;
    this.refit=undefined;
    // Waking Phaser ticks immediately. A direct flight test has no bay to update.
    coverGame(this.game,false);
    this.garageTab='bay';
    missionStore.set('sandbox');
    this.launchWorld();
  }

  private launchWorld() {
    // The HUD reads sim.map in create(). A cold launch or a saved mission
    // may still be loading the map's textures when the next frame starts.
    const world = this.scene.get('world');
    world.events.once(Phaser.Scenes.Events.CREATE, () => world.scene.launch('ui'));
    this.scene.start('world');
  }
  onClick(e: Event) {
    const el = (e.target as HTMLElement).closest('[data-a]') as HTMLElement | null; if (!el || (el as HTMLButtonElement).disabled) return;
    this.lift?.finish();
    const a = el.dataset.a!, v = el.dataset.v ?? '', c = campaign();
    if (a === 'feedback') return feedback(this.game);
    if (a === 'update') { updates.activate(); return; }
    if (a === 'later') { updates.later(); return; }
    if(import.meta.env.MODE==='review' && this.recoveryReview() && a==='replay-crossing'){
      location.assign('?training=crossing');return;
    }
    if (a === 'bay' || a === 'missions' || a === 'research') {
      this.refit=undefined;
      this.garageTab = a;
      this.open = null;
      this.msgT = 0;
      this.renderHud();
      return;
    }
    if (a==='hardpoint' || a==='empty-slot' || a==='refit') {
      this.openRefit(this.page,a==='refit'?undefined:+v);
      return;
    }
    if (a==='inspect-weapon' && this.refit) {
      inspectWeapon(this.refit,v,el as HTMLButtonElement);
      return;
    }
    if (a==='back-bay') this.refit=undefined;
    else if ((a==='fit'||a==='remove') && this.refit) {
      const id=a==='remove'?null:v;
      const {i,slot}=this.refit, mech=c.roster[i], previous=mech.loadout[slot];
      const changed=changeWeapon(this.refit,id);
      if (changed) {
        this.modelFor(mech.chassis)?.swapWeapon(slot,previous);
        sfx.refit(!!id);
        this.renderHud();
      } else if (!id || c.roster[this.refit.i].loadout[this.refit.slot]!==id) return;
      confirmRefit(this.hud,this.refit,changed && !!id);
      return;
    }
    else if (a === 'open') {
      this.welcome=false;
      this.open={kind:'mech',i:+v};
    }
    else if (a === 'close') {
      this.open=null;
      this.lastJob=undefined;
      if(this.serviced){coverGame(this.game,false);this.scene.restart();return;}
    }
    else if (a === 'page') { this.goPage(+v); return; }
    else if (a === 'performance') frames.toggle();
    else if (a === 'sfx') sfx.setEnabled(v === 'on');
    else if (a === 'music') music.setEnabled(v === 'on');
    else if (a === 'tactical') saveTacticalPause(v === 'on');
    else if (a === 'settings') { this.refit=undefined; this.open = { kind: 'settings' }; }
    else if (a === 'uisize') { try { localStorage.setItem('mech-ui-size', v); } catch { /* storage blocked */ } window.dispatchEvent(new Event('resize')); this.scene.restart(); return; }
    else if (a === 'repair' || a === 'rebuild') {
      const [i,l]=v.split(':'),part=(l||undefined) as Loc|undefined,m=c.roster[+i];
      const rebuilt=a==='rebuild';
      if(!m || rebuilt!==repairStep(m,part).rebuild || !repair(m,part))return;
      this.serviced=true;
      this.lastJob={i:+i,part,rebuilt};
      sfx.refit(true);
      // Keep the same row under the player's finger, even on short displays.
      const scroll=this.panels.querySelector('.repair-sheet')?.scrollTop??0;
      this.renderHud();
      const sheet=this.panels.querySelector<HTMLElement>('.repair-sheet')!;
      sheet.scrollTop=scroll;
      sheet.querySelector<HTMLElement>(`button[data-v="${v}"]`)?.focus({preventScroll:true});
      return;
    }
    else if(a==='replay-crossing' || (a==='gate-drill' && loadStars().tut0)){
      this.garageTab='bay';coverGame(this.game,false);
      missionStore.set(a==='gate-drill' ? 'gateDrill' : 'tut1');
      return this.launchWorld();
    }
    else if (a === 'patch') { if (patchUp()) this.scene.restart(); return; }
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
      return this.launchWorld();
    }
    else if (a === 'salvage-garage' || a === 'field-repair') {
      this.garageTab='bay';
      coverGame(this.game,false);
      missionStore.linkedTraining=a==='field-repair' ? 'repair' : 'garage';
      return this.launchWorld();
    }
    else if (a === 'sim-setup') { openRangePanel(()=>this.launchSimulator()); return; }
    else if (a === 'sandbox') {
      selectExercise(fieldTest());
      this.launchSimulator();
      return;
    }
    else if (a === 'deploy') {
      if (missionAccess().locked) { this.renderHud(); return; }
      this.garageTab='bay';
      coverGame(this.game,false);
      missionStore.set('dustline');
      return this.launchWorld();
    }
    this.renderHud();
  }

  // armor state of a roster mech, for the plates, tabs and sheet header
  private recoveryReview(){
    const q=new URLSearchParams(location.search);
    return q.get('training')==='crossing' && ['47','48'].includes(q.get('beat')??'');
  }
  state(m: RosterMech) {
    const mx = maxArmor(m), tot = LOCS.reduce((a, l) => a + mx[l], 0), cur = LOCS.reduce((a, l) => a + m.armor[l], 0), f = cur / tot;
    // A single missing point still costs salvage. Reserve 100% for full armor.
    const percent = cur < tot ? Math.min(99, Math.round(100 * f)) : 100;
    const cls = wrecked(m) || m.rescued ? 'bad' : cur < tot ? 'warn' : '';
    const label = wrecked(m) ? 'Wrecked' : m.rescued ? 'Grounded' : cur < tot ? `${percent}% armor` : 'Ready';
    return { f, percent, cls, label, bar: wrecked(m) ? '#ff5a36' : f > 0.6 ? '#8fe388' : '#ffc24a' };
  }

  private bayDock() {
    const c=campaign();
    const m=c.roster[this.page], st=this.state(m), cost=repairCharge(m);
    const welcome=m.rescued && this.welcome ? recoveryLine(47) : undefined;
    const tabs = BAY_ORDER.map(name => {
      const i = c.roster.findIndex(m => m.chassis === name);
      if (i < 0) {
        const hint = name === 'Bastion' ? 'Complete First Contact to unlock Bastion' : 'Complete Pinned at the Crossing to unlock Warden';
        return `<button disabled aria-label="${hint}" title="${hint}">${glyph('lock')}${name}</button>`;
      }
      return `<button class="${i===this.page?'on':''}" aria-pressed="${i===this.page}" data-a="page" data-v="${i}"><span class="dot ${this.state(c.roster[i]).cls}"></span>${name}</button>`;
    }).join('');
    return `<section class="dock s3-bay" aria-label="Mech Bay">
      <div class="tabs">${tabs}</div>
      <div class="identity"><b>${m.chassis}</b><span>${CHASSIS[m.chassis].cls}${m.chassis==='Warden'?' · P1 Ranger':''}</span>
        <strong class="${st.cls}">${m.rescued?'Grounded · ':''}${st.percent}% armor</strong></div>
      <div class="meter"><i style="width:${100*st.f}%;background:${st.bar}"></i></div>
      ${welcome?`<div class="arrival-slot">
        ${loadoutStrip(m)}
        <section class="second-chance ${c.wardenArrival?'':'landed'}" role="status"><b>${welcome.title}</b><div>${welcome.body}</div><strong>${welcome.action}</strong></section>
      </div>`:loadoutStrip(m)}
      <div class="bay-actions">
        <button data-a="refit">${glyph('refit')}Refit</button>
        <button data-a="open" data-v="${this.page}">${glyph('repair')}Repair${damage(m)?`<small>${cost?glyph('salvage')+cost:'Free'}</small>`:''}</button>
      </div>
    </section>`;
  }

  renderHud(initial=false) {
    if (!this.hud) return;
    music.setPanelOpen(this.open !== null || !!this.refit || this.garageTab !== 'bay');
    const c = campaign(), anyReady = c.roster.some(m => !wrecked(m) && !m.rescued);
    const broke = !anyReady && needsPatch();
    const go = broke ? '<button class="go" data-a="patch">Emergency patch-up</button>' : `<button class="go" data-a="deploy" ${anyReady ? '' : 'disabled'}>${this.tall?'Deploy squad':'Deploy'}</button>`;
    const tab = this.garageTab;
    if (this.open?.kind!=='settings') milestone(this.open?'repair':this.refit?'refit':tab);
    let content = '';
    if (tab === 'research') content = labSheet();
    else if (tab === 'missions') content = missionSheet(go);
    else if (this.refit) content=refitDock(this.refit);
    else if (!this.open) content=this.bayDock();
    const message = this.msgT>0 ? `<div class="msg" role="status">${this.msg}</div>` : '';
    const overlay = this.open ? `<div class="scrim" data-a="close"></div>${this.sheet()}` : '';
    const notice = !this.open && !this.refit && tab==='bay' ? '<aside aria-live="polite"></aside>' : '';
    const entering=!initial && !!this.refit && !this.focusedBay;
    const leaving=!this.refit && this.focusedBay;
    // Read the visible edge before replacing the HUD. A quick reversal can
    // start partway through the previous move, and the Bay includes a tab bar.
    const fromTop=this.tall && (entering || leaving)
      ? this.hud.querySelector('.dock')?.getBoundingClientRect().top : undefined;
    if(!this.refit || initial) this.resourceBar.innerHTML=garageResources();
    this.resourceBar.inert=!!this.refit || !!this.open;
    this.panels.innerHTML = (this.refit || this.open?'':garageTabs(tab)) + content + message + overlay + notice;
    if(initial || entering || leaving) this.slideResourceBar(initial);
    if(this.open) {
      this.hud.querySelector('.garage-page')?.setAttribute('inert','');
    }
    // On rotation the old scroll offset can put the installed weapon out of view.
    if(initial && this.refit) this.refit.scroll=undefined;
    if(this.refit) bindArsenal(this.hud,this.refit);
    if(entering || leaving) {
      this.hud.querySelector<HTMLElement>(entering?'.mounts [aria-pressed=true]':'[data-a=refit]')?.focus({preventScroll:true});
    }
    this.renderUpdate();
    coverGame(this.game,this.open?.kind==='mech' || (tab!=='bay' && !this.open) || !!document.querySelector('dialog.s3[open]'));
    if (tab === 'missions' && ['tut0','tut1'].includes(missionAccess().next?.id??'')) warmDesert();
    if (tab==='bay') {
      drawChoices(this.hud);
      this.alignPad(initial);
      if(entering || leaving) this.transitionDock(fromTop);
    }
    if (!this.open && !this.refit && tab==='research') renderLab(this.hud, (action,design) => {
      if (!this.hud?.isConnected || this.garageTab !== 'research') return;
      if (action==='unlock') {
        const count=campaign().roster.length;
        coverGame(this.game,false);
        enableExperimentals();
        this.garageTab='bay';
        this.refit=visitDesign(design,this.page);
        Hangar.lastPage=this.refit?.i ?? this.page;
        if (campaign().roster.length!==count) this.scene.restart();
        else this.goPage(Hangar.lastPage);
        return;
      }
      this.garageTab = action === 'refresh' ? 'research' : action;
      if (action === 'bay') {
        this.refit=visitDesign(design,this.page);
        this.goPage(this.refit?.i ?? this.page);
        return;
      }
      this.renderHud();
    });
  }

  private slideResourceBar(immediate:boolean) {
    // Use the camera's clock so the header cannot uncover the empty space
    // above the room while the first Refit frame is still being drawn.
    const offset=this.refit?-100:0;
    const paint=()=>{
      this.resourceBar.style.transform=`translateY(${this.barSlide.offset}%)`;
    };
    this.tweens.killTweensOf(this.barSlide);
    if(immediate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.barSlide.offset=offset;
      paint();
    } else {
      this.tweens.add({targets:this.barSlide,offset,...REFIT_MOTION,onUpdate:paint});
    }
  }

  private transitionDock(fromTop?:number) {
    const dock=this.hud.querySelector<HTMLElement>('.dock');
    if(!dock?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Only portrait has two bottom panels. In landscape Refit is a sidebar.
    if(fromTop!==undefined) {
      const {bottom,height}=dock.getBoundingClientRect();
      dock.animate([{height:bottom-fromTop+'px'},{height:height+'px'}],
        {duration:REFIT_MS,easing:'cubic-bezier(.37,0,.63,1)'});
    }
    // Keep the panel itself opaque while the controls change.
    for(const el of this.hud.querySelectorAll('.dock > *, .garage-tabs > button')) {
      el.animate([{opacity:0},{opacity:1}],{duration:210,easing:'ease-out'});
    }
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
    const returnBar = `<footer class="sheet-return">${back}</footer>`;
    if (o.kind === 'settings') {
      const allOwned = c.roster.length === BAY_ORDER.length;
      const toggle = (key: string, enabled: boolean) => `<div class="seg">${['On','Off'].map((label,i) => {
        const active = enabled === (i === 0);
        return `<button class="${active ? 'on' : ''}" aria-pressed="${active}" data-a="${key}" data-v="${label.toLowerCase()}">${label}</button>`;
      }).join('')}</div>`;
      const cur = uiSizePref(), names = ['Small', 'Standard', 'Large'];
      const sizes = UI_SIZES.map((v, k) => `<button class="${Math.abs(v - cur) < 0.01 ? 'on' : ''}" data-a="uisize" data-v="${v}">${names[k]}</button>`).join('');
      return `<div class="sheet"><div class="hd"><h2>Settings</h2></div>
        <aside aria-live="polite"></aside>
        <button class="sm" style="width:100%;min-height:46px;color:#ffcf77" data-a="feedback">Submit feedback</button>
        <h3>Sound effects</h3>${toggle('sfx',sfx.enabled)}
        <h3>Music</h3>${toggle('music',music.enabled)}
        <h3>Tactical pause</h3><div class="dim" style="margin-bottom:8px">Switch to Plan when your squad spots a new enemy. Enemies in the same wave trigger one pause.</div>${toggle('tactical',tacticalPausePref())}
        <h3>Interface size</h3><div class="dim" style="margin-bottom:8px">Scales buttons, panels and text, and how much of the battlefield fits on screen. It already adapts to your screen; this nudges it.</div><div class="seg">${sizes}</div>
        <h3>Practice</h3><button class="sm" style="min-height:44px;color:#8defff;width:100%" data-a="sim-setup">Combat simulator</button>
        <h3>Debug</h3><button class="sm" data-a="performance" aria-pressed="${frames.enabled}">${frames.enabled?'Hide':'Show'} performance</button>
        <button class="sm" data-a="unlock-mechs" ${allOwned ? 'disabled' : ''}>${allOwned ? 'All mechs unlocked' : 'Unlock all mechs'}</button>
        <h3>Campaign</h3><button class="sm" data-a="reset">Start a new campaign</button>${returnBar}</div>`;
    }
    const m = c.roster[o.i], ch = CHASSIS[m.chassis], hp = HARDPOINTS[m.chassis], mx = maxArmor(m), tons = loadoutTons(m), st = this.state(m), all = repairCost(m);
    const due=repairCharge(m), bulk=repairStep(m), job=this.lastJob;
    const action=(l?:Loc)=>{
      const {rebuild,cost}=l?repairStep(m,l):bulk;
      const verb=rebuild?'Rebuild':'Repair', label=l ? verb+' '+LOC_NAME[l]+' for ' : verb+' all · ';
      return `<button class="fix ${l?'sm':'repair-all'} ${rebuild?'rebuild':''}" data-a="${verb.toLowerCase()}" data-v="${o.i}${l?':'+l:''}"
        aria-label="${label}${cost?cost+' salvage':'Free'}" ${cost>c.salvage?'disabled':''}>
        ${verb}${l?'':' all'}<span>${cost?glyph('salvage')+cost:'Free'}</span></button>`;
    };
    const armor=LOCS.map(l=>{
      const hp=m.armor[l],f=hp/mx[l],changed=job?.i===o.i && job.part===l;
      return `<div class="line part-row ${!hp?'destroyed':''} ${changed?'worked':''}">
        <span>${LOC_NAME[l]}</span><div class="meter"><i style="width:${f*100}%;background:${f>.6?'#8fe388':'#ffc24a'}"></i></div>
        <span class="remaining">${hp?Math.ceil(hp)+'/'+mx[l]:'Destroyed'}</span>
        ${f<1?action(l):'<span class="ok">Repaired</span>'}</div>`;
    }).join('');
    const feedback=job?.i===o.i && (job.rebuilt
      ? (job.part ? LOC_NAME[job.part]+' online.' : 'Rebuilt systems online.')+' Repair to restore full armor.'
      : !all ? m.chassis+' fully repaired.' : '');
    // live stats for the current fit
    const ws = m.loadout.map(id => id ? ITEMS[id] : null).filter(Boolean) as Item[];
    const dps = ws.reduce((a, i) => a + i.dmg * i.shots / i.cd, 0) * 10, heat = ws.reduce((a, i) => a + i.heat / i.cd, 0) * 10, share = coolShare(m.armor.t / mx.t), cool = Math.round(ch.sink * share * OVERHEAT.passive * 10);
    const rng = ws.length ? `${Math.min(...ws.map(i => i.range))}–${Math.max(...ws.map(i => i.range))}` : '-';
    return `<div class="sheet repair-sheet">
      <div class="hd"><h2>Repair ${m.chassis}</h2><span class="chip ${st.cls}">${st.label}</span></div>
      <div class="service">
        <section class="armor">
          <div class="repair-heading"><h3>Armor</h3><span class="dim">${c.salvage} salvage available</span></div>
          ${armor}
          <div class="repair-total">
            ${bulk.rebuild?`<div class="repair-quote">Full restoration<b>${glyph('salvage')}${due}</b></div>`:''}
            ${all?action():'<span class="ok">Fully repaired</span>'}</div>
          <div class="repair-notes">
            <div class="job-result" role="status">${feedback || ''}</div>
            ${all > due ? `<div class="dim">Training crew covers ${all - due} salvage</div>` : ''}
            ${due > c.salvage ? `<div class="warn">${due - c.salvage} more salvage needed for all repairs</div>` : ''}
            ${wrecked(m) ? '<div class="bad">Rebuild the torso to deploy this mech.</div>' : share < 0.995 ? `<div class="bad">Cooling at ${Math.round(share * 100)}%. Repair the torso to restore it.</div>` : ''}
          </div>
        </section>
        <section>
          <div class="loadout-heading"><h3>Loadout</h3><div class="meter"><i style="width:${Math.min(100, tons / hp.tons * 100)}%;background:${tons > hp.tons ? '#ff5a36' : '#7fdcff'}"></i></div><span class="dim">${tons} / ${hp.tons} tons</span></div>
          <div class="stats">
            <div class="stat"><span class="dim">Damage / 10s</span><b>${Math.round(dps)}</b></div>
            <div class="stat"><span class="dim">Range</span><b>${rng}</b></div>
            <div class="stat"><span class="dim">Heat / 10s</span><b class="${heat > cool ? 'bad' : ''}">${Math.round(heat)}<span class="dim"> / ${cool} cool</span></b></div>
          </div>
        </section>
      </div>
      ${returnBar}
    </div>`;
  }
}
