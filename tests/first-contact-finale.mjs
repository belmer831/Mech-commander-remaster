// Run from the repository root with node tests/first-contact-finale.mjs.
import assert from 'node:assert/strict';
import copy from '../src/firstContactText.json' with {type:'json'};
import { runnerImport } from 'vite';

const load = async name => (await runnerImport('./src/' + name + '.ts', {configFile:false})).module;
const {Sim, DT, BASE_SPEED, ABILITY, LANDING_RADIUS} = await load('sim');
const {TUTS, tutSquad, setupTut, TUT_LIST, grade} = await load('tutorials');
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

// Show the gear after a brief blast. A paused player can give the order immediately.
for (const index of [0,1]) {
  const {s,st,tick}=run(), k=s.player[0], target=s.enemies[index];
  assert.equal(target.hp, .7*target.maxHp);
  assert.equal(s.dealt,0);
  if(index){
    st.called=true;
    s.raise(tutSquad({squad:[{c:'Bastion',hold:true,load:[null,null,'lrm']}]})[0],23,29).rise=0;
    s.enemies[0].alive=false;
  }
  s.kill(target);
  t.track(s,st);
  const cue=paused=>t.coach(s,{paused,selected:[k]},index?6:2,st);
  assert.ok(cue(true).pickup);
  for(let i=0;i<7;++i){
    assert.ok(!cue(false).pickup);
    tick();
  }
  assert.ok(cue(false).pickup);
  assert.equal(cue(false).at.sourceId,target.id);
}
console.log('PASS  Both salvage cues arrive seven ticks after destruction, immediately in Plan');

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

