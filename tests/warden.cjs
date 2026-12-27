// Serve the production build on 4173 and run node tests/warden.cjs with Playwright.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
  try {
    const p=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await p.goto(process.env.URL||'http://127.0.0.1:4173/');
    await require('./training-progress.cjs')(p);
    await p.tap('[data-a=page][data-v="0"]');
    await p.waitForFunction(()=>window.game?.scene.keys.hangar?.hunter?.modelReady,null,{timeout:60000});
    const bay=await p.evaluate(()=>{
      const h=game.scene.keys.hangar.hunter;
      return [h.rig.model.layout.indices/3, h.high.visible, h.low.visible];
    });
    assert.deepEqual(bay,[19904,true,false]);
    if(await p.isVisible('[data-a=missions]'))await p.tap('[data-a=missions]');
    await p.tap('[data-a=deploy]');
    await p.waitForFunction(()=>game.scene.keys.world?.views?.find(v=>v.u.name==='Warden')?.hunter?.modelReady,null,{timeout:60000});
    const result=await p.evaluate(()=>{
      game.loop.sleep();
      const w=game.scene.keys.world;
      const {hunter:h,u}=w.views.find(v=>v.u.name==='Warden');
      const rig=h.rig, id=rig.model.id;
      const pose=angle=>{
        if(!h.battle(w.sim,u,.08,angle,angle+.6,0,w.zoom,.5) || !rig.world.every(Number.isFinite))
          throw Error('Invalid Warden pose');
      };
      const origins=[['ballistic','Ballistic_Socket'],['energy','Emitter'],['missile','Cell1'],
        ['missile','Cell3'],['missile','Cell0'],['missile','Cell2']];
      let error=0;
      for(let i=0;i<20;i++){
        u.moving=i<12;
        u.px=u.x+(i<8?-.04:.04);
        u.stride=i*.137;
        if(i===4)u.parts.ll.hp=0;
        if(i===8)u.parts.ll.hp=u.parts.ll.max;
        if(i%5===0)h.fire('ballistic');
        if(i%5===1)h.fire('energy');
        if(i%5===2)h.fire('missile');
        pose(i*Math.PI/10);
        for(const [j,[kind,tip]] of origins.entries()){
          const port=h.muzzle(kind,Math.max(0,j-2));
          // The rendered cap retracts inside the fixed mouth on launch.
          const index=id[tip]*12+11;
          const depth=kind==='missile'?rig.model.samples[index]/4096-rig.local[index]:0;
          const socket=rig.socket(id[tip],1,0,0,depth);
          if(!Number.isFinite(port.x+port.y)||Math.hypot(port.x,port.y)<1)throw Error('Missing '+tip);
          error=Math.max(error,Math.hypot(port.x-socket.x,port.y-socket.y));
        }
      }
      const visible=joint=>Math.hypot(...rig.world.slice(id[joint]*16,id[joint]*16+3))>.5;
      u.parts.la.hp=0;
      pose(0);
      const rightOnly=!visible('Emitter')&&visible('Ballistic_Socket');
      u.parts.la.hp=u.parts.la.max;
      u.parts.ra.hp=0;
      pose(0);
      return {error,rightOnly,leftOnly:visible('Emitter')&&!visible('Ballistic_Socket')};
    });
    assert.deepEqual(errors,[]);
    assert.ok(result.error<.0001 && result.leftOnly && result.rightOnly, JSON.stringify(result));
    console.log('PASS Warden hangar, 120 moving weapon origins, independent arm damage');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
