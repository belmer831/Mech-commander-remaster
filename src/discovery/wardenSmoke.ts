import { bayLens, bayAnchor, bayFrame } from './bay';
import type { Recovery } from './wardenRecovery';

// Two small, depth-tested quads in the bay's existing render target. Rise is
// world vertical even when the damaged body rolls, and stops at a finite height.
const vertex=`#version 300 es
uniform mat4 hull;
uniform vec4 source[2];
uniform float distanceInv, eye;
out vec2 uv;
flat out float lane;
flat out float strength;
void main(){
  int i=gl_VertexID/6;
  int corner=int[6](0,1,2,2,1,3)[gl_VertexID%6];
  uv=vec2(corner&1,corner>>1);
  lane=float(i);
  strength=source[i].w;
  vec3 p=(hull*vec4(source[i].xyz/108.,1.)).xyz;
  float d=.70710678*(p.z-p.x);
  float w=1.-d*distanceInv;
  float x=.70710678*(p.x+p.z)+(uv.x-.5)*1.62;
  float y=p.y-eye*d*distanceInv+uv.y*mix(2.36,1.81,lane);
  gl_Position=vec4((vec2(x,y)*12.5-vec2(0.,${bayAnchor-bayFrame/2}.)*w)/${bayFrame/2}.,-d*.08,w);
}`;
const fragment=`#version 300 es
precision highp float;
uniform float clock;
in vec2 uv;
flat in float lane;
flat in float strength;
out vec4 color;
float rand(vec2 p){
  vec3 v=fract(vec3(p.xyx)*.1031);
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
  vec2 a=floor(p),t=fract(p);
  t=t*t*(3.-2.*t);
  return mix(mix(rand(a),rand(a+vec2(1,0)),t.x),
    mix(rand(a+vec2(0,1)),rand(a+1.),t.x),t.y);
}
void main(){
  float h=uv.y,t=clock*(.42+.093*lane)+lane*19.;
  float x=uv.x-.5-h*(mix(-.125,.16,lane)+.086*sin(4.*h-1.6*t));
  vec2 p=vec2(x*5.,(h-t)*4.);
  float swirl=noise(p*1.3+vec2(t*.45,0.));
  x+=(swirl-.5)*(.08+.39*h);
  float width=.046+.255*h+.055*swirl;
  float soft=1.-smoothstep(.02,1.,abs(x)/width);
  float body=noise(p+swirl)+.47*noise(p*2.5-.9*swirl);
  float opacity=soft*smoothstep(.0,.06,h)*(1.-smoothstep(.34,1.,h));
  float a=opacity*(.22+.54*smoothstep(.3,1.22,body))*strength;
  vec3 tone=mix(vec3(.22,.22,.255),vec3(.85,.86,.85),.33*swirl+.32*body+.28*h+.2*lane);
  color=vec4(tone*a,a);
}`;

export function smokePass(gl:WebGL2RenderingContext,link:(gl:WebGL2RenderingContext,v:string,f:string)=>WebGLProgram) {
  const program=link(gl,vertex,fragment);
  const uniform=(name:string)=>gl.getUniformLocation(program,name);
  const hull=uniform('hull'), clock=uniform('clock'), a=uniform('source[0]'), b=uniform('source[1]');
  gl.useProgram(program);
  gl.uniform1f(uniform('distanceInv'),bayLens[2]); gl.uniform1f(uniform('eye'),bayLens[3]);
  return (m:Float32Array,j:number,r:Recovery)=>{
    const heat=Math.max(0,(r.hull-.57)/.43);
    if(!heat && !r.leftSocket && !r.rightSocket) return;
    gl.useProgram(program);
    gl.uniformMatrix4fv(hull,false,m,j*16,16);
    gl.uniform1f(clock,r.time%2048);
    gl.uniform4f(a,14,210,95,heat);
    const side=r.leftSocket ? 1 : r.rightSocket ? -1 : 0;
    if (side) gl.uniform4f(b,side*142,151,-19,.99);
    else gl.uniform4f(b,104,208,-74,.62*heat);
    gl.bindVertexArray(null);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES,0,12);
    gl.depthMask(true); gl.disable(gl.BLEND);
  };
}
