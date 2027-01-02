# Project history · source index

[What changed and why](../decisions.md) · [Design vision](../vision.md) · [Rules now](../rulebook/README.md) · [Evidence and limits](../evidence.md)

This frozen index covers 407 commits reachable from the reviewed main revision and all 236 pull requests found through #236. The tables link every PR and selected direct commits. The dates and states are from the review snapshot. Titles are shortened or lightly edited for navigation. Pull request order differs from landing order. Open and superseded work is evidence of exploration, never proof of current behavior.

Use Find for a unit, mission, mechanic or PR number. For later changes follow [main history](https://github.com/belmer831/Mech-commander-remaster/commits/main/) or [all pull requests](https://github.com/belmer831/Mech-commander-remaster/pulls?q=is%3Apr). Preserve the snapshot. Keep new decisions in their topic histories.

## Foundations · December 12–17, 2026

The earliest changes coupled three problems that still need to be tested together. Could the player read a map on a phone, give three different machines useful orders and keep the consequences after returning home?

| Change | What entered the project |
| --- | --- |
| [e23f4e9](https://github.com/belmer831/Mech-commander-remaster/commit/e23f4e9f3d4731903d1e9157149eec8adb73c89c) · [6c27089](https://github.com/belmer831/Mech-commander-remaster/commit/6c270891dc42a7451346f11c6601304e9ccebd67) | An early city island gave way to the town while fixes survived. A later city setting has its own design history. |
| [2192dd3](https://github.com/belmer831/Mech-commander-remaster/commit/2192dd34e131e899bcadce35abf621928f330143) | Three distinct mechs, enemy lances, location damage, pacing and heat. |
| [b60e032](https://github.com/belmer831/Mech-commander-remaster/commit/b60e03232ada6d20faa9b8173666c41e16f2d9af) · [e1b6244](https://github.com/belmer831/Mech-commander-remaster/commit/e1b624474909f2d7cc56a36868bc424014074075) | Line of sight, fog, cover and distinct eye heights. Seeing across a wall and firing through it became separate questions. |
| [62a05cc](https://github.com/belmer831/Mech-commander-remaster/commit/62a05cc4346ea30024f514d1eedc9be66ffd56df) · [e0651db](https://github.com/belmer831/Mech-commander-remaster/commit/e0651dbe04a602ed5406a8cc18f00d1c03af3a2a) | Jump Jets, Smoke and Overcharge, portrait layout, aiming previews and three obstacle heights. |
| [febd17e](https://github.com/belmer831/Mech-commander-remaster/commit/febd17ec6d67f497526a0765c6f2a63129109a99) · [c19acc0](https://github.com/belmer831/Mech-commander-remaster/commit/c19acc0b3b3fe9b4a3cd444b231706889b9560c4) | Mission objectives, collection, extraction, save and resume, followed by a fix for the visibility of new arrivals. |
| [cb9d76f](https://github.com/belmer831/Mech-commander-remaster/commit/cb9d76f33046c9ebf50120506f1afcf4f140faf1) · [6c3daf0](https://github.com/belmer831/Mech-commander-remaster/commit/6c3daf09e45fb0d0e38e3828511cc19c0dd97702) | Retreating from an engagement, weapon ranges and returning to the hangar. |
| [e66c8cf](https://github.com/belmer831/Mech-commander-remaster/commit/e66c8cf2ae8b474db7313e4a5463b927864e88a4) · [100e323](https://github.com/belmer831/Mech-commander-remaster/commit/100e3231537f150e5fe6bf00baee31654d3646a4) | Campaign save, hardpoints, repairs, research and a quieter backdrop for the machines. |
| [1a2c519](https://github.com/belmer831/Mech-commander-remaster/commit/1a2c5191f476f9b54be13d2339fc87116b845716) · [e8d2866](https://github.com/belmer831/Mech-commander-remaster/commit/e8d2866cece97d2e2c194a67006d9059ac64df39) · [179b988](https://github.com/belmer831/Mech-commander-remaster/commit/179b9885dbac27a508507dc66b537fc79cc98236) · [351e524](https://github.com/belmer831/Mech-commander-remaster/commit/351e5240471231abbb89b13f424d22227a1f48b4) | Phone sizing, Home Screen delivery, rebuilding on main and full-screen fit. |

A later direct change, [53241ec](https://github.com/belmer831/Mech-commander-remaster/commit/53241ec83afde2221e21636f7388e3df40a3f8c2), stacked the class and time on announced arrival tiles. It sits outside the numbered PR sequence.

## 1–18 · Giving orders

The command bar, Plan, mixed selections, behavior and independent torso movement. [Decisions](command.md)

| PR | Date | At review | Topic |
| --- | --- | --- | --- |
| [#1](https://github.com/belmer831/Mech-commander-remaster/pull/1) | 2026-12-17 | Merged | Collapsible mech panel and ability buttons in the command bar |
| [#2](https://github.com/belmer831/Mech-commander-remaster/pull/2) | 2026-12-17 | Merged | Ability feedback, one command row, top-right time controls, debug menu |
| [#3](https://github.com/belmer831/Mech-commander-remaster/pull/3) | 2026-12-17 | Merged | Weapon reload bars, flaring range rings, pink missiles |
| [#4](https://github.com/belmer831/Mech-commander-remaster/pull/4) | 2026-12-17 | Merged | Auto-close the mech panel, speed button shows current speed |
| [#5](https://github.com/belmer831/Mech-commander-remaster/pull/5) | 2026-12-17 | Merged | Two-mech selection, slower base speed, Plan/Execute with waypoints |
| [#6](https://github.com/belmer831/Mech-commander-remaster/pull/6) | 2026-12-17 | Merged | Mech behavior profiles |
| [#7](https://github.com/belmer831/Mech-commander-remaster/pull/7) | 2026-12-17 | Merged | Plan mode · queue an attack after the route, with a reticle |
| [#8](https://github.com/belmer831/Mech-commander-remaster/pull/8) | 2026-12-17 | Merged | Show the behavior chip on resumed missions |
| [#9](https://github.com/belmer831/Mech-commander-remaster/pull/9) | 2026-12-17 | Merged | Plan mode · chain orders after abilities (per-mech order queue) |
| [#10](https://github.com/belmer831/Mech-commander-remaster/pull/10) | 2026-12-17 | Merged | Keep jump arcs and landing pads visible in Plan mode |
| [#11](https://github.com/belmer831/Mech-commander-remaster/pull/11) | 2026-12-17 | Merged | Keep distance behavior setting |
| [#12](https://github.com/belmer831/Mech-commander-remaster/pull/12) | 2026-12-17 | Merged | Simplify behavior options and verify each one |
| [#13](https://github.com/belmer831/Mech-commander-remaster/pull/13) | 2026-12-17 | Merged | Plan keeps current routes, mech legs show their facing |
| [#14](https://github.com/belmer831/Mech-commander-remaster/pull/14) | 2026-12-17 | Merged | Behavior sheet · show that a profile fills in the settings |
| [#15](https://github.com/belmer831/Mech-commander-remaster/pull/15) | 2026-12-17 | Merged | Behavior sheet · profile tabs over the settings panel |
| [#16](https://github.com/belmer831/Mech-commander-remaster/pull/16) | 2026-12-17 | Merged | Smarter behavior AI · threat memory, retreat routes clear of every known enemy, less walking |
| [#17](https://github.com/belmer831/Mech-commander-remaster/pull/17) | 2026-12-17 | Merged | Mechs keep guns on the enemy while moving, firing arc outlined on range rings |
| [#18](https://github.com/belmer831/Mech-commander-remaster/pull/18) | 2026-12-18 | Merged | Torso keeps facing the last enemy it engaged, walking backward at 80% |

## 19–48 · Learning to read a fight

Drills, firing arcs, anatomy, cover, timing and early heat. [Combat history](combat.md)

| PR | Date | At review | Topic |
| --- | --- | --- | --- |
| [#19](https://github.com/belmer831/Mech-commander-remaster/pull/19) | 2026-12-18 | Merged | Flank drill sandbox, rear hits, patrol loops |
| [#20](https://github.com/belmer831/Mech-commander-remaster/pull/20) | 2026-12-18 | Merged | Sandbox · same fog of war as the missions |
| [#21](https://github.com/belmer831/Mech-commander-remaster/pull/21) | 2026-12-18 | Merged | Sandbox buildings and enemy awareness rings |
| [#22](https://github.com/belmer831/Mech-commander-remaster/pull/22) | 2026-12-18 | Merged | Give each weapon its own firing arc |
| [#23](https://github.com/belmer831/Mech-commander-remaster/pull/23) | 2026-12-18 | Merged | Narrower firing arcs for the most powerful weapons |
| [#24](https://github.com/belmer831/Mech-commander-remaster/pull/24) | 2026-12-18 | Merged | Sandbox score sheet with run history charts, rear hits 1.75x |
| [#25](https://github.com/belmer831/Mech-commander-remaster/pull/25) | 2026-12-18 | Merged | Pause / resume button for a mech |
| [#26](https://github.com/belmer831/Mech-commander-remaster/pull/26) | 2026-12-19 | Merged | Spread hits to the arms and make lost weapons obvious |
| [#27](https://github.com/belmer831/Mech-commander-remaster/pull/27) | 2026-12-19 | Merged | Shorter offline label and lost limbs shown on the mech |
| [#28](https://github.com/belmer831/Mech-commander-remaster/pull/28) | 2026-12-19 | Merged | Make the sandbox flank-drill test deterministic |
| [#29](https://github.com/belmer831/Mech-commander-remaster/pull/29) | 2026-12-19 | Merged | Cover by chassis size, with cover compass and shield |
| [#30](https://github.com/belmer831/Mech-commander-remaster/pull/30) | 2026-12-19 | Merged | Firing pulse follows the weapon's arc shape |
| [#31](https://github.com/belmer831/Mech-commander-remaster/pull/31) | 2026-12-19 | Merged | Smoke from a destroyed limb's stump |
| [#32](https://github.com/belmer831/Mech-commander-remaster/pull/32) | 2026-12-19 | Merged | Legs point along the walk, Hold never moves on its own |
| [#33](https://github.com/belmer831/Mech-commander-remaster/pull/33) | 2026-12-19 | Merged | Torso reads front-first, legs and torso turn the short way |
| [#34](https://github.com/belmer831/Mech-commander-remaster/pull/34) | 2026-12-19 | Merged | Game keeps running after an error and logs it (freeze fix) |
| [#35](https://github.com/belmer831/Mech-commander-remaster/pull/35) | 2026-12-20 | Merged | Satellite ping · scan an area, enemies show as plain pips |
| [#36](https://github.com/belmer831/Mech-commander-remaster/pull/36) | 2026-12-20 | Merged | Destroyed mechs eject a tiny pilot who rockets straight up |
| [#37](https://github.com/belmer831/Mech-commander-remaster/pull/37) | 2026-12-20 | Merged | Plan mode · ghost pips preview each mech's timing |
| [#38](https://github.com/belmer831/Mech-commander-remaster/pull/38) | 2026-12-20 | Merged | Mech death sequence, and the deciding kill plays out before the end screen |
| [#39](https://github.com/belmer831/Mech-commander-remaster/pull/39) | 2026-12-20 | Merged | Plan mode · scrubbable timeline at the top, HUD in one row along the bottom |
| [#40](https://github.com/belmer831/Mech-commander-remaster/pull/40) | 2026-12-21 | Merged | Plan timeline · show waypoints on each mech's lane |
| [#41](https://github.com/belmer831/Mech-commander-remaster/pull/41) | 2026-12-21 | Merged | Training · nine tutorial vignettes graded on damage ratio and salvage |
| [#42](https://github.com/belmer831/Mech-commander-remaster/pull/42) | 2026-12-22 | Merged | Every level opens in Plan mode |
| [#43](https://github.com/belmer831/Mech-commander-remaster/pull/43) | 2026-12-22 | Merged | Radically narrower firing arcs |
| [#44](https://github.com/belmer831/Mech-commander-remaster/pull/44) | 2026-12-22 | Merged | Patrol from where the mech stands, turret lets go of destroyed targets |
| [#45](https://github.com/belmer831/Mech-commander-remaster/pull/45) | 2026-12-22 | Merged | Stick to cover · mechs hold the cover you order them into |
| [#46](https://github.com/belmer831/Mech-commander-remaster/pull/46) | 2026-12-22 | Merged | Fuel explosions and jump landings count in the damage ratio |
| [#47](https://github.com/belmer831/Mech-commander-remaster/pull/47) | 2026-12-22 | Merged | Fuel depots spill burning fuel onto nearby tiles |
| [#48](https://github.com/belmer831/Mech-commander-remaster/pull/48) | 2026-12-22 | Merged | Make heat matter · hotter weapons, guns take turns at the limit |

## 49–67 · Building First Contact

Watch how a first kill became a two-mech lesson and why a sensible alternate route could stall it. [Mission history](missions.md)

| PR | Date | At review | Topic |
| --- | --- | --- | --- |
| [#49](https://github.com/belmer831/Mech-commander-remaster/pull/49) | 2026-12-22 | Merged | First contact · one guided training encounter for the basics |
| [#50](https://github.com/belmer831/Mech-commander-remaster/pull/50) | 2026-12-22 | Merged | Overheating mechs shut down briefly, Wait silences guns and cools |
| [#51](https://github.com/belmer831/Mech-commander-remaster/pull/51) | 2026-12-22 | Merged | First contact · only the Kestrel can spot the tank |
| [#52](https://github.com/belmer831/Mech-commander-remaster/pull/52) | 2026-12-23 | Merged | Attack orders walk only as far as they need to, so missiles fire over a wall instead of marching round it |
| [#53](https://github.com/belmer831/Mech-commander-remaster/pull/53) | 2026-12-23 | Merged | Attack orders · no line to the target, Plan shows where the mech will walk to fire |
| [#54](https://github.com/belmer831/Mech-commander-remaster/pull/54) | 2026-12-23 | Merged | First contact rebuilt · one mech, first kill, damage report, then the Bastion rises from a hatch |
| [#55](https://github.com/belmer831/Mech-commander-remaster/pull/55) | 2026-12-23 | Merged | First contact · open with a walk to the right, and point out the missile cooldown bar |
| [#56](https://github.com/belmer831/Mech-commander-remaster/pull/56) | 2026-12-23 | Merged | First contact carries on into cover on the same map |
| [#57](https://github.com/belmer831/Mech-commander-remaster/pull/57) | 2026-12-23 | Merged | First contact teaches the mechs' powers after cover |
| [#58](https://github.com/belmer831/Mech-commander-remaster/pull/58) | 2026-12-23 | Merged | First contact ends with heat and rear damage |
| [#59](https://github.com/belmer831/Mech-commander-remaster/pull/59) | 2026-12-23 | Merged | Mechs sent to the same tile each get their own spot |
| [#60](https://github.com/belmer831/Mech-commander-remaster/pull/60) | 2026-12-23 | Merged | Minimum range for the Bastion's missiles, shown as a band |
| [#61](https://github.com/belmer831/Mech-commander-remaster/pull/61) | 2026-12-23 | Merged | Fix First contact's unkillable tank when the Bastion takes the cover |
| [#62](https://github.com/belmer831/Mech-commander-remaster/pull/62) | 2026-12-23 | Merged | End First contact with an attack wave, and make every wreck leave salvage |
| [#63](https://github.com/belmer831/Mech-commander-remaster/pull/63) | 2026-12-23 | Merged | Patrol loops work in guided training and in Execute |
| [#64](https://github.com/belmer831/Mech-commander-remaster/pull/64) | 2026-12-23 | Merged | Matching weapons fire slightly apart · each reload varies by up to 5% |
| [#65](https://github.com/belmer831/Mech-commander-remaster/pull/65) | 2026-12-23 | Merged | First contact · gaps in the wall, room for your own solutions, and a wave from one side |
| [#66](https://github.com/belmer831/Mech-commander-remaster/pull/66) | 2026-12-23 | Merged | Torso damage weakens cooling, tap a weapon to switch it off |
| [#67](https://github.com/belmer831/Mech-commander-remaster/pull/67) | 2026-12-23 | Merged | First contact · every hit counts, and the wave's mechs wait for the tanks |

## 68–105 · Making the machines readable

The playable rigs, missile paths, heat recovery and desert setting evolved together. [Presentation history](presentation.md)

| PR | Date | At review | Topic |
| --- | --- | --- | --- |
| [#68](https://github.com/belmer831/Mech-commander-remaster/pull/68) | 2026-12-23 | Merged | Bring Hunter D1 into the hangar and battlefield as the player’s Warden |
| [#69](https://github.com/belmer831/Mech-commander-remaster/pull/69) | 2026-12-23 | Merged | First contact · Break it down, a damage timeline on the end screen |
| [#70](https://github.com/belmer831/Mech-commander-remaster/pull/70) | 2026-12-23 | Merged | Improve Hunter’s silhouette, foot contact and recoil at gameplay scale |
| [#71](https://github.com/belmer831/Mech-commander-remaster/pull/71) | 2026-12-23 | Merged | Give Hunter depth-sensitive linework and protect against blank movement frames |
| [#72](https://github.com/belmer831/Mech-commander-remaster/pull/72) | 2026-12-23 | Merged | Flank drill · enemies lock on to one target, tanks take rear damage |
| [#73](https://github.com/belmer831/Mech-commander-remaster/pull/73) | 2026-12-23 | Merged | Give missile salvos individual ignition, arcing trails and layered impacts |
| [#74](https://github.com/belmer831/Mech-commander-remaster/pull/74) | 2026-12-23 | Merged | Smaller missiles and more visible impact sparks |
| [#75](https://github.com/belmer831/Mech-commander-remaster/pull/75) | 2026-12-23 | Merged | Restore damaged arms on return to the hangar |
| [#76](https://github.com/belmer831/Mech-commander-remaster/pull/76) | 2026-12-23 | Merged | Leave shallow, persistent scorch marks at missile impacts |
| [#77](https://github.com/belmer831/Mech-commander-remaster/pull/77) | 2026-12-23 | Open | Apply the Hunter D1 motion study design to the game HUD |
| [#78](https://github.com/belmer831/Mech-commander-remaster/pull/78) | 2026-12-24 | Merged | Show projected routes, weapon arcs, directional cover and enemy sight |
| [#79](https://github.com/belmer831/Mech-commander-remaster/pull/79) | 2026-12-24 | Merged | Kestrel 02 light scout in the hangar and battlefield |
| [#80](https://github.com/belmer831/Mech-commander-remaster/pull/80) | 2026-12-24 | Merged | Open Kestrel’s stance and lighten the upper body |
| [#81](https://github.com/belmer831/Mech-commander-remaster/pull/81) | 2026-12-25 | Merged | Apply Kite paint and Punch laser effects to Kestrel |
| [#82](https://github.com/belmer831/Mech-commander-remaster/pull/82) | 2026-12-25 | Merged | Give Kestrel a deeper stride and lead turns with mobile weapons |
| [#83](https://github.com/belmer831/Mech-commander-remaster/pull/83) | 2026-12-25 | Merged | Deploy Bastion H1 07A in the hangar and on the battlefield |
| [#84](https://github.com/belmer831/Mech-commander-remaster/pull/84) | 2026-12-25 | Merged | Refine Bastion 07A with folded gun armor, heavier legs and planted pivots |
| [#85](https://github.com/belmer831/Mech-commander-remaster/pull/85) | 2026-12-25 | Merged | Implement Wedge A2 sentry turret art |
| [#86](https://github.com/belmer831/Mech-commander-remaster/pull/86) | 2026-12-25 | Merged | Tune mech heat and add emergency coolant vent |
| [#87](https://github.com/belmer831/Mech-commander-remaster/pull/87) | 2026-12-25 | Merged | First Contact · playable desert scrapyard diorama |
| [#88](https://github.com/belmer831/Mech-commander-remaster/pull/88) | 2026-12-25 | Merged | Calibrate First Contact scrapyard cover to mech geometry |
| [#89](https://github.com/belmer831/Mech-commander-remaster/pull/89) | 2026-12-25 | Merged | Experiment · Sidewinder missile flights |
| [#90](https://github.com/belmer831/Mech-commander-remaster/pull/90) | 2026-12-25 | Merged | First Contact · modular 3D scrapyard environment art |
| [#91](https://github.com/belmer831/Mech-commander-remaster/pull/91) | 2026-12-25 | Merged | Replace wedge with approved S3/P2 drum sentry |
| [#92](https://github.com/belmer831/Mech-commander-remaster/pull/92) | 2026-12-25 | Merged | Desert scrapyard · landmark and dressing kit |
| [#93](https://github.com/belmer831/Mech-commander-remaster/pull/93) | 2026-12-25 | Merged | Gameplay · hostile collision, full heat recovery and missile range accuracy |
| [#94](https://github.com/belmer831/Mech-commander-remaster/pull/94) | 2026-12-25 | Merged | First Contact · functional 2×2 enemy arrival inlets |
| [#95](https://github.com/belmer831/Mech-commander-remaster/pull/95) | 2026-12-25 | Merged | Enlarge drum sentry and animate autocannon recoil |
| [#96](https://github.com/belmer831/Mech-commander-remaster/pull/96) | 2026-12-25 | Merged | Experiment · Autocannon firing and material impact VFX |
| [#97](https://github.com/belmer831/Mech-commander-remaster/pull/97) | 2026-12-25 | Merged | Refine the S3 sentry silhouette, palette and ground shadow |
| [#98](https://github.com/belmer831/Mech-commander-remaster/pull/98) | 2026-12-25 | Merged | First Contact · desert scrapyard art pass for the heavy tank encounter |
| [#99](https://github.com/belmer831/Mech-commander-remaster/pull/99) | 2026-12-25 | Merged | First Contact · abandoned relay station and natural canyon entrances |
| [#100](https://github.com/belmer831/Mech-commander-remaster/pull/100) | 2026-12-25 | Merged | Dress the west edge of First Contact with an aircraft wreck and sink the broken pipe into the sand |
| [#101](https://github.com/belmer831/Mech-commander-remaster/pull/101) | 2026-12-25 | Merged | Show when the battle is paused and label the Execute / Pause toggle by action |
| [#102](https://github.com/belmer831/Mech-commander-remaster/pull/102) | 2026-12-25 | Merged | Polish Sidewinder missile trajectories |
| [#103](https://github.com/belmer831/Mech-commander-remaster/pull/103) | 2026-12-25 | Merged | Add a direct First Contact link that preserves auto-resume |
| [#104](https://github.com/belmer831/Mech-commander-remaster/pull/104) | 2026-12-25 | Merged | Fix Jump Jets touch targeting and give Overcharge eight seconds |
| [#105](https://github.com/belmer831/Mech-commander-remaster/pull/105) | 2026-12-25 | Open | Pause on first enemy discovery and clear one mech’s orders in Plan |

## 106–145 · Taking the squad home

The scrapyard, discovery pause, results, Lab and Bay became one campaign. [Campaign history](campaign.md)

| PR | Date | At review | Topic |
| --- | --- | --- | --- |
| [#106](https://github.com/belmer831/Mech-commander-remaster/pull/106) | 2026-12-26 | Merged | Bring First Contact coaching, discovery and fixed camera into the game |
| [#107](https://github.com/belmer831/Mech-commander-remaster/pull/107) | 2026-12-27 | Merged | First Contact — spot the heavy tank from cover at the wall |
| [#108](https://github.com/belmer831/Mech-commander-remaster/pull/108) | 2026-12-26 | Merged | Add event-driven mech action sounds to missions and training |
| [#109](https://github.com/belmer831/Mech-commander-remaster/pull/109) | 2026-12-27 | Merged | Score First Contact with adaptive Vector Lock music |
| [#110](https://github.com/belmer831/Mech-commander-remaster/pull/110) | 2026-12-27 | Merged | Play In Gear in the garage |
| [#111](https://github.com/belmer831/Mech-commander-remaster/pull/111) | 2026-12-27 | Merged | Check for new builds on launch and resume, with refresh from the hangar |
| [#112](https://github.com/belmer831/Mech-commander-remaster/pull/112) | 2026-12-27 | Merged | Show the 02B salvage gear at wreck sites |
| [#113](https://github.com/belmer831/Mech-commander-remaster/pull/113) | 2026-12-27 | Merged | Show compact enemy weapon cards for designated targets in Plan |
| [#114](https://github.com/belmer831/Mech-commander-remaster/pull/114) | 2026-12-27 | Merged | Score Bastion’s elevator arrival and show scrap pickup rewards |
| [#115](https://github.com/belmer831/Mech-commander-remaster/pull/115) | 2026-12-27 | Merged | First Contact — teach cover with the green arc and incoming fire arrows |
| [#116](https://github.com/belmer831/Mech-commander-remaster/pull/116) | 2026-12-27 | Merged | Deploy the approved Light tank and Heavy tank models |
| [#117](https://github.com/belmer831/Mech-commander-remaster/pull/117) | 2026-12-27 | Merged | Deploy the approved G2.02 Jackal in enemy encounters |
| [#118](https://github.com/belmer831/Mech-commander-remaster/pull/118) | 2026-12-27 | Merged | First Contact mission results, damage map and S3 recovery |
| [#119](https://github.com/belmer831/Mech-commander-remaster/pull/119) | 2026-12-27 | Merged | Include the debrief regression test in the browser build without Node types |
| [#120](https://github.com/belmer831/Mech-commander-remaster/pull/120) | 2026-12-27 | Merged | Give Warden a rolling, ground-level smoke screen |
| [#121](https://github.com/belmer831/Mech-commander-remaster/pull/121) | 2026-12-27 | Merged | Bring the Bay, Research Lab and Missions into the First Contact campaign |
| [#122](https://github.com/belmer831/Mech-commander-remaster/pull/122) | 2026-12-27 | Merged | Deploy Warden 03C Ranger in the hangar and on the battlefield |
| [#123](https://github.com/belmer831/Mech-commander-remaster/pull/123) | 2026-12-27 | Merged | Keep Pause and Plan defense responsive after a HUD button disappears |
| [#124](https://github.com/belmer831/Mech-commander-remaster/pull/124) | 2026-12-27 | Merged | Give the Research Lab more breathing room on phones |
| [#125](https://github.com/belmer831/Mech-commander-remaster/pull/125) | 2026-12-27 | Merged | Remove the inset orange frame from weapon and blueprint previews |
| [#126](https://github.com/belmer831/Mech-commander-remaster/pull/126) | 2026-12-27 | Merged | Reopen garage models at their default angles and remove Reset View |
| [#127](https://github.com/belmer831/Mech-commander-remaster/pull/127) | 2026-12-27 | Merged | Keep the Garage Bay camera level and swipe between mechs horizontally |
| [#128](https://github.com/belmer831/Mech-commander-remaster/pull/128) | 2026-12-27 | Merged | Show weapon names and right-aligned salvage costs in the Lab |
| [#129](https://github.com/belmer831/Mech-commander-remaster/pull/129) | 2026-12-27 | Merged | Focus the mech during Refit and keep Back to Bay in the lower right |
| [#130](https://github.com/belmer831/Mech-commander-remaster/pull/130) | 2026-12-27 | Merged | Recover from missing game files on Home Screen launch |
| [#131](https://github.com/belmer831/Mech-commander-remaster/pull/131) | 2026-12-27 | Merged | Recover Home Screen pages cached before Build 146 |
| [#132](https://github.com/belmer831/Mech-commander-remaster/pull/132) | 2026-12-27 | Merged | Progress from Kestrel to Bastion in training and streamline the Garage |
| [#133](https://github.com/belmer831/Mech-commander-remaster/pull/133) | 2026-12-27 | Merged | Start a new campaign with Kestrel and a clean training record |
| [#134](https://github.com/belmer831/Mech-commander-remaster/pull/134) | 2026-12-27 | Merged | Show the cover tip after First Contact’s tactical pause |
| [#135](https://github.com/belmer831/Mech-commander-remaster/pull/135) | 2026-12-27 | Merged | Let mech torsos take the shortest turn through the rear |
| [#136](https://github.com/belmer831/Mech-commander-remaster/pull/136) | 2026-12-27 | Merged | Play “Bastion online” with the reinforcement arrival text |
| [#137](https://github.com/belmer831/Mech-commander-remaster/pull/137) | 2026-12-27 | Merged | Give Bastion more space in the garage and add three combat speeds |
| [#138](https://github.com/belmer831/Mech-commander-remaster/pull/138) | 2026-12-27 | Merged | Improve mobile responsiveness and enable verified direct mech rendering |
| [#139](https://github.com/belmer831/Mech-commander-remaster/pull/139) | 2026-12-27 | Merged | Keep First Contact salvage, damage and Bastion’s missile loadout in the garage |
| [#140](https://github.com/belmer831/Mech-commander-remaster/pull/140) | 2026-12-27 | Merged | Finish First Contact from the cover exchange through the final defense |
| [#141](https://github.com/belmer831/Mech-commander-remaster/pull/141) | 2026-12-27 | Merged | Stabilize the garage after First Contact and halve repair costs |
| [#142](https://github.com/belmer831/Mech-commander-remaster/pull/142) | 2026-12-27 | Merged | Add opt-in playtest progress tracking and four-question feedback |
| [#143](https://github.com/belmer831/Mech-commander-remaster/pull/143) | 2026-12-27 | Merged | Open the four-question feedback form from regular game links |
| [#144](https://github.com/belmer831/Mech-commander-remaster/pull/144) | 2026-12-28 | Merged | Add optional player comments and share progress with regular surveys |
| [#145](https://github.com/belmer831/Mech-commander-remaster/pull/145) | 2026-12-28 | Merged | Default all player mechs to Guard with no automatic retreat |

## 146–183 · Rescue, rehearsal and research

Tracking, patrols, the Crossing, specialized equipment, radar and research choices. [Mechanics](combat.md)

| PR | Date | At review | Topic |
| --- | --- | --- | --- |
| [#146](https://github.com/belmer831/Mech-commander-remaster/pull/146) | 2026-12-28 | Merged | Extend Kestrel Jump Jets from seven to eight tiles |
| [#147](https://github.com/belmer831/Mech-commander-remaster/pull/147) | 2026-12-28 | Merged | Give Jackal a longer stride and planted footfalls |
| [#148](https://github.com/belmer831/Mech-commander-remaster/pull/148) | 2026-12-28 | Merged | Keep Vent available past full heat and remove Wait’s cooling bonus |
| [#149](https://github.com/belmer831/Mech-commander-remaster/pull/149) | 2026-12-28 | Merged | Prevent unnecessary leg pivots during tracking and short moves |
| [#150](https://github.com/belmer831/Mech-commander-remaster/pull/150) | 2026-12-28 | Merged | Deploy the Warlord heavy walker with its W1I chassis and W1A weapons |
| [#151](https://github.com/belmer831/Mech-commander-remaster/pull/151) | 2026-12-28 | Merged | Launch Pinned at the Crossing after First Contact and subsidize Warden’s recovery |
| [#152](https://github.com/belmer831/Mech-commander-remaster/pull/152) | 2026-12-28 | Merged | Field the revised R16C Raider with a taller stance and sculpted armor |
| [#153](https://github.com/belmer831/Mech-commander-remaster/pull/153) | 2026-12-28 | Merged | Add an always-available combat simulator to Missions |
| [#154](https://github.com/belmer831/Mech-commander-remaster/pull/154) | 2026-12-28 | Merged | Give Kestrel an opt-in Jump Jets dodge and show movement-based near misses |
| [#155](https://github.com/belmer831/Mech-commander-remaster/pull/155) | 2026-12-28 | Merged | Restore the vulnerable leg turn when a mech changes direction in combat |
| [#156](https://github.com/belmer831/Mech-commander-remaster/pull/156) | 2026-12-28 | Merged | Bring the Zinc hangar and pilot into the garage |
| [#157](https://github.com/belmer831/Mech-commander-remaster/pull/157) | 2026-12-28 | Merged | Level the hangar camera, frame the HUD and animate the 3D pilot |
| [#158](https://github.com/belmer831/Mech-commander-remaster/pull/158) | 2026-12-28 | Merged | Keep Kestrel’s legs on course while tracking a turret |
| [#159](https://github.com/belmer831/Mech-commander-remaster/pull/159) | 2026-12-28 | Merged | Match garage scale to combat and clear Bastion’s bay |
| [#160](https://github.com/belmer831/Mech-commander-remaster/pull/160) | 2026-12-28 | Merged | Use salvage for garage repairs and research |
| [#161](https://github.com/belmer831/Mech-commander-remaster/pull/161) | 2026-12-28 | Merged | Keep armor percentages consistent with repair costs |
| [#162](https://github.com/belmer831/Mech-commander-remaster/pull/162) | 2026-12-28 | Merged | Add the R1 radar network, Cut the Signal drill and longer-range missiles |
| [#163](https://github.com/belmer831/Mech-commander-remaster/pull/163) | 2026-12-28 | Merged | Apply the shared garage pullback to Kestrel, Warden and Bastion |
| [#164](https://github.com/belmer831/Mech-commander-remaster/pull/164) | 2026-12-28 | Merged | Make radar coverage and boosted enemies easier to read |
| [#165](https://github.com/belmer831/Mech-commander-remaster/pull/165) | 2026-12-28 | Merged | Smooth garage transitions between the Bay and Refit |
| [#166](https://github.com/belmer831/Mech-commander-remaster/pull/166) | 2026-12-28 | Merged | Add D7 Switch bombing runs to the Warden rescue in Training 02 |
| [#167](https://github.com/belmer831/Mech-commander-remaster/pull/167) | 2026-12-29 | Merged | Bring Bastion’s experimental PC-14 to the garage and simulator |
| [#168](https://github.com/belmer831/Mech-commander-remaster/pull/168) | 2026-12-29 | Merged | Add ambush simulator drills and faster diamond shot forecasts |
| [#169](https://github.com/belmer831/Mech-commander-remaster/pull/169) | 2026-12-29 | Merged | Widen the portrait garage and slim the side supports |
| [#170](https://github.com/belmer831/Mech-commander-remaster/pull/170) | 2026-12-29 | Merged | Set the portrait garage frame to 24 px per side at phone width |
| [#171](https://github.com/belmer831/Mech-commander-remaster/pull/171) | 2026-12-29 | Merged | Make directional sight, ambush and targeting previews standard in every mission |
| [#172](https://github.com/belmer831/Mech-commander-remaster/pull/172) | 2026-12-29 | Merged | Show only the active pause or rewind indicator in the combat HUD |
| [#173](https://github.com/belmer831/Mech-commander-remaster/pull/173) | 2026-12-29 | Merged | Detail Bastion’s empty gun mounts and lower hull |
| [#174](https://github.com/belmer831/Mech-commander-remaster/pull/174) | 2026-12-29 | Merged | Smooth out portrait hangar swipes and quick reversals |
| [#175](https://github.com/belmer831/Mech-commander-remaster/pull/175) | 2026-12-29 | Merged | Rewind Plan at the last squad order and limit patrols to one circuit |
| [#176](https://github.com/belmer831/Mech-commander-remaster/pull/176) | 2026-12-29 | Merged | Extract Warden from the round pad after clearing the southwest tank |
| [#177](https://github.com/belmer831/Mech-commander-remaster/pull/177) | 2026-12-29 | Merged | Keep research in the Lab and align Repair All with part costs |
| [#178](https://github.com/belmer831/Mech-commander-remaster/pull/178) | 2026-12-29 | Merged | Teach the Warden escort with a patrol and live targeting tethers |
| [#179](https://github.com/belmer831/Mech-commander-remaster/pull/179) | 2026-12-29 | Merged | Add campaign tactical pause controls and label scrap pickups |
| [#180](https://github.com/belmer831/Mech-commander-remaster/pull/180) | 2026-12-29 | Merged | Restore game music and effects after switching apps on mobile |
| [#181](https://github.com/belmer831/Mech-commander-remaster/pull/181) | 2026-12-29 | Merged | Prevent old mech art from flashing during startup |
| [#182](https://github.com/belmer831/Mech-commander-remaster/pull/182) | 2026-12-29 | Merged | Unify hangar and Refit with one-tap, animated weapon swaps |
| [#183](https://github.com/belmer831/Mech-commander-remaster/pull/183) | 2026-12-30 | Merged | Make First Contact research a choice and use garage weapons in training |

## 184–214 · Stealth, rescue and agency

Compare the early switchyard proposal with the dockyard, rescue damage, screening and fewer guided pauses. [Missions](missions.md)

| PR | Date | At review | Topic |
| --- | --- | --- | --- |
| [#184](https://github.com/belmer831/Mech-commander-remaster/pull/184) | 2026-12-30 | Merged | Give Warden two short radio calls in Training 2 |
| [#185](https://github.com/belmer831/Mech-commander-remaster/pull/185) | 2026-12-30 | Merged | Enable fog of war and last-known contact orders from Mission 3 onward |
| [#186](https://github.com/belmer831/Mech-commander-remaster/pull/186) | 2026-12-30 | Merged | Give enemies awareness, search and recovery on every level |
| [#187](https://github.com/belmer831/Mech-commander-remaster/pull/187) | 2026-12-30 | Open, superseded by #194 | Training 03 · Dead Air — infiltrate the switchyard and ambush the Raider |
| [#188](https://github.com/belmer831/Mech-commander-remaster/pull/188) | 2026-12-30 | Merged | Extend Warden’s Training 2 distress call to “Pinned down. Please help.” |
| [#189](https://github.com/belmer831/Mech-commander-remaster/pull/189) | 2026-12-30 | Merged | Restore the original Training 2 mission preview text |
| [#190](https://github.com/belmer831/Mech-commander-remaster/pull/190) | 2026-12-30 | Merged | Training 02 · Bring Garrison Mile to Canal and restore Warden’s rescue text |
| [#191](https://github.com/belmer831/Mech-commander-remaster/pull/191) | 2026-12-30 | Merged | Add The Roost and H3 Hummingbirds to the sandbox simulator |
| [#192](https://github.com/belmer831/Mech-commander-remaster/pull/192) | 2026-12-30 | Merged | First Contact and Canal — time the rear jump after venting and restore Warden contact cues |
| [#193](https://github.com/belmer831/Mech-commander-remaster/pull/193) | 2026-12-30 | Merged | Hold the camera on A during Kestrel’s opening patrol in Training 02 |
| [#194](https://github.com/belmer831/Mech-commander-remaster/pull/194) | 2026-12-30 | Merged | Add Dead Air as Training 03 |
| [#195](https://github.com/belmer831/Mech-commander-remaster/pull/195) | 2026-12-30 | Merged | Bring softer dusk lighting and interactive dockyard cover to Dead Air |
| [#196](https://github.com/belmer831/Mech-commander-remaster/pull/196) | 2026-12-30 | Merged | Match the Warden rescue summary to First Contact |
| [#197](https://github.com/belmer831/Mech-commander-remaster/pull/197) | 2026-12-30 | Merged | Keep the camera steady across both Kestrel patrols in the Warden rescue |
| [#198](https://github.com/belmer831/Mech-commander-remaster/pull/198) | 2026-12-30 | Merged | Show Warden’s damage and partial repairs in the garage |
| [#199](https://github.com/belmer831/Mech-commander-remaster/pull/199) | 2026-12-30 | Merged | Increase scrap pickup radius to 1.7 tiles |
| [#200](https://github.com/belmer831/Mech-commander-remaster/pull/200) | 2026-12-30 | Merged | Bring Warden home with full-cost, two-stage repairs and destroyed mount indicators |
| [#201](https://github.com/belmer831/Mech-commander-remaster/pull/201) | 2026-12-30 | Merged | Make the DESTROYED badge easier to read and simplify the repair sheet |
| [#202](https://github.com/belmer831/Mech-commander-remaster/pull/202) | 2026-12-30 | Merged | Gate Garrison demolition behind the existing Target Location command |
| [#203](https://github.com/belmer831/Mech-commander-remaster/pull/203) | 2026-12-30 | Merged | Let Bastion shield Kestrel and draw fire with distant salvos |
| [#204](https://github.com/belmer831/Mech-commander-remaster/pull/204) | 2026-12-30 | Merged | Refine mech selection, targeting, cover and command cues |
| [#205](https://github.com/belmer831/Mech-commander-remaster/pull/205) | 2026-12-30 | Merged | Remove duplicate incoming-fire arrows from mech rings |
| [#206](https://github.com/belmer831/Mech-commander-remaster/pull/206) | 2026-12-30 | Merged | Scale mech interception by size and reduce rapid target switching |
| [#207](https://github.com/belmer831/Mech-commander-remaster/pull/207) | 2026-12-30 | Merged | Ship Dead Air training, solo replay and last-run Bay damage |
| [#208](https://github.com/belmer831/Mech-commander-remaster/pull/208) | 2026-12-30 | Merged | Use ground rings for tutorial and salvage prompts and keep cover visible under fire |
| [#209](https://github.com/belmer831/Mech-commander-remaster/pull/209) | 2026-12-30 | Merged | Keep Dead Air at gameplay zoom during the Warlord encounter |
| [#210](https://github.com/belmer831/Mech-commander-remaster/pull/210) | 2026-12-30 | Merged | Show enemy AI states at unit feet across training, campaign, and sandbox |
| [#211](https://github.com/belmer831/Mech-commander-remaster/pull/211) | 2026-12-31 | Merged | Cut redundant orders and pauses from Dead Air training |
| [#212](https://github.com/belmer831/Mech-commander-remaster/pull/212) | 2026-12-31 | Merged | Anchor unit badges and release Hold Fire on explicit attacks |
| [#213](https://github.com/belmer831/Mech-commander-remaster/pull/213) | 2026-12-31 | Merged | Hide the default Unaware state across gameplay HUDs |
| [#214](https://github.com/belmer831/Mech-commander-remaster/pull/214) | 2026-12-31 | Merged | Finish First Contact at the Warlord and teach cover on arrival |

## 215–236 · The urban kit

Terminals, walls, warnings, servicing, clearance and shared project memory. [Current work](../work/README.md)

| PR | Date | At review | Topic |
| --- | --- | --- | --- |
| [#215](https://github.com/belmer831/Mech-commander-remaster/pull/215) | 2027-01-01 | Merged | Add the rounded urban terminal and playable Canal garage drill |
| [#216](https://github.com/belmer831/Mech-commander-remaster/pull/216) | 2027-01-01 | Merged | Pair the Canal terminal with its in-world link HUD and optional sentry drill |
| [#217](https://github.com/belmer831/Mech-commander-remaster/pull/217) | 2027-01-01 | Merged | Add the Gate 07 fortress wall and sliding doors to the urban canal |
| [#218](https://github.com/belmer831/Mech-commander-remaster/pull/218) | 2027-01-01 | Merged | Remove the extra orange shelf on the rounded terminal |
| [#219](https://github.com/belmer831/Mech-commander-remaster/pull/219) | 2027-01-01 | Merged | Give urban H1E tanks a scan before firing and add the Heavy tank drill |
| [#220](https://github.com/belmer831/Mech-commander-remaster/pull/220) | 2027-01-01 | Merged | Soften the fortress wall edge around units and set opacity to 25% |
| [#221](https://github.com/belmer831/Mech-commander-remaster/pull/221) | 2027-01-01 | Merged | Keep H1E sights locked, scan upward and punch up the main cannon |
| [#222](https://github.com/belmer831/Mech-commander-remaster/pull/222) | 2027-01-01 | Merged | Combine the LT-07 tripwire, alarm, floor turrets and tank response at Gate 07 |
| [#223](https://github.com/belmer831/Mech-commander-remaster/pull/223) | 2027-01-01 | Merged | Sound the H1E target scan and shorten the reload |
| [#224](https://github.com/belmer831/Mech-commander-remaster/pull/224) | 2027-01-01 | Merged | Widen the fortress fade and keep moving reveals on the GPU |
| [#225](https://github.com/belmer831/Mech-commander-remaster/pull/225) | 2027-01-01 | Merged | Add the GURA 07 urban salvage garage and sandbox |
| [#226](https://github.com/belmer831/Mech-commander-remaster/pull/226) | 2027-01-01 | Open | Use normal fog of war in the Gate 07 sandbox |
| [#227](https://github.com/belmer831/Mech-commander-remaster/pull/227) | 2027-01-01 | Merged | Expand the fortress transparency radius by 15% |
| [#228](https://github.com/belmer831/Mech-commander-remaster/pull/228) | 2027-01-01 | Merged | Keep the H1E HUD line and turn off the spotter between shots |
| [#229](https://github.com/belmer831/Mech-commander-remaster/pull/229) | 2027-01-01 | Merged | Give the H1E targeting laser a fine luminous core and endpoint glints |
| [#230](https://github.com/belmer831/Mech-commander-remaster/pull/230) | 2027-01-01 | Merged | Use one configurable sun for ground shadows in each level |
| [#231](https://github.com/belmer831/Mech-commander-remaster/pull/231) | 2027-01-01 | Merged | Align the fortress rail and add reinforced corners to Gate 07 |
| [#232](https://github.com/belmer831/Mech-commander-remaster/pull/232) | 2027-01-01 | Merged | Reduce tripwire and weapon-loss stalls and free mission textures on return to the Bay |
| [#233](https://github.com/belmer831/Mech-commander-remaster/pull/233) | 2027-01-01 | Merged | Remove the ring beneath lost-contact silhouettes |
| [#234](https://github.com/belmer831/Mech-commander-remaster/pull/234) | 2027-01-01 | Merged | Enforce chassis clearance and preserve Dead Air’s light-only flank |
| [#235](https://github.com/belmer831/Mech-commander-remaster/pull/235) | 2027-01-01 | Merged | Add the Kestrel field repair sandbox and single rail crane |
| [#236](https://github.com/belmer831/Mech-commander-remaster/pull/236) | 2027-01-01 | Merged | Add a public project memory for design, verification and ongoing work |
