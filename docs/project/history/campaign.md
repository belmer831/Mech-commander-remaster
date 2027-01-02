# Why the battle follows you home

[Decision history](../decisions.md) · [Campaign rules](../rulebook/campaign.md) · [Weapon reference](../rulebook/equipment.md) · [Mission history](missions.md)

## Start with a point of comparison

**December 21–27.** Early training graded survival, the skill being practiced and damage efficiency. A score can tell a player something went wrong while saying little about what to do differently. The first damage timeline let the player inspect the attacker, weapon and recipient around a bad exchange. Mission Results then put impacts onto movement paths and let the player narrow the view by mech or weapon. [#41](https://github.com/belmer831/Mech-commander-remaster/pull/41) · [#46](https://github.com/belmer831/Mech-commander-remaster/pull/46) · [#69](https://github.com/belmer831/Mech-commander-remaster/pull/69) · [#118](https://github.com/belmer831/Mech-commander-remaster/pull/118)

One useful reading of the debrief is to find the first costly hit, then follow the path back to the order that exposed that unit. A spike on Kestrel might begin with Bastion walking out of a firing lane several seconds earlier. Keep the ability to inspect individual machines even when simplifying the victory sheet. In a test, include a fuel blast, a jump landing and a killed target. Make sure a hit appears once in the right account.

## A new machine should be acquired through play

**December 27–30.** The initial campaign connected results to the Bay, Lab and Missions. A fresh start then narrowed to one Kestrel. The heavy the player meets rising from the hatch becomes the one in the garage. Rescue is the reason a third berth fills. A debug unlock must remain distinct from earning stars, recovering salvage or completing research. [#121](https://github.com/belmer831/Mech-commander-remaster/pull/121) · [#132](https://github.com/belmer831/Mech-commander-remaster/pull/132) · [#133](https://github.com/belmer831/Mech-commander-remaster/pull/133) · [#151](https://github.com/belmer831/Mech-commander-remaster/pull/151)

The hatch reinforcement exposed two problems. Matching solely by roster index could omit it, and replacing the encounter kit with a stock loadout could silently give the player two guns and a different launcher. Transfer by chassis, bank actual recovery once and preserve the missile-only start. This gives the empty arms a purpose and makes the first research choice visible on the machine. [#139](https://github.com/belmer831/Mech-commander-remaster/pull/139) · [#173](https://github.com/belmer831/Mech-commander-remaster/pull/173)

**Preserve on migration.** A legacy save may have a win without the current banking flags. Preserve its balance, completed upgrades and intentional fittings. The old one-time grant is a migration case. It should never be counted on top of the S3 wreck in a new run. [campaign.ts](../../../src/campaign.ts)

## Why the first haul cannot buy both projects

**December 28–30.** The older economy paid fixed credits and also tracked salvage. Bringing repairs and design work onto one balance made a recovered wreck useful in either place. It also made a badly communicated repair capable of spending the entire first technology choice. The price of plating changed several times. Use the [current per-part rule](../rulebook/campaign.md#repair-by-section). [#141](https://github.com/belmer831/Mech-commander-remaster/pull/141) · [#160](https://github.com/belmer831/Mech-commander-remaster/pull/160) · [#161](https://github.com/belmer831/Mech-commander-remaster/pull/161) · [#177](https://github.com/belmer831/Mech-commander-remaster/pull/177)

The opening offer was tuned to create a real alternative. The drums make Bastion useful inside its launcher minimum. Focus makes the scout's first hit stronger and hotter. The two projects at introduction cost 380 together, ten more than the then-full recovery of 370. This was an intentional shortfall. Do not assume every player recovered 370. Tests should include partial hauls. [#183](https://github.com/belmer831/Mech-commander-remaster/pull/183)

The reserve protects Kestrel's opening plating until the first choice. It is deliberately narrow. Extending it to destroyed frames or every chassis would erase the cost of real losses. An earned unlock and the fitted loadout also need separate checks. Having a stock autocannon on Warden cannot shortcut research on Bastion's mounts. [project.ts](../../../src/discovery/project.ts)

## Give each screen one job

Players needed an answer to three different questions. What can I study? What did I finish? What is actually installed? More buttons on the research screen made it easier to confuse an available project with an equipped weapon. [#124](https://github.com/belmer831/Mech-commander-remaster/pull/124) · [#125](https://github.com/belmer831/Mech-commander-remaster/pull/125) · [#128](https://github.com/belmer831/Mech-commander-remaster/pull/128) · [#177](https://github.com/belmer831/Mech-commander-remaster/pull/177) · [#182](https://github.com/belmer831/Mech-commander-remaster/pull/182)

| Place | Decision | What proves it worked |
| --- | --- | --- |
| Lab | Spend salvage and future mission completions. | The design moves from ready through active to complete. The balance changes once. A shortfall is visible. |
| Bay and Refit | Change a specific working socket within the weight budget. | The outgoing and incoming modules move at that socket. Another slot stays unchanged. Inspection alone leaves the loadout intact. |
| Repair | Choose which broken system to rebuild or which plating to restore. | The damaged pose, part values, disabled mount state, armor percentage and wallet agree. |
| Missions | Commit to a fight or choose a safe place to experiment. | Issued kit, saved loadout, guided replay and simulator are distinguishable. |

The distinction is visible even in rounding. A single missing armor point can cost one salvage. A Bay showing 100% in that state appears to charge for nothing. Reserve 100% for full restoration. Keep the total equal to the sum of the actual rows. [#161](https://github.com/belmer831/Mech-commander-remaster/pull/161) · [#177](https://github.com/belmer831/Mech-commander-remaster/pull/177)

## Bringing Warden home should mean something

The second early rescue study imagined 38/380 armor remaining. At its proposed 1.5 credits per missing point the bill would have been 513 credits. The draft considered a one-time allowance. That calculation describes an earlier economy.

| Stage | Choice | Consequence |
| --- | --- | --- |
| [#75](https://github.com/belmer831/Mech-commander-remaster/pull/75) | Restore missing arms on return. | Reduced the risk of an unusable machine. Also hid part of what had happened in the field. |
| [#151](https://github.com/belmer831/Mech-commander-remaster/pull/151) | Subsidize the rescue bill. | Made the new unit accessible, but the displayed price could differ from the ordinary cost of that damage. |
| [#198](https://github.com/belmer831/Mech-commander-remaster/pull/198) | Pose the model from actual remaining parts. | Exposed bearings, missing weapons and unfinished replacement plating give partial repairs a visible state. |
| [#200](https://github.com/belmer831/Mech-commander-remaster/pull/200) · [#201](https://github.com/belmer831/Mech-commander-remaster/pull/201) | Bring home actual damage, show the full bill, rebuild first and plate separately. | A working replacement and a fully armored one have different costs and appearances. The earlier automatic restoration and rescue discount are superseded. |

**Worked comparison using the early damage pattern and current prices.** Two destroyed arms and a destroyed leg cost 60 + 60 + 70 = 190 to rebuild. Their plating costs 14 + 14 + 17. The torso at 12/120 needs 36, the other leg at 26/70 needs 15. Full cost is **286 salvage**. This example makes the difference between a first-stage quote and a total visible. An actual rescue bill depends on the surviving parts. [warden-recovery.mjs](../../../tests/warden-recovery.mjs) · [campaign.ts](../../../src/campaign.ts)

## Decide what a retry means

First Contact and Crossing grant specific one-time campaign rewards. Repeating them must not mint another mech, pay the haul twice or undo repairs. A qualifying victory can still advance research. Dead Air intentionally answers a different question. The last completed attempt updates damage while the best rating survives. A cleaner replay can replace an expensive result. Watching a demonstration, retreating and reviewing a checkpoint should leave that snapshot intact. [#139](https://github.com/belmer831/Mech-commander-remaster/pull/139) · [#183](https://github.com/belmer831/Mech-commander-remaster/pull/183) · [#207](https://github.com/belmer831/Mech-commander-remaster/pull/207) · [dead-air-replay.mjs](../../../tests/dead-air-replay.mjs)

The always-available simulator lowers the cost of trying a risky tactic. Its records serve comparison within an exercise. A trial build can test experimental weaponry before unlock. The garage and crane drills go further by issuing their own unit and consumables. An apparent improvement to the campaign after reset is a state leak. [#153](https://github.com/belmer831/Mech-commander-remaster/pull/153) · [#167](https://github.com/belmer831/Mech-commander-remaster/pull/167) · [#191](https://github.com/belmer831/Mech-commander-remaster/pull/191) · [#225](https://github.com/belmer831/Mech-commander-remaster/pull/225) · [#235](https://github.com/belmer831/Mech-commander-remaster/pull/235)

**Useful regression sequence.** Start fresh, finish the first mission, repair one part, buy one project and inspect the balance. Complete an eligible mission, fit the unlock, then compare an owned-kit exercise with an issued one. Interrupt, resume and repeat the original win. Check the wallet, roster, star record, both sockets and each part separately. See [known test disagreement](../evidence.md).
