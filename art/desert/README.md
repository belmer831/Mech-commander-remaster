# Desert reclamation yard kit

First Contact is the first level using this set. The gameplay map owns collision,
cover, line of sight, and level sequence; this kit is a visual consumer of that data.

## Asset contract

| Family | Footprint | Logical sprite | Vertical rise (world pixels) | Simulation height |
|--|--|--|--|--|
| low | one tile | 64 × 68 | 36 | 1 |
| wall | one tile | 64 × 86 | 54 | 2 |
| single scrap | one tile | 64 × 86 | 54 | 2 |
| burst pipe | two tiles along X | 88 × 94 per half | 54 at the coupling | 2 |
| crashed interceptor | two tiles along Y | 108 × 98 per half | 54 at the fin | 2 |
| fallen wing and debris | ground art | 258 × 158 | flush | 0 |
| workshop | 2 × 2 tiles | 136 × 198 | 106 | 3 |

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

The full rebuild continues through the landmark, depot and ruins passes below.
The Python source generates the editable geometry and materials; no proprietary
DCC file or hand-painted atlas is needed to reproduce the shipped sprites.
For a new zone, reuse the module selection with existing map walls, rocks and
buildings. Ground lanes and apron positions are configurable via the desert map
metadata. The floor bake includes deterministic worn paving, sand, edge detail
and grounded contact shadows; no extra collision cells are added.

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
six 2 × 2 continuations of the desert terrain. Each has an ID, grid position and inward unit
vector in `FIRST_CONTACT_INLETS`. The same coordinates drive the solid island
mask, the windblown sand and the tutorial's corresponding enemy spawns.
The openings have the same material as the adjacent ground. The sand extends
through each mouth and tapers into the yard. Small exposed rock fragments
sit on the flanks. Taller natural spurs require existing cover cells.
Fixed enemies already stationed inside the arena (the first sentry and heavy
tank) are not entry points. The adaptive Warlord reuses the raider, raid and
light-tank inlets, with one additional dedicated southern option. Both waves
of the finale stage on the west-wave inlet, using two diagonal cells.

## Reclamation depot pass

Run after the base kit and landmarks. This pass replaces the walls, barricades, depot, part of the salvage family,
loose parts and lift doors. Use a Blender build with Freestyle for outlines.
The deck, garage door and bracing share the same lighting and paint palette.

```bash
mkdir -p /tmp/yard-kit
blender -b -t 7 --python-exit-code 1 -P art/desert/render_reclamation.py -- /tmp/yard-kit
for name in wall-{0,1,2} low-{0,1,2} workshop scrap-{1,4,5,6} dressing-{0,1,2}; do
  magick "/tmp/yard-kit/$name.png" -define webp:lossless=true "src/assets/desert/$name.webp"
done
magick montage /tmp/yard-kit/hatch-{00,01,02,03,04,05,06,07,08}.png -tile 3x3 -geometry +0+0 -background none -quality 90 src/assets/desert/hatch.webp
npm run build
node scripts/run-first-contact-layout-test.mjs
```

The 136 × 198 depot image is anchored at bottom center. All additional
headroom is above its original 182 px tap area. The roof stays at 106 px.
The depot shadow is clipped to the island and removed with the building.
Permanent cover shadows are drawn into the ground once at map creation.

For another layout, place the desired wall tiers as usual. Adjacent tiles
alternate cap designs through the variant seed. Use scrap style 6 for the
salvaged gear. Each optional `tracks` entry contains four world-space cubic
Bézier control points, starting at a canyon mouth and ending where the prints
fade. Place `scrub` on the shoulders. These are floor art. Keep the mouth of
each inlet and the lift surround clear of loose parts. Give each changed
layout a unique desert key so cached terrain matches the placements.

## Abandoned relay station and western wash

Run these two bakes last for First Contact. They supply the damaged depot,
aged high cover skins, broken pipe and the crashed interceptor.
The depot uses its original footprint, roof crest, tap box and collapse behavior.

```bash
mkdir -p /tmp/ruins
blender -b -t 7 --python-exit-code 1 -P art/desert/render_ruins.py -- /tmp/ruins
blender -b -t 7 --python-exit-code 1 -P art/desert/render_wreck.py -- /tmp/ruins
for name in workshop scrap-{7,8,9,10,11,12} wall-{0,1,2} impact; do
  magick "/tmp/ruins/$name.png" -define webp:lossless=true "src/assets/desert/$name.webp"
done
npm run build
node scripts/run-first-contact-layout-test.mjs
```

| Scrap style | Placement |
| --- | --- |
| 7 | A single 54 px sandstone spur, on a blocked cell beside a pass |
| 8 and 9 | A damaged pipe, with 8 on the left and 9 one cell farther along world X. The two cells share a shadow and keep separate depth and fog states. |
| 10 | One abandoned cargo container at the same height as a bulkhead |
| 11 and 12 | The tail and cockpit of one wreck. Place 12 one cell farther along world Y. Both pieces occupy existing full cover and sort independently. |

The debris layer follows style 11. Its ground anchor is the midpoint of the
two cells, 129 px from the left and 64 px from the top of the image. Leave the
two columns immediately east of the wreck clear for the detached wing. A mech
can cross the wing, and the wreck has no pickup or mission interaction.

Each optional `drifts` entry uses world tiles `[baseX, baseY, tipX, tipY, width]`.
Wind and noise break up the edges. Extra deposits at each entry are automatic
and follow the inlet's inward direction. The terrain texture is built once.
Only change the drift and salvage placements to redress an existing obstacle
layout. Leave the island mask, height data and tutorial anchors intact.
