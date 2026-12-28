// Run from the project root with node tests/discovery.cjs.
const assert = require('node:assert/strict');
(async () => {
  const { rolldown } = await import('rolldown');
  const build = await rolldown({input:'src/tacticalPause.ts',platform:'node'});
  const {output:[{code}]} = await build.generate({format:'esm'});
  await build.close();
  const {observeContacts} = await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  const units = Array.from({length:9}, (_,id)=>({id,team:'enemy',alive:true}));
  const s = {units, contactHistory:{seen:[]}, pips:new Map([[0, {x:1,y:1}]]), events:[], projs:[]};
  const tick = (time, visible) => {
    Object.assign(s,{time,teamSees:(side,u)=>side==='player' && visible.includes(u.id)});
    return observeContacts(s)?.id;
  };
  assert.equal(tick(0,[]),undefined,'ping alone');
  s.events = [{e:'fire'}];
  assert.equal(tick(.05,[0,1]),0,'first group, including fire on the discovery tick');
  s.events = [];
  assert.equal(tick(.1,[0,1,2]),undefined,'reinforcement');
  assert.equal(tick(10,[1,2]),undefined,'sustained battle');
  assert.equal(tick(10.1,[]),undefined);
  assert.equal(tick(14.95,[3]),undefined,'brief loss of sight');
  s.contactHistory=JSON.parse(JSON.stringify(s.contactHistory));
  assert.equal(tick(21,[3]),undefined,'remember a prior reinforcement after a reload');
  s.projs=[{}]; tick(24,[]);
  s.projs=[];
  assert.equal(tick(28,[4]),undefined,'missiles in flight kept the encounter open');
  assert.equal(tick(33,[5]),5,'genuinely new encounter after five quiet seconds');
  units[6].alive=false;
  assert.equal(tick(39,[6]),undefined,'wreck');
  assert.equal(tick(40,[7,8]),7);
  assert.deepEqual(s.contactHistory.seen,[0,1,2,3,4,5,7,8]);
  units.push({id:9,alive:true,team:'enemy',independentContact:true});
  assert.equal(tick(40.1,[7,8,9]),9,'separate flank arrival during an active encounter');
  assert.equal(tick(40.2,[7,8,9]),undefined,'flank pauses only once');
  assert.equal(tick(47,[9]),undefined,'no repeated pause after losing the flank');
  console.log('PASS discovery, simultaneous contacts, re-sighting, reinforcements, volleys and rearming');
})().catch(e=>{console.error(e);process.exitCode=1});
