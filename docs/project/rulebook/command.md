# 1 · Command and movement

[Field manual](README.md) · [Next · Sight and enemy decisions](contact.md)

## Give an order

1. Select a friendly mech on the field or its squad card. A tap chooses a single unit. Use the squad selection controls or sweep across cards to group units. Check which rings and cards are active.
2. In Plan, tap reachable ground to plot a move. Add waypoints to shape the route. Tap a visible hostile to designate a target, or aim an available ability. Look at the endpoint and firing lanes before committing.
3. Execute advances the whole battle. Pause returns to Plan with work in progress. A scripted flyover, a demonstration or a special drill may take control of the camera or clock.
4. Change the plan when the threat changes. An automatic discovery pause retains queued orders. A new command during movement can replace a route. Confirm the preview after changing one member of a formation.

## Orders have different meanings

| Intention | Use | Expected behavior |
| --- | --- | --- |
| Get through an exposed lane | Move | Travel to the chosen position. Working guns can still engage along the way. |
| Engage as you advance | Attack Move | Follow a route and pause to fight eligible contacts in reach. Check Hold Fire if the mech keeps going. |
| Focus on a specific unit | Direct attack | Seek a firing position if necessary. A launcher with a valid shot may stay behind a wall. A target order can release Hold Fire. |
| Shoot at a location | Target Location or force fire | Aim at a coordinate or eligible structure. Direct guns still need a clear line. This does not grant sight of a hidden unit. |
| Stay where you are | Stop | Clear the route, patrol, queued orders, current designation and pending charge. The mech can still acquire targets if allowed to fire. |
| Approach quietly | Hold Fire | Keep the route, stop firing and cancel a pending release or charge. Open Fire permits automatic engagement again. |
| Save heat on one gun | Rest that weapon | Exclude it from firing. Offlined weapons from destroyed mounts need repair. |
| Keep moving through a lane | Patrol | Close the route back to its start or an earlier waypoint. The chosen loop repeats until interrupted or replaced. |

**Wait and Hold Fire are distinct states.** A unit marked Waiting suspends movement and fire while the rest of the squad can act. It has normal passive cooling. A unit marked Fire held can still follow a route. Plan pauses the entire simulation.

**A held attack is conditional.** Give an explicit attack to a silent mech and it can show FIRE QUEUED. It waits for the designated target and a usable attack. It must not break silence on a convenient substitute while approaching. Reapply Hold Fire to cancel that release. For a group, each mech meets the condition separately.

## Queues and time

Each mech owns its queue. In the same Plan, successive ordinary ground taps can extend a route. A move, jump and attack can form distinct steps. A redrawn path can replace earlier steps. The queue records orders in sequence, never a promise that every step will still be legal when it runs.

The forecast follows the **last timed order across the squad**. For a patrol it previews a circuit, even though the actual patrol can continue. Use the playhead to compare arrivals, fire windows and changes of target. Rewinding the preview does not undo a real shot, recover armor or advance a cooldown. New information, changing enemy movement or an interrupted order can change the outcome.

Some commands take effect while the clock is frozen. A Sat Ping can be placed in Plan. Its scan ages only while simulation time runs. Casting smoke over Warden's current position can start it immediately and preserve the route. A ground cast farther along a planned route can wait its turn.

The normal speed selector cycles through 0.5×, 1× and 1.5×. Scenario-specific playback can differ. Use the displayed rate and the [simulation clock](README.md#units-and-interpretation) when measuring a reaction window.

## Where a chassis fits

| Passage between obstacles | Light mech or light tank | Medium mech | Heavy mech or heavy tank |
| --- | --- | --- | --- |
| One tile, two low barricades | Yes | Yes | No |
| One tile, either side higher, water or map edge | Yes if the floor is open | No | No |
| Two clear tiles with room at the ends | Yes | Yes | Yes |

A single wall beside an otherwise open route is not a narrow passage. Unclassified legacy tanks use light movement clearance. A medium needs **both** sides to be actual height-one obstacles for the exception. A heavy may center over a two-tile opening. This is a walking rule. It does not turn a heavy tank into a tall firing platform.

- If one destination is too narrow for part of a selection, the warning names the blocked units. Others can still move. The rejected units keep their previous orders.
- Group moves spread the squad around the destination and cap the group's base pace at its slowest member. Damage, turning and route length can still separate them. A solo move can release that pace.
- Several mechs sent to the same point need separate spots. An enemy blocking a corridor cannot be shoved out of the way. Reroute, wait, engage or use a legal jump.
- The normal Guard profile holds the assigned position without an automatic low-armor retreat. Saved behaviors, authored orders and hazard avoidance can change the response.

## Facing is part of the order

Legs turn to take a stride. The torso can traverse separately to keep a gun on a target, including through the rear. Tracking a target should not make the feet slide sideways. A reverse stride runs at 80% speed. A real change of direction may require a planted pivot. That pause is a moment when an incoming shell can catch a scout.

**Try it.** Patrol Kestrel past a turret, then compare a wider loop with the same route containing a sharp reversal. Watch the feet during the shell's flight. The shot can miss because the mech moved after launch. There is no universal patrol dodge bonus.

**Code and checks** · [world.ts](../../../src/world.ts) · [sim.ts](../../../src/sim.ts) · [forecast.ts](../../../src/forecast.ts) · [clearance.ts](../../../src/clearance.ts) · [hold-fire.mjs](../../../tests/hold-fire.mjs) · [steering.mjs](../../../tests/steering.mjs) · [clearance.mjs](../../../tests/clearance.mjs)
