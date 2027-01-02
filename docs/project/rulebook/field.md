# 6 · Objectives and the environment

[Field manual](README.md) · [Next · Campaign and the Bay](campaign.md) · [City encounter history](../history/missions.md)

## Know the victory condition

Read the mission card and check what is active. Losing every player unit ends the fight in defeat. Some missions also fail on the loss of a particular unit or any member of the escort. The ordinary objective system supports four tasks. Campaign tutorials can replace these with a sequence of encounter conditions.

| Task | What counts |
| --- | --- |
| Destroy | Bring down the specified structures. Hitting a different building does not advance it. |
| Kill | Eliminate the specified group. In the simulator a quiet interval between waves still belongs to the same fight. |
| Hold | Keep at least one living, grounded player unit inside. Time accumulates once per tick, regardless of the number present. A completed standard hold awards 120 salvage. |
| Extract | Bring all surviving grounded participants into the active circle for the required time. The first arrival can bring enemy reinforcements. |

Ordinary extraction activates after all required objectives or the specified count of completed objectives. Optional work can be worth doing before extraction. Without an exit, satisfying all primary objectives ends a standard mission. [The Crossing](missions.md) specifically checks Warden, the rear guard and outstanding threats. It is unsafe to infer victory from a ring changing color.

## Recover salvage

A living, grounded ally within **1.7 tiles** of a pickup needs a clear line to the item. The pickup test uses the line to the gear, independent of the hull clearance needed to reach the other side of a gap. Move near the gear and watch for the amount credited. A cache pays once even if two mechs arrive together.

| Source | Normal value |
| --- | --- |
| Sentry, radar installation or Roost | 10 |
| Tank | 30 |
| Light or medium mech | 40 |
| Heavy mech | 60 |
| Authored cache | The amount assigned to that cache |

On maps that reward intact limbs, add 10 for each surviving arm or leg. A heavy with three limbs intact is worth 90 on such a map. The rule changes the incentive to disarm an enemy. Scenarios can suppress wrecks altogether. A powered-down relay extension yields no bonus. Some tutorials pay the campaign once. See [what comes home](campaign.md).

## Work with the terrain

- **Cover and clearance.** A barrier can shield one chassis and leave another exposed. The same barrier may constrain their routes differently. Compare [movement](command.md) and [incoming fire](fire.md) before crossing.
- **Demolition.** In Garrison use **Target Location** to attack eligible scenery deliberately. A normal ground tap should remain a movement order. A destroyed obstruction can open a lane to both sides. The silhouette fading for the camera has no effect on collision.
- **Fuel.** A destroyed depot produces a 45-damage blast with radius 2.3, capable of setting off other structures. Burning fuel spreads over open ground out to 2.3 tiles. Nearby tiles catch reliably. More distant eligible tiles have a 55% spread roll. Ignition delay is 0.6 seconds per tile of distance. Near fire burns for ten seconds, outer patches for roughly six to nine.
- **Standing in fire.** A grounded unit on either side suffers ten damage per second while the tile burns. Mech damage is directed at a leg. A jumping unit avoids the ground damage while airborne. Check the landing and return path. A fuel blast caused by your squad can count on both sides of the damage ledger.

## Operate a terminal

Select a mech, tap the gold interaction tile and Execute. The pilot must hold position for three simulation seconds. Leaving early interrupts the link. Plan freezes progress. Confirm arrival, then completion, then the change to the actual object. A floor highlight by itself does not mean a door is open.

| Drill | Successful interaction |
| --- | --- |
| Canal garage | Open the shutter. Step away and come back for a second link to close it. |
| GURA 07 salvage garage | Open once. Collect the gear on the short pallet for 30 scrap. The tray retracts while the bay stays open. |
| Gate 07 checkpoint | The left control disarms the wire. The right control opens the doors. They do different jobs. |

**Gate 07, quiet route.** Disarm LT-07 before crossing the beam on foot. Operate the right control to open the lane. A jump across the wire can spare that pilot while leaving it armed for the next one. Fortress walls and reinforced corners block walking, vision and Jump Jets even with the doors open.

**Gate 07, alarm route.** Cross the armed wire on foot. The alarm starts two floor hatches and a tank response. At five seconds the hatches can begin opening if clear. At eight seconds one H1E approaches from each side. A blocked hatch waits. Opening the gate does not recall an alarm already raised.

### Announced reinforcements

Gate 07 and Hold the Gate display the class above a clock on the entry tile. Plan stops the clock. HOLD means the entry is waiting for space. An edge warning recenters the camera without issuing an order. The warning retires on dispatch, lift or cancellation. A surprise can arrive without a timer. A warning conveys a scheduled arrival, never continuing sight of an enemy after it enters.

## Field repair

In the repair sandbox, tap the white cross and Execute. Stop at the center of the plate, clear any force-fire order and give the stationary mech time to align. The crane delivers armor only while welding. A fresh Kestrel starts at 42% armor. The passes supply up to 11, 12 and 12 percentage points of maximum armor, 35 in all. With no further damage, the example finishes at 77%. Repair is shared across damaged, surviving sections. Leaving interrupts service. Returning uses remaining charge. A destroyed mount still needs a rebuild in the Bay.

Try the sentry variant to see whether staying for another weld is worth the exposure. Reset restores the drill's issued unit and resources. The service plate and the salvage pallet do not write these gains into the campaign.

**Code and checks** · [sim.ts](../../../src/sim.ts) · [drill.ts](../../../src/checkpoint/drill.ts) · [drill.ts](../../../src/repair/drill.ts) · [salvage.mjs](../../../tests/salvage.mjs) · [garrison-demolition.mjs](../../../tests/garrison-demolition.mjs) · [terminal.mjs](../../../tests/terminal.mjs) · [checkpoint-response.mjs](../../../tests/checkpoint-response.mjs) · [spawn-beacons.mjs](../../../tests/spawn-beacons.mjs) · [garage.mjs](../../../tests/garage.mjs) · [repair.mjs](../../../tests/repair.mjs)
