# Kestrel 02

This is the source for the Kestrel mesh, field paint, animation and runtime data. The game ships only the compressed mesh and the WebP atlas. The editable Blender scene and GLB are review outputs.

## Rebuild

Run from the repository root with Blender 4.3.2, Python 3 with NumPy and SciPy, and ImageMagick with WebP support. The two files in public/kestrel will be replaced. Studio renders are optional. Omit VIEWS=1 for a faster build.

```sh
set -e
src="$PWD/tools/kestrel"
output="$(mktemp -d)"
(
  cd "$output"
  VIEWS=1 blender -b --python-exit-code 1 -P "$src/kestrel.py"
  python3 "$src/glb.py"
  python3 "$src/check_walk.py"
  blender -b Kestrel-02.blend --python-exit-code 1 -P "$src/check_pose.py"
  convert atlas.png -quality 91 "$src/../../public/kestrel/k02.webp"
)
echo "$output"
npm run build
```

The Blender script builds the chassis and seeded paint swatches, then runs animate.py. The timeline markers identify each clip. The runtime file stores a rigid hierarchy, a 16-byte vertex layout, 16-bit indices and sampled local transforms. glb.py reads this same file, keeps both muzzle sockets and both jump nozzle sockets, and embeds the full PNG atlas. Make repeatable geometry changes in kestrel.py. A manual Blender edit stays in the edited scene.

## Game finish and lasers

The hangar and battlefield apply the Kite finish in src/kite.ts. The shader reads the original 4 × 4 atlas and masks panels in each joint’s local coordinates. Keep the base atlas unpainted for this pass. The standalone GLB and Blender scene retain the base finish. If the atlas layout changes, update the swatch indices and grain baselines together.

The player Kestrel uses Punch for energy shots. Check each muzzle against its own pressure ring at game zoom, with a cool flash on discharge and hot fragments only on contact. The effects use the presentation clock and leave damage, reload and aim to the simulation.

## Check a new pass

1. Compare front, side, rear and both three-quarter views at the same scale. Compare the study view with concept A before judging the game camera. In front view the ankle centers should span almost the full width of the jump packs. Check for lateral foot drift during stance. Preserve the gap between the knee and hock, the forked toes and the narrow nose. Keep the jump nozzles on the torso and the laser pods under separate shoulder joints.
2. Use the game camera in portrait with the HUD visible. Compare with Hunter on grass and pavement at default zoom. Kestrel uses 0.85 scale. Check a full patrol turn, reverse, planted soles, limb clearance, compression on landing and the shadows under each foot.
3. Fire both arms at different times. Check the muzzle positions as the torso turns. Remove each arm separately and check the other arm and both jets. Check Plan pause, shutdown, damage, hangar and redeploy.
4. Confirm the shared renderer recovers both mechs after WebGL context loss. The original sprites should appear during sustained interruptions. Check timing on physical iOS hardware when available.

## Proportions and animation checks

Keep the compact split feet, broad tread pads and short toes from the open stance study. The mesh uses the ankle pin as its origin. At rest, the thigh and return arm are close to equal lengths. The lower strut leans about 29 degrees forward from vertical. The raised intakes leave open space on either side of the canopy. Check their sloped fronts and tapered rear housings from the study camera.

The pose check opens the saved scene and compares every joint's local transform against the runtime samples at the beginning, middle and end of all 24 clips. Keep stationary joint keys in the Blender timeline so an inactive strip cannot return a joint to the parent origin.

The game drives the walk phase with interpolated distance. One full cycle advances 1.31 tiles. Both feet share the load briefly before the trailing leg lifts. The pelvis rises 0.248 units from compression to mid-stance on each step. The collar adds 0.076 units for 0.324 units of total cockpit travel. Both lasers follow it vertically and stay parallel to the ground throughout the walk. The GLB patrol runs at normal gameplay cadence. The Blender timeline retains the 48 source samples per cycle for slower inspection at 24 fps.

The walk check reconstructs world transforms for both sides, then measures gun pitch, torso travel, relative muzzle height, sole clearance, loop continuity and stance slip. Run it after changing animation, leg geometry, projection or chassis scale.

## Jump and damage

The simulation owns jump range, duration and damage. The game adds the flight arc, exhaust and dust to the local Jump and Land poses. The dotted targeting arc uses the same height curve. The standalone GLB contains the rig motion with a representative flight duration. Preview Jump followed by Land.

Each detached arm plays its own Loss clip from the point of separation, then fades after the bounce. The collapse uses a separate trajectory for each remaining arm. Test both losses during a turn and make sure a destroyed arm stays absent in the wreck. The walk check also tests touchdown continuity, landing foot contact, debris clearance and the wreck silhouette at all headings.