// When Bastion finishes a little north of the hatch, the Raider can see
// it at 8.46 tiles but cannot path to an adjacent tile. It must close into
// laser range and reveal itself by firing, even with both allies facing away.
{
  const {s,st,tick}=afterCover(), [k,b]=s.player;
  st.tank.alive=false;
  for(let i=0;i<50&&!st.mech;++i)tick();
  const m=st.mech;
  for(const [u,x,y,face] of [[k,26.5,28.5,-.951],[b,22.5808,26.06554,-.098],[m,18.78577,33.6248,-.99]]){
    Object.assign(u,{x,y,px:x,py:y,face,torso:face,path:[],dest:null,target:null,order:'idle',repath:0});
  }
  s.updateVision();
  assert.ok(s.hasContact(m,b) && !s.teamSees('player',m));
  assert.ok(!s.canShoot(m,b) && !s.movePath(m,m.x,m.y,b.x,b.y).length);
  for(let i=0;i<8/DT && !st.met;++i)tick();
  assert.ok(st.met && s.contactHistory.seen.includes(m.id),'the Raider must reach the squad');
}
console.log('PASS  Raider closes to firing range when the tile beside Bastion is blocked');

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
  let plans = 0, rearBeforeRestart = false, readUntil = 0, offerTime, restarted;
  const beacons=new Set();
  let helped=false, bossPause=false, warming=false;
  for (let i = 0; i < 220/DT && !s.result; ++i) {
    let c = t.coach(s,v,part,st);
    if (part !== c.part && v.armed !== c.select) v.armed = null;
    part = c.part;
    if (c.step==='scanner') {
      const label={9:'B',10:'C',11:'D'}[part];
      assert.equal(c.pin,label);
      assert.ok((c.description||c.text).endsWith(label+'.'));
      assert.ok(c.pinAt && !c.pause && !c.at && !c.next);
      if (!v.paused) assert.ok(c.combatTip && !c.btn);
      const enemy=part===9?st.tank:part===10?st.mech:st.boss;
      assert.ok(!enemy || !s.teamSees('player',enemy));
      beacons.add(part);
    }
    if (c.title==='Focus Fire') {
      assert.ok(st.bastionFired && st.mech.alive && c.combatTip && !v.paused && !c.btn && !c.pause && !c.next);
      const {target,queue}=k;
      k.target=st.mech;
      assert.notEqual(t.coach(s,v,part,st).title,'Focus Fire');
      k.target=target; k.queue=[{k:'attack',t:st.mech}];
      assert.notEqual(t.coach(s,v,part,st).title,'Focus Fire');
      k.queue=queue;
      helped=true;
    }
    if(c.title==='Weapon Heat' && c.text){
      assert.equal(c.text,copy.heatBody.text);
      assert.match(c.text,/heat bar.*each time a laser fires/i);
      assert.equal(c.point,'heat-0');
      warming=true;
    }
    if (st.cooled && st.boss?.alive && restarted === undefined) {
      restarted = s.tick;
      assert.ok(!st.boss.shutdown && !k.shutdown && !c.text);
    }
    if (part === 12 && c.pause) {
      assert.equal(++plans,1);
      assert.ok(Math.abs((s.tick-restarted)*DT/BASE_SPEED-3)<.05,'three seconds after the restart at normal speed');
      assert.ok(c.pause && c.select===k && s.canUse(k) && k.shutdown===0 && st.boss.shutdown>0);
      v.paused = true; v.selected = [k];
      offerTime = s.time;
      readUntil = i + Math.ceil(20 / DT);
      c = t.coach(s,v,part,st);
    }
    if (part === 12) {
      assert.doesNotMatch([c.title,c.description,c.text].join(' '),/hold fire|go wide|move wide|break contact|draw fire/i);
      if (i < readUntil) {
        assert.ok(v.paused && !c.btn && !v.armed && !c.at && s.time===offerTime);
        assert.equal(c.next.label, 'Show me');
        continue;
      }
      if (c.next) {
        if (variant === 'ignore') v.paused = false;
        else if (variant === 'independent') {
          v.armed = k;
          const free = t.coach(s,v,part,st);
          assert.ok(!free.btn && !free.at);
          assert.ok(s.useAbility(k, st.rearPad.x, st.rearPad.y));
          v.armed = null;
        } else c.next.go();
        c = t.coach(s,v,part,st);
      }
      if (st.rear && st.boss.shutdown>0) rearBeforeRestart = true;
    }
    if (st.tank.alive || st.mech?.alive) assert.equal(defense.done,false);
    if (st.tank.alive) assert.equal(st.mech,undefined);
    if (st.boss) assert.ok(defense.done && !st.mech.alive);
    if (c.at?.team === 'enemy') assert.ok(c.at.alive && s.teamSees('player',c.at));
    if (c.title === copy.rearHitHeading.text) assert.ok(st.rear);
    if (part === 9) {
      assert.doesNotMatch([c.title,c.description,c.text].join(' '),/damage|impact|stomp|rear|behind/i);
    }
    if (i % 8 === 0) {
      if (variant === 'early' && part === 9 && !boosted) {
        assert.ok(s.useAbility(b)); boosted = true;
      } else if (variant === 'vent' && part === 11 && !disabled) {
        k.weapons.forEach(w => s.setRest(w,true)); disabled = true;
      } else if (c.btn === 'mode') {
        if (part === 9 && !v.paused) assert.match(c.text,/Tap Plan/);
        else assert.ok(v.paused);
        v.paused = !v.paused;
      } else if (c.btn?.startsWith('card')) v.selected = [s.player[+c.btn.slice(4)]];
      else if (c.btn === 'ab0') {
        assert.ok(v.paused && s.canUse(k));
        if (part === 9) {
          assert.ok(k.path.length);
          assert.match(c.description,/end of Kestrel’s move/);
        } else {
          assert.equal(part,12);
          assert.ok(st.boss.shutdown > 0);
        }
        v.armed = k;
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
      else if (part === 12 && c.groundMark === 'jump') {
        assert.equal(v.armed,k);
        const pad = s.abilityTarget(k,c.at.x,c.at.y);
        assert.ok(pad.ok && st.boss.shutdown > 0 && s.fromRear(st.boss,pad.x,pad.y));
        assert.ok(s.dist(pad,st.boss)>LANDING_RADIUS && s.lof(k,pad.x,pad.y,st.boss));
        assert.ok(s.useAbility(k,c.at.x,c.at.y));
        v.armed = null;
      } else if (c.groundMark === 'jump') {
        assert.equal(v.armed,k);
        const from = k.dest, pad = s.abilityTarget({...k,x:from.x,y:from.y},c.at.x,c.at.y);
        assert.ok(pad.ok && s.dist(pad,c.at)<.01);
        assert.ok(s.dist(k,pad)>ABILITY.jump.range && s.dist(from,pad)<=ABILITY.jump.range);
        assert.ok(!s.los(from.x,from.y,pad.x,pad.y),'wall blocks the walking route');
        assert.match(c.description,/over the wall.*Bastion/);
        s.plan(k,{k:'ability',x:pad.x,y:pad.y});
        assert.ok(!k.jump && k.path.length && k.queue[0]?.k==='ability');
        assert.equal(t.coach(s,v,part,st).btn,'mode');
        jumped = true; v.armed = null;
      } else if (c.groundMark === 'move') {
        if (part === 9) {
          assert.ok(v.paused && !jumped);
          assert.match(c.description,/Bastion.*Kestrel/);
          assert.match(c.text,/wall/);
        }
        assert.notEqual(part,12,'no walking detour');
        s.orderMove(k,c.at.x,c.at.y);
      } else if (c.at) s.orderAttack(v.selected[0],c.at);
    }
    if (!v.paused) {
      const landed = st.landed;
      const contact=tick();
      if (contact && variant !== 'early') v.paused = true;
      if (st.brawl && !bossPause) {
        assert.equal(contact,st.boss);
        assert.ok(k.heat>=48);
        bossPause=true;
      }
      if (!landed && st.landed) {
        assert.ok(s.dist(k,st.tank)>LANDING_RADIUS,'support the fight without landing on the tank');
        assert.ok(s.dist(k,st.tank)<=k.maxRange && s.lof(k,k.x,k.y,st.tank),'clear firing position');
      }
    }
  }
  if (variant==='guided') {
    assert.deepEqual([...beacons],[9,10,11]);
    assert.ok(helped && bossPause && warming);
  }
  assert.equal(s.result,'win',variant+' stalled in part '+part);
  assert.ok(jumped && st.landed && boosted && st.lasers && st.cooled);
  if (variant === 'guided') assert.ok(plans===1 && vented && !waited && st.fast && st.rear && !st.down && rearBeforeRestart);
  if (variant === 'early') assert.ok(st.down && !waited);
  if (variant === 'vent') assert.ok(vented && disabled && !st.down);
  const result=grade(s,t,st);
  assert.equal(s.objectives.length,6);
  assert.ok(s.objectives[5].done && !st.boss.alive && s.outro > 0);
  assert.ok(!s.enemies.some(u=>u.group==='wave') && !s.crates.length);
  assert.ok(s.player.some(u=>u.hp<u.maxHp),'preserve combat damage');
  assert.equal(result.stars[1],!!st.rear);
  if (variant==='independent') assert.ok(st.rear && !st.rearHint);
  if (variant==='ignore') assert.ok(!st.rear && !st.rearHint);
  assert.ok(st.crew>0);
  const total=s.salvage;
  assert.equal(total,st.salvageMax);
  while(!s.over)tick();
  assert.equal(s.salvage,total);
}

