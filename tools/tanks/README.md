# First Contact tanks

Armor 07 uses the mech renderer at native scale for both vehicles. The Light tank (L1A) has one red center stripe and the circular fan. The Heavy tank (H1E) has red fenders, a slatted engine grille, and the auxiliary cannon. First Contact sets the heavy class during setup. Other tank spawns use L1A unless classified as heavy.

## Rebuild

From the project root with Node.js 22+ and ImageMagick 7, run

```sh
node tools/tanks/source/armor.cjs
cp tools/tanks/assets/*.bin tools/tanks/assets/*.webp public/tanks/
```

Only the native mesh and palette pairs ship. The generated GLB and JSON files are for inspection. The meshes use +Y up and +Z forward. A hull turn advances the two belts by opposite amounts, and the top and bottom runs slide by up to half a link pitch. The end sections rotate around their respective axles.

Turret yaw is relative to the hull. Each muzzle is attached to its own recoil node. MainFire and AutoFire are sampled at 60 Hz on the simulation clock. The two small tracers on H1E follow the existing ballistic shot. The simulation still decides the hit, cover and damage once per shell.

## Check

Build with `npm run build` and serve `dist/` locally on port 4173. With Playwright available, run `node tests/tanks.cjs` for the two rigs and fallback sprites. Run `node tests/first-contact-discovery.cjs` for both tutorial entry paths and cover framing.
