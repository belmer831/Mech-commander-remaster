import { zones } from './crossing';
import { raidCountdown } from './airRaid';
import { radioWave, rescueObjectives } from './crossingCopy';
import { feedback } from './playtest';
import { buildLabel, updates } from './updates';
import { reviewBuild, nextPrompt, previousPrompt, recordPrompt, leaveReviewStep } from './reviewSteps';
import { music } from './music';
import { sfx } from './sound';
import { rangeText, PC14 } from './items';
import { EVADE_HOLD_MS } from './evade';
import type { UI } from './ui';
import { ABILITY, PING, OVERHEAT, chargeFraction, type Unit, type Weapon, type Objective, type Loc } from './sim';
import { BASE_SPEED, RES, UIS } from './world';
import { powered } from './radar';
import { rangeName, exercise, instructions, missionExercise, selectExercise } from './range';
import { rangeHeading, rangeReadout, waveNotice } from './rangeScore';
import { toScreen } from './iso';

const wave=radioWave();
const rescueStage=(reached:boolean,secured=0)=>!reached?0:secured<2?1:secured===2?2:3;
const colors = ['#75878d', '#ff8372', '#ffca70', '#a5dca3'];
const health = (f: number) => colors[f <= 0 ? 0 : f > .66 ? 3 : f > .33 ? 2 : 1];
function unitFrame(){
 const corner='<svg width="21" height="21" viewBox="0 0 21 21"><path d="M2 18V8L8 2H18" fill="none" stroke="#101c21" stroke-width="5.6" stroke-linejoin="round" stroke-linecap="square"/><path d="M2 19V8L8 2H19" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/></svg>';
 return '<span class="unit-frame" aria-hidden="true">'+corner.repeat(4)+
 '<svg width="34" height="20" viewBox="0 0 34 20" class="unit-beacon"><path d="M3 2L17 7L31 2V8L17 18L3 8Z" stroke="#101c21" stroke-width="2.5" stroke-linejoin="round" fill="currentColor"/><path d="M6 5L17 9L28 5" fill="none" stroke="#fff5bf" stroke-width="1.5"/></svg></span>';
}
const tapIcon = '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9a5 5 0 1 1 10 0M10 1v1M2 4l1.5 1M18 4l-1.5 1" /><path d="M8.5 15V8a1.6 1.6 0 0 1 3.2 0v4l6 .9c1.4.3 2 1.2 1.8 2.6l-.8 4.5c-.2 1.2-.9 2-2.2 2h-5.1c-1 0-1.6-.3-2.3-1.1l-5-6a1.6 1.6 0 0 1 2.3-2.2Z"/></svg>';
const partColor = (fraction: number) => fraction >= 1 ? colors[3] : fraction > .66 ? '#ffe195' : health(fraction);
const shape: Record<Loc, string> = {
  t: 'M9 1h12v15H9z', la: 'M2 5h5v16H2z', ra: 'M23 5h5v16h-5z',
  ll: 'M9 19h5v14H9z', rl: 'M16 19h5v14h-5z',
};
const limits = { overload:'Overloaded', blocked: 'Blocked', far: 'Out of range', near: 'Too close', heat: 'Shut down', arc: 'Out of arc', aim: 'Aiming', jump: 'Jumping', wait: 'Waiting', rest: 'Switched off' };
const symbols = {
  blocked: '<circle cx="12" cy="12" r="9.25" stroke-width="3"/><path d="M5.5 5.5l13 13" stroke-width="3"/>',
  fire: '<circle cx="12" cy="12" r="7.5"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  jump: '<path d="M5 11l7-8 7 8M12 4v15M6 15v4m12-4v4M2 21h4m12 0h4"/>',
  smoke: '<path d="M4 17a4 4 0 0 1 1-8 6 6 0 0 1 12-1 5 5 0 1 1 2 9M3 13h10m-5 4h8M6 21h7"/>',
  overcharge: '<path d="M11 2a10 10 0 0 0-7 15M13 22a10 10 0 0 0 7-15"/><path fill="currentColor" stroke="none" d="M16 1 5 14h6L8 23l11-13h-6z"/>',
  ping: '<g transform="rotate(-40 12 10)" fill="currentColor" stroke="none"><path d="M1 7h5v6H1zm17 0h5v6h-5zM8 6h8v8H8zM7 16q5 7 10 0z"/></g><path d="M14 19q4 0 5-4M14 22q7 0 8-7"/>',
};
const icon = (key: keyof typeof symbols) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">${symbols[key]}</svg>`;
const progress = (o: Objective) => o.done ? 'Complete' : !o.active ? 'Locked'
  : o.kind === 'hold' || o.kind === 'extract' ? `${Math.ceil(o.need - o.prog)}s left` : `${o.prog}/${o.need}`;
