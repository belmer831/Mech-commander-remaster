// Serve the normal production build on 4173. Playwright exercises the actual
// ability and save path, independently of the comparison scene.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader']});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    const ready=async()=>{
      await p.waitForFunction(()=>window.game?.scene.keys.world?.views?.some(v=>v.u.name==='Warden'));
      await p.evaluate(()=>{
        game.loop.sleep();
        window.w=game.scene.keys.world;
        window.live=()=>game.textures.getTextureKeys().filter(k=>k.startsWith('warden-smoke-'));
        window.picture=()=>game.textures.get(live()[0]).getSourceImage().toDataURL();
      });
    };
    await p.goto(process.env.URL||'http://127.0.0.1:4173/');
    await require('./training-progress.cjs')(p);
    await p.tap('[data-a=missions]'); await p.tap('[data-a=deploy]');
    await ready();
    assert.deepEqual(await p.evaluate(()=>{
      const u=w.sim.player.find(v=>v.name==='Warden');
      const ok=w.sim.useAbility(u,u.x,u.y);
      w.handleEvents();w.render(0);
      const sm=w.sim.smokes[0],initial=picture(),duration=sm.t;
      w.setPaused(false);
      for(let i=0;i<20;i++)w.frame(i*100,100);
      w.setPaused(true);
      const snapshot=picture(),time=sm.t;
      w.frame(3000,100);w.saveNow();
      return [ok,duration,sm.r,time<duration,snapshot!==initial,time===sm.t,snapshot===picture(),live().length];
    }),[true,12,2.3,true,true,true,true,1]);
    await p.reload();
    await ready();
    assert.deepEqual(await p.evaluate(()=>{
      w.render(0);
      const sm=w.sim.smokes[0],restored=sm.t<12 && sm.t>0 && live().length===1 && w.paused;
      const u=w.sim.player.find(v=>v.name==='Warden');
      u.abT=0;
      w.sim.useAbility(u,u.x+1,u.y);w.handleEvents();w.render(0);
      const pair=live().length;
      sm.t=.01; w.sim.step();w.render(0);
      const single=live().length;
      w.sim.smokes[0].t=.01; w.sim.step();w.render(0);
      return [restored,pair,single,live().length,localStorage.getItem('mc_errors')];
    }),[true,2,1,0,null]);
    assert.deepEqual(errors,[]);
    console.log('PASS Warden cast, movement, Plan freeze, restored smoke, overlapping clouds and texture cleanup');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
