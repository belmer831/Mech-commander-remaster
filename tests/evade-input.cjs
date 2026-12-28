// Run against the production game served on 4173 or set URL to a local build.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME});
  try {
    const p=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto((process.env.URL || 'http://localhost:4173/')+'?training=first-contact');
    await p.waitForSelector('#combat .coach:not([hidden])');
    await p.evaluate(()=>{const w=window.game.scene.keys.world;w.selectSquad([w.sim.player[0]])});
    const jets=p.locator('#combat [data-cmd=ab0]');
    await jets.waitFor({state:'visible'});
    const read=()=>p.evaluate(()=>{
      const w=window.game.scene.keys.world, k=w.sim.player[0];
      return [!!k.evadeArmed,w.ui.mode,k.abT,!!k.jump];
    });
    const cdp=await p.context().newCDPSession(p);
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const box=await jets.boundingBox();
    const point={x:box.x+box.width/2,y:box.y+box.height/2};
    await touch('touchStart',point);
    await touch('touchCancel');
    await p.waitForTimeout(500);
    assert.deepEqual(await read(),[false,'move',0,false]);
    await touch('touchStart',point);
    await p.waitForSelector('.jet-key.evading');
    await touch('touchEnd');
    assert.deepEqual(await read(),[true,'move',0,false]);
    assert.equal(await jets.locator('.jet-loop rect:visible').count(),2);
    await jets.tap();
    assert.deepEqual(await read(),[true,'ability',0,false]);
    await touch('touchStart',point);
    await p.waitForSelector('.jet-key:not(.evading)');
    await touch('touchEnd');
    assert.deepEqual(await read(),[false,'move',0,false]);
    console.log('PASS First Contact touch cancel, arm, both lights, tap to aim, disarm');

    // Exercise the canvas controls used outside the two guided missions.
    await p.setViewportSize({width:932,height:430});
    await p.waitForFunction(()=>window.game.scene.keys.ui.W>window.game.scene.keys.ui.H);
    await p.evaluate(()=>{
      const w=window.game.scene.keys.world;
      w.tut=null; w.coach=null; w.mission='sandbox'; w.ui.layout();
    });
    await p.waitForFunction(()=>{const ui=window.game.scene.keys.ui;return !ui.portrait && ui.btn('ab0').w>0});
    const {x,y}=await p.evaluate(()=>{
      const ui=window.game.scene.keys.ui,bt=ui.btn('ab0'),r=window.game.canvas.getBoundingClientRect();
      return {x:r.left+(bt.x+bt.w/2)*r.width/ui.W,y:r.top+(bt.y+bt.h/2)*r.height/ui.H};
    });
    await p.mouse.move(x,y);
    await p.mouse.down();
    await p.waitForFunction(()=>window.game.scene.keys.world.sim.player[0].evadeArmed,null,{timeout:5000});
    await p.mouse.up();
    assert.deepEqual(await read(),[true,'move',0,false]);
    await p.mouse.click(x,y);
    assert.deepEqual(await read(),[true,'ability',0,false]);
    assert.deepEqual(errors,[]);
    assert.equal(await p.evaluate(()=>localStorage.getItem('mc_errors')),null);
    console.log('PASS Landscape hold and manual tap');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
