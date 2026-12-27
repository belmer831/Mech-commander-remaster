// Build and serve dist on 4173. Set CHROME to a Chromium binary if needed.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.URL || 'http://127.0.0.1:4173/';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,
    args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await page.addInitScript(()=>{
      if(location.search.includes('v=7'))localStorage.setItem('mech-proto-mission-v1','preserve');
    });

    // Drive the same scene clock in fixed increments to inspect individual
    // bursts even on software WebGL. Each checkpoint renders a real frame.
    const open=async version=>{
      await page.goto(base+'?vfx=bastion&v='+version);
      await page.waitForFunction(()=>window.game?.scene.keys.world?.ready,null,{timeout:45000});
      await page.evaluate(()=>{
        game.loop.sleep();
        window.field=game.scene.keys.world;
        window.now=performance.now();
      });
    };
    const tap=name=>page.tap('#bastion-field [data-action='+name+']');
    const advance=t=>page.evaluate(target=>{
      const s=window.field;
      for(let step=0;step<600 && s.age<target-.00001;step++){
        const ms=Math.min(50,1000*(target-s.age)/s.speed);
        s.update(now+=ms,ms);
        if(s.paused)break;
      }
      game.step(now,0);
      const loss=s.losses.filter(l=>!!l.fx);
      return {
        age:s.age, speed:s.speed, hidden:s.message.hidden, message:s.message.textContent,
        motion:s.motion, camera:[s.cameras.main.scrollX,s.cameras.main.scrollY],
        pilots:s.losses.filter(l=>l.pilot.visible).length,
        parts:loss.map(l=>l.fx.fragments.length),
        remaining:loss.map(l=>l.v.hunter.visibleTriangles?.reduce((sum,r)=>sum+r[1],0)),
        sparks:loss.map(l=>l.fx.sparks.length),
        chips:loss.map(l=>l.fx.chips.length),
        clouds:loss.map(l=>l.fx.cloud?.alpha),
        trajectories:loss.map(l=>l.fx.fragments.map(f=>[f.x,f.y,f.z,f.vx,f.vy,f.vz,f.angle])),
        volumes:game.textures.getTextureKeys().filter(key=>key.startsWith('reactor-volume-')).length,
        // Look only at the crown above the wreck, excluding the lingering smoke.
        coverage:loss.map(l=>{
          const data=l.fx.choreo?.pixels?.data;
          if(!data)return 0;
          let n=0;
          for(let i=3;i<208*144*4;i+=4)if(data[i]>80)n++;
          return n;
        }),
        landed:loss.every(l=>l.fx.fragments.every(f=>f.landed&&f.z===0)),
        positions:loss.map(l=>l.fx.fragments.map(f=>Math.round(f.x-l.fx.x))),
        textures:game.textures.getTextureKeys().filter(t=>t.includes('-fragment-')).length,
        map:s.sim.map.theme, dead:loss.filter(l=>!l.v.u.alive).length,
        restored:s.losses.every(l=>!l.v.hunter.visibleTriangles&&l.v.u.alive)
      };
    },t);
    await open(6);
    await tap('friendly');
    for(const t of [1.45,1.55,1.68,1.72])await advance(t);
    const reference=await advance(2.16);
    assert.deepEqual(reference.sparks,[215]);
    assert.deepEqual(reference.chips,[26]);
    assert.deepEqual(reference.clouds,[1]);
    assert.equal(reference.volumes,0);
    await open(7);
    assert.equal(await page.evaluate(()=>game.textures.exists('reactor-cel')||game.textures.exists('reactor-studies')),false);
    assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('/reactorStudies-'))),false);
    await tap('friendly');
    const ready=await advance(1.45);
    assert.equal(ready.map,'desert');
    assert.deepEqual(ready.parts,[0]);
    assert.equal(ready.pilots,1);
    const a=await advance(1.55), b=await advance(1.68);
    assert.deepEqual(a.parts,[6]);
    assert.deepEqual(b.parts,[13]);
    assert.equal(b.dead,0);
    assert.ok(b.hidden);
    assert.deepEqual(b.camera,ready.camera);
    const hit=await advance(1.72);
    assert.equal(hit.message,'Bastion lost');
    assert.ok(!hit.hidden&&hit.dead===1);
    assert.notDeepEqual(hit.camera,ready.camera);
    assert.deepEqual(hit.parts,[22]);
    await tap('pause');
    assert.equal((await advance(2)).age,hit.age);
    await tap('pause');
    const peak=await advance(2.16);
    assert.deepEqual(peak.camera,ready.camera);
    assert.deepEqual(peak.parts,[25]);
    assert.deepEqual(peak.remaining,[9092]);
    assert.deepEqual(peak.sparks,[145]);
    assert.deepEqual(peak.chips,[19]);
    assert.deepEqual(peak.trajectories,reference.trajectories);
    assert.equal(peak.volumes,1);
    assert.ok(peak.coverage[0]>3800);
    console.log('PASS same 25 armor trajectories as V6, thinner sparks and chips, live cloud without atlases');
    await page.screenshot({path:'/tmp/bastion-v7-friendly.png'});
    const wreck=await advance(5);
    assert.ok(wreck.hidden&&wreck.landed&&wreck.pilots===0);
    assert.deepEqual(wreck.coverage,[0]);
    await page.screenshot({path:'/tmp/bastion-v7-wreck.png'});
    console.log('PASS staged armor, pilot, synchronized rupture, pause, cap and wreck');
    await tap('speed'); await tap('motion'); await tap('both');
    const reset=await advance(.2);
    assert.equal(reset.speed,.5);
    assert.equal(reset.textures,0);
    assert.equal(reset.volumes,0);
    assert.ok(reset.restored);
    const pair=await advance(1.72);
    assert.equal(pair.pilots,2);
    assert.ok(!pair.motion&&!pair.hidden);
    assert.match(pair.message,/Bastion lost.*Hostile Bastion destroyed/);
    assert.deepEqual(pair.camera,ready.camera);
    const pairPeak=await advance(2.17);
    assert.deepEqual(pairPeak.parts,[25,25]);
    assert.equal(pairPeak.textures,50);
    assert.equal(pairPeak.volumes,2);
    assert.ok(pairPeak.coverage.every(n=>n>3800));
    assert.notEqual(pairPeak.coverage[0],pairPeak.coverage[1]);
    assert.notDeepEqual(pairPeak.positions[0],pairPeak.positions[1]);
    await page.screenshot({path:'/tmp/bastion-v7-both.png'});
    await tap('speed');await tap('hostile');
    const restart=await advance(.25);
    assert.equal(restart.textures,0);
    assert.equal(restart.volumes,0);
    const hostile=await advance(1.74);
    assert.equal(hostile.message,'Hostile Bastion destroyed');
    assert.equal(hostile.dead,1);
    assert.ok((await advance(11.75)).landed);
    await tap('replay');
    assert.ok((await advance(.15)).restored);
    assert.equal(await page.evaluate(()=>localStorage.getItem('mech-proto-mission-v1')),'preserve');
    console.log('PASS half speed, shake/flash off, simultaneous losses, hostile loss, replay, save isolation');
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize({width:844,height:390});
    await page.reload();
    await page.waitForFunction(()=>window.game?.scene.keys.world?.ready,null,{timeout:45000});
    assert.equal(await page.getAttribute('#bastion-field [data-action=motion]','aria-pressed'),'false');
    await page.tap('[data-action=both]');
    await page.waitForFunction(()=>game.scene.keys.world.age>=1.72);
    await page.screenshot({path:'/tmp/bastion-v7-landscape.png',scale:'css'});
    await page.goto(base+'?vfx=bastion&v=5');
    await page.waitForFunction(()=>window.game?.scene.keys.destructionLab?.hunter?.modelReady,null,{timeout:45000});
    assert.equal(await page.locator('#bastion-field').count(),0);
    // A saved mission intentionally bypasses the hangar on normal entry.
    await page.evaluate(()=>localStorage.removeItem('mech-proto-mission-v1'));
    await page.goto(base);
    await page.waitForSelector('[data-a=missions]');
    assert.equal(await page.locator('#bastion-field,#destruction-lab-ui').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS reduced motion, landscape, V5 and regular hangar');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
