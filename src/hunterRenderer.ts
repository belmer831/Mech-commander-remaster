// A single shared offscreen pass. Phaser still owns depth sorting, masks, camera,
// lighting effects and input. No second canvas is mounted over the battlefield.
type Clip = [offset: number, frames: number, bones: number[]];
type Layout = { vertices: number; indices: number; names: string[]; parents: number[]; clips: Record<string, Clip> };
const vertex = `#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in float bone;
layout(location=3) in vec2 uv;
layout(location=4) in float emissive;
uniform mat4 pose[64];
out vec2 st;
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
  st = uv;
  N = mat3(m)*normal;
  glow = emissive;
}`;
const fragment = `#version 300 es
precision highp float;
in vec2 st;
in vec3 N;
in float glow;
uniform sampler2D paint;
out vec4 pixel;
void main() {
  vec3 n = normalize(N);
  vec3 eye = vec3(-.612372,.5,.612372);
  vec3 light = normalize(vec3(-.25,1.,.62));
  vec3 albedo = texture(paint,st).rgb;
  float direct = max(0., dot(light,n));
  float rim = pow(1.-clamp(dot(n,eye),0.,1.),3.);
  vec3 rgb = albedo*(vec3(.64,.675,.745)+n.y*.115+vec3(.61,.565,.475)*direct)
    + vec3(.09,.118,.145)*rim;
  pixel=vec4(mix(rgb,albedo*1.36+vec3(.32,.10,0.),glow),1.);
}`;

export class HunterRenderer {
  readonly canvas = document.createElement('canvas');
  private gl: WebGL2RenderingContext;
  readonly layout: Layout;
  readonly samples: Int16Array;
  readonly id: Record<string,number>;
  private uniform: WebGLUniformLocation;
  constructor(bytes: ArrayBuffer, image: HTMLImageElement) {
    const n = new DataView(bytes).getUint32(0,true);
    this.layout = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,n)));
    const { vertices, indices, names } = this.layout;
    this.id = Object.fromEntries(names.map((name,i)=>[name,i]));
    const start = n+4, index = start + 16*vertices;
    this.samples = new Int16Array(bytes,index+indices*2);
    const gl = this.canvas.getContext('webgl2', { alpha:true, antialias:true, depth:true });
    if (!gl) throw new Error('WebGL 2 unavailable');
    this.gl = gl;
    const program = gl.createProgram()!;
    for (const [stage,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const) {
      const shader = gl.createShader(stage)!;
      gl.shaderSource(shader,source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'shader');
      gl.attachShader(program,shader); gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'link');
    gl.useProgram(program);
    this.uniform=gl.getUniformLocation(program,'pose[0]')!;
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(bytes,start,16*vertices),gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(bytes,index,indices),gl.STATIC_DRAW);
    const attribute=(i:number,size:number,type:number,normalized:boolean,offset:number)=>{
      gl.vertexAttribPointer(i,size,type,normalized,16,offset); gl.enableVertexAttribArray(i);
    };
    attribute(0,3,gl.SHORT,false,0); attribute(1,3,gl.BYTE,true,6); attribute(2,1,gl.UNSIGNED_BYTE,false,9);
    attribute(3,2,gl.UNSIGNED_SHORT,true,10); attribute(4,1,gl.UNSIGNED_BYTE,true,14);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D); gl.enable(gl.DEPTH_TEST);
  }
  draw(m:Float32Array, texture:Phaser.Textures.CanvasTexture) {
    const gl=this.gl;
    if (gl.isContextLost()) return false;
    if (this.canvas.width!==texture.canvas.width) {
      this.canvas.width=this.canvas.height=texture.canvas.width;
      gl.viewport(0,0,this.canvas.width,this.canvas.height);
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(this.uniform,false,m);
    gl.drawElements(gl.TRIANGLES,this.layout.indices,gl.UNSIGNED_SHORT,0);
    texture.context.globalCompositeOperation='copy';
    texture.context.drawImage(this.canvas,0,0);
    texture.refresh();
    return true;
  }
}

let current: HunterRenderer | undefined, pending: Promise<void> | undefined;
async function load() {
  const image = new Image();
  image.src='./hunter/d1.webp';
  const response=await fetch('./hunter/d1.bin');
  if (!response.ok || !response.body) throw new Error('Missing D1 mesh');
  const [bytes] = await Promise.all([
    new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), image.decode()
  ]);
  const renderer=new HunterRenderer(bytes,image);
  renderer.canvas.addEventListener('webglcontextlost',e=>{ e.preventDefault(); current=undefined; });
  renderer.canvas.addEventListener('webglcontextrestored',()=>{ pending=undefined; preloadHunter(); });
  current=renderer;
}
export function preloadHunter() {
  pending ??= load().catch(e=>{ console.warn('Using original mech sprites',e); pending=undefined; });
}
export function renderer() { return current; }
