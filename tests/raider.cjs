// Production preview, Playwright and WebGL. Exercise the real ambush and gate waves.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=(process.env.URL || 'http://localhost:4173/')+'?training=first-contact';

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:393,height:852},hasTouch:true,isMobile:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    const start=async()=>{
      await page.goto(url);
      await page.waitForFunction(()=>window.game?.scene.keys.world?.coach,null,{timeout:75000});
    };
    await start();
    await page.evaluate(()=>{
      const w=game.scene.keys.world,s=w.sim,st=w.tst;
      w.reviewHeld=true;
      for(const e of s.enemies)e.alive=false;
      for(const o of s.objectives.slice(0,3))o.done=o.active=true;
      s.mech('Bastion','player',24,29);
      st.called=true;
      const track=()=>w.tut.track(s,st);
      track();st.one.alive=false;track();st.two.alive=false;track();
      st.tank.alive=false;st.lull2=2;track();
      const intro=st.mech;
      Object.assign(st,{prep:true,ready:true,eta:0});
      s.time=15;track();
      for(const e of s.enemies)if(e.group==='wave')e.alive=false;
      track();s.time+=6.1;track();
      const full=s.enemies.find(e=>e.name==='Raider'&&e.group==='wave');
      for (const [u,x] of [[intro,21.5],[full,18.5]]) {
        Object.assign(u,{x,px:x,y:24.5,py:24.5,face:0,pface:0,torso:0,ptorso:0});
      }
      // Pose fixture only. Reveal the actors as well as the ground.
      s.vis.fill(1);s.playerSees=new Set(s.enemies);s.explored.fill(1);s.visVersion++;
      w.cameras.main.panEffect.reset();
      w.cameras.main.centerOn(1712,880);
      w.render(0);
    });
    await page.waitForFunction(()=>{
      const views=game.scene.keys.world.views.filter(v=>v.u.name==='Raider');
      return views.length===2 && views.every(v=>v.hunter?.modelReady);
    });
    await page.evaluate(()=>{
      game.loop.sleep();
      const w=game.scene.keys.world,s=w.sim;
      const [intro,v]=w.views.filter(v=>v.u.name==='Raider'),h=v.hunter,u=v.u;
      const check=(ok,message)=>{if(!ok) throw Error(message)};
      const id=h.rig.model.id;
      const visible=(model,bone)=>Math.hypot(...model.rig.world.slice(id[bone]*16,id[bone]*16+3))>.9;
      const length=(i,j)=>Math.hypot(i.x-j.x,i.y-j.y);
      const global=point=>({x:v.high.x+point.x,y:v.high.y+point.y});
      const emit=()=>{w.handleEvents();s.events.length=0};
      const frame=(dt=.06)=>{s.time+=dt;w.fxNow+=dt*1000;w.updateReactors(dt);w.render(dt)};
      w.reviewHeld=w.briefing=w.paused=false;w.alpha=1;
      s.events.length=0;frame();
      check([intro,v].every(q=>q.hunter.asset==='raider/r16c'&&q.high.visible&&!q.low.visible&&!q.shadow.visible),'model replaces sprite');
      check(intro.u.weapons.length===1 && !visible(intro.hunter,'Raider_Rack') && visible(intro.hunter,'L_Shoulder'),'cannon-only intro');
      check(visible(h,'Raider_Rack') && u.weapons.length===2,'fully armed reinforcement');
      const ankle=id.R_Ankle*16+14, initial=h.rig.world[ankle];
      const start=h.muzzle('ballistic',1);
      u.torso=u.ptorso=.7;frame();
      check(length(start,h.muzzle('ballistic',1))>4 && Math.abs(h.rig.world[ankle]-initial)<.005,'independent aim');
      u.torso=u.ptorso=0;frame();
      const z=()=>h.rig.local[id.R_Cannon*12+11];
      const baseZ=z();
      s.fire(u,u.weapons.find(a=>a.kind==='ballistic'),u.x+6,u.y,null);
      const round=s.projs.at(-1);
      s.moveProj(round);emit();frame();
      check(z()<baseZ-.26,'recoiling barrel');
      check(length(w.autocannon.flights.get(round.id).origin,global(h.muzzle('ballistic',1)))<.05,'projectile origin');
      w.paused=true;const hold=z();frame(.1);check(z()===hold,'pause holds pose');w.paused=false;
      for(let i=0;i<14;i++)frame();
      check(Math.abs(z()-baseZ)<.001,'recovery');
      u.moving=true;u.x+=.08;u.stride+=.08;frame();frame(.1);
      check(h.lastGait==='Patrol' && Math.abs(h.rig.world[ankle]-initial)>.05,'walk');
      u.parts.ll.hp=0;u.x=u.px-.08;u.stride+=.08;frame();
      check(h.lastGait==='Reverse_Limp_Left','reverse limp');
      u.moving=false;u.parts.ll.hp=u.parts.ll.max;u.px=u.x;frame(.2);
      const sever=loc=>{s.hurt(u,u.parts[loc].hp,u.x+2,u.y,'player',loc);emit();frame()};
      sever('la');
      check(!visible(h,'L_Shoulder')&&visible(h,'Raider_Rack')&&h.debris.length,'torso rack stays after losing left arm');
      const rack=u.weapons.find(a=>a.kind==='missile');
      s.fire(u,rack,u.x+8,u.y,null);emit();
      const rockets=s.projs.filter(p=>p.kind==='missile'&&p.src===u.id);
      check(rockets.length===4,'four missiles');
      const checked=new Set();
      for(let tick=0;tick<11;tick++) {
        for(const rocket of rockets)s.moveProj(rocket);
        emit();frame(.05);
        rockets.forEach((rocket,i)=>{
          if(rocket.t===0||checked.has(i))return;
          const launch=w.missiles.flights.get(rocket.id).origin;
          check(length(launch,global(h.muzzle('missile',i)))<.05,'SRM port '+i);
          checked.add(i);
        });
      }
      check(checked.size===4,'four launches');
      sever('ra');
      check(!visible(h,'R_Cannon')&&u.weapons.some(a=>a.kind==='ballistic'&&a.off)&&!rack.off,'disarm');
      s.vis.fill(0);s.playerSees.clear();s.visVersion++;frame();
      check(!v.high.visible&&!v.low.visible&&!h.debris.length,'fog');
      s.vis.fill(1);s.playerSees=new Set(s.enemies);s.visVersion++;frame();
      check(v.high.visible&&!visible(h,'R_Cannon'),'reacquire damaged Raider');
      u.alive=false;s.events.push({e:'death',u});emit();
      check(v.reactor,'reactor started');
      for(let i=0;i<35;i++)frame(.1);
      check(v.wreckMasked&&!w.reactorNotice?.includes('Raider'),'enemy wreck');
    });
    await page.route('**/raider/r16c.bin*',r=>r.abort());
    await start();
    assert.ok(await page.evaluate(()=>{
      const w=game.scene.keys.world,s=w.sim;
      const u=s.spawn({type:'Raider',x:20,y:25});
      s.vis.fill(1);s.playerSees=new Set(s.enemies);s.visVersion++;w.render(0);
      const v=w.views.find(v=>v.u===u);
      return !v.hunter.modelReady && v.low.visible && v.high.visible && v.shadow.visible;
    }),'fallback sprite');
    assert.deepEqual(errors,[]);
    console.log('R16C ambush, wave, weapons, movement, damage, fog, wreck and fallback passed.');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
