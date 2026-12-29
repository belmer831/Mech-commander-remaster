// Build, serve dist on :4173 and run node tests/route-indicators.cjs.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://localhost:4173/');
    await require('./training-progress.cjs')(page);
    await page.tap('[data-a=missions]'); await page.tap('[data-a=sandbox]');
    await page.waitForSelector('#combat.plan .track');
    await page.evaluate(() => {
      const w = window.W = game.scene.getScene('world'), s = window.S = w.sim;
      const u = window.U = s.player[0], enemy = window.E = s.enemies[0];
      window.place = (a, x, y) => { a.x = a.px = x; a.y = a.py = y; };
      s.map.reveal = true;
      // The current sandbox has a building on the old loop origin. Isolate
      // the route on open ground, then introduce the test wall explicitly.
      s.map.blocked.fill(0); s.map.height.fill(0);
      for (const mate of s.player.slice(1)) place(mate, 42.5, 38.5);
      place(enemy, 41.5, 40.5);
      place(u, 13.5, 25.5);
      s.updateVision(); s.known.clear();
      w.selected = [u]; w.setZoom(1);
      w.cameras.main.centerOn(1472, 975);
      s.orderMove(u, 19.5, 25.5);
      s.appendMove(u, 19.5, 31.5);
      s.appendMove(u, 13.5, 31.5);
      w.planned.add(u);
      window.labels = () => w.fcTxt.filter(t => t.visible).map(t => t.text).join(' ');
      window.plan = () => w.fc.find(f => f.u === u);
    });
    const waitLabel = text => page.waitForFunction(t => labels().includes(t), text, { timeout: 8000 });
    await page.waitForFunction(() => !!plan());
    assert.equal(await page.evaluate(() => labels()), 'WRD');
    await page.evaluate(() => { W.fcHold = true; });
    await waitLabel('STOP');
    assert.equal(await page.evaluate(() => plan().marks.filter(m => m.k === 'way').length), 2);

    await page.evaluate(() => S.loopHere(U));
    await waitLabel('PATROL');
    // The worker can finish the waypoints after the label is drawn.
    await page.waitForFunction(() => S.dist(plan().marks.at(-1), U) < .01);
    assert.ok(await page.evaluate(() => !labels().includes('STOP') && S.dist(plan().marks.at(-1), U) < .01));
    await page.evaluate(() => S.loopFrom(U, 0));
    await page.waitForFunction(() => S.dist(plan().marks.at(-1), U.wps[0]) < .01);
    await page.evaluate(() => S.loopFrom(U, 1));
    await waitLabel('PATROL');
    await page.waitForFunction(() => S.dist(plan().marks.at(-1), U.wps[1]) < .01);
    assert.ok(await page.evaluate(() => S.dist(plan().marks.at(-1), U.wps[1]) < .01));

    // A wall through the return leg should cause the same detour as the next real lap.
    assert.ok(await page.evaluate(() => {
      S.orderMove(U, 19.5, 25.5); S.appendMove(U, 19.5, 31.5); S.loopHere(U);
      S.map.blocked[28 * S.map.w + 16] = 1;
      const original = JSON.stringify(U.path), back = W.routes.returnLeg(U);
      const next = { ...U, ...U.dest, path: [] };
      S.lap(next);
      S.map.blocked[28 * S.map.w + 16] = 0;
      return back.length > 2 && JSON.stringify(U.path) === original &&
        back.slice(1).every((p, i) => S.dist(p, next.path[i]) < .01);
    }));

    await page.evaluate(() => {
      place(U, 18.5, 23.5); place(E, 29.5, 33.5); S.updateVision();
      S.known.set(E.id, { u: E, x: E.x, y: E.y, t: S.time });
      W.cameras.main.centerOn(1712, 1095);
      S.orderMove(U, 26.5, 29.5);
      window.contact = () => plan().marks.find(m => m.k === 'engage');
    });
    await waitLabel('IN RANGE');
    assert.ok(await page.evaluate(() => labels().includes('STOP') && !labels().includes('PATROL') &&
      contact().t < plan().end && Math.abs(S.dist(contact(), E) - 9) < .02));
    await page.evaluate(() => { for (const w of U.weapons) if (w.kind === 'missile') w.off = true; });
    await page.waitForFunction(() => contact() && S.dist(contact(), E) <= 7.01, null, { timeout: 5000 });
    await page.evaluate(() => { for (const w of U.weapons) w.off = true; });
    await page.waitForFunction(() => !contact() && !labels().includes('IN RANGE'), null, { timeout: 5000 });

    // Exactly at maximum range the markers merge. There must be no phantom second stop.
    await page.evaluate(() => {
      place(U, 15.5, 28.5); place(E, 29.5, 28.5); place(S.player[1],31.5,28.5); S.updateVision();
      for (const gun of U.weapons) gun.off = gun.kind !== 'missile';
      S.orderMove(U, 20.5, 28.5);
    });
    await waitLabel('IN RANGE + STOP');
    assert.equal(await page.evaluate(() => contact().t), await page.evaluate(() => plan().end));
    await page.evaluate(() => { W.fcHold = false; });
    await page.waitForFunction(() => labels()==='WRD');
    assert.deepEqual(errors, []);
    console.log('PASS  Stops, full and partial patrols, wall detour, weapon reach, coincident markers');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
