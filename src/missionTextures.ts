import type Phaser from 'phaser';

// Phaser textures outlive their scene. Register map-only keys on every use,
// including cache hits. Shared units, the HUD and Bay art stay resident.
const owners = new WeakMap<Phaser.Textures.TextureManager, Map<string, number>>();

export function useMissionTextures(scene: Phaser.Scene, ...keys: string[]) {
  const { textures } = scene;
  let counts = owners.get(textures);
  if (!counts) owners.set(textures, counts = new Map());
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);

  scene.events.once('shutdown', () => {
    // Finish destroying display objects first. A restart runs preload in
    // this same turn, so retries can reclaim the atlas without a new upload.
    queueMicrotask(() => {
      for (const key of keys) {
        const remaining = counts.get(key)! - 1;
        if (remaining) counts.set(key, remaining);
        else {
          counts.delete(key);
          if (textures.exists(key)) textures.remove(key);
        }
      }
    });
  });
}
