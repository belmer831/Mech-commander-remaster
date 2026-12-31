// Use the actual victory sheet, button handler and scene startup through
// deployment. Only the DOM, Phaser scene manager and terrain are stand-ins.
import assert from 'node:assert/strict';
import {game} from './dead-air-world.mjs';

const store=new Map(),nodes=new Map();
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
globalThis.matchMedia=()=>({matches:false});
const appendChild=el=>nodes.set(el.id,el);
globalThis.document={
  getElementById:key=>nodes.get(key),head:{appendChild},body:{appendChild},
  createElement:()=>({
    classList:{toggle(){}},
    addEventListener(type,fn){this[type]=fn},
    getContext(){return {}},remove(){nodes.delete(this.id)},querySelector(){return null}
  })
};
globalThis.ResizeObserver=class{observe(){} disconnect(){}};
game.sfx.deploy=()=>{};
game.unlockMechs('Warden','Bastion');
const bay=game.campaign();
bay.salvage=37;
bay.wardenArrival=bay.roster[0].rescued=true;
bay.roster[0].armor.la=0;
bay.roster[0].loadout[0]=null;
bay.roster.reverse(); // Mission slots and ownership order can differ.
game.saveCampaign();
const saved=()=>JSON.parse(store.get('mech-proto-campaign-v1'));
const armor=name=>saved().roster.find(m=>m.chassis===name).armor;
const fitted=saved().roster.map(m=>m.loadout);
game.missionStore.linkedTraining='tutAir';
const graphics=new Error('stop before rendering terrain');
let restarts=0;
const world=Object.assign(new game.World(),{
  scene:{restart(){restarts++}},events:{once(){}},textures:{exists:()=>true},
  time:{},tweens:{},cameras:{main:{worldView:{},panEffect:{}}},drawTerrain(){throw graphics}
});
const ui=Object.assign(Object.create(game.UI.prototype),{
  scene:{get:()=>world,restart(){}},game:{loop:{running:true}}
});
function boot(){
  ui.report=false;
  assert.throws(()=>world.create(),e=>e===graphics);
  assert.equal(world.nextAirMode,undefined);
  const hud=new game.Portrait(ui);
  assert.match(hud.root.innerHTML,/Select all/);
  assert.doesNotMatch(hud.root.innerHTML,/data-cmd="sys"/);
  hud.destroy();
}
function finish(win){
  world.sim.result=win?'win':'lose';
  world.sim.outro=0;
  world.settle();
  ui.finish();
  assert(ui.report);
  return nodes.get('sbx').innerHTML;
}
function click(a){
  const el=nodes.get('sbx'),before=restarts;
  assert(el.innerHTML.includes('data-a="'+a+'"'));
  el.click({target:{closest:()=>({dataset:{a}})}});
  assert(!nodes.has('sbx'));
  assert.equal(restarts,before+1);
}
boot();
assert.equal(world.air.mode,'lesson');
const issued=world.sim.player.map(u=>u.weapons.map(w=>w.itemId));
const previous=world.sim;
previous.damage(previous.player[0],21,'ll');
previous.damage(previous.player[2],8,'ra');
previous.enemies[0].alive=false;
previous.ping.left=0;
const sheet=finish(true);
const guided=saved();
assert.equal(armor('Warden').ll,previous.player[0].parts.ll.max-21);
assert.equal(armor('Bastion').ra,previous.player[2].parts.ra.max-8);
assert.equal(armor('Warden').la,previous.player[0].parts.la.max);
assert(!guided.wardenArrival && !guided.roster.some(m=>m.rescued));
assert.match(sheet,/Can you pull off the ambush without a single hint\?/);
assert.match(sheet,/data-a="solo">Try it on your own</);
assert.match(sheet,/Guided replay/);
assert.match(sheet,/Back to hangar/);
assert.match(sheet,/Next mission/);
const stars=store.get('mech-tutorial-stars');
assert(JSON.parse(stars).tutAir>=1);
click('solo');
boot();
assert.notEqual(world.sim,previous);
assert.equal(world.air.mode,'free');
assert(world.paused && !world.briefing && world.air.sweep===1);
assert.equal(world.sim.tick,0);
assert.deepEqual(world.sim.player.map(u=>u.weapons.map(w=>w.itemId)),issued);
assert(world.sim.player.every(u=>u.hp===u.maxHp && !u.dest && !u.holdFire));
assert(world.sim.enemies.every(u=>u.alive && u.patrol.length===4));
assert.equal(world.sim.ping.left,2);
assert.equal(world.sim.playerSees.size,0);
// In free play, visible kill objectives would normally get a numbered pin.
// Keep the underlying targets available to the Objectives panel.
{
  const s=world.sim;
  world.coach=world.air.coach({paused:true,selected:[],scanning:false,armed:null});
  const label=()=>({visible:true,setVisible(on){this.visible=on;return this}});
  ui.texts={approach:label()};
  s.enemies.forEach((enemy,i)=>{
    s.playerSees.add(enemy);
    assert(s.objectivePoint(s.objectives[i]));
    ui.texts['pin'+i]=label();
  });
  ui.battlefield(0,0,0,0,0);
  assert(Object.values(ui.texts).every(t=>!t.visible));
  s.playerSees.clear();
}
const view={paused:true,selected:[],scanning:false,armed:null};
for(let i=0;i<120;i++){
  const c=world.air.coach(view);
  assert(c.free && !c.text && !c.btn && !c.look && !c.at && !c.next);
  assert.equal(world.air.tick(),false);
  view.paused=false;
}
assert(world.sim.player.every(u=>!u.dest && !u.moving));
assert.deepEqual(saved(),guided);
world.sim.damage(world.sim.player[0],12.5,'ra');
world.sim.damage(world.sim.player[1],200,'t');
assert(!finish(false).includes('data-a="solo"'));
assert.equal(armor('Warden').ll,world.sim.player[0].parts.ll.max);
assert.equal(armor('Warden').ra,world.sim.player[0].parts.ra.max-12.5);
assert(Object.values(armor('Kestrel')).every(hp=>hp===0));
assert.equal(armor('Bastion').ra,world.sim.player[2].parts.ra.max);
const loss=saved();
assert.equal(store.get('mech-tutorial-stars'),stars);
click('again');boot();
assert.equal(world.air.mode,'free');
assert.deepEqual(saved(),loss);
world.sim.damage(world.sim.player[2],3,'t');
assert.doesNotMatch(finish(true),/without a single hint|Try it on your own/);
assert.equal(armor('Bastion').t,world.sim.player[2].parts.t.max-3);
assert.equal(armor('Warden').ra,world.sim.player[0].parts.ra.max);
assert.equal(armor('Kestrel').t,world.sim.player[1].parts.t.max);
const clean=saved();
assert.deepEqual(clean.roster.map(m=>m.loadout),fitted);
assert.equal(clean.salvage,37);
click('again');boot();
assert.equal(world.air.mode,'free');
world.sim.damage(world.sim.player[2],33,'t');
world.settle('retreat');
assert.deepEqual(saved(),clean);
world.nextAirMode='demo';ui.restart();boot();
assert(world.tst.reviewed);
finish(true);
assert.deepEqual(saved(),clean);
world.nextAirMode='lesson';ui.restart();boot();
assert(world.briefing && world.air.mode==='lesson');
assert(!finish(false).includes('data-a="solo"'));
click('again');boot();finish(true);click('again');boot();
assert(world.briefing && world.air.mode==='lesson');
world.nextAirMode='bay';ui.restart();boot();
assert(world.briefing && world.air.mode==='free' && world.air.start==='bay');
console.log('PASS latest run armor, loadouts, HUD, demonstration, retreat, victory replay, reset, free retries, retained stars, guided replay and Bay mode');
