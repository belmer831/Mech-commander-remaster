// Serve vite build --mode review, then run with the same setup as first-contact.cjs.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const copy = require('../src/firstContactText.json');
(async () => {
 const browser = await chromium.launch();
 try {
  const width = +(process.env.WIDTH || 390);
  const page = await browser.newPage({viewport:{width,height:width===320 ? 568 : 844},isMobile:true,hasTouch:true});
  const errors = [];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  await page.addInitScript(() => localStorage.setItem('mech-pause-on-discovery','on'));
  await page.goto((process.env.URL || 'http://localhost:4173/')+'?training=first-contact');
  const step = page.locator('[data-cmd=step]');
  const previous = page.locator('[data-cmd=previous]');
  await step.waitFor({timeout:15000});
  const read = () => page.evaluate(()=>{
    const w=window.game.scene.getScene('world'), c=w.coach, s=w.sim;
    return { selected:w.live().map(u=>u.id), mode:w.ui.mode, armed:w.ui.abUnit?.id,
      positions:s.units.map(u=>[u.id,u.hp,u.x,u.y,u.target?.id,u.order]), parts:s.player[0].parts,
      crates:s.crates, part:c?.part, title:c?.title,text:c?.text,btn:c?.btn,step:c?.step, time:s.time, paused:w.paused,held:w.reviewHeld, n:s.player.length, seen:w.tst.seen, salvage:s.salvage, result:s.result, error:localStorage.getItem('mc_errors')};
  });
  const navigate = async (button,expected)=>{
    await button.tap({timeout:5000});
    await page.waitForFunction(({text,title})=>{
      const w=window.game.scene.getScene('world');
      return w.coach?.text===text && w.coach?.title===title &&
        document.querySelector('.coach small')?.textContent===title;
    },expected,{timeout:5000});
    assert.deepEqual(await read(),expected);
  };
  const visited=[];
  let last='',wall=false;
  const titles=new Set();
  for(let j=0;j<80;j++){
    await page.waitForTimeout(100);
    const a=await read();
    const label=[a.part,a.title,a.text].join(' ');
    console.log(j, a.time.toFixed(2),a.paused?'plan':a.held?'hold':'run',label,a.result||'',a.error||'');
    assert.equal(a.error,null);
    assert.equal(errors.length,0);
    assert.ok(a.paused||a.held);
    assert.ok(a.text);
    assert.notEqual(label,last);
    assert.equal(await previous.isDisabled(),j===0);
    if(j===1 || a.title==='Damage Report' || a.title==='Meet the Artillery' ||
       a.step==='land' || a.title==='An Opening'){
      const count=Math.min(j,2);
      for(let i=j-1;i>=j-count;i--) await navigate(previous,visited[i]);
      for(let i=j-count+1;i<j;i++) await navigate(step,visited[i]);
      await navigate(step,a);
    }
    visited.push(a);
    titles.add(a.title);
    last=label;
    if(a.title===copy.heavyHeading.text && a.part===4){
      assert.ok(a.seen && a.paused && a.n===1 && a.salvage>0);
      wall=true;
    }
    if(a.title==='Meet the Artillery') {
      assert.equal(a.n,2);
      assert.equal(visited.at(-2).title,copy.heavyHeading.text);
      assert.equal(a.btn,'card1');
      assert.equal(a.paused,false);
    }
    if(a.title==='Behind the Barricade'){
      const description=await page.locator('.coach-description').innerText();
      if (a.paused) assert.equal(a.btn,'mode');
      else assert.ok(a.held);
      assert.match(description,/green arc.*legs and torso/);
      assert.doesNotMatch(description,/tactical pause/);
    }
    if (a.title==='Focus Fire') assert.ok(!a.paused && !a.btn && /Kestrel/.test(a.text));
    if (a.title==='Warlord Spotted') assert.ok(a.paused);
    if(a.title==='Second Tank Spotted'){
      assert.match(a.text,/gold ring.*Kestrel.*other side/);
      assert.ok(await page.locator('[data-cmd=takeCover]').isVisible());
    }
    if(a.title==='Switch Sides' && a.paused){
      assert.equal(visited.at(-2).title,'Second Tank Spotted');
      assert.equal(a.btn,'mode');
      assert.match(a.text,/Execute/);
    }
    if(a.title==='Incoming Fire'||(a.title==='Switch Sides'&&!a.paused)){
      const exposed=a.title==='Switch Sides';
      const info=await page.evaluate(()=>{
        const w=window.game.scene.getScene('world'), cue=w.coach.coverCue, k=w.sim.player[0];
        return [cue?.id===(w.coach.part===7?w.tst.one:w.tst.two).id,w.sim.coverInfo(k,cue.x,cue.y)?.lvl??0,w.coach.shield===k];
      });
      assert.deepEqual(info,[true,exposed?0:2,true]);
      assert.equal(a.paused,false);
      assert.match(await page.locator('.coach-description').innerText(),exposed?/red|exposed/i:/green arc/i);
      assert.equal(await page.locator('.coach-instruction').count(),exposed?1:0);
      if(exposed) assert.ok(await page.locator('[data-cmd=takeCover]').isVisible());
    }
    if(a.title==='Collect Salvage') assert.ok(!a.paused);
    if(visited.at(-2)?.btn==='vent-0'){
      assert.equal(a.step,'rearAim');
      assert.ok(a.paused && a.mode==='move' && !a.armed && !a.btn);
      assert.match(a.text,/behind it/);
      assert.equal(await page.locator('[data-cmd=coachnext]').innerText(),'Show me');
    }
    if(visited.at(-2)?.step==='rearAim' && visited.at(-2).btn==='ab0'){
      assert.equal(a.step,'rearAim');
      assert.ok(a.paused && a.mode==='ability' && a.armed===a.selected[0]);
      assert.match(a.text,/gold ring/);
      const viewport=page.viewportSize();
      await page.setViewportSize({...viewport,height:viewport.height-32});
      await page.waitForTimeout(300);
      assert.deepEqual(await read(),a,'resizing during Plan preserves the guided jump');
      await page.setViewportSize(viewport);
    }
    if(a.part===9){
      assert.doesNotMatch(await page.locator('.coach').innerText(),/impact|stomp|damage|rear armor/i);
      if(a.step==='land'){
        assert.equal(a.mode,'ability');
        assert.ok(a.paused && a.armed===a.selected[0]);
        assert.match(a.text,/landing spot/);
      }
    }
    if(process.env.SHOTS && ['Meet the Scout',copy.heavyHeading.text,'Indirect fire','Jump Jets','Stay on Target','Damage Report','Overheating'].includes(a.title)){
      await page.waitForTimeout(1050);
      assert.equal((await read()).time,a.time);
      await page.screenshot({path:'/tmp/step-'+width+'-'+j+'.png'});
    }
    if(a.title==='Stay on Target'){
      await page.waitForTimeout(300);
      assert.equal((await read()).time,a.time);
      await page.tap('[data-cmd=resumeReview]');
      await page.waitForFunction(t=>window.game.scene.getScene('world').sim.time > t+0.15,a.time);
    }
    if(process.env.SHOTS && ['Behind the Barricade','Incoming Fire','Second Tank Spotted','Switch Sides'].includes(a.title)){
      await page.waitForTimeout(1050);
      await page.screenshot({path:'/tmp/step-'+width+'-'+j+'.png'});
    }
    if(a.title===copy.rearHitHeading.text||a.title==='Ambush'){
      await page.tap('[data-cmd=resumeReview]');
      await page.waitForFunction(()=>window.game.scene.getScene('world').sim.result==='win');
      assert.equal(await page.evaluate(()=>localStorage.getItem('mech-tutorial-stars')),null);
      break;
    }
    await step.tap({timeout:15000});
  }
  assert.ok(wall);
  assert.ok(visited.some(a=>a.part===10 && a.step==='scanner' && !a.paused && /south/.test(a.text)));
  const sequence=visited.filter(a=>a.part===9 && a.step!=='scanner');
  assert.deepEqual(sequence.slice(0,4).map(a=>a.step || a.btn),['move','linkJump','land','mode']);
  assert.ok(sequence.slice(0,4).every(a=>a.time===sequence[0].time && a.paused));
  const lessons=visited.filter(a=>[7,8].includes(a.part)).map(a=>a.title);
  assert.deepEqual([...new Set(lessons)],['Take cover','Behind the Barricade','Incoming Fire','Second Tank Spotted','Switch Sides']);
  assert.ok(!titles.has('Back in cover') && !titles.has('Shot blocked'));
  for(const title of ['Tactical Pause','Target locked','Collect Salvage','Damage Report','Meet the Artillery','Reloading','Jump Jets','Overcharge','An Opening']) assert.ok(titles.has(title),title);
  console.log('PASS',width);
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
