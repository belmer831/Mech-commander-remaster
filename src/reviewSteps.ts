import { crossing, marks, tile, zones } from './crossing';
import type { Coach, TutState } from './tutorials';
import { toScreen } from './iso';
import type { World } from './world';
import { DT, type Sim, type Unit } from './sim';

// Only included by vite build --mode review. Follow the live coach, so a
// changed lesson or a player taking over midway doesn't invalidate snapshots.
export const reviewBuild = import.meta.env.MODE === 'review';
const prompt = (c: Coach) => c.text && [c.part, c.title, c.description, c.text, c.btn, c.next?.label].join('|');

// Keep one graph per prompt. Cloning the sim and coach state together keeps
// targets, selected units, salvage and queued orders pointing to the same objects.
function capture(w: World) {
  const { onHurt, facades, ...sim } = w.sim;
  sim.savedDistrict=facades?.save() ?? sim.savedDistrict;
  const cam = w.cameras.main;
  return structuredClone({
    key: prompt(w.coach!), sim, state: w.tst, selected: w.selected, planned: w.planned,
    paused: w.paused, speed: w.speed, mode: w.ui.mode, armed: w.ui.abUnit,
    x: cam.scrollX, y: cam.scrollY, zoom: w.zoom,
    focus: w.tst.look ?? (cam.panEffect.isRunning ? w.coach!.look : undefined)
  });
}

type Snapshot = ReturnType<typeof capture>;
const history: Snapshot[] = [];
let cursor = -1;
let pending: Snapshot | undefined;

// The scene rebuild clears any effects, unit views and HUD from the later
// encounter. A regular mission restart starts a new review history.
export function beginReview() {
  const frame = pending;
  pending = undefined;
  if (!frame) { history.length = 0; cursor = -1; }
  return frame;
}

export function recordPrompt(w: World) {
  if (pending) return false;
  if (!w.coach?.text) return cursor >= 0;
  if (history[cursor]?.key !== prompt(w.coach)) {
    history.splice(cursor + 1);
    history.push(capture(w));
    // Leave room for a complete run plus detours, even on phones.
    if (history.length > 100) history.shift();
    cursor = history.length - 1;
  }
  return cursor > 0;
}

function restore(w: World, index: number) {
  if (pending || !history[index]) return;
  cursor = index;
  pending = structuredClone(history[index]);
  w.ui.restart();
}

export function previousPrompt(w: World) {
  if (!recordPrompt(w)) return;
  restore(w, w.coach?.text ? cursor - 1 : cursor);
}

export function leaveReviewStep() {
  history.splice(cursor + 1);
}

function follow(w: World, c: Coach) {
  const s = w.sim, ui = w.ui;
  if(w.mission==='tut1' && c.free && !c.btn && !(s.raid&&!s.raid.ended)){
    const depot=w.tst.phase==='depot';
    if(!w.paused)w.setPaused(true);
    for(const [i,p] of [depot?marks.scout:marks.flank,depot?marks.support:null,zones[w.tst.secured].center].entries()){
      if(!p)continue;
      w.selected=[s.player[i]];
      w.stopSelected();
      w.groupMove(p.x,p.y);
    }
  } else if (c.free && c.step === 'ready' && w.paused) {
    // Use the same defensive positions as the mission hint. Honor a plan
    // already made by the reviewer and let Execute be its own prompt.
    if (s.player.some(u => u.alive && u.path.length)) w.setPaused(false);
    else {
      const gate = s.objectives[6];
      for (const u of s.player) if (u.alive) {
        w.selected = [u];
        w.groupMove(gate.x + (u.name === 'Kestrel' ? 9 : 11), gate.y + (u.name === 'Kestrel' ? 4.5 : 2.5));
      }
    }
  } else if (c.next) {
    if (c.next.plan) w.setPaused(true);
    c.next.go();
  } else if (c.btn === 'mode') w.togglePause();
  else if (c.btn?.startsWith('vent-')) ui.emergencyVent([s.player[+c.btn.slice(5)]]);
  else if (c.btn?.startsWith('card')) { ui.clearAim(); ui.onCard(+c.btn.slice(4)); }
  else if (c.btn?.startsWith('ab')) ui.onAbility(+c.btn.slice(2));
  else if (c.btn === 'pause' || c.btn === 'stop') ui.cmd(c.btn);
  else if (c.btn?.startsWith('gun-')) {
    const [,i,j]=c.btn.split('-');
    s.setRest(s.player[+i].weapons[+j],false);
  } else if (c.at) {
    const {x, y} = c.at;
    if (ui.mode === 'ability' && ui.abUnit) {
      w.castAt(ui.abUnit, x, y);
      ui.clearAim();
    } else if ('hp' in c.at) {
      w.targetEnemy(c.at as Unit);
    } else w.groupMove(x, y);
  }
}

