// Run against a production preview with node tests/salvage.cjs.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    const page = await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const tap = key => page.tap('button[data-a="'+key+'"]');
    const balance = async amount => {
      assert.equal(await page.evaluate(() => __camp().salvage),amount);
      assert.equal(await page.textContent('.garage-bar .sv'),String(amount));
      assert.deepEqual(await page.locator('.garage-bar small').allTextContents(),['Squad ready','Salvage']);
      assert.doesNotMatch(await page.innerText('#hud'),/\b(credits?|cr)\b/i);
    };
    const url = new URL(process.env.URL || 'http://127.0.0.1:4173/');
    url.searchParams.set('launchCanvas','1');
    await page.addInitScript(() => {
      const key = 'mech-proto-campaign-v1';
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, JSON.stringify({
        v:1, credits:600, salvage:182, wins:1, missions:1, researched:[], last:null, s3Banked:true,
        roster:[{chassis:'Kestrel',loadout:['las','las'],armor:{la:39,ra:45,t:100,ll:55,rl:54}}]
      }));
    });
    await page.goto(url.href);
    await page.waitForSelector('.s3-bay');
    await balance(182);
    assert.ok(!await page.evaluate(() => 'credits' in JSON.parse(localStorage.getItem('mech-proto-campaign-v1'))));
    await tap('open');
    await page.getByRole('button',{name:'Repair all · 3 salvage'}).waitFor();
    await page.tap('[data-a=repair][data-v="0:la"]');
    await page.getByRole('button',{name:'Repair all · 1 salvage'}).waitFor();
    assert.equal(await page.textContent('.sheet .hd .chip'),'99% armor');
    await tap('close');
    await balance(180);
    assert.equal(await page.textContent('.s3-bay strong.warn'),'99% armor');
    await tap('research');
    await balance(180);
    await page.tap('[data-design=drum]');
    await page.tap('dialog.s3 .primary');
    assert.deepEqual(await page.evaluate(() => __camp().projects),{drum:1});
    await page.tap('dialog.s3 .primary');
    await page.waitForSelector('.s3-lab [data-design=drum][data-stage=active]');
    await balance(0);
    await tap('bay');
    await tap('open');
    assert.ok(await page.isDisabled('[data-a=repair][data-v="0:rl"]'));
    assert.ok(await page.isDisabled('[data-a=repair][data-v="0"]'));
    await tap('close');
    await tap('missions');
    await tap('deploy');
    await page.waitForSelector('#combat.plan .squad article');
    await page.evaluate(() => {
      const world = game.scene.keys.world, sim = world.sim;
      sim.salvage=0;
      sim.damage(sim.player[0],sim.player[0].parts.t.hp,'t');
      sim.finish('lose'); sim.outro=0;
      world.setPaused(false);
    });
    const report = page.locator('#sbx .mission .sal');
    await report.waitFor();
    assert.equal(await report.locator('b').textContent(),'+0');
    assert.match(await report.textContent(),/0 in garage/);
    assert.doesNotMatch(await page.innerText('#sbx'),/credits/i);
    await tap('leave');
    await tap('missions');
    await tap('patch');
    await page.waitForSelector('.garage-bar');
    await balance(0);
    assert.deepEqual(await page.evaluate(() => [__camp().roster[0].armor.t,__camp().projects.drum]),[30,1]);
    await tap('missions');
    assert.ok(await page.isEnabled('.s3-missions [data-a=deploy]'));
    assert.deepEqual(errors,[]);
    console.log('PASS one garage balance, repair, research, defeat, emergency patch and redeploy');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