const pct = (f: number) => Math.round(100 * Math.max(0, Math.min(1, f))) + '%';
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2,'0')}`;
const button = (id: string, title: string, label = title) => `<button data-cmd="${id}" aria-label="${title}">${label}</button>`;
const attribute = (el:Element, key:string, value:string) => {
  if (el.getAttribute(key) !== value) el.setAttribute(key,value);
};
const setText = (el: Element, value: string) => { if (el.textContent !== value) el.textContent = value; };
const setHTML = (el: HTMLElement, html: string) => {
  if (cache.get(el) !== html) { el.innerHTML = html; cache.set(el, html); }
};
const cache = new WeakMap<HTMLElement, string>();

// Phaser owns the battlefield. Only the visible panels receive pointer events in this layer.
// Never replace a captured control while a finger is down (especially during forecast playback).
export class Portrait {
  root = document.createElement('div');
  readonly focusMark: HTMLElement;
  private panel = '';
  private inspect = '';
  private inspectUntil = 0;
  private pressing = false;
  private shapeKey = '';
  private lastPaint = -Infinity;
  private observer: ResizeObserver;
  private ui: UI;
  private get w() { return this.ui.world; }
  private find(q: string) { return this.root.querySelector<HTMLElement>(q)!; }
  private control(id: string) { return this.find(`[data-cmd="${id}"]`); }

  constructor(ui: UI) {
    this.ui = ui;
    const root = this.root;
    root.id = 'combat';
    const practice=this.w.mission==='sandbox';
    root.classList.toggle('sim-hud',practice);
    const watching=this.w.sim.map.watchRadar;
    root.classList.toggle('watching',!!watching);
    const stations=watching ? this.w.sim.enemies.filter(s=>s.kind==='radar').sort((a,b)=>(a.x-a.y)-(b.x-b.y)) : [];
    root.classList.toggle('crossing',this.w.mission==='tut1');
    const review = reviewBuild && ['tut0','tut1'].includes(this.w.mission);
    root.classList.toggle('review', review);
    root.innerHTML = `<header>
      ${button('goals','Objectives','<b></b><span><strong></strong><small></small></span><i></i>')}
      ${review ? button('previous','Previous tutorial step','« Prev') + button('step','Next tutorial step','Next »') + button('resumeReview','Resume gameplay','Play') : ''}
      ${button('slow','Game speed','1×')}${button('menu','More commands','•••')}
    </header><div class="skills abilities"></div><div class="readout"></div>
    <div class="skills targeting">${button('fire','Force fire at a building or the ground',`<span>${icon('fire')}</span>`)}</div>
    <footer>
      <div class="battle-status">
        <div class="alerts" role="status"></div>
        <div class="paused-flag" role="status"><span>Paused</span></div>
      </div>
      ${watching?`<div class="signals" role="group" aria-label="Toggle signal">${stations.map((s,i)=>button('signal-'+s.id,['Left post','Hub','Right post'][i],['Left post','Hub','Right post'][i]+'<b></b>')).join('')}</div>`:''}
      ${practice?`<div class="drill" role="group" aria-label="Simulator">
        ${watching?button('sim-fight','Fight on this map','Fight'):button('sim-set','Simulator setup','Setup')}${button('sim-reset','Reset drill','Reset')}${button('sim-exit','Exit simulator','Exit simulator')}
      </div>`:''}
      <div class="squadbar"><b>SQUAD</b>
        <div class="preview">${button('play','Play or hold forecast')}<span></span></div>
        ${button('sys','Systems')}${button('allbtn','Select all')}</div>
      <div class="squad"></div>
      <div class="cmds">${button('beh','AI behavior','AI Behavior')}${button('stop','Stop')}${button('pause','Wait')}
        ${button('mode','Execute orders and start time','EXECUTE')}</div>
    </footer>${button('cancelFire','Cancel force fire','Tap a building or the ground <b>×</b>')}
    <div class="unit-focus" hidden>${unitFrame()}
      <button type="button" data-cmd="pickup" aria-label="Move to the salvage gear"><span>Salvage</span></button>
      <button type="button" data-cmd="takeCover" aria-label="Move Kestrel into cover"></button>
    </div><div class="coach" hidden></div><div class="notice"></div><div class="shade" hidden>
      <svg class="card-link" aria-hidden="true"><path/><path/><circle r="4"/></svg><section><div class="heading"><strong></strong>${button('close','Close','×')}</div><main></main></section></div>`;
    document.body.appendChild(root);
    this.focusMark = this.find('.unit-focus');
    this.observer = new ResizeObserver(() => this.measure());
    this.observer.observe(this.find('footer'));
    this.observer.observe(this.find('header'));
    this.observer.observe(this.find('.battle-status'));
    root.addEventListener('click', e => {
      const el = (e.target as Element).closest<HTMLElement>('[data-cmd]');
      if (el) this.action(el.dataset.cmd!);
      else if (e.target === this.find('.shade')) this.open('');
    });
    root.addEventListener('pointerdown', e => {
      // a sheet's live numbers must not replace the row under a finger before its click arrives
      if ((e.target as Element).closest('.shade')) {
        this.pressing = true;
        const done = () => { removeEventListener('pointerup',done); removeEventListener('pointercancel',done); setTimeout(()=>{ this.pressing = false; },60); };
        addEventListener('pointerup',done); addEventListener('pointercancel',done);
      }
      this.pointer(e);
    });
    root.addEventListener('contextmenu',e=>{
      if((e.target as Element).closest('.jet-key'))e.preventDefault();
    });
    // Prevent the compatibility click from hitting the canvas or a newly opened sheet.
    root.addEventListener('touchstart', e => {
      e.stopPropagation();
      if ((e.target as Element).closest('header,footer,.skills,[data-cmd=cancelFire],.unit-focus button,[data-cmd=coachnext]') && e.cancelable) e.preventDefault();
    }, { passive:false });
    for (const ev of ['touchmove','mousedown','wheel']) root.addEventListener(ev, e => e.stopPropagation(), { passive:true });
  }

  destroy() { this.ui.dbgOpen = false; this.observer.disconnect(); this.cancel?.(); this.root.remove(); }
  covers(x: number, y: number) {
    return !!document.elementFromPoint(x * UIS, y * UIS)?.closest('#combat');
  }
  mapTop = 0;
  lossNoticeTop() {
    const coach=this.find('.coach').getBoundingClientRect();
    const toast=this.find('.notice').getBoundingClientRect();
    return Math.max(this.mapTop, coach.bottom/UIS, toast.bottom/UIS)+7;
  }
  coachBottom() { return this.find('.coach').getBoundingClientRect().bottom || this.find('header').getBoundingClientRect().bottom + 90; }
  private measure() {
    this.ui.stackTop = this.find('footer').getBoundingClientRect().top / UIS;
    const header = this.find('header').getBoundingClientRect().bottom;
    this.mapTop = (header + 47) / UIS;
    this.root.style.setProperty('--header', header + 'px');
    this.root.style.setProperty('--tray-top', this.ui.stackTop * UIS + 'px');
    if (this.panel === 'damage') this.linkCard();
  }

  // Anchor to the card as the tray changes from stacked orders to a single row.
  private linkCard() {
    const u=this.ui.sysUnit();
    if (!u) return;
    const card=this.root.querySelector<HTMLElement>(`[data-cmd="card${this.w.sim.player.indexOf(u)}"]`);
    if (!card) return; // Roster may still be mounting on review entry.
    const shade=this.find('.shade'), panel=this.find('.shade section');
    const bar=this.find('.squadbar').getBoundingClientRect();
    const bounds=shade.getBoundingClientRect(), box=card.getBoundingClientRect();
    const icon=card.querySelector('.part-icon')!.getBoundingClientRect();
    const x=Math.round(icon.left+icon.width/2-bounds.left);
    const y=Math.round(box.top-bounds.top)-(this.w.paused ? 4 : 0);
    const top=Math.round(bar.top-bounds.top);
    const status=this.find('.battle-status').offsetHeight;
    shade.style.setProperty('--status-height',status+'px');
    shade.style.setProperty('--card-x',x+'px');
    const start=Math.round(panel.getBoundingClientRect().bottom-bounds.top);
    const below=this.w.paused && card.parentElement?.previousElementSibling;
    const tipX=below ? Math.round(box.left-bounds.left)-4 : x;
    const tipY=below ? Math.round(icon.top+icon.height/2-bounds.top) : y;
    // The left gutter passes the other order rows without crossing their names.
    const d=below ? `M${x} ${start} V${top+5} L4 ${top+x+1} V${tipY-5} l5 5 H${tipX}`
      : `M${x} ${start} V${tipY}`;
    const link=shade.querySelector('svg.card-link')!;
    link.querySelectorAll('path').forEach(path=>path.setAttribute('d',d));
    const dot=link.querySelector('circle')!;
    dot.setAttribute('cx',String(tipX));
    dot.setAttribute('cy',String(tipY));
  }
  private open(panel: string) {
    this.panel = panel;
    this.ui.dbgOpen = panel === 'menu';
    this.find('.shade').hidden = !panel;
    this.find('.shade').classList.toggle('bottom', panel === 'systems');
    this.find('.shade').classList.toggle('damage', panel === 'damage');
    if (panel) this.sheet();
    if (panel === 'damage') this.linkCard();
  }
  showDamage() {
    if (this.ui.sysUnit()) this.open('damage');
  }
  private action(id: string) {
    const ui = this.ui, w = this.w;
    if (w.sim.result || w.briefing) return;
    if (id==='feedback') { this.open(''); feedback(ui.game); return; }
    // Inspecting a unit never advances a held review, changes orders or pauses play.
    if (id.startsWith('card') && ui.sysUnit() === w.sim.player[+id.slice(4)]) {
      if (this.panel === 'damage') this.open('');
      else {
        // Preserve the coach's framing so its next tap stays on screen.
        if (!w.coach?.at) w.centerOnSel();
        this.showDamage();
      }
      return;
    }
    if (this.panel === 'damage') {
      this.open('');
      if (id === 'close') return;
    }
    if (reviewBuild && ['tut0','tut1'].includes(w.mission)) {
      if (id === 'previous') return previousPrompt(w);
      if (id === 'step') return nextPrompt(w);
      leaveReviewStep();
    }
    w.reviewHeld = false;
    if (id === 'resumeReview') return;
    if (id === 'pickup' || id === 'takeCover') {
      const c = w.coach, at = c?.at;
      const valid = id === 'pickup' ? c?.pickup && w.sim.crates.some(crate => crate === at) : c?.coverMark;
      if (at && valid && w.live().length) {
        ui.clearAim();
        w.groupMove(at.x,at.y);
        w.mark(at.x,at.y,0x8fe388);
        w.updateCoach();
      }
      return;
    }
    if ((ui.mode === 'fire') !== (id === 'fire')) ui.clearAim();
    if (id.startsWith('signal-')) {
      const station=w.sim.enemies.find(u=>u.id===Number(id.slice(7)));
      if(station) w.toggleSignal(station);
      return;
    }
    if (id.startsWith('gun-')) {
      ui.clearAim();
      // tap: switch it off or on, and say so. The guided level has its own order of lessons, so there a tap only
      // shows the weapon's state until heat has come up.
      const [i, j] = id.slice(4).split('-').map(Number), wp = w.sim.player[i]?.weapons[j];
      if (wp && !wp.off && !this.locked()) { w.sim.setRest(wp, !wp.rest); this.inspect = ''; }
      this.show(id);
      return;
    }
    this.inspect = '';
    if (id.startsWith('vent-')) { const u = w.sim.player[+id.slice(5)]; if (u) ui.emergencyVent([u]); return; }
    if (id === 'menu' || id === 'goals') return this.open(this.panel === id ? '' : id);
    if (id === 'sys') return this.open('systems');
    if (id.startsWith('sysgun-')) {
      const wp = ui.sysUnit()?.weapons[+id.slice(7)];
      if (wp && !wp.off && !this.locked()) w.sim.setRest(wp, !wp.rest);
      return;
    }
    if(w.mission==='sandbox' && id.startsWith('sim-')) {
      this.open('');
      if(id==='sim-fight') { selectExercise(missionExercise('radar')); ui.restart(); }
      if(id==='sim-set') ui.configureRange();
      if(id==='sim-reset') ui.restart();
      if(id==='sim-exit') ui.toHangar();
      return;
    }
    const btn = ui.btns.find(b => b.id === id && b.show());
    this.open('');
    if (id === 'close' || id === 'cancelFire') return;
    if (id === 'coachnext') {
      const next = w.coach?.next;
      if (next?.plan && !w.paused) w.setPaused(true);
      next?.go();
      w.updateCoach();
      return;
    }
    if (id === 'music') { music.setEnabled(!music.enabled); return; }
    if (id === 'mode') { w.togglePause(); ui.hintT = 0; return; }
    if (id === 'play') { w.fcHold = !w.fcHold; return; }
    if (id === 'allbtn') ui.clearAim();
    if (id === 'hint') { ui.showHint(); return; }
    if(id.startsWith('zone-')){
      const z=zones[Number(id.slice(5))].center,p=toScreen(z.x,z.y);
      w.cameras.main.pan(p.x,w.focusY(p.y),350,'Sine.easeOut');return;
    }
    if (id.startsWith('goal-')) {
      const o = w.sim.objectives[+id.slice(5)], p = toScreen(o.x, o.y);
      w.cameras.main.pan(p.x, w.focusY(p.y), 350, 'Sine.easeOut');
      return;
    }
    btn?.on();
  }

  private locked() { return !!this.w.tut?.coach && !this.w.coach?.heat; }
  // a weapon's state, spelled out across its card for a moment (hold a weapon to see it without switching it)
  private show(id: string) {
    this.inspect = this.inspect === id ? '' : id;
    this.inspectUntil = performance.now() + 2400;
  }
  private cancel?: () => void;
  private pointer(e: PointerEvent) {
    const el = (e.target as Element).closest<HTMLElement>('[data-cmd],.track');
    if (!el || !e.isPrimary || e.button !== 0) return;
    // A system gesture can take the previous touch without sending a release.
    this.cancel?.();
    const ui = this.ui, w = this.w, id = el.dataset.cmd ?? '';
    const card = id.startsWith('card'), track = el.classList.contains('track');
    const gun = id.startsWith('gun-');
    const ping = id === 'ping', unit = id.startsWith('ab') ? w.sim.player[+id.slice(2)] : null;
    if (el.matches(':disabled')) return;
    const touch = e.pointerType === 'touch' && !el.closest('.shade');
    if (!track && !card && !ping && !unit && !gun && !touch) return;
    const rect = el.getBoundingClientRect(), picked = new Set<number>();
    // Alerts redraw when heat crosses full or another mech's countdown changes.
    // Keep a touch bound to the original mech if its Vent is still available.
    const active = () => {
      const target = touch && id.startsWith('vent-') ? this.control(id) : el;
      return !!target && this.root.contains(target) && !target.closest('[hidden]') && !target.matches(':disabled');
    };
    const gesture = new AbortController();
    const listen = { capture: true, signal: gesture.signal };
    let moved = false, used = false;
    const pick = (s: string) => {
      const i = +s.slice(4);
      if (picked.has(i)) return;
      picked.add(i);
      const live = [...picked].map(j => w.sim.player[j]).filter(u => u?.alive);
      if (picked.size > 1 && live.length) { w.selectSquad(live); used = true; }
    };
    if (card) { ui.clearAim(); pick(id); }
    const jets = unit?.ability==='jump';
    const holdMs = jets ? EVADE_HOLD_MS : 380;
    if(jets)el.classList.add('priming');
    const hold = () => {
      if (used || moved || !active()) return;
      used = true;
      if (jets && unit?.alive) {
        el.classList.remove('priming');
        ui.toggleEvade(unit);
        return;
      }
      if (gun) { this.inspect = ''; this.show(id); return; }
      ui.toggleCard(+id.slice(4));
    };
    const timer = card || gun || jets ? window.setTimeout(hold, holdMs) : 0;
    const move = (p: PointerEvent) => {
      if (p.pointerId !== e.pointerId) return;
      if (!active()) return cancel();
      if (jets && used) return;
      if (track) {
        if (!w.fcSpan) return;
        w.fcHold = true;
        w.fcClock = w.fcSpan * Math.min(1, Math.max(0, (p.clientX - rect.left) / rect.width));
        return;
      }
      if (Math.hypot(p.clientX-e.clientX,p.clientY-e.clientY) > 9) moved = true;
      if (!moved) return;
      if (jets) el.classList.remove('priming');
      const over = document.elementFromPoint(p.clientX,p.clientY);
      if (card) {
        const hit = over?.closest('article')?.querySelector<HTMLElement>('[data-cmd^=card]')?.dataset.cmd;
        if (hit?.startsWith('card')) pick(hit);
        return;
      }
      if (ping ? !w.sim.canPing() : !unit?.ability || !ABILITY[unit.ability].target || !w.sim.canUse(unit)) return;
      ui.mode = ping ? 'ping' : 'ability'; ui.abUnit = unit; ui.dragCast = true;
      const offset = p.pointerType === 'touch' && unit?.ability !== 'jump' ? 44 : 0;
      ui.aim = over !== ui.game.canvas ? null : unit?.ability === 'jump'
        ? w.jumpAim(p.clientX * RES,p.clientY * RES) : w.pickWorld(p.clientX * RES,(p.clientY-offset)*RES);
    };
    const cancel = () => {
      clearTimeout(timer);
      if(jets)el.classList.remove('priming');
      gesture.abort();
      if (ui.dragCast) ui.clearAim();
      this.cancel = undefined;
    };
    const interrupt = (p: PointerEvent) => {
      if (p.pointerId === e.pointerId) cancel();
    };
    const up = (p: PointerEvent) => {
      if (p.pointerId !== e.pointerId) return;
      if (!active()) return cancel();
      move(p);
      const aim = ui.dragCast ? ui.aim : null;
      // Drawing a full squad can delay the timer past pointerup. A held
      // gun is still an inspection, even if both input events queued up.
      if ((gun || jets) && !used && p.timeStamp - e.timeStamp >= holdMs) hold();
      // A browser can omit the click on the first tap after a scrub. Handle taps on
      // release, retaining click for keyboards, assistive technology and mouse input.
      const tap = touch && !moved && !used && !track;
      if (touch || moved || used || track) {
        // Click follows pointerup on touch screens. Suppress just this gesture's click.
        el.addEventListener('click', suppress, { once:true });
        window.setTimeout(() => el.removeEventListener('click', suppress), 350);
      }
      cancel();
      if (tap) this.action(id);
      else if (aim && !w.sim.result) {
        if (ping) w.castPing(aim.x, aim.y);
        else if (unit?.alive) w.castAt(unit, aim.x, aim.y);
      }
    };
    const suppress = (event: Event) => event.stopPropagation();
    this.cancel = cancel;
    // VENT and coach buttons can disappear mid-press. Their release then
    // lands on the canvas or document, so track this pointer above the HUD.
    window.addEventListener('pointermove', move, listen);
    window.addEventListener('pointerup', up, listen);
    window.addEventListener('pointercancel', interrupt, listen);
    window.addEventListener('lostpointercapture', interrupt, listen);
    window.addEventListener('blur', cancel, { signal: gesture.signal });
    document.addEventListener('visibilitychange', cancel, listen);
    try { el.setPointerCapture(e.pointerId); } catch { /* Window still tracks the pointer. */ }
    if (track) move(e);
  }


  private currentTarget(u: Unit) {
    if (u.fire) return u.fire.b && !u.fire.b.alive ? null : u.fire;
    // A mech holding cover can engage a different enemy than its ordered target.
    if (!this.w.paused && u.aim?.alive) return u.aim;
    return u.target?.alive ? u.target : u.aim?.alive ? u.aim : null;
  }

  private weaponState(u: Unit, wp: Weapon, target: ReturnType<Portrait['currentTarget']>) {
    if (wp.off) return { blocked:false, label:'Offline' };
    if (wp.rest) return { blocked:false, label:limits.rest };
    const status = target ? this.w.sim.shotStatus(u,wp,target) : 'ok';
    if (status !== 'ok' && status !== 'off') return { blocked:true, label:limits[status] };
    if (wp.charge) return {blocked:false,label:'Charging '+(PC14.charge*(1-chargeFraction(wp,this.w.sim.tick))).toFixed(1)+'s'};
    const seconds = wp.t / (u.over > 0 && !u.jump && u.shutdown <= 0 ? 2 : 1);
    return { blocked:false, label:wp.t>0 ? 'Reload ' + seconds.toFixed(1) + 's' : 'Ready' };
  }

  private cool(u: Unit) { return Math.round(100 * this.w.sim.cooling(u) / (u.sink || 1)); }

  private sheet() {
    const ui = this.ui, w = this.w, sim = w.sim, goals = sim.objectives;
    let title = '', body = '';
    if (this.panel === 'goals') {
      title = w.mission==='sandbox' ? rangeName(exercise()) : `Objectives · ${goals.filter(o=>o.done).length} of ${goals.length} complete`;
      body = goals.map((o,i) => button('goal-'+i,o.name,
        `<b>${o.done?'✓':o.id}</b><span>${o.name}${o.optional?' · Optional':''}</span><small>${progress(o)}</small>`)).join('');
      if(w.mission==='tut1'){
        title='Pinned at the Crossing';
        const stage=rescueStage(sim.player.length>=3,w.tst.secured);
        body='<ol class="rescue-goals">'+rescueObjectives.map((name,i)=>
          `<li ${stage===i?'aria-current="step"':''}><b>${i<stage?'✓':'0'+(i+1)}</b>${name}</li>`).join('')+'</ol>'+
          '<p>Cover zones</p>'+zones.map(({name},i)=>button('zone-'+i,name,'<b>'+(w.tst.secured>i?'✓':i+1)+'</b><span>'+name+'</span>')).join('')+
          (reviewBuild?'<a class="crossing-notes" href="https://chatgpt.com/space/page_909d1d14dfa8819185a1e9d8a494c7e9" target="_blank" rel="noopener">Edit tutorial and leave notes</a>':'');
      }
      if(w.mission==='sandbox')body+='<p>'+instructions(exercise())+'</p>';
    } else if (this.panel === 'damage') {
      const u=ui.sysUnit();
      if (!u) return this.open('');
      title=u.name;
      body=this.damageReport(u);
    } else if (this.panel === 'menu') {
      title = w.mission==='sandbox' ? 'Simulator controls' : 'Mission controls';
      body = button('feedback','Submit feedback') + button('move','Move') + button('attackmove','Attack-move')
        + button('hint','Mission hint') + button('fps',ui.fpsOn?'Hide frame rate':'Show frame rate')
        + button('sfx',sfx.enabled ? 'Mute sound effects' : 'Enable sound effects')
        + (['tut0','tut1'].includes(w.mission) ? button('music',music.enabled ? 'Mute music' : 'Enable music') : '')
        + button('err','Last error') + (w.mission==='sandbox' ? button('sim-set','Simulator setup')+button('sim-reset','Restart simulation')+button('sim-exit','Exit simulator') : button('restart','Restart mission') + button('retreat','Retreat to hangar'))
        + `<p>${buildLabel}${updates.available ? ' · Update available in the hangar' : ''}</p>`;
    } else {
      const u = ui.sysUnit();
      if (!u) return this.open('');
      const target = this.currentTarget(u);
      const name = target && ('b' in target ? (target.b ? 'Building' : 'Ground') : target.name);
      title = `${u.name} · ${u.cls}`;
      body = `<p>Armor ${Math.round(u.hp)}/${u.maxHp} · Heat ${Math.min(100, Math.floor(u.heat))}%${u.shutdown>0?' · Shutdown':''}${this.cool(u)<100?` · Cooling at ${this.cool(u)}%, torso damaged`:''}</p>`
        + u.weapons.map((wp,j)=>{
          const state = this.weaponState(u,wp,target).label;
          const row = `<span>${wp.name}<small>Range ${rangeText(wp)} · ${wp.shots>1?wp.shots+'×':''}${wp.dmg} damage · ${wp.heat} heat</small></span>`;
          return wp.off || this.locked() ? `<div>${row}${state}</div>`
            : button('sysgun-'+j,`${wp.name}, ${wp.rest?'switched off':'on'}`,`${row}${wp.rest?'':state}<b class="switch${wp.rest?'':' on'}">${wp.rest?'OFF':'ON'}</b>`);
        }).join('') + (target ? `<p>Target · ${name}</p>` : '')
        + (u.ability ? `<p>${ABILITY[u.ability].name} · ${sim.canUse(u)?'Ready':u.abT>0?Math.ceil(u.abT)+'s':'Unavailable'}</p>` : '');
    }
    setText(this.find('.heading strong'),title);
    setHTML(this.find('section main'),body);
  }

  private damageReport(u: Unit) {
    // Never round a nearly destroyed part down to a false failure.
    const remaining = (hp:number,max:number) => hp<=0 ? 0 : hp>=max ? 100 : Math.max(1,Math.min(99,Math.round(100*hp/max)));
    const row = (name:string,hp:number,max:number) => {
      const armor=remaining(hp,max);
      return `<tr style="--part:${armor ? partColor(hp/max) : '#ff8372'}"><th scope="row">${name}</th>
        <td><i style="--left:${armor}%"></i>${armor}%</td></tr>`;
    };
    const parts=u.parts;
    const labels: [Loc,string][]=[['t','Torso'],['la','Left arm'],['ra','Right arm'],['ll','Left leg'],['rl','Right leg']];
    const rows=parts ? labels.map(([key,label])=>row(label,parts[key].hp,parts[key].max)).join('') : row('Hull',u.hp,u.maxHp);
    const drawing=parts ? `<svg viewBox="0 0 100 120" aria-hidden="true">
      <path d="M20 30H80M42 44V94M58 44V94" stroke="#475861" stroke-width="8"/>
      <g stroke="#0a161c" stroke-width="2.5">
      ${Object.entries({
        t:'M36 9H64L72 17V38L62 52H38L28 38V17Z M36 53H64L60 64H40Z',
        la:'M7 22L15 17H27V41H7Z M7 42H24V67L19 73H7Z',
        ra:'M93 22L85 17H73V41H93Z M93 42H76V67L81 73H93Z',
        ll:'M27 65H48V87H27L23 82Z M27 88H47V111H19V104L26 99Z',
        rl:'M73 65H52V87H73L77 82Z M73 88H53V111H81V104L74 99Z'
      }).map(([key,d])=>{const p=parts[key as Loc];return `<path fill="${partColor(p.hp/p.max)}" d="${d}"/>`;}).join('')}
      </g><path fill="#14242d" d="M37 19H63L59 26H41Z"/><path stroke="#14242d" stroke-width="3" d="M43 41H57M43 35H57"/>
    </svg>` : '';
    return `${drawing}<table aria-label="Armor remaining"><tbody>${rows}</tbody></table>`;
  }

  private roster() {
    const w = this.w, sim = w.sim, plan = w.paused;
    this.inspect = '';
    this.root.classList.toggle('plan', plan);
    // Keep one stable touch target. Its label and symbol always describe the next tap.
    const mode = this.control('mode');
    setText(mode, plan ? 'EXECUTE' : 'PAUSE');
    mode.setAttribute('aria-label', plan ? 'Execute orders and start time' : 'Pause battle to plan orders');
    mode.setAttribute('aria-keyshortcuts', 'Space');
    const squad = this.find('.squad');
    squad.innerHTML = sim.player.map((u,i) => {
      const svg = `<svg viewBox="0 0 30 34">${Object.entries(shape).map(([loc,d])=>`<path data-loc="${loc}" d="${d}"/>`).join('')}</svg>`;
      const guns = plan ? '' : u.weapons.map((wp,j)=>
        `<button data-cmd="gun-${i}-${j}" class="${wp.kind}"><i></i>${icon('blocked')}<b>${wp.short ?? wp.name.slice(0,3)}</b><em></em></button>`).join('');
      return `<article>${button('card'+i, u.name, `<div class="identity"><span class="part-icon">${svg}</span><span>${u.name}<small></small></span><b></b></div>
        <div class="armor"><i></i></div><div class="heat" data-point="heat-${i}"><i></i></div>${unitFrame()}`)}
        ${plan?'':`<div class="guns">${guns}<div class="cooling"><i></i><b></b></div></div>`}
        ${plan?'<div class="track"><div></div><i></i></div>':''}</article>`;
    }).join('');
    this.find('.abilities').innerHTML = sim.player.map((u,i)=>u.ability ? button('ab'+i, u.name+' '+ABILITY[u.ability].name,
      `<span>${icon(u.ability)}<small></small>${u.ability==='jump'?`<svg class="jet-loop" aria-hidden="true" viewBox="0 0 40 40"><rect x="2" y="2" width="36" height="36" rx="9" pathLength="100"/><rect x="2" y="2" width="36" height="36" rx="9" pathLength="100"/></svg>`:''}</span>`) : '').join('')
      + button('ping',PING.name,`<span>${icon('ping')}<small></small></span>`);
    this.measure();
    w.frameTray();
  }

  private systemEffects() {
   const rows: [string, string[], string][] = [
    ['Arms',['la','ra'],`If an arm is destroyed, its laser goes offline.`],
    ['Legs',['ll','rl'],`If a leg is destroyed, Kestrel moves more slowly.`],
    ['Torso',['t'],`Torso damage slows cooling. If the torso is destroyed, so is Kestrel.`]
   ];
   return '<ul class="system-effects">'+rows.map(([name,keys,detail])=>
    `<li><svg viewBox="0 0 30 34" aria-hidden="true">${Object.entries(shape).map(([key,path])=>`<path fill="${keys.includes(key)?'#ffd25d':'#47616c'}" d="${path}"/>`).join('')}</svg><div><b>${name}</b>${detail}</div></li>`
   ).join('')+'</ul>';
  }
  private report(parts: Record<Loc, number>) {
   const value=(key: Loc, span=1)=>`<td colspan="${span}" style="color:${partColor(parts[key])}">${pct(parts[key])}</td>`;
   return `<div class="report">
   <svg viewBox="0 0 30 34" aria-hidden="true">${Object.entries(shape).map(([key,path])=>`<path fill="${partColor(parts[key as Loc])}" d="${path}"/>`).join('')}</svg>
   <table aria-label="Kestrel armor remaining after the turret fight">
    <thead><tr><th scope="col">Armor</th><th scope="col">Left</th><th scope="col">Right</th></tr></thead>
    <tbody><tr><th scope="row">Arms</th>${value('la')}${value('ra')}</tr>
    <tr><th scope="row">Legs</th>${value('ll')}${value('rl')}</tr>
    <tr><th scope="row">Torso</th>${value('t',2)}</tr></tbody>
   </table></div>
   <p class="damage-hint">The <strong>mech icon</strong> at the bottom left always shows current damage.</p>`;
  }

  private card(u: Unit, i: number) {
    const w = this.w, card = this.control('card'+i), row = card.parentElement!;
    const selected = u.alive && w.selected.includes(u);
    row.classList.toggle('selected',selected);
    row.classList.toggle('show-damage-icon',i === 0 && !!w.coach?.report);
    if (card.ariaPressed !== String(selected)) card.setAttribute('aria-pressed', String(selected));
    row.classList.toggle('dead',!u.alive);
    const frac = u.alive ? u.hp / u.maxHp : 0;
    const off = u.weapons.some(wp=>wp.off);
    const unarmed = w.mission === 'tut1' && !u.weapons.length;
    const warning = !u.alive ? 'Destroyed' : u.shutdown>0 ? `${u.ventFrom === undefined ? 'Down' : 'Vent'} ${Math.ceil(u.shutdown)}s` :
      u.heat >= OVERHEAT.full ? 'Heat full' : u.hot ? 'Overheat' : u.held ? 'Waiting' :
      unarmed ? 'Unarmed' : off && w.paused ? 'Wpn down' : '';
    const rested = w.paused ? u.weapons.filter(wp=>wp.rest && !wp.off) : [];
    const sub = card.querySelector('small')!;
    setText(sub, warning || (rested.length===1 ? `${rested[0].short} off` : rested.length ? `${rested.length} guns off` : '') || (w.sim.sticking(u) && w.sim.atPost(u) ? 'In cover' : u.cls));
    sub.classList.toggle('alert', !!warning && u.alive);
    setText(card.querySelector('b')!, pct(frac));
    card.style.setProperty('--hp',health(frac));
    card.querySelector<HTMLElement>('.armor i')!.style.width = pct(frac);
    card.querySelector<HTMLElement>('.heat i')!.style.width = pct(u.alive?u.heat/OVERHEAT.full:0);
    card.querySelector('.heat')!.classList.toggle('hot',u.alive && (!!u.hot || u.shutdown > 0));
    row.classList.toggle('hot',u.alive && !!u.hot);
    row.classList.toggle('shut',u.alive && u.shutdown > 0);
    row.classList.toggle('venting',u.alive && u.ventFrom !== undefined && u.shutdown > 0);
    row.style.setProperty('--cool',pct(1 - u.shutdown / (u.down ?? OVERHEAT.secs)));
    card.querySelectorAll<SVGPathElement>('[data-loc]').forEach(p=>{
      const part = u.parts?.[p.dataset.loc as Loc];
      const fill = u.alive && part ? partColor(part.hp / part.max) : health(u.alive ? frac : 0);
      if (p.getAttribute('fill') !== fill) p.setAttribute('fill',fill);
    });
    if (!w.paused) {
      if (!u.alive) return;
      setText(row.querySelector('.cooling b')!, u.shutdown > 0 ? `${u.ventFrom === undefined ? 'Cooling' : 'Venting'} ${u.shutdown.toFixed(1)}s` : '');
      const target = this.currentTarget(u);
      row.querySelectorAll<HTMLButtonElement>('.guns button').forEach((el,j)=>{
        const wp = u.weapons[j], state = this.weaponState(u,wp,target);
        const expanded = this.inspect === el.dataset.cmd;
        el.classList.toggle('off',wp.off);
        el.classList.toggle('rest',!!wp.rest && !wp.off);
        el.classList.toggle('blocked',state.blocked);
        el.classList.toggle('charging',!!wp.charge);
        if (wp.itemId===PC14.id) setText(el.querySelector('b')!,wp.charge && !expanded ? '⚡ '+Math.floor(100*chargeFraction(wp,w.sim.tick))+'%' : 'PC-14');
        el.classList.toggle('inspect',expanded);
        attribute(el, 'aria-label', u.name+' '+wp.name+' · '+state.label);
        attribute(el, 'aria-pressed', String(!wp.off && !wp.rest));
        setText(el.querySelector('em')!,expanded ? state.label : '');
        el.querySelector('i')!.style.width = wp.off || wp.rest || state.blocked ? '0%' : pct(wp.charge ? chargeFraction(wp,w.sim.tick+w.alpha) : 1 - wp.t / wp.cd);
      });
      return;
    }
    // Idle and destroyed mechs still own a lane. Forecast omits stationary units, so join by identity.
    const f = w.fc.find(f=>f.u===u), span = w.fcSpan || 1;
    const label = !u.alive ? 'Offline' : u.shutdown > 0 ? `${u.ventFrom === undefined ? 'Shut down' : 'Venting'} · ${u.shutdown.toFixed(1)}s` : u.held ? 'Wait' : u.fire ? 'Force fire' : !f ? 'Idle' :
      (f.segs.some(s=>s.arc) ? 'Jump' : u.order==='attack'?'Attack':'Move') + ' · ' + f.end.toFixed(1)+'s';
    const marks = f?.marks.filter(m=>m.k!=='end').map(m=>`<i class="${m.k}" style="left:${pct(m.t/span)}"></i>`).join('') ?? '';
    setHTML(row.querySelector<HTMLElement>('.track div')!,
      `<span style="width:${pct((f?.end??0)/span)}"></span><b>${label}</b>${marks}`);
  }

  frame(now: number, dt: number, prompt: string) {
    const ui = this.ui, w = this.w, sim = w.sim;
    ui.hintT -= dt; ui.toastT -= dt;
    this.root.toggleAttribute('hidden', !!sim.result || w.briefing);
    if (this.root.hidden) return;
    const key = String(w.paused) + sim.player.map(u=>u.id).join(',');
    if (key !== this.shapeKey) { this.cancel?.(); this.shapeKey = key; this.roster(); }
    else if (now-this.lastPaint < 33 && !this.cancel) return;
    this.lastPaint = now;
    if (this.inspect && performance.now() >= this.inspectUntil) this.inspect = '';
    const goals = sim.objectives;
    const current = goals.find(o=>o.active&&!o.done&&!o.optional) ?? goals.find(o=>o.active&&!o.done) ?? goals.filter(o=>o.done).pop() ?? goals[0];
    const header = this.control('goals');
    if(w.mission==='sandbox') {
      const c=exercise();
      setText(header.querySelector('b')!,'SIM');
      setText(header.querySelector('strong')!, rangeHeading(c));
      setText(header.querySelector('small')!,rangeReadout(sim,c,clock(sim.time)));
      if(sim.map.watchRadar) {
        const hub=sim.enemies.find(s=>s.network);
        for(const s of sim.enemies) if(s.kind==='radar') {
          const control=this.control('signal-'+s.id),on=powered(sim.units,s);
          attribute(control,'aria-pressed',String(on));
          control.toggleAttribute('disabled',!!(s.satelliteOf && hub?.signalOff));
          setText(control.querySelector('b')!,on?'On':'Off');
        }
      }
    } else if(w.mission==='tut1'){
      const leg=w.tst.secured??0, number=w.coach?.part??1;
      const stage=rescueStage(sim.player.length>=3,leg);
      setText(header.querySelector('b')!,stage===3?'✓':(stage+1)+' / 3');
      setText(header.querySelector('strong')!,['Reach Warden','Escort Warden','Extract Warden','Warden safe'][stage]);
      setText(header.querySelector('small')!, (reviewBuild?'Beat '+number+' · ':'')+(w.sim.player.length<3?'Canal':[ 'Bridge','Depot','Extraction','Safe' ][leg]));
    } else {
      setText(header.querySelector('b')!, current ? `${goals.indexOf(current)+1} of ${goals.length}` : '–');
      setText(header.querySelector('strong')!, current?.name ?? 'Mission');
      const metrics = `Salvage ${sim.salvage}` + (w.tut ? `/${w.tst.salvageMax??0} · Ratio ${sim.taken?(sim.dealt/sim.taken).toFixed(1)+'×':sim.dealt?'Clean':'–'}` : '');
      setText(header.querySelector('small')!, [current && progress(current),metrics].filter(Boolean).join(' · '));
    }
    if (reviewBuild && ['tut0','tut1'].includes(w.mission)) {
      this.control('previous').toggleAttribute('disabled', !recordPrompt(w));
      this.control('resumeReview').toggleAttribute('hidden', !w.reviewHeld);
      this.control('slow').toggleAttribute('hidden', w.reviewHeld);
      this.control('step').toggleAttribute('disabled',w.coach?.step === 'mop');
    }
    const speed = this.control('slow');
    if (speed.dataset.rate !== String(w.speed)) {
      speed.dataset.rate = String(w.speed);
      setText(speed, w.speedLabel);
      speed.setAttribute('aria-label', `Game speed ${w.speed}×. Change to ${w.nextSpeed}×`);
    }
    const wait = this.control('pause');
    setText(wait, ui.allHeld() ? 'Resume' : 'Wait');
    attribute(wait, 'aria-label', wait.textContent!);
    this.control('sys').toggleAttribute('hidden', !ui.sysUnit());
    this.control('beh').toggleAttribute('disabled',!ui.btn('beh').show());
    this.control('allbtn').classList.toggle('active',sim.player.every(u=>!u.alive||w.selected.includes(u)));
    sim.player.forEach((u,i)=>{
      this.card(u,i);
      if (!u.ability) return;
      const el = this.control('ab'+i);
      el.toggleAttribute('hidden', !ui.btn('ab'+i).show());
      if(u.ability==='jump') {
        el.classList.add('jet-key');
        el.classList.toggle('evading',!!u.evadeArmed);
        el.classList.toggle('standby',!!u.evadeArmed && !sim.canEvade(u));
        attribute(el,'aria-pressed',String(!!u.evadeArmed));
        attribute(el,'aria-label',u.name+' Jump Jets. Tap to jump. Hold to turn auto-evade '+(u.evadeArmed?'off':'on')+'.');
      }
      const live = u.over>0 || !!u.jump;
      el.classList.toggle('active',live || (ui.mode==='ability' && ui.abUnit===u));
      el.classList.toggle('cool',!live&&!sim.canUse(u));
      setText(el.querySelector('small')!,u.over>0?Math.ceil(u.over)+'s':u.abT>0?Math.ceil(u.abT)+'s':'');
    });
    // the loudest thing on screen when it matters: who is about to shut down, and who has
    const rank = (u: Unit) => u.shutdown > 0 ? 1 : 0;
    setHTML(this.find('.alerts'), sim.player.filter(u=>u.alive && (u.shutdown>0 || u.hot)).sort((a,b)=>rank(a)-rank(b)).map(u=>{
      if (u.shutdown>0) return `<div class="${u.ventFrom === undefined ? 'down' : 'venting'}"><strong>${u.name} ${u.ventFrom === undefined ? 'shut down' : 'venting'}</strong><span>Back in ${Math.ceil(u.shutdown)}s</span></div>`;
      const ready = ui.ventAllowed() && sim.canVent(u);
      const full = u.heat >= OVERHEAT.full;
      const status = ready ? (full ? 'Vent now to avoid shutdown' : 'Vent to clear heat')
        : (u.ventCD ?? 0)>0 ? `Valve recharge · ${Math.ceil(u.ventCD!)}s`
        : u.jump ? 'Airborne' : u.heat < OVERHEAT.warn ? 'Cooling' : 'Shutdown risk';
      return `<div class="${ready ? 'vent-ready' : ''}${full ? ' critical' : ''}"><strong>${u.name} ${full ? '· Heat full' : 'overheating'}</strong><span>${status}</span>${ready ? button('vent-'+sim.player.indexOf(u), 'Emergency coolant flush for '+u.name, 'VENT') : ''}</div>`;
    }).join(''));
    const fire = this.control('fire'), armed = ui.mode === 'fire';
    attribute(fire, 'aria-pressed', String(armed));
    fire.toggleAttribute('disabled', !w.selected.some(u=>u.alive));
    this.control('cancelFire').toggleAttribute('hidden', !armed);
    const ping = this.control('ping'), pg = sim.ping;
    ping.toggleAttribute('hidden', !ui.btn('ping').show());
    ping.classList.toggle('active',ui.mode==='ping');
    ping.classList.toggle('cool',!sim.canPing());
    setText(ping.querySelector('small')!,!pg.left?'0':pg.cd>0?Math.ceil(pg.cd)+'s':'●'.repeat(pg.left));
    if (w.paused) {
      const span = w.fcSpan, time = Math.min(w.fcClock,span);
      this.find('.squad').style.setProperty('--clock',pct(time/(span||1)));
      this.control('play').toggleAttribute('hidden', !span);
      this.control('play').classList.toggle('held',w.fcHold);
      setText(this.control('play'),w.fcHold?'Preview':'Hold preview');
      setText(this.find('.preview span'),span ? `${time.toFixed(1)} / ${span.toFixed(1)} s` : armed ? 'Force fire' : w.coach?.text ? 'Orders' : 'Tap the map to plan a route');
    }
    setText(this.find('.readout'),ui.fpsOn?Math.round(ui.game.loop.actualFps)+' fps':'');
    const c = w.coach, coach = this.find('.coach');
    this.root.classList.toggle('pause-lesson',!!c?.pauseLesson);
    this.find('footer').inert = !!c?.pauseLesson;
    coach.classList.toggle('alert', !!c?.alert);
    coach.classList.toggle('recon', c?.frameWith?.kind === 'tank');
    // Let the first pickup read before the damage report covers the yard.
    coach.toggleAttribute('hidden', !c?.text || (!!c.report && w.fxNow < w.rewardUntil));
    this.root.classList.toggle('basics',!!w.tut?.coach);
    this.root.classList.toggle('powers',!!c?.powers ||
      (['tut0','tut1'].includes(w.mission) && !c?.pauseLesson && w.live().some(u=>u.ability)));
    if (c?.text) {
      const text = c.text.replace(/\b(Execute|Pause|Wait|Vent|Jump Jets|Overcharge)\b/g, cmd => {
        const style = cmd === 'Execute' ? 'execute' : cmd === 'Jump Jets' || cmd === 'Overcharge' ? 'power' : 'command';
        return `<b class="${style}">${cmd}</b>`;
      });
      const body = c.pauseLesson || c.combatTip || c.report || c.systems ? `<p class="coach-description">${c.text}</p>`
        : c.description ? `<p class="coach-description">${c.description}</p><p class="coach-instruction">${tapIcon}<span>${text}</span></p>`
        : `<p>${text}</p>`;
      setHTML(coach, `<small>${c.step==='radio'?wave:''}${c.title}</small>${c.clock !== undefined ? '<em class="clock"></em>' : ''}${body}${c.report ? this.report(c.report) : c.systems ? this.systemEffects() : ''}${c.next ? button('coachnext',c.next.label) : ''}`);
      if (c.clock !== undefined) {
        const raid=w.sim.raid;
        const seconds=raid&&!raid.ended?raidCountdown(raid,w.sim.time,BASE_SPEED*w.speed):Math.ceil(c.clock);
        setText(coach.querySelector('.clock')!,seconds>0?`${seconds}s`:'');
      }
    }
    for (const el of this.root.querySelectorAll<HTMLElement>('.coach-tap')) if (el.dataset.cmd !== c?.btn) el.classList.remove('coach-tap');
    if (c?.btn) this.control(c.btn)?.classList.add('coach-tap');
    for (const el of this.root.querySelectorAll<HTMLElement>('.coach-point')) if ((el.dataset.cmd ?? el.dataset.point) !== c?.point) el.classList.remove('coach-point');
    if (c?.point) this.root.querySelector(`[data-cmd="${c.point}"],[data-point="${c.point}"]`)?.classList.add('coach-point');
    setText(this.find('.notice'),ui.dragCast || armed || c ? '' : (sim.rangeCountdown ? waveNotice(sim,exercise()) : '') || prompt || (ui.toastT>0 ? ui.texts.toast.text : ui.hintT>0 ? ui.texts.hint.text : ''));
    if (this.panel && !this.pressing) this.sheet();
  }
}
