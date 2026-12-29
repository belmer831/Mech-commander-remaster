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
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    const checkBar=async hidden=>{
      const state=await page.locator('.garage-bar').evaluate(bar=>{
        const {top,bottom}=bar.getBoundingClientRect();
        return {top,bottom,inert:bar.inert};
      });
      assert.equal(state.inert,hidden);
      assert.ok(Math.abs(hidden?state.bottom:state.top)<1,'resource bar rests at the screen edge');
    };
    // Sample the real animation at fixed fractions, independent of frame rate.
    // A replayed slide-in would jump past the destination and reverse direction.
    const moveDock=async (action,reverse=false)=>{
      const {start,steps,end,continuous}=await page.evaluate(({action,reverse})=>{
        const dock=()=>document.querySelector('#hud .dock');
        const top=()=>dock().getBoundingClientRect().top;
        const click=key=>dock().querySelector('[data-a="'+key+'"]').click();
        const motion=()=>dock().getAnimations()[0];
        if(reverse) {
          click('refit');
          motion().currentTime=motion().effect.getTiming().duration/2;
        }
        const start=top(),bar=document.querySelector('.garage-bar');
        const barEdge=bar.getBoundingClientRect().bottom;
        click(action);
        const continuous=bar.isConnected && getComputedStyle(bar).opacity==='1' &&
          Math.abs(bar.getBoundingClientRect().bottom-barEdge)<1;
        const slide=motion(),steps=[];
        for(let i=0;i<=10;i++){
          slide.currentTime=i*slide.effect.getTiming().duration/10;
          steps.push(top());
        }
        slide.finish();
        return {start,steps,end:top(),continuous};
      },{action,reverse});
      assert.ok(continuous,'keep the opaque resource bar in place until the camera moves');
      assert.ok(Math.abs(start-steps[0])<1,'start at the visible dock edge');
      assert.ok(Math.abs(end-steps.at(-1))<1,'no jump when the motion ends');
      const sign=Math.sign(end-start);
      assert.ok(sign && steps.every((v,i)=>!i || sign*(v-steps[i-1])>=-.1),'single direction');
      await settle();
      await checkBar(action==='refit');
    };
    // Kestrel is the sole starter, but occupies the middle physical pad.
    const starter=await camera();
    await moveDock('refit');
    await moveDock('back-bay');
    await moveDock('back-bay',true);
    assert.deepEqual(await camera(),starter);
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
    const arm=()=>page.evaluate(()=>__camp().roster[0].loadout[0]);
    await page.tap('[data-a=fit][data-v=lac]');
    assert.equal(await arm(),'lac');
    assert.equal(await page.locator('[data-a=equip]').count(),0);
    const notice=page.locator('.fit-confirmation');
    const stamp=page.locator('.mounts [data-weapon=lac] .fit-stamp');
    assert.equal(await stamp.count(),1,'stamp the newly fitted mount');
    await stamp.waitFor({state:'detached'});
    await page.tap('[data-a=fit][data-v=lac]');
    assert.equal(await stamp.count(),0,'an already installed weapon does not trigger installation again');
    assert.match(await notice.textContent(),/Light autocannon equipped.*Right arm/i);
    assert.equal(await page.locator('.s3-refit footer button').count(),2);
    await page.tap('[data-a=inspect-weapon][data-v=ac]');
    assert.equal(await arm(),'lac','inspecting another design leaves the installed weapon alone');
    await page.tap('dialog.s3 .primary');
    await page.waitForSelector('dialog.s3',{state:'detached'});
    await tap('remove');
    assert.equal(await arm(),null);
    assert.match(await notice.textContent(),/Weapon removed.*Right arm/i);
    assert.ok(await page.isDisabled('[data-a=remove]'));
    await page.tap('[data-a=fit][data-v=ac]');
    assert.match(await notice.textContent(),/^Autocannon equipped.*Right arm/i);
    await notice.waitFor({state:'detached'});
    assert.ok(await page.isVisible('.arsenal-title'));
    assert.equal(await arm(),'ac');
    assert.deepEqual(await camera(),focus);
    await tap('back-bay');
    await settle();
    assert.deepEqual(await camera(),bay);
    assert.equal(await page.evaluate(()=>__camp().roster[0].loadout[0]),'ac','refitted weapon persists in the Bay');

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
    assert.equal(await page.evaluate(()=>__camp().roster[2].loadout[0]),null,'scroll does not equip');
    await page.tap('button[data-a=fit][data-v=drum]');
    const offset=await weapons.evaluate(el=>el.scrollTop);
    assert.ok(offset>0);
    await page.tap('[data-a=inspect-weapon][data-v=drum]');
    assert.match(await page.innerText('dialog.s3 .primary'),/back to refit/i);
    await page.tap('dialog.s3 .primary');
    await page.waitForSelector('dialog.s3',{state:'detached'});
    assert.equal(await weapons.evaluate(el=>el.scrollTop),offset);
    assert.equal(await page.evaluate(()=>__camp().roster[2].loadout[0]),'drum');
    await page.emulateMedia({reducedMotion:'reduce'});
    for(const [width,height] of [[320,568],[844,390],[390,844]]) {
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>Math.abs(document.querySelector('#hud').getBoundingClientRect().width-innerWidth)<2);
      assert.ok(await bounds(),width+' × '+height);
      await checkBar(true);
      assert.equal(await page.getAttribute('[data-a=fit][data-v=drum]','aria-pressed'),'true');
    }
    await tap('back-bay');
    assert.equal(await nav.count(),1);
    assert.ok(await page.evaluate(()=>!document.querySelector('.dock').getAnimations({subtree:true}).length));
    await checkBar(false);
    assert.equal((await camera())[3],2);
    await tap('refit');
    assert.ok(await page.evaluate(()=>{const h=game.scene.keys.hangar;return !h.tweens.isTweening(h.cameras.main)}));
    await tap('remove');
    await tap('back-bay');
    await tap('empty-slot');
    assert.equal(await nav.count(),0);
    assert.equal(await page.locator('[data-a=remove]').isDisabled(),true);
    assert.deepEqual(errors,[]);
    console.log('PASS Refit navigation, framing, native swipe, instant swap, confirmation, unequip, details, rotation and reduced motion');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
