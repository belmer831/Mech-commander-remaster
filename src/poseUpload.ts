import type Phaser from 'phaser';

type Source = Phaser.Textures.TextureSource;
// Force the previous path with ?poseUpload=cpu for device comparisons.
let direct = typeof location !== 'undefined' && new URLSearchParams(location.search).get('poseUpload') !== 'cpu';
// Cover needs an exact CPU mask for every changing silhouette. Use the
// existing CPU path for those poses to avoid stalling the entire Phaser
// framebuffer after each draw. Leave the other units on direct upload.
const covering = new WeakSet<Source>();
const compatible = new WeakSet<WebGLRenderingContext>();
const verified = new WeakSet<WebGLTexture>();
const stale = new WeakMap<Source,WebGLTexture>();

// CPU masks are needed only when a tap or a depth-sorted overlay intersects
// this pose. Phaser's destination texture already has row zero at the top.
export function posePixels(src:Source, forCover=false) {
  if (direct && forCover) covering.add(src);
  const tex = src.glTexture;
  if (!(tex?.pixels instanceof Uint8Array)) return;
  if (!stale.has(src)) return tex.pixels;
  const gl = tex.gl;
  if (!tex.webGLTexture || stale.get(src)!==tex.webGLTexture || gl.isContextLost()) return;
  const previous = gl.getParameter(gl.FRAMEBUFFER_BINDING);
  const fb = gl.createFramebuffer();
  if (!fb) { direct = false; return; }
  try {
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex.webGLTexture,0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) { direct=false; return; }
    gl.readPixels(0,0,src.width,src.height,gl.RGBA,gl.UNSIGNED_BYTE,tex.pixels);
    stale.delete(src);
    return tex.pixels;
  } catch { direct = false; return; }
  finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER,previous);
    gl.deleteFramebuffer(fb);
  }
}

// Compare the first transfer on this device with the established CPU path.
// Reject a flipped, transparent or color-converted image before presenting it.
function matchesSource(input:WebGL2RenderingContext,size:number,bytes:Uint8Array) {
  const raw=new Uint8Array(size*size*4), stride=size*4;
  input.readPixels(0,0,size,size,input.RGBA,input.UNSIGNED_BYTE,raw);
  for(let y=0;y<size;y++) {
    const offset=(size-1-y)*stride;
    for(let i=0;i<stride;i++) if(raw[offset+i]!==bytes[y*stride+i]) return false;
  }
  return !input.isContextLost();
}

export function uploadPose(src:Source,canvas:HTMLCanvasElement,input:WebGL2RenderingContext) {
  stale.delete(src);
  if (!direct || covering.delete(src) || src.width!==canvas.width || src.height!==canvas.height) return false;
  const tex=src.glTexture;
  if (!tex) return false;
  const gl=tex.gl, handle=tex.webGLTexture;
  if (!handle) return false;
  const previous=gl.getParameter(gl.TEXTURE_BINDING_2D);
  const flip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
  const premult=gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
  try {
    gl.bindTexture(gl.TEXTURE_2D,handle);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,1);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
    stale.set(src,handle);
    if (verified.has(handle)) return true;
    // Check a new allocation, including after a restored context. Retry
    // through the CPU path on this very frame if the transfer was empty.
    const bytes=posePixels(src);
    if (bytes && (compatible.has(gl) || matchesSource(input,src.width,bytes))) {
      let opaque=0;
      for(let y=4;y<src.height;y+=8) for(let x=4;x<src.width;x+=8)
        if(bytes[(y*src.width+x)*4+3]>160 && ++opaque>=8) {
          compatible.add(gl);
          verified.add(handle);
          return true;
        }
    }
  } catch { /* Unsupported transfer. Use the original path below. */ }
  finally {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,Number(flip));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,Number(premult));
    gl.bindTexture(gl.TEXTURE_2D,previous);
  }
  stale.delete(src);
  direct=false;
  return false;
}
