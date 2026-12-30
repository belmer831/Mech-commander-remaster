// Exercise the actual scene callbacks with an unmeasured HUD and a fixed clock.
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {runnerImport} from 'vite';

const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false,plugins:[{
  name:'skip-styles',enforce:'pre',
  resolveId(id){if(id.endsWith('.css'))return '\0style';},
  load(id){if(id==='\0style')return 'export default {}';}
}]})).module;
const {flyover}=await load('crossingFlyover');
const {crossing,tile,zones,marks}=await load('crossing');
const {toScreen,toWorld}=await load('iso');
const field=crossing.map();
const player=crossing.squad.map(u=>tile(...u.at));
const scout=toScreen(player[0].x,player[0].y);
const destinations=[marks.SOS,zones[1].center,zones[2].center].map(p=>toScreen(p.x,p.y));
const feet=toScreen(player[1].x,player[1].y);

function run(width,height,skipAt){
  let time=0,starts=0;
  const events=new EventEmitter();
  const labels=[],titles=[];
  const el={style:{},offsetWidth:width,querySelector(selector){
    if(selector==='strong')return {set textContent(v){titles.push(v);}};
    if(selector==='small')return {set textContent(v){labels.push(v);}};
    return this;
  },addEventListener(){},focus(){},remove(){}};
  globalThis.document={createElement:()=>el,body:{append(){}}};
  globalThis.performance={now:()=>time};
  const ink=new Proxy({},{get:()=>()=>ink});
  const cam={width,height,zoom:.76,centerOn(x,y){
    this.x=x; this.y=y; this.scrollX=x-width/2; this.scrollY=y-height/2;
  }};
  const pins=[];
  const text=(x,y,label)=>{
    const pin={x,y,label,setOrigin(){return this;},setDepth(){return this;},setResolution(){return this;},
      setAlpha(a){this.alpha=a;return this;},setScale(s){this.scale=s;return this;},
      destroy(){this.destroyed=true;}};
    pins.push(pin);
    return pin;
  };
  const w={sim:{player},zoom:cam.zoom,cameras:{main:cam},events,add:{graphics:()=>ink,text},
    tst:{radio:true},blds:[],
    focusY(){assert.fail('Cannot measure a hidden tray');},
    setZoom(){assert.fail('The camera scale must stay fixed');}};
  flyover(w,()=>{
    starts++;
    const sim={player,enemies:[{alive:true}],time:0,contactHistory:{seen:[]}};
    const radio=crossing.coach(sim,{paused:true,selected:[]},0,w.tst);
    assert.equal(radio.step,'radio');
    w.tst.look=radio.look;
    cam.scrollY+=50; // simulate the initial short-screen tray layout
  });
  assert.deepEqual(pins.map(p=>p.label),['01','02','03']);
  assert.deepEqual([cam.x,cam.y],[(scout.x+feet.x)/2,(scout.y+feet.y)/2-36]);
  let previous=Infinity,approach=Infinity;
  for(time=0;time<=13100;time+=10){
    events.emit('preupdate');
    if(time===skipAt)el.onclick();
    const p=toWorld(cam.x,cam.y);
    assert(field.island[Math.floor(p.y)*field.w+Math.floor(p.x)],'camera left the map at '+time);
    assert.equal(cam.zoom,.76);
    if(!skipAt){
      if(time<=3500){
        const d=Math.hypot(cam.x-destinations[0].x,cam.y-destinations[0].y);
        assert(d<=approach+1e-6,'outbound pan reversed');
        approach=d;
      }
      pins.forEach((pin,i)=>{
        const p=destinations[i];
        if(i!==0 || time>=5700)assert.equal(pin.x,p.x);
        if(time<[3100,7930,10250][i])assert.equal(pin.alpha,0);
        if(time===[3500,8460,10740][i]){
          assert.deepEqual([cam.x,cam.y],[p.x,p.y]);
          assert.equal(pin.alpha,1);
          assert(pin.y<p.y && pin.scale*cam.zoom>=1);
        }
        if(time>=[5700,9400,12000][i] && time<=12300){
          assert.equal(pin.y,p.y);
          assert(pin.alpha>0 && pin.alpha<1 && pin.scale*cam.zoom<.7);
        }
      });
    }
    if(time>=10740){
      const d=Math.hypot(cam.x-feet.x,cam.y-feet.y+36);
      assert(d<=previous+1e-6,'final approach reversed at '+time);
      previous=d;
    }
  }
  if(!skipAt){
    assert.deepEqual(labels,['Objective 01','Objective 02','Objective 03']);
    assert.deepEqual(titles,['Reach Warden','Escort Warden to the depot','Destroy the last tank and extract Warden']);
  }
  assert(pins.every(p=>p.destroyed));
  assert.equal(starts,1);
  assert.equal(w.tst.look,null);
  assert.equal(events.listenerCount('preupdate'),0);
  assert.deepEqual([cam.scrollX+width/2,cam.scrollY+height/2],[feet.x,feet.y-36]);
}
for(const [w,h] of [[390,844],[375,667],[1024,768]]){
  for(const skip of [undefined,300,1900,4000,6500,8500,11000,12600])run(w,h,skip);
}
console.log('PASS  Squad opening, fixed zoom, canal sweep, pin transitions, direct Bastion landing and Skip on three viewport sizes');

const {showBrief,TUTS}=await load('tutorials');
let card;
globalThis.document={getElementById(){},createElement(){return {addEventListener(){}}},head:{appendChild(){}},body:{appendChild(el){card=el;}}};
showBrief(TUTS.tut1,()=>{},()=>{});
assert.match(card.className,/crossing-brief/);
assert.match(card.innerHTML,/Pinned at the Crossing/);
assert.match(card.innerHTML,/radio-wave/);
assert.match(card.innerHTML,/Last transmission/);
assert.match(card.innerHTML,/Kestrel, I can see the bridge\. I can’t get to it\./);
assert.match(card.innerHTML,/behind enemy lines/);
assert.doesNotMatch(card.innerHTML,/retreat/);
assert.match(card.innerHTML,/Start mission/);
showBrief(TUTS.tut0,()=>{},()=>{});
assert.doesNotMatch(card.innerHTML,/radio-wave|Warden/);
console.log('PASS  Transmission and portrait title card are exclusive to Training 02');
