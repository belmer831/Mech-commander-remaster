// Run against the built game on port 4173 with Playwright.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await page.goto('http://localhost:4173/');
    await page.waitForSelector('[data-a=missions]');
    await require('./training-progress.cjs')(page);
    await page.evaluate(()=>game.scene.keys.hangar.goPage(2));
    await page.waitForFunction(()=>game.scene.keys.hangar.bastion?.cached);
    const refit=await page.evaluate(()=>{
      const bay=game.scene.keys.hangar.bastion, m=window.__camp().roster[2];
      // Exercise both cannon mounts and SRM6. The campaign starts with only an LRM.
      m.loadout=['ac','ac','srm6'];
      const slots=m.loadout.slice();
      const check=()=>{
        bay.hangar(.1,m.armor,slots);
        const {world,model}=bay.rig;
        return ['R_Muzzle','L_Muzzle','Missile_Bay'].map(b=>Math.hypot(...world.slice(model.id[b]*16,model.id[b]*16+3))>.9);
      };
      const results=[check()];
      for(let i=0;i<3;i++) {
        slots[i]=null; results.push(check()); slots[i]=m.loadout[i];
      }
      return results;
    });
    assert.deepEqual(refit,[[true,true,true],[false,true,true],[true,false,true],[true,true,false]]);
    await page.tap('[data-a=missions]'); await page.tap('[data-a=deploy]');
    await page.waitForFunction(()=>game.scene.keys.world?.views?.filter(v=>v.u.team==='player'&&v.hunter?.cached).length===3);
    const result=await page.evaluate(()=>{
      game.loop.sleep();
      const w=game.scene.keys.world, sim=w.sim;
      const v=w.views.find(v=>v.u.name==='Bastion'), h=v.hunter, u=v.u;
      const {model}=h.rig, {id}=model;
      const cam=w.cameras.main;
      w.setZoom(2);
      const selectAt=(x,y)=>w.unitAt(cam.width/2+(x-cam.scrollX-cam.width/2)*cam.zoom,
                                     cam.height/2+(y-cam.scrollY-cam.height/2)*cam.zoom);
      const touch=selectAt(v.high.x,v.high.y-78)===u && selectAt(v.high.x-65,v.high.y-78)!==u;
      const probe=(dt=.06,face=0,torso=0,age=0)=>h.battle(sim,u,dt,face,torso,age,1,1);
      const visible=key=>Math.hypot(...h.rig.world.slice(id[key]*16,id[key]*16+3))>.9;
      const height=key=>h.rig.world[id[key]*16+13];
      const reach=side=>h.rig.local[id[side+'_Cannon']*12+11];
      const target=sim.mech('Jackal','enemy',10.5,30);
      const fire=loc=>{
        sim.events.length=0;
        sim.fire(u,u.weapons.find(g=>g.loc===loc),target.x,target.y,target);
        w.handleEvents();
      };
      probe();
      const ports=new Set(Array.from({length:6},(_,i)=>JSON.stringify(h.muzzle('missile',i))));
      const left=h.muzzle('ballistic',0),right=h.muzzle('ballistic',1);
      const base=reach('L');
      fire('la'); probe();
      const leftOnly=reach('L')<base-.28 && reach('R')===base;
      probe(.55);fire('ra');probe();
      const rightOnly=reach('R')<base-.28 && reach('L')===base;
      const sources=sim.projs.filter(p=>p.src===u.id).map(p=>p.sourceArm);
      fire('t');probe(.3,0,1.25);
      const salvo=sim.projs.filter(p=>p.src===u.id&&p.kind==='missile').length;
      const turned=h.muzzle('missile',2);
      const yaw=Math.atan2(h.rig.world[id.Torso_Yaw*16+2],h.rig.world[id.Torso_Yaw*16]);
      const stayed=Array.from(h.rig.world);
      probe(0,0,1.25);
      const frozen=h.rig.world.every((a,i)=>a===stayed[i]);
      // The pose updates less often than the display. Carry the full
      // turn across skipped draws, then start a new step on reversal.
      const planted=()=>Array.from(h.rig.world.slice(id.L_Ankle*16,id.L_Ankle*16+16));
      const start=planted();
      for(let i=1;i<=5;i++) probe(.01,.04*i);
      const pivot=Math.abs(h.turn-.16)<.001 && planted().every((a,i)=>Math.abs(a-start[i])<.005);
      probe(.06,.1);
      const reversedPivot=Math.abs(h.turn+.06)<.001;
      Object.assign(u,{moving:true,stride:.6,px:u.x-.05});
      probe(); const walking=h.lastGait;
      u.px=u.x+.05; probe(); const reverse=h.lastGait;
      u.parts.ll.hp=0;probe();const limping=h.lastGait;
      u.parts.la.hp=0;h.lose('la');probe();
      const oneArm=!visible('L_Muzzle')&&visible('R_Muzzle')&&visible('Missile_Bay')&&h.debris.length===1;
      u.moving=false;u.shutdown=3;u.down=5;probe(.9);
      const low=height('Pelvis');
      u.shutdown=0;probe(.82);
      const up=height('Pelvis');
      u.parts.ra.hp=0;h.lose('ra');probe();
      const unarmed=!visible('R_Muzzle')&&!visible('L_Muzzle')&&visible('Missile_Bay');
      u.alive=false;probe(1,0,0,2);
      return {touch,asset:h.asset,ports:ports.size,split:Math.hypot(left.x-right.x,left.y-right.y)>18,
        leftOnly,rightOnly,sources,salvo,yaw,frozen,pivot,reversedPivot,walking,reverse,limping,oneArm,
        shutdown:up-low>.4,unarmed,wreck:height('Pelvis')<1.5&&!visible('L_Muzzle')&&!h.debris.length,
        turn:Number.isFinite(turned.x)&&Number.isFinite(turned.y),error:localStorage.getItem('mc_errors')};
    });
    assert.deepEqual(errors,[]);
    assert.ok(Math.abs(result.yaw-1.25)<.001);
    assert.deepEqual({...result,yaw:0},{touch:true,asset:'bastion/h1-07a',ports:6,split:true,leftOnly:true,rightOnly:true,
      sources:[0,1],salvo:6,yaw:0,frozen:true,pivot:true,reversedPivot:true,walking:'Patrol',reverse:'Reverse',limping:'Limp_Left',
      oneArm:true,shutdown:true,unarmed:true,wreck:true,turn:true,error:null});
    console.log('PASS  07A bay, refits, three active rigs, gun routing and recoil, SRM6, yaw, pause, pivots, gaits, arm losses, heat and wreck');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
