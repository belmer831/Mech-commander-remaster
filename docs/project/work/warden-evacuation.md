# Warden Evacuation · Rescue and return

[Project memory](../README.md) · [Combat decisions](../decisions.md) · [Verification guide](../engineering.md)

**2027-01-01 · Playtest direction.** The campaign at [9eaf8ee](https://github.com/belmer831/Mech-commander-remaster/commit/9eaf8ee2f4a192ccce78f5cac69fff02dd346dd4) still uses [Pinned at the Crossing](../../../src/crossing.ts). Warden Evacuation Playtest 01 is a separate prototype. No corresponding revision of that playtest has been verified here. Check for newer work before changing Training 02.

## Agreed experience

The player should learn to change who takes damage, then use that skill to get a vulnerable Warden home. Preserve the urban setting, player-issued orders and a meaningful extraction.

1. **Clear the lower approach and unlock the gate.** Target Kestrel in a narrow lane. Give it room to fall back behind Bastion. In a second encounter, let Bastion move into an incoming line. Give Kestrel a light-only route to a rear angle. Introduce both interception and drawing fire before rescue.
2. **Cross and reach Warden.** The guard on the far side of the bridge is an **H1E heavy tank** with its visible targeting laser. This replaces the light tank in the design. Make breaking contact a readable choice before the shell launches. Let the squad suppress threats and reach a tile adjacent to the damaged Warden to bring it online.
3. **Escort Warden back south.** Reuse the cleared ground under fresh pressure. Give Warden an intermediate safe position. Reward the player for drawing a lock away or taking a direct shot for the escort.

Exact armor, warning times, reinforcement positions and coach wording are tuning questions. Keep them separate from the intended experience.

## Evidence and next step

[The clearance audit](https://github.com/belmer831/Mech-commander-remaster/pull/234) reported 13 extractions and 37 Kestrel deaths in 50 guided Crossing runs, unchanged across the compared revisions. That sample describes the earlier script and mission. It gives no completion rate for the new playtest or human players.

**Resume here.** Locate the current playtest revision and replay the first targeting decision before editing. If the task concerns the campaign baseline, run `N=50 node tests/crossing.mjs` from the repository root in a POSIX shell. The [driver](../../../tests/crossing.mjs) varies automatic pause and delay with seed. It can pass while reporting losses. Capture the win count and first dangerous exposure. Use `LOG=1 N=50 node tests/crossing.mjs` for detail. Record the build and driver used for any comparison.

| Question | Evidence to collect |
| --- | --- |
| Did Bastion intercept? | With the same lock on Kestrel, compare a clear, aligned direct hit with Bastion one tile aside. Inspect the `screened` event and the recipient's armor. |
| Did the enemy switch targets? | Keep Bastion outside the shot path. Compare a salvo with holding fire. Record the actual lock before and after. |
| Can a player react? | Compare breaking sight during the H1E scan with staying exposed. Inspect scan, launch, impact and reload in the phone view. |
| Can the player improvise? | Vary order and timing, try the light-only gap, rescue and return. Confirm valid alternatives leave the mission playable. Check comprehension with a fresh player. |

[Combat checks](../../../tests/bastion-combat.mjs) · [Threat experiment](../../../scripts/threat-balance.mjs) · [Tank checks](../../../tests/heavy-scan.mjs) · [Rescue checks](../../../tests/warden-contact.mjs)
