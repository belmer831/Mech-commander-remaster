// Serve dist on 4173. Exercise the Bay with touch input on the game canvas.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const input = await p.context().newCDPSession(p);
    const touch = (type, ...touchPoints) => input.send('Input.dispatchTouchEvent', { type, touchPoints });
    const rendered = () => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const camera = () => p.evaluate(() => {
      const h = window.game.scene.keys.hangar, c = h.cameras.main;
      return [c.scrollX, c.scrollY, h.page, !!h.refit, !!document.querySelector('dialog[open]')];
    });
    await p.goto(process.env.URL || 'http://127.0.0.1:4173/');
    await require('./training-progress.cjs').fullRoster(p);
    await p.reload();
    await p.waitForSelector('.s3-bay');
    await rendered();
    const start = await camera();
    // Interrupt a glide at an exact time. Device frame rate or a slow test
    // runner mustn't let the first move finish before the second touch.
    const trace=await p.evaluate(()=>{
      const h=game.scene.keys.hangar,c=h.cameras.main,nav=document.querySelector('.garage-tabs');
      const rigs=[h.hunter,h.kestrel,h.bastion],original=rigs.map(m=>m.hangar);
      let paints=0,movingPaints=0;
      for (const m of rigs) m.hangar=()=>{
        paints++;
        if (h.drag || h.pan?.isPlaying()) movingPaints++;
      };
      const touch=(event,x,t)=>h.input.emit(event,{x:x*c.zoom,y:240*c.zoom,isDown:event!=='pointerup',downTime:t,moveTime:t,upTime:t});
      const frame=dt=>{h.pan?.update(dt);h.update(h.time.now,dt);return c.scrollX};
      try {
        touch('pointerdown',350,0);
        touch('pointermove',230,120);
        const drag=frame(16);
        touch('pointerup',230,122);
        const first=frame(16);
        // Simulate a delayed paint without sleeping or altering the system clock.
        h.tweens.prevTime-=300;
        h.tweens.startTime-=300;
        h.tweens.tick();
        const mid=c.scrollX;
        const old=h.pan;
        touch('pointerdown',110,202);
        const stopped=!old.isPlaying() && frame(16)===mid;
        touch('pointermove',210,250);
        const reverse=frame(16);
        touch('pointerup',210,252);
        const steps=Array.from({length:20},()=>frame(16));
        return {drag,first,mid,stopped,reverse,steps,stable:nav.isConnected,lag:h.tweens.maxLag,
          page:h.page,paints,movingPaints,selected:document.querySelector('.s3-bay .identity b').textContent};
      } finally {rigs.forEach((m,i)=>m.hangar=original[i])}
    });
    assert.ok(Math.abs(trace.drag-120)<.01);
    assert.ok(trace.first>trace.drag && trace.first-trace.drag<32,'follow release velocity from the first frame');
    assert.ok(trace.mid>trace.first && trace.mid-trace.first<90,'a 300 ms stall must not skip the glide');
    assert.equal(trace.lag,500,'release the temporary lag limit after settling');
    assert.ok(trace.stopped,'a new touch owns the camera');
    assert.ok(Math.abs(trace.reverse-trace.mid+100)<.01);
    assert.ok(trace.steps.every((x,i)=>x>=0 && x<=(i?trace.steps[i-1]:trace.reverse)));
    assert.deepEqual([trace.steps.at(-1),trace.page,trace.selected,trace.stable],[0,0,'Warden',true]);
    assert.equal(trace.movingPaints,0,'no pose redraws while dragging or gliding');
    assert.ok(trace.paints>0,'idle animation resumed after arrival');
    assert.deepEqual(await camera(),start);
    for (const [dx,dy] of [[0,160],[0,-160],[75,150]]) {
      await touch('touchStart', { x:195, y:290 });
      await touch('touchMove', { x:195+dx, y:290+dy });
      assert.deepEqual(await camera(), start, 'vertical drag moved the Bay');
      await touch('touchEnd');
      assert.deepEqual(await camera(), start, 'drag release acted like a tap or swipe');
    }
    await p.mouse.move(195,290);
    await p.mouse.wheel(0,-240);
    await rendered();
    assert.deepEqual(await camera(), start, 'wheel moved the Bay');

    for (const [dx,page] of [[-130,1],[-130,2],[130,1],[130,0]]) {
      await touch('touchStart', { x:195, y:290 });
      await touch('touchMove', { x:195+dx, y:310 });
      assert.equal((await camera())[1], start[1], 'swipe changed the camera height');
      await touch('touchEnd');
      await p.waitForFunction(i => {
        const h = window.game.scene.keys.hangar;
        return h.page === i && Math.abs(h.cameras.main.scrollX - i * h.W) < 0.01;
      }, page);
      assert.equal(await p.locator('.s3-bay .identity b').textContent(),['Warden','Kestrel','Bastion'][page]);
    }
    for (const dx of [-24,120]) {
      await touch('touchStart',{x:195,y:290});
      await touch('touchMove',{x:195+dx,y:290});
      await touch('touchEnd');
      await p.waitForFunction(()=>game.scene.keys.hangar.cameras.main.scrollX===0);
    }
    assert.deepEqual(await camera(), start);
    await p.tap('.garage-tabs [data-a=research]');
    await touch('touchStart', { x:185, y:550 });
    await touch('touchMove', { x:185, y:390 });
    await touch('touchMove', { x:185, y:240 });
    await touch('touchEnd');
    await p.waitForFunction(() => document.querySelector('.s3-lab').scrollTop > 0);
    await p.tap('.garage-tabs [data-a=bay]');
    await rendered();
    assert.deepEqual(await camera(), start);
    await p.touchscreen.tap(195,290);
    await p.waitForSelector('.s3-refit');
    console.log('PASS fixed Bay height, both swipe directions across three mechs and independent Lab scrolling');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