for (const v of ['guided','early','vent','independent','ignore']) guided(v);
console.log('PASS  Jump, Overcharge, Vent, optional hint, free flank, crew salvage and Warlord ending');

function drill() {
  const t=TUTS.gateDrill;
  assert.ok(!TUT_LIST.includes(t));
  const s=new Sim(t.map(),tutSquad(t)), st={};
  setupTut(s,t,st);
  assert.equal(s.enemies.length,0);
  assert.deepEqual(s.player.map(u=>u.hp),[300,550]);
  const tick=()=>{s.step(); if(!s.result)t.track(s,st);s.events.length=0;};
  return {s,st,tick,coach:()=>t.coach(s,{paused:true,selected:[],armed:null},1,st)};
}
for (const skip of [false,true]) {
  const {s,st,tick,coach}=drill();
  const wave = () => s.enemies.filter(u=>u.group==='wave' && u.alive);
  assert.equal(coach().clock,45);
  if (skip) { coach().next.go(); assert.ok(coach().run); }
  else for (let i=0; i<45/DT-1; ++i) tick();
  assert.equal(wave().length,0);
  tick();
  assert.deepEqual(wave().map(u=>u.kind),['tank','tank']);
  for (const u of wave()) s.damage(u,10000);
  tick();
  assert.equal(s.objectives[0].prog,2);
  assert.equal(s.objectives[0].done,false);
  for (let i=0; i<6/DT-1; ++i) tick();
  assert.equal(wave().length,0);
  tick(); tick();
  assert.deepEqual(wave().map(u=>u.name),['Raider','Jackal']);
  for (const u of wave()) s.damage(u,10000,'t');
  tick();
  assert.ok(s.objectives[0].done);
  assert.equal(s.result,'win');
}
console.log('PASS  Independent drill, early start, countdown, both waves and immediate finish');

// An idle scout left at the south gate after the flank used to be outside
// the entire patrol. With Bastion lost, a disarmed Raider never made contact.
for (const bearing of [Math.PI/2,-Math.PI/2]) {
  const {s,st,tick}=drill();
  const [k,b]=s.player;
  Object.assign(k,{x:22,px:22,y:39,py:39,face:bearing,torso:bearing});
  s.kill(b);
  st.eta=0;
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
