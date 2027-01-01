// Run with node tests/salvage.mjs. Keep the simulated device local to this process.
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const key = 'mech-proto-campaign-v1';
const store = new Map();
globalThis.localStorage = {
  getItem: k => store.get(k) ?? null,
  setItem: (k,v) => store.set(k,v),
  removeItem: k => store.delete(k)
};
const {module:c} = await runnerImport('./src/campaign.ts', {configFile:false});
const legacy = c.fresh();
assert.equal(legacy.salvage,0);
assert.ok(!('credits' in legacy));
Object.assign(legacy, {
  credits: 2900, salvage: 16, missions: 4, wins: 2, s3Banked: true,
  last: {result:'win', credits:900, salvage:13}, researched:['drum'], projects:{hac:1}
});
legacy.roster[0].armor.la -= 6;
legacy.roster[0].armor.ll -= 1;
legacy.roster[0].armor.t -= 10;
legacy.roster.push({
  chassis:'Warden', loadout:['ac','las','srm'], armor:{la:0,ra:0,t:12,ll:0,rl:26},
  rescued:true, rescueDue:128
});
store.set(key, JSON.stringify(legacy));
store.set('mech-proto-mission-v1', 'suspended');
const state = c.campaign();
delete legacy.credits;
delete legacy.last.credits;
delete legacy.roster[1].rescueDue;
assert.deepEqual(state, legacy);
assert.deepEqual(JSON.parse(store.get(key)), legacy);
assert.equal(store.get('mech-proto-mission-v1'),'suspended');
const [scout] = state.roster;
assert.equal(c.repairCharge(scout),7);
assert.equal(c.repairCharge(scout,'la'),2);
assert.ok(c.repair(scout,'la'));
assert.equal(state.salvage,14);
assert.ok(!c.repair(scout,'la'));
assert.equal(c.repairCharge(scout),5);
assert.ok(c.repair(scout));
assert.equal(state.salvage,9);
assert.equal(c.damage(scout),0);
assert.ok(!c.repair(scout));

for (const result of ['win','lose','retreat']) {
  const {salvage,missions,wins} = state;
  c.finishMission(result,13,[{...scout.armor,t:0}]);
  assert.equal(state.salvage,salvage+13);
  assert.deepEqual(state.last,{result,salvage:13});
  assert.equal(state.missions,missions+1);
  assert.equal(state.wins,wins+Number(result==='win'));
  assert.equal(scout.armor.t,0);
}

c.resetCampaign();
const team = c.campaign(), m = team.roster[0];
team.s3Banked=true;
team.salvage=203;
Object.assign(m.armor,{la:29,rl:30});
assert.equal(c.repairCost(m),15);
assert.equal(c.repairCharge(m),3);
assert.equal(c.repairCharge(m,'la')+c.repairCharge(m,'rl'),3);
assert.ok(c.repair(m,'la') && c.repair(m,'rl'));
assert.equal(team.salvage,200);
team.salvage=16;
assert.equal(c.damage(m),0);
c.finishMission('lose',0,[{...m.armor,t:0,ll:15}]);
const before=structuredClone(team);
assert.ok(!c.repair(m) && !c.repair(m,'t'));
assert.deepEqual(team,before);
assert.ok(c.repair(m,'ll'));
assert.equal(team.salvage,2);
team.salvage=0;
assert.ok(c.needsPatch() && c.patchUp());
assert.equal(team.salvage,0);
assert.equal(m.armor.t,30);
assert.ok(!c.wrecked(m) && !c.patchUp());
assert.ok(!c.repair(m));
assert.equal(team.salvage,0);
// First Contact pays 230. Kestrel can use up the 30 above the opening
// reserve. Bastion must still pay for both individual parts and Repair all.
for (const first of [true,false]) {
  c.resetCampaign();
  c.finishFirstContact({salvage:230,player:[]});
  const wallet=c.campaign(),[k,b]=wallet.roster;
  k.armor.t=1; b.armor.t-=31; b.armor.ll-=15;
  if (first) assert.ok(c.repair(k));
  const balance=first?200:230;
  assert.equal(wallet.salvage,balance);
  assert.equal(c.repairCharge(b,'t'),11);
  assert.equal(c.repairCharge(b,'ll'),5);
  assert.equal(c.repairCharge(b),16);
  assert.equal(c.repairStep(b).cost,16);
  if (first) {
    assert.ok(c.repair(b,'t'));
    assert.equal(wallet.salvage,balance-11);
    assert.equal(c.repairStep(b).cost,5);
  }
  assert.ok(c.repair(b));
  assert.equal(wallet.salvage,balance-16);
  assert.equal(JSON.parse(store.get(key)).salvage,balance-16);
  assert.equal(c.damage(b),0);
  wallet.salvage=0; b.armor.la-=1;
  assert.equal(c.repairStep(b,'la').cost,1);
  assert.ok(!c.repair(b) && !c.repair(b,'la'));
  assert.equal(c.damage(b),1);
}
console.log('PASS Bastion full prices before research, both repair orders, single parts, bulk repairs and insufficient funds');
console.log('PASS saved balances, depot migration, prices, actual haul, training aid and emergency repairs');

