import Phaser from 'phaser';

// Mesa Station, rendered through the bay lens. See art/hangar for the source.
const assets = {
  'mesa-room': new URL('../assets/hangar/room.webp', import.meta.url).href,
  'mesa-portal': new URL('../assets/hangar/portal.webp', import.meta.url).href,
  'mesa-hoist': new URL('../assets/hangar/hoist.webp', import.meta.url).href,
  'mesa-pilot': new URL('../assets/hangar/pilot.webp', import.meta.url).href,
};

export function preloadStation(scene: Phaser.Scene) {
  for (const [key, url] of Object.entries(assets)) {
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}

const width = 780, deck = 814.08, margin = 20, numberY = 923;

// Reserve the painted sill and the whole number, including the lower margin.
export function stationApron(bayWidth: number) {
  return (numberY + 18 - deck) * bayWidth / width;
}

export function buildStation(scene: Phaser.Scene, centres: number[], bayWidth: number, floor: number,
                             mechScale: number, portrait: boolean, occupied: boolean[]) {
  const scale = bayWidth / width;
  // The lens renders 87.75 px per unit at the deck. The rig uses 12.5.
  // On wide screens the architecture fills the slot, but the pilot stays
  // in proportion to the rig. Anchor both boots and the shadow together.
  const pilotScale = mechScale * 12.5 / 87.75;
  const pilotOffset = Math.min(212 * scale, 240 * pilotScale);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  for (const key of Object.keys(assets)) {
    if (scene.textures.exists(key)) scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
  }

  const bays = centres.map((centre, i) => {
    const left = centre - bayWidth / 2;
    const layer = (key: keyof typeof assets, x: number, y: number, depth: number) => {
      if (!scene.textures.exists(key)) return;
      return scene.add.image(left + x * scale, floor + (y - deck) * scale, key)
        .setOrigin(0).setScale(scale).setDepth(depth);
    };
    const room = layer('mesa-room', -margin, -160, -6);
    const hoist = layer('mesa-hoist', 206, 4, -5);
    const pilot = occupied[i] && layer('mesa-pilot', 110, 715, 0);
    if (pilot) {
      pilot.setDisplayOrigin(68, 124).setScale(pilotScale);
      pilot.y = floor + (839 - deck) * pilotScale;
      pilot.x = centre - pilotOffset;
    }
    layer('mesa-portal', 0, -160, 1);
    scene.add.text(centre, floor + (numberY - deck) * scale, 'BAY  0' + (i + 1),
      { fontFamily: '"Chakra Petch", sans-serif', fontSize: '20px', color: '#b3b9b9', fontStyle: '700' })
      .setDepth(-3).setOrigin(.5).setScale(scale);
    return { centre, room, hoist, left, lastShift: NaN };
  });

  let elapsed = 0;
  return (dt: number) => {
    const camera = scene.cameras.main;
    const centre = camera.scrollX + camera.width / (2 * camera.zoom);
    if (!motion.matches) elapsed += dt;
    for (const [i, bay] of bays.entries()) {
      // Look past the near portal when swiping. Crop the overscan back to
      // the opening so the adjoining room never bleeds through the jambs.
      const shift = portrait && !motion.matches
        ? Math.round(18 * Phaser.Math.Clamp((centre - bay.centre) / bayWidth, -1, 1)) : 0;
      if (bay.lastShift !== shift) {
        bay.lastShift = shift;
        if (bay.room) {
          bay.room.x = bay.left + (shift - margin) * scale;
          bay.room.setCrop(margin - shift - 1, 0, width + 2, bay.room.height);
        }
      }
      // A short, slow traverse with a dwell at each end of the left rail.
      if (bay.hoist) {
        const travel = motion.matches ? 0 : Phaser.Math.Clamp(1.3 * Math.cos(elapsed * .28 + i * 2), -1, 1);
        bay.hoist.x = bay.left + (206 + shift + 32 * travel) * scale;
      }
    }
  };
}
