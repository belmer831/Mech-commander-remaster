import { chassisScale } from './iso';
import { PC14 } from './items';

// Isometric camera coordinates in world pixels. Positive z points away from the
// camera. The model shader has the same basis and stores .04 per model unit.
type Point={x:number;y:number;z:number};
const unit=12.5*chassisScale('Heavy');
const project=(x:number,y:number,z:number):Point=>({
  x:Math.SQRT1_2*(x+z), y:-.8660254*y-.35355339*(x-z), z:.612372*(x-z)-.5*y
});
export function boreFrame(pose:Float32Array,joint:number) {
  const i=joint*16;
  const vector=(k:number)=>project(pose[i+k],pose[i+k+1],pose[i+k+2]);
  const right=vector(0),up=vector(4),forward=vector(8);
  const tip=(k:number)=>unit*(pose[i+12+k]+pose[i+4+k]*PC14.lift+pose[i+8+k]*(PC14.forward+PC14.muzzle));
  return {right,up,forward,origin:project(tip(0),tip(1),tip(2))};
}
export type BoreFrame=ReturnType<typeof boreFrame>;

// The legacy sprite has a torso angle but no joints or depth attachment.
export function spriteFrame(yaw:number):BoreFrame {
  const s=Math.sin(yaw),c=Math.cos(yaw);
  const forward=project(-s,0,c),right=project(c,0,s);
  return {right,up:project(0,1,0),forward,origin:{x:forward.x*24-right.x*9,y:-71+forward.y*24-right.y*9,z:forward.z*24-right.z*9}};
}

const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{const x=clamp(v);return x*x*(3-2*x);};
const noise=(i:number)=>{const v=Math.sin(7.133*i+13.85)*13417.412; return v-Math.floor(v);};
const sectors=24,streams=5;
const sparks=Array.from({length:sectors*streams},(_,i)=>{
  const sector=i%sectors,lane=Math.floor(i/sectors);
  return {
    theta:2*Math.PI*(sector+.06+.88*noise(i*4))/sectors,
    phase:(lane+noise(sector*31+4))/streams,
    radius:64+noise(i+98)*28, bend:.52+noise(i+441)*.76,
    layer:7.6*(noise(i+712)-.5),
    gate:.73*noise(i+82)**1.6, weight:.52+.48*noise(i+15),
    tone:i%5===0?0xe5fcff:i%3===0?0x77faff:0x4acfff
  };
});

// A segment is a tapered streak in 3D. A zero-length segment is a soft
// light or a spark head. Project the centers, keeping the thin tips readable
// even when the disk is viewed exactly edge-on.
type Emit=(a:Point,b:Point,width:number,color:number,opacity:number,soft?:boolean)=>void;
export function chargeParticles(frame:BoreFrame,p:number,emit:Emit){
  const {right,up,forward}=frame;
  const surge=smooth((p-.56)/.4),pull=smooth((p-.84)/.16);
  const flow=p*(1.24+p*1.74),spread=1-.91*pull;
  const onDisk=(r:number,angle:number,h=0):Point=>{
    const x=r*Math.cos(angle),y=-r*Math.sin(angle);
    return {x:right.x*x+up.x*y+forward.x*h,y:right.y*x+up.y*y+forward.y*h,z:right.z*x+up.z*y+forward.z*h};
  };
  const core=onDisk(0,0,.65);
  emit(core,core,47+surge*13-19*pull,0x0057ff,.15+.47*p,true);
  emit(core,core,25+p*11-14*pull,0x00bcff,.22+.45*p,true);
  for(const s of sparks){
    const t=(flow+s.phase)%1, weight=s.weight*smooth((p+.11-s.gate)*6);
    if(!weight)continue;
    const r=s.radius*spread, angle=s.theta+flow*.46, f=1-t;
    // A few pixels of thickness prevent a solid line in profile. Every
    // stream converges on the same plane at the lip of the barrel.
    const at=(q:number)=>onDisk(2+r*(1-q),angle+s.bend*q*q,s.layer*spread*(1-q*q));
    const head=at(t), span=(.079+.141*p)*(.37+f)*s.weight;
    const alpha=weight*smooth(t*5.5)*smooth(f*10)*(.69+.31*p);
    const tip=.48+.54*s.weight+.26*surge;
    let a=head;
    for(let k=1;k<=3;k++){
      const b=at(Math.max(0,t-span*k/3));
      emit(a,b,tip*(1.23-.26*k),s.tone,alpha*(1.15-.23*k));
      a=b;
    }
    emit(head,head,tip*.92,0xc6ffff,alpha);
  }
  // The denser plasma at the aperture sits just ahead of the lens.
  for(let i=0;i<84;i++){
    const t=(noise(i+67)+flow*.61)%1;
    const r=3+33*(1-t)**1.7*(1-.84*pull);
    const pt=onDisk(r,i*2.39996+flow+1.8*t,noise(i+22)*5*(1-t));
    emit(pt,pt,.48+noise(i+27)*.76,i%3?0x55edff:0xedfaff,p*Math.sin(t*Math.PI)*(.36+.50*noise(i*3)));
  }
  const size=4+8*p+3*surge-6*pull;
  emit(core,core,size*1.8,0x00bdff,.93,true);
  emit(core,core,size,0xacffff,1,true);
  emit(core,core,size*.56,0xffffff,1,true);
  // Glints lie along the intersection of the muzzle plane and image plane.
  const major=Math.atan2(-forward.x,forward.y);
  const length=15+30*surge;
  for(const sign of [-1,1])emit(core,{x:sign*length*Math.cos(major),y:sign*length*Math.sin(major),z:core.z},
    1.25,0x79faff,.13+.79*surge);
}

