// Regenerate the dockyard variant from the shipped Warlord mesh.
// Local space has X across the hull. Reflect both the right gun assembly
// and its recoil clip, keeping the shoulder damage and muzzle independent.
import {gunzipSync,gzipSync} from 'node:zlib';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const raw=gunzipSync(readFileSync('public/warlord/w1.bin'));
const start=4+raw.readUInt32LE(0),m=JSON.parse(raw.subarray(4,start));
const tri=start+16*m.vertices,anim=tri+2*m.indices;
const joint=name=>{const i=m.names.indexOf(name);assert(i>=0);return i};
const right=joint('R_Shoulder'),left=joint('L_Shoulder'),pod=joint('Missile_Bay');
const samples=new Int16Array(raw.buffer,raw.byteOffset+anim,(raw.length-anim)/2);
const old=m.names.length*12,bind=[...samples.slice(0,old)];
const reflect=offset=>Array.from(samples.slice(offset,offset+12),(v,i)=>[1,2,3,6,9].includes(i)?-v:v);
bind.splice(left*12,12,...reflect(right*12));
const mirror=new Map([[right,left]]);
for(const name of ['Weapon_Hardpoint','Cannon','Muzzle']){
  const r=joint('R_'+name),parent=mirror.get(m.parents[r]);
  assert(parent!==undefined);
  mirror.set(r,m.names.length);
  m.names.push('L_'+name);m.parents.push(parent);
  bind.push(...reflect(r*12));
}
// Seat the launcher socket between the exhaust stacks, over the cockpit.
bind.splice(12*pod+9,3,0,Math.round(1.73*4096),Math.round(.32*4096));
for(const c of Object.values(m.clips))c[0]+=bind.length-old;
const pose=[...bind,...samples.slice(old)];
const [offset,count,joints]=m.clips.Cannon_Right;
m.clips.Cannon_Left=[pose.length,count,joints.map(j=>mirror.get(j))];
for(let i=0;i<count*joints.length;i++)pose.push(...reflect(offset-bind.length+old+12*i));
const verts=[raw.subarray(start,tri)],faces=[],dupes=new Map();
const id=i=>raw[start+i*16+9];
function copy(i){
  if(dupes.has(i))return dupes.get(i);
  const v=Buffer.from(raw.subarray(start+16*i,start+16*(i+1)));
  v.writeInt16LE(-v.readInt16LE(0),0);
  v.writeInt8(Math.min(127,-v.readInt8(6)),6);
  v[9]=mirror.get(id(i));
  const j=m.vertices++;verts.push(v);dupes.set(i,j);return j;
}
for(let p=tri;p<anim;p+=6){
  const a=raw.readUInt16LE(p),b=raw.readUInt16LE(p+2),c=raw.readUInt16LE(p+4);
  if(id(a)===left || (id(a)>=pod && id(a)<=joint('Cell3')))continue;
  faces.push(a,b,c);
  if(mirror.has(id(a)))faces.push(copy(a),copy(c),copy(b));
}
assert(m.vertices<65536&&m.names.length<64);
m.indices=faces.length;
const data=JSON.stringify(m),n=Math.ceil(Buffer.byteLength(data)/4)*4;
const header=Buffer.alloc(n+4,32);header.writeUInt32LE(n);header.write(data,4);
const out=Buffer.concat([header,...verts,Buffer.from(new Uint16Array(faces).buffer),Buffer.from(new Int16Array(pose).buffer)]);
writeFileSync('public/warlord/pc14.bin',gzipSync(out,{level:9}));
