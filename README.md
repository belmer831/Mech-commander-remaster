# Mech tactics prototype

Command a mech squad in real time on a portrait battlefield. Pause in Plan to line up orders, then Execute to see how the fight unfolds.

**[Rulebook](docs/project/rulebook/README.md) · [Design vision](docs/project/vision.md) · [Decision history](docs/project/decisions.md) · [Project memory](docs/project/README.md)**

For current work, see the [handoffs](docs/project/work/README.md). Contributors and coding agents can start with [AGENTS.md](AGENTS.md).

- Live build: https://belmer831.github.io/Mech-commander-remaster/ (every push to main rebuilds the gh-pages branch).
- `npm install`, then `npm run dev` and open the printed URL on your phone (same Wi-Fi), or `npm run build`.
- Stack: TypeScript, Phaser 3.90, Vite. Capacitor wrapping for iOS/Android comes later.

## Canal checkpoint

[Play Gate 07](https://belmer831.github.io/Mech-commander-remaster/?training=checkpoint) with Kestrel, Bastion and Warden. Start in Plan. Tap a gold tile and press **Execute**. A stationary pilot links in three simulation seconds. Moving away interrupts the link.

- For a quiet crossing, hold the left tile to disarm the LT-07. Then hold the right tile to slide open the fortress doors. Jumping clear also bypasses the beam, leaving it armed for the next mech.
- For an alarm, walk directly to the right tile. The siren and floor pulses start two S3 hatch timers. The hatches begin to open after five seconds and wait if occupied. One H1E tank rolls in from each side after eight seconds. Opening the gate does not cancel an alarm.
- **Plan** freezes the encounter. **Reset** closes the gate and restores the original squad, defenses and terminals.

Run `node tests/checkpoint.mjs`, `node tests/checkpoint-response.mjs` and `node tests/urban-s3.mjs` to check both routes, floor effects, deployment and firing.

### Spawn beacons

Gate 07 and Hold the Gate show the enemy class above the time remaining on each red entry tile. Off-screen warnings follow the edge of the playable area. Tap an edge warning to center the camera without changing orders. Plan freezes the countdown. An occupied entry reads HOLD until it clears.

For another timed wave, return pending entries from the mission's `beacons` callback. Each entry has a stable ID, a class (`tank`, `mech` or `turret`), tile coordinates and an absolute due time on the simulation clock. Remove it at spawn, at the start of a turret lift or on cancellation. Keep unannounced encounters out of the callback. Run `node tests/spawn-beacons.mjs` to check timing and placement.

## Field repair sandbox

[Try field repair](https://belmer831.github.io/Mech-commander-remaster/?training=repair) or choose **Missions → Sandbox → Field repair**. Tap the white cross and press **Execute**. The loaner Kestrel starts at 42% armor. Three welds restore up to 35% of maximum armor, bringing it to 77% if it takes no further damage. Moving off the plate interrupts the crane. Return to use the remaining charge. Destroyed parts stay offline.

Tap the objective to reset, exit or [try it under sentry fire](https://belmer831.github.io/Mech-commander-remaster/?training=repair&fire=1). Use **Field** and **Detail** to switch camera distance. Run `node tests/repair.mjs` to check repairs, interruptions, sentry fire and the crane's clearance inside the 2×2 pad.

## Salvage garage sandbox

[Play GURA 07](https://belmer831.github.io/Mech-commander-remaster/?training=garage) or choose **Salvage garage** on the Missions tab's Sandbox card. Tap the gold tile and press **Execute**. Hold still for three simulation seconds. Once the shutter lifts, tap the gear on the short loading pallet to collect 30 scrap. The empty tray retracts and the bay stays open. Each reset issues a fresh Kestrel and a single cache. Campaign resources stay unchanged.

Use **Field** to check the garage at deployment zoom. Tap the objective to restart or [try the sentry encounter](https://belmer831.github.io/Mech-commander-remaster/?training=garage&fire=1). Run `node tests/garage.mjs` to check the link, pallet, collection, and reset.

## Canal garage

[Play the terminal drill](https://belmer831.github.io/Mech-commander-remaster/?training=terminal) or open `?training=terminal` locally. Tap the gold tile in front of the screen, then Execute. Hold for three seconds to open the shutter. Leaving early cancels the countdown. Step off and return to close it. The drill uses an issued Kestrel and leaves campaign progress alone.

[Try the same terminal under fire](https://belmer831.github.io/Mech-commander-remaster/?training=terminal&fire=1). Tap the garage objective to restart with or without a sentry. The gold marker stays still until a route is set. Cyan corners confirm arrival. Plan freezes the transfer, and the checkmark appears only when the shutter is activated.

## Gate 07

[Inspect both corners](https://belmer831.github.io/Mech-commander-remaster/?training=fortress&start=corner) on the east wing. The one-tile supports turn the wall north and then east. They block movement, sight and jump jets even after the gate opens. Use **Center** to return to this view. The small quay outside the bend is accessible by jumping across the canal.

[Start on the bridge](https://belmer831.github.io/Mech-commander-remaster/?training=fortress&start=bridge) or [start behind the wall](https://belmer831.github.io/Mech-commander-remaster/?training=fortress). Tap **Cross gate** to slide both doors into the wall. The lights turn green when the bridge opens. **Walk wall** takes Kestrel along the inner face. The wall fades to 25% opacity around Kestrel. Tap **Wall 25%** to see solid armor and **Solid** to restore the fade. **Reset** restores the starting position and closes the gate.

Run the movement and collision checks with `node tests/fortress.mjs`.

## Level sunlight

In the layout editor, open **Visual → Sun**. Choose where the light comes from, adjust its height and apply it. The level stores the setting for both Play modes. Existing layouts inherit the default.

For an authored map set `map.sun = { azimuth: 75, elevation: 60 }` before scene creation. Azimuth runs clockwise from map north (−Y) through east (+X). Elevation runs from 15° to 90° above the horizon. A vertical object of height H casts a ground shadow of length H / tan(elevation), away from the sun. Directly overhead, only its contact patch remains. Mission defaults live in `src/levelSun.ts`.

The ground plates omit playable objects’ shadows. When adding a static object, register its footprint and projected roof rise at zoom 1 with `sunlight(scene).add(footprint, rise, sprite)`. Destroying the sprite retires its shadow. Keep moving units’ contact shadows separate. Changing light leaves visibility, collision, targeting and cover rules intact.

Run `node tests/sunlight.mjs` to check projection, caching and removal.

## Layout
- `src/sim.ts`: fixed 20 Hz simulation (units, orders, weapons, projectiles, damage). No Phaser, so it can be snapshotted for suspend/resume.
- `src/path.ts`: A* pathfinding with string pulling.
- `src/map.ts`: seeded test map (town, turrets, tank).
- `src/art.ts`: placeholder art drawn in code (iso prisms, 16 facings). Replace with real pixel art.
- `src/world.ts`: rendering, interpolation, touch gestures (tap, drag path, long-press menu, pinch, pan).
- `src/ui.ts`: HUD (objective, unit card, pause and slow buttons, radial menu, end screen).

## Reviewing mech art at gameplay scale

Use the live battlefield camera for the first review of each model, paint scheme and animation. Start in portrait at 393 × 852 CSS pixels, default UI size and normal play speed. Keep the HUD visible and the full viewport at its displayed size. The camera uses `ZOOM` in `src/world.ts` and scales with the screen. Check a physical phone for timing and frame rate when available.

- Walk across pavement and grass. Check the silhouette against both surfaces, planted feet, lifted feet and the selection ring.
- Turn through a full revolution and aim independently while moving. Watch weapon fire from the front, rear and both sides. Check the barrel kick, recovery, projectile origins and launcher clearance under the health bar.
- Pause in Plan and resume. Confirm the pose holds, then check a hit and damaged movement. Use the hangar or a close-up afterward to diagnose details.

Warden 03C uses `public/warden/03c-p1.bin` and its matching WebP in the hangar and on the battlefield. The clips include piston travel and foot contact. See `tools/warden` for the source and rebuild checks.

### Raider R16C

The revised ready pose keeps about 49 degrees of knee flexion. The crouch and weight transfer are baked into the gait clips. The enemy medium uses `public/raider/r16c.bin` with the shared Jackal paint atlas. Its right arm carries the autocannon. The four missile cells mount to the torso above the left shoulder. The first scripted Raider only has a cannon, so its launcher is hidden. Gate reinforcements use the full loadout.

Run `python3 tools/raider/build.py` to regenerate the runtime rig with NumPy. Pass `--glb Raider-R16C.glb` to export animated glTF as well (SciPy and Pillow). If geometry changes, update the printed fragment ranges in `src/reactorProfiles.ts`. Run `python3 tools/raider/check_walk.py` and `node tests/reactor-geometry.cjs` to check the packed mesh. Serve a production build on port 4173 and run `node tests/raider.cjs` with Playwright for both First Contact encounters.

### Bastion destruction review

Open the game with `?vfx=bastion` to inspect the isolated, replayable
H1-07A destruction lab at the gameplay camera scale. It does not load,
alter or save the campaign. Rotate, play at half speed, pause, replay,
or toggle camera effects. The hostile/friendly choice compares response
messaging and shake; both use the same Bastion mesh.

V5 offers three original destruction choreographies, plus V4 as a reference.
Choose A (chain reaction; four successive mesh fracture events), B (rolling
vortex; roof ejection, sideways curling fire and rolling smoke), or C
(graphic rupture; single high-energy breakup with a sharp pressure ring).
Their actual fracture masks accumulate across phases and reset on replay.
A and B use offset, overlapping cel bursts, C uses a short graphic impact.
The original study cels are imported with pack_reactor_cels.py --studies.

V4 retains the 25 real-mesh armor shards from V3
(tools/vfx/split_bastion.py), with their projected geometry scaled down
after fracture, and adds 24 small painted chips plus 176 tapered sparks.
Instead of realistic pyro, an original 16-cel illustrated flipbook features
graphic flame contours and sculptural stepped shading; it is packed to a
compact transparent atlas by tools/vfx/pack_reactor_cels.py. An inked
directional impact shape, shock rings, and the existing limited camera
pulse reinforce the initial blast. The atlas loads only in this review
scene. Rebuild the fracture ranges if the Bastion runtime mesh changes.
Regular combat still uses its existing death effect; this study is the
approval gate before integration, audio and performance tuning.

Build and serve `dist` on port 4173, then run
`node tests/destruction-lab.cjs` with Playwright (optional `CHROME` path).
