# 2 · Sight and enemy decisions

[Field manual](README.md) · [Next · Fire, armor and cover](fire.md)

## Four different ways of knowing

| Information | What it authorizes |
| --- | --- |
| Current squad sight | A visible unit can be designated. Each weapon still checks range and its own firing conditions. |
| Last visual contact | Investigate a recorded position. A marker does not track the hidden unit or grant a firing lock. |
| Satellite return | An anonymous position. No class, heading or automatic permission to target a unit. |
| Announced arrival | A mission warning about a future event. It says nothing about the unit's movement after arrival. |

On a fog-enabled map, black ground is unexplored. Gray ground was seen earlier. An observed structure can retain its last observed state. A guided map may show the terrain from the outset. Seeing the map does not grant sight through a building.

### Sight geometry

A standing mech sees the forward half-plane centered on its **torso**, plus a two-tile close sensor in every direction. Terrain and smoke still matter inside that circle. Non-mech observers are not subject to the mech's forward arc.

Ordinary sight extends 10 tiles for a light mech, 8.5 for a medium or heavy mech, and 7 for a normal non-light tank. The light-class check takes precedence over the tank default. The Roost has a special 11-tile detection radius. Relay structures do not spot targets. Mech eyes see over height-two walls. Lower observers are blocked by them. A visible target across a wall can still be out of direct fire.

Squadmates share visual targets. An enemy normally needs its own contact to lock a player. A sound, a radio cue or an impact bearing can direct a search without producing a firing solution.

### When sight breaks

- The last visible pose becomes an amber outline for up to three simulation seconds, followed by a class marker while the sighting remains valid. In Plan, read the name and age. Rechecking an empty position can clear it.
- A tap on that report addresses the recorded ground with the current selection. It cannot follow an unseen unit.
- The **five-second combat memory** used for surprise is separate from the visible outline. A faded outline does not guarantee an ambush.
- A shot can reveal its origin even if it misses. The flash lasts one simulation second. Appropriate observers can see a flash outside their normal forward arc if range and line of sight allow it.

### Satellite Ping and tactical pause

Where enabled, the squad has two pings, with 30 seconds between uses. Aim anywhere on the map. The scan covers a six-tile radius for eight seconds. Each pip can remain for up to 24 seconds from its last update. Seeing the position empty can remove it early. Use the ping to choose a route, then get eyes on the target.

Discovery pause normally defaults on. Eligible ground enemies count on first sight, or once per authored wave. Simultaneous discoveries share a pause. Reacquiring the same unit should not pause again. Contacts are recorded even with the preference off. A lesson can also pause for a separate tactical decision.

## What makes an enemy turn?

**Unaware** is the quiet default. A nearby shot can make an on-duty enemy **Suspicious**. Damage or warning can put it on **Alert**. A real target can be **Engaged**. Loss of contact or a strong indirect attack can send it **Searching**. These are possible transitions, not a sequence every enemy must complete.

The reference timings are a ten-tile hearing radius, three seconds to listen, two seconds for an alert response and up to 20 seconds of search after a clue. Fresh evidence can update the response. A sentry can turn without walking. An assigned patrol or fixed defense may be constrained. The search can outlast the five-second surprise cooldown.

### Drawing fire

For enemies using the common lock selector, eligible contacts closer than maximum range plus three tiles compete. **Lower score wins.** The nearest contact is the fallback if none qualify. Mission behavior, firing eligibility and movement are separate checks.

| Term | Contribution to score |
| --- | --- |
| Distance in tiles | Add 0.5 per tile |
| Remaining armor fraction | Add 3 × current armor / maximum armor |
| Current target | Subtract 1.5 |
| Recent damage from this attacker | Subtract one point per ten weighted damage, capped at eight points |

Each damage contribution fades linearly to zero over six simulation seconds. Use the damage received by the enemy doing the choosing. Damage to another enemy does not buy the same amount of attention here.

**Example.** A current target four tiles away at half armor scores 2.0 before pressure. A full-strength alternative six tiles away scores 6.0. If that other mech just inflicted 50 damage on this enemy, its score becomes 1.0. It can take the lock if both are eligible. As that damage ages and the current-target bonus moves, the next decision changes.

An unseen barrage can provoke a search. The indirect response looks for at least 12 damage from the same attacker within 1.5 seconds and compares competing pressure. The enemy investigates the bearing. It can keep firing at a visible contact while seeking the launcher.

**Try it.** Have Bastion fire without crossing the line to Kestrel. If the lock switches, that is drawing fire. Repeat with Bastion silent and physically across the line. The same lock with a new damage recipient is [interception](fire.md).

**Code and checks** · [sim.ts](../../../src/sim.ts) · [enemyAwareness.ts](../../../src/enemyAwareness.ts) · [recon.ts](../../../src/recon.ts) · [tacticalPause.ts](../../../src/tacticalPause.ts) · [combatRules.ts](../../../src/combatRules.ts) · [awareness.mjs](../../../tests/awareness.mjs) · [contact-waves.mjs](../../../tests/contact-waves.mjs) · [threat-balance.mjs](../../../scripts/threat-balance.mjs)
