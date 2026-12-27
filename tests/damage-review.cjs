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
      assert.equal(await panel.locator('.heading strong').innerText(),'Kestrel');
      assert.equal(await panel.locator('thead,p').count(),0);
      const checkLink=async (id,mode)=>{
        const geometry=await page.evaluate(id=>{
          const box=q=>document.querySelector(q).getBoundingClientRect();
          const panel=box('.shade.damage section'), dot=box('.card-link circle');
          const card=box('[data-cmd='+id+']'), tray=box('footer'), status=box('.battle-status');
          const x=dot.left+dot.width/2, y=dot.top+dot.height/2;
          return {anchored:x>=card.left-5 && x<=card.right && y>=card.top-5 && y<=card.bottom,
            above:panel.bottom<=status.top && tray.top-panel.bottom<60,inside:panel.left>=0 && panel.right<=innerWidth};
        },id);
        if(process.env.SHOTS) await page.screenshot({path:'/tmp/tether-'+width+'-'+mode+'-'+id+'.png'});
        assert.deepEqual(geometry,{anchored:true,above:true,inside:true});
      };
      await checkLink('card0','plan');
      assert.equal(await panel.locator('tbody td').count(),5);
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
      await checkLink('card1','plan');
      await page.evaluate(()=>{
        const w=window.game.scene.getScene('world'), b=w.sim.player[1];
        b.guard=0; w.sim.damage(b,b.parts.ll.hp,'ll');
      });
      await panel.locator('tbody tr').nth(3).getByText('0%',{exact:true}).waitFor();
      assert.deepEqual(await panel.locator('tbody tr').nth(3).locator('td').allTextContents(),['0%']);
      await tap('close');
      await tap('mode');
      await page.waitForFunction(()=>!window.game.scene.getScene('world').paused);
      await tap('card1');
      await panel.waitFor();
      await page.waitForFunction(t=>window.game.scene.getScene('world').sim.time>t,before[0]+.1);
      assert.equal((await read())[1],false);
      await checkLink('card1','execute');
      await tap('card0');
      await tap('card0');
      await panel.waitFor();
      await checkLink('card0','execute');
      console.log('PASS',width,'selected card, failure, live simulation');
      await page.close();
    }
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
