# Mech tactics prototype

Mobile-first isometric real-time mech squad tactics. Phase 0 and 1 of the feature plan: one mech, one fight.

- Live build: https://belmer831.github.io/Mech-commander-remaster/ (every push to main rebuilds the gh-pages branch).
- `npm install`, then `npm run dev` and open the printed URL on your phone (same Wi-Fi), or `npm run build`.
- Stack: TypeScript, Phaser 3.90, Vite. Capacitor wrapping for iOS/Android comes later.

## Layout
- `src/sim.ts`: fixed 20 Hz simulation (units, orders, weapons, projectiles, damage). No Phaser, so it can be snapshotted for suspend/resume.
- `src/path.ts`: A* pathfinding with string pulling.
- `src/map.ts`: seeded test map (town, turrets, tank).
- `src/art.ts`: placeholder art drawn in code (iso prisms, 16 facings). Replace with real pixel art.
- `src/world.ts`: rendering, interpolation, touch gestures (tap, drag path, long-press menu, pinch, pan).
- `src/ui.ts`: HUD (objective, unit card, pause and slow buttons, radial menu, end screen).

## Training 03 · Dead Air

The squad lands in the south of the switchyard on Hold Fire. Three objectives are active together. A pilot can split the squad, choose either switch first, or hunt the Raider before touching a switch.

| Objective | Action | Consequence |
| --- | --- | --- |
| A · Dispatch | Occupy the west control for four seconds | Power drops, the L6 stops mid-burst and the east shutter opens for movement and fire. |
| B · Freight | Occupy the northeast control for four seconds | The garage reveals two optional stacks. The outer one pays 10 salvage. The inner one pays 20 and lies in the live Lance’s sight. |
| C · Raider | Destroy the patrolling Raider | A direct rear hit from an unseen mech earns the ambush star on victory. Jackal and the L6 can be left standing. |
| Extraction | Bring all survivors back to the south pad for three seconds | The first win credits collected salvage. A damage ratio of 1.5× earns the third star. |

**Teaching sequence.** Scan the yard with Sat ping. The dots follow motion for four seconds. A direct sighting gives the player a target and reveals its sight tiles in Plan. Losing contact leaves a move marker. The 38 × 38 yard has two sheltered perimeter roads and a shorter, exposed crossing. Send Bastion left around the transformer bank and Kestrel right to the loading recess. Stage Warden outside the east shutter. When Bastion cuts the power, Warden can ambush the Raider as it turns away along the near side of the loop. An early push through the middle risks contact before the squad is in position.

**Red force.** The Jackal threatens the north lane and the Raider patrols the central loop. The L6 covers the crossing out to 7.5 tiles. After 1.5 seconds of uninterrupted sight on one target it fires four 15-damage pulses at 0.25-second intervals. Breaking sight or using smoke interrupts the sequence. The first pulse commits the gun to a three-second cooldown after the burst ends.

Run `node tests/dead-air.mjs` for both full routes and isolated timing cases. Use `VITE_TRAINING_ENTRY=dead-air npx vite build --mode review` to launch directly into this briefing for playtesting. A normal build keeps the training progression.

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
