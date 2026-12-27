// Serve the production build on 4173 and run node tests/refit.cjs with Playwright.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(process.env.URL||'http://127.0.0.1:4173/');
    const tap=a=>page.tap('button[data-a="'+a+'"]');
    const nav=page.locator('.garage-tabs');
    const settle=()=>page.waitForFunction(()=>{
      const h=window.game.scene.keys.hangar;
      return !h.tweens.isTweening(h.cameras.main);
    });
    const camera=()=>page.evaluate(()=>{
      const h=window.game.scene.keys.hangar,c=h.cameras.main;
      return [c.scrollX,c.scrollY,c.zoom,h.page];
    });
    const bounds=()=>page.evaluate(()=>{
      const tray=document.querySelector('.s3-refit'),footer=tray.querySelector('footer');
      const f=footer.getBoundingClientRect(),r=tray.querySelector('[data-a=back-bay]').getBoundingClientRect();
      return tray.scrollWidth<=tray.clientWidth+1 && f.bottom<=innerHeight+1 && r.right<=innerWidth+1 &&
        r.left>innerWidth/2 && r.bottom>innerHeight-65;
    });
    await page.waitForSelector('.s3-bay');
    // Kestrel is the sole starter, but occupies the middle physical pad.
    const starter=await camera();
    await tap('refit');
    await settle();
    assert.ok(await page.evaluate(()=>{
      const h=game.scene.keys.hangar,c=h.cameras.main;
      return h.refit.i===0 && Math.abs(c.scrollX+c.width/(2*c.zoom)-h.bayX[1])<2;
    }),'keep the starter on the middle pad');
    await tap('back-bay');
    await settle();
    assert.deepEqual(await camera(),starter);
    await require('./training-progress.cjs').fullRoster(page);
    await page.reload();
    await page.waitForSelector('.s3-bay');
    await tap('open');
    assert.equal(await nav.count(),0);
    await tap('close');
    assert.equal(await nav.count(),1);
    const bay=await camera();
    await tap('refit');
    await settle();
    const focus=await camera();
    assert.ok(focus[2]>bay[2] && focus[1]>bay[1],'moves closer and up');
    assert.equal(await nav.count(),0);
    assert.ok(await bounds());
    assert.ok(await page.isHidden('.scroll-cue'),'no prompt on a short list');
    await tap('try-on');
    assert.ok(await page.isVisible('[data-a=equip]'));
    assert.deepEqual(await camera(),focus);
    await tap('back-bay');
    await settle();
    assert.deepEqual(await camera(),bay);
    assert.equal(await page.evaluate(()=>__camp().roster[0].loadout[0]),'ac','preview is local');

    // Use all four real ballistic designs. Swipe directly over the weapon buttons.
    await page.evaluate(()=>__camp().researched=['hac','drum']);
    await page.tap('button[data-a=page][data-v="2"]');
    await settle();
    await tap('refit');
    await settle();
    await page.waitForSelector('.scroll-cue');
    const weapons=page.locator('.weapons'),box=await weapons.boundingBox();
    const cdp=await page.context().newCDPSession(page);
    const touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,
      touchPoints:type==='touchEnd'?[]:[{x:box.x+box.width/2,y:box.y+y}]});
    const before=await camera();
    await touch('touchStart',box.height-10);
    for(let n=1;n<=6;n++)await touch('touchMove',box.height-10-n*(box.height-20)/6);
    await touch('touchEnd');
    await page.waitForFunction(()=>document.querySelector('.weapons').scrollTop>20);
    assert.deepEqual(await camera(),before,'scroll cannot drag the pad');
    assert.ok(await bounds());
    await page.tap('button[data-a=try-on][data-v=drum]');
    const offset=await weapons.evaluate(el=>el.scrollTop);
    assert.ok(offset>0);
    await tap('inspect-slot');
    assert.match(await page.innerText('dialog.s3 .primary'),/back to refit/i);
    await page.tap('dialog.s3 .primary');
    await page.waitForSelector('dialog.s3',{state:'detached'});
    assert.equal(await weapons.evaluate(el=>el.scrollTop),offset);
    await tap('equip');
    assert.equal(await page.evaluate(()=>__camp().roster[2].loadout[0]),'drum');
    await page.emulateMedia({reducedMotion:'reduce'});
    for(const [width,height] of [[320,568],[844,390],[390,844]]) {
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>Math.abs(document.querySelector('#hud').getBoundingClientRect().width-innerWidth)<2);
      assert.ok(await bounds(),width+' × '+height);
      assert.equal(await page.getAttribute('[data-v=drum]','aria-pressed'),'true');
    }
    await tap('back-bay');
    assert.equal(await nav.count(),1);
    assert.equal((await camera())[3],2);
    await tap('refit');
    assert.ok(await page.evaluate(()=>{const h=game.scene.keys.hangar;return !h.tweens.isTweening(h.cameras.main)}));
    await tap('remove');
    await tap('back-bay');
    await tap('empty-slot');
    assert.equal(await nav.count(),0);
    assert.equal(await page.locator('.fit-action').isDisabled(),true);
    assert.deepEqual(errors,[]);
    console.log('PASS Refit navigation, framing, native swipe, preview, details, equip, rotation and reduced motion');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
