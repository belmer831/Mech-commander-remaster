// Production build. Exercise the same touch controls used for an opt-in on a fresh phone.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  try{
    const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
    const errors=[];
    const samples=Object.fromEntries(['pc_charge','pc_arc','pc_blast'].map(name=>[
      require('node:fs').statSync('src/assets/sfx/'+name+'.mp3').size,name
    ]));
    await page.addInitScript(samples=>{
      const names=new WeakMap(),decode=AudioContext.prototype.decodeAudioData,start=AudioBufferSourceNode.prototype.start;
      window.cues=[];
      AudioContext.prototype.decodeAudioData=function(bytes,...args){
        const name=samples[bytes.byteLength], pending=decode.call(this,bytes,...args);
        if(name)pending.then(buffer=>names.set(buffer,name));
        return pending;
      };
      AudioBufferSourceNode.prototype.start=function(...args){
        const name=names.get(this.buffer);
        if(name)window.cues.push(name);
        return start.apply(this,args);
      };
    },samples);
    page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack?.slice(0,400));});
    page.setDefaultTimeout(30000);
    const screen=async name=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+'.png'});};
    const tap=key=>page.tap('button[data-a="'+key+'"]');
    const camp=()=>page.evaluate(()=>window.__camp());
    const world=fn=>page.waitForFunction(fn,null,{timeout:120000});
    const url=process.env.URL||'http://127.0.0.1:4173/';
    await page.goto(url+'?lab=pc14');
    await page.locator('[data-design=pc14]').waitFor();
    await screen('lab');
    await page.tap('[data-design=pc14]');
    const primary=page.locator('dialog.s3 .primary');
    await primary.waitFor();
    assert.match(await primary.innerText(),/Unlock PC-14 \+ Bastion/i);
    await page.locator('dialog.s3 canvas').first().waitFor({state:'visible'});
    await screen('details');
    assert.match(await page.locator('dialog.s3 .details').innerText(),/117/);
    await primary.tap();
    await page.locator('[data-a=fit][data-v=pc14]').waitFor();
    assert.deepEqual((await camp()).roster[1].loadout,[null,null,'lrm']);
    await world(()=>game.scene.keys.hangar.bastion?.cached);
    await screen('preview');
    await page.tap('[data-a=fit][data-v=pc14]');
    await page.locator('.s3-refit [data-a=remove]').waitFor();
    assert.equal(await page.getByRole('button',{name:/sandbox/i}).count(),0);
    assert.match(await page.locator('.weapons [data-weapon=pc14]').innerText(),/117 dmg/i);
    const equipped=await camp();
    assert.deepEqual(equipped.roster[1].loadout,[null,null,'pc14']);
    await screen('fitted');
    await tap('back-bay');
    await tap('missions');
    await page.getByRole('button',{name:/Test PC-14/i}).tap();
    const execute=page.getByRole('button',{name:'Execute orders and start time'});
    await execute.waitFor();
    await world(()=>game.scene.keys.world.paused && game.scene.keys.world.sim.enemies[0].name==='Warlord');
    await screen('plan');
    await execute.tap();
    await world(()=>game.scene.keys.world.sim.player.some(u=>u.weapons.some(w=>w.charge)));
    console.log('PASS  unlock, equip, order, charge');
    await world(()=>game.scene.keys.world.views.some(v=>v.hunter?.intake?.image.visible && v.hunter.paintedCharge>=.55));
    assert.ok(await page.evaluate(()=>{
      const v=game.scene.keys.world.views.find(v=>v.u.name==='Bastion');
      const image=v.hunter.intake.image,tip=v.hunter.muzzle('energy',2);
      return image.depth>v.high.depth && image.depth<v.high.depth+1 &&
        Math.hypot(image.x-v.high.x-tip.x,image.y-v.high.y-tip.y)<.001;
    }),'charge tracks the live socket at the depth of the chassis');
    await screen('charge');
    await world(()=>game.scene.keys.world.sim.enemies[0].overloadUntil);
    await screen('blast');
    await world(()=>game.scene.keys.world.views.some(v=>v.overloadLabel?.visible && v.u.overloadUntil-game.scene.keys.world.sim.tick<=27));
    assert.ok(await page.evaluate(()=>{
      const w=game.scene.keys.world, target=w.views.find(v=>v.u.name==='Warlord');
      const contacts=target.hunter.contactsForOverload();
      return contacts?.every(p=>p.foot.y>p.knee.y && p.knee.y>p.shoulder.y) && target.overloadLabel.alpha===1 &&
        w.fields.slots.some(s=>s.image.visible && s.stamp.startsWith(target.u.id+':'));
    }), 'the energized joints and status belong to the disabled Warlord');
    await screen('overload');
    assert.deepEqual(await page.evaluate(()=>[...new Set(window.cues)]),['pc_charge','pc_blast','pc_arc']);
    await world(()=>!game.scene.keys.world.sim.enemies[0].overloadUntil);
    assert.ok(await page.evaluate(()=>game.scene.keys.world.fields.slots.every(s=>!s.image.visible)));
    assert.ok(await page.evaluate(()=>!game.scene.keys.world.views.some(v=>v.hunter?.intake?.image.visible)));
    assert.deepEqual(await camp(),equipped);
    await page.getByRole('button',{name:'Exit simulator'}).tap();
    await page.locator('.garage-tabs').waitFor();
    assert.ok(await page.evaluate(()=>!game.textures.getTextureKeys().some(k=>k.startsWith('pc14-field-'))));
    await tap('research');
    await page.locator('[data-design=pc14]').tap();
    await primary.tap();
    await page.locator('.s3-refit [data-a=remove]').waitFor();
    assert.equal(await page.getByRole('button',{name:/sandbox/i}).count(),0);
    await page.reload();
    await page.locator('[data-design=pc14]').waitFor();
    assert.deepEqual(await camp(),equipped);
    console.log('PASS  live discharge, recovery, sandbox isolation, persistent loadout');

    // The ordinary simulator and its Watch → Fight transition must match the shortcut.
    await tap('missions');
    await tap('sim-setup');
    const manifest=page.locator('.sim-manifest');
    for(const mission of ['last','column','radar','sentry']){
      await page.tap('[data-mission="'+mission+'"]');
      assert.match(await manifest.innerText(),/Bastion\s*PC-14 Particle Cannon/);
      assert.doesNotMatch(await manifest.innerText(),/Warden/);
    }
    await manifest.scrollIntoViewIfNeeded();
    await screen('simulator-loadout');
    const verifyGarage=async()=>{
      await page.locator('#combat [data-cmd=sim-set]').waitFor();
      await world(()=>game.scene.keys.world.views.some(v=>v.u.name==='Bastion'&&v.hunter?.modelReady));
      assert.deepEqual(await page.evaluate(()=>game.scene.keys.world.sim.player.map(u=>
        [u.name,u.weapons.map(g=>g.itemId),u.hp===u.maxHp])),
        equipped.roster.map(m=>[m.chassis,m.loadout.filter(Boolean),true]));
    };
    await page.tap('[data-run]');
    await verifyGarage();
    await screen('sentry-line');
    await page.tap('[data-cmd=sim-set]');
    await page.tap('[data-mission=radar]');
    await page.tap('[data-watch]');
    await page.tap('[data-cmd=sim-fight]');
    await verifyGarage();
    await page.tap('[data-cmd=sim-exit]');
    await page.locator('.garage-tabs').waitFor();
    assert.deepEqual(await camp(),equipped);
    assert.deepEqual(errors,[]);
    console.log('PASS  simulator previews, scored Sentry Line and Cut the Signal after Watch');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
