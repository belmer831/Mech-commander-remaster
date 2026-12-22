// Weapon catalog and player chassis hardpoints. Pure data: the sim builds weapons from these, the hangar edits loadouts with them.
import type { Loc, WKind } from './sim';

export type SlotType = 'B' | 'E' | 'M'; // ballistic, energy, missile
export interface Item {
  id: string; name: string; short: string; type: SlotType; size: 1 | 2 | 3; tons: number;
  kind: WKind; range: number; cd: number; dmg: number; shots: number; heat: number;
  arc: number; // firing arc: degrees either side of where the legs point that this weapon can swing onto (the whole arc is twice this);
  // narrow for big, long-range or precision guns. Brent (2026-12-22): whole arcs of about 30 to 90 degrees, premium precision ~15
  research: number; // salvage to unlock; 0 = available from the start
  blurb: string;
}
const it = (id: string, name: string, short: string, type: SlotType, size: 1 | 2 | 3, tons: number, range: number, cd: number, dmg: number, shots: number, heat: number, arc: number, research: number, blurb: string): Item =>
  ({ id, name, short, type, size, tons, kind: type === 'B' ? 'ballistic' : type === 'E' ? 'energy' : 'missile', range, cd, dmg, shots, heat, arc, research, blurb });

export const ITEMS: Record<string, Item> = Object.fromEntries([
  it('lac', 'Light autocannon', 'LAC', 'B', 1, 4, 6.5, 0.5, 4, 1, 2, 45, 0, 'Fast, light and cool. Chips away all day.'),
  it('ac', 'Autocannon', 'AC', 'B', 2, 7, 7, 0.7, 7, 1, 3, 35, 0, 'The workhorse gun. Steady damage, little heat.'),
  it('hac', 'Heavy autocannon', 'HAC', 'B', 3, 12, 6, 1.5, 19, 1, 6, 20, 120, 'Huge slugs at short range. Cracks armor and walls.'),
  it('plas', 'Pulse laser', 'PLS', 'E', 1, 2, 4.5, 1.0, 7, 1, 6, 45, 80, 'Short range, rapid pulses. Great on light mechs.'),
  it('las', 'Laser', 'LAS', 'E', 2, 4, 6, 2.2, 15, 1, 12, 30, 0, 'Instant hit, no ammo, runs hot.'),
  it('llas', 'Large laser', 'LLS', 'E', 3, 7, 8, 3.2, 26, 1, 22, 7.5, 150, 'Long reach and a big hit. Very hot.'),
  it('srm4', 'Missile rack', 'SRM4', 'M', 2, 5, 9, 4.5, 6, 4, 8, 35, 0, 'Arcs over walls onto anything the squad can see.'),
  it('srm6', 'Missile rack 6', 'SRM6', 'M', 3, 8, 9, 4.5, 6, 6, 10, 25, 0, 'A bigger salvo for heavy hardpoints.'),
  it('lrm', 'Long-range missiles', 'LRM', 'M', 3, 9, 13, 6, 5, 8, 10, 15, 180, 'Shell targets from far beyond their reach.'),
].map(i => [i.id, i]));

export interface Slot { loc: Loc; type: SlotType; size: 1 | 2 | 3 }
// player chassis: hardpoints and how many tons of weapons they carry
export const HARDPOINTS: Record<string, { tons: number; slots: Slot[]; stock: string[] }> = {
  Warden: { tons: 18, slots: [{ loc: 'ra', type: 'B', size: 2 }, { loc: 'la', type: 'E', size: 2 }, { loc: 't', type: 'M', size: 2 }], stock: ['ac', 'las', 'srm4'] },
  Kestrel: { tons: 9, slots: [{ loc: 'la', type: 'E', size: 2 }, { loc: 'ra', type: 'E', size: 2 }], stock: ['las', 'las'] },
  Bastion: { tons: 28, slots: [{ loc: 'ra', type: 'B', size: 3 }, { loc: 'la', type: 'B', size: 3 }, { loc: 't', type: 'M', size: 3 }], stock: ['ac', 'ac', 'srm6'] },
};
export const LOC_NAME: Record<Loc, string> = { la: 'Left arm', ra: 'Right arm', t: 'Torso', ll: 'Left leg', rl: 'Right leg' };
export const fits = (s: Slot, i: Item) => s.type === i.type && i.size <= s.size;
