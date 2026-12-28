// The workshop uses +X forward and +Z up. The chassis rig expects +Z forward
// and +Y up. Convert once per design and chassis, then reuse the live arm pose.
import { PC14 } from '../items';
import { pool } from './forge.js';
import { buildWeapon } from './weapons.js';

type Geometry = { vao: WebGLVertexArrayObject; count: number };
type JointIds = Record<string,number>;
const cache = new WeakMap<JointIds, Map<string,Geometry>>();
function geometry(gl:WebGL2RenderingContext, joints:JointIds, id:string, scale:number, offset:number, lift=0) {
  let meshes=cache.get(joints);
  if(!meshes) { meshes=new Map(); cache.set(joints,meshes); }
  const prior=meshes.get(id);
  if(prior) return prior;
  const twin=id==='drum';
  if(!twin) buildWeapon(id);
  const source=pool[twin?'twin':id];
  if(!source) return; // Leave the existing gun in place if loading fails.
  const {faces,points,attr,rgb}=source;
  const packed=new ArrayBuffer(faces.length*12);
  const v=new DataView(packed);
  for(let i=0;i<faces.length;i++){
    const p=3*faces[i],a=8*Math.floor(i/3),b=12*i;
    v.setInt16(b,points[p+1]*scale*4096,true);
    v.setInt16(b+2,(points[p+2]*scale+lift-(twin ? 1.26*scale : 0))*4096,true);
    v.setInt16(b+4,(points[p]*scale+offset)*4096,true);
    v.setInt8(b+6,attr[a+1]); v.setInt8(b+7,attr[a+2]); v.setInt8(b+8,attr[a]);
    for(let c=0;c<3;c++)v.setUint8(b+9+c,rgb[a+3+c]);
  }
  const vao=gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,packed,gl.STATIC_DRAW);
  gl.vertexAttribPointer(0,3,gl.SHORT,false,12,0);gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(1,3,gl.BYTE,true,12,6);gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(5,3,gl.UNSIGNED_BYTE,true,12,9);gl.enableVertexAttribArray(5);
  const result={vao,count:faces.length};
  meshes.set(id,result);
  return result;
}

export function bayMounts(gl:WebGL2RenderingContext, joints:JointIds, slots:(string|null)[], pose:Float32Array) {
  const heavy = joints.Missile_Bay !== undefined, scout = joints.Kestrel_Root !== undefined;
  const parts: {mesh: Geometry; joint:number}[] = [];
  let body = pose;
  for(const side of ['R','L']) {
    const id=slots[Number(scout ? side==='R' : side==='L')];
    const stock=scout || (!heavy && side==='L') ? 'las' : 'ac';
    if(!id || id===stock) continue;
    const arm=joints[side+'_Weapon_Hardpoint'];
    const joint=heavy ? arm : scout ? joints[side+'_Laser'] :
      side==='R' ? joints.R_Autocannon_Module : joints.L_A2_Laser_Module;
    if(joint===undefined)continue;
    const mesh=geometry(gl,joints,id,heavy ? .765 : scout ? .44 : .59,heavy ? .91 : scout ? .35 : .52);
    if(!mesh)continue;
    if(body===pose)body=pose.slice();
    const hide=(bone:number)=>{ if(bone!==undefined)body.fill(0,bone*16,bone*16+16); };
    hide(joint);
    if(heavy)hide(joints[side+'_Cannon']);
    else if(!scout)hide(side==='R'?joints.Barrel:joints.Emitter);
    parts.push({mesh,joint});
  }
  // Bastion can exchange its six-cell dorsal launcher for a four-cell rack
  // or a long-range pod. Keep the original cover and cells out of that draw.
  const pod=slots[2];
  if (heavy && pod && pod!=='srm6') {
    const joint=joints.Missile_Bay;
    const mesh=pod===PC14.id ? geometry(gl,joints,pod,1,PC14.forward,PC14.lift)
      : geometry(gl,joints,pod,.50,.43,.39);
    if (mesh) {
      if(body===pose)body=pose.slice();
      for(const j of [joint, ...Array.from({length:6},(_,k)=>joints['Cell'+k])]) {
        body.fill(0,j*16,j*16+16);
      }
      parts.push({mesh,joint});
    }
  }
  if (!parts.length) return;
  return {body,draw() {
    for(const {mesh,joint} of parts) {
      gl.bindVertexArray(mesh.vao);
      gl.vertexAttrib1f(2,joint);
      gl.drawArrays(gl.TRIANGLES,0,mesh.count);
    }
  }};
}
