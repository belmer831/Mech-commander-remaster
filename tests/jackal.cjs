// Run with Playwright against a production preview. Use the mission's own gate spawns.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=(process.env.URL || 'http://localhost:4173/')+'?training=first-contact';

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    await page.goto(url);
    await page.waitForFunction(()=>window.game?.scene.getScene('world')?.coach);
    await page.evaluate(()=>{
      const w=window.game.scene.getScene('world'),s=w.sim,st=w.tst;
      w.reviewHeld=true;
      Object.assign(st,{prep:true,ready:true,eta:0});
      s.time=15;
      const track=()=>w.tut.track(s,st);
      track();
      const tanks=s.enemies.filter(e=>e.group==='wave' && e.kind==='tank');
      if(tanks.length!==2)throw Error('gate tanks');
      for(const u of tanks)u.alive=false;
      track();
      s.time+=6.1;track();
      const j=s.enemies.find(e=>e.name==='Jackal' && e.group==='wave');
      if(!j || !s.enemies.some(e=>e.name==='Raider' && e.group==='wave'))throw Error('final wave');
      // Move inside the gate and expose the battlefield for deterministic rendering.
      Object.assign(j,{x:16.5,px:16.5,y:24.5,py:24.5,face:1.38,pface:1.38,torso:1.38,ptorso:1.38});
      // Pose fixture only. Reveal the actors as well as the ground.
      s.vis.fill(1);s.playerSees=new Set(s.enemies);s.explored.fill(1);s.visVersion++;
      w.render(0);
    });
    await page.waitForFunction(()=>window.game.scene.getScene('world').views
      .find(v=>v.u.name==='Jackal')?.hunter?.modelReady);
    await page.evaluate(()=>{
      window.game.loop.sleep();
      const w=window.game.scene.getScene('world'),s=w.sim;
      const v=w.views.find(q=>q.u.name==='Jackal'),h=v.hunter,j=v.u;
      const check=(ok,msg)=>{if(!ok)throw Error(msg)};
      w.reviewHeld=w.briefing=w.paused=false;w.alpha=1;
      const draw=(dt=.08)=>{s.time+=dt;w.fxNow+=dt*1000;w.updateReactors(dt);w.render(dt)};
      draw();
      check(v.high.visible && !v.low.visible && !v.shadow.visible && h.asset==='jackal/g2','articulated pose');
      check(w.views.find(q=>q.u.name==='Raider').hunter?.asset==='raider/r16c','distinct Raider rig');
      const id=h.rig.model.id;
      const offset=i=>h.muzzle('energy',i);
      const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
      check(distance(offset(0),offset(1))>5,'two laser sockets');
      const start=offset(0);
      j.torso=j.ptorso+=.45;draw();
      check(distance(start,offset(0))>1,'torso tracking');
      const z=i=>h.rig.local[12*(i?id.R_Laser:id.L_Laser)+11];
      for(const i of [0,1]){
        const before=z(i),other=z(1-i);
        s.fire(j,j.weapons[i],j.x,j.y+6,null);
        w.handleEvents();draw(.06);
        check(w.beams.some(b=>b.source===v && b.arm===i && b.punch?.hostile),'enemy beam on arm '+i);
        check(z(i)<before && Math.abs(z(1-i)-other)<.001,'independent recoil '+i);
        for(let t=0;t<8;t++)draw();
      }
      j.moving=true;
      const ankle=16*id.L_Ankle+14,initial=h.rig.world[ankle];
      for(let t=0;t<4;t++){j.py=j.y;j.y+=.1;j.stride+=.1;draw()}
      check(h.lastGait==='Patrol' && Math.abs(h.rig.world[ankle]-initial)>.001,'walking');
      j.parts.ll.hp=0;draw();
      check(h.lastGait==='Limp_Left','injured gait');
      j.py=j.y;j.y-=.1;j.stride+=.1;draw();
      check(h.lastGait==='Reverse_Limp_Left','backing up with left leg damage');
      j.parts.ll.hp=j.parts.ll.max;j.parts.rl.hp=0;draw();
      check(h.lastGait==='Reverse_Limp_Right','backing up with right leg damage');
      j.parts.rl.hp=j.parts.rl.max;draw();
      check(h.lastGait==='Reverse','backing up');
      j.parts.la.hp=0;s.events.push({e:'limb',u:j,loc:'la'});w.handleEvents();draw();
      check(h.debris.length===1,'severed arm');
      s.vis.fill(0);s.playerSees.clear();s.visVersion++;draw();
      check(!v.high.visible && !v.low.visible && !v.shadow.visible && !h.debris.length,'fog');
      s.vis.fill(1);s.playerSees=new Set(s.enemies);s.visVersion++;draw();
      check(v.high.visible && !v.low.visible,'reacquire');
      j.alive=false;s.events.push({e:'death',u:j});w.handleEvents();
      check(v.reactor,'enemy reactor');
      for(let i=0;i<35;i++){draw(.1);check(!w.reactorNotice?.includes('Jackal'),'squad notification')}
      check(v.wreckMasked,'wreck');
    });
    await page.route('**/jackal/g2.bin*',r=>r.abort());
    await page.reload();
    await page.waitForFunction(()=>window.game?.scene.getScene('world')?.coach);
    assert.ok(await page.evaluate(()=>{
      const w=window.game.scene.getScene('world'),s=w.sim;
      const j=s.spawn({type:'Jackal',group:'drop',x:16.5,y:24.5});
      s.vis.fill(1);s.playerSees=new Set(s.enemies);w.render(0);
      const v=w.views.find(q=>q.u===j);
      return !v.hunter.modelReady && v.high.visible && v.low.visible && v.shadow.visible
        && v.high.texture.key.startsWith('torso_enemy_') && v.low.texture.key.startsWith('legs_enemy_');
    }),'original sprites if the Jackal mesh is unavailable');
    assert.deepEqual(errors,[]);
    console.log('Jackal gate wave, tracking, dual lasers, movement, damage, vision and wreck passed.');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
