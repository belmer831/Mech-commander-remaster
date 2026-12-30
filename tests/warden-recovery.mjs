// node tests/warden-recovery.mjs
// Run the garage pose logic on the shipping 03C rig without starting Phaser.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {runnerImport} from 'vite';
import {rolldown} from 'rolldown';

const load=async file=>(await runnerImport('./src/'+file+'.ts',{configFile:false})).module;
const bundle=await rolldown({input:'./src/hunter.ts',platform:'node',plugins:[{
  name:'headless-rig',
  resolveId(name){
    if(['phaser','./hunterRenderer','./art'].includes(name))return '\0mock:'+name;
  },
  load(id){
    if(id.startsWith('\0mock:'))return 'export default {}; export const SPR=256,RAIDER="raider/r16c",renderer=()=>globalThis.wardenModel,preloadHunter=()=>{}';
  }
}]});
const {output:[{code}]}=await bundle.generate({format:'esm'});
await bundle.close();
const {Rig,Hunter}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const {rescueArmor}=await load('crossing');
const {PATCH_FRACTION}=await load('campaign');
const {CHASSIS}=await load('sim');
const {platedRanges}=await load('discovery/wardenRecovery');
const {recoveryHardware}=await load('discovery/wardenHardware');
const {smokePass}=await load('discovery/wardenSmoke');
const {bayPlacement}=await load('discovery/bay');
const bytes=gunzipSync(readFileSync('public/warden/03c-p1.bin'));
const start=bytes.readUInt32LE()+4;
const layout=JSON.parse(bytes.toString('utf8',4,start));
const id=Object.fromEntries(layout.names.map((name,i)=>[name,i]));
const indices=start+layout.vertices*16;
const samples=new Int16Array(bytes.buffer,bytes.byteOffset+indices+layout.indices*2);
const rig=new Rig({layout,id,samples}),full=CHASSIS.Warden.parts;
// Keep a single bay alive while changing armor, like the repair sheet.
let drawn;
globalThis.wardenModel=Object.assign(rig.model,{
  draw(_world,_texture,_radius,_ranges,options){drawn=options;return true;}
});
const texture={},soles=[];
const contacts={
  clear(){soles.length=0;},fillStyle(){return this;},
  fillPoints(points){soles.push(points);}
};
const bay=Object.assign(Object.create(Hunter.prototype),{
  bay:bayPlacement('Medium'),asset:'hunter/d1',requested:true,reduceMotion:{matches:false},
  rig,texture,contacts,tint:0xd8c8b8,high:{texture},low:{setVisible(){}},
  scene:{cache:{binary:{get(){}}}}
});
function frame(armor,t=0) {
  bay.elapsed=t;bay.next=-1;drawn=undefined;
  bay.hangar(0,armor,['ac','las','srm4']);
  assert(rig.world.every(Number.isFinite));
  assert.equal(drawn.tint,0xffffff);
  return drawn.recovery;
}
const joint=name=>rig.world.slice(id[name]*16,id[name]*16+16);
const present=name=>Math.hypot(...joint(name).slice(0,3))>.99;
const condition=frame(rescueArmor);
assert(condition.leftFrame && !condition.rightFrame && condition.leftSocket && condition.rightSocket);
assert(condition.hull>.99 && condition.left>condition.right && condition.right>0);
assert(!present('Emitter') && !present('Ballistic_Socket'));
const ankles=['L_Ankle','R_Ankle'].map(joint);
let low=Infinity, high=-Infinity;
for(let tick=0;tick<274;tick++){
  frame(rescueArmor,tick/20);
  const height=joint('Optics')[13];
  low=Math.min(low,height);high=Math.max(high,height);
  for(const [i,name] of ['L_Ankle','R_Ankle'].entries()){
    const m=joint(name);
    for(let k=0;k<16;k++)assert(Math.abs(m[k]-ankles[i][k])<.002,'ankle drift');
  }
}
assert(high-low>.14 && high-low<.45,'hydraulic lift and bleed');
bay.reduceMotion.matches=true;
frame(rescueArmor,1);const settled=rig.world.slice();
frame(rescueArmor,3);assert.deepEqual(rig.world,settled);
bay.reduceMotion.matches=false;
assert.equal(frame(full),undefined);
assert(present('Emitter') && present('Ballistic_Socket'));
assert(joint('Optics')[13]>high+.5);
// Revisit each combination through every legal ordering, always at the same
// animation time. A new repair must not inherit any of the preceding pose.
const parts=Object.keys(rescueArmor);
const states=new Map();
// Inspect the two actual plume anchors sent to the shader.
const sources=new Map();
const gl=new Proxy({
  getUniformLocation:(_program,name)=>name,
  uniform4f:(name,x,_y,_z,strength)=>{if(strength>0)sources.set(name,x);}
},{get:(target,key)=>target[key]??(()=>{})});
const smoke=smokePass(gl,()=>({}));
let orders=0;
function explore(armor){
  const remaining=parts.filter(p=>armor[p]<full[p]);
  const key=parts.map(p=>armor[p]).join('/');
  const state=frame(armor,2.5);
  const previous=states.get(key);
  if(previous){
    assert.deepEqual(state,previous.state,key);
    assert.deepEqual(rig.world,previous.pose,key);
    assert.deepEqual(soles,previous.soles,key);
  }else{
    states.set(key,{state,pose:rig.world.slice(),soles:soles.slice()});
    assert.equal(present('Emitter'),armor.la>0,key);
    assert.equal(present('Ballistic_Socket'),armor.ra>0,key);
    if(!remaining.length)assert.equal(state,undefined);
    else{
      assert.equal(state.leftSocket,!armor.la,key);
      assert.equal(state.rightSocket,!armor.ra,key);
      assert.equal(state.armL>0,armor.la>0 && armor.la<full.la,key);
      assert.equal(state.armR>0,armor.ra>0 && armor.ra<full.ra,key);
      assert.equal(state.leftFrame,!armor.ll,key);
      assert.equal(state.rightFrame,!armor.rl,key);
      assert.equal(state.left>0,armor.ll<full.ll,key);
      assert.equal(state.right>0,armor.rl<full.rl,key);
      assert.equal(state.hull>0,armor.t<full.t,key);
      sources.clear();
      smoke(rig.world,id.Torso_Yaw,state);
      assert.equal(sources.has('source[0]'),armor.t<full.t,key);
      if(!armor.la || !armor.ra)assert.equal(sources.get('source[1]'),!armor.la?142:-142,key);
      else if(armor.t===full.t)assert.equal(sources.size,0,key);
      if(!armor.ll || armor.t===rescueArmor.t)assert(state.strain>0,key);
      if(state.leftSocket!==state.rightSocket){
        // Project the open bearing's outward normal onto the camera axis.
        const torso=joint('Torso_Yaw');
        const towardCamera=(torso[2]-torso[0])*Math.SQRT1_2;
        assert((state.leftSocket ? 1 : -1)*towardCamera>.3,'hidden socket '+key);
      }
    }
  }
  if(!remaining.length)orders++;
  for(const p of remaining){
    const hp=armor[p] ? full[p] : Math.round(full[p]*PATCH_FRACTION);
    explore({...armor,[p]:hp});
  }
}
explore(rescueArmor);
assert.equal(states.size,108); // 3 stages for each arm and the left leg, 2 for the torso and right leg.
assert.equal(orders,5040); // 8! with three rebuilds that must each precede their top-off.
console.log('PASS',states.size,'Warden recovery states across',orders,'repair orders');
for(const arm of ['la','ra']){
  const bare=frame({...full,[arm]:18});
  assert(!bare.leftSocket && !bare.rightSocket && !bare.strain);
  assert.equal(bare.armR,arm==='ra'?1:0);
  assert.equal(bare.armL,arm==='la'?1:0);
  assert(present('Emitter') && present('Ballistic_Socket'));
  const repair=frame({...rescueArmor,[arm]:full[arm]});
  assert.equal(repair.leftSocket,arm==='ra');
  assert.equal(repair.rightSocket,arm==='la');
  assert.equal(present('Emitter'),arm==='la');
  assert.equal(present('Ballistic_Socket'),arm==='ra');
}
for(const side of ['L','R']){
  const state=frame({...full,[side==='L'?'ll':'rl']:0});
  const mask=new Uint8Array(layout.indices/3);
  for(const [i,n] of platedRanges(state,mask.length))mask.fill(1,i,i+n);
  const removed={};
  for(let i=0;i<mask.length;i++)if(!mask[i]){
    const p=start+bytes.readUInt16LE(indices+6*i)*16;
    const j=layout.names[bytes[p+9]];
    const tile=(bytes.readUInt16LE(p+10)>>14)+4*(bytes.readUInt16LE(p+12)>>14);
    const key=j+'/'+tile;
    removed[key]=(removed[key]??0)+1;
  }
  assert.deepEqual(removed,{[side+'_Hip/3']:124,[side+'_Knee/0']:172});
}
const kit=recoveryHardware(id);
for(const {first,count,when} of kit.parts) {
  const mesh=new Uint8Array(kit.bytes);
  assert(count>0 && count%3===0);
  for(let i=first;i<first+count;i++){
    const bone=layout.names[mesh[i*14+9]];
    assert(when.endsWith('Socket') ? bone==='Torso_Yaw' :
      [when.startsWith('left')?'L_Hip':'R_Hip',when.startsWith('left')?'L_Knee':'R_Knee'].includes(bone));
    assert(Math.abs(Math.hypot(...new Int8Array(kit.bytes,14*i+6,3))-127)<1);
  }
}
console.log('PASS Warden bay pose, feet, wear, plate ranges, socket attachments, reduced motion and repairs');
delete globalThis.wardenModel;
