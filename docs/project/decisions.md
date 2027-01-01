# Decision history

[Project memory](README.md) · [Design principles](design.md)

Selected precedents, grouped by player problem. The initial review covers main through [9eaf8ee](https://github.com/belmer831/Mech-commander-remaster/commit/9eaf8ee2f4a192ccce78f5cac69fff02dd346dd4) on 2027-01-01. These entries describe merged work at that revision. Design work awaiting integration belongs in the relevant handoff.

## Who controls the squad?

- **Player-led tutorials.** In Dead Air, the coach observes real inputs. A separate, unscored demonstration can issue orders. Players can replay without coaching. Fewer repeated stops give them room to use the skill. [#207](https://github.com/belmer831/Mech-commander-remaster/pull/207) · [#211](https://github.com/belmer831/Mech-commander-remaster/pull/211)
- **Hold Fire and attack orders.** A deliberate attack queues firing for each held unit until it can attack the designated target. Reapplying Hold Fire cancels the release and preserves movement. This lets a flank stay quiet while the squad positions. [#212](https://github.com/belmer831/Mech-commander-remaster/pull/212)

## What can reach or hit a unit?

- **Interception and threat.** An intervening mech hull can absorb direct beams and shells. Alignment and relative size matter. Missiles travel overhead. The enemy's target choice separately considers recent damage, distance, remaining armor and its current lock. This lets a heavy protect an ally in two different ways. [#206](https://github.com/belmer831/Mech-commander-remaster/pull/206)
- **Ground clearance.** Light units fit a one-tile gap. Medium mechs fit only if both flanks are height-one cover. Heavy units need two tiles. A single adjacent wall does not create a gap. The rule includes enemies and avoids changing line of sight, cover or shooting. Dead Air preserves a light-only eastern flank. [#234](https://github.com/belmer831/Mech-commander-remaster/pull/234)
- **Heat.** The overfill interval gives a last opportunity to react. A completed vent or thermal shutdown clears heat. Keep the gauge, available controls and timing aligned with [OVERHEAT in Sim](../../src/sim.ts) and check [heat scenarios](../../tests/heat.cjs).

## What can the player see?

- **Tactical pause.** Automatic discovery pause tracks first sight of each eligible enemy or authored wave. Simultaneous contacts share a pause. Continue recording sightings when the preference is off so reenabling it does not replay old contacts. Scripted lesson pauses have their own conditions. [Discovery logic](../../src/tacticalPause.ts) · [Wave tests](../../tests/contact-waves.mjs)
- **Combat geometry.** Selection and target rings carry more weight than weapon arcs. Keep the facing tick, continuous green cover and the red incoming line ending at a short cap outside the cover rail. Duplicate arrows and the rear vulnerability overlay were removed to reduce clutter. Rear damage still applies. [#204](https://github.com/belmer831/Mech-commander-remaster/pull/204) · [#205](https://github.com/belmer831/Mech-commander-remaster/pull/205) · [#208](https://github.com/belmer831/Mech-commander-remaster/pull/208)
- **Lost contact.** Freeze the last visible silhouette for three simulation seconds, then use the marker while the report remains valid. Plan can show identity and age. A tap addresses the recorded ground position. The ellipse beneath the silhouette was removed because it overlapped the pose. [#185](https://github.com/belmer831/Mech-commander-remaster/pull/185) · [#233](https://github.com/belmer831/Mech-commander-remaster/pull/233)
- **H1E warning.** The urban heavy tank scans before firing. Keep the fine luminous spotter dark during reload. The normal HUD line follows the lock and visibility rules independently, so a retained target does not imply a shot is imminent. [#219](https://github.com/belmer831/Mech-commander-remaster/pull/219) · [#228](https://github.com/belmer831/Mech-commander-remaster/pull/228) · [#229](https://github.com/belmer831/Mech-commander-remaster/pull/229)
- **Announced arrivals.** On a red entry tile, stack the class icon above the clock. An occupied entry can wait on HOLD. A perimeter warning recenters the camera without issuing an order. Never expose a surprise wave through the warning list. [53241ec](https://github.com/belmer831/Mech-commander-remaster/commit/53241ec83afde2221e21636f7388e3df40a3f8c2)

## What carries back to the Bay?

- **Research and fitting.** Spend salvage and mission time in the Lab. Fit weapons in the Bay. A research choice competes with repair spending. [#177](https://github.com/belmer831/Mech-commander-remaster/pull/177) · [#183](https://github.com/belmer831/Mech-commander-remaster/pull/183)
- **Rescue damage.** Warden returns with actual damage. The two-stage rebuild superseded automatic arm restoration and the rescue subsidy. A destroyed section is rebuilt to partial strength before plating. [#200](https://github.com/belmer831/Mech-commander-remaster/pull/200)
- **Sandbox isolation.** The salvage garage uses an issued unit and a resettable cache. The field repair crane operates inside its 2 × 2 footprint. Service can be interrupted and resumed. Destroyed parts stay offline. Preserve campaign state during both drills. [#225](https://github.com/belmer831/Mech-commander-remaster/pull/225) · [#235](https://github.com/belmer831/Mech-commander-remaster/pull/235)

## Updating a decision

Add the date, scope, reason and evidence. Distinguish a requested direction from a merged behavior. If a later choice replaces this one, link the two and label the old entry superseded. Keep numerical tuning in the code unless the value is essential to the decision.
