// After npm run build, serve dist and run with the same Playwright setup as first-contact.cjs.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const copy = require('../src/firstContactText.json');
const url = process.env.URL || 'http://localhost:4173/';
async function play(browser, direct, automatic) {
  const page = await browser.newPage({ viewport: direct ? { width: 320, height: 568 } : { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(({direct,automatic}) => {
    localStorage.setItem('mech-pause-on-discovery', automatic ? 'on' : 'off');
    if (direct) {
      localStorage.setItem('mech-proto-mission-v1','untouched');
      localStorage.setItem('mech-proto-mission-id','dustline');
    }
  },{direct,automatic});
  await page.goto(url + (direct ? '?training=first-contact' : ''));
  if (!direct) {
    await page.tap('[data-a=missions]'); await page.tap('[data-a="training"]');
    await page.getByRole('button',{name:'Start mission'}).tap();
  }
  const tap = name => page.tap(`[data-cmd="${name}"]`);
  const check = async (title,paused) => {
    await page.waitForFunction(title => {
      const w = window.game?.scene.getScene('world');
      return w?.coach?.title === title && !w.tst.look && !w.cameras.main.panEffect.isRunning &&
        document.querySelector('.coach>small')?.textContent === title;
    },title,{timeout:90000});
    const result = await page.evaluate(() => {
      const w = window.game.scene.getScene('world');
      return [w.zoom,w.paused,document.querySelector('.coach').getBoundingClientRect().bottom <= document.querySelector('#combat footer').getBoundingClientRect().top];
    });
    assert.deepEqual(result,[.882,paused,true],title+' zoom, pause and HUD clearance');
    console.log('PASS',direct?'direct':'hangar',automatic?'auto':'manual',title);
  };
  const marker = async () => {
    const [x,y] = await page.evaluate(() => {
      const w = window.game.scene.getScene('world'), cam = w.cameras.main, o = w.toWorldPx(0,0), t = w.coach.at;
      const box = document.querySelector('canvas').getBoundingClientRect(), scale = cam.zoom*box.width/cam.width;
      return [box.left+((t.x-t.y)*32+1856-o.x)*scale,box.top+((t.x+t.y)*16+160-('hp' in t?26:0)-o.y)*scale];
    });
    await page.touchscreen.tap(x,y);
  };
  try {
    await check('Meet the Scout',true);
    if (direct) assert.deepEqual(await page.evaluate(() => [localStorage.getItem('mech-proto-mission-v1'),localStorage.getItem('mech-proto-mission-id')]),['untouched','dustline']);
    await tap('card0');
    await check('Plot a route',true);
    assert.equal(await page.locator('.unit-frame,.unit-beacon').count(),0);
    // The armor panel ships with the game. Jumping to a review step does not.
    assert.equal(await page.locator('[data-cmd=step]').count(),0);
    await tap('card0');
    const armor = page.locator('.shade.damage:not([hidden])');
    await armor.waitFor();
    assert.equal(await armor.locator('.heading strong').innerText(),'Kestrel');
    assert.equal(await armor.locator('tbody td').count(),5);
    await tap('card0');
    await armor.waitFor({state:'hidden'});
    await check('Plot a route',true);
    await marker();
    await check('Route set',true);
    // Speed up simulation ticks only. The normal HUD still handles every tap.
    await page.evaluate(() => { window.game.scene.getScene('world').speed = 3; });
    await tap('mode');
    await check(automatic ? 'Tactical Pause' : 'Turret Spotted',automatic);
    assert.equal(await page.locator('.coach [data-cmd=coachnext]').count(),0);
    assert.ok(await page.locator('.unit-focus').isVisible());
    assert.equal(await page.locator('.unit-focus svg').count(),0);
    await marker();
    if (automatic) {
      await check('Target locked',true);
      await tap('mode');
    }
    await check('Stay on Target',false);
    await check('Collect Salvage',false);
    // The pickup button disappears on release. A compatibility click hitting
    // the canvas underneath would replace the salvage order with a ground move.
    await page.evaluate(() => {
      const w = window.game.scene.getScene('world'), move = w.groupMove.bind(w);
      window.pickupMoves = [];
      w.groupMove = (x,y,...args) => {
        window.pickupMoves.push([x,y]);
        return move(x,y,...args);
      };
    });
    const crate = await page.evaluate(() => {
      const p = window.game.scene.getScene('world').coach.at;
      return [p.x,p.y];
    });
    await tap('pickup');
    await check('Damage Report',false);
    assert.deepEqual(await page.evaluate(() => window.pickupMoves),[crate]);
    assert.equal(await page.locator('.report td:not(.effect)').count(),5);
    assert.equal(await page.locator('.report td.effect').count(),3);
    await tap('coachnext');
    await check(copy.reconHeading.text,false);
    await marker();
    await check(copy.heavyHeading.text,automatic);
    const contact = await page.evaluate(() => {
      const w = window.game.scene.getScene('world'), s = w.sim, k = s.player[0], tank = s.enemies[1];
      return { x:k.x, y:k.y, sight:s.teamSees('player',tank), blocked:!s.lof(k,k.x,k.y,tank),
        sightMargin:s.sight(k)-s.dist(k,tank), cover:s.coverInfo(k,tank.x,tank.y)?.h,
        next:w.coach.next?.label, seen:s.contactHistory.seen.includes(tank.id) };
    });
    assert.match(await page.locator('.coach').innerText(), /lasers sit too low/i);
    assert.ok(Math.hypot(contact.x-18.5,contact.y-24.2)<.3, 'first discovery at the wall');
    assert.ok(contact.sight && contact.blocked && contact.sightMargin >= 0 && contact.sightMargin < .2 && contact.seen && contact.cover === 2);
    assert.equal(contact.next,'Call for reinforcements');
    await tap('coachnext');
    await page.waitForFunction(() => window.game.scene.getScene('world').sim.units.some(u=>u.rise && u.rise < 4.8));
    assert.ok(await page.locator('.coach').isHidden(),'the lift plays without a coach card');
    await page.waitForFunction(() => window.game.scene.getScene('world').tst.bastionOnline != null);
    const checkFocus = async () => {
      const rect = q => page.locator(q).boundingBox();
      const card = await rect('.coach');
      const frame = await rect('.unit-focus'), tray = await rect('#combat footer');
      assert.ok(frame.y >= card.y+card.height && frame.y+frame.height <= tray.y,'selection marker clears coach and tray');
    };
    await check('Meet the Artillery',false);
    await checkFocus();
    assert.match(await page.locator('.coach-description').innerText(), /heavily armored artillery mech.*long range/i);
    assert.equal(await page.locator('.coach-instruction span').innerText(),'Tap Bastion to select it.');
    await tap('card1');
    await check('Indirect fire',false);
    await checkFocus();
    assert.equal(await page.locator('.coach-description').innerText(), 'Bastion can fire rockets over barriers.');
    assert.equal(await page.locator('.coach-instruction span').innerText(),'Tap the tank to target it.');
    // Selecting the mech alone should never start the attack.
    await page.waitForFunction(() => {
      const w = window.game.scene.getScene('world');
      return w.sim.time > w.tst.bastionOnline + 4;
    });
    const position = () => page.evaluate(() => {
      const w = window.game.scene.getScene('world'), s = w.sim, b = s.player[1], tank = s.enemies[1];
      return { moved:s.dist(b,s.map.hatch), range:s.dist(b,tank), reach:b.maxRange,
        approach:s.dist(s.map.hatch,tank)-b.maxRange, fired:w.tst.salvo !== undefined, spotted:s.teamSees('player',tank), targeted:b.target === tank };
    });
    const ready = await position();
    assert.ok(ready.spotted && !ready.fired && ready.moved < .01 && ready.range > ready.reach);
    await marker();
    await page.waitForFunction(() => window.game.scene.getScene('world').tst.salvo !== undefined, null, {timeout:15000});
    const firing = await position();
    assert.ok(firing.fired && firing.targeted && firing.approach > 0 && firing.moved >= firing.approach-.01 && firing.range <= firing.reach + .01);
    await check('Reloading',false);
    assert.ok(await page.locator('[data-cmd=gun-1-0].coach-point').isVisible());
    assert.equal(await page.locator('.coach-instruction, .coach button').count(),0);
    const aligned = await page.locator('#combat article').evaluateAll(rows => rows.map(row => {
      const card = row.querySelector('[data-cmd^=card]').getBoundingClientRect();
      const guns = row.querySelectorAll('.guns button');
      return Math.abs(card.left-guns[0].getBoundingClientRect().left)<1 &&
        Math.abs(card.right-guns[guns.length-1].getBoundingClientRect().right)<1;
    }));
    assert.deepEqual(aligned,[true,true],'both mech cards line up with their weapons');
    await tap('gun-1-0');
    await page.locator('[data-cmd=gun-1-0].inspect').waitFor({timeout:2000});
    assert.equal(await page.evaluate(()=>!!window.game.scene.getScene('world').sim.player[1].weapons[0].rest),false,'inspecting LRM keeps it enabled');
    await page.waitForFunction(() => {
      const w = window.game.scene.getScene('world');
      return w.sim.time - w.tst.observations.reload >= 9;
    });
    assert.ok(await page.locator('[data-cmd=gun-1-0].coach-point').isVisible(), 'LRM stays highlighted past eight seconds');
    await check('Salvage',false);
    assert.equal(await page.locator('.guns .coach-point').count(),0);
    assert.ok(await page.locator('[data-cmd=card0].coach-tap').isVisible());
    await tap('card0');
    await page.waitForSelector('[data-cmd=pickup]:visible');
    assert.deepEqual(await page.evaluate(()=>{const w=window.game.scene.getScene('world'); return [w.paused,...w.live().map(u=>u.name)];}),[false,'Kestrel']);
    await tap('pickup');
    await page.waitForFunction(()=>{const w=window.game.scene.getScene('world'); return !w.sim.crates.includes(w.tst.prize);});
    await check('Take cover',false);
    const destination = await page.evaluate(() => {
      const w = window.game.scene.getScene('world'), pin = w.ui.texts.approach;
      return {at:w.coach.at, time:w.sim.time, beacon:pin.visible && pin.text, edge:w.ui.W-pin.x,
        spotted:w.sim.teamSees('player',w.tst.one), selected:w.live().map(u=>u.name)};
    });
    assert.equal(destination.beacon,'A');
    assert.ok(destination.edge > 0 && destination.edge < 50 && !destination.spotted);
    assert.deepEqual(destination.selected,['Kestrel']);
    assert.equal(await page.locator('.coach-instruction span').innerText(),'Tap the gold ring to move Kestrel into cover.');
    assert.ok(await page.locator('.cover-focus [data-cmd=takeCover]').isVisible(),'the ground cue remains tappable');
    await tap('takeCover');
    await page.waitForFunction(() => window.game.scene.getScene('world').sim.player[0].path.length > 0);
    const moving = await page.evaluate(() => {
      const w = window.game.scene.getScene('world'), k = w.sim.player[0];
      return {x:k.dest.x,y:k.dest.y,paused:w.paused,time:w.sim.time};
    });
    assert.deepEqual([moving.x,moving.y,moving.paused],[destination.at.x,destination.at.y,false]);
    assert.ok(moving.time > destination.time);
    await check('Behind the Barricade',false);
    await page.waitForFunction(()=>document.querySelector('.coach-description')?.textContent.includes('which side'));
    const coverTip = await page.locator('.coach-description').innerText();
    assert.match(coverTip,/green arc.*which side.*legs and torso/);
    assert.doesNotMatch(coverTip,/tactical pause/i);
    const arrival=await page.evaluate(()=>{
      const w=game.scene.keys.world,k=w.sim.player[0];
      return [w.coach.coverCue,k.path.length,w.coach.shield===k,w.sim.teamSees('player',w.tst.one),
        w.ui.texts.approach.visible && w.ui.texts.approach.text];
    });
    assert.deepEqual(arrival,['arc',0,true,false,'A']);
    await page.waitForFunction(() => {
      const w = window.game.scene.getScene('world');
      return w.sim.contactHistory.seen.includes(w.tst.one.id) && !w.ui.texts.approach.visible;
    });
    assert.equal(await page.evaluate(()=>window.game.scene.getScene('world').paused),automatic,'first contact also applies in full cover');
    await page.waitForFunction(() => {
      const w = window.game.scene.getScene('world');
      return w.tst.step === 'coverContact' && !w.tst.look && !w.cameras.main.panEffect.isRunning;
    },null,{timeout:5000});
    const framing = await page.evaluate(() => {
      const w = window.game.scene.getScene('world'), cam = w.cameras.main, origin = w.toWorldPx(0,0);
      const box = document.querySelector('canvas').getBoundingClientRect(), scale = cam.zoom*box.width/cam.width;
      const top = document.querySelector('.coach').getBoundingClientRect().bottom;
      const bottom = document.querySelector('#combat footer').getBoundingClientRect().top;
      const visible = u => {
        const sprite = w.views.find(v=>v.u===u).low;
        const x = box.left+(sprite.x-origin.x)*scale, y = box.top+(sprite.y-origin.y)*scale;
        return x-36*scale>box.left && x+36*scale<box.right && y-80*scale>top && y+20*scale<bottom;
      };
      return [w.zoom,w.paused,visible(w.sim.player[0]),visible(w.tst.one)];
    });
    assert.deepEqual(framing,[.882,automatic,true,true],'Kestrel and the incoming tank fit between the HUD panels at fixed zoom');
    console.log('PASS cover contact framing',page.viewportSize().width);
    if (automatic) await tap('mode');
    await check('Incoming Fire',false);
    assert.ok(await page.locator('.coach-instruction').isHidden());
    // The second tank is a separate attack from the opposite side.
    await page.waitForFunction(()=>window.game.scene.getScene('world').coach?.part===8 &&
      window.game.scene.getScene('world').coach?.coverMark,null,{timeout:90000});
    if (await page.evaluate(()=>window.game.scene.getScene('world').paused)) {
      assert.ok(automatic);
      await check('Second Tank Spotted',true);
      assert.match(await page.locator('.coach-instruction span').innerText(), /gold ring.*Kestrel.*other side/);
      await tap('takeCover');
      await check('Switch Sides',true);
      assert.match(await page.locator('.coach').innerText(), /Execute/);
      await tap('mode');
    } else {
      // A player who waits to move still sees the exposed-side explanation.
      await check('Switch Sides',false);
      assert.match(await page.locator('.coach-description').innerText(), /clear shot/);
      assert.match(await page.locator('.coach-instruction span').innerText(), /gold ring/);
      await tap('takeCover');
    }
    await page.waitForFunction(()=>window.game.scene.getScene('world').tst.turned);
    assert.equal(await page.evaluate(()=>window.game.scene.getScene('world').coach?.text),'');
    console.log('PASS crossed to cover without a follow-up tip',page.viewportSize().width);
    assert.deepEqual(errors,[]);
  } catch (e) {
    console.error(await page.evaluate(()=>{const w = window.game.scene.getScene('world'), s = w.sim; return {time:s.time,crates:s.crates,loot:w.tst.loot,k:[s.player[0].x,s.player[0].y],sees:s.teamSees('player',s.enemies[1]),errors:localStorage.getItem('mc_errors')}}));
    console.error(errors,await page.locator('body').innerText());
    throw e;
  } finally { await page.close(); }
}
(async () => {
  const browser = await chromium.launch();
  try {
    await play(browser,false,true);
    await play(browser,true,false);
  } finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode=1;});
