# Design principles

[Project memory](README.md) · [Design vision](vision.md) · [Rules of play](rulebook/README.md) · [Decision history](decisions.md)

## Let the player make the tactical decision

Build the encounter around a choice the player can see and act on. A coach can point out a threat, suggest a tactic and notice when it worked. Keep orders in the player's hands during interactive teaching. Reserve automatic squad control for an explicitly chosen demonstration.

- **Introduce, then vary.** Let Kestrel retreat behind Bastion once. In another encounter, let Bastion step into the shot. Later, give the player room to choose a response without repeating the prompt.
- **Follow the battle.** Advance coaching from real selections, movement, fire and consequences. If the objective is already satisfied, recover gracefully. Check early movement, a different mech, a missed cue, a retry and an alternate route.
- **Preserve the difference between cause and effect.** A shot can target Kestrel while damaging Bastion. Drawing fire changes the enemy's choice of target. A rear hit and a surprise attack also have distinct conditions. Teach each with evidence the player can see.

## Give each chassis a job

| Chassis | Tactical opportunity |
| --- | --- |
| Kestrel · light | Scout, jump, evade, slip through a tight route and exploit a rear angle. Leave an escape route. |
| Warden · medium | Use cover and smoke to break a lock or protect a crossing. In a rescue, give the damaged unit a reachable next position. |
| Bastion · heavy | Screen a direct shot, apply pressure with a salvo and hold a lane. Give the hull room to move into position. |

Respect deliberate positioning. A stationary unit can still fire. Treat movement, Hold Fire and an explicit target as separate choices. Keep control of the current mech while interacting with the ground.

## Make the battlefield readable on a phone

Start at **393 × 852 CSS pixels**, portrait, default HUD and normal gameplay camera. Look at the entire screen in motion before inspecting a close-up. Review at a smaller size too when changing touch targets or labels.

- Keep important information near its subject. Use the existing blue selection and target rings, red incoming fire, green cover and gold active guidance. Preserve the hierarchy between rings and finer lines.
- Keep Execute readable during motion. Use Plan for short contextual detail. A marker that shares a tile with a valid command should preserve the ground order. Test touches as well as appearance.
- A warning should give the player a chance to react. Check what the player sees before commitment, at impact and during recovery. A pause must preserve the meaning and timing of the cue.
- Show what the squad could know. A remembered position or announced entry cannot reveal hidden movement. Leave negative space around silhouettes, locks and cover.

## Let consequences survive the transition

Keep the result visible from the moment of impact through the debrief, salvage balance, Bay and next deployment. A broken gun should look broken, explain the missing shot, have a comprehensible bill and work again after the appropriate repair. Let players examine a refit without committing an unrelated purchase. Keep a way to practice without spending campaign resources. [Campaign decisions](history/campaign.md)

## Make feedback specific to the task

A new movement control needs an interaction test. A new silhouette needs footage at normal zoom. A balance change needs matched orders, an unchanged comparison and a reason the metric reflects the intended choice. A playable tutorial needs a fresh player who can describe what to do and why. Preserve surprising negative results when they could change the next design. [Evidence examples](evidence.md)

## Keep prototypes easy to evaluate

Give a new mechanic a reproducible starting state. Use issued equipment and separate progress where appropriate. Keep an experimental mission distinct from the campaign until integration is intended. Review the feature in the live camera, with the surrounding controls present.

For a tactical lesson, measure whether the tactic works and whether an alternative remains playable. A simulation can establish damage, timing and completion. A new player explaining the action or using it unaided gives evidence of understanding.
