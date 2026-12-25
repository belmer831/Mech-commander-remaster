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
