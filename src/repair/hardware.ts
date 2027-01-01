import {add, cross, mul, up, type V, type Pose} from './crane';

const x:V=[1,0,0], z:V=[0,0,1], zero:V=[0,0,0];
const ink=0x262134, iron=0x463f54, yellow=0xffad1e, honey=0xffce56, gold=0xdb7b18;

// Build rigid sections once. The field shader already accepts joint indices
// and enamel colors, so only the twelve joint matrices change between frames.
export function hardware() {
  const data:number[]=[];
  let joint=0;
  function face(a:V,b:V,c:V,d:V|null,color:number,light=0) {
    const n=cross(add(b,a,-1),add(c,a,-1)),normal=mul(n,1/Math.hypot(...n));
    for(const p of d?[a,b,c,a,c,d]:[a,b,c]){
      data.push(...mul(p,4096),...normal,joint,(color>>16)/255,((color>>8)&255)/255,(color&255)/255,light);
    }
  }
  function box(center:V,w:number,h:number,l:number,col:number) {
    const a=add(center,up,-h/2);
    const bottom=[add(add(a,x,-w/2),z,-l/2),add(add(a,x,w/2),z,-l/2),
      add(add(a,x,w/2),z,l/2),add(add(a,x,-w/2),z,l/2)];
    const top=bottom.map(p=>add(p,up,h));
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      face(bottom[i],top[i],top[j],bottom[j],col);
    }
    face(bottom[0],bottom[1],bottom[2],bottom[3],col);
    face(top[0],top[3],top[2],top[1],col);
  }
  function drum(axis:V,a:number,b:number,r:number,color:number,light=0) {
    const e=axis===x?up:x,f=cross(e,axis),base=mul(axis,a),end=mul(axis,b);
    const point=(i:number)=>add(mul(e,r*Math.cos(i*Math.PI/6)),f,r*Math.sin(i*Math.PI/6));
    for(let i=0;i<12;i++) {
      const u=point(i),v=point(i+1);
      face(add(base,u),add(end,u),add(end,v),add(base,v),color,light);
      face(base,add(base,u),add(base,v),null,color,light);
      face(end,add(end,v),add(end,u),null,color,light);
    }
  }
  function hinge(radius:number,depth:number) {
    drum(z,-depth,depth,radius,0xbc6614);
    drum(z,-depth-.02,depth+.02,radius*.86,ink);
    drum(z,-depth-.04,depth+.04,radius*.46,honey);
    drum(z,-depth-.05,depth+.05,radius*.21,iron);
  }
  box([0,.11,0],.61,.14,.86,ink);
  box([0,.2,0],.63,.08,.83,0x878396);
  box([0,.29,0],.63,.15,.79,yellow);
  drum(up,.35,.42,.30,iron);
  drum(up,.42,.46,.24,gold);
  for(let i=0;i<3;i++) {
    joint=1+i;
    const w=.33-.052*i;
    box([0,.5,0],w,1,w,i===2?honey:yellow);
    joint=4+i;
    const d=.25-.043*i;
    box([.5,0,0],1,d,d,i===2?honey:yellow);
    box([.96,0,0],.08,d+.02,d+.02,gold);
    if(i<2){
      joint=7+i;
      box(zero,w+.04,.076,w+.04,iron);
      box([0,.022,0],w+.047,.03,w+.047,gold);
    }
  }
  joint=9; hinge(.225,.178);
  joint=10; hinge(.163,.146);
  joint=11;
  drum(x,.10,.338,.112,iron);
  drum(x,.195,.255,.119,0x55e0ca,.48);
  drum(x,.338,.458,.085,0xc48548);
  drum(x,.458,.565,.042,0x83f3ff,.74);
  return new Float32Array(data);
}

export function joints(p:Pose,m:Float32Array) {
  function put(j:number,point:V,a:V,b:V,c:V){
    const i=j*16;
    m.set(a,i);m.set(b,i+4);m.set(c,i+8);m.set(point,i+12);m[i+15]=1;
  }
  const side=cross(p.inwardAxis,up),vertical=cross(side,p.axis);
  put(0,p.foot,p.out,up,cross(p.out,up));
  const rise=(p.height-.425)/3,run=p.length/3;
  for(let i=0;i<3;i++){
    put(1+i,add(p.foot,up,.425+rise*i),p.inwardAxis,mul(up,rise),side);
    put(4+i,add(p.pivot,p.axis,i*run),mul(p.axis,run),vertical,side);
    if(i<2)put(7+i,add(p.foot,up,.425+rise*(i+1)),p.inwardAxis,up,side);
  }
  put(9,p.pivot,p.inwardAxis,up,side);
  put(10,p.wrist,p.axis,vertical,side);
  put(11,p.wrist,p.nozzle,cross(side,p.nozzle),side);
}

export function upload(gl:WebGL2RenderingContext){
  const vao=gl.createVertexArray(),vbo=gl.createBuffer(),data=hardware();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
  gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  for(const [i,size,offset] of [[0,3,0],[1,3,3],[2,1,6],[5,3,7],[4,1,10]]){
    gl.vertexAttribPointer(i,size,gl.FLOAT,false,44,offset*4);gl.enableVertexAttribArray(i);
  }
  const matrices=new Float32Array(12*16);
  return {
    gl,
    draw(p:Pose,uniform:WebGLUniformLocation){
      joints(p,matrices);
      gl.uniformMatrix4fv(uniform,false,matrices);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES,0,data.length/11);
    },
    destroy(){gl.deleteVertexArray(vao);gl.deleteBuffer(vbo);}
  };
}