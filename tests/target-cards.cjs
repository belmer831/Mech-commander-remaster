// Run against the Vite preview. Stage a tight cluster on the First Contact map.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try {
    const p=await browser.newPage({viewport:{width:320,height:640},hasTouch:true,isMobile:true});
    const errors=[]; p.on('pageerror',e=>errors.push(e.message));
    await p.goto((process.env.GAME_URL||'http://localhost:4173/')+'?training=first-contact');
    await p.waitForSelector('#combat');
    await p.evaluate(()=>{
      const w=window.game.scene.getScene('world'),s=w.sim;
      w.tut=null; w.coach=null; w.briefing=false; w.paused=true; w.ui.hintT=w.ui.toastT=0;
      w.cameras.main.panEffect.reset(); w.frameTray=()=>{}; w.fcHold=true;
      s.teamSees=()=>true;
      const [gun,tank]=s.enemies, k=s.player[0], b=s.mech('Bastion','player',21,34), d=s.mech('Warden','player',22,34);
      const e=s.mech('Warlord','enemy',20,32);
      function move(u,x,y) {u.x=u.px=x;u.y=u.py=y;u.active=true;}
      move(gun,19,33);move(tank,21,31);move(k,23,35);
      w.cameras.main.centerOn(1472,1040);w.selected=[k];
      e.weapons[0].off=true;e.aim=k;e.torso=Math.PI;
      s.orderAttack(k,gun);s.orderAttack(b,e);s.orderAttack(d,tank);
      window.testTargets={w,s,k,b,d,gun,tank,e};
    });
    const count=async n=>p.waitForFunction(n=>document.querySelectorAll('.target-card').length===n,n,{timeout:10000});
    await count(3);
    const boxes=await p.locator('.target-card').evaluateAll(nodes=>nodes.map(el=>{
      const {x,y,width,height}=el.getBoundingClientRect();
      return {x,y,width,height,pass:getComputedStyle(el).pointerEvents==='none',fits:[...el.querySelectorAll('span,strong')].every(s=>s.scrollWidth<=s.clientWidth+1)};
    }));
    for(const [i,a] of boxes.entries()){
      assert(a.pass && a.fits && a.x>=0 && a.x+a.width<=320);
      for(const b of boxes.slice(i+1))assert(Math.abs(b.x-a.x)>=a.width||Math.abs(b.y-a.y)>=a.height);
    }
    assert.equal(await p.locator('.target-card .off').innerText(),'AC');
    assert.equal(await p.locator('.target-card .blocked').innerText(),'SRM4');
    await p.evaluate(()=>{const {s,d,gun}=window.testTargets;s.orderAttack(d,gun);});
    await count(2);
    await p.evaluate(()=>{const {b}=window.testTargets;b.auto=true;});
    await count(1);
    await p.evaluate(()=>{const {w,gun}=window.testTargets;w.seen=u=>u!==gun;});
    await count(0);
    await p.evaluate(()=>{const {w,s,k,b,d,e}=window.testTargets;w.seen=()=>true;s.orderStop(k);s.orderStop(b);s.orderStop(d);k.queue=[{k:'attack',t:e}];});
    await count(1);
    await p.evaluate(()=>{const {w,s}=window.testTargets;s.step=()=>{};w.setPaused(false);});
    await count(0);
    assert.deepEqual(errors,[]);
    console.log('PASS clustered cards, weapon states, shared orders, auto-fire, fog, queued attack and Execute');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
