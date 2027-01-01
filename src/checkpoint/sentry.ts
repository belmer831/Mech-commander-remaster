import { angDiff, dirIndex, DIRS, toScreen, TW } from '../iso';

// Urban S3, baked at twice world resolution. The outer plate is 1.15 tiles;
// the compact shaft, drum and cannon retain their original model scale.
export const S3_KEY = 'urban-floor-s3';
// Model dimensions from the sprite bake. Only the moving doors require
// clearance. A mech can stand on the fixed rim beside the opening.
const MODEL_TILE = 32 * .895 * Math.SQRT2 / 13.15;
export const SHAFT_HALF = 1.4 / MODEL_TILE;
export const DEPLOY_TIME = 2.18;
export const S3_FRAME = { frameWidth: 168, frameHeight: 144 };
export const SEAT = 56;
const HEAD = 57, RECOIL = 105;
const TRAVERSE_AT = 1.725;
const smooth = (x: number) => x*x*(3-2*x);

// 0 is unlit, 1-7 are the warning lamp levels, 8-55 slide the doors,
// raise the drum, unfold the armor, then extend the barrel above the lip.
export function liftFrame(seconds: number, facing: number) {
  if (seconds < TRAVERSE_AT)
    return { plate: 8 + Math.round(47*Math.max(0,seconds)/TRAVERSE_AT), head: null };
  const progress = Math.min(1,(seconds-TRAVERSE_AT)/(DEPLOY_TIME-TRAVERSE_AT));
  return { plate: SEAT, head: headFrame(angDiff(0,facing)*smooth(progress),0) };
}

export function warningFrame(seconds: number, steady: boolean) {
  if (steady) return 7;
  const a = 2*Math.PI*(1.06*seconds+.089*seconds*seconds);
  return 2 + Math.round(5*Math.pow(.5+.5*Math.cos(a),1.45));
}

// Forty-eight headings for tracking. At discharge, quantize the recoil
// animation and projectile socket to the same sixteen combat facings.
export function headFrame(yaw: number, recoil: number) {
  if (recoil) return RECOIL + (recoil-1)*DIRS + dirIndex(yaw);
  const n = DIRS*3;
  return HEAD + (Math.round(yaw*n/(2*Math.PI))%n+n)%n;
}

export function floorMuzzle(x: number, y: number, yaw: number, recoil: number) {
  const angle = dirIndex(yaw)*2*Math.PI/DIRS;
  const reach = (2.468 - .44*recoil/3)/MODEL_TILE;
  const p = toScreen(x + reach*Math.cos(angle), y + reach*Math.sin(angle));
  return { x: p.x, y: p.y - .95 * Math.sqrt(.75) * TW / (Math.SQRT2 * MODEL_TILE) };
}
