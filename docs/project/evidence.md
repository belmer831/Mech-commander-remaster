# How to check the record

[Project memory](README.md) · [Source index](history/archive.md) · [Code and verification](engineering.md) · [Rules](rulebook/README.md)

## Scope of the first historical review

**2027-01-01 · [3a554ee](https://github.com/belmer831/Mech-commander-remaster/commit/3a554eee04e624b756bea10fc277ef85ede26965).** The history review covered the main-branch commit list back to December 12, 2026, 407 entries in all, and the titles, descriptions and states of 236 pull requests. At that point 232 had merged. [#77](https://github.com/belmer831/Mech-commander-remaster/pull/77), [#105](https://github.com/belmer831/Mech-commander-remaster/pull/105), [#187](https://github.com/belmer831/Mech-commander-remaster/pull/187) and [#226](https://github.com/belmer831/Mech-commander-remaster/pull/226) were open. Later work can adopt an idea without merging the original branch. For instance [#194](https://github.com/belmer831/Mech-commander-remaster/pull/194) explicitly replaces the earlier Dead Air layout.

The review also used available design discussions, mission drafts, art reviews, balance studies and playtest reports. Conversation retrieval is selective. There is no complete transcript inventory here. A missing rationale is a gap in the record. Keep an inference labeled as such when the evidence establishes only the change. The public record summarizes design findings and omits personal context, raw conversations and private links.

| Historical material | What it helped recover | Where to check it against the game |
| --- | --- | --- |
| First Contact tutorial beats and revisions | Why the trigger, instructional purpose and visible prompt need separate treatment | [Mission history](history/missions.md) · [firstContactText.json](../../src/firstContactText.json) · [tutorials.ts](../../src/tutorials.ts) |
| Pinned at the Crossing grayboxes 01 and 02 | Coordination as a skill, the reversal of risk and an earlier extraction rule | [Rescue history](history/missions.md) · [#151](https://github.com/belmer831/Mech-commander-remaster/pull/151) · [#176](https://github.com/belmer831/Mech-commander-remaster/pull/176) · [crossing.ts](../../src/crossing.ts) |
| Patrol trials and build 173/175 comparison | Time lost to pivots, the stationary control and the distinction between steering and a dodge bonus | [Movement study](history/command.md) · [#149](https://github.com/belmer831/Mech-commander-remaster/pull/149) · [#155](https://github.com/belmer831/Mech-commander-remaster/pull/155) · [#158](https://github.com/belmer831/Mech-commander-remaster/pull/158) |
| PC-14 concept review, December 28 | Three possible mounts and exploratory values | [Weapon history](history/combat.md) · [#167](https://github.com/belmer831/Mech-commander-remaster/pull/167) · [items.ts](../../src/items.ts) |
| Chassis and key art review, Bastion leg study, garage and crane iterations | Silhouettes, joints, footprint and how to assess a moving model | [Art history](history/presentation.md) · [#84](https://github.com/belmer831/Mech-commander-remaster/pull/84) · [#173](https://github.com/belmer831/Mech-commander-remaster/pull/173) · [#235](https://github.com/belmer831/Mech-commander-remaster/pull/235) |
| Warden redesign and checkpoint playtests | Disputed sight lines, tight space, coaching, H1E choice and requested Plan details | [Rescue](work/warden-evacuation.md) · [Arrivals](work/gate-07.md) |
| Performance review, build 245 | Frame gaps and retained texture estimates on a desktop at portrait size | [Presentation history](history/presentation.md) · [#230](https://github.com/belmer831/Mech-commander-remaster/pull/230) · [#232](https://github.com/belmer831/Mech-commander-remaster/pull/232) |

Old study figures are labeled by build or draft. Only the checks below were rerun for this review. Use a newer revision's source and results before treating any historical measurement as a baseline.

## Repeated simulation checks

The normal reproduction route uses the project's installed dependencies and Node version in the [engineering guide](engineering.md). These review runs used a local Node 24.24.0 TypeScript loader with import adapters for the Vite and Rolldown entry points, test-provided mocks and asset URLs. It used production-mode flags and loaded the actual shipped model binaries for the rig checks. Neither gameplay calculations nor test assertions were edited for the reported runs. This is headless evidence. It cannot establish browser rendering, actual device latency or human comprehension.

### Crossing

Run `N=50 node tests/crossing.mjs` in a POSIX shell. The [driver](../../tests/crossing.mjs) uses seeds 1–50, enables automatic pause except on multiples of three and alternates its delay argument between 0 and 15. The settings vary with seed. This is one composite exercise, unsuitable for isolating the effect of the pause setting.

| Result or phase at loss | First run | Repeat |
| --- | ---: | ---: |
| Extraction | 13 | 13 |
| Kestrel lost · bridge | 19 | 19 |
| Kestrel lost · depot | 8 | 8 |
| Kestrel lost · fight | 7 | 7 |
| Kestrel lost · crossing | 2 | 2 |
| Kestrel lost · pad | 1 | 1 |

The driver passed its assertions both times. The totals agree with [#234](https://github.com/belmer831/Mech-commander-remaster/pull/234). To diagnose a loss, use `LOG=1 N=50 node tests/crossing.mjs` and follow the first dangerous exposure, incoming line, remaining armor and subsequent order. The labels are internal phases. This is neither a human completion estimate nor an evaluation of Warden Evacuation.

### Enemy lock retention

Run `node scripts/threat-balance.mjs 100`. The [experiment](../../scripts/threat-balance.mjs) follows each of five drills for up to 25 simulation seconds. A quick return is a switch back within 1.5 seconds. The count below is **runs containing at least one return**, with 100 runs per case. A higher retention value favors the current target.

| Case | Maneuver · runs with a quick return | Rescue · Kestrel to Bastion changes | Median first such change in rescue |
| --- | ---: | ---: | ---: |
| Pressure cap 8, retention 1 | 24 | 100 / 100 | 1.25 s |
| Pressure cap 8, retention 1.5 | 2 | 100 / 100 | 1.35 s |
| No pressure term, retention 1.5 | 0 | 0 / 100 | No change |

Removing pressure suppressed the desired rescue switch too. Increasing retention in this setup kept it while reducing reversals in the maneuver. This comparison tests the selector. A projectile intercept is a different event. See [#206](https://github.com/belmer831/Mech-commander-remaster/pull/206) and [bastion-combat.mjs](../../tests/bastion-combat.mjs).

## Test discrepancies to revisit

Of 54 distinct module checks attempted here, 50 passed, three stopped on an assertion or incomplete test scene and one lacked a dependency. Treat the following as findings at the reviewed revision. They do not change the rules by themselves.

| Check | Observed result | Follow-up |
| --- | --- | --- |
| [opening-research.mjs](../../tests/opening-research.mjs) | The issued-kit list omits repair. The assertion expected Focus plus Laser and saw two Lasers. [tutorials.ts](../../src/tutorials.ts) explicitly issues the repair squad. [repair.mjs](../../tests/repair.mjs) passed. | Confirm the intended isolation. A separate temporary copy listing repair with the other loaners passed the remaining assertions. |
| [garrison.mjs](../../tests/garrison.mjs) | The mock scene has no events object for the shutdown listener in [missionTextures.ts](../../src/missionTextures.ts). | A separate diagnostic with a scene event emitter reached the end successfully. Verify texture lifetime under the normal renderer as well. |
| [dockyard.mjs](../../tests/dockyard.mjs) | The same missing lifecycle hook stops preload. A diagnostic with an emitter also found a call to `dockShadow`, absent from [dockyard.ts](../../src/ambush/dockyard.ts). | Compare the intended assertion with the shared sunlight implementation in [#230](https://github.com/belmer831/Mech-commander-remaster/pull/230) and the cleanup change in [#232](https://github.com/belmer831/Mech-commander-remaster/pull/232). |
| [dead-air-survey.mjs](../../tests/dead-air-survey.mjs) | This check imports Phaser's actual camera class, unavailable in the local review environment. | Run with installed project dependencies. This result says nothing about whether the camera is correct. |

Diagnostic copies are excluded from the 50 passes. No test, dependency, runtime or build change is part of this documentation work.

<details>
<summary>Passing module checks at this checkpoint</summary>

The following names refer to `tests/<name>.mjs`.

- **Command and combat** · `awareness`, `bastion-combat`, `clearance`, `command-rings`, `contact-waves`, `cover-guide`, `cover-overlay`, `enemy-awareness`, `evade`, `fog-of-war`, `ground-guides`, `heavy-scan`, `hold-defaults`, `hold-fire`, `pc14`, `steering`, `unit-status`, `universal-awareness`, `visibility`.
- **Encounters and progression** · `ambush-trial`, `crossing`, `crossing-flyover`, `dead-air-cannon`, `dead-air-command`, `dead-air-defeat`, `dead-air-progression`, `dead-air-replay`, `first-contact-finale`, `refit-swap`, `tutorial-cover`, `tutorial-cues`, `warden-contact`, `warden-radio`, `warden-recovery`.
- **Field and practice** · `checkpoint`, `checkpoint-response`, `demolition`, `fortress`, `garage`, `garrison-demolition`, `radar`, `range`, `repair`, `roost`, `salvage`, `spawn-beacons`, `sunlight`, `switch`, `terminal`, `urban-s3`.

</details>

## Add evidence without rewriting history

When an old study resurfaces, record the question, build or date, environment, intervention, comparison and what the result can actually support. Link the public change or test. If a later choice supersedes it, update the current rule, leave the old value in the dated history and link both. A report that cannot be reproduced may still identify a useful next test.
