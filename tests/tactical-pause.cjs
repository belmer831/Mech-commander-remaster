// Serve the production build on 4173. Use a fresh phone context, real taps
// and the campaign's actual fog of war, time controls and order queues.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const base = process.env.URL || 'http://127.0.0.1:4173/';
(async () => {
  const b = await chromium.launch({executablePath:process.env.CHROME,
    args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    const p = await b.newPage({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const errors = [];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    const tap = selector=>p.tap(selector);
    const ready = ()=>p.waitForFunction(()=>window.game?.scene.keys.world?.views?.filter(v=>v.hunter?.modelReady).length===3);
    await p.goto(base);
    await tap('[data-a=settings]');
    await tap('[data-a=tactical][data-v=off]');
    await p.reload();
    await tap('[data-a=settings]');
    assert.equal(await p.getAttribute('[data-a=tactical][data-v=off]','aria-pressed'),'true');
    await tap('[data-a=tactical][data-v=on]');
    await tap('button[data-a=close]');
    await tap('[data-a=deploy]');
    await ready();
    const others = await p.evaluate(()=>{
      window.w=game.scene.keys.world;
      window.s=w.sim;
      window.units=s.player;
      window.target=s.enemies[0];
      w.groupMove(8.5,22.5);
      w.groupMove(9.5,21.5);
      s.plan(units[0],{k:'ability',x:8.5,y:20.5});
      return units.slice(1).map(u=>[u.path,u.queue]);
    });
    const clear = '[aria-label="Clear Warden orders"]';
    await tap(clear);
    assert.deepEqual(await p.evaluate(()=>{
      const u=units[0];
      return [u.order,u.path.length,u.queue.length,u.wps.length,w.planned.has(u),
        w.selected.map(m=>m.name),units.slice(1).map(m=>[m.path,m.queue])];
    }),['idle',0,0,0,false,['Warden'],others]);
    // A fresh tap must begin a new route. The previous route cannot be extended.
    await p.evaluate(()=>w.groupMove(4.5,23.5));
    await p.waitForSelector(clear+':not([hidden])');
    assert.equal(await p.evaluate(()=>units[0].wps.length),0);
    await p.evaluate(()=>{
      w.cameras.main.centerOn(w.views[0].high.x-500,w.views[0].high.y-250);
      Object.assign(target,{x:7.5,px:7.5,y:22.5,py:22.5});
    });
    await tap('[data-cmd=mode]');
    await p.waitForFunction(()=>w.paused&&w.contact===target&&!w.cameras.main.panEffect.isRunning);
    await p.waitForSelector('#combat.plan.contact');
    assert.deepEqual(await p.evaluate(()=>{
      const cam=w.cameras.main, v=w.views.find(v=>v.u===target);
      return [s.tick,cam.worldView.contains(v.high.x,v.high.y),w.selected.length,
        units.every(u=>u.path.length>0),s.contactHistory.seen.includes(target.id)];
    }),[1,true,1,true,true]);
    await p.evaluate(()=>Object.assign(s.enemies[1],{x:9.5,px:9.5,y:24.5,py:24.5}));
    await tap('[data-cmd=mode]');
    await p.waitForFunction(()=>s.time>.4);
    assert.deepEqual(await p.evaluate(()=>[w.paused,w.contact,s.contactHistory.seen.includes(s.enemies[1].id),
      document.querySelectorAll('.clear-orders:not([hidden])').length]),[false,null,true,0]);
    await tap('[data-cmd=menu]');
    await tap('[data-cmd=tactical]');
    assert.equal(await p.evaluate(()=>w.tacticalPause),false);
    await p.evaluate(()=>w.saveNow());
    await p.reload();
    await ready();
    assert.deepEqual(await p.evaluate(()=>{
      const w=game.scene.keys.world;
      return [w.paused,w.tacticalPause,w.contact,w.sim.contactHistory.seen.includes(w.sim.enemies[0].id)];
    }),[true,false,null,true]);
    assert.deepEqual(errors,[]);
    assert.equal(await p.evaluate(()=>localStorage.getItem('mc_errors')),null);
    console.log('PASS settings, individual clear, fresh route, offscreen discovery, preserved orders, reinforcement, resume');
  } finally { await b.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
