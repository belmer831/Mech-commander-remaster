# 5 · Equipment and hostile units

[Field manual](README.md) · [Next · Objectives and the environment](field.md) · [Why fire behaves this way](../history/combat.md)

## Fit a weapon

A slot has a family and maximum size. B means ballistic, E energy and M missile. A chassis also has a shared weight budget. A gun can fit the mount and still put the machine over budget. Losing a section takes its gun offline. An empty mount is legal. Check what is actually installed before taking a shot for granted.

| Chassis | Weight limit | Mounts | Standard configuration |
| --- | --- | --- | --- |
| Kestrel | 9 t | Left and right E2 | Two lasers, 8 t total |
| Warden | 18 t | Right B2, left E2, torso M2 | Autocannon, laser, SRM4, 16 t |
| Bastion | 28 t | Right and left B3, torso M3 with special socket | Two autocannons and SRM6, 22 t |

The first campaign Bastion comes home with **an LRM and two empty arms**. Adding two autocannons brings that load to 23 t. Two heavy autocannons with the LRM would weigh 33 t. A large laser cannot go on Kestrel even if the other arm is empty.

## Catalog

Range includes the inner limit. Arc is the angle **on each side** of the weapon's centerline. Damage is nominal per projectile before misses, cover, orientation and hit location. Heat and reload apply to one firing cycle. Reload is in simulation seconds. Ordinary reload rates can vary by up to 5% each cycle. When two matching weapons are ready at once, firing one delays the other by 0.05–0.20 seconds. The PC-14 resets to its fixed base rate after firing.

| Weapon | Slot | Tons | Range | ± Arc | Damage | Reload | Heat |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Light autocannon (LAC) | B1 | 4 | 0–6.5 | 45° | 4 | 0.5 | 2.6 |
| Autocannon (AC) | B2 | 7 | 0–7 | 35° | 7 | 0.7 | 3.4 |
| Heavy autocannon (HAC) | B3 | 12 | 0–6 | 20° | 19 | 1.5 | 8.5 |
| Pulse laser (PLS) | E1 | 2 | 0–4.5 | 45° | 7 | 1 | 8 |
| Laser (LAS) | E2 | 4 | 0–6 | 30° | 15 | 2.2 | 16 |
| Large laser (LLS) | E3 | 7 | 0–8 | 7.5° | 26 | 3.2 | 28.8 |
| Missile rack (SRM4) | M2 | 5 | 0–9 | 35° | 4 × 6 | 4.5 | 10.2 |
| Missile rack 6 (SRM6) | M3 | 8 | 2.5–9 | 25° | 6 × 6 | 4.5 | 13.6 |
| Long-range missiles (LRM) | M3 | 9 | 4–14 | 15° | 8 × 5 | 6 | 11.9 |
| Drum cannon (DC) | B2 | 7 | 0–7 | 35° | 7 | 0.7 | 3.4 |
| Focus laser (FCL) | E2 | 4 | 0–6 | 30° | 20 | 2.7 | 21 |
| PC-14 Particle Cannon | E4 | 14 | 0–10 | 15° | 117 | 4.5 | 44 |

An unobstructed eight-rocket LRM volley has 40 nominal damage. Inside four tiles, it contributes none. At that distance Bastion can still screen a direct shot or fire an arm weapon if equipped. The Focus trades five extra heat and half a second of reload for five extra damage over the standard laser. The reward is largest when the opening shot matters more than sustained fire.

### PC-14

This is a special replacement for Bastion's launcher, accessible through the experimental option. It occupies the torso, fits alongside two ordinary autocannons at exactly 28 t and has its own charge. Dead Air also gives the enemy Warlord this weapon.

Hold aim and a clear shot through **1.5 seconds** of charge. Interrupt the line with smoke or terrain before release. Plan freezes the countdown. A completed shot adds 44 heat, starts a 4.5-second base reload and can electrically disable a surviving mech for two seconds. A fresh overload resets the expiry to two seconds after that hit. The cannon's overload and the shooter's thermal shutdown have different causes.

## Read hostile ground units

These are spawn defaults. Authored encounters can change armor, armament, firing conditions, starting damage and activation.

| Opponent | Armor | Range | Damage / reload | Practical response |
| --- | --- | --- | --- | --- |
| Sentry turret | 160 | 7.5 | 7 / 1.5 s | Use terrain or move across its line. A fixed position still tracks targets. |
| Light tank | 150 | 6.5 | 7 / 2 s | Expect speed 2. Watch the flank. |
| Standard tank | 240 | 6.5 | 15 / 2 s | Speed 1.5. Use side streets to get behind it. |
| Garrison heavy, H1E | 240 | 6.5 | 45 / 6 s | Break its sight during the scan or put a hull in the shot. |

**H1E.** The fine luminous laser searches, then sweeps up the locked target. Acquisition and scan together take 30 ticks, 1.5 simulation seconds or about 2.27 real seconds at 1×. Losing valid aim interrupts the attempt. After release the shell flies at 20 tiles per simulation second. The spotter goes dark during reload. The HUD may still show the enemy's target. This sequence belongs to the urban heavy variant. A heavy tank on another map can use the ordinary gun.

Enemy walkers include Jackal, Raider and Warlord. Compare their [armor and mobility](chassis.md). Inspect their actual weapons before choosing a range. A scenario can field a special Warlord without changing every Warlord.

## Break a radar network

An R1 Relay has 30 armor and an eight-tile radius. A signal post has 18 armor, five tiles of reach and depends on its network's hub. Destroy one post to remove its local extension. Destroy the hub to disable dependent posts. A deactivated post yields no extra kill or wreck.

The game tests the **shooter’s tile** against powered emitters using whole tile coordinates and squared distance. A tank inside the field keeps its bonus when firing at a scout outside it. Move the tank outside or cut power. Overlapping fields supply a connection once.

A connected shooter leads a moving target using observed velocity and flight time, with lead factors of 0.45 for shells and 0.75 for missiles, capped at 2.5 tiles. Scatter scales to 70% and beam accuracy is 97%. A change of course after commitment can still spoil the shot.

## Look up

- **D7 Switch.** Three bombers cross a warned corridor. Bombs land in a strip and deal 15 damage within 1.15 tiles per impact. Surviving aircraft can return after 24 seconds. Move out of the strip and get direct weapons into range before the next pass.
- **Roost and H3 Hummingbird.** The 315-armor installation detects out to 11 tiles, has capacity for two H3s and an 11-second dispatch interval. A Hummingbird has 24 armor, hovers at 1.65 tiles of altitude, and attacks at 5.6 range for 3 damage per shot. Watch the launch doors and the aircraft separately.
- **Anti-air.** Direct guns use distance including altitude. Missile racks cannot intercept these aircraft. A weapon whose ground ring just reaches the shadow can still be short of the flying target.

**Code and checks** · [items.ts](../../../src/items.ts) · [sim.ts](../../../src/sim.ts) · [radar.ts](../../../src/radar.ts) · [airRaid.ts](../../../src/airRaid.ts) · [roost.ts](../../../src/roost.ts) · [pc14.mjs](../../../tests/pc14.mjs) · [heavy-scan.mjs](../../../tests/heavy-scan.mjs) · [radar.mjs](../../../tests/radar.mjs) · [switch.mjs](../../../tests/switch.mjs) · [roost.mjs](../../../tests/roost.mjs)
