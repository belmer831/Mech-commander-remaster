// Run against the production build on 4173. Observe the actual Web Audio
// graph and the decoded recordings rather than replacing the score.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.env.URL || 'http://127.0.0.1:4173/';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const warnings = [], requests = [], hangarRequests = [];
    p.on('pageerror', e => warnings.push(String(e)));
    p.on('request', r => {
      if (r.url().includes('/vector-')) requests.push(r.url());
      if (r.url().includes('/in-gear-')) hangarRequests.push(r.url());
    });
    p.on('console', msg => { if (msg.text().includes('Music unavailable')) warnings.push(msg.text()); });
    await p.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType:'text/css', body:'' }));
    await p.addInitScript(() => {
      const nodes = new WeakMap(), connect = AudioNode.prototype.connect, start = AudioBufferSourceNode.prototype.start;
      window.loops = [];
      AudioNode.prototype.connect = function(...args) {
        nodes.set(this,args[0]);
        return connect.apply(this,args);
      };
      AudioBufferSourceNode.prototype.start = function(...args) {
        if (this.loop && this.buffer?.duration > 10) {
          const volume = nodes.get(this), master = nodes.get(volume);
          const entry = { layer:volume.gain, master:master.gain, duration:this.buffer.duration,
            period:this.loopEnd - this.loopStart, when:args[0], stopped:false };
          this.addEventListener('ended', () => entry.stopped = true);
          loops.push(entry);
        }
        return start.apply(this,args);
      };
    });
    const wait = cond => p.waitForFunction(cond, null, {timeout:20000});
    const tap = cmd => p.tap('[data-cmd='+cmd+']');
    const option = (k,v) => p.tap('[data-a='+k+'][data-v='+v+']');
    await p.goto(url);
    await p.tap('[data-a=settings]');
    await option('music','off');
    await option('sfx','off');
    const beforeTraining = hangarRequests.length;
    await p.goto(url + '?training=first-contact');
    await tap('card0');
    await wait(() => game.scene.keys.world.coach?.title === 'Plot a route');
    assert.equal(requests.length,0);
    assert.equal(hangarRequests.length, beforeTraining);
    await tap('menu');
    await tap('music');
    await wait(() => loops.length === 1 && loops[0].master.value > .25);
    assert.equal(await p.evaluate(() => localStorage.getItem('mech-sound-effects')), 'off');
    // Start a paused encounter using the same visibility test as the game.
    await p.evaluate(() => {
      const {sim:s} = game.scene.keys.world;
      s.playerSees.add(s.enemies[0]);
    });
    await wait(() => loops.length === 2 && loops[1].layer.value > .9);
    const tracks = await p.evaluate(() => loops.map(t=>[t.period,t.duration,t.when,t.master.value]));
    assert.ok(tracks.every(([period], i) => Math.abs(period - [48,88][i]) < .0001));
    assert.ok(tracks.every(([period,duration,,level]) => Math.abs(duration-period)<.06 && level < .32));
    const gap = tracks[1][2] - tracks[0][2];
    assert.ok(Math.abs(gap - Math.round(gap)) < 1e-5, 'transition off the pulse');
    await p.evaluate(() => {
      const {sim:s} = game.scene.keys.world;
      s.playerSees.clear();
      s.time += 5;
    });
    await p.waitForTimeout(1300);
    assert.ok(await p.evaluate(() => loops[1].layer.value>.9), 'brief loss of sight');
    await p.evaluate(() => game.scene.keys.world.sim.time += 1.1);
    await wait(() => loops[0].layer.value > .85 && loops[1].layer.value < .15);
    await p.evaluate(() => {
      const w = game.scene.keys.world;
      for (let i=0;i<10;i++) w.togglePause();
      Object.defineProperty(document, 'hidden', { value:true,configurable:true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await wait(() => loops[0].master.value === 0);
    await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
    await wait(() => loops[0].master.value > .2);
    assert.equal(await p.evaluate(() => loops.length),2);
    await tap('menu');
    await tap('music');
    await wait(() => loops.every(l => l.stopped));
    await tap('menu');
    await tap('music');
    await wait(() => loops.length === 3);
    await tap('menu');
    await tap('retreat');
    await p.waitForSelector('[data-a=settings]');
    await wait(() => loops.length === 4 && Math.abs(loops[3].period - 128) < .0001 && loops.slice(0,3).every(l => l.stopped));
    assert.equal(hangarRequests.length, beforeTraining + 1);
    await p.tap('[data-a=settings]');
    assert.equal(await p.getAttribute('[data-a=music][data-v=on]', 'aria-pressed'),'true');
    // Move to the normal mission with music enabled. It should never
    // load either of the First Contact recordings.
    const count = requests.length;
    await p.tap('button[data-a=close]');
    await require('./training-progress.cjs')(p);
    await p.tap('[data-a=missions]'); await p.tap('[data-a=deploy]');
    await p.waitForSelector('[data-cmd=mode]');
    await wait(() => loops.every(l => l.stopped));
    await tap('menu');
    assert.equal(await p.locator('[data-cmd=music]').count(),0);
    assert.equal(requests.length, count);
    assert.equal(await p.evaluate(() => localStorage.getItem('mc_errors')),null);
    assert.deepEqual(warnings,[]);
    console.log('PASS music preferences, real loops, sight, hold, rearm, pause, visibility, mute and exit',tracks);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