export const chargeSize=192;
const vertex=`#version 300 es
layout(location=0) in vec3 head;
layout(location=1) in vec3 tail;
layout(location=2) in float width;
layout(location=3) in vec4 rgba;
out vec2 uv;
out vec4 tint;
out vec3 sampleAt;
flat out int shape;
uniform vec3 origin;
void main(){
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
  vec2 d=tail.xy-head.xy;
  float r=abs(width);
  vec3 p=head;
  if (length(d)<.0001){
    uv=2.*corner-1.;
    p.xy+=uv*r;
    shape=width<0.?2:1;
  } else {
    uv=vec2(corner.x,corner.y*2.-1.);
    p=mix(head,tail,uv.x);
    p.xy+=normalize(vec2(-d.y,d.x))*uv.y*r*(1.-.65*uv.x);
    shape=0;
  }
  vec3 at=(origin+p)/${unit};
  sampleAt=vec3((vec2(at.x,-at.y)*12.5-vec2(0.,32.))/144.+.5,.5+.04*at.z);
  gl_Position=vec4(p.xy*vec2(1.,-1.)/${chargeSize/2}.,0.,1.);
  tint=rgba;
}`;
const fragment=`#version 300 es
precision highp float;
in vec2 uv;
in vec4 tint;
in vec3 sampleAt;
flat in int shape;
uniform highp sampler2D armor;
out vec4 pixel;
void main(){
  // Use the depth of the interpolated spark, not the depth of its emitter.
  // The field extends beyond the mech sprite, where the depth is clear.
  if(all(greaterThanEqual(sampleAt.xy,vec2(0.))) && all(lessThan(sampleAt.xy,vec2(1.))) &&
     sampleAt.z>texture(armor,sampleAt.xy).r+.00004) discard;
  float r=length(uv);
  float k=shape==0 ? (1.-smoothstep(.1,1.,abs(uv.y)))*(1.-.74*uv.x) :
          shape==1 ? 1.-smoothstep(.42,1.,r) : pow(max(0.,1.-r),2.15);
  float a=tint.a*k;
  pixel=vec4(tint.rgb*a,a);
}`;

// A single instanced draw against the just-rendered Bastion depth buffer.
// The output is its own sprite so it cannot enlarge the mech's tap target.
export class ChargePass {
  private vao:WebGLVertexArrayObject;
  private buffer:WebGLBuffer;
  private program:WebGLProgram;
  private origin:WebGLUniformLocation;
  private data=new Float32Array((sparks.length*4+84+7)*11);
  constructor(private gl:WebGL2RenderingContext,link:(g:WebGL2RenderingContext,v:string,f:string)=>WebGLProgram) {
    const program=this.program=link(gl,vertex,fragment);
    gl.useProgram(program);
    this.origin=gl.getUniformLocation(program,'origin')!;
    gl.uniform1i(gl.getUniformLocation(program,'armor'),2);
    this.vao=gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.buffer=gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,this.data.byteLength,gl.DYNAMIC_DRAW);
    let start=0;
    for(const [i,n] of [3,3,1,4].entries()){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,n,gl.FLOAT,false,44,start*4);
      gl.vertexAttribDivisor(i,1);
      start+=n;
    }
  }
  draw(frame:BoreFrame,progress:number,depth:WebGLTexture){
    const gl=this.gl,out=this.data;
    let i=0;
    chargeParticles(frame,progress,(a,b,w,color,alpha,soft)=>{
      if(alpha<=0 || (a!==b && a.x===b.x && a.y===b.y))return;
      out[i++]=a.x;out[i++]=a.y;out[i++]=a.z;
      out[i++]=b.x;out[i++]=b.y;out[i++]=b.z;
      out[i++]=soft?-w:w;
      out[i++]=(color>>16)/255;out[i++]=((color>>8)&255)/255;out[i++]=(color&255)/255;out[i++]=alpha;
    });
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,out,0,i);
    const {x,y,z}=frame.origin;
    gl.uniform3f(this.origin,x,y,z);
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,depth);gl.activeTexture(gl.TEXTURE0);
    gl.disable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,i/11);
    gl.blendFunc(gl.ONE,gl.ZERO);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
  }
}
