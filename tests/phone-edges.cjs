// Serve dist on localhost:4173. Exercise independent screen and viewport sizes
// as reported by old and current iOS Home Screen app shells.
const { webkit, chromium } = require('playwright');
const assert = require('node:assert/strict');
const engine = process.argv[2] === 'webkit' ? webkit : chromium;

(async () => {
  const browser = await engine.launch();
  try {
    for (const [name,width,height,screenHeight,top,bottom,installed] of [
      ['oversize',393,793,852,0,34,true],
      ['home',393,793,852,0,34,true],
      ['legacy',393,793,852,59,34,true],
      ['overlay',402,874,874,62,34,true],
      ['tab',393,705,852,0,0,false],
      ['small',320,568,568,0,0,false],
    ]) {
      const page = await browser.newPage({ viewport:{width,height}, screen:{width,height:screenHeight},
        deviceScaleFactor:2, isMobile:true, hasTouch:true });
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('https://fonts.googleapis.com/**',r=>r.abort());
      // A Home Screen install can resolve 100lvh to 852px even though only
      // 793px are available beneath the status bar. Simulate that CSS result.
      await page.addInitScript(({top,bottom,installed,name,screenHeight})=>{
        Object.defineProperty(navigator,'standalone',{value:installed,configurable:true});
        document.addEventListener('DOMContentLoaded',()=>{
          if (name==='oversize') {
            const css=document.createElement('style');
            css.textContent='body{height:'+screenHeight+'px!important}';
            document.head.appendChild(css);
            Object.defineProperty(window,'innerHeight',{value:screenHeight,configurable:true});
          }
          document.documentElement.style.setProperty('--safe-top',top+'px');
          document.documentElement.style.setProperty('--safe-bottom',bottom+'px');
          window.dispatchEvent(new Event('resize'));
        });
      },{top,bottom,installed,name,screenHeight});
      page.setDefaultTimeout(10000);
      await page.goto('http://localhost:4173/');
      const expected = height;
      await page.waitForSelector('#hud .dock');
      assert.equal(await page.evaluate(()=>document.body.clientHeight),expected);
      const bounds=sel=>page.locator(sel).boundingBox();
      const edge=async sel=>{const b=await bounds(sel);assert(Math.abs(b.y+b.height-expected)<1,name+' '+sel+' ends at '+(b.y+b.height))};
      await edge('#hud .dock');
      const deploy=await bounds('[data-a=deploy]');
      assert(deploy.y+deploy.height<=height-bottom+1);
      await page.tap('[data-a=deploy]');
      await page.waitForSelector('#combat.plan .track');
      for (const mode of ['plan','execute']) {
        assert.equal(await page.evaluate(()=>window.scrollY),0);
        await edge('canvas'); await edge('#combat footer');
        const button=await bounds('[data-cmd=mode]');
        const header=await bounds('#combat header'), tray=await bounds('#combat footer');
        for(const b of await page.locator('#combat .cmds button').all()) {
          const box=await b.boundingBox();
          assert(box.y+box.height<=height-bottom+1,name+' clipped '+await b.textContent());
          assert(await b.evaluate(el=>{
            const r=el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.x+r.width/2,r.bottom-2));
          }),name+' lower edge unreachable');
        }
        assert((await bounds('[data-cmd=goals]')).y>=top);
        assert(button.height>=44);
        const spill=await page.evaluate(()=>[...document.querySelectorAll('#combat .cmds button,#combat .identity,#combat .squadbar')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.innerText));
        assert.deepEqual(spill,[]);
        console.log(name,mode,'screen',expected,'map',Math.round(tray.y-header.height),'controls end',Math.round(button.y+button.height));
        if (process.env.SHOTS) await page.screenshot({path:'/tmp/'+name+'-'+mode+'.png',scale:'css'});
        if(mode==='plan') {
          await page.tap('[data-cmd=mode]');
          await page.waitForSelector('#combat .guns');
        }
      }
      assert.deepEqual(errors,[]);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
