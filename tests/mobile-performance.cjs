// Build and serve dist at URL. Use a disposable browser context, never a real save.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
  try {
    const errors=[];
    const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    p.on('pageerror',e=>errors.push(e.message));
    const click = a => p.locator('[data-a="'+a+'"]').first().evaluate(el=>el.click());
    await p.goto(process.env.URL || 'http://127.0.0.1:4173/');
    await require('./training-progress.cjs')(p);
    await p.reload();
    await p.waitForSelector('.s3-bay');
    assert.equal(await p.evaluate(()=>game.renderer.pipelines?.renderTargets?.length??0),0);
    await click('settings'); await click('performance'); await click('close');
    await p.waitForSelector('#performance-meter');
    await click('research');
    await p.waitForFunction(()=>!game.loop.running);
    await click('bay');
    await p.waitForFunction(()=>game.loop.running);
    await click('missions');
    await p.waitForFunction(()=>!game.loop.running);
    await click('deploy');
    await p.waitForFunction(()=>game.scene.keys.world?.sim?.player.length===3 && game.loop.running);
    const result=await p.evaluate(async()=>{
      game.loop.sleep();const w=game.scene.keys.world,s=w.sim, planner=w.planner;
      const reference = new planner.constructor();
      reference.failed=true;
      s.map.reveal=true; s.updateVision();
      const issue = target => { for(const u of s.player)s.orderAttack(u,target); };
      const freeze = plans => JSON.stringify(plans.map(({u,moves,...f})=>[u.id,[...moves],f]));
      let stale=0;
      issue(s.enemies[0]);
      planner.request(s,()=>stale++);
      issue(s.enemies[1]);
      planner.request(s,()=>stale++);
      issue(s.enemies[2]);
      const paths=s.player.map(u=>u.path);
      const answer=await new Promise(done=>planner.request(s,done));
      const synchronous=await new Promise(done=>reference.request(s,done));
      const same=freeze(answer)===freeze(synchronous);
      const restored=s.player.every((u,i)=>u.path===paths[i] && answer[i].u===u);
      const ms=[];
      for(let i=0;i<8;i++) {
        issue(s.enemies[i%s.enemies.length]);
        const t=performance.now();
        await new Promise(done=>{
          planner.request(s,done);
          ms.push(performance.now()-t);
        });
      }
      planner.request(s,()=>stale++);
      w.setPaused(false);
      await new Promise(done=>setTimeout(done,250));
      return {same,restored,stale,worker:!!planner.worker,ms};
    });
    assert.deepEqual([result.same,result.restored,result.stale,result.worker],[true,true,0,true]);
    console.log('PASS suspended overlays, wake, forecast parity, rapid retarget, cancellation. Dispatch ms', result.ms);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
