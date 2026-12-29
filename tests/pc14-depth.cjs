// Run against the production build with CHROME set to a WebGL2-capable browser.
// The game's canvas renderer still uses the 3D pose renderer when available.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    page.setDefaultTimeout(90000);
    await page.addInitScript(()=>{
      localStorage.setItem('mech-proto-campaign-v1',JSON.stringify({v:1,experimentalWeapons:true,
        salvage:0,missions:0,wins:0,last:null,researched:[],roster:[
          {chassis:'Bastion',armor:{t:170,la:90,ra:90,ll:100,rl:100},loadout:[null,null,'pc14']}
        ]}));
      localStorage.setItem('mech-music','off');
      localStorage.setItem('mech-sound-effects','off');
    });
    await page.goto((process.env.URL||'http://127.0.0.1:4173/')+'?launchCanvas=1');
    await page.tap('[data-a=missions]');
    await page.tap('[data-a=sandbox]');
    await page.waitForFunction(()=>game.scene.keys.world?.views?.some(v=>v.u.name==='Bastion'&&v.hunter?.modelReady));
    const poses=await page.evaluate(()=>{
      game.loop.sleep();
      const w=game.scene.keys.world,v=w.views.find(v=>v.u.name==='Bastion'),h=v.hunter;
      const gun=v.u.weapons.find(g=>g.itemId==='pc14');
      gun.charge={start:w.sim.tick-22};
      const samples=[];
      // Keep the legs and phase fixed. Sweep only the gun and its parent torso.
      for(let i=0;i<16;i++){
        const face=Math.PI/4,torso=face+i*Math.PI/8;
        h.battle(w.sim,v.u,.05,face,torso,0,1,0);
        if(!h.placeCharge())throw Error('Missing projected charge');
        const m=h.muzzle('energy',2),{texture,image}=h.intake;
        const n=texture.source[0].width;
        const rgba=texture.context.getImageData(0,0,n,n).data;
        let x2=0,y2=0;
        for(let y=0;y<n;y++)for(let x=0;x<n;x++){
          const dx=x-n/2,dy=y-n/2,a=rgba[(y*n+x)*4+3];
          // Measure the incoming trails outside the 60 px spherical lens glow.
          if(dx*dx+dy*dy<(n*61/192)**2)continue;
          x2+=dx*dx*a;y2+=dy*dy*a;
        }
        samples.push({span:Math.sqrt(x2/y2),core:rgba[(n/2*n+n/2)*4+3],
          error:Math.hypot(image.x-v.high.x-m.x,image.y-v.high.y-m.y),
          gpu:h.rig.model.gl.getError()});
      }
      return samples;
    });
    assert(poses.every(p=>p.error<.001 && p.gpu===0 && Number.isFinite(p.span)));
    assert(poses[0].span>.65 && poses[8].span>.65,'broad disk viewed along the bore');
    assert(poses[4].span<.1 && poses[12].span<.1,'disk turns edge-on in profile');
    assert(poses[0].core>245 && poses[8].core<5,'muzzle glows from the front and is occluded from behind');
    console.log('PASS 16 torso headings, live socket, projected spark width and rear occlusion');

    // Direct hits on the left leg leave both smaller chassis alive. Verify
    // real arc pixels on each rig rather than only checking the status flag.
    await page.goto((process.env.URL||'http://127.0.0.1:4173/')+'?launchCanvas=1&sim=practice');
    for (const name of ['Jackal','Raider']) await page.tap('[data-add="'+name+'"]');
    await page.tap('[data-run]');
    await page.waitForSelector('[data-cmd=sim-set]');
    await page.evaluate(()=>{
      const w=game.scene.keys.world,s=w.sim,b=s.player[0];
      for(const [i,u] of s.enemies.entries()){
        u.x=u.px=b.x-5+(i?1:-1);
        u.y=u.py=b.y-5-(i?1:-1);
        u.torso=u.ptorso=u.face=u.pface=Math.atan2(b.y-u.y,b.x-u.x);
      }
      s.updateVision();
      w.render(0);
      const [l,r]=w.views.filter(v=>v.u.team==='enemy');
      w.cameras.main.centerOn((l.high.x+r.high.x)/2,l.high.y-35);
    });
    await page.waitForFunction(()=>game.scene.keys.world.views.filter(v=>v.u.team==='enemy' && v.hunter?.modelReady).length===2);
    const arcs=await page.evaluate(()=>{
      game.loop.sleep();
      const w=game.scene.keys.world,s=w.sim,b=s.player[0];
      const gun=b.weapons.find(g=>g.itemId==='pc14');
      s.rollLoc=()=>'ll';
      for(const u of s.enemies)s.fire(b,gun,u.x,u.y,u);
      for(let i=0;i<11;i++)s.step();
      w.render(.05);
      return s.enemies.map(u=>{
        const v=w.views.find(v=>v.u===u);
        const slot=w.fields.slots.find(f=>f.image.visible && f.stamp.startsWith(u.id+':'));
        const {width,height}=slot.tex.canvas;
        const pixels=slot.tex.context.getImageData(0,0,width,height).data;
        let lit=0;
        for(let i=3;i<pixels.length;i+=4)if(pixels[i]>120)lit++;
        const contacts=v.hunter.contactsForOverload();
        return {name:u.name,torso:u.parts.t.hp,lit,label:v.overloadLabel.text,
          valid:contacts?.every(side=>Object.values(side).every(p=>Number.isFinite(p.x+p.y)))};
      });
    });
    assert.deepEqual(arcs.map(a=>[a.name,a.torso]),[['Jackal',3],['Raider',58]]);
    for(const a of arcs){
      assert.match(a.label,/SYSTEM OVERLOAD/);
      assert(a.valid && a.lit>100,JSON.stringify(a));
    }
    console.log('PASS  visible overload arcs on both surviving lighter mechs',arcs);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
