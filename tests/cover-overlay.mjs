import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { runnerImport } from 'vite';
const { CoverOverlay, occlusionOps }=(await runnerImport('./src/coverOverlay.ts',{configFile:false})).module;
const terrain={depth:30,unit:false}, mech={depth:20,unit:true};
assert.deepEqual(occlusionOps([mech,terrain],10),[
  {surface:mech,erase:false},{surface:terrain,erase:true}]);
assert.deepEqual(occlusionOps([mech,terrain],25),[{surface:terrain,erase:true}]);
assert.deepEqual(occlusionOps([terrain,mech],40),[]);

// Optional headless Canvas pixel test, using a native Canvas implementation
// supplied by the test environment; the core depth test needs only Vite.
if (process.env.COVER_TEST_CANVAS) {
  const {createCanvas}=createRequire(import.meta.url)(process.env.COVER_TEST_CANVAS);
  globalThis.document={createElement:()=>createCanvas(1,1)};
  const textures=[];
  const scene={
    events:{once(){}},
    textures:{createCanvas(key,w,h){
      const c=createCanvas(w,h), ctx=c.getContext('2d');
      const t={key,context:ctx,width:w,height:h,refresh(){},setSize(w,h){c.width=w;c.height=h;this.width=w;this.height=h;}};
      textures.push(t);return t;
    }},
    add:{image(){const a={setOrigin:()=>a,setDepth:()=>a,setScale:()=>a,setSizeToFrame:()=>a,setVisible:()=>a,setPosition(x,y){a.x=x;a.y=y;return a;}};return a;}},
  };
  const overlay=new CoverOverlay(scene);
  function sprite(x,y,depth,unit,raw=false){
    const c=createCanvas(10,10),g=c.getContext('2d');
    g.fillStyle='white';g.fillRect(0,0,5,10); // transparent right half
    const image=raw?new Uint8Array(g.getImageData(0,0,10,10).data):c;
    const source={image,width:10,height:10,glTexture:raw?{pixels:image}:undefined};
    const img={x,y,depth,visible:true,active:true,alpha:1,scaleX:1,scaleY:1,rotation:0,flipX:false,flipY:false,displayOriginX:0,displayOriginY:0,
      getBounds:()=>({x,y,width:10,height:10}),frame:{source,cutX:0,cutY:0,cutWidth:10,cutHeight:10,width:10,height:10}};
    return {img,unit};
  }
  function run(surfaces,depth=10){
    overlay.frame(surfaces);overlay.begin({x:20,y:20},16,1);
    const p=overlay.layer(depth);
    p.lineStyle(2,0xff0000,1);p.lineBetween(10,20,30,20);
    overlay.end();
    const t=textures[0], rect=overlay.rect;
    return x=>t.context.getImageData((x-rect.x)*2,(20-rect.y)*2,1,1).data[3];
  }
  let alpha=run([sprite(15,15,30,false)]);
  assert.ok(alpha(17)>240,'front wall must not hide guide');
  alpha=run([sprite(15,15,20,true)]);
  assert.equal(alpha(17),0,'front mech masks guide');
  assert.ok(alpha(22)>240,'transparent part of silhouette leaves guide intact');
  alpha=run([sprite(15,15,20,true)],25);
  assert.ok(alpha(17)>240,'guide in front of mech stays visible');
  alpha=run([sprite(15,15,20,true),sprite(15,15,30,false)]);
  assert.ok(alpha(17)>240,'wall hides the farther mech, not the guide');
  alpha=run([sprite(15,15,30,true),sprite(15,15,20,false)]);
  assert.equal(alpha(17),0,'mech in front of wall still masks guide');
  alpha=run([sprite(15,15,20,true,true)]);
  assert.equal(alpha(17),0,'RGBA-backed 3D model also masks guide');
  assert.ok(alpha(22)>240);
  console.log('PASS 7 pixel-level terrain/unit visibility and RGBA tests');
}
console.log('PASS cover overlay depth ordering');
