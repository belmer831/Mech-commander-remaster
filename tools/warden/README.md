# Warden 03C · P1 Ranger

Medium player chassis for Mech Commander Remaster. The design combines the high cabin and twin aerials from 03, the split drum guards from 01, the sprung legs from 02 and the olive P1 finish.

## Revision 03C

The cockpit grows from 220 to 242 design units across its widest section. Its ivory spine widens with the shell and tapers back to the same round optic. The shoulder centers move from ±158 to ±169 design units. Each drum now has the original 13 units of clearance. Width across the outer hubs is 434. The cockpit, feet, eye, launcher and laser mount retain their 03B shapes.

The laser on the viewer’s right in the front view is the pilot’s left weapon. A chamfered ivory saddle, side fastener and recessed graphite socket are part of L_Weapon_Hardpoint. The laser head and steel stem retract 11 design units along the bore. The amber face moves forward by 14.5 design units in the resting pose compared with 03A. Emitter is centered on the new face, 0.68 game units forward of the laser module origin. Both weapons inherit the horizontal turn from Torso_Yaw. Neither gun has an independent lateral pivot.

## Runtime handoff

The game loads the versioned pair from public/warden. Keep the Warden medium combat configuration and scale 1.0. Stride phase follows cycleTiles in the mesh header, adjusted to the interpolated distance on screen. The baked clips already position the pistons.

Projectile origins are Ballistic_Socket, Emitter and the four dorsal ports in order 1, 3, 0, 2. Port markers ride on the launcher while their caps retract. The reactor effect uses triangle ranges from this exact mesh in src/reactorProfiles.ts. After geometry changes run node tests/reactor-geometry.cjs from the project root and check the wreck triangle count in tests/combat-reactor.cjs.

## Rebuild

Use Python 3 with NumPy, Pillow and SciPy. Run in `tools/warden`. Copy the resulting .bin and .webp together into `public/warden`. Blender is required only for the last command.

```sh
python3 build.py
python3 verify_rig.py
blender --background --factory-startup --python-exit-code 1 --python blender.py
```

The generator uses Y up, +Z forward and +X to the pilot's left. It converts 108 design units to one game model unit. Blender's importer performs the axis conversion. The checks in verify_rig.py cover the sampled clips and quantized runtime data. They do not simulate hydraulic forces.
