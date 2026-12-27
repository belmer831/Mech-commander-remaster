// Serve the production build on 4173, then run node tests/action-sound.cjs.
// Observe the real Web Audio sources, including the first touch on a cold visit.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const url = process.env.URL || 'http://127.0.0.1:4173/';
const dir = 'src/assets/sfx/';
const files = readdirSync(dir).filter(name => name.endsWith('.mp3'));
const samples = Object.fromEntries(files.map(name => {
  const bytes = readFileSync(dir + name);
  return [bytes.length + '/' + bytes.subarray(512, 544).join(), name.slice(0, -4)];
}));
assert.equal(Object.keys(samples).length, files.length);

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const errors = [];
    p.setDefaultTimeout(16000);
    p.on('pageerror', e => errors.push(e.message));
    await p.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
    await p.addInitScript(samples => {
      const names = new WeakMap();
      window.decoded = [];
      window.played = [];
      const decode = AudioContext.prototype.decodeAudioData, start = AudioBufferSourceNode.prototype.start;
      AudioContext.prototype.decodeAudioData = function(bytes, ...args) {
        const name = samples[bytes.byteLength + '/' + new Uint8Array(bytes).subarray(512,544).join()];
        const promise = decode.call(this, bytes, ...args);
        if (name) promise.then(buffer => { names.set(buffer, name); decoded.push(name); });
        return promise;
      };
      AudioBufferSourceNode.prototype.start = function(...args) {
        const name = names.get(this.buffer);
        if (name) played.push([name, args[1], args[2]]);
        return start.apply(this, args);
      };
    }, samples);
    const tap = key => p.tap('[data-cmd="' + key + '"]');
    await p.goto(url + '?training=first-contact');
    await p.waitForFunction(n => decoded.length === n, files.length);
    assert.deepEqual(await p.evaluate(() => decoded.sort()), Object.values(samples).sort());
    await tap('card0');
    await p.waitForFunction(() => played.some(([name]) => name === 'select') && played.some(([name]) => name === 'power_on'));
    // Run the real lift on the simulation clock. Neither the initial power-up
    // nor a thermal restart should speak. The voice starts with the floating text.
    const arrival = await p.evaluate(() => {
      const w = game.scene.keys.world, s = w.sim;
      const count = () => played.filter(([name]) => name === 'bastion_online').length;
      const squad = __tut.tutSquad(__tut.TUTS.tut1);
      const b = s.raise(squad.find(m => m.chassis === 'Bastion'), 23, 29);
      w.handleEvents();
      const initial = count();
      b.rise = .001;
      w.simulationTick();
      const sameTick = count() === 1 && w.children.list.some(o => o.text === 'BASTION ONLINE');
      w.handleEvents();
      return {initial, sameTick, final:count()};
    });
    assert.deepEqual(arrival, {initial:0, sameTick:true, final:1});
    await tap('menu');
    await tap('sfx');
    assert.equal(await p.evaluate(() => localStorage.getItem('mech-sound-effects')), 'off');
    await p.waitForTimeout(100);
    assert.equal(await p.evaluate(() => {
      const w = game.scene.keys.world;
      w.audio.event({e:'risen',u:w.sim.player[1]});
      return played.filter(([name])=>name==='bastion_online').length;
    }), 1, 'muted Bastion stays silent');
    await p.goto(url);
    await p.tap('[data-a=settings]');
    assert.equal(await p.getAttribute('[data-a=sfx][data-v=off]', 'aria-pressed'), 'true');
    await p.tap('button[data-a=close]');
    await require('./training-progress.cjs')(p);
    await p.tap('[data-a=missions]'); await p.tap('[data-a=deploy]');
    await p.waitForSelector('[data-cmd=mode]');
    await tap('card0');
    assert.deepEqual(await p.evaluate(() => played), []);
    await tap('menu');
    await tap('sfx');
    await p.waitForFunction(n => decoded.length === n, files.length);
    await tap('card1');
    await tap('mode');
    await p.waitForFunction(() => played.some(([name]) => name === 'execute'));
    await tap('mode');
    const result = await p.evaluate(async () => {
      game.loop.sleep();
      const w = game.scene.keys.world, s = w.sim;
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const unit = name => s.player.find(u => u.name === name);
      const k = unit('Kestrel'), h = unit('Bastion'), m = unit('Warden');
      w.audio.event({e:'risen',u:k});
      w.audio.event({e:'restart',u:h});
      const events = (...ev) => { s.events.push(...ev); w.handleEvents(); };
      s.events.length = 0;
      s.vis.fill(1);
      for (const u of [k,m,h]) {
        w.audio.move(u);
        u.moving = true;
        u.stride += .95;
        u.torso += .45;
        w.audio.move(u);
        u.moving = false;
      }
      const enemy = s.enemies[0];
      enemy.x = k.x + 4;
      enemy.y = k.y;
      s.fire(k, k.weapons.find(w => w.kind === 'energy'), enemy.x, enemy.y, enemy);
      events();
      await wait(140);
      s.fire(m, m.weapons.find(w => w.kind === 'missile'), enemy.x, enemy.y, enemy);
      for (let i = 0; i < 50 && s.projs.some(p => !p.done); i++) {
        for (const p of s.projs) if (!p.done) s.moveProj(p);
        events();
        await wait(60);
      }
      events({e:'vent',u:k},{e:'overheat',u:h});
      s.damage(h,10000,'t');
      events();
      const before = played.filter(([name]) => name === 'reactor').length;
      w.updateReactors(.8);
      const frozen = played.filter(([name]) => name === 'reactor').length;
      w.setPaused(false);
      await wait(120);
      w.updateReactors(.4);
      const shots = played.slice();
      played.length = 0;
      s.vis.fill(0);
      s.playerSees.clear();
      w.audio.event({e:'fire',u:enemy,w:{kind:'energy'}});
      w.audio.event({e:'impact',kind:'missile',x:enemy.x,y:enemy.y});
      return { shots, before, frozen, hidden: played, stored: localStorage.getItem('mc_errors') };
    });
    assert.deepEqual(errors, []);
    assert.equal(result.stored, null);
    const names = result.shots.map(([name]) => name.replace(/_[ABC]$/, ''));
    for (const cue of ['select','execute','kestrel_step','warden_step','bastion_step','traverse','laser','detonation','vent','heat'])
      assert.ok(names.includes(cue), cue + ' missing in ' + names.join(', '));
    assert.ok(!names.includes('bastion_online'),'other lifts and restarts stay silent');
    const rockets = result.shots.filter(([name]) => name.startsWith('sidewinder'));
    assert.equal(rockets.length, 4);
    assert.equal(new Set(rockets.map(a => a[0])).size, 3);
    assert.equal(result.before, 1);
    assert.equal(result.frozen, 1);
    assert.deepEqual(result.shots.filter(([name]) => name === 'reactor').map(a => a[1]), [0,.345]);
    assert.deepEqual(result.hidden, []);
    console.log('PASS', files.length, 'decoded clips, Bastion announcement, unlock, persistent mute, selection, stride, servo, weapons, heat, vent, visibility and paused reactor');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
