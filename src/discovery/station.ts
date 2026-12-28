import Phaser from 'phaser';
import reference from './bayCamera.json';
import { lens } from './bay';
import { pilotKey } from './pilot';

const assets = {
  'mesa-room': new URL('../assets/hangar/room.webp', import.meta.url).href,
  'mesa-portal': new URL('../assets/hangar/portal.webp', import.meta.url).href,
  'mesa-hoist': new URL('../assets/hangar/hoist.webp', import.meta.url).href,
  'heavy-room': new URL('../assets/hangar/heavy-room.webp', import.meta.url).href,
  'heavy-portal': new URL('../assets/hangar/heavy-portal.webp', import.meta.url).href,
};

export function preloadStation(scene: Phaser.Scene) {
  for (const [key, url] of Object.entries(assets)) {
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
  if (!scene.cache.binary.exists(pilotKey)) {
    scene.load.binary(pilotKey, new URL('../assets/hangar/pilot.bin', import.meta.url).href);
  }
}

// Local coordinates of every bay are the Blender frame, with (0,0) on the
// deck. Scale the whole group once, including the chassis and contact shadows.
export function buildStation(scene: Phaser.Scene, centres: number[], bayWidth: number, floor: number,
                             portrait: boolean, heavyBay: number) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  for (const key of Object.keys(assets)) {
    if (scene.textures.exists(key)) scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  const bays = centres.map((centre, i) => {
    const pad = scene.add.container(centre, floor);
    const layer = (key: keyof typeof assets, x: number, y: number, depth: number) => {
      if (!scene.textures.exists(key)) return;
      const image = scene.add.image(x, y - lens.deck, key).setOrigin(0).setDepth(depth);
      pad.add(image);
      return image;
    };
    const heavy = i === heavyBay;
    const room = layer(heavy ? 'heavy-room' : 'mesa-room', -640, -100, -6);
    const hoist = heavy ? undefined : layer('mesa-hoist', -180, 212, -5);
    const portal = layer(heavy ? 'heavy-portal' : 'mesa-portal', -620, -100, 1);
    // The bay number stays on the front edge of the original deck.
    pad.add(scene.add.text(0, reference.deck + 43 - lens.deck, 'BAY  0' + (i + 1),
      { fontFamily: '"Chakra Petch", sans-serif', fontSize: '20px', color: '#b3b9b9', fontStyle: '700' })
      .setDepth(-3).setOrigin(.5));
    return { centre, pad, room, hoist, portal, lastShift: NaN };
  });

  let elapsed = 0, half = 0;
  function fit(scale: number) {
    half = Math.min(620, Math.ceil(bayWidth / (2 * scale)));
    for (const bay of bays) {
      bay.pad.setScale(scale);
      bay.portal?.setCrop(620 - half, 0, 2 * half, bay.portal.height);
      bay.lastShift = NaN;
    }
  }
  function update(dt: number) {
    const camera = scene.cameras.main;
    const centre = camera.scrollX + camera.width / (2 * camera.zoom);
    if (!motion.matches) elapsed += dt;
    for (const [i, bay] of bays.entries()) {
      // Look past the near portal when swiping. Only crop the side returns.
      const shift = portrait && !motion.matches
        ? Math.round(18 * Phaser.Math.Clamp((centre - bay.centre) / bayWidth, -1, 1)) : 0;
      if (bay.room && bay.lastShift !== shift) {
        bay.lastShift = shift;
        bay.room.x = shift - 640;
        bay.room.setCrop(640 - shift - half, 0, half * 2, bay.room.height);
      }
      if (bay.hoist) {
        const travel = motion.matches ? 0 : Phaser.Math.Clamp(1.3 * Math.cos(elapsed * .28 + i * 2), -1, 1);
        bay.hoist.x = -180 + shift + 32 * travel;
      }
    }
  }
  return { pads: bays.map(b => b.pad), fit, update };
}
