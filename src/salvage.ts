import Phaser from 'phaser';
import { toScreen } from './iso';
import type { Crate } from './sim';

// Orthographic render from tools/salvage/model.py. At 0.39 the brass spans
// 43 world pixels, just inside the 45.25 px diameter of one isometric tile.
const MODEL = 'salvage-02b';
const PLAY = 'salvage-gear';
const GUIDE = 'salvage-guided';
const SCALE = .39;
const URL_02B = new URL('./assets/salvage-02b.png', import.meta.url).href;

// The loaded pallet carries the unoutlined model until the pickup is live.
const deckY = -6;
export function palletGear(scene: Phaser.Scene) {
  const gear = scene.textures.get(MODEL).getSourceImage() as HTMLImageElement;
  return (c: CanvasRenderingContext2D, x: number, y: number) => {
    c.drawImage(gear, x-64*SCALE, y+deckY+(68-200*.74)*SCALE, 128*SCALE, 128*SCALE);
  };
}

// Only wrecks need a camera-facing offset. The HUD uses the same anchor.
export function salvagePoint(c: {x: number; y: number; pallet?: boolean}) {
  const p = toScreen(c.x, c.y);
  return c.pallet ? { x: p.x, y: p.y + deckY } : { x: p.x + 10, y: p.y + 17 };
}

export function preloadSalvage(scene: Phaser.Scene) {
  if (!scene.textures.exists(MODEL)) scene.load.image(MODEL, URL_02B);
}

// A separate ground cue surrounds the gear. Tint its edge to match the prompt.
export function makeSalvage(scene: Phaser.Scene) {
  if (scene.textures.exists(PLAY)) return;
  const model = scene.textures.get(MODEL).getSourceImage() as HTMLImageElement;
  const mask = document.createElement('canvas');
  mask.width = mask.height = 128;
  const m = mask.getContext('2d')!;
  m.drawImage(model, 0, 0);
  m.globalCompositeOperation = 'source-in';
  for (const key of [GUIDE, PLAY]) {
    const texture = scene.textures.createCanvas(key, 160, 200)!;
    const g = texture.context;
    g.fillStyle = '#20131866';
    g.beginPath();
    g.ellipse(83, 151, 59, 27, 0, 0, Math.PI * 2);
    g.fill();
    for (const [radius, color] of [[7, '#132124'], [5, key===GUIDE ? '#ffdb73' : '#88ffd0'], [2, '#251b21']] as const) {
      m.fillStyle = color;
      m.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 16; i++) {
        const a = Math.PI * i / 8;
        g.drawImage(mask, 16 + Math.cos(a)*radius, 68 + Math.sin(a)*radius);
      }
    }
    g.drawImage(model, 16, 68);
    texture.refresh();
    texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
}

export function placeSalvage(scene: Phaser.Scene, c: Crate) {
  const p = salvagePoint(c);
  return scene.add.image(p.x, p.y, PLAY).setOrigin(.5, .74).setDepth(p.y).setScale(SCALE);
}

export function showSalvage(img: Phaser.GameObjects.Image, visible: boolean, guided: boolean) {
  const key = guided ? GUIDE : PLAY;
  if (key !== img.texture.key) img.setTexture(key);
  img.setVisible(visible);
}
