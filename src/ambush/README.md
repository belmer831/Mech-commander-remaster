# Dead Air · Guided ambush

Run `npx vite --config vite.ambush.ts` from the repository root for this standalone view. Use `npx vite build --config vite.ambush.ts` for a static build in `dist/ambush/`. The standalone map and Training 03 share a simulation, patrols, maneuver orders and contact report.

Build the game with `npx vite build --mode review`. Open `?training=dead-air` for the full mission. Append `&beat=ambush` to replay the final engagement. The checkpoint simulates both escorts before handing control back in Plan. These direct review links leave campaign progress alone. In the normal build Dead Air follows Pinned at the Crossing. The existing training exercises retain their save identifiers.

In the game, Start guided uses the issued squad. Take command at the briefing uses the weapons fitted in the Bay. Take command from the in-game menu keeps the current weapons, positions and orders. Enemy sight tiles are visible in Plan only where the squad has live sight of both the enemy and the tile.

The quay and cargo atlas are separate orthographic renders of Dead-Air-Dockyard.blend. The frame anchors are in dockyard.ts. Run `node scripts/warlord-pc14.mjs` to rebuild the Warlord variant from the standard model.

- **Start guided mission** pauses the simulation at each decision. The player taps a command or a marked point on the map. The confirmation button is an alternative for small screens. The squad handles the supporting orders and the second smoke screen on the east road.
- **Watch the plan** follows the same steps automatically with slow motion during the opening volley.
- **Jump to ambush** simulates the patrol fights up to the staging position. Choose the guide, rehearsal or free play.
- **Take command** hands off the current orders and remaining abilities. The lesson stops issuing commands.

The evacuation train is the narrative stake. There is no hidden timer. The guided and automatic runs use the same fixed random seed, loadouts and combat rules. Bastion carries two autocannons and an LRM. The Warlord carries two arm autocannons and a torso PC-14. No armor, artificial intelligence or damage changes are applied during the fight.

The debrief tracks the Warlord encounter from first visual contact. It counts confirmed charge interruptions, Kestrel's actual unseen rear hits and damage, rocket launches over cover, cannon discharges and squad armor loss. The squad's final health also reflects the two earlier patrol fights.

Run `node tests/ambush-trial.mjs` for a full rehearsal, a solo control, fast-forward parity, both guided entry points and a control that withholds Warden's final smoke. The controls use the same simulation as the tutorial.
