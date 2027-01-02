# Why the fight works this way

[Decision history](../decisions.md) · [Contact](../rulebook/contact.md) · [Fire](../rulebook/fire.md) · [Heat](../rulebook/chassis.md) · [Equipment](../rulebook/equipment.md)

## A weapon should change the route you choose

**December 17–23.** Early combat let a moving unit track targets but gave little reason to care which arc belonged to which barrel. Per-weapon arcs introduced a trade between power and freedom to maneuver. They were still forgiving enough that a laser could cover 200° and a light autocannon 240°. Narrowing them to 60° and 90° respectively made approach angle matter. The large laser's 15° total arc rewards lining up the shot. Compare **whole** angles when reading old balance notes. The catalog stores half-angles. [#17](https://github.com/belmer831/Mech-commander-remaster/pull/17) · [#22](https://github.com/belmer831/Mech-commander-remaster/pull/22) · [#23](https://github.com/belmer831/Mech-commander-remaster/pull/23) · [#30](https://github.com/belmer831/Mech-commander-remaster/pull/30) · [#43](https://github.com/belmer831/Mech-commander-remaster/pull/43)

The simplest attack command originally tried to walk to the target. A commander asking Bastion to lob missiles over a wall could watch it march around the end and into danger. The correction sought a firing position and previewed the required walk. A unit with a legal shot could stay where it was. Check a target across a wall with and without a spotter. The direct and indirect weapons should disagree for a reason. [#51](https://github.com/belmer831/Mech-commander-remaster/pull/51) · [#52](https://github.com/belmer831/Mech-commander-remaster/pull/52) · [#53](https://github.com/belmer831/Mech-commander-remaster/pull/53)

## Bastion should have to choose between reach and shelter

**December 23–30.** A launcher that could hit at its own feet gave the heavy little reason to guard its distance. The first range band was 4–13 for LRM, 2.5–9 for SRM6. Warden's smaller SRM4 retained a close shot. The later catalog extends the LRM to 14. A suggestion to shorten it during the escort work is historical design discussion. The [current catalog](../rulebook/equipment.md) governs play. [#60](https://github.com/belmer831/Mech-commander-remaster/pull/60) · [#162](https://github.com/belmer831/Mech-commander-remaster/pull/162)

Range also changes accuracy. Rewarding the outer band gives the player a reason to use the long lane. Salvos needed to read as separate launches without making the target disappear under trails. Ignition, smaller bodies, impact sparks and scorch marks made a group readable. The occasional Sidewinder departs after sharing the launch, so the viewer can connect it with its salvo. Its landing actually diverges. A smoke trail drawn to an imaginary miss would teach the wrong aiming rule. [#73](https://github.com/belmer831/Mech-commander-remaster/pull/73) · [#74](https://github.com/belmer831/Mech-commander-remaster/pull/74) · [#76](https://github.com/belmer831/Mech-commander-remaster/pull/76) · [#89](https://github.com/belmer831/Mech-commander-remaster/pull/89) · [#93](https://github.com/belmer831/Mech-commander-remaster/pull/93) · [#102](https://github.com/belmer831/Mech-commander-remaster/pull/102)

## Drawing fire and taking fire solve different problems

**December 23–30.** Early flank drills needed a stable target so a player could get behind it. Later, a scout making contact first could remain the focus while a heavy did most of the damage from safety. A damaged scout looked attractive, the launcher could be too distant to acquire and the heavy body between them did little to help. Increasing Bastion's armor alone would leave that armor unused. [#72](https://github.com/belmer831/Mech-commander-remaster/pull/72) · [#168](https://github.com/belmer831/Mech-commander-remaster/pull/168) · [#203](https://github.com/belmer831/Mech-commander-remaster/pull/203)

Three mechanisms now answer different questions.

| Question | Decision | Failure to watch for |
| --- | --- | --- |
| Who commands attention? | Recent incoming damage competes with proximity, remaining armor and loyalty to the current lock. | An enemy turns after every pellet, or ignores a sustained damaging salvo. |
| What happens if the launcher is hidden? | Pressure can prompt a search toward the bearing. The defender still needs sight to engage. | A hidden attacker becomes an exact target through a wall. |
| Who loses armor? | A grounded hull can intercept direct fire according to position and relative size. Missiles arc overhead. | The intended target takes damage through a fully aligned heavy, or a nearby ally receives a magical area shield. |

The second pass replaced a uniform expectation of protection with a relationship between two silhouettes. A heavy can cover a light completely with correct alignment. A light can only catch a fraction of hits meant for a heavy. The player can evaluate that risk in Plan and see the actual recipient in Execute. A hit absorbed by Bastion still costs squad armor. [#206](https://github.com/belmer831/Mech-commander-remaster/pull/206)

A [matched drill comparison](../evidence.md) illustrates the reason to keep target retention. With recent-damage pressure active, changing retention from 1 to 1.5 reduced maneuver trials with a rapid reversal from 24 to 2 per 100. In the rescue drill a damaging heavy could still take the lock in all 100 cases. Those are controlled cases, not probabilities for any encounter. A useful rescue lesson tests the lock change with Bastion **outside** the line and the interception with its weapons **silent**.

## Surprise has to be earned twice

**December 18–30.** Rear damage made flanking an offensive choice. The first bonus was useful even against an enemy that knew exactly where the attacker was. The subsequent ambush work added another decision, whether to give away a favorable opening for a weaker shot now. [#19](https://github.com/belmer831/Mech-commander-remaster/pull/19) · [#24](https://github.com/belmer831/Mech-commander-remaster/pull/24) · [#168](https://github.com/belmer831/Mech-commander-remaster/pull/168) · [#171](https://github.com/belmer831/Mech-commander-remaster/pull/171)

- An exposed rear is a question of geometry. Surprise also depends on what the opposing side can see and recently saw.
- The opening volley can include a second barrel. Otherwise the intentional timing offset between matching weapons would make one of Kestrel's two lasers reveal the other prematurely. [#64](https://github.com/belmer831/Mech-commander-remaster/pull/64)
- A miss can still reveal the origin. A squad cannot fish indefinitely for a free opening. The ambush multiplier replaces the rear multiplier.
- A last sighting tells the player where to investigate. A muzzle flash can invite a search. An enemy report can warn a teammate. None of these should become a continuous hidden-unit track. [#35](https://github.com/belmer831/Mech-commander-remaster/pull/35) · [#185](https://github.com/belmer831/Mech-commander-remaster/pull/185) · [#186](https://github.com/belmer831/Mech-commander-remaster/pull/186)

**Regression to try.** Approach the same rear under observation, then break contact long enough and try again. Repeat with a second observer and with one weapon rested. Record the actual ambush event separately from the rear damage total. A demonstration with many rear hits can still have failed to teach concealment.

## Damage should change the next order

**December 19–30.** A health bar says how long a unit might last. An arm coming off explains why a particular gun stopped firing. Distributing hits across parts, removing the weapon visually, leaving smoke and calling out the loss made a failed attack explainable at battle scale. A broken leg can turn a safe dash into a poor bet. A wounded torso still works, but changes how long the guns can run. [#26](https://github.com/belmer831/Mech-commander-remaster/pull/26) · [#27](https://github.com/belmer831/Mech-commander-remaster/pull/27) · [#31](https://github.com/belmer831/Mech-commander-remaster/pull/31) · [#66](https://github.com/belmer831/Mech-commander-remaster/pull/66)

Cover uses the same anatomy. A barricade that hides most of a scout can leave a heavy open. Moving to the other side of the same object changes which incoming line crosses it. Protection is resolved against hit locations. This explains why a green indicator and a damaged arm can coexist. The scene needs to match that expectation at actual play zoom. [#29](https://github.com/belmer831/Mech-commander-remaster/pull/29) · [#88](https://github.com/belmer831/Mech-commander-remaster/pull/88) · [#115](https://github.com/belmer831/Mech-commander-remaster/pull/115) · [#204](https://github.com/belmer831/Mech-commander-remaster/pull/204) · [#208](https://github.com/belmer831/Mech-commander-remaster/pull/208)

## Heat became a decision with a deadline

| Stage | Problem or observation | Response and later status |
| --- | --- | --- |
| [#48](https://github.com/belmer831/Mech-commander-remaster/pull/48) | In 24 scripted runs of the early first mission the squad never hit its heat limit. | Heat increased and weapons competed for capacity. A visible meter alone had created little tactical pressure. |
| [#50](https://github.com/belmer831/Mech-commander-remaster/pull/50) · [#66](https://github.com/belmer831/Mech-commander-remaster/pull/66) | Continuous fire needed a consequence and damaged machines needed different operating limits. | Shutdown at 100, partial recovery and boosted cooling while waiting were earlier rules. The link to torso health and individual weapon control endured. |
| [#86](https://github.com/belmer831/Mech-commander-remaster/pull/86) | A forced stop gave little control over when the vulnerability occurred. | A manual vent introduced a shorter chosen stop. Its early window closed before the gauge filled and it left residual heat. |
| [#93](https://github.com/belmer831/Mech-commander-remaster/pull/93) · [#104](https://github.com/belmer831/Mech-commander-remaster/pull/104) · [#148](https://github.com/belmer831/Mech-commander-remaster/pull/148) | Players needed to see danger, find the right mech and reach the control in time. | Vent and shutdown clear heat. The right-side vent remains available into overfill. Wait lost its extra cooling. Overcharge has an eight-second tactical window. |

Today's rule is in [chassis and heat](../rulebook/chassis.md). Do not combine an old two-second vent or partial restart with the later 100/120 gauge. Try a damaged torso, one rested laser, an active overcharge and a vent just above full. Confirm the heat, the time immobilized and when control returns.

## Heavy attacks need an answer before impact

**PC-14 · December 28–30.** A concept review compared a side mount sacrificing one cannon, a chin assembly spanning both arms and a dorsal replacement for the launcher. The roof choice preserved the heavy's twin arms and made the exchange easy to name. Gain an exceptionally powerful direct shot and lose indirect fire. The concept's 70 damage, 1.8-second charge, eight-second reload and 50 heat were exploratory. The implemented experimental cannon uses 117, 1.5, 4.5 and 44 respectively. [#167](https://github.com/belmer831/Mech-commander-remaster/pull/167) · [#207](https://github.com/belmer831/Mech-commander-remaster/pull/207)

Dead Air gives the threat to the opponent. The charge makes room for a smoke screen or a jump. Score an interrupted charge distinctly from a discharged shot that happens to miss. A counter should be understood while there is still time to act.

**H1E · January 1.** A large, immediate hit across a bridge is a punishment the player may understand only after reloading. A visible search and upward scan give Kestrel time to break contact. Strength, sound and reload were adjusted together. A continuous laser then implied immediate danger while the gun was reloading. The fine spotter now goes dark. A separate tactical line can continue to identify the chosen victim. [#219](https://github.com/belmer831/Mech-commander-remaster/pull/219) · [#221](https://github.com/belmer831/Mech-commander-remaster/pull/221) · [#223](https://github.com/belmer831/Mech-commander-remaster/pull/223) · [#228](https://github.com/belmer831/Mech-commander-remaster/pull/228) · [#229](https://github.com/belmer831/Mech-commander-remaster/pull/229)

## Make support assets worth a detour

A radar station changes a duel without shooting. A post can be a cheap local answer, the hub a riskier network-wide one. Basing the bonus on the firing unit's tile makes the hatched area actionable. The same tile test drives the display and the calculation. Test the shooter across the boundary while leaving the victim still. [#162](https://github.com/belmer831/Mech-commander-remaster/pull/162) · [#164](https://github.com/belmer831/Mech-commander-remaster/pull/164)

The D7 corridor asks whether an escort can leave an exposed route. The Roost asks whether to spend fire on aircraft or their source. Distinguishing the two avoids assuming the anti-air problem is identical on every map. Compare a missile-only Bastion with an armed one. The installation remains a valid ground target even when the aircraft are beyond that loadout's reach. [#166](https://github.com/belmer831/Mech-commander-remaster/pull/166) · [#191](https://github.com/belmer831/Mech-commander-remaster/pull/191)
