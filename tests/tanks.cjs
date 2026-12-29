// Run against a production preview with Playwright, as for first-contact.cjs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=(process.env.URL || 'http://localhost:4173/')+'?training=first-contact';

(async()=>{
  const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    await page.waitForFunction(()=>window.game?.scene.getScene('world')?.coach);
    await page.evaluate(()=>{
      const w=window.game.scene.getScene('world'),s=w.sim,h=s.enemies[1];
      if(h.name!=='Heavy tank'||w.seen(h))throw Error('expected hidden tutorial heavy');
      w.reviewHeld=true;
      const l=s.spawn({type:'tank',group:'light',x:h.x-2,y:h.y+2});
      l.name='Light tank';
      // Pose fixture only. Reveal the actors as well as the ground.
      s.vis.fill(1);s.playerSees=new Set(s.enemies);s.explored.fill(1);s.visVersion++;
    });
    await page.waitForFunction(()=>window.game.scene.getScene('world').views
      .filter(v=>v.tank && v.high.texture.key.startsWith('tank-pose-')).length===2);
    const results=await page.evaluate(()=>{
      const w=window.game.scene.getScene('world'),s=w.sim;
      const [h,l]=w.views.filter(v=>v.tank),heavy=h.u;
      const test=(ok,msg)=>{if(!ok)throw Error(msg)};
      const draw=dt=>{s.time+=dt; w.render(0)};
      const same=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<.001;
      const z=(v,name)=>v.tank.rig.local[v.tank.rig.model.id[name]*12+11];
      w.setZoom(1.7);draw(0);
      const corner={x:h.high.x+20,y:h.high.y-7},origin=w.toWorldPx(0,0),zoom=w.cameras.main.zoom;
      const tap=()=>w.unitAt((corner.x-origin.x)*zoom,(corner.y-origin.y)*zoom);
      test(tap()===heavy,'close zoom accepts taps on the hull beyond the default radius');
      for(const v of [h,l]){
        const {high,low,tank,u}=v;
        test(tank.rig.model.layout.label===u.name && !low.visible && high.visible && !v.shadow.visible,'model selection');
        test(high.displayWidth===144,'authored scale');
        const initial=tank.muzzle(),top=z(v,'Belt_A_Top');
        u.torso=u.ptorso=Math.PI/2;
        draw(.05);
        test(!same(initial,tank.muzzle()) && top===z(v,'Belt_A_Top'),'turret can turn independently');
        u.pface=u.face+=.04;
        draw(.05);
        test(Math.abs(z(v,'Belt_A_Top')+z(v,'Belt_B_Top'))<.001 && z(v,'Belt_A_Top')!==top,'counter-rotate on pivot');
        const wheel=tank.rig.model.id.Wheel_A_1*12+4,before=tank.rig.local[wheel];
        u.px=u.x-=.04;
        draw(.05);
        test(tank.rig.local[wheel]!==before,'wheel turns while driving');
      }
      test(h.tank.muzzle('Auto_Muzzle') && !l.tank.muzzle('Auto_Muzzle'),'only heavy has secondary barrel');
      const main=z(h,'Main_Recoil'),aux=z(h,'Auto_Recoil');
      s.fire(heavy,heavy.weapons[0],heavy.x,heavy.y+6,null);
      const p=s.projs[0];
      s.moveProj(p);w.handleEvents();draw(0);
      const shot=w.autocannon.flights.get(p.id);
      test(same(shot.origin,h.tank.muzzle()),'main launch socket');
      draw(.05);
      test(z(h,'Main_Recoil')<main-.23 && !same(shot.origin,h.tank.muzzle()),'main recoil and locked origin');
      const pose=h.tank.last;
      w.render(.1);
      test(h.tank.last===pose,'Plan reuses frozen pose');
      draw(.05);
      const bursts=()=>w.autocannon.flashes.filter(f=>f.support);
      test(bursts().length===1 && same(bursts()[0].origin,h.tank.muzzle('Auto_Muzzle')) && z(h,'Auto_Recoil')<aux,'support muzzle and recoil');
      draw(.11);
      test(bursts().length===2 && s.projs.length===1 && p.dmg===heavy.weapons[0].dmg,'one simulated attack');
      draw(.19);
      test(z(h,'Main_Recoil')===main && z(h,'Auto_Recoil')===aux,'return to rest');
      s.vis.fill(0);s.playerSees.clear();draw(.05);
      test(!h.high.visible && !h.low.visible && !h.shadow.visible && !h.tank.muzzle(),'hidden tank');
      test(tap()!==heavy,'no taps on a hidden tank');
      heavy.alive=false;draw(.05);
      test(h.high.visible && !h.low.visible && h.high.isTinted && h.high.texture.key.startsWith('tank-pose-'),'explored wreck');
      s.explored.fill(0);draw(.05);
      test(!h.high.visible,'unexplored wreck');
      return {labels:[l.u.name,h.u.name],errors:localStorage.getItem('mc_errors')};
    });
    assert.equal(results.errors,null);
    assert.deepEqual(errors,[]);
    console.log('PASS',results.labels,'drive, traverse, recoil, sockets, Plan, fog and wreck');
    await page.route('**/tanks/H1E.bin',r=>r.abort());
    await page.reload();
    await page.waitForFunction(()=>window.game?.scene.getScene('world')?.coach);
    assert.ok(await page.evaluate(()=>{
      const w=window.game.scene.getScene('world'),v=w.views.find(v=>v.tank);
      w.sim.vis.fill(1);w.sim.playerSees=new Set(w.sim.enemies);w.render(0);
      return v.high.visible && v.high.texture.key.startsWith('tturret_') &&
        v.low.visible && v.low.texture.key.startsWith('hull_') && v.shadow.visible;
    }));
    assert.deepEqual(errors,[]);
    console.log('PASS original sprites if mesh fails to load');
    await page.close();
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
