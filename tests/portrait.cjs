// With the built game at localhost:4173, run node tests/portrait.cjs.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2, hasTouch:true, isMobile:true });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.setDefaultTimeout(7000);
    const cmd = id => page.tap(`#combat [data-cmd="${id}"]`);
    const menu = id => page.tap(`[data-a="${id}"]`);
    const shot = async id => {
      await page.waitForTimeout(170);
      await page.screenshot({ path:`/tmp/portrait-${id}.png`,scale:'css' });
    };
    const drag = async (selector,x,y) => {
      const r = await page.locator(selector).boundingBox();
      const input = await page.context().newCDPSession(page);
      const send = (type,points) => input.send('Input.dispatchTouchEvent',{type,touchPoints:points});
      await send('touchStart',[{x:r.x+8,y:r.y+r.height/2}]);
      await send('touchMove',[{x,y}]);
      await send('touchEnd',[]);
      await input.detach();
      await page.waitForTimeout(170);
    };
    const finish = async () => {
      // Drive settlement through the real scene. Skip the animation already covered by death-sequence.
      await page.evaluate(()=>{
        const w=window.game.scene.getScene('world'), s=w.sim;
        s.dealt=320; s.taken=80; s.salvage=42;
        s.rearDealt=128; s.shots.player=24; s.hits.player=18; s.shots.enemy=16; s.hits.enemy=6;
        for(const o of s.objectives) if(!o.optional) o.done=true;
        s.time=84; s.finish('win'); s.outro=0; w.setPaused(false);
      });
      await page.waitForSelector('#sbx .hero');
    };
    await page.goto('http://localhost:4173/');
    await page.waitForSelector('[data-a=deploy]');
    assert.equal(await page.locator('#rot').count(),0);
    await shot('hangar');
    await menu('page'); await menu('open'); await shot('refit');
    await page.tap('button[data-a=close]'); await menu('research'); await shot('research'); await page.tap('button[data-a=close]');
    await menu('deploy'); await page.waitForSelector('#combat.plan .track');
    assert.equal(await page.locator('.track').count(),3);
    await cmd('goals');
    assert.equal(await page.locator('[data-cmd^="goal-"]').count(),4);
    await shot('goals'); await cmd('close');
    await cmd('card1');
    await page.touchscreen.tap(240,363);
    await page.waitForFunction(()=>window.game.scene.getScene('world').fcSpan>0);
    await page.evaluate(()=>window.game.scene.getScene('ui').hintT=0);
    await drag('#combat article:nth-child(2) .track',254,355);
    assert(await page.evaluate(()=> {
      const w=window.game.scene.getScene('world');
      return w.paused && !w.sim.time && w.fcHold && w.fcClock>0 && w.fcClock < w.fcSpan && w.fc[0].u===w.sim.player[1];
    }));
    // A stationary unit shares the timeline cursor, but has no elapsed movement.
    const lanes = await page.locator('.track span').evaluateAll(els =>
      els.map(el => parseFloat(getComputedStyle(el,'::after').width)));
    assert(lanes[0]===0 && lanes[1]>0 && lanes[2]===0);
    assert.equal(await page.locator('[data-cmd=card1]').getAttribute('aria-pressed'),'true');
    await cmd('sys');
    await page.waitForSelector('.shade.bottom section');
    assert(await page.locator('.track').nth(1).evaluate(el => {
      const r = el.getBoundingClientRect();
      return !!document.elementFromPoint(r.x + r.width/2,r.y + r.height/2)?.closest('.shade');
    }), 'the systems sheet must cover the playhead');
    await cmd('close');
    await shot('plan');
    await cmd('stop');
    assert.equal(await page.evaluate(()=>window.game.scene.getScene('world').sim.player[1].order),'idle');
    await cmd('pause');
    assert(await page.evaluate(()=>window.game.scene.getScene('world').sim.player[1].held));
    await cmd('pause');
    await cmd('beh'); await page.tap('#beh [data-v="Sniper"]'); await page.tap('#beh [data-a=cov][data-v="0"]');
    await page.waitForSelector('#beh .tab.on small'); await shot('behavior');
    await page.tap('#beh button.done');
    assert(await page.evaluate(()=>window.__camp().roster[1].beh.cover===false && window.game.scene.getScene('world').paused));
    await drag('[data-cmd=ping]',195,760);
    assert.equal(await page.evaluate(()=>window.game.scene.getScene('world').sim.ping.left),2);
    await drag('[data-cmd=ping]',180,330);
    assert.equal(await page.evaluate(()=>window.game.scene.getScene('world').sim.ping.left),1);
    await drag('[data-cmd=ab1]',211,393);
    assert(await page.evaluate(()=>!!window.game.scene.getScene('world').sim.player[1].jump));
    await cmd('allbtn'); await cmd('ab2');
    assert(await page.evaluate(()=>window.game.scene.getScene('world').sim.player[2].over>0));
    await page.evaluate(()=>{
      const s=window.game.scene.getScene('world').sim;
      s.damage(s.player[0],s.player[0].parts.la.hp,'la');
      s.damage(s.player[2],s.player[2].parts.t.hp,'t');
    });
    await cmd('mode'); await page.waitForSelector('#combat .off');
    assert.equal(await page.locator('#combat .track').count(),0);
    assert.equal(await page.locator('#combat article:first-child path[fill="#75878d"]').count(),1);
    assert.equal(await page.locator('#combat article:last-child path[fill="#75878d"]').count(),5);
    await page.waitForTimeout(1900); await shot('execute');
    await cmd('mode'); await cmd('card0'); await cmd('sys'); await shot('systems'); await cmd('close');
    await finish(); await shot('mission');
    assert.deepEqual(await page.evaluate(()=>[window.__camp().credits,window.__camp().salvage,window.__camp().missions]),[1500,42,1]);
    await menu('leave'); await page.waitForSelector('#hud');
    assert.equal(await page.locator('#combat').count(),0);
    await menu('repair');
    await page.waitForFunction(()=>window.__camp().roster[0].armor.la>0);
    await menu('sandbox'); await page.waitForSelector('#combat.plan'); await finish(); await shot('sandbox');
    await menu('again'); await page.waitForSelector('#combat.plan');
    await cmd('menu'); await cmd('fps'); await page.waitForSelector('#combat .readout');
    await cmd('menu'); await cmd('fps');
    await cmd('menu'); await cmd('retreat'); await menu('training'); await menu('tut4'); await menu('go');
    await page.waitForSelector('#combat.plan');
    assert.equal(await page.locator('#combat .track').count(),2);
    await shot('two');
    const before = await page.evaluate(()=>JSON.stringify(window.__camp().roster));
    await cmd('beh'); await page.tap('#beh [data-v="Guard"]'); await page.tap('#beh button.done');
    assert.equal(await page.evaluate(()=>JSON.stringify(window.__camp().roster)),before);
    await finish(); await shot('training');
    await menu('next'); await menu('go'); await page.waitForSelector('#combat.plan');
    assert.equal(await page.evaluate(()=>window.game.scene.getScene('world').mission),'tut5');
    await cmd('menu'); await cmd('retreat'); await menu('training'); await menu('tut2'); await menu('go');
    await page.waitForSelector('#combat.plan');
    assert.equal(await page.locator('#combat .track').count(),1);
    assert(await page.locator('[data-cmd=ping]').isHidden());
    assert.equal(await page.evaluate(()=>window.__camp().missions),1);
    await page.setViewportSize({width:844,height:390});
    await page.waitForSelector('#combat',{state:'detached'});
    await page.setViewportSize({width:320,height:568});
    await page.waitForSelector('#combat.plan');
    await shot('small');
    await cmd('menu'); await cmd('attackmove');
    assert.equal(await page.evaluate(()=>window.game.scene.getScene('ui').mode),'attackmove');
    await cmd('fire');
    assert.equal(await page.evaluate(()=>window.game.scene.getScene('ui').mode),'fire');
    await cmd('menu'); await cmd('restart'); await menu('go');
    await page.waitForSelector('#combat.plan .track');
    assert.equal(await page.evaluate(()=>localStorage.mc_errors),undefined);
    assert.deepEqual(errors,[]);
    console.log('PASS  Portrait orders, gestures, component damage, HUD, campaign, sandbox, training and rotation');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
