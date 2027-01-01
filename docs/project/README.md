# Mech Commander Remaster · Project memory

The player commands a squad on a phone. Plan freezes the fight so the player can read threats and give orders. Execute lets those orders play out together. The design challenge is making the consequences legible at battlefield scale.

## Where to start

| If you need to… | Read |
| --- | --- |
| Design an encounter, control or visual cue | [Design principles](design.md) |
| Find the implementation, launch a mission or choose tests | [Code and verification](engineering.md) |
| Understand an earlier choice or a discarded approach | [Decision history](decisions.md) |
| Continue a specific piece of work | The matching handoff below, then its current code and pull requests |
| Start a new handoff | [Copy the short template](work/template.md) |

## Work to resume

| Area | Scope | Record |
| --- | --- | --- |
| Training 02 | Warden Evacuation playtest, separate from the campaign Crossing | [Rescue and return](work/warden-evacuation.md) |
| Gate 07 | Pause information for announced arrivals, contact markers and vision integration | [Canal checkpoint](work/gate-07.md) |

These are checkpoints for contributors working on those topics. Check [open pull requests](https://github.com/belmer831/Mech-commander-remaster/pulls) before starting another implementation. Work on a branch can have a newer record than main.

## How the record stays useful

The current request defines the goal. The source and a repeatable run establish what the game does on a particular revision. A design direction can be agreed before the game supports it. A proposed experiment can change. A merged change can still await deployment.

Keep enduring guidance here, work-specific facts in one handoff per effort and detailed run output with its test or pull request. A change that affects two active efforts should update or flag the dependency in both. When the work lands, replace temporary status with a link to the result or remove the handoff after preserving the durable decision. Git retains the previous version.

[Contributor instructions](../../AGENTS.md) · [Game and sandbox links](../../README.md)
