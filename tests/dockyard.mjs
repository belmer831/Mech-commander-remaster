import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runnerImport} from 'vite';

const load=async path=>(await runnerImport('./src/'+path+'.ts',{configFile:false})).module;
const {field}=await load('ambush/field');
const {preloadDock,drawDock,dockStack,dockBarrier,hitsDock,dockShadow}=await load('ambush/dockyard');
const {toScreen,OX,OY}=await load('iso');
const map=field(),before=structuredClone(map);
const frameData=JSON.parse(readFileSync('src/ambush/art/frames.json','utf8'));
const assets=new Map(),images=[],frames=new Map(),refreshes=[];
const canvas=process.env.COVER_TEST_CANVAS?createRequire(import.meta.url)(process.env.COVER_TEST_CANVAS):null;
const kit=canvas&&await canvas.loadImage('src/ambush/art/cargo.webp');
const pixels=kit&&canvas.createCanvas(kit.width,kit.height).getContext('2d');
pixels?.drawImage(kit,0,0);
function texture(){
  return {setFilter(){},has:k=>frames.has(k),add(k,_,x,y,width,height){
    assert(!frames.has(k));
    assert(x>=0&&y>=0&&x+width<=(kit?.width??2048)&&y+height<=(kit?.height??1646));
    frames.set(k,{name:k,cutX:x,cutY:y,width,height});
  }};
}
let alpha=255;
const lit=new Set();
const scene={
  tileState(x,y){return lit.has(y*map.w+x)?2:1},
  load:{image(k){assets.set(k,texture())}},
  textures:{
    exists:k=>assets.has(k),get:k=>assets.get(k),
    getPixelAlpha(x,y,k,name){
      assert.equal(k,'air-stack');
      const f=frames.get(name);
      return pixels?pixels.getImageData(f.cutX+x,f.cutY+y,1,1).data[3]:alpha;
    },
    createCanvas(k,w,h){
      assert(!assets.has(k));
      const context=canvas?canvas.createCanvas(w,h).getContext('2d'):new Proxy({},{
        get:(_,prop)=>prop==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}
      });
      const tex={...texture(),context,refresh(){refreshes.push(k)}};
      assets.set(k,tex);
      return tex;
    }
  },
  add:{image(x,y,key,name){
    const frame=frames.get(name);
    const obj={x,y,frame,texture:{key},scene,visible:true,
      setOrigin(u,v=u){if(frame){this.displayOriginX=u*frame.width;this.displayOriginY=v*frame.height}return this},
      setScale(z){this.scaleX=this.scaleY=z;return this},
      setDepth(d){this.depth=d;return this},
      setAlpha(a){this.alpha=a;return this},
      setVisible(v){this.visible=v;return this}
    };
    images.push(obj);return obj;
  }}
};
assert(!drawDock(scene,map));
preloadDock(scene);
assets.delete('air-stack');
assert(!drawDock(scene,map));
assert.equal(images.length,0,'never layer a partial plate over the fallback terrain');
preloadDock(scene);
const haze=drawDock(scene,map);
assert.deepEqual([images[0].x,images[0].y,images[0].depth],[OX,OY+512,-100]);
assert.equal(frames.size,19);
const byFootprint=new Set();
for(const b of [...map.buildings].reverse()){
  const img=dockStack(scene,b);
  const key=[b.x,b.y,b.w,b.d].join(',');
  byFootprint.add(key);
  assert.equal(img.frame.name,key);
  const p=toScreen(b.x+b.w/2,b.y+b.d/2);
  assert.deepEqual([img.x,img.y,img.depth,img.scaleX],[p.x,p.y,p.y,.5]);
  assert(Math.abs(img.displayOriginX-frameData[key][4])<1e-6);
  assert(Math.abs(img.displayOriginY-frameData[key][5])<1e-6);
  alpha=255;
  assert(hitsDock(img,img.x,img.y-16));
  alpha=0;
  assert(!hitsDock(img,img.x-img.displayOriginX/2+.25,img.y-img.displayOriginY/2+.25));
  const shadow=dockShadow(scene,b);
  assert(shadow.depth>-100&&shadow.depth<-40);
}
assert.equal(byFootprint.size,17);
const barriers=map.walls.map(({x,y})=>{
  const img=dockBarrier(scene,x,y),p=toScreen(x+.5,y+.5);
  assert.deepEqual([img.x,img.y,img.depth],[p.x,p.y,p.y]);
  return img.frame.name;
});
assert.equal(barriers.filter(k=>k==='shield').length,7);
assert.equal(barriers.filter(k=>k==='bollard').length,21);
assert.deepEqual(map,before);
const mask=images[1],surface=assets.get(mask.texture.key).context;
haze();
assert(mask.visible);
if(canvas){
  assert.equal(surface.getImageData(440,220,1,1).data[3],0,'never double-shade playable tiles');
  assert.equal(surface.getImageData(310,172,1,1).data[3],255,'shade the west quay');
}
const count=refreshes.length;
lit.add(12*map.w+10);
haze();
assert.equal(refreshes.length,count,'interior changes do not redraw the waterfront');
lit.add(16*map.w);
haze();
assert.equal(refreshes.length,count+1);
if(canvas)assert(surface.getImageData(310,172,1,1).data[3]<80,'reveal scenery when approaching the water');
for(let j=0;j<map.h;j++)lit.add(j*map.w);
for(let i=0;i<map.w;i++)lit.add(i);
haze();
assert(!mask.visible,'clear survey');
lit.clear();haze();
assert(mask.visible);
assert(drawDock(scene,map),'reuse existing frames and textures after retry');
console.log('PASS Dead Air plate, 17 structures, 28 barriers, fire taps, fog transitions, retry and fallback');
