# Warlord W1

The heavy enemy uses the W1I central cabin and chassis with W1A weapon housings and twin exhausts. Blender uses X starboard, Y forward, Z up. The shared exporter converts the rigid joints to the Y-up battlefield frame.

The autocannon recoils inside its right-arm cradle. The left arm carries the outer shield. The four-round cassette underneath is fixed to the torso, so shedding the shield leaves the missile weapon active. Cell0 through Cell3 are stationary sockets whose visible caps disappear on ejection. Reactor fracture ranges are in triangle units, printed by the generator after quantization.

## Rebuild

Run from the repository root with Blender 4.3, ImageMagick 7 with WebP support, and Python 3 with NumPy. Use an empty work directory to keep intermediate art out of the repository.

```sh
root=$PWD
work=$(mktemp -d)
(
  cd "$work" || exit 1
  blender -b --factory-startup --python-exit-code 1 -P "$root/tools/warlord/build.py" &&
  blender -b Warlord-W1.blend --python-exit-code 1 --python-expr "runtime='w1.bin'; exec(open('$root/tools/rig/check_pose.py').read())" &&
  magick atlas.png -quality 92 -define webp:method=6 w1.webp &&
  cp w1.bin w1.webp "$root/public/warlord/"
)
python3 tools/warlord/check.py
node tests/reactor-geometry.cjs
npm run build
```

The Blender file includes the packed paint atlas and a marked timeline for all 20 clips. Walking covers 1.32 tiles per loop and advances by distance. Each 90-degree pivot alternates support over four steps. When a new export changes triangle offsets, update the Warlord ranges in src/reactorProfiles.ts and verify the wreck.

Run `node tests/warlord.cjs` with Playwright against a production preview at port 4173. Set URL or CHROME to override the preview address or browser executable. It advances the First Contact mission to the Warlord, checks sockets, recoil, gait, detached parts and fog, then verifies the stripped wreck.
