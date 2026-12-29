// Run from the repository root with node tests/first-contact-finale.mjs.
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const load = async name => (await runnerImport('./src/' + name + '.ts', {configFile:false})).module;
const {Sim, DT, LANDING_RADIUS} = await load('sim');
const {TUTS, tutSquad, setupTut, retryFrom, takeCheckpoint, grade} = await load('tutorials');
const {observeContacts} = await load('tacticalPause');
const t = TUTS.tut0;
let seed = 944;
Math.random = () => (seed = (Math.imul(1664525,seed)+1013904223) >>> 0) / 2**32;

function run() {
  const s = new Sim(t.map(),tutSquad(t)), st = {};
  setupTut(s,t,st);
  const tick = () => {
    s.step();
    if (!s.result) t.track(s,st);
    const contact = observeContacts(s);
    s.events.length = 0;
    return contact;
  };
  return {s,st,tick};
}

// Start on the far side of the barricade, at the end of the cover exchange.
function afterCover() {
  const game = run(), {s,st,tick} = game;
  const k = s.player[0];
  Object.assign(k,{x:25.5,y:19.5,px:25.5,py:19.5});
  const b = s.raise(tutSquad({squad:[{c:'Bastion',hold:true,load:[null,null,'lrm']}]})[0],23,29);
  b.rise = 0;
  for (const e of s.enemies) e.alive = false;
  for (const o of s.objectives.slice(0,3)) o.active = o.done = true;
  st.called = true;
  t.track(s,st);
  st.one.alive = false;
  t.track(s,st);
  st.two.alive = false;
  tick();
  assert.ok(st.tank.alive && !st.mech);
  return game;
}

// A jump queued behind a patrol would never run. The coach offers Stop
// only on the mech whose orders need clearing.
{
  const {s,st} = afterCover(), [k,b] = s.player;
  s.orderMove(k,26.5,19.5);
  s.loopHere(k);
  const cue = selected => t.coach(s,{paused:true,selected},9,st);
  assert.equal(cue([b]).btn,'card0');
  assert.equal(cue([k]).btn,'stop');
  s.orderStop(k);
  assert.equal(cue([k]).btn,'mode');
}

function guided(variant) {
  const {s,st,tick} = afterCover(), [k,b] = s.player;
  const v = {paused:false,selected:[k],armed:null};
  const defense = s.objectives[4];
  let part = 8, waited = false, jumped = false, boosted = false, disabled = false, vented = false;
  for (let i = 0; i < 220/DT && !st.prep; ++i) {
    const c = t.coach(s,v,part,st);
    if (part !== c.part) v.armed = null;
    part = c.part;
    if (st.tank.alive || st.mech?.alive) assert.equal(defense.done,false);
    if (st.tank.alive) assert.equal(st.mech,undefined);
    if (st.boss) assert.ok(defense.done && !st.mech.alive);
    if (c.at?.team === 'enemy') assert.ok(c.at.alive && s.teamSees('player',c.at));
    if (c.title === 'Rear Hit') assert.ok(st.rear);
    if (c.title === 'Jump Impact') assert.ok(st.landed);
    if (i % 8 === 0) {
      if (variant === 'early' && part === 9 && !boosted) {
        assert.ok(s.useAbility(b)); boosted = true;
      } else if (variant === 'vent' && part === 11 && !disabled) {
        k.weapons.forEach(w => s.setRest(w,true)); disabled = true;
      } else if (c.btn === 'mode') {
        assert.ok(v.paused); v.paused = false;
      } else if (c.btn?.startsWith('card')) v.selected = [s.player[+c.btn.slice(4)]];
      else if (c.btn === 'ab0') {
        assert.ok(s.canUse(k)); v.armed = k;
      } else if (c.btn === 'ab1') {
        assert.ok(s.canUse(b) && s.canShoot(b,st.mech));
        assert.ok(s.useAbility(b)); boosted = true;
      } else if (c.btn === 'vent-0') {
        assert.ok(part === 11 && !c.text.includes('Wait') && s.canVent(k));
        if (variant !== 'early') { assert.ok(s.ventHeat(k)); vented = true; }
      } else if (c.btn === 'pause') {
        const u = v.selected[0];
        s.setHoldFire(u,!u.holdFire); waited ||= u.held;
      } else if (c.btn?.startsWith('gun-')) k.weapons.forEach(w => s.setRest(w,false));
      else if (c.groundMark === 'jump') {
        assert.equal(v.armed,k);
        const pad = s.abilityTarget(k,c.at.x,c.at.y);
        assert.ok(pad.ok && s.dist(pad,st.tank) < LANDING_RADIUS);
        assert.ok(s.useAbility(k,pad.x,pad.y)); jumped = true; v.armed = null;
      } else if (c.groundMark === 'move') {
        if (part === 12 && c.title === 'Break Contact') assert.ok(k.holdFire && s.dist(st.boss,c.at)>s.sight(st.boss));
        else if (part === 12) assert.ok(s.fromRear(st.boss,c.at.x,c.at.y));
        s.orderMove(k,c.at.x,c.at.y);
      } else if (c.at) s.orderAttack(v.selected[0],c.at);
    }
    if (!v.paused && tick() && variant !== 'early') v.paused = true;
  }
  assert.ok(st.prep,variant+' stalled in part '+part);
  assert.ok(jumped && st.landed && boosted && st.lasers && st.cooled);
  if (variant === 'guided') assert.ok(vented && !waited && st.fast && st.rear && !st.down);
  if (variant === 'early') assert.ok(st.down && !waited);
  if (variant === 'vent') assert.ok(vented && disabled && !st.down);
  checkRepairs(s,st);
}