// During the unguided defense, focus the squad on a visible attacker.
function defend(w: World) {
  const s = w.sim;
  const foes = s.enemies.filter(e => e.alive && s.teamSees('player', e));
  const lead = s.player.find(u => u.alive && u.name === 'Bastion') ?? s.player[0];
  const enemy = foes.sort((a,b) => s.dist(lead,a) - s.dist(lead,b))[0];
  for (const u of s.player) {
    if (!u.alive) continue;
    if (u.hot && s.canVent(u)) s.ventHeat(u);
    if (!enemy) {
      // Walk toward the gate if the squad lost sight of the wave.
      const gate = s.objectives[6];
      if (!u.path.length && s.dist(u, gate) > 7) s.orderMove(u, gate.x + 4, gate.y + 1);
      continue;
    }
    if (u.target !== enemy) s.orderAttack(u,enemy);
    if (u === lead && u.name === 'Bastion' && s.dist(u,enemy) < 11 && s.canUse(u)) s.useAbility(u);
  }
}

export function nextPrompt(w: World) {
  if (!reviewBuild || !['tut0','tut1'].includes(w.mission) || !w.coach || w.sim.result || w.briefing) return;
  if (pending) return;
  recordPrompt(w);
  if (history[cursor + 1]) return restore(w, cursor + 1);
  const s = w.sim, previous = prompt(w.coach);
  w.reviewHeld = false;
  w.tst.reviewed = true;
  w.cameras.main.panEffect.reset();
  w.acc = 0;
  const executing=w.mission==='tut1' && w.paused && w.coach.btn==='mode';
  follow(w, w.coach);
  if(executing && !w.paused) w.simulationTick(true);
  // No intermediate renders, queued sounds, or bursts of combat effects.
  // The normal coach still owns selection, targeting, and tactical pauses.
  for (let i = 0; i < 90 / DT && !s.result; i++) {
    w.updateCoach(true);
    const c = w.coach;
    if (c.text && prompt(c) !== previous) {
      w.reviewHeld = !w.paused;
      w.tst.look = c.look ?? w.tst.look;
      w.tst.lookT = w.time.now + 60;
      w.tst.at = '';
      return;
    }
    if (w.paused) {
      if (c.text && !c.free) break;
      w.setPaused(false);
    }
    if (c.free && w.tst.t0 && i % 10 === 0) defend(w);
    w.simulationTick(true);
  }
  if (s.result) { if(w.mission==='tut1')s.outro=0; w.settle(); }
  else w.ui.toast('No new prompt yet. Continue playing and try again.');
}

