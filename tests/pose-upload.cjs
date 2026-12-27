// Use a disposable profile against the production build. Optionally set
// POSE_SHEET to save the measured before/after pairs for visual review.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const url=new URL(process.env.URL||'http://127.0.0.1:4173/');
    await p.goto(url.href);
    await require('./training-progress.cjs')(p);
    await p.reload();
    for(const a of ['missions','deploy'])await p.locator('[data-a='+a+']').first().evaluate(el=>el.click());
    await p.waitForFunction(()=>game.scene.keys.world?.views?.filter(v=>v.u.team==='player'&&v.hunter?.modelReady).length===3);
    await p.evaluate(()=>{
      const w=game.scene.keys.world,s=w.sim,u=s.player[0];
      s.spawn({type:'Jackal',group:'test',x:u.x+1,y:u.y-1});
      s.map.reveal=true; s.updateVision(); w.render(.02);
      // Isolate upload parity from intentional CPU masking while behind cover.
      w.coverGuide.draw=()=>false;
    });
    await p.waitForFunction(()=>game.scene.keys.world.views.at(-1)?.hunter?.modelReady);
    const {rows,sheet}=await p.evaluate(save=>{
      game.loop.sleep();
      const w=game.scene.keys.world, squad=w.views.filter(v=>v.u.team==='player');
      squad.push(w.views.at(-1));
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
      canvas.width=1200; canvas.height=780;
      ctx.fillStyle='#12212a';ctx.fillRect(0,0,1200,780);
      ctx.fillStyle='#f3eddb';ctx.font='bold 28px sans-serif';
      ctx.fillText('MECH COMMANDER     /     POSE COMPARISON',38,52);
      ctx.font='bold 18px monospace';ctx.fillStyle='#9cd6cd';
      ctx.fillText('01   CURRENT UPLOAD',38,158);
      ctx.fillText('02   DIRECT UPLOAD',38,454);
      const rows=[];
      for(const [i,v] of squad.entries()) {
        const h=v.hunter,tex=h.texture,src=tex.source[0],m=h.rig.model,gl=m.gl,dst=src.glTexture;
        const n=src.width, row=n*4, a=new Uint8Array(n*row), b=new Uint8Array(n*row);
        const x=20+290*i;
        ctx.font='bold 21px sans-serif'; ctx.fillStyle='#f1ddbc';
        ctx.fillText(v.u.name.toUpperCase(),x+18,106);
        for (let j=0;j<3;j++) {
          h.next=-1;h.battle(w.sim,v.u,.075,.3+j*1.65,.15+j*1.7,0,w.zoom,1);
          let reads=0;
          const read=gl.readPixels;
          gl.readPixels=function(...args){reads++;return read.apply(this,args)};
          const ok=m.draw(h.rig.world,tex,h.radius);
          gl.readPixels=read;
          if(!ok)throw Error('Cannot render '+v.u.name);
          read.call(gl,0,0,n,n,gl.RGBA,gl.UNSIGNED_BYTE,a);
          for(let y=0;y<n;y++)b.set(a.subarray((n-1-y)*row,(n-y)*row),y*row);
          // A hit must read the latest GPU mask exactly once, with no
          // animation-time readbacks or further reads for a repeated hit.
          let masks=0;
          const maskRead=dst.gl.readPixels;
          dst.gl.readPixels=function(...args){masks++;return maskRead.apply(this,args)};
          const hit=h.covers(h.high.x,h.high.y);
          h.covers(h.high.x,h.high.y);
          dst.gl.readPixels=maskRead;
          let diff=0,alpha=0,visible=0;
          for(let k=0;k<b.length;k++){
            if(k%4===3&&b[k]>127)visible++;
            if(b[k]!==dst.pixels[k]){diff++;if(k%4===3)alpha++;}
          }
          rows.push({name:v.u.name,j,reads,masks,hit,diff,alpha,visible});
          if(save&&j===0)for (const [r,data] of [b,dst.pixels].entries()) {
            const y=172+296*r;
            ctx.fillStyle='#b6a78e';ctx.fillRect(x+7,y,268,242);
            const img=ctx.createImageData(n,n),tmp=document.createElement('canvas');
            tmp.width=tmp.height=n;
            for(let k=0;k<data.length;k+=4){
              const opacity=data[k+3];img.data[k+3]=opacity;
              if(opacity)for(let c=0;c<3;c++)img.data[k+c]=data[k+c]*255/opacity;
            }
            tmp.getContext('2d').putImageData(img,0,0);
            ctx.save();ctx.beginPath();ctx.rect(x+7,y,268,242);ctx.clip();
            ctx.drawImage(tmp,x+141-153,y+121-153,306,306);ctx.restore();
          }
        }
        ctx.fillStyle='#9cd6cd';ctx.font='17px monospace';
      }
      ctx.fillText(rows.reduce((s,r)=>s+r.diff,0)+' channel differences across 12 poses   /   WebGL   /   Chromium',38,748);
      return {rows,sheet:save?canvas.toDataURL():null};
    },!!process.env.POSE_SHEET);
    console.table(rows);
    if(sheet)require('node:fs').writeFileSync(process.env.POSE_SHEET,Buffer.from(sheet.split(',')[1],'base64'));
    assert.ok(rows.every(r=>r.reads===0 && r.masks===1 && r.diff===0 && r.visible>100));
    // A rejected cross-context upload must repaint on the same frame and
    // keep subsequent poses on the working path.
    const fallback=await p.evaluate(()=>{
      const h=game.scene.keys.world.views.at(-1).hunter;
      const out=h.texture.source[0].glTexture.gl, upload=out.texSubImage2D;
      let attempts=0, cpu=0;
      out.texSubImage2D=function(...args) {
        if(args.at(-1) instanceof HTMLCanvasElement){attempts++;throw Error('Unsupported transfer')}
        cpu++;
        return upload.apply(this,args);
      };
      try {
        const draw=()=>h.rig.model.draw(h.rig.world,h.texture,h.radius);
        return [draw(),draw(),attempts,cpu];
      } finally { out.texSubImage2D=upload; }
    });
    assert.deepEqual(fallback,[true,true,1,2]);
    assert.deepEqual(errors,[]);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