function checkRepairs(s,st) {
  assert.deepEqual(s.player.map(u=>u.hp),[300,550]);
  assert.equal(st.base,850);
  assert.equal(grade(s,t,st).lesson.v,'0% lost');
  assert.ok(s.objectives[6].active && !s.objectives[6].done);
  for (const u of s.player) {
    assert.ok(Object.values(u.parts).every(p=>p.hp===p.max));
    assert.equal(u.guard,undefined);
    assert.ok(!u.held && !u.hot && !u.shutdown && !u.heat && !u.over && !u.ventCD && s.canUse(u));
    assert.ok(u.weapons.every(w=>!w.off && !w.rest && !w.t));
    assert.ok(!u.path.length && !u.queue.length && !u.loop && !u.target);
  }
}

for (const v of ['guided','early','vent']) guided(v);
console.log('PASS  Jump, Overcharge, Vent, rear damage, disabled guns and automatic restart');

// Stress the repair itself independently of how much damage combat happened to deal.
const initial = afterCover();
{
  const {s,st} = initial;
  st.tank.alive = false;
  for (const o of s.objectives.slice(0,6)) o.active = o.done = true;
  for (const u of s.player) {
    for (const p of Object.values(u.parts)) p.hp *= .5;
    u.hp /= 2;
    s.orderMove(u,21,26);
    s.setHeld(u,true);
    Object.assign(u,{hot:true,heat:90,shutdown:1,ventCD:9,abT:4,over:2});
    Object.assign(u.weapons[0],{off:true,rest:true,t:4});
  }
  s.salvage = 135; s.taken = 175; s.dealt = 450;
  st.prep = true; t.track(s,st);
  checkRepairs(s,st);
  s.damage(s.player[0],12,'la');
  t.track(s,st);
  assert.equal(s.player[0].hp,288,'repair happens only once');
}

for (const skip of [false,true]) {
  retryFrom(t.id,initial.st);
  const {s,st,tick} = run();
  assert.ok(takeCheckpoint(s,t,st));
  checkRepairs(s,st);
  assert.deepEqual([s.salvage,s.taken,s.dealt],[135,175,450]);
  const coach = () => t.coach(s,{paused:true,selected:[],armed:null},13,st);
  const wave = () => s.enemies.filter(u=>u.group==='wave' && u.alive);
  for (let i=0; i<60; ++i) tick();
  assert.equal(st.eta,undefined,'briefing does not consume preparation time');
  coach().next.go();
  assert.equal(coach().clock,45);
  if (skip) { coach().next.go(); assert.ok(coach().run); }
  else for (let i=0; i<45/DT-1; ++i) tick();
  assert.equal(wave().length,0);
  tick();
  assert.deepEqual(wave().map(u=>u.kind),['tank','tank']);
  for (const u of wave()) s.damage(u,10000);
  tick();
  assert.equal(s.objectives[6].prog,2);
  assert.equal(s.objectives[6].done,false);
  assert.equal(s.objectives[7].active,false);
  for (let i=0; i<6/DT-1; ++i) tick();
  assert.equal(wave().length,0);
  tick(); tick();
  assert.deepEqual(wave().map(u=>u.name),['Raider','Jackal']);
  for (const u of wave()) s.damage(u,10000,'t');
  tick();
  assert.equal(coach().step,'mop');
  assert.ok(s.objectives[6].done && s.objectives[7].active && s.crates.length);
  if (skip) { coach().next.go(); assert.ok(coach().run,'finish works while paused'); }
  else s.crates = [];
  tick(); tick();
  assert.equal(s.result,'win');
}
console.log('PASS  Full repairs, retry, 45s prep, early start, two waves and both endings');

// An idle scout left at the south gate after the flank used to be outside
// the entire patrol. With Bastion lost, a disarmed Raider never made contact.
for (const bearing of [Math.PI/2,-Math.PI/2]) {
  retryFrom(t.id,initial.st);
  const {s,st,tick}=run();
  assert.ok(takeCheckpoint(s,t,st));
  const [k,b]=s.player;
  Object.assign(k,{x:22,px:22,y:39,py:39,face:bearing,torso:bearing});
  s.kill(b);
  st.ready=true; st.eta=0;
  tick();
  for (const u of s.enemies.filter(u=>u.group==='wave')) s.kill(u);
  for (let i=0;i<8/DT && !st.second;i++) tick();
  const wave=s.enemies.filter(u=>u.group==='wave' && u.alive);
  const raider=wave.find(u=>u.name==='Raider');
  assert.ok(raider);
  for(const e of wave) if(e!==raider) s.kill(e);
  for(const w of raider.weapons) w.off=true;
  for(let i=0;i<90/DT && raider.alive;i++) tick();
  assert.ok(!raider.alive,'Final patrol must reach the southern approach');
}
console.log('PASS  Idle scout and disarmed Raider at the south gate');
