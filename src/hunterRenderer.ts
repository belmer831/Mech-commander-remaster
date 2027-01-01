import { uploadPose } from './poseUpload';
import { ChargePass, type BoreFrame } from './pc14Charge';
import { bayLens, bayFrame, bayAnchor } from './discovery/bay';
import type { SwapLight } from './discovery/weaponSwap';
import { bayMounts } from './discovery/mounts';
import { drawPilot } from './discovery/pilot';
import { platedRanges, type Recovery } from './discovery/wardenRecovery';
import { uploadHardware } from './discovery/wardenHardware';
import { damageSheet, wearPaint } from './discovery/wardenWear';
import { smokePass } from './discovery/wardenSmoke';
import { kitePaint } from './kite';

// A shared offscreen renderer. Phaser still owns depth sorting, masks, camera,
// lighting effects and input. No second canvas is mounted over the battlefield.
type Clip = [offset: number, frames: number, bones: number[]];
type Layout = {
  cycleTiles?: number;
  drive?: { pitch:number; radius:number; offset:number; span:number };
  vertices: number; indices: number; names: string[]; parents: number[]; clips: Record<string, Clip>;
};
const vertex = `#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in float bone;
layout(location=3) in vec2 uv;
layout(location=4) in float emissive;
layout(location=5) in vec3 enamel;
flat out vec3 coat;
uniform mat4 pose[64];
uniform vec4 lens;
uniform vec4 refit;
out vec2 service;
out vec2 st;
out vec3 local;
out vec3 worldPosition;
flat out highp int joint;
out vec3 N;
out float glow;
void main() {
  mat4 m = pose[int(bone)];
  vec3 p = (m * vec4(point / 4096., 1.)).xyz;
  // 2:1 tile diamonds. At zero heading +Z projects down-right and
  // the mech's left (+X) projects up-right. Ground anchor is (72,104).
  float x = .70710678*(p.x + p.z);
  float y = .8660254*p.y + .35355339*(p.x - p.z);
  gl_Position = vec4((vec2(x,y)*12.5 - vec2(0.,32.))/72.,
                     dot(p, vec3(.612372,-.5,-.612372))*.08, 1.);
  if (lens.z > 0.) {
    // Off-axis level camera. The deck origin anchors the room, rig and pilot.
    float d = .70710678 * (p.z - p.x);
    float z = lens.x*d + lens.y*p.y;
    float w = 1. - z*lens.z;
    y = lens.x*p.y - lens.y*d - lens.w*z*lens.z;
    gl_Position = vec4((vec2(x,y)*12.5 - vec2(0.,${bayAnchor-bayFrame/2}.)*w)/${bayFrame/2}., -z*.08, w);
  }
  st = uv;
  local = point / 4096.;
  worldPosition=p;
  joint = int(bone);
  service = bone>=refit.x && bone<refit.y ? vec2(p.y-refit.z,refit.w) : vec2(100.,0.);
  N = mat3(m)*normal;
  glow = emissive;
  coat = enamel;
}`;
// Only the bay shader and its tap test need the moving cut plane.
const servicePlane = `in vec2 service;
void clipWeapon() { if(service.x<0.) discard; }`;
const fragment = (paintFunction: string, bay:boolean) => `#version 300 es
precision highp float;
in vec2 st;
in vec3 N;
in vec3 worldPosition;
uniform vec4 uScan;
in float glow;
flat in vec3 coat;
uniform sampler2D paint;
uniform vec4 lens;
uniform vec3 bayTint;
uniform float surge;
out vec4 pixel;
// Posed model space, before isometric projection.
// scan.x is progress [0,1] or -1 for inactive, scan.y is crown height.
// scan.z is final rim strength and scan.w is light on the crown.
vec3 armorScan(vec3 base, vec3 p, vec3 n, vec3 eye, vec4 scan) {
    float u=scan.x;
    if (u < 0.0) return base;
    float plane=mix(0.0, scan.y + 0.075, min(u,1.0));
    float d=plane-p.y;
    float aa=clamp(fwidth(d),0.018,0.07);
    float line=1.0-smoothstep(0.045,0.112+aa,abs(d));
    float skirt=exp(-abs(d)*3.45);
    float wake=smoothstep(-0.12,0.09,d)*(1.0-smoothstep(0.06,1.45,d));
    float rim=pow(1.0-clamp(dot(n,eye),0.0,1.0),1.8);
    float signal=(u<1.0?1.0:0.0)*smoothstep(0.0,0.032,u);
    float tip=smoothstep(0.90,1.0,u);
    vec3 rgb=base*(1.0-vec3(0.045,0.34,0.39)*wake);
    rgb+=vec3(0.91,0.10,0.05)*(skirt*0.48+wake*(0.15+rim*0.85));
    vec3 hot=mix(vec3(1.0,0.17,0.09),vec3(1.0,0.89,0.67),0.16+rim*0.67+0.16*tip);
    rgb=mix(base,mix(rgb,hot,line*0.96),signal);
    // The crown lights up precisely at launch. No hit tint or pose change.
    float crown=smoothstep(scan.y-1.0,scan.y-0.18,p.y)*scan.w;
    rgb+=vec3(1.0,0.27,0.04)*crown*0.75;
    rgb=mix(rgb,vec3(1.0,0.97,0.76),crown*0.89);
    rgb+=vec3(1.0,0.28,0.065)*scan.z*(0.045+rim*0.93);
    return rgb;
}

${paintFunction}
${bay ? servicePlane : ''}
void main() {
  ${bay ? 'clipWeapon();' : ''}
  vec3 n = normalize(N);
  vec3 eye = lens.z>0. ? vec3(-.70710678*lens.x,lens.y,.70710678*lens.x) : vec3(-.612372,.5,.612372);
  vec3 light = normalize(vec3(-.25,1.,.62));
  vec3 albedo = dot(coat,coat)>0. ? coat : finishPaint(texture(paint,st).rgb);
  float direct = max(0., dot(light,n));
  float rim = pow(1.-clamp(dot(n,eye),0.,1.),3.);
  vec3 rgb = albedo*(vec3(.64,.675,.745)+n.y*.115+vec3(.61,.565,.475)*direct)
    + vec3(.09,.118,.145)*rim;
  pixel=vec4(mix(rgb,albedo*1.36+vec3(.32,.10,0.),glow),1.);
  if (surge>0.) {
    // Dim the hot running lights and pick up the arc on grazing armor faces.
    pixel.rgb *= mix(vec3(1.),vec3(.44,.62,.91),surge);
    pixel.rgb += vec3(.19,.43,1.)*surge*(.12+1.3*rim+.22*abs(n.x));
  }
  if (lens.z > 0.) pixel.rgb *= bayTint;
  else pixel.rgb=armorScan(pixel.rgb,worldPosition,n,eye,uScan);
  ${bay ? `
  if (service.x<50.) {
    vec3 edge=service.y<0. ? vec3(1.,.63,.17) : vec3(.25,1.,.82);
    float band=1.-smoothstep(.0,.095,service.x);
    pixel.rgb+=edge*(band*1.5+max(0.,service.y)*(.26+.75*rim));
  }` : ''}
}`;

