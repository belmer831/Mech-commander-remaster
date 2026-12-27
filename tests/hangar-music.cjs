// Run on the production build. Observe the game's actual decoded Web Audio
// sources through a hangar rebuild, a deployment and a return to the bay.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.env.URL || 'http://127.0.0.1:4173/';

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const errors = [], files = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('request', r => { if (/\/(in-gear|vector-).*\.mp3/.test(r.url())) files.push(r.url()); });
    p.on('console', msg => { if (msg.text().includes('Music unavailable')) errors.push(msg.text()); });
    await p.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
    await p.addInitScript(() => {
      const connect = AudioNode.prototype.connect, edges = new WeakMap();
      AudioNode.prototype.connect = function(...args) {
        edges.set(this,args[0]);
        return connect.apply(this,args);
      };
      const start = AudioBufferSourceNode.prototype.start;
      window.tracks = [];
      AudioBufferSourceNode.prototype.start = function(...args) {
        if (this.context instanceof AudioContext && this.loop && this.buffer?.duration > 10) {
          const track = { node: this, master: edges.get(edges.get(this)).gain,
            offset: args[1] - this.loopStart, stopped: false };
          this.addEventListener('ended', () => track.stopped = true);
          tracks.push(track);
        }
        return start.apply(this,args);
      };
    });
    const wait = f => p.waitForFunction(f, null, {timeout: 20000});
    const tap = a => p.tap('button[data-a=' + a + ']');
    await p.goto(url);
    await tap('settings');
    await p.tap('[data-a=sfx][data-v=off]');
    await tap('close');
    await wait(() => tracks[0]?.master.value > .42);
    const seam = await p.evaluate(async () => {
      const { buffer, loopStart, loopEnd } = tracks[0].node;
      // Render one second straddling the loop point at the device sample rate.
      const rate = buffer.sampleRate, ctx = new OfflineAudioContext(2, rate, rate);
      const s = ctx.createBufferSource();
      Object.assign(s, {buffer, loop:true, loopStart, loopEnd});
      s.connect(ctx.destination);
      s.start(0, loopEnd - .5);
      const out = await ctx.startRendering();
      const y = out.getChannelData(0);
      let min = Infinity;
      for (let i = 0; i < rate; i += 256) {
        const block = y.subarray(i,i+256);
        min = Math.min(min, Math.max(...block.map(Math.abs)));
      }
      return { length:loopEnd-loopStart, duration:buffer.duration, min, step:Math.abs(y[rate/2]-y[rate/2-1]) };
    });
    console.log('Hangar loop',seam);
    assert.ok(Math.abs(seam.length-128)<.0001 && Math.abs(seam.duration-128)<.06);
    assert.ok(seam.min>.0001 && seam.step<.1, 'unexpected silence or jump at loop');
    await tap('research');
    await wait(() => tracks[0].master.value < .38);
    await tap('bay');
    await require('./training-progress.cjs').fullRoster(p);
    await p.tap('[data-a=page][data-v="1"]');
    await p.setViewportSize({width: 411, height: 882});
    await wait(() => game.scene.keys.hangar.page === 1 && tracks[0].master.value > .42);
    assert.equal(await p.evaluate(() => tracks.length),1);
    await tap('missions'); await tap('training');
    await wait(() => tracks[0].stopped);
    await tap('leave');
    await wait(() => tracks[1]?.master.value > .4);
    assert.ok(await p.evaluate(() => tracks[1].offset > 1));
    assert.equal(files.length,2);
    await tap('settings');
    await p.tap('[data-a=music][data-v=off]');
    await wait(() => tracks.every(t => t.stopped));
    await p.reload();
    await tap('settings');
    assert.equal(files.length,2,'garage requested a muted track');
    await p.tap('[data-a=music][data-v=on]');
    await wait(() => tracks[0]?.master.value > .32);
    assert.equal(await p.evaluate(() => localStorage.getItem('mech-sound-effects')), 'off');
    await tap('close');
    await require('./training-progress.cjs')(p);
    await tap('missions'); await tap('sandbox');
    await wait(() => tracks[0].stopped);
    assert.equal(files.length,3);
    assert.ok(files.every(f => f.includes('/in-gear-')));
    assert.deepEqual(errors,[]);
    console.log('PASS seamless loop, menu levels, resize, briefing, return, mute and sandbox');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
