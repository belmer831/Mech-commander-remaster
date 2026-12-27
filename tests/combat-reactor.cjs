// Serve a production build on 4173. Requires Playwright and WebGL.
// Lethal hits are injected into the real mission sim in a fresh browser context.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.URL||'http://127.0.0.1:4173/';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,
    args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    const errors=[];
    const p=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    const ready=async()=>{
      await p.waitForFunction(()=>window.game?.scene.keys.world?.views?.filter(v=>v.u.team==='player'&&v.hunter?.modelReady).length===3,
        null,{timeout:45000});
      await p.evaluate(()=>{
        game.loop.sleep();
        window.w=game.scene.keys.world;
        window.tm=performance.now();
        // Enemy Jackals now use the articulated renderer too.
        window.rigs=w.views.filter(v=>v.u.team==='player'&&v.hunter);
        window.resources=()=>game.textures.getTextureKeys().filter(k=>/fragment-|reactor-volume-/.test(k));
        window.frame=ms=>game.step(tm+=ms,0);
      });
    };
    const clean=async()=>{
      assert.deepEqual(errors,[]);
      assert.equal(await p.evaluate(()=>localStorage.getItem('mc_errors')),null);
    };
    // On page hide the game autosaves the final state. Restore the captured
    // one-loss snapshot before boot rather than resuming the triple kill.
    await p.addInitScript(()=>{
      const saved=sessionStorage.getItem('reactor-test');
      if(saved) {
        sessionStorage.removeItem('reactor-test');
        localStorage.clear();
        if(saved!=='reset')localStorage.setItem('mech-proto-mission-v1',saved);
      }
    });
    await p.goto(base);
    await require('./training-progress.cjs')(p);
    await p.tap('[data-a=missions]'); await p.tap('[data-a=deploy]');
    await ready();
    const result=await p.evaluate(()=>{
      w.cameras.main.centerOn(rigs[0].high.x,rigs[0].high.y-40);
      frame(10);
      w.sim.events.length=0;
      // Save after the first fatal hit to check resume separately from the triple kill.
      for(const [i,{u}] of rigs.entries()){
        w.sim.damage(u,10000,'t');
        if(!i){
          w.saveNow();
          sessionStorage.setItem('reactor-test',localStorage.getItem('mech-proto-mission-v1'));
        }
      }
      w.handleEvents();
      w.setPaused(true);w.updateReactors(.25);
      const paused=rigs.map(v=>v.reactor.age);
      w.setPaused(false);w.speed=.5;w.updateReactors(.2);
      const halfSpeed=rigs.map(v=>v.reactor.age/v.reactor.profile.rate);
      w.speed=1;frame(200);
      const pilots=w.children.list.filter(o=>o.name==='pilot'&&o.visible).length;
      for(let i=0;i<12;i++){w.updateReactors(.05);frame(50)}
      const stats=rigs.map(({u,reactor:r,hunter:h})=>[u.name,r.profile.size,r.fx.fragments.length,
        h.visibleTriangles.reduce((n,range)=>n+range[1],0)]);
      w.ui.toast('Heat warning');
      frame(50);
      const message=w.ui.texts.reactor;
      const toast=document.querySelector('#combat .notice').getBoundingClientRect();
      const gap=message.y*innerHeight/w.ui.H-toast.bottom;
      return {paused,halfSpeed,pilots,stats,gap,toast:toast.height,visible:message.visible,notice:message.text,impulse:w.lastImpulse,
        volumes:w.children.list.filter(o=>o.name==='reactor-volume'&&o.visible).length};
    });
    console.log('Campaign',result);
    assert.deepEqual(result.paused,[0,0,0]);
    assert.ok(result.halfSpeed.every(t=>Math.abs(t-.1)<1e-6));
    assert.equal(result.pilots,3);
    assert.equal(result.volumes,3);
    assert.ok(result.toast>0&&result.gap>0);
    assert.ok(result.visible&&result.impulse>0);
    for(const [name,size,count,triangles] of result.stats) {
      const [scale,max,remaining]={Kestrel:[.70,14,10788],Warden:[.84,18,9292],Bastion:[1,25,9092]}[name];
      assert.equal(size,scale);
      assert.ok(count>=max-4&&count<=max);
      assert.equal(triangles,remaining);
      assert.ok(result.notice.includes(name.toUpperCase()));
    }
    assert.deepEqual(await p.evaluate(()=>{
      for(let i=0;i<101;i++)w.updateReactors(.1);
      frame(10100);
      return [resources(),rigs.some(v=>v.reactor),w.children.list.some(o=>o.name==='pilot'),w.ui.texts.reactor.visible];
    }),[[],false,false,false]);
    await clean();

    await p.reload();
    await ready();
    assert.deepEqual(await p.evaluate(()=>{
      frame(50);
      const wreck=rigs.filter(v=>!v.u.alive);
      return [wreck.length,wreck[0]?.wreckMasked,!!wreck[0]?.hunter.visibleTriangles,resources(),w.paused];
    }),[1,true,true,[],true]);
    await clean();
    console.log('Save restored a stripped wreck without replay');
    await p.evaluate(()=>sessionStorage.setItem('reactor-test','reset'));

    await p.goto(base);
    await p.tap('[data-a=missions]'); await p.tap('[data-a=training]');
    await p.tap('#sbx [data-a=go]');
    await p.waitForSelector('#combat .coach:not([hidden])');
    await p.evaluate(()=>{
      window.w=game.scene.keys.world;
      // Exercise the tutorial's actual reinforcement definition and loadout.
      w.sim.enemies.find(u=>u.kind==='tank').alive=false;
      w.tst.solo=2;
      w.tut.track(w.sim,w.tst);
      w.sim.units.find(u=>u.name==='Bastion').rise=0;
      w.sim.events.length=0;
    });
    await p.waitForFunction(()=>w.views.some(v=>v.u.name==='Bastion'&&v.hunter?.modelReady));
    const arms=await p.evaluate(()=>{
      game.loop.sleep();
      const b=w.views.find(v=>v.u.name==='Bastion');
      w.sim.kill(b.u);w.handleEvents();w.setPaused(false);
      for(let i=0;i<13;i++)w.updateReactors(.05);
      const parts=b.reactor.fx.fragments.map(f=>f.source);
      w.ui.toHangar();game.loop.wake();
      return parts;
    });
    console.log('First Contact',arms.length,'fragments from the missile-only loadout');
    assert.ok(arms.some(s=>s.includes('missile rack')));
    assert.ok(!arms.some(s=>/gun (barrel|mount)/.test(s)));
    await p.waitForSelector('[data-a=missions]');
    assert.deepEqual(await p.evaluate(()=>game.textures.getTextureKeys().filter(k=>/fragment-|reactor-volume-/.test(k))),[]);
    await clean();

    await p.emulateMedia({reducedMotion:'reduce'});
    await p.goto(base);
    // The First Contact reset cleared the three-mech roster that ready() expects.
    await require('./training-progress.cjs').fullRoster(p);
    await p.evaluate(()=>{
      localStorage.setItem('mech-proto-mission-id','sandbox');
      const h=game.scene.keys.hangar;
      h.scene.start('world');h.scene.launch('ui');
    });
    await ready();
    const end=await p.evaluate(()=>{
      const enemy=w.views.find(v=>v.u.team==='enemy');
      w.setPaused(false);w.sim.events.length=0;
      w.sim.kill(enemy.u);w.handleEvents();
      const mech=rigs[0];
      w.sim.kill(mech.u);w.sim.finish('lose');w.handleEvents();
      const pan=w.cameras.main.panEffect.isRunning;
      for(let i=0;i<24;i++)w.updateReactors(.05);
      return [w.mission,enemy.u.name,!!enemy.reactor,w.finale,w.slow,pan,mech.reactor.age,w.lastImpulse,w.reactorNotice];
    });
    console.log('Sandbox, reduced motion and finale',end);
    assert.deepEqual(end.slice(0,6),['sandbox','Warlord',false,true,.35,true]);
    assert.ok(end[6]>.35&&end[6]<.55&&end[7]<0&&end[8].endsWith(' LOST'));
    await clean();
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
