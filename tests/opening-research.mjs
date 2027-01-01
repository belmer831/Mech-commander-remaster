// Run with node tests/opening-research.mjs. Keep one module graph so the Lab,
// training and simulation share the same campaign, as they do in the game.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const memory = new Map();
globalThis.localStorage = {
  setItem: (k,v) => memory.set(k,v), getItem: k => memory.get(k) ?? null, removeItem: k => memory.delete(k)
};
globalThis.location = {search:''};
const server = await createServer({configFile:false, server:{middlewareMode:true,watch:null},
  optimizeDeps:{noDiscovery:true}, appType:'custom'});
try {
  const load = path => server.ssrLoadModule('/src/'+path);
  const {Sim} = await load('sim.ts');
  const {ITEMS} = await load('items.ts');
  const {campaign,resetCampaign,finishFirstContact,repair,unlockMechs} = await load('campaign.ts');
  const {startResearch,advanceResearch,projectStage,equip,fitOptions} = await load('discovery/project.ts');
  const {TUTS,tutSquad,setupTut,trainingRefit} = await load('tutorials.ts');
  const {labSheet} = await load('discovery/lab.ts');
  const {buildWeapon} = await load('discovery/weapons.js');
  const {pool,render,pose} = await load('discovery/forge.js');
  const available = () => Object.keys(ITEMS).filter(id => projectStage(id)==='ready').sort();
  const first = salvage => {
    resetCampaign();
    const c=campaign();
    assert.deepEqual(available(),[]);
    assert.equal(finishFirstContact({salvage,player:[]}),salvage);
    assert.equal(finishFirstContact({salvage,player:[]}),null);
    return c;
  };
  // One sentry, four tanks, one Raider and the Warlord.
  const yard=new Sim(TUTS.tut0.map(),tutSquad(TUTS.tut0));
  const full=['turret',...Array(4).fill('tank'),'Raider','Warlord']
    .reduce((total,type)=>total+yard.wreckValue(yard.spawn({type,x:12,y:15,group:'test'})),0);
  assert.equal(full,230);
  for(const id of ['drum','focus']){
    const c=first(full);
    assert.deepEqual(available(),['drum','focus']);
    const html=labSheet();
    assert.doesNotMatch(html,/data-design="(hac|plas|llas|pc14)"/);
    assert.match(html,/Bastion · 1 mission/);
    assert.match(html,/Kestrel · 2 missions/);
    const other = id==='drum' ? 'focus' : 'drum';
    assert(!startResearch('hac'));
    assert(startResearch(id));
    assert(!startResearch(id) && !startResearch(other));
    assert.equal(c.salvage,full-ITEMS[id].research);
    assert.equal(c.projects[id],id==='focus'?2:1);
    assert.equal(fitOptions(id).length,0);
    advanceResearch();
    c.crossingBanked=true;
    assert.equal(projectStage('hac'),'ready');
    if(id==='focus'){
      assert.equal(c.projects.focus,1);
      assert.equal(projectStage('focus'),'active');
      assert.equal(JSON.parse(memory.get('mech-proto-campaign-v1')).projects.focus,1);
      assert.match(labSheet(),/1 mission left/);
      advanceResearch();
    }
    assert.deepEqual(c.researched,[id]);
    assert.deepEqual(c.reveals,[id]);
    assert.equal(projectStage(id),'complete');
    assert(!startResearch(other));
    c.salvage+=ITEMS[other].research-c.salvage;
    assert(startResearch(other));
    assert.equal(c.salvage,0);
  }
  for(const amount of [40,179,180,190,200,203,230,370]){
    const c=first(amount), k=c.roster[0];
    k.armor.t=1;
    assert(repair(k));
    assert.equal(c.salvage,Math.max(Math.min(200,amount),amount-33));
    assert.equal(startResearch('focus'),amount>=200);
    assert.equal(startResearch('drum'),amount>=180 && amount<200);
  }
  console.log('PASS both opening choices, repair protection, partial hauls, saved progress and second purchase');
  const c=first(full);
  assert(startResearch('focus'));
  advanceResearch();
  c.crossingBanked=true;
  unlockMechs('Warden');
  advanceResearch();
  assert(equip('focus',1,0) && equip('focus',1,1) && equip('focus',0,1));
  c.salvage+=ITEMS.drum.research-c.salvage;
  assert(startResearch('drum'));
  advanceResearch();
  assert(equip('drum',2,0) && equip('drum',2,1));
  assert.deepEqual([ITEMS.focus.dmg,ITEMS.focus.heat,ITEMS.focus.cd,ITEMS.focus.tons,ITEMS.focus.range],[20,21,2.7,4,6]);
  buildWeapon('las');buildWeapon('focus');
  assert(pool.focus.f>pool.las.f && pool.focus.points.every(Number.isFinite));
  for(const wire of [true,false]){
    const pixels=render(152,100,pose({id:'focus'}),.035,.065,wire).pixels;
    assert(pixels.some((v,i)=>i%4===3 && v>0));
  }
  const scout=c.roster[1], heavy=c.roster[2];
  scout.loadout[1]='las';
  heavy.loadout[1]=null;
  const before=structuredClone(c);
  // Optional drills supply their own kits, even after a campaign refit.
  const scoutKit=['las','las'], heavyKit=[null,null,'lrm'], unarmed=[null,null,null];
  const issued={
    gateDrill:[scoutKit,heavyKit],
    garage:[scoutKit],
    terminal:[scoutKit],
    fortress:[scoutKit,heavyKit,unarmed],
    checkpoint:[scoutKit,heavyKit,unarmed]
  };
  for(const t of Object.values(TUTS)){
    assert.equal(trainingRefit(t),undefined);
    const squad=tutSquad(t);
    const s=new Sim(t.map(),squad),st={};
    setupTut(s,t,st);
    if(issued[t.id]){
      assert.deepEqual(squad.map(m=>m.loadout),issued[t.id],t.id);
      assert.deepEqual(s.player.map(u=>u.weapons.map(w=>w.itemId)),issued[t.id].map(kit=>kit.filter(Boolean)),t.id);
      assert.deepEqual(c,before,t.id+' must leave campaign equipment unchanged');
      continue;
    }
    for(const [i,u] of s.player.entries()){
      const owned=c.roster.find(m=>m.chassis===u.name);
      assert.deepEqual(u.weapons.map(w=>w.itemId),owned.loadout.filter(Boolean),t.id);
      assert.notEqual(owned.loadout,squad[i].loadout);
      if(u.name==='Kestrel')assert.deepEqual(u.weapons.map(w=>[w.loc,w.dmg]),[['la',20],['ra',15]]);
      if(u.name==='Bastion')assert.deepEqual(u.weapons.map(w=>w.loc),['ra','t']);
      if(t.id==='tut6' && u.name==='Warden')assert.equal(u.parts.la.hp,9);
    }
    if(t.id==='tut0'){
      for(const e of s.enemies)e.alive=false;
      st.solo=2;
      t.track(s,st);
      assert.deepEqual(s.units.find(u=>u.name==='Bastion').weapons.map(w=>w.itemId),['drum','lrm']);
    }
    if(t.id==='tut1'){
      // Mixed refits must survive the interval between launching a salvo and impact.
      const target=s.enemies[0];
      s.random=()=>.5;
      for(const mech of s.player){
        mech.x=target.x;
        mech.y=target.y+2;
        for(const weapon of mech.weapons)s.fire(mech,weapon,target.x,target.y,target);
      }
      for(let i=0;i<60;i++)for(const p of s.projs)if(!p.done)s.moveProj(p);
      assert.deepEqual(new Set(s.battle.hits.map(h=>h[9])),new Set(['focus','las','drum','lrm']));
    }
    if(t.id==='tut2'){
      const b=s.player[0];
      const target=s.enemies[0];
      s.orderAttack(b,target);
      for(let i=0;i<260;i++){ s.step(false); t.track(s,st); s.events.length=0; }
      assert(st.fired>0 && st.cycles>1);
    }
    assert.deepEqual(c,before,'training cannot mutate garage equipment');
  }
  heavy.loadout=['drum','drum',null];
  const t=TUTS.tut2,s=new Sim(t.map(),tutSquad(t)),st={};
  setupTut(s,t,st);
  const b=s.player[0];
  s.orderAttack(b,s.enemies[0]);
  for(let i=0;i<100;i++){s.step(false); t.track(s,st); s.events.length=0;}
  assert(st.fired>0 && st.cycles>1);
  assert.equal(b.weapons.length,2);
  heavy.loadout=[null,null,null];
  for (const t of [TUTS.tut0,TUTS.tut1,TUTS.tut2]) assert.equal(trainingRefit(t),'Bastion');
  assert.equal(trainingRefit(TUTS.tut3),undefined);
  console.log('PASS Focus model, mixed arms, empty mounts, all ten training squads, reinforcement and firing-arc scoring');
} finally {
  await server.close();
}
