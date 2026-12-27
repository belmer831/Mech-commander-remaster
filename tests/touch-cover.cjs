// Run against a review build to exercise real mouse and touch input at the barricade.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors = [];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto((process.env.URL || 'http://localhost:4173/')+'?training=first-contact&review=cover');
    await p.waitForFunction(()=>{
      const w=window.game?.scene?.getScene('world');
      return w?.coach?.coverCue==='arc' && !w.tst.look && !w.cameras.main.panEffect.isRunning;
    });
    const [a,b] = await p.evaluate(()=>{
      const w=window.w=window.game.scene.getScene('world'), k=w.sim.player[0];
      const o=w.toWorldPx(0,0), cam=w.cameras.main;
      const scale=cam.zoom*document.querySelector('canvas').getBoundingClientRect().width/cam.width;
      const at=(x,y)=>({x:Math.round(((x-y)*32+1856-o.x)*scale),y:Math.round(((x+y)*16+160-o.y)*scale)});
      w.speed=0; // Stop simulation drift while testing input in Execute.
      const draw=w.coverGuide.draw, render=w.drawCoverPreviews;
      w.drawCoverPreviews=function(...args) { window.rings=[]; return render.apply(this,args); };
      w.coverGuide.draw=function(...args) {
        const visible=draw.apply(this,args);
        if (visible && args[2]===k) window.rings.push([Math.floor(args[3].x),Math.floor(args[3].y),
          !args[7]?'live':args[0]===w.top?'touch':'preview']);
        return visible;
      };
      return [at(25.5,19.5),at(25.5,18.5)];
    });
    const see=(type,row=19)=>p.waitForFunction(({type,row})=>window.rings?.some(([x,y,t])=>
      x===(type==='live'?23:25)&&y===row&&t===type),{type,row},{timeout:5000});
    const client=await p.context().newCDPSession(p);
    const touch=(type,...touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
    for(const paused of [true,false]) {
      await p.evaluate(paused=>{w.stopSelected(); w.setPaused(paused);},paused);
      await p.mouse.move(a.x,a.y);
      await see('preview');
      await see('live');
      await touch('touchStart',a);
      await see('touch');
      await touch('touchMove',b);
      await see('touch',18);
      await see('preview',18);
      if(process.env.SHOTS) await p.screenshot({path:'/tmp/cover-touch-'+paused+'.png'});
      assert.equal(await p.evaluate(()=>w.sim.player[0].path.length),0);
      await touch('touchEnd');
      await p.waitForFunction(()=>w.g==='none' && w.sim.player[0].path.length>0);
      assert.deepEqual(await p.evaluate(()=>[w.paused,Math.floor(w.sim.player[0].dest.y)]),[paused,18]);
      await see('preview',18);
      await see('live');
      await p.evaluate(()=>w.stopSelected());
      await touch('touchStart',a);
      await see('touch');
      await touch('touchCancel');
      await p.waitForFunction(()=>w.g==='none');
      assert.equal(await p.evaluate(()=>w.sim.player[0].path.length),0);
      await p.touchscreen.tap(a.x,a.y);
      await see('preview');
      if(paused) {
        await p.evaluate(()=>w.togglePause());
        await see('preview');
      }
      assert.equal(await p.evaluate(()=>w.sim.player[0].dest?.x>25),true);
      console.log('PASS',paused?'Plan':'Execute','hover, hold, drag, release, cancel and tap');
    }
    await p.evaluate(()=>w.stopSelected());
    await touch('touchStart',a);
    await touch('touchMove',{x:a.x-50,y:a.y});
    await p.waitForFunction(()=>w.g==='pan');
    await touch('touchEnd');
    assert.deepEqual(await p.evaluate(()=>[w.sim.player[0].path.length,localStorage.getItem('mc_errors')]),[0,null]);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
