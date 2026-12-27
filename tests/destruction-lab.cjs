const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await page.goto('http://127.0.0.1:4173/?vfx=bastion&v=4');
    await page.waitForFunction(()=>game.scene.keys.destructionLab?.hunter?.modelReady,{},{timeout:40000});
    await page.screenshot({path:'/tmp/bastion-fx-ready.png'});
    await page.click('[data-action=motion]');
    await page.click('[data-action=friendly]');
    await page.waitForFunction(()=>game.scene.keys.destructionLab?.effect?.age>0.3);
    await page.click('[data-action=pause]');
    let info=await page.evaluate(()=>{const s=game.scene.keys.destructionLab;return {age:s.effect.age,parts:s.effect.fragments.map(f=>({name:f.image.name,w:f.image.width,h:f.image.height,x:f.image.x,y:f.image.y,z:f.z})),sparks:s.effect.sparks.length,chips:s.effect.chips.length,remaining:s.hunter.visibleTriangles.reduce((a,r)=>a+r[1],0),cloud:s.effect.cloud.frame.name,alive:s.unit.alive,status:s.status.textContent}});
    console.log(info);assert.equal(info.parts.length,25);assert.equal(info.sparks,176);assert.equal(info.chips,24);assert.ok(info.remaining<10000);assert.ok(info.parts.some(p=>p.z>115)&&info.parts.some(p=>Math.abs(p.x)>95));assert.ok(Number(info.cloud)>0);assert.equal(info.alive,false);assert.equal(info.status,'BASTION LOST');
    await page.screenshot({path:'/tmp/bastion-fx-blast.png'});
    await page.waitForTimeout(350);assert.equal(await page.evaluate(()=>game.scene.keys.destructionLab.effect.age),info.age);
    await page.click('[data-action=pause]');
    await page.waitForFunction(()=>game.scene.keys.destructionLab.effect.age>3.5);
    await page.screenshot({path:'/tmp/bastion-fx-wreck.png'});
    assert.equal(await page.evaluate(()=>game.scene.keys.destructionLab.effect.fragments.every(f=>f.landed&&f.z===0)),true);
    await page.click('[data-action=reset]');
    assert.equal(await page.evaluate(()=>!game.scene.keys.destructionLab.effect&&game.scene.keys.destructionLab.unit.alive&&!game.scene.keys.destructionLab.hunter.visibleTriangles),true);
    await page.click('[data-action=hostile]');
    await page.waitForFunction(()=>game.scene.keys.destructionLab?.effect?.age>0.2);
    assert.equal(await page.locator('.labstatus').textContent(),'HOSTILE DESTROYED');
    // The V5 alternatives have visibly different fracture schedules, not just different colors.
    for(const [mode,waves,particles,firstPeak,firstLimit] of [['cookoff',4,222,.39,6],['vortex',3,178,.27,11],['rupture',2,192,.12,25]]){
      await page.click('[data-study='+mode+']');
      assert.equal(await page.locator('[data-study='+mode+']').getAttribute('aria-pressed'),'true');
      await page.click('[data-action=friendly]');
      await page.waitForFunction(()=>game.scene.keys.destructionLab?.effect?.age>0);
      const early=await page.evaluate(()=>{const e=game.scene.keys.destructionLab.effect;return {parts:e.fragments.length,waves:e.waveIndex}});
      assert.ok(early.parts>0&&early.parts<=firstLimit,JSON.stringify({mode,early}));
      await page.waitForFunction(target=>{const lab=game.scene.keys.destructionLab;if(lab?.effect?.age>target){lab.hold=true;return true;}return false;},firstPeak);
      await page.screenshot({path:'/tmp/bastion-v5-'+mode+'.png'});
      const visible=await page.evaluate(()=>game.scene.keys.destructionLab.effect.choreo.sprites.filter(s=>s.image.visible).length);
      assert.ok(visible>0);
      await page.evaluate(()=>{game.scene.keys.destructionLab.hold=false});
      await page.waitForFunction(()=>game.scene.keys.destructionLab.effect.age>3.0);
      const result=await page.evaluate(()=>{const l=game.scene.keys.destructionLab,e=l.effect;return {parts:e.fragments.length,waves:e.waveIndex,sparks:e.sparks.length,remaining:l.hunter.visibleTriangles.reduce((a,r)=>a+r[1],0),landed:e.fragments.every(f=>f.landed)}});
      console.log('V5 '+mode,early,result);
      assert.equal(result.parts,25);assert.equal(result.waves,waves);assert.equal(result.sparks,particles);assert.equal(result.remaining,9092);assert.equal(result.landed,true);
      await page.click('[data-action=reset]');
      assert.ok(await page.evaluate(()=>!game.scene.keys.destructionLab.hunter.visibleTriangles));
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: real mesh, 25 smaller shards, 176 sparks, 24 chips, structural wreck, illustrated cel atlas, pause, landing, reset, hostile status, no runtime errors');
    await page.goto('http://127.0.0.1:4173/');
    await page.waitForSelector('[data-a=missions]');
    assert.equal(await page.locator('#destruction-lab-ui').count(),0);
    console.log('PASS: normal entry still opens hangar');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
