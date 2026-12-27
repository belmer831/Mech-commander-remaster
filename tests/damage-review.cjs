// Exercise the selected-card composition against a review build.
const {chromium}=require('playwright'), assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch();
  try {
    for(const width of [390,320]){
      const page=await browser.newPage({viewport:{width,height:width===390?844:568},isMobile:true,hasTouch:true});
      page.setDefaultTimeout(6000);
      page.on('pageerror',e=>console.error(e));
      await page.goto((process.env.URL||'http://localhost:4173/')+'?training=first-contact&review=damage');
      const panel=page.locator('.shade.damage:not([hidden])');
      await panel.waitFor();
      await page.waitForTimeout(1100);
      if(process.env.SHOTS) await page.screenshot({path:'/tmp/damage-'+width+'.png'});
      const tap=id=>page.tap('[data-cmd='+id+']');
      const read=()=>page.evaluate(()=>{
        const w=window.game.scene.getScene('world');
        return [w.sim.time,w.paused,w.sim.player[0].order];
      });
      const before=await read();
      assert.equal(await panel.locator('tbody tr').count(),5);
      assert.match(await panel.innerText(),/0% armor/);
      const fits=await panel.locator('section').evaluate(el=>el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight);
      assert.ok(fits);
      await tap('card0');
      await panel.waitFor({state:'hidden'});
      await tap('card0');
      await panel.waitFor();
      assert.deepEqual(await read(),before);
      await tap('close');
      await panel.waitFor({state:'hidden'});
      await tap('card1');
      assert.ok(await panel.isHidden());
      await tap('card1');
      await panel.waitFor();
      assert.match(await panel.innerText(),/Bastion/);
      await page.evaluate(()=>{
        const w=window.game.scene.getScene('world'), b=w.sim.player[1];
        b.guard=0; w.sim.damage(b,b.parts.ll.hp,'ll');
      });
      await panel.getByText(/Speed 68%/).waitFor();
      assert.deepEqual(await panel.locator('tbody tr').nth(3).locator('td').allTextContents(),['100%','0%']);
      await tap('close');
      await tap('mode');
      await page.waitForFunction(()=>!window.game.scene.getScene('world').paused);
      await tap('card1');
      await panel.waitFor();
      await page.waitForFunction(t=>window.game.scene.getScene('world').sim.time>t,before[0]+.1);
      assert.equal((await read())[1],false);
      console.log('PASS',width,'selected card, failure, live simulation');
      await page.close();
    }
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
