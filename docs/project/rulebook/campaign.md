# 7 · Campaign and the Bay

[Field manual](README.md) · [Next · Missions and practice](missions.md) · [Progression decisions](../history/campaign.md)

## What comes home

A fresh campaign starts with Kestrel, no banked salvage and a clean training record. Local saves hold the roster, armor by section, fittings, research and mission progress. The game can also store an interrupted battle. A browser or device with separate storage can show a different campaign.

| Completed activity | Persistent result |
| --- | --- |
| First Contact | The first successful transfer adds Bastion with a long-range launcher, records surviving armor by chassis and credits recovered salvage once. The S3 wreck is already in the haul. A replay preserves repairs. |
| Pinned at the Crossing | Win with Warden alive to bank the haul once and add the damaged Warden. An already owned Warden keeps its armor and loadout. |
| Dead Air | The issued squad starts fresh. The last completed campaign win **or loss** replaces Bay armor by chassis. The best star result stays. A better replay can improve armor. Restart, retreat, demonstration and review checkpoints leave this snapshot alone. |
| Ordinary campaign sortie | Keep the salvage actually collected, including on retreat. Record surviving armor and the result. A win also advances the win count. |
| Simulator and isolated support drills | Experiment with equipment, damage or caches without banking the run as campaign loot. Simulator scores have their own records. |

Issued kits override normal fittings for specific exercises. Many other tutorials borrow the owned chassis's weapons while retaining their own positions and damage. Check the briefing, especially when testing an upgrade. The repair drill currently has a [test discrepancy](../evidence.md).

## Earn stars

Training awards up to three stars. Win for the first. Win and meet the lesson condition for another. Win and meet the damage ratio for another. Either bonus can be earned independently. A loss earns none.

The ratio is damage dealt divided by damage taken. Positive damage dealt with none taken satisfies the ratio condition. The ledger includes squad-triggered fuel damage, damaging jump landings and friendly losses to hazards. For a 3× target, dealing 180 while taking 60 qualifies. Taking 61 falls short even if a rounded display looks close. Salvage and the [lesson requirements](missions.md) are separate measures.

## Pay for research

The Lab spends salvage at the start. Mission requirements count eligible successful completions, including replays. Active projects advance together. Waiting in the garage, a loss, a review checkpoint or a practice range session will not finish one. Completion unlocks a design. Use the Bay to mount it.

| Design | Salvage | Successful missions | Access |
| --- | ---: | ---: | --- |
| Twin drum cannons | 180 | 1 | First Contact recovery. Open Bastion's arm options. |
| Focus laser | 200 | 2 | First Contact recovery. More damage on the first shot at greater heat and reload time. |
| Pulse laser | 80 | 1 | Later designs open after the Crossing or once ordinary campaign missions are under way. |
| Heavy autocannon | 120 | 1 | Later designs |
| Large laser | 150 | 1 | Later designs. Check whether a size-three energy mount is available. |
| Long-range missiles | 180 | 1 | Catalog price. Owning Bastion already grants access. |

Starter gear with no research price generally comes unlocked. Bastion's ordinary and light autocannons specifically require the drum unlock. Warden owning an autocannon does not unlock those arms on Bastion. The experimental PC-14 is outside this research sequence.

**Example.** With 200 salvage, the first choice can leave 20 after starting the drums or zero after starting Focus. Even a completed project changes no weapon until fitted. Compare the actual [mounts, weight, ranges and heat](equipment.md). A swap subtracts the old weight before adding the new one. A destroyed location must be repaired first.

## Repair by section

1. **Rebuild a destroyed section.** Pay its full rated armor in salvage. The new frame arrives at 30% of its maximum armor, rounded to the nearest point.
2. **Plate a surviving section.** Pay one salvage per three missing armor, rounding up **for each part**. The part returns to maximum. The full quote for a destroyed section includes only the plating still needed after rebuild.
3. **Bulk repair advances one stage.** With broken sections, rebuild those first. The next action restores plating. The individual rows and whole-machine quote use the same parts.

For a Warden arm rated at 60, rebuilding costs 60 and installs 18 armor. Plating the remaining 42 costs 14. Total 74. By contrast a surviving arm at one armor needs only 20 salvage. Protecting a nearly lost arm can save far more than its remaining hit points suggest.

Two exceptions keep the opening playable.

- **Opening reserve.** Once First Contact is banked, before either starter project is begun and before the Crossing or regular campaign missions, Kestrel can receive a plating discount to preserve up to 200 salvage for research. Frames are charged first. Bastion and Warden pay ordinary rates.
- **Emergency patch.** If there is an eligible non-rescue mech and every regular chassis is wrecked with an unaffordable torso rebuild, with no affordable rescue recovery either, the patch brings eligible parts up to at least 30%. It leaves the pending rescue alone. Ownership and readiness are separate.

## Simulator score

Each destroyed enemy except dependent radar posts contributes 1,000 points. Victory adds the rounded fraction of squad armor left times 1,000 and a time bonus of `max(0, 1500 − round(10 × end time))`. Two kills, 60% armor and an 80-second win give 3,300 points. Solo configurations can have separate bests. This score is independent of training stars and salvage.

**Code and checks** · [campaign.ts](../../../src/campaign.ts) · [project.ts](../../../src/discovery/project.ts) · [refit.ts](../../../src/discovery/refit.ts) · [tutorials.ts](../../../src/tutorials.ts) · [rangeScore.ts](../../../src/rangeScore.ts) · [opening-research.mjs](../../../tests/opening-research.mjs) · [warden-recovery.mjs](../../../tests/warden-recovery.mjs) · [refit-swap.mjs](../../../tests/refit-swap.mjs) · [dead-air-replay.mjs](../../../tests/dead-air-replay.mjs)
