// Serve vite build --mode review, then run with the same setup as first-contact.cjs.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
 const browser = await chromium.launch();
 try {
  const width = +(process.env.WIDTH || 390);
  const page = await browser.newPage({viewport:{width,height:width===320 ? 568 : 844},isMobile:true,hasTouch:true});
  const errors = [];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  await page.addInitScript(() => localStorage.setItem('mech-pause-on-discovery','on'));
  await page.goto((process.env.URL || 'http://localhost:4173/')+'?training=first-contact');
  const step = page.locator('[data-cmd=step]');
  await step.waitFor({timeout:15000});
  const read = () => page.evaluate(()=>{
    const w=window.game.scene.getScene('world'), c=w.coach, s=w.sim;
    return {part:c?.part, title:c?.title,text:c?.text,btn:c?.btn,step:c?.step, time:s.time, paused:w.paused,held:w.reviewHeld, n:s.player.length, seen:w.tst.seen, salvage:s.salvage, result:s.result, error:localStorage.getItem('mc_errors')};
  });
  let last='',wall=false;
  const titles=new Set();
  for(let j=0;j<80;j++){
    await page.waitForTimeout(100);
    const a=await read();
    const label=[a.part,a.title,a.text].join(' ');
    console.log(j, a.time.toFixed(2),a.paused?'plan':a.held?'hold':'run',label,a.result||'',a.error||'');
    assert.equal(a.error,null);
    assert.equal(errors.length,0);
    assert.ok(a.paused||a.held);
    assert.ok(a.text);
    assert.notEqual(label,last);
    titles.add(a.title);
    last=label;
    if(a.title==='Tank Spotted'){
      assert.ok(a.seen && a.paused && a.n===1 && a.salvage>0);
      wall=true;
    }
    if(a.title==='Missiles ready') assert.equal(a.n,2);
    if(a.title==='Collect Salvage') assert.ok(!a.paused);
    if(process.env.SHOTS && ['Meet the Scout','Tank Spotted','Indirect fire','Jump jets','Stay on Target','Damage Report','Overheating'].includes(a.title)){
      await page.waitForTimeout(1050);
      assert.equal((await read()).time,a.time);
      await page.screenshot({path:'/tmp/step-'+width+'-'+j+'.png'});
    }
    if(a.title==='Stay on Target'){
      await page.waitForTimeout(300);
      assert.equal((await read()).time,a.time);
      await page.tap('[data-cmd=resumeReview]');
      await page.waitForFunction(t=>window.game.scene.getScene('world').sim.time > t+0.15,a.time);
    }
    if(a.step==='mop'){
      await page.tap('[data-cmd=coachnext]');
      await page.waitForFunction(()=>window.game.scene.getScene('world').sim.result==='win');
      assert.equal(await page.evaluate(()=>localStorage.getItem('mech-tutorial-stars')),null);
      break;
    }
    await step.tap({timeout:4000});
  }
  assert.ok(wall);
  for(const title of ['Tactical Pause','Turret Spotted','Target locked','Collect Salvage','Damage Report','System Damage','Missiles ready','Reloading','Jump jets','Overcharge','Incoming wave','Yard secure']) assert.ok(titles.has(title),title);
  console.log('PASS',width);
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