// One uninterrupted pass down the middle lane should collect both shoulders.
const {module:{Sim}} = await runnerImport('./src/sim.ts',{configFile:false});
const {module:{makeSandbox}} = await runnerImport('./src/map.ts',{configFile:false});
function lane(crates) {
  const map=makeSandbox();
  return new Sim({...map,spawns:[],sites:[],crates},[]);
}
for (const name of ['Kestrel','Warden','Bastion']) {
  const s=lane([
    {x:18.5,y:28.5,v:10}, {x:21.5,y:30.0,v:20},
    {x:24.5,y:26.9,v:30}, {x:27.5,y:30.15,v:40},
    {x:27.5,y:26.79,v:50}, {x:21.5,y:26.5,v:60},
  ]);
  // Remove the tip of one barrier so all three classes follow the same
  // straight line. A two-tile throat would center Bastion between rows.
  const i=27*s.map.w+23;
  s.map.blocked[i]=s.map.height[i]=0;
  s.map.walls=s.map.walls.filter(w=>w.x!==23 || w.y!==27);
  const u=s.mech(name,'player',15.5,28.5);
  s.orderMove(u,30.5,28.5);
  for(let i=0;i<400 && u.path.length;i++) {
    s.step();
    assert.equal(u.y,28.5,'no detour');
  }
  assert.ok(u.x>30);
  const pickups=s.events.filter(e=>e.e==='salvage');
  console.log(name,'straight route',pickups.map(e=>e.v),'total',s.salvage);
  assert.deepEqual(pickups.map(e=>e.v),[10,20,30,40]);
  assert.equal(s.salvage,100);
  assert.deepEqual(s.crates.map(c=>c.v),[50,60],'leave drops 1.71 and 2 tiles away');
}
{
  // The existing north wall spans y=22. Vision over cover is not pickup access.
  const s=lane([{x:24.5,y:21.7,v:10}]);
  const k=s.mech('Kestrel','player',24.5,23.3);
  s.updateMission();
  assert.equal(s.salvage,0,'wall blocks an otherwise reachable pickup');
  Object.assign(k,{x:22.8,y:21.7});
  k.jump={};
  s.updateMission();
  assert.equal(s.salvage,0,'airborne mechs cannot collect');
  k.jump=null;
  s.mech('Bastion','player',26,21.7);
  s.updateMission();
  s.updateMission();
  assert.equal(s.salvage,10);
  const pickups=s.events.filter(e=>e.e==='salvage');
  assert.equal(pickups.length,1,'shared pickup awards once');
  assert.equal(pickups[0].u,k,'first eligible mech at exactly 1.7 tiles');
}
console.log('PASS straight pickups, range limit, walls, airborne exclusion and shared collection');
