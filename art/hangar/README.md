# Mesa Station hangar

The editable source is `mesa-zinc.blend` (Blender 4.3). The garage uses the Zinc finish with a deeper rear bulkhead and dimmer work lights. The braces have equal rise and run. Their vertical and horizontal cuts extend into the uprights and lintels to close both ends.

## Frame and projection

Blender and the game read `src/discovery/bayCamera.json`. The camera faces straight ahead from 1.65 units above deck. At the room's reference plane, 22 units from the camera, each world unit spans 87.75 reference pixels. Use a shifted crop to frame the overhead structure while keeping the camera level. The deck origin is at y = 1000 and the horizon is at y = 855.21.

The shared pullback in `src/discovery/bay.ts` places the mechs, pilots and their shadows about 25.91 units from the camera. Each world unit there spans 74.5 reference pixels. Derive the distance and floor position from that scale so the lens, horizon and architecture stay fixed. Keep the bay numbers anchored to the original deck.

The garage measures the space between the status bar and the dock, including safe areas. The full framing fits the central 780 pixels and rows 90 through 1060. In portrait, `stationFraming` can crop some ceiling to fit a 724 × 860 window. The mechs, pilot and shadows keep one uniform scale. The walls and uprights move together to place the inside edges about 30 px from each edge on a 390 px screen. This inset scales with screen width. On tall phones the centre shortens by up to 41 reference pixels per side. On shorter screens it extends by up to 184 pixels per side. This keeps the mech, pilot and deck in the same positions.

The room and portal use the same three horizontal sections in `src/discovery/station.ts`. Only the middle 320 pixels change width. Keep the angled braces, booth, lights and equipment in the outer sections when changing the art. Preserve the 20-pixel room overscan for parallax.

## Chassis scale

The garage and battlefield use the same `chassisScale` from `src/iso.ts`. The garage applies it to the root of the mech before projection. The pilot, deck, and camera stay fixed. Refit uses a common framing for all three chassis.

Bay 03 faces Bastion 8° off centre for clearance during the torso sweep. The render script derives this room from the same Blender scene. It sets the control booth back 3.6 units, shortens the first two sets of braces while retaining the 45° mitres, and removes the overhead crane and its cables.

## Regenerating the art

From the repository root, run the following with a Cycles build that includes Open Image Denoise.

```sh
blender -b art/hangar/mesa-zinc.blend --python-exit-code 1 -P art/hangar/render.py
blender -b art/hangar/mesa-zinc.blend --python-exit-code 1 -P art/hangar/export_pilot.py
```

The render script writes five WebP textures to `src/assets/hangar`. Set `LAYER` to render a single layer and `SAMPLES` to override the sample count for previews. For a Blender installation without denoising, set `EXTERNAL_DENOISE=1`. This writes PNGs to `art/hangar/out` for external denoising. The shipping assets used this route with Open Image Denoise in sRGB, the original alpha channel, and WebP quality 95.

| Layer | Source | In game |
| --- | --- | --- |
| room | Shell, lights, deck and equipment | Includes 20 px of overscan per side for parallax |
| portal | Collection 10 | Foreground uprights and braces frame the opening |
| hoist | Collection 05 | Moves along the rail behind the mech |
| heavy-room | Modified shell for Bay 03 | Clear overhead space and a recessed control booth |
| heavy-portal | Collection 10 with shorter diagonal braces | Clearance for Bastion’s guns |
| pilot.bin | Collection 08 | Animated 3D pilot in occupied bays |

The pilot exporter packs rigid parts and five joint transforms sampled at 12 Hz. The runtime interpolates a 12-second loop in the same depth buffer as the chassis. If the boots move, update the contact anchors in `src/discovery/bay.ts`. The pilot is excluded from weapon picking and the room render.

## Checking a change

Check a fresh roster in landscape for one pilot beside Kestrel and two empty bays. In portrait with the full roster unlocked, swipe between bays and check the upper braces, boot contact and bay numbers with the HUD visible. At 390 × 844 with 59 px above and 34 px below, expect an opening of about 331 px, with about 30 px of each post visible. At 375 × 667 with 20 px above, expect about 318 px. Check Bastion with its starting launcher and again with both guns fitted through a full five-second idle. Check that both muzzles clear the doorway, the rack clears the lintel, and the pilot remains at the same height as in the other bays. Inspect a weapon, open Refit and return to the bay. With reduced motion enabled the pilot, hoist and parallax should stay still.
