import type Phaser from 'phaser';
import { G, type Building, type GameMap } from './map';
import { bounds, tile } from './crossing';
import { HW, HH, toScreen } from './iso';
import silhouettes from './assets/garrison/sight.json';

const floor = 'garrison-canal';
const kit = 'garrison-cover';
const shaded = 'garrison-cover-shaded';
const skyline = 'garrison-sight';
export const CANAL_SKY = 0x102233;
const fogStrength = .57;
const floorURL = new URL('./assets/garrison/canal.webp', import.meta.url).href;
const kitURL = new URL('./assets/garrison/cover.webp', import.meta.url).href;
const skylineURL = new URL('./assets/garrison/sight.png', import.meta.url).href;
export const garrisonTextures = { floor, floorURL, kit, skyline };

export function preloadGarrison(scene: Phaser.Scene, includeFloor=true) {
  if (includeFloor && !scene.textures.exists(floor)) scene.load.image(floor, floorURL);
  if (!scene.textures.exists(kit)) scene.load.image(kit, kitURL);
  if (!scene.textures.exists(skyline)) scene.load.image(skyline, skylineURL);
}

// The plate includes the canal, extraction markings, transit line, off-board
// district and shadows of permanent cover. Keep every playable object separate.
export function placeGarrison(scene: Phaser.Scene) {
  if (!scene.textures.exists(floor) || !scene.textures.exists(kit)) return false;
  // These oversampled surfaces pan at fractional zoom, unlike the pixel icons.
  scene.textures.get(floor).setFilter(0); // Phaser.Textures.FilterMode.LINEAR
  scene.textures.get(kit).setFilter(0);
  const origin = tile(0, 0);
  const p = toScreen(origin.x, origin.y);
  // The 2080 × 1312 logical camera is centered at (-240, 224) from tile(0,0).
  scene.add.image(p.x - 240, p.y + 224, floor).setDisplaySize(2080, 1312).setDepth(-100);
  return true;
}

// Frames are rendered at 2×, with their front corner's Y at 360. Crop the
// transparent gutters out of the Phaser frame so hit tests and fades use the
// building's real width and height, even for the long narrow depot frontage.
function place(scene: Phaser.Scene, frame: number, x: number, y: number,
               w: number, d: number, rise: number) {
  const texture = scene.textures.get(kit);
  const name = String(frame);
  const width = (w + d) * HW, height = (w + d) * HH + rise;
  if (!texture.has(name)) {
    texture.add(name, 0, frame % 4 * 288 + 144 - width,
      Math.floor(frame / 4) * 368 + 360 - height * 2, width * 2, height * 2);
  }
  const center = toScreen(x + w / 2, y + d / 2);
  return scene.add.image(center.x, toScreen(x + w, y + d).y, kit, name)
    .setOrigin(.5, 1).setScale(.5).setDepth(center.y);
}

const gate = tile(9, 5);
export function garrisonCover(scene: Phaser.Scene, x: number, y: number, h: 1 | 2) {
  // The barrier beside the gun has a cutout for its rotating barrel.
  const frame = h === 2 ? 9 : x === gate.x - 1 && y === gate.y ? 10 : 8;
  return place(scene, frame, x, y, 1, 1, h === 2 ? 54 : 36);
}

export function garrisonBuilding(scene: Phaser.Scene, b: Building) {
  // Anchor by footprint, never the position in the list of surviving buildings.
  const { x, y, w, d } = b;
  let frame: number;
  if (w === 2) frame = y > gate.y ? 7 : x < gate.x ? 0 : 1;
  else if (d === 1) frame = x === gate.x && y === gate.y ? 2 : 3;
  else frame = d === 3 ? 5 : x < tile(5, 0).x ? 6 : 4;
  return place(scene, frame, x, y, w, d, w === 2 ? 106 : 82);
}

// Sample the cropped frame only on a fire order. The recessed sentry corner
// and the space above a sloping roof should still accept ground targets.
export function hitsGarrison(img: Phaser.GameObjects.Image, x: number, y: number) {
  if (img.texture.key !== kit && img.texture.key !== shaded) return true;
  const px = Math.floor((x - img.x) / img.scaleX + img.displayOriginX);
  const py = Math.floor((y - img.y) / img.scaleY + img.displayOriginY);
  return (img.scene.textures.getPixelAlpha(px, py, kit, img.frame.name) ?? 0) > 32;
}