// Resolve the mesh at gameplay scale before Phaser draws its HUD and shadows.
const screenVertex = `#version 300 es
out vec2 st;
void main() {
  st=vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position=vec4(st*2.-1.,0.,1.);
}`;
const outlineFragment = `#version 300 es
precision highp float;
in vec2 st;
uniform sampler2D silhouette;
uniform highp sampler2D depthMap;
uniform float radius;
uniform float complete;
// Called in the final outline pass. Retain premultiplied alpha.
// Edge is the resolved silhouette neighbor coverage. Jump is model-space depth.
vec4 scanFinish(vec4 color, float bodyAlpha, float edge, float jump, float strength) {
    if(strength <= 0.0) return color;
    float outer=max(0.0, edge-bodyAlpha);
    float seam=smoothstep(0.27,0.56,jump)*bodyAlpha;
    vec3 gold=mix(vec3(1.0,0.25,0.075),vec3(1.0,0.94,0.72),strength);
    color.rgb=mix(color.rgb,gold*color.a,strength*min(1.0,outer+seam*0.66));
    return color;
}

out vec4 pixel;
float coverage(vec2 d) {
  vec2 a=d*radius;
  return max(texture(silhouette,st+a).a,texture(silhouette,st-a).a);
}
// Orthographic z goes from clip space to [0,1] at .04 per model unit.
// Measure only the recessed side. Subtract the local slope so oblique
// armor faces don't acquire stripes, and exclude the clear background.
float ledge(float z,vec2 axis) {
  vec2 d=axis*(.62*radius);
  float a=texture(depthMap,st+d).r;
  float b=texture(depthMap,st-d).r;
  float slope=max(a,b)<1. ? max(0.,max(a,b)-z) : 0.;
  return (z-min(a,b)-slope)*25.;
}
void main() {
  vec4 body=texture(silhouette,st);
  float edge=max(max(coverage(vec2(1.,0.)),coverage(vec2(0.,1.))),
                 max(coverage(vec2(.7071)),coverage(vec2(.7071,-.7071))));
  float z=texture(depthMap,st).r;
  float jump=max(ledge(z,vec2(1.,0.)),ledge(z,vec2(0.,1.)));
  float ink=z<1. ? .53*smoothstep(.21,.43,jump) : 0.;

  // Invert the vertex projection to test height above the floor. Only
  // extend the lower contour under grounded geometry, never a raised boot.
  vec2 above=st+vec2(0.,1.52*radius);
  float dz=texture(depthMap,above).r;
  float projected=((2.*above.y-1.)*72.+32.)/12.5;
  float height=.8660254*projected-12.5*(dz-.5);
  float contact=(1.-smoothstep(.065,.20,abs(height)))*texture(silhouette,above).a;
  // Resolved colors are premultiplied. Black outside contributes alpha only.
  pixel=vec4(body.rgb*(1.-ink),max(body.a,max(.94*edge,contact)));
  if(complete>0.) pixel=scanFinish(pixel,body.a,edge,jump,complete);
}`;

