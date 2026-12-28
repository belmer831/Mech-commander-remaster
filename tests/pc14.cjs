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
    await primary.tap();
    await page.locator('[data-a=equip]').waitFor();
    assert.deepEqual((await camp()).roster[1].loadout,[null,null,'lrm']);
    await world(()=>game.scene.keys.hangar.bastion?.cached);
    await screen('preview');
    await tap('equip');
    await page.locator('[data-a=pc-test]').waitFor();
    const equipped=await camp();
    assert.deepEqual(equipped.roster[1].loadout,[null,null,'pc14']);
    await screen('fitted');
    await tap('pc-test');
    const execute=page.getByRole('button',{name:'Execute orders and start time'});
    await execute.waitFor();
    await world(()=>game.scene.keys.world.paused && game.scene.keys.world.sim.enemies[0].name==='Warlord');
    await screen('plan');
    await execute.tap();
    await world(()=>game.scene.keys.world.sim.player.some(u=>u.weapons.some(w=>w.charge)));
    console.log('PASS  unlock, equip, order, charge');
    await world(()=>game.scene.keys.world.sim.player.some(u=>u.weapons.some(w=>w.charge && game.scene.keys.world.sim.tick-w.charge.start>=21)));
    await screen('charge');
    await world(()=>game.scene.keys.world.sim.enemies[0].overloadUntil);
    await screen('blast');
    await world(()=>game.scene.keys.world.views.some(v=>v.overloadLabel?.visible && v.u.overloadUntil-game.scene.keys.world.sim.tick<=27));
    await screen('overload');
    assert.deepEqual(await page.evaluate(()=>[...new Set(window.cues)]),['pc_charge','pc_blast','pc_arc']);
    await world(()=>!game.scene.keys.world.sim.enemies[0].overloadUntil);
    assert.deepEqual(await camp(),equipped);
    await page.getByRole('button',{name:'Exit simulator'}).tap();
    await page.locator('.garage-tabs').waitFor();
    await tap('research');
    await page.locator('[data-design=pc14]').tap();
    await primary.tap();
    await page.locator('[data-a=pc-test]').waitFor();
    await page.reload();
    await page.locator('[data-design=pc14]').waitFor();
    assert.deepEqual(await camp(),equipped);
    assert.deepEqual(errors,[]);
    console.log('PASS  live discharge, recovery, sandbox isolation, persistent loadout');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
