import type Phaser from 'phaser';
import type { ModelKey } from '../hunterRenderer';

// A fixed lens aimed near the hip, with the image origin at the centre of
// the deck. Use the same homogeneous divide for the WebGL rig and Phaser floor.
const pitch = 8 * Math.PI / 180, height = 3.15, distance = 22;
const c = Math.cos(pitch), s = Math.sin(pitch);
const inverse = 1 / (distance + s * height);
export const bayLens = new Float32Array([c, s, inverse, height * c]);
// Crop transparent margins before choosing the offscreen target. The chassis
// still occupies exactly the same world coordinates as its contact shadows.
export const bayFrame=128, bayAnchor=106;
export function bayPixels(scale:number, cameraZoom:number) {
  const pixels=bayFrame*scale*cameraZoom;
  return Math.min(1664,Math.max(896,64*Math.ceil(pixels*1.1/64)));
}
export const bayYaw = Math.PI / 4 + 27 * Math.PI / 180;
export function ground(side:number, depth:number, scale:number) {
  const k = scale * 12.5 / (1 - depth * c * inverse);
  return { x: side * k, y: depth * (s + height * c * c * inverse) * k };
}

type Ink = Phaser.GameObjects.Graphics;
// Front edge beyond the toes. A single pad is centred under each bay's camera.
export function drawPad(g:Ink, x:number, y:number, scale:number, width:number) {
  const half = Math.min(3.45, width * .455 / ground(1, 3.25, scale).x);
  const at = (r:number, z:number) => {
    const p = ground(r, z, scale);
    return { x:x+p.x, y:y+p.y };
  };
  const quad = (l:number, r:number, back:number, front:number, color:number, skew=0) => {
    g.fillStyle(color).fillPoints([at(l,back), at(r,back), at(r+skew,front), at(l+skew,front)], true);
  };
  quad(-half, half, -3.5, 3.25, 0x10171b);
  quad(-half+.05, half-.05, -3.4, 3.1, 0x596168);
  quad(-half+.10, half-.10, -3.25, 2.94, 0x373f45);
  for (const d of [-2, 0, 2]) quad(-half+.1,half-.1,d,d+.087,0x262e33);
  for (const side of [-1,1]) {
    const edge = side*(half-.32);
    quad(edge-.046,edge+.046,-3.18,2.44,0xb09050);
    quad(edge*.78-.025,edge*.78+.025,-3.18,2.44,0x222c32);
  }
  quad(-half+.08,half-.08,2.45,3.1,0x192329);
  for (let i = 0; i < 18; i++) {
    const l = (i / 9 - 1) * (half - .11);
    quad(l, l+half*.053, 2.51,3.04,0xbd933f,half*.05);
  }
}

// Sole width and heel/toe extents, measured relative to each ankle socket.
const soles:Partial<Record<ModelKey,[number,number,number]>> = {
  'bastion/h1-07a': [.54,-1.03,1.21], 'hunter/d1': [.51,-.64,1.03], 'kestrel/k02': [.32,-1.33,.85],
};
export function drawContacts(g:Ink, key:ModelKey, pose:Float32Array, id:Record<string,number>) {
  const [radius,heel,toe] = soles[key]!;
  // The feet stay planted throughout the hangar idle. Transform once per pose.
  g.clear();
  for (const j of [id.L_Ankle, id.R_Ankle]) {
    const b = j*16;
    const foot = (u:number,v:number) => {
      const x = pose[b+12]+pose[b]*u+pose[b+8]*v;
      const z = pose[b+14]+pose[b+2]*u+pose[b+10]*v;
      return ground((x+z)*Math.SQRT1_2, (z-x)*Math.SQRT1_2, 1);
    };
    for (let i=8; i>=0; i--) {
      const edge = i*.059, w = radius + edge, a = heel-edge, b = toe+edge;
      g.fillStyle(0x03080c, .22 - .022*i).fillPoints([
        foot(-w,a+.15),foot(-w+.12,a),foot(w-.12,a),foot(w,a+.15),
        foot(w,b-.15),foot(w-.12,b),foot(-w+.12,b),foot(-w,b-.15),
      ], true);
    }
  }
}
