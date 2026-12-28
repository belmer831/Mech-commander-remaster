// Disposable browser contexts only. Intercept all submissions before they leave the browser.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
 try{
  const url=process.env.URL||'http://127.0.0.1:4173/', invite=url+'#playtest='+'a'.repeat(32);
  const events=[],errors=[],publicRows=[]; let fail=false;
  async function phone(){
    const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/api/events',r=>{
      const data=r.request().postDataJSON();
      if(fail)return r.abort();
      // A pagehide retry can arrive again before a previous response was acknowledged.
      const sink=data.mode==='survey'?publicRows:events;
      if(sink===publicRows){
        assert.equal(data.invite,undefined);
        assert.deepEqual(data.events.map(e=>e.step),['feedback']);
      }else assert.equal(data.invite,'a'.repeat(32));
      for(const e of data.events)if(!sink.some(row=>row.id===e.id))sink.push(e);
      return r.fulfill({status:204,headers:{'access-control-allow-origin':'*'}});
    });
    return p;
  }
  const p=await phone(), tap=k=>p.tap('button[data-a="'+k+'"]');
  await p.goto('about:blank');await p.goto(url);await p.waitForSelector('.s3-bay');await tap('settings');
  await tap('feedback');assert.equal(await p.locator('[data-stop]').count(),0);
  await p.tap('.mc-close');await p.waitForFunction(()=>!game.isPaused);
  assert.equal(await p.evaluate(()=>localStorage.getItem('mc-playtest-v1')),null);
  assert.equal(publicRows.length+events.length,0);
  await tap('feedback');
  if(process.env.QA_SHOTS)await p.screenshot({path:'../regular-comment.png'});
  assert.equal(await p.isChecked('[name=share]'),true);
  await p.uncheck('[name=share]');
  assert.equal(await p.textContent('.mc-survey [type=submit]'),'Submit feedback');
  for(let i=0;i<4;i++)await p.tap('.mc-survey [name=q'+i+'][value="2"]');
  await p.tap('.mc-survey [type=submit]');await p.getByText(/Feedback received/).waitFor();
  assert.deepEqual(publicRows.map(e=>e.answers),[[2,2,2,2]]);
  assert.equal(publicRows[0].progress,undefined);assert.equal(publicRows[0].comment,undefined);
  await p.reload();await p.waitForSelector('.s3-bay');
  await tap('missions');await tap('training');await p.tap('#sbx [data-a=go]');
  await p.waitForSelector('#combat .coach:not([hidden])');
  await p.tap('[data-cmd=menu]');await p.tap('[data-cmd=feedback]');
  assert.equal(await p.locator('[data-stop]').count(),0);
  await p.fill('[name=comment]','  Where do I go?\nI loved the art.  ');
  assert.equal(await p.textContent('.mc-survey [type=submit]'),'Submit with progress');
  fail=true;
  for(let i=0;i<4;i++)await p.tap('.mc-survey [name=q'+i+'][value="1"]');
  await p.tap('.mc-survey [type=submit]');await p.getByText(/Saved on this device/).waitFor();
  fail=false;await p.reload();await p.waitForSelector('.s3-bay');await p.waitForTimeout(900);
  assert.deepEqual(publicRows.map(e=>e.answers),[[2,2,2,2],[1,1,1,1]]);
  assert.equal(publicRows[0].device,publicRows[1].device);
  assert.equal(events.length,0);
  assert.equal(publicRows[1].comment,'Where do I go?\nI loved the art.');
  assert.ok(publicRows[1].progress.steps.includes('lesson1'));
  assert.equal(publicRows[1].progress.savedWin,false);
  // Simulate a win from an older build with no lesson history.
  await p.evaluate(()=>{localStorage.removeItem('mc-campaign-steps-v1');localStorage.setItem('mech-tutorial-stars','{"tut0":1}')});
  await p.reload();await p.waitForSelector('.s3-bay');await tap('settings');await tap('feedback');
  await p.fill('[name=comment]','Loved the ending');
  for(let i=0;i<4;i++)await p.tap('.mc-survey [name=q'+i+'][value="2"]');
  await p.tap('.mc-survey [type=submit]');await p.getByText(/Feedback received/).waitFor();
  assert.equal(publicRows[2].device,publicRows[0].device);
  assert.equal(publicRows[2].progress.savedWin,true);
  assert.ok(!publicRows[2].progress.steps.includes('lesson1'));
  await p.evaluate(()=>{localStorage.removeItem('mech-tutorial-stars');localStorage.removeItem('mech-proto-campaign-v1')});
  console.log('PASS opt-out, comment retry, lesson snapshot, returning tester and saved victory');
  console.log('PASS regular link, cancel, garage and HUD surveys, private play, offline retry');
  await p.goto('about:blank');await p.goto(invite);await p.tap('[data-skip]');await p.waitForTimeout(550);assert.equal(events.length,0);
  await p.goto('about:blank');await p.goto(invite);await p.tap('[data-join]');await tap('settings');await tap('feedback');
  assert.equal(await p.locator('.mc-survey fieldset').count(),4);
  assert.ok(await p.isDisabled('.mc-survey [type=submit]'));
  await p.fill('[name=comment]','Invite test');
  assert.equal(await p.locator('[name=share]').count(),0);
  for(let i=0;i<4;i++)await p.tap('.mc-survey [name=q'+i+'][value="'+i+'"]');
  await p.tap('.mc-survey [type=submit]');await p.getByText(/Feedback received/).waitFor();
  const first=events.find(e=>e.step==='feedback');assert.deepEqual(first.answers,[0,1,2,3]);assert.equal(first.comment,"Invite test");
  await p.tap('.mc-status+button');await tap('close');await tap('missions');await tap('training');
  await p.tap('#sbx [data-a=go]');await p.waitForSelector('#combat .coach:not([hidden])');
  await p.tap('[data-cmd=menu]');await p.tap('[data-cmd=feedback]');
  assert.equal(await p.evaluate(()=>game.isPaused),true);
  await p.tap('.mc-close');await p.waitForFunction(()=>!game.isPaused);await p.waitForTimeout(600);
  await p.evaluate(()=>{const w=game.scene.keys.world;w.sim.finish('win');w.sim.outro=0;w.settle()});
  await p.tap('#mission-debrief #hangar');await p.waitForSelector('.s3-bay');await p.waitForTimeout(750);
  console.log(events.map(e=>e.step));
  assert.deepEqual(events.slice(-3).map(e=>e.step),['tut0.win','debrief','bay']);
  assert.ok(['open','bay','missions','tut0.briefing','tut0.start','lesson1'].every(step=>events.some(e=>e.step===step)));
  await p.goto('about:blank');await p.goto(url);await p.waitForSelector('.s3-bay');await tap('settings');await tap('feedback');
  fail=true;
  for(let i=0;i<4;i++)await p.tap('.mc-survey [name=q'+i+'][value="3"]');
  await p.tap('.mc-survey [type=submit]');await p.getByText(/Saved on this device/).waitFor();
  fail=false;await p.reload();await p.waitForSelector('.s3-bay');await p.waitForTimeout(800);
  assert.deepEqual(events.filter(e=>e.step==='feedback').map(e=>e.answers),[[0,1,2,3],[3,3,3,3]]);
  assert.ok(events.every(e=>e.device===first.device));
  assert.ok(new Set(events.map(e=>e.session)).size>=2);
  await tap('settings');await tap('feedback');await p.tap('[data-stop]');await p.tap('[data-stop]');
  await p.waitForSelector('.mc-survey',{state:'detached'});await tap('feedback');
  assert.equal(await p.locator('[data-stop]').count(),0);
  const q=await phone(); await q.goto(invite);await q.tap('[data-join]');await q.waitForTimeout(900);
  assert.ok(events.some(e=>e.device!==first.device));assert.deepEqual(errors,[]);
  console.log('PASS opt-in, both survey menus, pause, offline retry, device identity, opt-out and separate devices');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
