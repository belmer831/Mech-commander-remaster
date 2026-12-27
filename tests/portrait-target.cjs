// Serve the built game on localhost:4173. Exercise the real canvas and touch controls.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:2,hasTouch:true,isMobile:true});
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    const tap = id=>page.tap('[data-cmd="'+id+'"]');
    const armed = async on=>page.waitForSelector('[data-cmd=fire][aria-pressed="'+on+'"]');
    await page.goto('http://localhost:4173/');
    await require('./training-progress.cjs')(page);
    await page.tap('[data-a=missions]'); await page.tap('[data-a=deploy]');
    await page.waitForSelector('#combat.plan .track');
    await tap('card0');
    await tap('fire'); await armed(true);
    await tap('fire'); await armed(false);
    await tap('fire'); await tap('cancelFire'); await armed(false);
    await tap('fire'); await tap('card1'); await armed(false);
    await tap('fire'); await tap('mode'); await armed(false);
    await tap('fire'); await armed(true);
    await tap('mode'); await armed(false);
    // Center a standing building under an unambiguous map tap.
    const index = await page.evaluate(()=>{
      const w=game.scene.getScene('world'), cam=w.cameras.main;
      for(const [i,b] of w.blds.entries()) {
        cam.centerOn(b.x,(b.top+b.base)/2);
        if(w.buildingAtScreen(cam.width/2,cam.height/2)===b && !w.unitAt(cam.width/2,cam.height/2)) return i;
      }
    });
    assert(Number.isInteger(index));
    const orders=()=>page.evaluate(()=> {
      const w=game.scene.getScene('world');
      return w.sim.player.map(u=>u.fire ? w.sim.map.buildings.indexOf(u.fire.b) : null);
    });
    await page.touchscreen.tap(196,426);
    assert.deepEqual(await orders(),[null,null,null]);
    await tap('fire'); await armed(true);
    await page.touchscreen.tap(196,426); await armed(false);
    assert.deepEqual(await orders(),[null,index,null]);
    await tap('stop');
    await tap('allbtn');await tap('fire');
    await page.touchscreen.tap(196,426);await armed(false);
    assert.deepEqual(await orders(),[index,index,index]);
    await tap('stop');
    await page.touchscreen.tap(196,426);
    assert.deepEqual(await orders(),[null,null,null]);
    assert.deepEqual(errors,[]);
    console.log('PASS  Explicit targeting, cancellation, selection, one order, squad and ordinary taps');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
