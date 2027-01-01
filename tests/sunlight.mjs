import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {runnerImport} from 'vite';

const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {shadowOffset,defaultSun,normalizeSun,silhouette,SunLayer,sunlight}=await load('sunlight');
const {levelSun,buildingRise,coverRise}=await load('levelSun');
const {toWorld,toScreen}=await load('iso');
const {TUTS}=await load('tutorials');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b);
const origin=toScreen(0,0);
for(const azimuth of [0,45,90,135,180,225,270,315,359]){
  for(const elevation of [15,45,60,90]){
    const rise=82,d=shadowOffset({azimuth,elevation},rise);
    const v=toWorld(origin.x+d.x,origin.y+d.y);
    const length=rise/(Math.sqrt(.75)*Math.tan(elevation*Math.PI/180)*32*Math.SQRT2);
    near(v.x,-length*Math.sin(azimuth*Math.PI/180));
    near(v.y,length*Math.cos(azimuth*Math.PI/180));
    const poly=silhouette(toScreen,{x:1,y:2,w:3,d:1},d);
    // Same winding on either side of the isometric axes.
    poly.forEach(([x,y],i)=>{
      const [a,b]=poly[(i+1)%poly.length],[u,v]=poly[(i+2)%poly.length];
      assert.ok((a-x)*(v-b)>(b-y)*(u-a));
    });
  }
}
assert.deepEqual(normalizeSun({azimuth:-90,elevation:3}),{azimuth:270,elevation:15});
assert.deepEqual(normalizeSun({azimuth:NaN,elevation:Infinity}),defaultSun);
assert.deepEqual(shadowOffset({...defaultSun,elevation:90},106),{x:0,y:0});
const custom={azimuth:270,elevation:30};
const map=TUTS.tut1.map();
assert.equal(levelSun({...map,sun:custom},'tut1'),custom);
assert.notDeepEqual(levelSun(map,'tut1'),levelSun(map,'tut0'));
const rises=map.buildings.map(b=>buildingRise(b,null,true,false));
assert.deepEqual([...new Set(rises)].sort((a,b)=>a-b),[82,106]);
for(const wall of map.walls)assert.equal(coverRise(map,wall.x,wall.y,null,true,false,false),wall.h===2?54:36);

// No GPU needed. A single compound path per band, no idle uploads, local
// invalidation on retirement, and no stale texture on retry.
globalThis.Path2D=class {count=0;moveTo(){this.count++}lineTo(){}closePath(){}};
const textures=new Map(),events=new EventEmitter();
const context={save(){},restore(){},clearRect(){},translate(){},clip(){}};
const scene={events,textures:{
  exists:k=>textures.has(k),remove:k=>textures.delete(k),
  createCanvas(key){
    const tex={key,setFilter(){},calls:0,context:{...context,fill(p){tex.last=p.count}},refresh(){this.calls++}};
    textures.set(key,tex);return tex;
  }
},add:{image:()=>({setDepth(){return this},setAlpha(){return this},setOrigin(){return this}})}};
const layer=new SunLayer(scene,map,toScreen);
const img=new EventEmitter(),b=map.buildings[0];
const one=layer.add(b,106,img),two=layer.add(b,106);
assert.equal(sunlight(scene).forSprite(img),one);
const local=[...textures.values()];
layer.add({...b,x:b.x+24},106);
const distant=[...textures.values()].filter(t=>!local.includes(t));
assert.ok(local.length && distant.length);
events.emit('postupdate');events.emit('postupdate');
assert.ok(local.every(t=>t.calls===1 && t.last===2));
two.setVisible(false);events.emit('postupdate');
assert.ok(local.every(t=>t.calls===2 && t.last===1));
one.setAlpha(.96);events.emit('postupdate');
assert.ok(local.every(t=>t.calls===2));
img.emit('destroy');events.emit('postupdate');
assert.ok(local.every(t=>t.last===0));
assert.equal(layer.forSprite(img),undefined);
assert.ok(distant.every(t=>t.calls===1));
events.emit('shutdown');
assert.equal(textures.size,0);assert.equal(events.listenerCount('postupdate'),0);
console.log('Sun direction, height, level selection, winding, cache and cleanup passed.');
