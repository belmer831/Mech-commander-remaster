# Bastion H1 07A

The player heavy uses the low ivory mantle, orange 03 cheeks, offset six-cell roof pod and long upper plate from study 07A. The upper plate extends above the knee pin. Dark lower spars, split toes and exposed sliding gold cylinders keep the silhouette open. The player model shares the offscreen renderer and the rigid-mesh build pipeline with Kestrel.

## Build

Run from the repository root with Blender 4.3.2, Python with NumPy and SciPy, and ImageMagick with WebP support. Each build writes the two game files in public/bastion. The editable scene, GLB and source atlas stay in the review directory.

```sh
set -e
src="$PWD/tools/bastion"
output="$(mktemp -d)"
(
  cd "$output"
  blender -b --python-exit-code 1 -P "$src/bastion.py"
  python3 "$src/glb.py"
  convert atlas.png -quality 91 "$src/../../public/bastion/h1-07a.webp"
  python3 "$src/check_walk.py"
  blender -b Bastion-H1-07A.blend --python-exit-code 1 -P "$src/check_pose.py"
)
echo "$output"
npm run build
```

Set VIEWS=1 to render the six studio views. Use SHAPE_ONLY=1 with VIEWS=study,iso for a faster geometry inspection without writing a new runtime mesh. Edit the build scripts for changes intended to ship. A manual Blender edit stays local to the review scene.

## Animation

The Blender timeline has a marker per clip. Its samples are for close inspection at 24 fps. In combat one full gait covers 1.33 tiles at 1.18 heavy scale. Each foot supports the chassis through 60% of a cycle. The ankle follows the ground while the pelvis shifts over the planted foot. Each cylinder follows two moving pins and releases at its lower end during collapse. Traverse follows the simulation independently of the gait. The demo GLB uses the gameplay patrol cadence.

The hardpoints are right cannon, left cannon and torso missiles, in that order. The fire event and each shell carry the firing side. Mounts recoil separately and the detached cheek retains its own gun if equipped. Each missile originates at a transformed port in the tilted bay. A four-shot refit uses the first four positions and an eight-shot refit wraps after six. Removing the missile item removes the bay. Gameplay rules and balance live in the simulation.

## In-game checks

Serve dist on port 4173, then run `node tests/bastion.cjs` and `node tests/kestrel.cjs` with Playwright. Set CHROME to a browser executable if needed. Inspect Bay 03 with empty and filled hardpoints. In the sandbox compare the heavy to its squad at default zoom, tap the upper hull at close zoom, turn through a waypoint and engage a moving target. Check foot contact, recoil, missile origin, arm loss, limp, shutdown and the folded wreck. Verify fallback sprites if WebGL is interrupted.
