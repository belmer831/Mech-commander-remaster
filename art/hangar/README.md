# Mesa Station hangar

The editable source is `mesa-zinc.blend` (Blender 4.3). The garage uses the Zinc finish with a deeper rear bulkhead and dimmer work lights. The braces have equal rise and run. Their vertical and horizontal cuts extend into the uprights and lintels to close both ends.

The fixed camera matches the 8° lens in `src/discovery/bay.ts`. The mech stands at the world origin. The reference frame is 780 × 941, with the deck origin at (390, 814.08) and 87.75 pixels per world unit. The game supplies the animated 3D chassis and its contact shadows.

## Regenerating the art

From the repository root, run the following with a Cycles build that includes Open Image Denoise.

```sh
blender -b art/hangar/mesa-zinc.blend --python-exit-code 1 -P art/hangar/render.py
```

The script writes four WebP textures to `src/assets/hangar`. Set `LAYER` to render a single layer and `SAMPLES` to override the sample count for previews. For a Blender installation without denoising, set `EXTERNAL_DENOISE=1`. This writes PNGs to `art/hangar/out` for external denoising. The shipping assets used this route with Open Image Denoise in sRGB, the original alpha channel, and WebP quality 95.

| Layer | Source | In game |
| --- | --- | --- |
| room | Shell, lights, deck and equipment | Includes 20 px of overscan per side for parallax |
| portal | Collection 10 | Foreground uprights and braces frame the opening |
| hoist | Collection 05 | Moves along the rail behind the mech |
| pilot | Collection 08 and deck shadow catcher | Appears in occupied bays and scales with the chassis view |

Keep crop origins in sync with `src/discovery/station.ts`. The pilot’s floor anchor is (68, 124) in the cropped image. The pilot and hoist are excluded from the room pass to keep their shadows out of empty bays.

## Checking a change

Check a fresh roster in landscape for one pilot beside Kestrel and two empty bays. In portrait with the full roster unlocked, swipe slowly between bays and check the uprights, boot contact, and bay numbers. Open Refit, inspect a weapon and return to the bay. With reduced motion enabled the hoist and parallax should stay still.
