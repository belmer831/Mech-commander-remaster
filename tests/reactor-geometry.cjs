// Check the fracture map directly against the skinned models shipped by the game.
// Run from the repo root with node tests/reactor-geometry.cjs.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {gunzipSync}=require('node:zlib');

(async()=>{
  const {rolldown}=await import('rolldown');
  const build=await rolldown({input:'src/reactorProfiles.ts',platform:'node'});
  const {output:[{code}]}=await build.generate({format:'esm'});
  await build.close();
  const {profileFor}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  // A model re-export can leave every triangle in bounds but move the
  // fracture into the wrong limb. Check the joints in release order too.
  const jointsByWave={
    Raider:['','Cell0 Cell1 Cell2 Cell3 L_Shoulder Raider_Rack','R_Cannon R_Shoulder R_Weapon_Hardpoint',
      'Brow Chin Optics','L_Greave R_Greave'],
    Warlord:['','Cell0 Cell1 Cell2 Cell3 L_Shoulder Missile_Bay',
      'R_Cannon R_Shoulder R_Weapon_Hardpoint','Cabin Roof','L_Stack R_Stack'],
    Bastion:['','Cell0 L_Cannon L_Hip L_Shoulder L_Weapon_Hardpoint Missile_Bay',
      'Cell1 Cell2 Cell3 Cell4 Cell5 Missile_Bay R_Cannon R_Hip R_Shoulder R_Weapon_Hardpoint',
      'Torso_Yaw','L_Ankle L_Knee L_Rod R_Knee'],
    Warden:['','L_A2_Laser_Module L_Shoulder L_Weapon_Hardpoint',
      'Barrel R_Autocannon_Module R_Shoulder',
      'Cell0 Cell1 Cell2 Cell3 Dorsal_Hardpoint_Slide Dorsal_Launcher_Tilt Optics Torso_Yaw',
      'L_Knee L_Knee_Cylinder L_Knee_Rod L_Knee_Slide R_Knee R_Knee_Cylinder R_Knee_Rod R_Knee_Slide'],
    Jackal:['','L_Laser L_Shoulder L_Weapon_Hardpoint','R_Laser R_Shoulder R_Weapon_Hardpoint','Torso_Yaw','Torso_Yaw'],
    Kestrel:['','L_Laser L_Shoulder L_Weapon_Hardpoint','R_Laser R_Shoulder R_Weapon_Hardpoint',
      'Torso_Yaw','L_Knee R_Hock']
  };
  for(const [name,path,count] of [['Raider','raider/r16c',13],['Warlord','warlord/w1',13],['Bastion','bastion/h1-07a',25],['Warden','warden/03c-p1',18],['Kestrel','kestrel/k02',14],['Jackal','jackal/g2',12]]) {
    const data=gunzipSync(fs.readFileSync('public/'+path+'.bin'));
    const vertexStart=data.readUInt32LE(0)+4;
    const header=JSON.parse(data.subarray(4,vertexStart));
    const indices=vertexStart+16*header.vertices;
    const used=new Set();
    let fragments=0;
    const {waves}=profileFor({name});
    for(const [i,wave] of waves.entries()){
      const joints=new Set();
      for(const piece of wave.parts) {
        fragments+=piece.split??1;
        for(const [start,n] of piece.ranges){
          assert.ok(start>=0&&n>0&&(start+n)*3<=header.indices,piece.name);
          for(let tri=start;tri<start+n;tri++){
            assert.ok(!used.has(tri),name+' duplicates triangle '+tri);
            used.add(tri);
            const vertex=data.readUInt16LE(indices+tri*6);
            joints.add(header.names[data[vertexStart+vertex*16+9]]);
          }
        }
      }
      assert.equal([...joints].sort().join(' '),jointsByWave[name][i],name+' wave '+i);
    }
    assert.equal(fragments,count);
    console.log(name,fragments,'pieces,',header.indices/3-used.size,'wreck triangles');
  }
})().catch(err=>{console.error(err);process.exitCode=1});
