# Mech tactics prototype

Mobile-first isometric real-time mech squad tactics. Phase 0 and 1 of the feature plan: one mech, one fight.

- Live build: https://belmer831.github.io/Mech-commander-remaster/ (every push to main rebuilds the gh-pages branch).
- `npm install`, then `npm run dev` and open the printed URL on your phone (same Wi-Fi), or `npm run build`.
- Stack: TypeScript, Phaser 3.90, Vite. Capacitor wrapping for iOS/Android comes later.

## Layout
- `src/sim.ts`: fixed 20 Hz simulation (units, orders, weapons, projectiles, damage). No Phaser, so it can be snapshotted for suspend/resume.
- `src/path.ts`: A* pathfinding with string pulling.
- `src/map.ts`: seeded test map (town, turrets, tank).
- `src/art.ts`: placeholder art drawn in code (iso prisms, 16 facings). Replace with real pixel art.
- `src/world.ts`: rendering, interpolation, touch gestures (tap, drag path, long-press menu, pinch, pan).
- `src/ui.ts`: HUD (objective, unit card, pause and slow buttons, radial menu, end screen).

## Reviewing mech art at gameplay scale

Use the live battlefield camera for the first review of each model, paint scheme and animation. Start in portrait at 393 × 852 CSS pixels, default UI size and normal play speed. Keep the HUD visible and the full viewport at its displayed size. The camera uses `ZOOM` in `src/world.ts` and scales with the screen. Check a physical phone for timing and frame rate when available.

- Walk across pavement and grass. Check the silhouette against both surfaces, planted feet, lifted feet and the selection ring.
- Turn through a full revolution and aim independently while moving. Watch weapon fire from the front, rear and both sides. Check the barrel kick, recovery, projectile origins and launcher clearance under the health bar.
- Pause in Plan and resume. Confirm the pose holds, then check a hit and damaged movement. Use the hangar or a close-up afterward to diagnose details.

Hunter D1 uses `src/hunter.ts` for pose and ground contact and `src/hunterRenderer.ts` for the mesh and outline. The battlefield adjustments leave the source animation clips intact.

### Bastion destruction review

Open the game with `?vfx=bastion` to inspect the isolated, replayable
H1-07A destruction lab at the gameplay camera scale. It does not load,
alter or save the campaign. Rotate, play at half speed, pause, replay,
or toggle camera effects. The hostile/friendly choice compares response
messaging and shake; both use the same Bastion mesh.

The third prototype splits the original fracture mask into
25 smaller shards (tools/vfx/split_bastion.py; oversized textured
projections are cut into compact irregular fragments), maintaining structural
breakup while avoiding oversized flying components. It adds two waves of
132 sparks. A 42-frame advected pyro-tracer simulation
(tools/vfx/bake_reactor.py), rendered as a lit volume, supplies the
rolling fireball and rising smoke instead of a predetermined mushroom
profile. The atlas is loaded only by this review scene. The triangle ranges in `reactorFX.ts` must
be regenerated if the Bastion runtime mesh is rebuilt. Production combat
still uses the prior death effect; this study is an approval gate before
integration, audio and performance tuning.

Build and serve `dist` on port 4173, then run
`node tests/destruction-lab.cjs` with Playwright (optional `CHROME` path).
