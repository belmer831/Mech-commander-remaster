# Gate 07 · Announced arrivals in Plan

[Project memory](../README.md) · [Contact and warning decisions](../decisions.md)

**2027-01-01 · Integration check pending.** At [9eaf8ee](https://github.com/belmer831/Mech-commander-remaster/commit/9eaf8ee2f4a192ccce78f5cac69fff02dd346dd4), [the checkpoint](../../../src/checkpoint/drill.ts) supplies announced entries. [The beacon view](../../../src/spawnBeaconView.ts) draws a class icon and countdown. [Lost contacts](../../../src/contactMarkers.ts) already show extra text in Plan. The paused arrival label below is a requested addition. Verify its current status in any newer work.

**Direction.** When paused, name what will appear at the announced tile using the contact label convention. Keep the stacked tile icon and clock. Preserve a quiet Execute view. No inspection mode or deselection should be necessary. Keep a predicted arrival visually distinct from a last sighting. Avoid disclosing information the mission has not announced.

**Separate dependency.** [PR #226](https://github.com/belmer831/Mech-commander-remaster/pull/226) proposed normal squad vision for this sandbox. It was open at this checkpoint. Inspect current status, changes in shared rendering files and the actual behavior before relying on that branch. Its vision work and the pause label can be evaluated separately.

**Related exploration.** A terminal-to-door link and a scheduled arrival answer different questions. The terminal study ruled out a permanent overlay and a new inspect mode. The player has a mech selected and taps a destination tile. A destination preview remains an [open option](../history/open.md). Keep that exploration separate from the requested arrival detail.

## Resume here

Open `?training=checkpoint` on the intended build. Take the alarm route and pause while both hatch and street entries are announced. Capture what is already visible before adding any UI. Compare with a lost contact in Plan on a fog-enabled map.

- In Plan, inspect readability, overlapping labels, frozen countdowns and HOLD on a blocked entry.
- Tap a floor tile and an edge warning separately. The tile should accept a command. The edge should pan without changing the order.
- Resume, move the blocker and check that the relevant warning retires with the lift or dispatch. An off-screen entry must not track a hidden tank after spawn.
- Reset and take the quiet route. Verify silence and unchanged campaign progress. Check Hold the Gate if the shared view changes.

[Placement and timing](../../../tests/spawn-beacons.mjs) · [Alarm response](../../../tests/checkpoint-response.mjs) · [Contact memory](../../../tests/fog-of-war.mjs) · [Discovery](../../../tests/contact-waves.mjs)

The timing checks do not establish legibility. Include a portrait capture and an actual interaction check when reporting that outcome.
