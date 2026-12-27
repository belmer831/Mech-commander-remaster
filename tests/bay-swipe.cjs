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