// Deep-link to the first covered position using the same orders as Next.
// Consume the link once so Previous and a mission restart still work normally.
const reviewAt = reviewBuild ? new URLSearchParams(location.search).get('review') : null;
let seekCover = reviewAt === 'cover' || reviewAt === 'damage';
export function openCoverReview(w: World) {
  if (!seekCover || w.mission !== 'tut0' || !w.ui?.portrait || !w.coach?.text || w.briefing) return;
  seekCover = false;
  for (let i = 0; i < 32 && w.coach && w.coach.part <= 7 && w.coach.coverCue !== 'arc'; i++) {
    const before = prompt(w.coach);
    nextPrompt(w);
    if (!w.coach || prompt(w.coach) === before) break;
  }
  // Start on the scout instead of panning all the way from the deployment zone.
  const k = w.sim.player[0], point = toScreen(k.x,k.y);
  w.cameras.main.centerOn(point.x,point.y);
  if (reviewAt === 'damage') w.ui.portrait.showDamage();
}

// Review checkpoint on the canal road. Rescue and reinforcement triggers, enemy
// targeting and all shots use the mission rules. Only the opening setup is staged.
export function stageBastionReview(s:Sim,st:TutState) {
  const [k,b]=s.player;
  const place=(u:Unit,p:{x:number;y:number},angle=0)=>{
    u.x=u.px=p.x; u.y=u.py=p.y;
    u.face=u.pface=u.torso=u.ptorso=angle;
  };
  for(const e of s.enemies){e.hp=0;e.alive=false;}
  place(k,marks.SOS);
  Object.assign(st,{phase:'crossing',reviewed:true,radio:false,intercepted:0});
  crossing.track!(s,st);
  place(k,tile(6.9,7.1));
  place(b,tile(8.6,7.1));
  // The damaged scout draws the nearer tank's fire on this short patrol.
  for(const part of Object.values(k.parts!))part.hp*=.6;
  k.hp*=.6;
  const west=tile(5.7,7.1);
  s.orderMove(k,west.x,west.y);
  s.loopHere(k);
  crossing.track!(s,st);
  const lead=s.enemies.find(e=>e.group==='lead')!, wing=s.enemies.find(e=>e.group==='wing')!;
  place(lead,tile(11.9,6.9),Math.PI);
  place(wing,wing.approach!,Math.PI);
  s.updateVision();
  s.orderAttack(b,wing);
  for(const tank of [lead,wing])s.enemyAI(tank,s.player.filter(p=>s.hasContact(tank,p)));
  s.events.length=0;
}

export function bastionCoach(w:World):Coach|undefined {
  const s=w.sim, count=w.tst.intercepted;
  if(count===undefined || w.tst.phase!=='fight' || s.enemies.some(e=>e.group==='flank'))return;
  const fresh=!s.tick;
  return {part:31,parts:48,step:w.paused?'screenPlan':'screenLive',free:true,
    title:count ? `Bastion intercepted ${count} ${count===1?'shot':'shots'}` : 'Shield Kestrel',
    description:fresh?'Kestrel has 60% armor. Bastion can block shells from the near tank while firing at the far one.':undefined,
    text:w.paused?'Tap Execute or change the orders.':'Watch the red targeting line and both armor bars.',
    btn:w.paused?'mode':undefined,combatTip:!w.paused,
    ...(fresh?{look:tile(9.6,7.1),frameWith:s.player[1],select:s.player[1]}:{})};
}

// Enter via the normal rescue and depot triggers. Review never awards salvage.
export function stageSwitchReview(s:Sim,st:TutState){
  const [k,b]=s.player;
  for(const e of s.enemies){e.hp=0;e.alive=false;}
  const place=(u:Unit,p:{x:number;y:number},face:number)=>{
    u.x=u.px=p.x;u.y=u.py=p.y;
    u.face=u.pface=u.torso=u.ptorso=face;
  };
  place(k,marks.SOS,0);
  Object.assign(st,{phase:'crossing',reviewed:true,radio:false});
  crossing.track!(s,st);
  place(k,marks.scout,0);
  place(b,marks.support,0);
  place(s.player[2],zones[1].center,Math.PI/2);
  for(const group of ['west','east']){
    const u=s.spawn({group,type:'tank',...marks.R});
    u.hp=0;u.alive=false;
  }
  Object.assign(st,{phase:'depot',secured:1});
  s.updateVision();
  crossing.track!(s,st);
}
