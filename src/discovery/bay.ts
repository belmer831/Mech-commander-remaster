import type Phaser from 'phaser';
import type { ModelKey } from '../hunterRenderer';
import { chassisScale } from '../iso';
import room from './bayCamera.json';

// Place the squad and pilots deeper in the baked room. Keep the original
// focal length (distance × pixels per unit) and the same horizon on screen.
const pixelsPerUnit = 74.5;
export const lens = {
  ...room,
  pixelsPerUnit,
  distance: room.distance * room.pixelsPerUnit / pixelsPerUnit,
  deck: room.deck - (room.pixelsPerUnit - pixelsPerUnit) * room.eyeHeight,
};
const inverse = 1 / lens.distance;
export const bayLens = new Float32Array([1, 0, inverse, lens.eyeHeight]);
export const rigScale = lens.pixelsPerUnit / 12.5;

// The inside edges of the front uprights are 348 px from centre. First
// trade some ceiling for a closer view. Keep room for the whole idle sweep
// and the deck, even when the HUD and safe areas take up most of the phone.
export function stationFraming(width: number, height: number, portrait: boolean) {
  if (!portrait) {
    const scale = Math.max(.01, Math.min(width / lens.width, height / (lens.bottom - lens.top)));
    return { scale, extension: 0 };
  }
  // Leave just 14 reference pixels of each post visible on a tall phone.
  // If the PC-14 and the deck constrain the height, extend the beam so
  // the posts land at the same screen positions without stretching a rig.
  const post = 348, halfWidth = post + 14;
  const scale = Math.max(.01, Math.min(width / (2 * halfWidth), height / 860));
  const extra = post * (width / (2 * halfWidth * scale) - 1);
  return { scale, extension: Math.round(Math.min(184, Math.max(0, extra))) };
}

// Crop transparent margins before choosing the offscreen target. The chassis
// still occupies exactly the same world coordinates as its contact shadows.
// Add headroom for the elevated PC-14 without moving the deck or changing
// the shared garage lens. Non-experimental refits keep their framing.
export const bayFrame=144, bayAnchor=132, standardHeadroom=116;
export function bayPixels(scale:number, cameraZoom:number) {
  const pixels=bayFrame*scale*cameraZoom;
  return Math.min(1664,Math.max(896,64*Math.ceil(pixels*1.1/64)));
}
// Park the heavy facing more directly down the lane so its guns clear the
// doorposts throughout the idle. Only the pose changes between bays.
export function bayPlacement(cls: string) {
  const side = cls === 'Heavy' ? .55 : cls === 'Light' ? .08 : .24;
  const yaw = Math.PI / 4 + (cls === 'Heavy' ? 8 : 27) * Math.PI / 180;
  return { side, yaw, size: chassisScale(cls) };
}
export type BayPlacement = ReturnType<typeof bayPlacement>;

export function ground(side:number, depth:number, scale:number) {
  const k = scale * 12.5 / (1 - depth * inverse);
  return { x: side * k, y: depth * lens.eyeHeight * inverse * k };
}

type Ink = Phaser.GameObjects.Graphics;
// Sole width and heel/toe extents, measured relative to each ankle socket.
const soles:Partial<Record<ModelKey,[number,number,number]>> = {
  'bastion/h1-07a': [.54,-1.03,1.21], 'hunter/d1': [.51,-.64,1.03], 'kestrel/k02': [.32,-1.33,.85],
};
export function drawContacts(g:Ink, key:ModelKey, pose:Float32Array, id:Record<string,number>, pilot:boolean) {
  const [radius,heel,toe] = soles[key]!;
  // The feet stay planted throughout the hangar idle. Transform once per pose.
  g.clear();
  if (pilot) {
    // The two boot centres stay planted throughout the radio gesture.
    for (const [x,d] of [[-2.371,.818],[-2.176,1.07]]) {
      const p=ground(x,d,1);
      for (let i=6; i>=0; i--) {
        g.fillStyle(0x03080c,.16-i*.02).fillEllipse(p.x,p.y,2.5+i*.75,.5+i*.21);
      }
    }
  }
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
