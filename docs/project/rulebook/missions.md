# 8 · Missions and practice

[Field manual](README.md) · [Mission design history](../history/missions.md) · [Launch and review instructions](../engineering.md)

## Campaign opening

### 01 · First Contact

Guide Kestrel through the scrapyard. Discover the S3, exchange fire, inspect the result and collect salvage. Look for Bastion's arrival at the hatch. Use the scout to establish sight while the launcher has room to fire. Learn how to tell whether the wall covers the approach, and use the abilities when prompted.

In the final exchange, watch heat, vent and look for a safe landing behind the Warlord. A rear hit is the lesson bonus. **Destroying the Warlord ends the mission**, even if another weapon lands the last shot during cooling. The crew gathers unclaimed crates including the boss wreck. Gear already picked up is counted only once. This is a specific finale rule.

### 02 · Pinned at the Crossing

Keep everyone alive. The first turret tests coordination. The lesson records Bastion firing while Kestrel has an active, unheld patrol. The successful pairing matters more than a particular number of near misses.

1. Neutralize the opening gun. Clear both bridge guards and bring Kestrel close to the distress position. Warden joins damaged, without weapons or an active ability.
2. Start Kestrel's patrol after rescue. The two eastern tanks arrive. Dropping one brings a Jackal onto the flank. Protect Warden through the breakout.
3. Move the escort between safe stops. Cover the approach from the west and the depot departure. Watch the D7 corridor and allow the pass to clear.
4. The southwest rear guard must actually enter and die. Stop Warden inside the round pad with no remaining path or queued order. A raid in progress or enemy rounds in flight can delay recovery. A drive through the circle is insufficient.

This is the campaign version at the reviewed revision. The [Warden Evacuation prototype](../work/warden-evacuation.md) is a different design. Do not look for its H1E bridge lesson or terminal sequence here.

### 03 · Dead Air

Defeat Jackal, Raider and Warlord at the docks. The intended approach isolates the escorts. Try drawing one with Warden, breaking sight around the warehouse, and sending Kestrel through the light-only flank while the others hold fire. Use Sat Ping to time the final approach. Plan the screen, jump and fire permission together.

**Evade both locks** is scored by the encounter report. It looks for a charge broken with smoke and one broken with the jump. A released shot that misses or strikes cover does not count as an interrupted charge. The Warlord can still be defeated without earning that star.

- **Guided play** uses an observing coach and player-issued orders. Hiding coaching keeps the current fight.
- **Try it on your own** begins at deployment after a guided win. A retry remains uncoached. Guided replay restores the full lesson.
- **Watch demonstration** starts a reference performance from the beginning. It grants no progression. Review checkpoints also keep progress separate.

## Lesson reference

The lesson column is the additional star condition. The ratio star is a separate test on victory. Values here follow the training definitions. Availability in the Missions menu can differ from the set of authored exercises.

| No. | Training | Lesson | Ratio |
| --- | --- | --- | --- |
| 01 | First Contact | Hit the Warlord from behind | 3.5× |
| 02 | Pinned at the Crossing | Patrol while Bastion fires | 2× |
| 03 | Dead Air | Evade both locks | 3× |
| 04 | Swing the guns | Fire at least 70% of available shots with the torso weapon or first fitted arm | 3× |
| 05 | Hold the line | Cover absorbs at least 20% of enemy direct fire | 1.25× |
| 06 | Over the wall | At least 60% of damage dealt from behind the wall, not through the gap | 3× |
| 07 | Hammer and anvil | Deal at least 30% of your damage from behind | 1.75× |
| 08 | Disarm | Knock out at least one enemy weapon before its mech dies | 2× |
| 09 | Slip the patrol | The patrolling lance never wakes | 1.25× |
| 10 | Smoke, jump, overcharge | Cross the gap in smoke, land a jump within 3 tiles of an enemy, and fire 4 shots while overcharged | 3× |
| 11 | Three corners | All three objectives, and at least half the salvage on the map | 2× |

Internal IDs diverge from the displayed order. First Contact is `tut0`, Crossing `tut1`, Dead Air `tutAir` and Swing the guns `tut2`. Use the displayed name when giving directions.

## Practice with a purpose

| Question | Exercise | Change one thing |
| --- | --- | --- |
| Why won't the arm fire? | Gunnery range | Keep range fixed and change the approach angle. Check the individual weapon arc. |
| Can a scout stay alive? | Cover or Flank drill | Compare a stationary exchange with a patrol. Then change the corner angles. |
| What does the radar buy? | Cut the Signal | Leave one sentry linked. Destroy the local post, then the hub. Watch who is standing on the marked tiles. |
| Can I isolate a gun? | Sentry Line | Approach both turrets head on, then try the same pair from one side. |
| Is the squad ready for the next wave? | Armor Column or Last Stand | Keep one route or cooldown in reserve. Check armor at the start of each wave. |
| Can this loadout engage aircraft? | The Roost | Compare Bastion with only the launcher to the twin-autocannon configuration. Distinguish the ground installation from its aircraft. |
| Does a barrier really stop a jump? | [Fortress](../../../README.md#gate-07) | Try a wall end, the doors and the water gap separately. |
| How do I avoid an alarm? | [Checkpoint](../../../README.md#canal-checkpoint) | Disarm on the left or walk directly to the right. A single jump leaves the beam armed. |
| Is there time to service a mech? | [Salvage garage](../../../README.md#salvage-garage-sandbox) and [field repair](../../../README.md#field-repair-sandbox) | Try a quiet run first, then leave early under sentry fire and return. |

**Code and checks** · [tutorials.ts](../../../src/tutorials.ts) · [crossing.ts](../../../src/crossing.ts) · [mission.ts](../../../src/ambush/mission.ts) · [rehearsal.ts](../../../src/ambush/rehearsal.ts) · [range.ts](../../../src/range.ts) · [first-contact-finale.mjs](../../../tests/first-contact-finale.mjs) · [crossing.mjs](../../../tests/crossing.mjs) · [dead-air-command.mjs](../../../tests/dead-air-command.mjs) · [range.mjs](../../../tests/range.mjs)
