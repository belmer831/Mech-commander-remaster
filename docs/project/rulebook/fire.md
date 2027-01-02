# 3 · Fire, armor and cover

[Field manual](README.md) · [Next · Chassis, heat and abilities](chassis.md)

## Why a weapon is silent

Check the mount, switch, target, distance, line of fire, facing and clock in that order. A working weapon can be rested by the player. A destroyed mount is offline. A gun showing a valid range can still be reloading, waiting for final aim or prevented from firing by movement through the air, a shutdown, overload or Hold Fire.

The displayed arc is the weapon's traverse on either side of the torso heading. At release the simulation also checks fine aim, within 0.18 radians (about 10°), and the individual arc with a small tolerance. Reload bars and target availability answer different questions.

| Family | How it attacks | Main counterplay |
| --- | --- | --- |
| Energy | Immediate beam after any charge. A standard beam has a 90% aim roll before protection. The PC-14 skips the ordinary miss roll. | Break line before release, present cover or screen the shot. |
| Ballistic | A shell travels toward a chosen impact point. Ordinary shells travel at 15 tiles per second, the H1E at 20. | Move before impact, put a hull across the path or use cover. A stationary shooter may still miss. |
| Missiles | The squad can spot a target for a launcher behind a wall. Rockets launch 0.12 seconds apart and travel at 7 tiles per second. | Get inside the launcher minimum where applicable, move, break contact before launch or use tall cover. |

Missile grouping tightens toward the outer edge of the usable band. In the ordinary spread model, let `t` be the fraction from minimum to maximum range. Spread is `1.2 − 0.48 × t^2.5` before relay assistance. It is a scatter width, never a displayed hit probability. A separate 34% roll can send one rocket in an ordinary salvo on a wider Sidewinder path. A rocket arriving above a wall is different from a flat round crossing a mech.

## Who takes the hit?

1. Establish the intended target or ordered location. A designation can survive while the player is waiting for a legal shot.
2. Determine whether terrain hides the rolled part from the attack direction. A blocked direct hit can strike the obstacle.
3. A qualifying direct shot can intersect another mech on the defending team. For shells the moving hull is checked during flight. The actual recipient takes the damage and any applicable overload.
4. Resolve the hit against that recipient. Direction and surprise may change damage. A dead mount cannot soak repeated hits forever.

### Terrain protection

Use the adjacent side facing the attacker. The dominant horizontal or vertical component picks the side. At an exact corner the higher of the two sides wins. A diagonal object on its own does not protect both edges. Turning a torso changes what counts as the rear. It does not move a wall.

| Adjacent obstruction | Light, tank or turret | Medium mech | Heavy mech |
| --- | --- | --- | --- |
| Height 1 · barricade | Legs and torso · 60% | Legs · 35% | None |
| Height 2 · wall | All · 100% | Legs and torso · 60% | Legs · 35% |
| Height 3 · building | All | All | All |

The percentages are shares of the hit-location roll blocked when protection applies. A protected leg hit is stopped outright. The same obstacle may leave a shot at an arm untouched. This is why the combat log need not show a flat percentage reduction on every hit. A direct shot also needs a clear path. Medium and heavy mechs can use a wall they hug. A separate wall farther along the shot can still block it.

Missiles use a different rule. A height-two or higher obstruction on the incoming side cuts damage by 25%. A low barricade does not earn that reduction.

### Intervening mechs

Both teams can intercept. A living, grounded mech must physically intersect the path. A jumping or rising unit does not screen. The table assumes full alignment, a direct shot that would otherwise reach its intended recipient and no other protection.

| Intervening mech | Light target | Medium target | Heavy target |
| --- | --- | --- | --- |
| Light | 60% | 35% | 17.5% |
| Medium | 80% | 60% | 35% |
| Heavy | 100% | 80% | 60% |

Height is shared with the hit-location roll. Stacking two defenders does not justify adding the percentages. Plan accounts for alignment, terrain and overlapping screens. An intercept can protect the target while costing the squad armor. It does not automatically change the next lock. Missiles bypass this screen.

## Facing and surprise

A mech is hit from behind when the source is **more than 120°** off its torso heading. Tanks use this rear rule on maps with the lock-on flag. The ordinary multiplier is **1.75×**. A qualifying surprise attack uses **2.5× instead**. Do not multiply the two.

For an ambush the shooter must have contact with the target, be behind it, be outside the opposing team's current observation and have cleared five seconds of combat memory. The opening attack must be direct fire. Firing reveals the origin even on a miss. Other barrels can finish the same opening volley on the same target within 0.3 seconds, once per barrel. A reload does not restart the window.

**Example.** A 15-damage laser that lands for full damage delivers 26.25 from the rear or 37.5 on a valid ambush. Kestrel's two lasers can deliver 75 together if both qualify, hit and reach the same victim. A second observer watching the scout can remove surprise while the rear angle remains intact.

## Section damage

| Section | Share of hits | What happens |
| --- | --- | --- |
| Torso | 25% | Less armor reduces cooling. Zero destroys the mech even if the limbs still have armor. |
| Each arm | 20% | At zero the mounted weapon is offline. |
| Each leg | 17.5% | One destroyed leg leaves 67.5% of ground speed. Losing both leaves 35%. |

A limb with four armor takes a ten-damage hit. Four destroy the limb and six spill into the torso. A later hit assigned to the destroyed limb lands on the torso. Scripted teaching protections can impose temporary floors. Vehicles and fixed defenses normally use one health pool.

**Code and checks** · [sim.ts](../../../src/sim.ts) · [combatRules.ts](../../../src/combatRules.ts) · [interceptionPlan.ts](../../../src/interceptionPlan.ts) · [bastion-combat.mjs](../../../tests/bastion-combat.mjs) · [cover-overlay.mjs](../../../tests/cover-overlay.mjs) · [awareness.mjs](../../../tests/awareness.mjs)
