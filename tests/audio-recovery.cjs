// Production build on 4173. Use the real mixer and recordings, interrupting
// only the browser operations that phones sometimes leave pending.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const url = process.env.URL || 'http://127.0.0.1:4173/';
const dir = 'src/assets/sfx/';
const files = readdirSync(dir).filter(f => f.endsWith('.mp3'));
const samples = Object.fromEntries(files.map(f => {
  const bytes = readFileSync(dir + f);
  return [bytes.length + '/' + bytes.subarray(512, 544).join(), f];
}));

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}, isMobile:true, hasTouch:true});
    page.setDefaultTimeout(60000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://fonts.googleapis.com/**', r => r.fulfill({contentType:'text/css',body:''}));
    let downloads = 0;
    await page.route('**/vector-scout*.mp3', r => ++downloads === 1 ? r.abort() : r.continue());
    await page.addInitScript(samples => {
      const names = new WeakMap(), decode = AudioContext.prototype.decodeAudioData;
      const start = AudioBufferSourceNode.prototype.start;
      window.audioTest = {
        attempts: {}, loops: [], vents: [],
        hide() {
          Object.defineProperty(document, 'hidden', {value:true, configurable:true});
          document.dispatchEvent(new Event('visibilitychange'));
        },
        show() {
          delete document.hidden;
          document.dispatchEvent(new Event('visibilitychange'));
        },
        vent() {
          const w = game.scene.keys.world;
          w.audio.event({e:'vent', u:w.sim.player[0]});
        },
        meter() {
          const node = game.sound.context.createAnalyser();
          game.sound.masterVolumeNode.connect(node);
          const data = new Float32Array(node.fftSize);
          this.audible = () => {
            node.getFloatTimeDomainData(data);
            return data.some(x => Math.abs(x) > .00001);
          };
        },
      };
      AudioContext.prototype.decodeAudioData = function(bytes, ...args) {
        const name = samples[bytes.byteLength + '/' + new Uint8Array(bytes).subarray(512,544).join()];
        if (!name) return decode.call(this, bytes, ...args);
        const n = audioTest.attempts[name] = (audioTest.attempts[name] || 0) + 1;
        if (name === 'vent.mp3' && n === 1) return Promise.reject(new Error('Interrupted decode'));
        return decode.call(this, bytes, ...args).then(buffer => {
          names.set(buffer, name);
          if (name === 'vent.mp3') audioTest.ready = true;
          return buffer;
        });
      };
      AudioBufferSourceNode.prototype.start = function(...args) {
        if (this.loop && this.buffer.duration > 10)
          audioTest.loops.push({source:this,offset:args[1]-this.loopStart});
        if (names.get(this.buffer) === 'vent.mp3') audioTest.vents.push(this.context);
        return start.apply(this,args);
      };
    }, samples);
    await page.goto(url + '?training=first-contact&launchCanvas=1', {waitUntil:'domcontentloaded'});
    await page.tap('[data-cmd=card0]');
    await page.waitForFunction(n => Object.keys(audioTest.attempts).length === n, files.length);
    await page.waitForFunction(() => game.sound.context.state === 'running');
    assert.equal(downloads,1);
    await page.evaluate(() => { audioTest.hide(); audioTest.vent(); audioTest.show(); });
    await page.waitForFunction(() => audioTest.ready && audioTest.loops.length === 1);
    assert.equal(downloads,2);
    assert.equal(await page.evaluate(() => audioTest.attempts['vent.mp3']),2);
    console.log('PASS interrupted patrol music and a missing effect recover independently');

    for (let i = 0; i < 3; i++) {
      await page.evaluate(async () => {
        const ctx = game.sound.context;
        audioTest.hide();
        audioTest.vent();
        await ctx.suspend();
        audioTest.then = ctx.currentTime;
        audioTest.show();
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted:true }));
        window.dispatchEvent(new Event('focus'));
      });
      await page.waitForFunction(() => game.sound.context.currentTime > audioTest.then + .4);
      assert.equal(await page.evaluate(() => audioTest.vents.length), i, 'no replay of hidden actions');
      await page.evaluate(() => audioTest.vent());
    }
    assert.deepEqual(await page.evaluate(() => [audioTest.loops.length, audioTest.vents.length, game.scene.keys.world.paused]),[1,3,true]);
    console.log('PASS repeated background/return, no duplicate loops, no stale effects, mission stays paused');

    // A stalled clock can still report running. Neither suspend nor resume
    // resolves here, so recovery must work on the next actual touch.
    await page.evaluate(() => {
      const ctx = audioTest.old = game.sound.context;
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
      Object.defineProperty(ctx,'currentTime',{value:ctx.currentTime});
      ctx.suspend = ctx.resume = () => new Promise(() => {});
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    });
    await page.waitForTimeout(1400);
    await page.tap('[data-cmd=card0]');
    await page.waitForFunction(() => game.sound.context !== audioTest.old && game.sound.context.state === 'running');
    await page.evaluate(() => audioTest.meter());
    await page.waitForFunction(() => audioTest.audible());
    assert.ok(await page.evaluate(() => {
      const [a,b] = audioTest.loops;
      return audioTest.loops.length === 2 && b.offset > 0 && a.source.buffer === b.source.buffer
        && b.source.context === game.sound.context && audioTest.old.state === 'closed';
    }));
    // Lose just the music source with the rest of the mixer still healthy.
    await page.evaluate(async () => {
      const track = audioTest.loops.at(-1).source;
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
      const ended = new Promise(resolve => track.addEventListener('ended', resolve, {once:true}));
      track.stop();
      await ended;
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    });
    await page.waitForFunction(() => audioTest.loops.length === 3 && audioTest.audible());
    assert.ok(await page.evaluate(() => {
      const [,b,c] = audioTest.loops;
      return b.source.context === c.source.context && b.source.buffer === c.source.buffer && c.offset > b.offset;
    }));
    assert.equal(downloads,2);
    await page.tap('[data-cmd=menu]');
    await page.tap('[data-cmd=music]');
    await page.waitForFunction(() => !audioTest.audible());
    await page.evaluate(() => { audioTest.hide(); audioTest.show(); });
    await page.waitForTimeout(450);
    await page.evaluate(() => audioTest.vent());
    await page.waitForFunction(() => audioTest.audible());
    assert.ok(await page.evaluate(() => audioTest.vents.at(-1) === game.sound.context &&
      localStorage.getItem('mech-music') === 'off' && audioTest.loops.length === 3));
    assert.deepEqual(errors,[]);
    console.log('PASS stalled audio clock, real touch, restored music position, muted music and audible effects');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
