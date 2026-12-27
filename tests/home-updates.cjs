// Serve two production builds (GITHUB_RUN_NUMBER=150 and 151) on 4173 and 4174.
// Route the same installed app to the second deployment without a new tab.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.env.URL || 'http://127.0.0.1:4173/';
const next = process.env.NEXT_URL || 'http://127.0.0.1:4174/';
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    const p = await browser.newPage({viewport:{width:320,height:568}, isMobile:true, hasTouch:true});
    p.setDefaultTimeout(12000);
    const errors = [], checks = [];
    let deployed = false, reply = null, loads = 0;
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => Object.defineProperty(navigator,'standalone',{get:()=>true}));
    await p.route('https://fonts.googleapis.com/**', r => r.fulfill({body:'',contentType:'text/css'}));
    await p.route(url+'**', async r => {
      const req = r.request(), target = req.url();
      if (req.isNavigationRequest()) loads++;
      if (target.includes('build.json')) {
        checks.push(target);
        if (reply === 'offline') return r.abort();
        if (reply) return r.fulfill({json:{build:reply}});
      }
      if (!deployed) return r.continue();
      await r.fulfill({response:await r.fetch({url:target.replace(url,next)})});
    });
    const tap = a => p.tap('button[data-a='+a+']');
    const wait = text => p.getByText(text,{exact:true}).waitFor();
    const resume = () => p.evaluate(()=>{
      for (const hidden of [true,false]) {
        Object.defineProperty(document,'hidden',{value:hidden,configurable:true});
        document.dispatchEvent(new Event('visibilitychange'));
      }
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    });
    await p.goto(url+'?source=home#bay');
    await tap('settings');
    await wait('Build 150');
    await wait('Up to date');
    assert.equal(checks.length,1);
    reply = 'offline';
    await tap('update');
    await wait('Couldn’t check for updates');
    reply = '<img src=x>';
    await tap('update');
    await p.waitForFunction(()=>document.querySelector('[data-a=update]')?.disabled===false);
    assert.equal(await p.locator('aside img').count(),0);
    reply = '149';
    await tap('update');
    await wait('Up to date');
    await tap('close');
    await p.evaluate(()=>{ window.__camp().credits=1234; window.__saveCamp(); });
    reply = '150.2';
    await resume();
    await wait('Update available');
    await wait('Build 150.2');
    assert.equal(checks.length,5);
    if (process.env.SHOT) await p.screenshot({path:process.env.SHOT+'-prompt.png'});
    await tap('later');
    await tap('settings');
    await wait('Build 150.2 available');
    await tap('close');
    assert.equal(await p.locator('.build-notice').count(),0);
    await tap('missions'); await tap('training');
    await tap('tut0');
    await p.getByRole('button',{name:'Start mission'}).tap();
    await p.locator('[data-cmd=menu]').waitFor();
    reply = null;
    deployed = true;
    await resume();
    await p.tap('[data-cmd=menu]');
    await wait('Build 150 · Update available in the hangar');
    assert.equal(await p.locator('[data-a=update]').count(),0);
    assert.equal(loads,1);
    await p.tap('[data-cmd=retreat]');
    await wait('Build 151');
    await tap('settings');
    await wait('Build 150');
    await wait('Build 151 available');
    if (process.env.SHOT) await p.screenshot({path:process.env.SHOT+'-settings.png'});
    await tap('update');
    await p.waitForURL('**build=151#bay');
    await tap('settings');
    await wait('Build 151');
    await wait('Up to date');
    assert.equal(await p.evaluate(()=>window.__camp().credits),1234);
    assert.equal(new URL(p.url()).searchParams.get('source'),'home');
    assert.equal(loads,2);
    assert.ok(checks.every(x=>x.includes('?t=')));
    assert.deepEqual(errors,[]);
    console.log('PASS startup, offline, malformed, older, retry, Later, mission deferral, refresh, URL and saved credits');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
