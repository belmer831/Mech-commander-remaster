// Serve a production build on port 4173 and run node tests/plan-duration.cjs.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto((process.env.URL || 'http://localhost:4173/')+'?training=first-contact');
    await page.waitForFunction(() => window.game?.scene.keys.world?.coach?.title === 'Meet the Scout');
    // Start Kestrel in the open lane facing the First Contact gun turret.
    const visible = await page.evaluate(() => {
      const w = game.scene.keys.world, s = w.sim, k = s.player[0], gun = s.enemies[0];
      const x = Math.floor(gun.x)-8+.5, y = Math.floor(gun.y)+2.5;
      Object.assign(k,{x,y,px:x,py:y,face:0,pface:0,torso:0,ptorso:0});
      s.setHoldFire(k,true);
      s.updateVision();
      s.orderMove(k,x+7,y);
      return s.playerSees.has(gun);
    });
    assert(visible,'The turret must be visible to trigger a combat forecast');
    await page.waitForFunction(() => {
      const w = game.scene.keys.world;
      return w.outlook && w.fcSpan && document.querySelector('#combat .preview span')?.textContent.includes(' / ');
    });
    const preview = await page.evaluate(() => {
      const w = game.scene.keys.world;
      return {route:w.fc[0]?.end,span:w.fcSpan,contact:w.outlook.end,
        label:document.querySelector('#combat .preview span').textContent};
    });
    console.log('First Contact',preview);
    assert.equal(preview.route.toFixed(1),'2.6');
    assert.equal(preview.span,preview.route);
    assert.equal(preview.contact,preview.route);
    assert.match(preview.label,/\/ 2\.6 s$/);
    await page.waitForFunction(() => document.querySelector('#combat').classList.contains('rewinding'));
    await page.waitForFunction(() => game.scene.keys.world.fcClock < .4);
    console.log('PASS First Contact rewinds automatically after the last order');

    // Extend the same route well past the combat lookahead, then shorten it
    // while held at a time that no longer exists in the edited plan.
    await page.evaluate(() => {
      const s = game.scene.keys.world.sim, k = s.player[0];
      for (const dx of [0,7,0,7]) s.plan(k,{k:'move',x:k.x+dx,y:k.y});
    });
    await page.waitForFunction(() => game.scene.keys.world.fc[0]?.end > 10);
    const long = await page.evaluate(() => {
      const w = game.scene.keys.world, k = w.sim.player[0];
      const result = {span:w.fcSpan,route:w.fc[0].end,contact:w.outlook.end};
      w.fcHold = true;
      w.fcClock = 9;
      w.sim.orderMove(k,k.x+2,k.y);
      return result;
    });
    assert.equal(long.span,long.route);
    assert(long.contact<=10);
    await page.waitForFunction(() => {
      const w = game.scene.keys.world;
      return w.outlook && w.fcSpan>0 && w.fcSpan<1 && w.fcHold && w.fcClock===w.fcSpan;
    });
    await page.evaluate(() => {
      const s = game.scene.keys.world.sim;
      s.orderStop(s.player[0]);
    });
    await page.waitForFunction(() => {
      const w = game.scene.keys.world;
      return w.outlook && w.fcSpan===0 && w.fcClock===0 && !w.fcHold &&
        document.querySelector('#combat [data-cmd=play]').hidden;
    });
    console.log('PASS Long route, scrubbed edit and Stop with a visible turret',long);

    // Closing the patrol adds a real return leg. Only one lap belongs in Plan.
    await page.evaluate(() => {
      const s = game.scene.keys.world.sim, k = s.player[0];
      s.orderMove(k,k.x+3,k.y);
      s.loopFrom(k,0);
    });
    await page.waitForFunction(() => {
      const w = game.scene.keys.world;
      return w.outlook && w.fcSpan && w.fc[0]?.u.loop;
    });
    const patrol = await page.evaluate(() => {
      const w = game.scene.keys.world, f = w.fc[0], last = f.segs.at(-1);
      return {lap:f.end,span:w.fcSpan,
        distance:f.segs.reduce((d,s)=>d+Math.hypot(s.bx-s.ax,s.by-s.ay),0),
        home:Math.hypot(last.bx-f.u.x,last.by-f.u.y)};
    });
    console.log('First Contact patrol',patrol);
    assert(Math.abs(patrol.distance-6)<1e-6 && patrol.home<1e-6);
    assert(patrol.lap<10);
    assert.equal(patrol.span,patrol.lap);
    await page.waitForFunction(() => document.querySelector('#combat').classList.contains('rewinding'));
    assert.deepEqual(errors,[]);
    console.log('PASS One patrol lap, including return, before rewind');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
