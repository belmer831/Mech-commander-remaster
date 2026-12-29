// Run against the production build. Hold the clock still in Execute so every tap is deterministic.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ viewport:{width:393,height:852},deviceScaleFactor:2,hasTouch:true,isMobile:true });
    const errors = [];
    p.on('pageerror', e=>errors.push(e.message));
    p.setDefaultTimeout(10000);
    await p.goto(process.env.URL || 'http://localhost:4173/');
    const cmd = id=>p.tap('[data-cmd="'+id+'"]');
    const gun = id=>p.locator('[data-cmd=gun-'+id+']');
    await require('./training-progress.cjs')(p);
    // Equip the three weapons exercised by the card checks.
    await p.evaluate(()=>{window.__camp().roster.find(m=>m.chassis==='Bastion').loadout=['ac','ac','srm6'];});
    await p.tap('[data-a=missions]'); await p.tap('[data-a=deploy]');
    await p.waitForSelector('#combat.plan .track');
    assert.equal(await p.locator('.guns').count(),0);
    await p.evaluate(()=>{
      const w=game.scene.getScene('world'), s=w.sim;
      w.speed=0; s.map.height.fill(0); s.vis.fill(1);
      const [a,b,c]=s.player;
      for (const [i,u] of s.player.entries()) {
        u.x=u.px=10.5; u.y=u.py=10.5+i*4;
        u.torso=u.face=0; u.heat=0;
        for(const gun of u.weapons) gun.t=gun.cd/2;
        s.orderFire(u,u.x+(i===2?8:5),u.y);
      }
      const enemy=s.enemies[0];enemy.x=enemy.px=15.5;enemy.y=enemy.py=a.y;
      s.updateVision(); s.orderAttack(a,enemy);
      s.map.height[10*s.map.w+13]=3;
      s.damage(b,b.parts.la.hp,'la');
    });
    await cmd('mode');
    await p.waitForSelector('.guns button.blocked');
    const footer = ()=>p.locator('footer').boundingBox();
    const height=(await footer()).height;
    // hold a weapon to read its state (a tap would switch it off)
    const hold=async id=>{await p.locator('[data-cmd='+id+']').click({delay:550})};
    const label=async(id,value)=>p.waitForFunction(([id,value])=>{
      const b=document.querySelector('[data-cmd=gun-'+id+']');
      return b?.getAttribute('aria-label')?.endsWith(value)
    },[id,value]);
    await label('0-0','Blocked');
    await label('2-0','Out of range');
    assert.equal(await p.locator('.guns .blocked').count(),4);
    assert.equal(await p.locator('.guns .blocked svg:visible').count(),4);
    const symbols=await p.locator('.guns .blocked svg').evaluateAll(els=>els.map(el=>el.innerHTML));
    assert.equal(new Set(symbols).size,1);
    assert(await gun('1-0').evaluate(el=>el.classList.contains('off')&&!el.classList.contains('blocked')));
    assert.equal(await gun('0-2').locator('i').evaluate(el=>el.style.width),'50%');
    await p.screenshot({path:'/tmp/engage-active.png',scale:'css'});
    await hold('gun-0-0');
    await p.waitForSelector('.guns .inspect');
    assert.equal(await gun('0-0').locator('em').innerText(),'Blocked');
    assert.equal((await footer()).height,height);
    assert.equal(await p.locator('article.selected').count(),3);
    // Inspect Bastion with the hold timer deliberately delayed past release.
    await p.evaluate(()=>{
      const schedule=window.setTimeout;
      window.setTimeout=(fn,ms,...args)=>schedule(fn,ms===380?5000:ms,...args);
      window.restoreTimer=()=>{window.setTimeout=schedule;};
    });
    await hold('gun-2-0');
    await p.evaluate(()=>window.restoreTimer());
    await p.waitForSelector('[data-cmd=gun-2-0].inspect');
    assert.equal(await gun('2-0').locator('em').innerText(),'Out of range');
    await p.evaluate(()=>{
      const s=game.scene.getScene('world').sim, u=s.player[0];
      s.playerSees.clear(); s.vis.fill(0);
      u.aim=null;
    });
    await label('0-2','Blocked');
    await p.evaluate(()=>{
      const s=game.scene.getScene('world').sim,u=s.player[0];
      s.orderFire(u,15.5,10.5);
    });
    await label('0-2','Reload 2.3s');
    await label('0-0','Blocked');
    await p.evaluate(()=>{const s=game.scene.getScene('world').sim;s.map.height.fill(0);s.player[0].shutdown=99});
    await label('0-1','Shut down');
    await p.evaluate(()=>{
      const u=game.scene.getScene('world').sim.player[0];u.shutdown=0;u.heat=0;u.torso=Math.PI;
    });
    await label('0-1','Out of arc');
    await p.evaluate(()=>{
      const s=game.scene.getScene('world').sim,u=s.player[0];
      u.torso=u.face=0;s.orderAttack(u,s.enemies[0]);s.enemies[0].x=23;
      // Held cover can leave a distant order in place while aiming at a nearer enemy.
      const other=s.enemies[1];other.x=13.5;other.y=u.y;s.updateVision();u.aim=other;
    });
    await label('0-1','Reload 1.1s');
    await p.evaluate(()=>{
      const s=game.scene.getScene('world').sim;
      for(const u of s.player) {u.aim=null;s.orderFire(u,22.5,u.y)}
    });
    await label('0-2','Out of range');
    await p.setViewportSize({width:320,height:568});
    await p.waitForSelector('#combat .guns .blocked');
    await p.waitForTimeout(200);
    const spill=()=>p.locator('.guns button:visible').evaluateAll(els=>els.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.textContent));
    assert.deepEqual(await spill(),[]);
    await p.screenshot({path:'/tmp/engage-small.png',scale:'css'});
    await hold('gun-0-2'); await p.waitForSelector('[data-cmd=gun-0-2].inspect');
    assert.deepEqual(await spill(),[]);
    await cmd('stop'); await p.waitForSelector('.guns .blocked',{state:'detached'});
    await cmd('mode'); await p.waitForSelector('#combat.plan .track');
    assert.equal(await p.locator('.guns').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS  Generic block, reload, damage, range, spotting, cover, aim, heat, force fire, taps and compact layout');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
