# Mech Commander Remaster · Project memory

**[Design vision](vision.md) · [Rulebook](rulebook/README.md) · [Decision history](decisions.md) · [Work to resume](work/README.md)**

Command a small squad on a portrait battlefield. Plan gives you time to read a threat. Execute puts the machines, their orders and the enemy on the same clock. The test of a good encounter is whether you can see a second way to solve it and understand why the first attempt played out as it did.

## Three ways into the project

| If you want to… | Start here | Then try |
| --- | --- | --- |
| Understand the game we are trying to make | [The commander's job](vision.md) | [Principles for design and playtesting](design.md) |
| Settle how something works | [Rules of play](rulebook/README.md) | [Evidence, measurements and known discrepancies](evidence.md) |
| Change something without losing past reasoning | [Decision histories](decisions.md) | [Code and verification](engineering.md) · [Contributor instructions](../../AGENTS.md) |

## Rulebook

| On the battlefield | Across missions |
| --- | --- |
| [1 · Orders, time, patrols and clearance](rulebook/command.md) | [5 · Weapon catalog, fitting and enemy reference](rulebook/equipment.md) |
| [2 · Sight, memory, ambush setup and enemy attention](rulebook/contact.md) | [6 · Objectives, extraction, salvage, terminals and hazards](rulebook/field.md) |
| [3 · Fire, screening, cover and damage](rulebook/fire.md) | [7 · Research, repairs, persistence and scoring](rulebook/campaign.md) |
| [4 · Chassis, heat, abilities and evasion](rulebook/chassis.md) | [8 · Mission conditions, lessons and simulator drills](rulebook/missions.md) |

## Why it works this way

- [Command and movement](history/command.md) follows the turn from automated retreat to Guard, through the pivot experiments and the limits of the planning timeline.
- [Combat](history/combat.md) traces the difference between drawing fire and intercepting it, the heat revisions, surprise and counterplay.
- [Missions](history/missions.md) follows the openings that became First Contact, the two early Warden layouts, the rescue redesign, Dead Air and Gate 07.
- [Campaign](history/campaign.md) explains why the first haul asks for a choice and why a wreck comes home damaged.
- [Presentation](history/presentation.md) connects portrait controls, battlefield signals, model lineages, animation, sound and frame stalls.
- [Source index](history/archive.md) links the founding changes and PRs 1–236. [Open directions](history/open.md) separates ideas still being evaluated from the rules.

## Work to resume

- **[Warden Evacuation](work/warden-evacuation.md)** · Recover a clear first tactical decision in the urban playtest. The production Crossing has its own separate conditions.
- **[Gate 07](work/gate-07.md)** · Verify paused arrival detail, contact cues and vision integration.

Check [current pull requests](https://github.com/belmer831/Mech-commander-remaster/pulls) before beginning. A branch may carry a newer handoff than main. Use the [work index](work/README.md) for current records and the [short template](work/template.md) to start another.

## How this record improves

At the end of a conversation or change, ask **what would the next person need to know to avoid repeating a mistake or undoing a choice?** Capture the smallest useful answer in the section it changes. A design discussion can matter before a line of game code changes.

| What was learned? | Where it belongs |
| --- | --- |
| An enduring player goal or constraint | Vision or principles |
| A confirmed behavior or changed value | The relevant rulebook chapter, with an implementation or test link |
| Why a choice won, what failed or when to reconsider it | The matching decision history, with the date and scope |
| An experiment, unresolved conflict or new playtest observation | An open question or active handoff with a next check |
| A completed run or changed technical procedure | Evidence with revision and limits, or the engineering guide |

Keep an agreed intention separate from implemented behavior. A proposal can be superseded, a merged change can await deployment, and a past observation can be accurate for an older build. When sources disagree, record the disagreement until it can be tested. Update an existing entry before adding another. A routine interaction with no new learning needs no log.

These pages are public project knowledge. They improve when a contributor reads them and saves the relevant change. They do not automatically receive conversations. Keep the decision and its reasons here. Omit transcripts, personal details, private links and credentials.

[Game and sandbox links](../../README.md) · [Review coverage and limitations](evidence.md)
