import assert from 'node:assert/strict';
import {runnerImport} from 'vite';

const load = async name => (await runnerImport('./src/' + name + '.ts', {configFile: false})).module;
const {crossing, tile, pad} = await load('crossing');
const {toScreen} = await load('iso');
const {preloadGarrison, placeGarrison, garrisonBuilding, garrisonCover, hitsGarrison} = await load('garrisonArt');
const map = crossing.map();
assert.equal(map.theme, 'garrison');
assert.equal(map.blocked.filter(v => !v).length, 647);

const loaded = new Set(), frames = new Map(), images = [];
const texture = {
  setFilter() {},
  has: name => frames.has(name),
  add(name, source, x, y, width, height) {
    assert(x >= 0 && y >= 0 && x + width <= 1152 && y + height <= 1104);
    frames.set(name, {name,width,height});
  }
};
const scene = {
  load: {image: name => loaded.add(name)},
  textures: {exists: name => loaded.has(name), get: () => texture},
  add: {image(x, y, key, name) {
    const img = {x, y, texture:{key}, frame:frames.get(name), scene,
      setDisplaySize(w,h) { this.w=w; this.h=h; return this; },
      setOrigin(a,b) { this.displayOriginX=a*this.frame.width; this.displayOriginY=b*this.frame.height; return this; },
      setScale(k) { this.scaleX=this.scaleY=k; return this; },
      setDepth(z) { this.depth=z; return this; }};
    images.push(img);
    return img;
  }}
};
assert.equal(placeGarrison(scene), false);
preloadGarrison(scene);
loaded.delete('garrison-cover');
assert.equal(placeGarrison(scene), false);
assert.equal(images.length, 0, 'never draw a partial city over the fallback');
preloadGarrison(scene);
assert(placeGarrison(scene));
const plate = images[0], origin = tile(0,0);
const p = toScreen(origin.x,origin.y);
assert.equal(plate.x-plate.w/2, p.x-1280);
assert.equal(plate.y-plate.h/2, p.y-432);
assert.deepEqual(toScreen(pad.x,pad.y),toScreen(map.playerStart.x,map.playerStart.y));

const before = structuredClone(map);
for (const b of [...map.buildings].reverse()) {
  const img = garrisonBuilding(scene,b);
  const center = toScreen(b.x+b.w/2,b.y+b.d/2);
  assert.equal(img.x,center.x);
  assert.equal(img.depth,center.y);
  assert.equal(img.y,toScreen(b.x+b.w,b.y+b.d).y);
  assert.equal(img.frame.width * img.scaleX,32*(b.w+b.d));
  scene.textures.getPixelAlpha = (x,y,key,name) => {
    assert.equal(name,img.frame.name);
    assert.equal(x,img.frame.width/2);
    assert.equal(y,img.frame.height-40);
    return 255;
  };
  assert(hitsGarrison(img,img.x,img.y-20));
  scene.textures.getPixelAlpha = () => 0;
  assert(!hitsGarrison(img,img.x,img.y-20));
}
for (const {x,y,h} of [...map.walls,...map.rocks]) {
  const img = garrisonCover(scene,x,y,h ?? 2);
  assert.equal(img.depth,toScreen(x+.5,y+.5).y);
  assert.equal(img.y,toScreen(x+1,y+1).y);
}
assert.equal(frames.size,11);
assert.equal(images.length,43);
assert.deepEqual(map,before);
console.log('Canal plate, 8 buildings, 34 cover tiles, fire taps and missing-art fallback passed.');

// The street grid and projected scenery share the same sensor data.
const {drawCanalFog, canalSkyline, lightCanalCover, CANAL_SKY} = await load('garrisonArt');
const atlas = new Map();
let cleanup;
const skyline = canalSkyline({
  textures: { exists:key=>loaded.has(key), get:()=>({
    has:key=>atlas.has(key), add:(key,src,x,y,w,h)=>atlas.set(key,{x,y,w,h})
  }) },
  make: { image(opts) {
    assert.equal(opts.add,false);
    assert(atlas.has(opts.frame));
    return {...opts, setOrigin(v){assert.equal(v,0);return this;}, destroy(){atlas.delete(opts.frame);}};
  } },
  events: { once(event,handler){assert.equal(event,'shutdown');cleanup=handler;} }
},map);
assert.equal(skyline.filter(s=>s.mask.frame.startsWith('block')).length,16);
for(const {cells} of skyline) {
  assert(cells.length && cells.every(i=>i>=0 && i<map.w*map.h && !map.island[i] && map.blocked[i]));
}
const cuts = [];
const pen = {
  clear() { cuts.length=0; return this; },
  fillStyle(color,alpha) { assert.equal(alpha,1); return this; },
  fillPoints(points,closed) { assert(closed); cuts.push(points); return this; }
};
const fog = {
  clear() { this.full=false; return this; },
  fill(color) { assert.equal(color,CANAL_SKY); this.full=true; return this; },
  erase([mask,...images]) {
    assert(this.full); assert.equal(mask,pen);
    this.lit=new Set(images.map(img=>img.frame));
    return this;
  },
  setAlpha(alpha) { this.alpha=alpha; return this; }
};
const vis = new Uint8Array(map.w * map.h);
vis[0]=1; // outside the city
drawCanalFog(map,vis,pen,fog,skyline);
assert.equal(cuts.length,0);
assert.equal(fog.lit.size,0);
const bank = tile(1,7);
const water = tile(1,8);
for (const {x,y} of [bank, water, tile(2,8), tile(3,8)]) vis[y*map.w+x]=1;
const remembered = vis.slice();
drawCanalFog(map,vis,pen,fog,skyline);
assert.deepEqual(vis, remembered);
assert.equal(cuts.length,2);
assert.equal(cuts[0][0].x,toScreen(bank.x,bank.y).x);
assert.equal(cuts[1][0].x,toScreen(water.x,water.y).x);
assert.equal(cuts[1][1].x,toScreen(water.x+3,water.y).x+.5);
vis.fill(0);
drawCanalFog(map,vis,pen,fog,skyline);
assert.equal(cuts.length,0,'leaving sight restores fog even after exploration');

