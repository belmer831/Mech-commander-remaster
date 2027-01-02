# Code and verification

[Project memory](README.md) · [Game and sandbox links](../../README.md) · [Rulebook](rulebook/README.md) · [Run results and known test issues](evidence.md)

## Run the game

Use Node 22 as in the [Pages workflow](../../.github/workflows/pages.yml). From the repository root, run `npm ci` and `npm run dev`. For a production check, run `npm run build` and then `npm run preview`. The [build script](../../package.json) type-checks and bundles the game. Run relevant tests separately.

For isolated review, `npm run build -- --mode review` followed by `npm run preview` allows direct Crossing and Dead Air starts without unlocking the previous mission. Use an isolated browser profile for progression tests. Check [launch routing](../../src/main.ts) for save and mode conditions.

| Mission | ID and launch suffix | Logic and editable text |
| --- | --- | --- |
| First Contact | `tut0` · `?training=first-contact` | [Tutorials](../../src/tutorials.ts) · [copy](../../src/firstContactText.json) |
| Pinned at the Crossing | `tut1` · `?training=crossing` | [Encounter](../../src/crossing.ts) · [copy](../../src/crossingCopy.ts) · [field](../../src/crossingField.ts) |
| Dead Air | `tutAir` · `?training=dead-air` | [Mission](../../src/ambush/mission.ts) · [coach](../../src/ambush/commandLesson.ts) · [copy](../../src/ambush/airText.json) · [review starts](../../src/ambush/README.md) |

Training numbers and internal IDs differ. `tut2` is Swing the guns. The standalone Dead Air rehearsal uses its own orders. Verify the campaign coach in the campaign path.

## Follow the behavior across layers

| Area | Starting points | What to verify |
| --- | --- | --- |
| Simulation and clock | [Sim](../../src/sim.ts), [World](../../src/world.ts), [forecast](../../src/forecast.ts) | Sim advances in 20 ticks per simulation second. Account for base rate, playback speed and pause. Check real progression against the estimate in Plan. |
| Orders and movement | [Path](../../src/path.ts), [clearance](../../src/clearance.ts), [behavior](../../src/behavior.ts) | Player and enemy routing, preview, movement and restored orders. Navigation clearance uses a separate walking map. |
| Fire and intent | [Rules](../../src/combatRules.ts), [intent](../../src/intent.ts), [screening](../../src/interceptionPlan.ts), [H1E sight](../../src/tankSight.ts) | Compare the predicted target, actual lock, shot path, recipient and armor delta. Check missile bypass and loss of aim. |
| Contact and discovery | [Enemy awareness](../../src/enemyAwareness.ts), [sightings](../../src/recon.ts), [contact display](../../src/contactMarkers.ts), [pause](../../src/tacticalPause.ts) | Shared sight, loss, reacquisition and memory expiry. Keep remembered positions out of live targeting. |
| Phone controls | [Portrait](../../src/portrait.ts), [HUD](../../src/ui.ts), [rings](../../src/commandRing.ts), [cover](../../src/coverGuide.ts) | Selection, ground orders, occlusion and overlap in Plan and Execute. |
| City encounters | [Checkpoint](../../src/checkpoint/drill.ts), [gate](../../src/fortress/gate.ts), [wire](../../src/tripwire/wire.ts), [terminal](../../src/terminal/drill.ts), [beacons](../../src/spawnBeacons.ts) | Quiet and alarm routes, partial progress, occupied spawns, pause and reset. |
| Bay and resources | [Campaign](../../src/campaign.ts), [research](../../src/discovery/project.ts), [refit](../../src/discovery/refit.ts), [recovery](../../src/discovery/wardenRecovery.ts) | Costs, mounted weapons, damage, restarts, saved progress and sandbox isolation. |
| Art and performance | [Review checklist](../../README.md#reviewing-mech-art-at-gameplay-scale), [sun](../../src/levelSun.ts), [textures](../../src/missionTextures.ts) | Gameplay zoom, movement, shot origins, pause, first use, retry and return to Bay. |

## When changing a rule

Check the [manual](rulebook/README.md) alongside the source. The weapon table uses the evaluated item values after heat scaling. Its arcs are half-angles. The chassis table sums the five sections. Lesson numbers follow the sorted training list. Use the effective values and test overrides in the actual scenario. Update the affected example, source link and reason with the change. Keep historical numbers under their original build.

## Choose checks based on the risk

Run individual module checks as `node tests/<name>.mjs`. Examples below are starting points. Add a reproduction for the actual change.

| Change | Useful tests in [tests](../../tests) |
| --- | --- |
| Orders, direct fire and threat | `hold-defaults`, `hold-fire`, `bastion-combat`, `awareness`, `heavy-scan` |
| Positioning, HUD and visibility | `clearance`, `command-rings`, `cover-overlay`, `fog-of-war`, `contact-waves`, `visibility` |
| Campaign tutorials | `first-contact-finale`, `crossing`, `warden-contact`, `dead-air-command`, `dead-air-replay` |
| Gate and support drills | `checkpoint`, `checkpoint-response`, `urban-s3`, `spawn-beacons`, `fortress`, `terminal`, `garage`, `repair` |
| Progression | `opening-research`, `refit-swap`, `warden-recovery`, `dead-air-progression` |

For example, [the tactical pause browser test](../../tests/tactical-pause.cjs) expects a served build, Playwright and a browser. Its default address is `http://127.0.0.1:4173/`. Playwright is an extra prerequisite for that test. Report any missing dependency or timeout separately from an assertion failure.

For changes to shared rules, compare matched scenarios before and after. For example, `node scripts/threat-balance.mjs 100` compares targeting behavior across seeded drills. Keep those results separate from whole-mission completion. Save the revision, input sequence, seed, environment, observed result and unresolved risks. If tests change, explain which expectation changed and why. For a pointer to playable work, open the actual link on a fresh load and check the first interaction.

A push to main triggers a Pages rebuild. Check the workflow against the merge commit, then compare the published `build.json` to the [running bundle label](../../src/updates.ts). [Vite](../../vite.config.ts) derives that label from the run number and attempt. A preview URL can outlive its contents.
