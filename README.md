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
