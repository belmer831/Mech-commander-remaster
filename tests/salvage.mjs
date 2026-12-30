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
console.log('PASS saved balances, depot migration, prices, actual haul, training aid and emergency repairs');
