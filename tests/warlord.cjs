// Production preview, same portrait viewport as the battlefield art review.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=(process.env.URL||'http://localhost:4173/')+'?training=first-contact';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:393,height:852},hasTouch:true,isMobile:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    await page.waitForFunction(()=>window.game?.scene.getScene('world')?.coach);
    await page.evaluate(()=>{
      const w=window.game.scene.getScene('world'),s=w.sim,st=w.tst;
      w.reviewHeld=true;
      // Advance the actual First Contact triggers through the scripted Raider.
      const track=()=>w.tut.track(s,st);
      for(const u of s.enemies)u.alive=false;
      st.solo=2; track();
      s.units.find(u=>u.name==='Bastion').rise=undefined; track();
      for(const name of ['one','two','tank','mech']){
        if(!st[name])throw Error('missing '+name);
        st[name].alive=false;
        st.lull2=2;
        track();
      }
      const u=st.boss;
      if(!u || u.name!=='Warlord')throw Error('missing boss');
      Object.assign(u,{x:19.5,px:19.5,y:26.5,py:26.5,face:1.16,pface:1.16,torso:1.16,ptorso:1.16});
      // Pose fixture only. Reveal the actors as well as the ground.
      s.vis.fill(1);s.playerSees=new Set(s.enemies);s.explored.fill(1);s.visVersion++;
      w.cameras.main.centerOn(1856-7*32,160+46*16+100);
      w.render(0);
    });
    await page.waitForFunction(()=>window.game.scene.getScene('world').views
      .find(v=>v.u.name==='Warlord')?.hunter?.modelReady);
    await page.evaluate(()=>{
      window.game.loop.sleep();
      const w=window.game.scene.getScene('world'),s=w.sim,u=w.tst.boss;
      const v=w.views.find(x=>x.u===u),h=v.hunter,id=h.rig.model.id;
      const check=(ok,msg)=>{if(!ok)throw Error(msg)};
      w.reviewHeld=w.briefing=w.paused=false;w.alpha=1;
      const draw=(dt=.08)=>{s.time+=dt;w.fxNow+=dt*1000;w.updateReactors(dt);w.render(dt)};
      const visible=bone=>Math.hypot(...h.rig.world.slice(16*id[bone],16*id[bone]+3))>.5;
      const ports=()=>Array.from({length:4},(_,i)=>h.muzzle('missile',i));
      const lose=loc=>{u.parts[loc].hp=0;s.events.push({e:'limb',u,loc});w.handleEvents();draw()};
      draw();
      check(h.asset==='warlord/w1' && v.high.visible && !v.low.visible && !v.shadow.visible,'heavy model');
      const start=h.muzzle('ballistic',1);
      u.ptorso=u.torso+=.5; draw();
      const tip=h.muzzle('ballistic',1);
      check(Math.hypot(start.x-tip.x,start.y-tip.y)>3,'independent aim');
      check(new Set(ports().map(p=>p.x+','+p.y)).size===4,'four launch ports');
      const fire=kind=>{s.fire(u,u.weapons.find(g=>g.kind===kind),u.x,u.y+6,null);w.handleEvents()};
      const barrel=()=>h.rig.local[12*id.R_Cannon+11];
      const rest=barrel();
      fire('ballistic');draw(.1);
      check(barrel()<rest-.35,'recoil');
      draw(.76);
      check(Math.abs(barrel()-rest)<.001,'return to battery');
      u.moving=true;
      for(let i=0;i<5;i++){u.py=u.y;u.y+=.06;u.stride+=.06;draw()}
      check(h.lastGait==='Patrol','patrol');
      const pose=h.rig.world.slice();
      draw(0);
      check(pose.every((n,i)=>n===h.rig.world[i]),'pause');
      u.parts.rl.hp=0;u.py=u.y;u.y-=.06;u.stride+=.06;draw();
      check(h.lastGait==='Reverse_Limp_Right','reverse limp');
      u.moving=false;draw(.25);
      lose('la');
      check(!visible('L_Shoulder') && visible('Missile_Bay') && visible('R_Cannon'),'armor independence');
      fire('missile');
      const sockets=ports();
      for(let i=0;i<4;i++){
        draw(i?.18:.063);
        check(!visible('Cell'+i) && (i===3||visible('Cell'+(i+1))),'sequential ejection');
        const p=ports()[i];
        check(Math.abs(p.x-sockets[i].x)<.1 && Math.abs(p.y-sockets[i].y)<1,'socket follows cell');
      }
      draw(1.1);
      check(visible('Cell3') && visible('Cell0'),'reload');
      lose('ra');
      check(!visible('R_Cannon') && visible('Missile_Bay') && h.debris.length,'gun loss');
      s.vis.fill(0);s.playerSees.clear();s.visVersion++;draw();
      check(!v.high.visible && !h.debris.length,'vision loss');
      s.vis.fill(1);s.playerSees=new Set(s.enemies);s.visVersion++;draw();
      check(v.high.visible && !v.low.visible,'reacquire');
      u.alive=false;s.events.push({e:'death',u});w.handleEvents();
      check(v.reactor,'reactor');
      for(let i=0;i<32;i++)draw(.1);
      check(v.wreckMasked && h.visibleTriangles.reduce((n,[,count])=>n+count,0)===10700,'stripped hull');
    });
    assert.deepEqual(errors,[]);
    console.log('Warlord spawn, tracking, movement, fire, damage, fog and wreck passed.');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