function link(gl:WebGL2RenderingContext,vertex:string,fragment:string) {
  const program = gl.createProgram()!;
  for (const [stage,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const) {
    const shader = gl.createShader(stage)!;
    gl.shaderSource(shader,source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'shader');
    gl.attachShader(program,shader); gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'link');
  return program;
}

// Share the WebGL context across chassis, even in the hangar. Each mesh
// has its own vertex array, paint and outline attachments.
const surface=document.createElement('canvas');
export type FieldAttachment = (gl:WebGL2RenderingContext,pose:WebGLUniformLocation,world:Float32Array,id:Record<string,number>)=>void;
export type TriangleRange = readonly [first: number, count: number];
function meshProgram(gl:WebGL2RenderingContext, finish:string, bay:boolean) {
  const program=link(gl,vertex,fragment(finish,bay));
  const uniform=(name:string)=>gl.getUniformLocation(program,name)!;
  return {program,lens:uniform('lens'),bayTint:uniform('bayTint'),surge:uniform('surge'),scan:uniform('uScan'),
    pose:uniform('pose[0]'),refit:uniform('refit')};
}
function servicePlaneUniform(gl:WebGL2RenderingContext,location:WebGLUniformLocation,m:Float32Array,swap?:SwapLight) {
  if(swap) gl.uniform4f(location,swap.first,swap.end,m[swap.first*16+13]+swap.plane,swap.light);
  else gl.uniform4f(location,0,0,0,0);
}
function recoveryPass(gl:WebGL2RenderingContext,id:Record<string,number>) {
  const mesh=meshProgram(gl,wearPaint(id),true);
  const hardware=uploadHardware(gl,id), sheet=damageSheet(gl), smoke=smokePass(gl,link);
  const wear=gl.getUniformLocation(mesh.program,'wear');
  const primer=gl.getUniformLocation(mesh.program,'primer');
  gl.useProgram(mesh.program);
  gl.uniform1i(gl.getUniformLocation(mesh.program,'damageSheet'),3);
  function prepare(r:Recovery) {
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D,sheet);
    gl.uniform2f(primer,r.armL,r.armR);
    gl.uniform4f(wear,r.hull,r.left,r.right,.89+.11*Math.sin(r.time*4)+.055*Math.sin(r.time*9));
  }
  return {mesh,hardware,prepare,smoke};
}
type BayDraw = { recovery?:Recovery; swap?:SwapLight; slots: (string|null)[]; pilot?: ArrayBuffer; time: number; tint: number };
export class HunterRenderer {
  private vao:WebGLVertexArrayObject;
  private paint:WebGLTexture;
  private target:WebGLFramebuffer;
  private color:WebGLTexture;
  private depth:WebGLTexture;
  private charge?:ChargePass;
  private depthPose?:Float32Array;
  private targetSize=0;
  private finish:string;
  private mesh:ReturnType<typeof meshProgram>;
  private recovery?:ReturnType<typeof recoveryPass>;
  private bayMesh?:ReturnType<typeof meshProgram>;
  private outline:WebGLProgram;
  private radius:WebGLUniformLocation;
  private complete:WebGLUniformLocation;
  readonly canvas = surface;
  private gl: WebGL2RenderingContext;
  readonly layout: Layout;
  readonly samples: Int16Array;
  readonly id: Record<string,number>;
  constructor(bytes: ArrayBuffer, image: HTMLImageElement, key: ModelKey) {
    const n = new DataView(bytes).getUint32(0,true);
    this.layout = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,n)));
    const { vertices, indices, names } = this.layout;
    this.id = Object.fromEntries(names.map((name,i)=>[name,i]));
    const start = n+4, index = start + 16*vertices;
    this.samples = new Int16Array(bytes,index+indices*2);
    const gl = this.canvas.getContext('webgl2', { alpha:true, antialias:true, depth:true });
    if (!gl) throw new Error('WebGL 2 unavailable');
    this.gl = gl;
    this.finish = key==='kestrel/k02' ? kitePaint(this.id) : 'vec3 finishPaint(vec3 base) { return base; }';
    this.mesh=meshProgram(gl,this.finish,false);
    this.outline=link(gl,screenVertex,outlineFragment);
    gl.useProgram(this.outline);
    gl.uniform1i(gl.getUniformLocation(this.outline,'silhouette'),1);
    this.radius=gl.getUniformLocation(this.outline,'radius')!;
    this.complete=gl.getUniformLocation(this.outline,'complete')!;
    gl.uniform1i(gl.getUniformLocation(this.outline,'depthMap'),2);
    this.target=gl.createFramebuffer()!;
    const attachment=(unit:number,filter:number)=>{
      const tex=gl.createTexture()!;
      gl.activeTexture(unit);
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      return tex;
    };
    this.color=attachment(gl.TEXTURE1,gl.LINEAR);
    this.depth=attachment(gl.TEXTURE2,gl.NEAREST);
    gl.activeTexture(gl.TEXTURE0);
    this.vao=gl.createVertexArray()!; gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(bytes,start,16*vertices),gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(bytes,index,indices),gl.STATIC_DRAW);
    const attribute=(i:number,size:number,type:number,normalized:boolean,offset:number)=>{
      gl.vertexAttribPointer(i,size,type,normalized,16,offset); gl.enableVertexAttribArray(i);
    };
    attribute(0,3,gl.SHORT,false,0); attribute(1,3,gl.BYTE,true,6); attribute(2,1,gl.UNSIGNED_BYTE,false,9);
    attribute(3,2,gl.UNSIGNED_SHORT,true,10); attribute(4,1,gl.UNSIGNED_BYTE,true,14);
    this.paint=gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D,this.paint);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D); gl.enable(gl.DEPTH_TEST);
  }
  private beginTarget(size:number) {
    const gl=this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.target);
    if(this.targetSize!==size) {
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.color,0);
      gl.activeTexture(gl.TEXTURE2);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT16,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_SHORT,null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.depth,0);
      gl.activeTexture(gl.TEXTURE0);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) {
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        return false;
      }
      this.targetSize=size;
    }
    return true;
  }
  // Only render the ID buffer on a tap. Reuse the exact pose, depth test,
  // camera and replacement meshes from the frame currently on the pad.
  private picker?:WebGLProgram;
  pickBayWeapon(m:Float32Array, slots:(string|null)[], u:number, v:number, reach:number, swap?:SwapLight) {
    const gl=this.gl, side=384;
    if (gl.isContextLost() || u<0 || u>=1 || v<0 || v>=1) return -1;
    const fitted=bayMounts(gl,this.id,slots,m);
    const program=this.picker??=link(gl,vertex,`#version 300 es
      precision highp float;
      flat in highp int joint;
      out vec4 pixel;
      ${servicePlane}
      void main(){clipWeapon();pixel=vec4(float(joint+1)/255.,0.,0.,1.);}`);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,this.color);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,this.depth);
    gl.activeTexture(gl.TEXTURE0);
    if (!this.beginTarget(side)) return -1;
    const r=Math.min(24,Math.ceil(side*reach)), x=Math.floor(u*side), y=side-1-Math.floor(v*side);
    const left=Math.max(0,x-r), bottom=Math.max(0,y-r);
    const w=Math.min(side,x+r+1)-left,h=Math.min(side,y+r+1)-bottom;
    const data=new Uint8Array(w*h*4);
    try {
      gl.viewport(0,0,side,side);
      gl.enable(gl.SCISSOR_TEST);gl.scissor(left,bottom,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program); gl.bindVertexArray(this.vao);
      const pose=gl.getUniformLocation(program,'pose[0]');
      servicePlaneUniform(gl,gl.getUniformLocation(program,'refit')!,m,swap);
      gl.uniform4fv(gl.getUniformLocation(program,'lens'),bayLens);
      gl.uniformMatrix4fv(pose,false,fitted?.body??m);
      gl.drawElements(gl.TRIANGLES,this.layout.indices,gl.UNSIGNED_SHORT,0);
      if (fitted) { gl.uniformMatrix4fv(pose,false,m); fitted.draw(); }
      gl.readPixels(left,bottom,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
    } finally {
      gl.disable(gl.SCISSOR_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,this.canvas.width,this.canvas.height);
    }
    const scout=this.id.Kestrel_Root!==undefined;
    const parts=this.layout.names.map((_,index)=>{
      for(let j=index;j>=0 && j<this.layout.names.length;j=this.layout.parents[j]) {
        if (j===this.id.R_Weapon_Hardpoint) return scout?1:0;
        if (j===this.id.L_Weapon_Hardpoint) return scout?0:1;
        if (j===this.id.Missile_Bay || j===this.id.Dorsal_Hardpoint_Slide) return 2;
        if (this.layout.parents[j]===j) break;
      }
      return -1;
    });
    let best=-1, distance=r*r+1;
    for(let k=0;k<w*h;k++) {
      const slot=parts[data[4*k]-1];
      if (!slots[slot]) continue;
      const d=(left+k%w-x)**2+(bottom+Math.floor(k/w)-y)**2;
      if(d<distance) {best=slot;distance=d;}
    }
    return best;
  }
  private readback?:Uint8Array;
  private rows:Uint8Array[]=[];
  // Keep the last valid sprite in Phaser across empty frames or context
  // interruptions. Avoid passing the animated WebGL image through a second
  // 2D canvas, which can silently produce a transparent texture.
  private upload(texture:Phaser.Textures.Texture,size:number) {
    const source=texture.source[0], dst=source.glTexture;
    if (!dst?.webGLTexture || dst.gl.isContextLost() || !(dst.pixels instanceof Uint8Array)) return false;
    if (uploadPose(source,this.canvas,this.gl)) return true;
    const gl=this.gl, stride=size*4;
    if (!this.readback || this.readback.length!==stride*size) {
      const data=this.readback=new Uint8Array(stride*size);
      // WebGL rows start at the bottom. Cache row views for the vertical flip.
      this.rows=Array.from({length:size},(_,i)=>data.subarray((size-1-i)*stride,(size-i)*stride));
    }
    const data=this.readback;
    gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,data);
    if (gl.isContextLost()) return false;
    // Every pose, including the wreck, covers many points on an 8px grid.
    let opaque=0;
    for(let y=4;y<size && opaque<8;y+=8)
      for(let x=4;x<size;x+=8) if(data[y*stride+x*4+3]>160) opaque++;
    if (opaque<8) return false;
    for(let y=0;y<size;y++) dst.pixels.set(this.rows[y],y*stride);
    // Update the existing allocation. Preserve Phaser's current texture binding.
    const out=dst.gl;
    const previous=out.getParameter(out.TEXTURE_BINDING_2D);
    out.bindTexture(out.TEXTURE_2D,dst.webGLTexture);
    out.texSubImage2D(out.TEXTURE_2D,0,0,0,size,size,out.RGBA,out.UNSIGNED_BYTE,dst.pixels);
    out.bindTexture(out.TEXTURE_2D,previous);
    return true;
  }
  draw(m:Float32Array, texture:Phaser.Textures.Texture | CanvasRenderingContext2D, radius:number, ranges?:readonly TriangleRange[], bay?:BayDraw, fieldSlots?:(string|null)[], surge=0, scan?:{u:number;height:number;flash:number},attachment?:FieldAttachment) {
    const gl=this.gl;
    this.depthPose=undefined;
    if (gl.isContextLost()) return false;
    const size=texture instanceof CanvasRenderingContext2D ? texture.canvas.width : texture.source[0].width;
    if (this.canvas.width!==size) this.canvas.width=this.canvas.height=size;
    const slots=bay?.slots??fieldSlots;
    const fitted=slots ? bayMounts(gl,this.id,slots,m) : undefined;
    // The damaged bay program also supports the refit scan. Only compile
    // the extra shader and upload its geometry for a damaged Warden.
    const damage=bay?.recovery;
    if (damage) this.recovery??=recoveryPass(gl,this.id);
    else if (bay) this.bayMesh??=meshProgram(gl,this.finish,true);
    const mesh=damage ? this.recovery!.mesh : bay?.swap ? this.bayMesh! : this.mesh;
    gl.useProgram(mesh.program);
    gl.uniform1f(mesh.surge,surge);
    gl.uniform4f(mesh.scan,scan?.u??-1,scan?.height??1,scan?.flash??0,scan?.flash??0);
    if (bay) {
      if (damage) {
        this.recovery!.prepare(damage);
        ranges=platedRanges(damage,this.layout.indices/3);
      }
      if (bay.swap || damage) servicePlaneUniform(gl,mesh.refit,m,bay.swap);
      gl.uniform4fv(mesh.lens,bayLens);
      gl.uniform3f(mesh.bayTint, (bay.tint >> 16 & 255)/255, (bay.tint >> 8 & 255)/255, (bay.tint & 255)/255);
    } else gl.uniform4f(mesh.lens,0,0,0,0);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,this.depth);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,this.color);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,this.paint);
    // A 2x color/depth target preserves the small shapes as the color
    // texture resolves to the 256px sprite. The bay draws directly as before.
    const outlined=radius>0 && this.beginTarget(size*2);
    gl.viewport(0,0,outlined?size*2:size,outlined?size*2:size);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(mesh.pose,false,fitted?.body ?? m);
    if (ranges) {
      for (const [first,count] of ranges) gl.drawElements(gl.TRIANGLES,count*3,gl.UNSIGNED_SHORT,first*6);
    } else gl.drawElements(gl.TRIANGLES,this.layout.indices,gl.UNSIGNED_SHORT,0);
    if (fitted) {
      gl.uniformMatrix4fv(mesh.pose,false,m);
      fitted.draw();
    }
    // Draw field tools into the same depth buffer before resolving the silhouette.
    attachment?.(gl,mesh.pose,m,this.id);
    if (damage) this.recovery!.hardware(damage);
    if (bay?.pilot) {
      if (bay.swap) servicePlaneUniform(gl,mesh.refit,m);
      gl.uniform3f(mesh.bayTint, 1, 1, 1);
      drawPilot(gl, mesh.pose, bay.pilot, bay.time);
    }
    if (damage) this.recovery!.smoke(m,this.id.Torso_Yaw,damage);
    if (outlined) {
      if (fieldSlots) this.depthPose=m;
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,size,size);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(this.outline);
      gl.uniform1f(this.radius,radius);
      gl.uniform1f(this.complete,scan?.flash??0);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.useProgram(mesh.program);
      gl.enable(gl.DEPTH_TEST);
    }
    if (texture instanceof CanvasRenderingContext2D) {
      texture.globalCompositeOperation='copy';
      texture.drawImage(this.canvas,0,0);
      return true;
    }
    if(!('canvas' in texture)) return this.upload(texture,size);
    const target=texture as Phaser.Textures.CanvasTexture;
    target.context.globalCompositeOperation='copy';
    target.context.drawImage(this.canvas,0,0);
    target.refresh();
    return true;
  }
  // Called immediately after the body upload, before any other pose or
  // severed limb can reuse the depth attachment and the shared surface.
  drawCharge(m:Float32Array,frame:BoreFrame,p:number,target:Phaser.Textures.CanvasTexture) {
    if(this.depthPose!==m || this.gl.isContextLost())return false;
    this.charge??=new ChargePass(this.gl,link);
    this.charge.draw(frame,p,this.depth);
    target.context.globalCompositeOperation='copy';
    target.context.drawImage(this.canvas,0,0);
    target.refresh();
    return true;
  }
}

