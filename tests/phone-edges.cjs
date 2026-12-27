// Serve dist on localhost:4173. Exercise independent screen and viewport sizes
// as reported by old and current iOS Home Screen app shells.
const { webkit, chromium } = require('playwright');
const assert = require('node:assert/strict');
const engine = process.argv[2] === 'webkit' ? webkit : chromium;

(async () => {
  const browser = await engine.launch();
  try {
    for (const [name,width,height,screenHeight,top,bottom,installed,reserved=bottom] of [
      ['oversize',393,793,852,0,34,true],
      ['home',393,793,852,0,34,true],
      // Only the overlay shell starts at physical y=0. The area below
      // its visible viewport can already contain the home indicator.
      ['legacy',393,793,852,59,34,true,0],
      ['partial',393,821,852,59,34,true,3],
      ['resumed',393,852,852,59,34,true],
      ['covered',393,550,852,59,34,true],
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
          if (name==='resumed') {
            // Reproduce a stale root measurement at launch and after resize.
            Object.defineProperty(document.documentElement,'clientHeight',{value:screenHeight-top,configurable:true});
            Object.defineProperty(window.visualViewport,'height',{value:screenHeight-top,configurable:true});
          }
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
      page.setDefaultTimeout(30000);
      await page.goto('http://localhost:4173/');
      let expected = name==='resumed' ? screenHeight-top : height;
      await page.waitForSelector('#hud .dock');
      assert.equal(await page.evaluate(()=>document.body.clientHeight),expected);
      const bounds=sel=>page.locator(sel).boundingBox();
      const edge=async sel=>{const b=await bounds(sel);assert(Math.abs(b.y+b.height-expected)<1,name+' '+sel+' ends at '+(b.y+b.height))};
      await edge('#hud .garage-tabs');
      const dock = await bounds('#hud .dock'), nav = await bounds('#hud .garage-tabs');
      assert(Math.abs(dock.y+ dock.height-nav.y)<1, name+' bay rests above navigation');
      await require('./training-progress.cjs')(page);
      await page.tap('[data-a=missions]');
      const deploy=await bounds('[data-a=deploy]');
      const hangarTop=await page.locator('#hud .bar').evaluate(el=>parseFloat(getComputedStyle(el).paddingTop));
      assert.equal(hangarTop,top,name+' hangar top');
      assert(deploy.y+deploy.height<=expected+1);
      assert(deploy.y+deploy.height<=screenHeight-bottom+1);
      await page.tap('[data-a=deploy]');
      await page.waitForSelector('#combat.plan .track');
      if(name==='resumed') {
        await edge('#combat footer');
        await page.evaluate(()=>{
          delete window.visualViewport.height;
          window.visualViewport.dispatchEvent(new Event('resize'));
        });
        expected=height;
        await page.waitForFunction(h=>document.body.clientHeight===h,height);
      }
      for (const mode of ['plan','execute']) {
        assert.equal(await page.evaluate(()=>window.scrollY),0);
        await edge('canvas'); await edge('#combat footer');
        const button=await bounds('[data-cmd=mode]');
        const header=await bounds('#combat header'), tray=await bounds('#combat footer');
        for(const b of await page.locator('#combat .cmds button').all()) {
          const box=await b.boundingBox();
          assert(box.y+box.height<=height+1,name+' clipped '+await b.textContent());
          assert(box.y+box.height<=screenHeight-bottom+1,name+' home indicator');
          assert(Math.abs(height-box.y-box.height-Math.max(7,reserved))<1,name+' excess footer space');
          assert(await b.evaluate(el=>{
            const r=el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.x+r.width/2,r.bottom-2));
          }),name+' lower edge unreachable');
        }
        assert.equal((await bounds('[data-cmd=goals]')).y,top+3,name+' objective top');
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
