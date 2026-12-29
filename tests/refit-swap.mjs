// node tests/refit-swap.mjs — sample actual rig hierarchies without a GPU clock.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { runnerImport } from 'vite';

const { swapFrame,moveWeapon }=(await runnerImport('./src/discovery/weaponSwap.ts',{configFile:false})).module;
const swap={slot:0,previous:'ac',start:1000};
const at=ms=>swapFrame(swap,'lac',1000+ms);
assert.equal(at(0).travel,0);
assert.equal(at(140).departing,true);
assert.equal(at(270).reveal,0);
assert.equal(at(510).departing,false);
assert.ok(at(510).travel>at(600).travel);
assert.ok(Math.abs(at(640).travel)<1e-6 && at(640).lock>.99);
assert.equal(at(900),undefined);
assert.equal(swapFrame(swap,null,1270),undefined,'unequip ends when old part clears');
assert.equal(swapFrame({...swap,previous:null},'ac',1000).departing,false);

for(const [path,roots] of [
  ['warden/03c-p1',['R_Autocannon_Module','L_A2_Laser_Module','Dorsal_Launcher_Tilt']],
  ['kestrel/k02',['L_Laser','R_Laser']],
  ['bastion/h1-07a',['R_Weapon_Hardpoint','L_Weapon_Hardpoint','Missile_Bay']]
]){
  const data=gunzipSync(readFileSync('public/'+path+'.bin'));
  const layout=JSON.parse(data.toString('utf8',4,4+data.readUInt32LE(0)));
  const id=Object.fromEntries(layout.names.map((name,i)=>[name,i]));
  for(const [slot,name] of roots.entries()){
    const local=new Float32Array(layout.names.length*12);
    const rig={model:{id,layout},local,pitch(j){assert.equal(j,id[name])}};
    const {first,end}=moveWeapon(rig,{...at(400),slot},slot===2?'pc14':'lac',1);
    assert.equal(first,id[name]);
    if(slot===2)assert.ok(local[first*12+10]>0);
    else assert.equal(Math.sign(local[first*12+9]),name.startsWith('R')?-1:1);
    for(const k of layout.parents.keys()){
      let j=k;
      while(j>=0 && j!==first)j=layout.parents[j];
      assert.equal(k>=first && k<end,j===first,name+' subtree at '+k);
    }
  }
}
console.log('PASS Refit release, install, latch, unequip and all eight mount hierarchies');