const corner=tile(18,30);
vis[corner.y*map.w+corner.x]=1;
drawCanalFog(map,vis,pen,fog,skyline);
assert.equal(cuts.length,3,'corner tile and both exposed faces of the board');
vis.fill(0);
vis[skyline[0].cells[0]]=1;
drawCanalFog(map,vis,pen,fog);
assert.equal(cuts.length,1,'missing mask texture falls back to live tile sight');

const {Sim}=await load('sim');
const {tutSquad,setupTut}=await load('tutorials');
const sim=new Sim(crossing.map(),tutSquad(crossing));
setupTut(sim,crossing,{});
const [kestrel,bastion]=sim.player;
bastion.alive=false;
const seen=new Set();
function look(x,y,torso) {
  const pos=tile(x,y);
  assert(!sim.map.blocked[Math.floor(pos.y)*map.w+Math.floor(pos.x)]);
  Object.assign(kestrel,pos,{torso});
  sim.updateVision();
  const saved=[sim.vis.slice(),sim.explored.slice(),new Set(sim.playerSees)];
  drawCanalFog(sim.map,sim.vis,pen,fog,skyline);
  assert.deepEqual([sim.vis,sim.explored,sim.playerSees],saved);
  for (const key of fog.lit) seen.add(key);
}
look(-.5,21.5,Math.PI);
assert(fog.lit.has('block13') && fog.lit.has('rail3'));
assert(!fog.lit.has('block3'),'north tower beyond range');
look(-.5,21.5,0);
assert(!fog.lit.has('block13') && !fog.lit.has('rail3'),'turning away restores fog');
look(-.5,21.5,Math.PI);
assert(fog.lit.has('block13'),'reacquired a previously seen tower');
look(5.5,1.5,-Math.PI/2);
assert(fog.lit.has('block3'));
look(5.5,1.5,Math.PI/2);
assert(!fog.lit.has('block3'));
look(1.5,3.5,-Math.PI/2);
assert(!fog.lit.has('block2'),'the playable building blocks sight toward the skyline');
for(let y=-1.5;y<31;y++){
  const at=tile(-4,Math.floor(y));
  if(!map.blocked[at.y*map.w+at.x])look(-3.5,y,Math.PI);
}
for(let x=-3.5;x<19;x++)look(x,-1.5,-Math.PI/2);
assert.deepEqual([...atlas.keys()].filter(key=>!seen.has(key)),[],'every part of the district can be lit');
cleanup();
assert.equal(atlas.size,0);
console.log('PASS  Canal skyline and metro react to sight, facing, occlusion and range');

const src = {width:1152,height:1104};
const base = {getSourceImage:()=>src, has:name=>frames.has(name)};
const dimFrames = new Map();
let copies=0;
const dim = {
  context: {
    drawImage(image) { assert.equal(image,src); },
    fillRect() {
      assert.equal(this.globalCompositeOperation,'source-atop');
      assert.equal(this.globalAlpha,fog.alpha);
      assert.equal(this.fillStyle,'#'+CANAL_SKY.toString(16));
    }
  },
  refresh(){}, setFilter(){},
  has: name=>dimFrames.has(name),
  add(name,source,x,y,w,h) { dimFrames.set(name,[x,y,w,h]); }
};
const kit = images[1].texture.key;
const original = {name:'4',cutX:48,cutY:468,cutWidth:192,cutHeight:260};
const piece = {texture:{key:kit},frame:original,scene:{textures:{
  exists:key=>key===kit || copies>0,
  get:key=>key===kit?base:dim,
  createCanvas(){copies++;return dim;}
}},setTexture(key,name){assert.equal(name,original.name);this.texture={key};}};
for (let i=0;i<3;i++) {
  lightCanalCover(piece,false);
  assert.notEqual(piece.texture.key,kit);
  assert.deepEqual(dimFrames.get('4'),[48,468,192,260]);
  lightCanalCover(piece,true);
  assert.equal(piece.texture.key,kit);
}
assert.equal(copies,1);
console.log('PASS  Matched terrain and cover lighting, water, live sight and off-board skyline');
