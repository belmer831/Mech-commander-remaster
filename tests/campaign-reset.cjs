// Run against a production build. Use a new browser context to isolate all saves.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('https://fonts.googleapis.com/**',r=>r.abort());
    const tap=a=>p.tap('button[data-a="'+a+'"]');
    const bay=()=>p.waitForSelector('.s3-bay');
    const state=()=>p.evaluate(()=>__camp());
    const roster=async()=> (await state()).roster.map(m=>m.chassis);
    const url=process.env.URL||'http://127.0.0.1:4173/';
    await p.goto(url); await bay();
    const starter=await state();
    const records=['mech-proto-mission-id','mech-drill-target','mech-sandbox-runs',
      'mech-sandbox-runs-best-v1-last','mech-sandbox-runs-tank','mech-sandbox-runs-turret','s3-blueprint-seen',
      'mech-music','mech-sound-effects','mech-pause-on-discovery','mech-ui-size'];
    await p.evaluate(keys=>{
      localStorage.setItem('unrelated-game','keep');
      for(const key of keys)localStorage.setItem(key,'off');
      localStorage.setItem('mech-ui-size','0.8');
      localStorage.setItem('mech-tutorial-stars',JSON.stringify(Object.fromEntries(
        Array.from({length:10},(_,i)=>['tut'+i,3]))));
      const c=__camp();
      Object.assign(c,{missions:8,wins:6,credits:3456,salvage:91,researched:['drum'],s3Banked:true,
        projects:{hac:1},reveals:['drum']});
      c.roster[0].armor.ll=5;
      __saveCamp();
    },records);
    await p.reload();await bay();
    assert.deepEqual(await roster(),['Kestrel','Bastion']);
    await tap('settings');await tap('reset');await tap('reset');await bay();
    assert.deepEqual(await roster(),['Kestrel'],'an old First Contact star must not unlock Bastion');
    assert.deepEqual(await state(),starter);
    await p.reload();await bay();
    assert.deepEqual(await state(),starter);
    assert.deepEqual(await p.evaluate(keys=>keys.filter(k=>localStorage.getItem(k)!==null),
      [...records,'mech-tutorial-stars']),[]);
    assert.equal(await p.evaluate(()=>localStorage.getItem('unrelated-game')),'keep');
    await tap('missions');
    assert.equal(await p.getAttribute('[data-a=training]','data-v'),'tut0');
    assert.ok(await p.isDisabled('[data-a=deploy]'));
    assert.ok(await p.isEnabled('[data-a=sandbox]'));
    await tap('training');await p.tap('#sbx [data-a=go]');
    await p.waitForSelector('#combat .coach:not([hidden])');
    await p.evaluate(()=>{
      const w=game.scene.keys.world;
      w.sim.salvage = 10;
      w.sim.finish('win');w.sim.outro=0;w.settle();
    });
    await p.tap('#mission-debrief #hangar');await bay();
    assert.deepEqual(await roster(),['Kestrel','Bastion']);
    assert.equal((await state()).salvage,10);
    await tap('missions');
    assert.equal(await p.getAttribute('[data-a=training]','data-v'),'tut1');
    // Closing Settings must disarm the first confirmation tap.
    await tap('settings');await tap('reset');await tap('close');
    await tap('settings');await tap('reset');
    assert.ok(await p.isVisible('button[data-a=reset]'));
    assert.deepEqual(await roster(),['Kestrel','Bastion']);
    await p.evaluate(()=>localStorage.setItem('mech-proto-mission-v1','stale'));
    await tap('reset');await bay();
    assert.equal(await p.evaluate(()=>localStorage.getItem('mech-proto-mission-v1')),null);
    assert.deepEqual(await state(),starter);
    assert.deepEqual(errors,[]);
    console.log('PASS full reset, reload, first training win and rewards, cancelled confirmation, suspended save');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
