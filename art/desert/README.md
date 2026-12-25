# Desert reclamation yard kit

First Contact is the first level using this set. The gameplay map owns collision,
cover, line of sight, and level sequence; this kit is a visual consumer of that data.

## Asset contract

| Family | Footprint | Logical sprite | Vertical rise (world pixels) | Simulation height |
|--|--|--|--|--|
| low | one tile | 64 × 68 | 36 | 1 |
| wall | one tile | 64 × 86 | 54 | 2 |
| scrap | one tile | 64 × 86 | 54 | 2 |
| workshop | 2 × 2 tiles | 136 × 182 | 106 | 3 |

Projection is orthographic, 2:1 ground diamonds (64 × 32). Blender camera elevation
is 30 degrees and azimuth 45 degrees. Actual sprite files are 2x resolution; the
game draws them at 0.5 scale using the existing ground anchors. Render enhancements
must remain within the approved solid height and footprint. Workshop roof details
can project above the solid roof because it is already sight-blocking.

The wall and scrap families provide Kestrel-blocking / Bastion-clearing cover.
Low barriers are distinct in silhouette and retain the original low cover rules.
Noninteractive details belong in the ground material and must not resemble a
movement blocker. Keep the existing full-tile obstruction semantics, even when
bevels and gaps between adjacent modules reveal the ground.

## Rebuild

From repository root, using Blender 4.3+ and ImageMagick:

```sh
mkdir -p /tmp/desert-render src/assets/desert
blender -b -t 8 -P art/desert/render_kit.py -- /tmp/desert-render
for f in /tmp/desert-render/*.png; do
  magick "$f" -define webp:lossless=true "src/assets/desert/$(basename "$f" .png).webp"
done
npm run build
node scripts/run-first-contact-layout-test.mjs
```

The Python source generates the editable geometry and materials; no proprietary
DCC file or hand-painted atlas is needed to reproduce the shipped sprites.
For a new zone, reuse the module selection with existing map walls, rocks and
buildings. Ground lanes and apron positions are configurable via the desert map
metadata. The floor bake includes deterministic worn paving, sand, edge detail
and grounded contact shadows; no extra live objects or collision cells are added.

## Landmark and ground dressing extension

The deployment pad uses a flush 5.2-tile deck. The reinforcement hatch's nine
transparency-aware frames preserve the original 2.3-tile shaft and lift timing.
Three extra scrap geometries use the same 54px crest and one-tile collision as
the existing tier-2 scrap. Loose track links, plates and pipe bundles stay under
7px, are baked into the floor and create no new gameplay objects.

```sh
mkdir -p /tmp/desert-landmarks
blender -b -t 8 -P art/desert/render_landmarks.py -- /tmp/desert-landmarks
for name in deployment scrap-3 scrap-4 scrap-5 dressing-0 dressing-1 dressing-2; do
  magick "/tmp/desert-landmarks/$name.png" -define webp:lossless=true "src/assets/desert/$name.webp"
done
magick montage /tmp/desert-landmarks/hatch-{00,01,02,03,04,05,06,07,08}.png -tile 3x3 -geometry +0+0 -background none -quality 86 src/assets/desert/hatch.webp
```

The hatch atlas contains 384 × 224 pixel frames in row-major order.


## Perimeter / enemy arrival module

A rectangular island is the default for First Contact. Its only extensions are
six 2 × 2 tile entrance aprons. Each has an ID, grid position and inward unit
vector in `FIRST_CONTACT_INLETS`. The same coordinates drive the solid island
mask, the visual threshold and the tutorial's corresponding enemy spawns.
The paired chevrons are painted ground art and introduce no collision or cover.
Fixed enemies already stationed inside the arena (the first sentry and heavy
tank) are not entry points. The adaptive Warlord reuses the raider, raid and
light-tank inlets, with one additional dedicated southern option. Both waves
of the finale stage on the west-wave inlet, using two diagonal cells.
