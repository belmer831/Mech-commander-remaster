# Dead Air · Guided ambush

Run `npx vite --config vite.ambush.ts` from the repository root for this standalone view. Use `npx vite build --config vite.ambush.ts` for a static build in `dist/ambush/`. The standalone map and Training 03 share the simulation, patrols and contact report. The standalone rehearsal retains its original orders.

## Training 03

In the campaign, Dead Air follows Pinned at the Crossing. The mission retains its existing identifier. **Start mission** uses the issued kit, normal squad controls and an observing coach. In Plan, each card reads selections, fire settings, paths and cooldowns. The player supplies all movement, fire orders, ability casts and Execute commands. Combat pauses on contacts, ambush opportunities and PC-14 targets. The red tiles in Plan show enemy sight only on terrain the squad can see.

The guided run uses ten Execute commands after the flyover. Tap the destination once for each route. Warden takes cover on both roads. Smoke draws the Raider past the warehouse before the player plans Kestrel’s jump and the squad’s opening volley together. Once the squad is in position, use the second Sat Ping on the runway as the Warlord turns back. This optional scan runs during Execute. The red diamond tracks the approach until visual contact. Then plan smoke, the flank and permission to fire together. Kestrel can shoot only after clearing the stacks. The next decision is how to escape the second lock.

After a guided win, **Try it on your own** starts at the squad’s deployment in Plan with the same issued weapons and fresh patrols. It skips the briefing, flyover and coaching. Retries stay uncoached. **Guided replay** restores the full tutorial. The last completed campaign attempt, win or loss, replaces the Bay’s armor for each mech. Starting over, retreating, watching the demonstration or opening a review checkpoint leaves that snapshot alone. The best star rating stays on record. Run `node tests/dead-air-replay.mjs` to check these transitions.

Under **Mission controls**, Hide coaching keeps the live squad and orders. Watch demonstration starts the automatic reference run from the beginning without granting campaign progress. Restart with Bay loadout is available with an armed squad.

Build the game with `npx vite build --mode review`. Open `?training=dead-air` to start. Append `&beat=solo` for a fresh uncoached run, `&beat=ambush` for the three positioning orders, `&beat=charge` for the first instant of the Warlord’s lock, or `&beat=smoke` to practice breaking the lock on Warden. Review checkpoints simulate to the handoff, freeze in Plan and leave campaign progress alone.

Run `node tests/dead-air-command.mjs` for the full player sequence, all three review checkpoints, direct smoke targeting and demonstration. Run `node tests/ambush-trial.mjs` for the separate rehearsal controls.

Run `node tests/dead-air-cannon.mjs` to check the Warlord’s mounted PC-14, visible charge, smoke interruption and uninterrupted shot. The weapon uses the same charge, reload and overload rules as Bastion’s PC-14. Plan freezes the charge at the current combat tick.

## Standalone planning study

The quay and cargo atlas are separate orthographic renders of Dead-Air-Soft-Dusk.blend. The 3520 × 2016 plate is centered on (16, 16) at 64 × 32 pixels per tile. The cargo atlas contains the 17 structures and both low cover variants at twice that scale. In art/frames.json, each key is a building footprint (x, y, width, depth) or barrier name. Each entry gives the source rectangle (left, top, width, height) followed by the projected footprint center relative to that crop, in atlas pixels. Run `node tests/dockyard.mjs` to check placement, lighting and taps.

Run `node scripts/warlord-pc14.mjs` to rebuild the Warlord variant from the standard model.

- **Start guided mission** pauses the simulation at each decision. The player taps a command or a marked point on the map. The confirmation button is an alternative for small screens. The squad handles the supporting orders and the second smoke screen on the east road.
- **Watch the plan** follows the same steps automatically with slow motion during the opening volley.
- **Jump to ambush** simulates the patrol fights up to the staging position. Choose the guide, rehearsal or free play.
- **Take command** hands off the current orders and remaining abilities. The lesson stops issuing commands.

The evacuation train is the narrative stake. There is no hidden timer. The guided and automatic runs use the same fixed random seed, loadouts and combat rules. Bastion carries two autocannons and an LRM. The Warlord carries two arm autocannons and a torso PC-14. No armor, artificial intelligence or damage changes are applied during the fight.

The debrief tracks the Warlord encounter from first visual contact. It counts confirmed charge interruptions, Kestrel's actual unseen rear hits and damage, rocket launches over cover, cannon discharges and squad armor loss. The squad's final health also reflects the two earlier patrol fights.

Run `node tests/ambush-trial.mjs` for a full rehearsal, a solo control, fast-forward parity, both guided entry points and a control that withholds Warden's final smoke. The controls use the same simulation as the tutorial.
