// Serve a production build at URL. Simulate a cached page whose entry files
// disappeared in the next deployment, including repeated network failures.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    p.setDefaultTimeout(10000);
    await p.addInitScript(() => Object.defineProperty(navigator,'standalone',{get:()=>true}));
    await p.route('https://fonts.googleapis.com/**', r => r.abort());
    const base = process.env.URL || 'http://127.0.0.1:4173/';
    const url = base + '?source=home&build=123#bay';
    let loads = 0, missing = '';
    await p.route(base+'**', r => {
      const req = r.request();
      if (req.isNavigationRequest()) loads++;
      if (missing && req.resourceType() === missing && req.url().startsWith(base+'assets/index-')) {
        return r.fulfill({status:404,contentType:'text/html',body:'Missing'});
      }
      return r.continue();
    });
    async function garage() {
      await p.locator('.garage-tabs').waitFor();
      await p.waitForURL(url);
      assert.equal(await p.locator('#launch-error').isVisible(),false);
    }
    await p.goto(url);
    await garage();
    assert.equal(loads,1);
    await p.evaluate(() => { __camp().salvage=1234; __saveCamp(); });

    // The cached HTML names a missing JS file. The retry gets the current HTML.
    await p.route(url.split('#')[0], async r => {
      loads++;
      const response = await r.fetch();
      const body = (await response.text()).replace(/assets\/index-[^"]+\.js"/,'assets/index-deleted.js"');
      await r.fulfill({response,body});
    },{times:1});
    await p.reload({waitUntil:'commit'});
    await garage();
    assert.equal(loads,3);
    assert.equal(await p.evaluate(()=>__camp().salvage),1234);
    // Build 145 has no inline error listener, so the old URL itself must recover.
    await p.route(url.split('#')[0], r => {
      loads++;
      return r.fulfill({contentType:'text/html',body:
        '<div id="game"></div><script type="module" src="./assets/index-DHNLZ8DS.js"></script>'});
    },{times:1});
    await p.reload({waitUntil:'commit'});
    await garage();
    assert.equal(loads,5);
    assert.equal(await p.evaluate(()=>__camp().salvage),1234);
    for (const kind of ['script','stylesheet']) {
      const before = loads;
      missing = kind;
      await p.reload({waitUntil:'commit'});
      const button = p.getByRole('button',{name:'Try again'});
      await button.waitFor();
      assert.equal(loads,before+2);
      missing = '';
      await button.tap();
      await garage();
      assert.equal(loads,before+3);
      assert.equal(await p.evaluate(()=>__camp().salvage),1234);
    }
    // A valid download that never starts the renderer must also be recoverable.
    await p.route('**/assets/index-*.js', r => r.fulfill({
      contentType:'application/javascript', body:'// stalled startup'
    }), {times:1});
    await p.reload();
    await p.getByText('Still starting the game').waitFor({timeout:16000});
    const retry = p.waitForRequest(r => r.isNavigationRequest() && r.url().includes('launchCanvas=1'));
    await p.getByRole('button',{name:'Try again'}).tap();
    await retry;
    await garage();
    assert.equal(await p.evaluate(()=>__camp().salvage),1234);
    assert.equal(await p.evaluate(()=>game.renderer.type),1);
    // A cached page opened offline should offer recovery without navigating away.
    const before = loads;
    await p.addInitScript(() => Object.defineProperty(navigator,'onLine',{get:()=>false}));
    missing = 'script';
    await p.reload({waitUntil:'commit'});
    await p.getByRole('button',{name:'Try again'}).waitFor();
    assert.equal(loads,before+1);
    console.log('PASS cold launch, missing old script, offline, bounded retries, manual recovery, URL and save retention');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