// The simulation already casts sight beyond the walking boundary. The atlas
// projects those footprints onto the visible surfaces of the district mesh.
// Its coordinates are in half-resolution fog pixels relative to tile(0, 0).
export function canalSkyline(scene: Phaser.Scene, map: GameMap) {
  if (!scene.textures.exists(skyline)) return [];
  const atlas = scene.textures.get(skyline);
  const origin = tile(0, 0), p = toScreen(origin.x, origin.y);
  const pieces = Object.entries(silhouettes).map(([frame, rect]) => {
    const [col,row,cols,rows,dx,dy,sx,sy,width,height] = rect;
    const foot = tile(col,row), cells: number[] = [];
    for (let y = foot.y; y < foot.y + rows; y++)
      for (let x = foot.x; x < foot.x + cols; x++) cells.push(y * map.w + x);
    if (!atlas.has(frame)) atlas.add(frame,0,sx,sy,width,height);
    const mask = scene.make.image({ key:skyline, frame, x:p.x/2+dx, y:p.y/2+dy, add:false }).setOrigin(0);
    return { cells, mask };
  });
  scene.events.once('shutdown', () => pieces.forEach(piece => piece.mask.destroy()));
  return pieces;
}

// The front faces of the raised board belong to the last row/column.
const edge = tile(bounds.right-1, bounds.bottom-1);
export function drawCanalFog(map: GameMap, vis: Uint8Array, pen: Phaser.GameObjects.Graphics,
                             fog: Phaser.GameObjects.RenderTexture, district: ReturnType<typeof canalSkyline> = []) {
  // If the mask download fails, keep all sensor cells working as flat tiles.
  const clear = (i: number) => vis[i] && (!district.length || map.island?.[i] || map.ground[i] === G.Water);
  pen.clear().fillStyle(0xffffff, 1);
  function face(a: {x:number;y:number}, b: {x:number;y:number}) {
    pen.fillPoints([{x:a.x,y:a.y-.5},{x:b.x,y:b.y-.5},
      {x:b.x,y:b.y+56},{x:a.x,y:a.y+56}], true);
  }
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w;) {
      if (!clear(y * map.w + x)) { x++; continue; }
      const start = x++;
      while (x < map.w && clear(y * map.w + x)) x++;
      // One solid cut per contiguous run. Overlap by half a pixel at seams.
      const a = toScreen(start,y), b = toScreen(x,y);
      pen.fillPoints([{x:a.x, y:a.y-.5}, {x:b.x+.5, y:b.y},
        {x:b.x-HW, y:b.y+HH+.5}, {x:a.x-HW-.5, y:a.y+HH}], true);
      if (y === edge.y) face(toScreen(start,y+1),toScreen(x,y+1));
      if (x === edge.x+1) face(b,toScreen(x,y+1));
    }
  }
  const cuts: (Phaser.GameObjects.Image | Phaser.GameObjects.Graphics)[] = [pen];
  for (const {cells,mask} of district) if (cells.some(i => vis[i])) cuts.push(mask);
  fog.clear().fill(CANAL_SKY).erase(cuts).setAlpha(fogStrength);
}

// Apply identical fog to cached art and procedural surfaces, preserving alpha.
export function shadeCanal(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.resetTransform();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = '#' + CANAL_SKY.toString(16);
  ctx.globalAlpha = fogStrength;
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.restore();
}

// Fog belongs to a structure's footprint, never to the ground projected
// behind its upper floors. Share a single shaded atlas across all 42 pieces.
// Source-atop preserves alpha, including the holes in the damaged facades,
// and matches the ground on both the Canvas and WebGL renderers.
export function lightCanalCover(img: Phaser.GameObjects.Image, lit: boolean) {
  if (img.texture.key !== kit && img.texture.key !== shaded) {
    // Procedural kit used if an art download failed.
    img.setTint(lit ? 0xffffff : 0x777e87);
    return;
  }
  lightCanalSprite(img,lit,kit,shaded);
}

export function lightCanalSprite(img: Phaser.GameObjects.Image, lit: boolean, source: string, fogged: string) {
  const key = lit ? source : fogged;
  if (img.texture.key === key) return;
  const textures = img.scene.textures;
  if (!textures.exists(key)) {
    const src = textures.get(source).getSourceImage() as HTMLImageElement;
    const copy = textures.createCanvas(fogged,src.width,src.height)!;
    const ctx = copy.context;
    ctx.drawImage(src,0,0);
    shadeCanal(ctx);
    copy.refresh();
    copy.setFilter(0);
  }
  const f = img.frame, atlas = textures.get(key);
  if (!atlas.has(f.name)) atlas.add(f.name,0,f.cutX,f.cutY,f.cutWidth,f.cutHeight);
  img.setTexture(key,f.name);
}
