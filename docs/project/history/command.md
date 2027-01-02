# Giving orders that survive contact

[Decision history](../decisions.md) · [Rules of command](../rulebook/command.md) · [Contact rules](../rulebook/contact.md)

## A command should outlive the pause

**December 17–21 · adopted.** The first phone controls competed for space. A persistent mech sheet, powers, speed and selection all wanted the same thumb and the same strip of battlefield. Folding the panel, keeping feedback close to the control and making common commands available in one row created space for a more consequential feature, commanding two mechs at once. A tap could keep its simple meaning while a hold or sweep built a group. [#1](https://github.com/belmer831/Mech-commander-remaster/pull/1) · [#2](https://github.com/belmer831/Mech-commander-remaster/pull/2) · [#4](https://github.com/belmer831/Mech-commander-remaster/pull/4) · [#5](https://github.com/belmer831/Mech-commander-remaster/pull/5)

Once orders could overlap, stopping time raised a question. If a player pauses halfway to cover, is the next tap a correction, or the next leg of the plan? Discarding the current route made it impossible to stop, inspect a contact and add a shot after arrival. Plan learned to retain existing work, including abilities and unfinished jumps. The price is that a replacement has to be deliberate. Keep the route visible and make Stop an accessible way to clear it. [#7](https://github.com/belmer831/Mech-commander-remaster/pull/7) · [#9](https://github.com/belmer831/Mech-commander-remaster/pull/9) · [#10](https://github.com/belmer831/Mech-commander-remaster/pull/10) · [#13](https://github.com/belmer831/Mech-commander-remaster/pull/13) · [#25](https://github.com/belmer831/Mech-commander-remaster/pull/25)

**Regression to try.** Send two mechs at different speeds. Pause during the jump, inspect the other unit, then append an attack to one. Neither unit should silently inherit the other's queue. Reopen the plan and identify the first action of each without running time.

## Why Guard won over an autonomous rescue

**December 17–28 · earlier defaults superseded.** Behavior profiles grew to cover distance, retreat and memory of known threats. The smarter retreat logic could calculate a path away from several enemies. From the player's perspective, however, the mech walking away might be the one deliberately holding a corner, spotting a launcher target or screening a wounded ally. A locally sensible retreat could undo the squad's plan. [#6](https://github.com/belmer831/Mech-commander-remaster/pull/6) · [#11](https://github.com/belmer831/Mech-commander-remaster/pull/11) · [#12](https://github.com/belmer831/Mech-commander-remaster/pull/12) · [#14](https://github.com/belmer831/Mech-commander-remaster/pull/14) · [#16](https://github.com/belmer831/Mech-commander-remaster/pull/16)

The first correction separated holding ground from tracking a target. The next protected explicit positions in cover. Eventually fresh player mechs began on Guard with automatic fallback disabled. Saved behavior choices survived. Holding position still permits weapons to track and shoot. [#32](https://github.com/belmer831/Mech-commander-remaster/pull/32) · [#45](https://github.com/belmer831/Mech-commander-remaster/pull/45) · [#145](https://github.com/belmer831/Mech-commander-remaster/pull/145)

The principle constrains new automation. Let the player choose what can be delegated, show when the choice is active and preserve an explicit way to take control. Auto-evade is a useful example. It spends the same jets Kestrel may need for an escape. The cost is why it is opt-in. [#154](https://github.com/belmer831/Mech-commander-remaster/pull/154)

## Time belongs to the whole squad

**December 20–29 · adopted, with a corrected boundary.** A line can show a route but cannot say who will arrive first. Ghosts moving on a common clock gave the player a way to ask whether Kestrel could clear a lane before Bastion opened up. Scrubbing and waypoint marks made the moment inspectable. Beginning in Plan gave the same opportunity at deployment. [#37](https://github.com/belmer831/Mech-commander-remaster/pull/37) · [#39](https://github.com/belmer831/Mech-commander-remaster/pull/39) · [#40](https://github.com/belmer831/Mech-commander-remaster/pull/40) · [#42](https://github.com/belmer831/Mech-commander-remaster/pull/42)

A later problem was subtler. Seeing an enemy could stretch the playback to the combat predictor's ten-second horizon. A short move acquired a long tail for reasons invisible to the commander. A perpetual patrol had the opposite problem, no natural end. The forecast now ends at the last timed squad order, counting one patrol circuit. Both the worker and fallback need the same boundary. Actual patrols can continue. [#168](https://github.com/belmer831/Mech-commander-remaster/pull/168) · [#175](https://github.com/belmer831/Mech-commander-remaster/pull/175)

**Check.** Give one short move in sight of an enemy, then repeat out of sight. Add a slower teammate and then a patrol. Distinguish the projected end, the rewind of the planning view and the continuing fight.

## A planted turn has a cost

**December 17–28 · revised twice.** The first goal was to keep guns bearing while moving. One solution let a mech glide sideways with legs facing its enemy. Aligning the feet with travel and allowing an 80% reverse stride gave the two halves of the machine different jobs. The torso could eventually take the shortest way through the rear. [#17](https://github.com/belmer831/Mech-commander-remaster/pull/17) · [#18](https://github.com/belmer831/Mech-commander-remaster/pull/18) · [#32](https://github.com/belmer831/Mech-commander-remaster/pull/32) · [#33](https://github.com/belmer831/Mech-commander-remaster/pull/33) · [#135](https://github.com/belmer831/Mech-commander-remaster/pull/135)

A real reversal exposes the scout while it turns. Tracking a turret while already on a straight path should not create a second, spurious turn. Three changes separated those cases.

| Change | What it solved | What it taught |
| --- | --- | --- |
| [#149](https://github.com/belmer831/Mech-commander-remaster/pull/149) | Choose a nearby stride and eliminate a gratuitous pivot | A moving mech could also skip a tactically important direction change. |
| [#155](https://github.com/belmer831/Mech-commander-remaster/pull/155) | Restore the vulnerable turn | Tracking could again cause a 180° gait change on a continuous route. |
| [#158](https://github.com/belmer831/Mech-commander-remaster/pull/158) | Choose stance from rest, then let the route steer the moving legs | Protect both uninterrupted tracking and the cost of a genuine cutback. |

The archived **build 173 versus 175 patrol comparison** used an open turret duel, 5.5-tile outer radius, jets off and seeds 0–999 per case. Mean damage to Kestrel fell as time lost to pivoting fell. The stationary control was unchanged.

| Path | Mean damage 173 → 175 | Time pivoting 173 → 175 | Turret hit rate 173 → 175 |
| --- | ---: | ---: | ---: |
| Stationary | 58.289 → 58.289 | 0% → 0% | 100% → 100% |
| Triangle | 33.411 → 24.738 | 16.83% → 9.12% | 56.69% → 42.04% |
| Square | 22.932 → 8.127 | 23.84% → 8.07% | 39.07% → 13.85% |

Both square runs resolved 8,384 turret shots across their trials. One produced 3,276 hits, the other 1,161. That makes a useful diagnostic. Before giving a scout a defensive bonus, check where it spends each shot's flight time. The study belongs to those builds and that geometry. A tighter loop or a radar-assisted enemy can change the answer.

## One route can be legal for only part of a squad

**December 23–January 1 · adopted.** Sharing a destination first required assigning separate standing positions. Later it became clear that a hostile unit could be used as a moving door by simply pushing through it. The movement model began reserving physical space and stopping in a sealed corridor. [#59](https://github.com/belmer831/Mech-commander-remaster/pull/59) · [#93](https://github.com/belmer831/Mech-commander-remaster/pull/93)

Chassis-specific clearance made a gap into a level-design tool. A flank can be open to Kestrel while keeping Bastion on the road. Applying this to the common terrain grid would also change sight, cover and projectile tests. Separate walking clearance lets all three systems keep their own meaning. Dead Air's eastern passage was the test case. Check routing, actual steps, mixed selections, enemy movement and resumed saves together. [#234](https://github.com/belmer831/Mech-commander-remaster/pull/234) · [clearance.mjs](../../../tests/clearance.mjs)

## Silence is a positive order

**December 30–31 · adopted.** A quiet flank fails if a mech interprets a movement command as permission to fire. The reverse failure is less obvious. A player deliberately attacks and nothing happens because an earlier Hold Fire still wins. An immediate global release would let every gun engage the wrong contact en route.

A direct attack now carries its own permission. Each held mech waits until it can begin the designated attack. The pending state is visible. Reapplying Hold Fire withdraws that permission while keeping movement. Check two mechs with different ranges and one interrupted target. [#207](https://github.com/belmer831/Mech-commander-remaster/pull/207) · [#212](https://github.com/belmer831/Mech-commander-remaster/pull/212) · [hold-fire.mjs](../../../tests/hold-fire.mjs)
