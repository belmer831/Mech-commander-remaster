# Field manual · Rules of play

[Project memory](../README.md) · [Design vision](../vision.md) · [Why these rules exist](../decisions.md)

Start by selecting a mech and looking at the ground it can reach. Plan a move into cover. Check which enemies can see it, where its weapons will bear and who will arrive first. Press Execute. Pause when the situation changes.

This is a reference for players, designers and people testing the game. It describes the [reviewed game revision](https://github.com/belmer831/Mech-commander-remaster/commit/3a554eee04e624b756bea10fc277ef85ede26965). A scenario can issue different equipment, introduce a special objective or restrict a control during teaching. Changes under discussion are collected [separately](../history/open.md).

| Chapter | Find an answer |
| --- | --- |
| [1 · Command and movement](command.md) | What executes next? Can these mechs share a route? Why did a unit turn or stop? |
| [2 · Sight and enemy decisions](contact.md) | Who knows where I am? What makes a target switch? When can I ambush? |
| [3 · Fire, armor and cover](fire.md) | Can a shot connect? What absorbs it? What is the difference between cover and an interception? |
| [4 · Chassis, heat and abilities](chassis.md) | What can each mech do? What happens at full heat? When can Kestrel evade? |
| [5 · Equipment and hostile units](equipment.md) | Weapon values, mounts, ranges, radar, heavy tank warnings, aircraft and defenses. |
| [6 · Objectives and the environment](field.md) | Terrain, fuel, wrecks, gates, alarms, reinforcement tiles, field service and extraction. |
| [7 · Campaign and the Bay](campaign.md) | What earns stars? What carries over? What does a repair cost? How do research and refit work? |
| [8 · Missions and practice](missions.md) | What counts as success in each lesson? Which scenario should I use to test a tactic? |

## Read the field

| What you see | What it means | What to try |
| --- | --- | --- |
| Blue ring and facing tick | Selection or ordered target, with chassis orientation where shown | Check the torso and arcs separately before assuming a gun can fire. |
| Incoming red line or exposed red sector | A threat has a direction | Follow the line to its source. Step behind cover or move an ally across the line. |
| Green rail on the ring | Protection from that side | Move so the barrier lies between the mech and the incoming line. Two rails show stronger partial cover. |
| Class icon over a timer on a red tile | An announced arrival | Reposition before it arrives. A blocked entry can display HOLD. |
| Amber outline or aged contact | An observation made earlier | Move to investigate. Expect the unit to have moved. |
| Gold ground guidance | An active instruction or destination | Check the selected mech and the prompted action before executing. |
| FIRE QUEUED | A direct order can release Hold Fire when the attack is possible | Reapply Hold Fire to cancel the pending release. |
| INTERCEPTED | The intervening mech took the hit | Compare the lock with the recipient's armor. |

## Five distinctions that explain surprising results

1. **Stop and Hold Fire.** Stop clears orders. Hold Fire preserves movement and silences weapons.
2. **Can see and can hit.** A scout may spot a tank the squad's direct guns cannot reach through a wall.
3. **Target and recipient.** The enemy can keep its lock on Kestrel while Bastion takes the shell.
4. **Rear hit and ambush.** Facing gives a rear angle. Surprise also requires the attacker to have broken contact.
5. **Full gauge and shutdown.** The gauge fills at 100. The forced shutdown threshold is 120.

## Units and interpretation

Ranges are ground tiles unless a rule mentions altitude. Durations are simulation seconds unless marked as playback time. The 20 Hz simulation steps by 0.05 seconds. At ordinary 1× playback the base rate is 0.66 simulation seconds per real second. UI holds, authored camera beats and some visual effects use other clocks.

Use the [verification notes](../evidence.md) for scope and limitations. For a disputed result, record the mission, version, orders, headings, timing and what actually happened. A historical rule or prototype should never silently replace current behavior.