export const RAIDER = 'raider/r16c';
export type ModelKey = typeof RAIDER | 'hunter/d1' | 'kestrel/k02' | 'jackal/g2' | 'warlord/w1' | 'warlord/pc14' | 'bastion/h1-07a' | 'tanks/L1A' | 'tanks/H1E';
const models = new Map<ModelKey,HunterRenderer>();
const pending = new Set<ModelKey>();
const wanted = new Set<ModelKey>();
let generation=0;
surface.addEventListener('webglcontextlost',e=>{
  e.preventDefault(); generation++; models.clear(); pending.clear();
});
surface.addEventListener('webglcontextrestored',()=>wanted.forEach(key=>preloadHunter(key)));
async function load(key:ModelKey, version:number) {
  const image = new Image();
  // The Bastion hull uses baked shading ramps in the matching atlas.
  const revision=key==='bastion/h1-07a'?'?v=5':'';
  // Keep the medium chassis key shared with the bay. Version both files
  // together so returning players cannot mix D1 geometry with Ranger paint.
  const asset=key==='hunter/d1'?'warden/03c-p1':key;
  // Both hostile walkers use the same UV swatches and weathering.
  const paint=key==='warlord/pc14'?'warlord/w1':key===RAIDER?'jackal/g2':asset;
  image.src='./'+paint+'.webp'+revision;
  // Refresh the enemy rigs without redownloading the unchanged paint.
  const response=await fetch('./'+asset+'.bin'+(key==='jackal/g2' || key===RAIDER?'?v=2':revision));
  if (!response.ok || !response.body) throw new Error('Missing mesh '+key);
  const [bytes] = await Promise.all([
    new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), image.decode()
  ]);
  if(version===generation) models.set(key,new HunterRenderer(bytes,image,key));
}
export function preloadHunter(key:ModelKey='hunter/d1') {
  wanted.add(key);
  if(models.has(key)||pending.has(key)) return;
  pending.add(key);
  const version=generation;
  load(key,version).catch(e=>console.warn('Using original unit sprites for '+key,e))
    .finally(()=>{if(version===generation)pending.delete(key)});
}
export function renderer(key:ModelKey='hunter/d1') { return models.get(key); }
