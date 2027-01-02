# 4 · Chassis, heat and abilities

[Field manual](README.md) · [Next · Equipment and hostile units](equipment.md)

## Know the squad

| Chassis | Class | Total | Torso | Each arm | Each leg | Speed | Turn (rad/s) | Sink |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Kestrel | Light | 300 | 100 | 45 | 55 | 2.7 | 3.4 | 12 |
| Warden | Medium | 380 | 120 | 60 | 70 | 1.9 | 2.4 | 9 |
| Bastion | Heavy | 550 | 170 | 90 | 100 | 1.35 | 1.7 | 8 |
| Jackal | Light | 235 | 75 | 35 | 45 | 2.6 | 3.2 | 12 |
| Raider | Medium | 350 | 110 | 55 | 65 | 1.8 | 2.3 | 9 |
| Warlord | Heavy | 520 | 160 | 85 | 95 | 1.3 | 1.6 | 8 |

Kestrel, Warden and Bastion are the player chassis. Jackal, Raider and Warlord are enemy walkers. These are base values. Armor is the sum of five sections. Speed is in tiles per simulation second before turns, backpedaling, group pace or damage. The sink rating feeds the cooling calculation below. Training can issue different weapon kits and starting damage.

### Kestrel · Jump Jets

**Range 8 tiles · heat 20 · cooldown 14 seconds.** Aim at a landing pad. A tap beyond range is brought back onto the same bearing. Clear ground keeps the precise aim point. A blocked pad can move to a nearby legal site within range. If no site is available, an invalid cast spends neither heat nor cooldown. Inspect the displayed landing point, especially near the edge of a map.

A leap can cross ordinary obstacles or a gap. Fortress barriers can forbid crossing even when the far side appears in range. Flight lasts `0.6 + 0.08 × distance` seconds. A landing deals 12 damage to each enemy less than 1.4 tiles away. At maximum range, a leap takes 1.24 simulation seconds. Use a landing to escape a firing lane, get a rear angle or finish a weak enemy. Budget heat for the jump itself.

**Auto-evade** is optional. Hold Jump Jets for about 0.44 real seconds to toggle it. The scout looks for a threatening enemy projectile worth at least 15 damage, two to six ticks before impact. It checks both sides for a safe ground path. The burst lasts 0.4 simulation seconds. It cannot dodge an instantaneous beam after release.

The burst shares the jump's heat and cooldown. It will not spend the jets if the heat would reach shutdown, a manual ability is already queued, or an eligible ballistic shot is already screened. A wall, fire or another unit can deny the dodge. A **Near Miss** rewards real movement away from a shot that threatened the original position. Scatter or a shot hitting terrain alone does not earn it.

### Warden · Smoke

**Range 8 tiles · radius 2.3 · duration 12 seconds · cooldown 24 seconds.** Place the screen across a firing lane or on Warden. The latter can cover the current position immediately while preserving a route already plotted. A distant cast can follow a movement order.

Use smoke to interrupt targeting, cross a watched space or change how a searching enemy approaches. It obscures sight lines and can interrupt a charge. It does not erase an already launched shell. Check who can still see around the edge. The simulation tests where a ray enters the cloud and where the observer stands. Do not assume both sides of every smoke boundary behave symmetrically.

### Bastion · Overcharge

**Duration 8 seconds · cooldown 26 seconds.** Reload progress doubles and heat added per firing cycle is halved. Trigger it where the guns can bear. It cannot create a firing lane, repair an arm or remove the minimum range of the launcher. A vent or forced thermal shutdown ends the boost.

## Manage heat

| Heat | Consequence |
| --- | --- |
| Below 50 | A previous hot warning clears. |
| 70 to below 120 | Warning region. The vent is available when the valve and chassis are ready. |
| 100 | The gauge is full. Twenty points of overfill separate it from forced shutdown. |
| 120 or more | Forced thermal shutdown. Normal movement and firing stop. |

A weapon adds heat when it fires. A multi-rocket rack pays its listed heat for the salvo. Rest an individual weapon to save heat without silencing every gun. Hold Fire prevents new shots. Waiting uses ordinary passive cooling.

A healthy torso yields the full sink rating. With torso fraction `f`, cooling capacity is `sink × (0.4 + 0.6 × f)`. Normal passive cooling applies a further factor of 0.85. A half-armored torso therefore keeps 70% of its rated capacity. The warning below half torso armor calls attention to degradation that has already begun.

| Recovery | Healthy torso | Half torso | Result |
| --- | --- | --- | --- |
| Voluntary vent | 3 s | About 4.29 s | Zero heat. Valve recharge starts at activation and lasts 25 seconds. |
| Forced shutdown | 5 s | About 7.14 s | Zero heat. The unit loses the longer interval. |

Recovery time scales inversely with the remaining cooling share. A vent requires a live active player mech on the ground, outside a slide, overload or existing shutdown. It interrupts a charge. Thermal recovery and the [PC-14's electrical overload](equipment.md) are distinct.

**Try it.** Compare an identical sustained exchange with two working lasers, then with one rested. Watch heat, time unable to act and the exposure of the torso. A lower instant damage rate can buy the movement window that keeps both arms intact.

**Code and checks** · [sim.ts](../../../src/sim.ts) · [evade.ts](../../../src/evade.ts) · [smokeAim.ts](../../../src/smokeAim.ts) · [evade.mjs](../../../tests/evade.mjs) · [heat.cjs](../../../tests/heat.cjs) · [dead-air-command.mjs](../../../tests/dead-air-command.mjs)
