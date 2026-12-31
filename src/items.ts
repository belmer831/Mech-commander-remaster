// Weapon catalog and player chassis hardpoints. Pure data: the sim builds weapons from these, the hangar edits loadouts with them.
import type { Loc, WKind } from './sim';

export type SlotType = 'B' | 'E' | 'M'; // ballistic, energy, missile
export interface Item {
  id: string; name: string; short: string; type: SlotType; size: 1 | 2 | 3 | 4; tons: number;
  kind: WKind; range: number; cd: number; dmg: number; shots: number; heat: number;
  arc: number; // firing arc: degrees either side of where the torso points that this weapon can swing onto (the whole arc is twice this);
  // narrow for big, long-range or precision guns. Brent (2026-12-22): whole arcs of about 30 to 90 degrees, premium precision ~15
  min: number; // can't hit anything closer than this (0 = no minimum): the Bastion's big missile racks lob their salvo too high to land at its feet
  research: number; // salvage to unlock; 0 = available from the start
  missions?: number; // successful missions to complete research, default 1
  project?: 's3';
  experimental?: boolean;
  blurb: string;
}
// Heat: reduce energy weapon heat by 20%, other weapons by 15%. Keep catalog values in sync with the simulation and refit UI.
const it = (id: string, name: string, short: string, type: SlotType, size: 1 | 2 | 3, tons: number, range: number, cd: number, dmg: number, shots: number, heat: number, arc: number, research: number, blurb: string, min = 0): Item =>
  ({ id, name, short, type, size, tons, kind: type === 'B' ? 'ballistic' : type === 'E' ? 'energy' : 'missile', range, cd, dmg, shots, heat: Math.round(heat * (type === 'E' ? 0.8 : 0.85) * 10) / 10, arc, min, research, blurb });

export const ITEMS: Record<string, Item> = Object.fromEntries([
  it('lac', 'Light autocannon', 'LAC', 'B', 1, 4, 6.5, 0.5, 4, 1, 3, 45, 0, 'Fast, light and cool. Chips away all day.'),
  it('ac', 'Autocannon', 'AC', 'B', 2, 7, 7, 0.7, 7, 1, 4, 35, 0, 'The workhorse gun. Steady damage, little heat.'),
  it('hac', 'Heavy autocannon', 'HAC', 'B', 3, 12, 6, 1.5, 19, 1, 10, 20, 120, 'Huge slugs at short range. Cracks armor and walls.'),
  it('plas', 'Pulse laser', 'PLS', 'E', 1, 2, 4.5, 1.0, 7, 1, 10, 45, 80, 'Short range, rapid pulses. Great on light mechs.'),
  it('las', 'Laser', 'LAS', 'E', 2, 4, 6, 2.2, 15, 1, 20, 30, 0, 'Instant hit, no ammo, runs hot.'),
  it('llas', 'Large laser', 'LLS', 'E', 3, 7, 8, 3.2, 26, 1, 36, 7.5, 150, 'Long reach and a big hit. Very hot.'),
  it('srm4', 'Missile rack', 'SRM4', 'M', 2, 5, 9, 4.5, 6, 4, 12, 35, 0, 'Arcs over walls onto anything the squad can see.'),
  it('srm6', 'Missile rack 6', 'SRM6', 'M', 3, 8, 9, 4.5, 6, 6, 16, 25, 0, 'A bigger salvo for heavy hardpoints. Too close and it flies overhead.', 2.5),
  it('lrm', 'Long-range missiles', 'LRM', 'M', 3, 9, 14, 6, 5, 8, 14, 15, 180, 'Shell targets from far beyond their reach. No use against anything close.', 4),
].map(i => [i.id, i]));

// Same ballistic profile as an autocannon, with its own research and mount ID.
ITEMS.drum = { ...ITEMS.ac, id: 'drum', research: 180, name: 'Drum cannon', short: 'DC', project: 's3',
  blurb: 'Adapted from the S3 sentry cannon recovered in First Contact.' };

// First Contact funds either starter project. The pair costs more than the yard yields.
// Inherit the installed laser's hardpoint, range, weight and arc. Heat here
// is the final per-shot cost, like the already tuned value in ITEMS.las.
ITEMS.focus = { ...ITEMS.las, id: 'focus', name: 'Focus laser', short: 'FCL',
  dmg: 20, cd: 2.7, heat: 21, research: 200, missions: 2,
  blurb: 'Built for ambushes. Each shot adds 5 damage and 5 heat over a standard laser. Reload takes 0.5 s longer.' };
export const FIRST_PROJECTS = ['drum', 'focus'] as const;
export const firstProject = (id: string) => FIRST_PROJECTS.some(first => id === first);
export const FIRST_PROJECT_TARGET = Math.max(...FIRST_PROJECTS.map(id => ITEMS[id].research));

// Same torso socket as the cassette. A 14 t prototype leaves exactly 14 t for two standard guns.
export const PC14 = { id: 'pc14', charge: 1.5, overload: 2, lift: .90, forward: .58, muzzle: 1.115 } as const;
ITEMS.pc14 = {
  id: PC14.id, name: 'PC-14 Particle Cannon', short: 'PC-14', type: 'E', size: 4, tons: 14,
  kind: 'energy', range: 10, min: 0, arc: 15, cd: 4.5, dmg: 117, shots: 1, heat: 44,
  experimental: true, research: 0,
  blurb: `Replaces Bastion’s missile rack. Hold a clear shot for ${PC14.charge} s to fire. The blast disables enemy mechs for ${PC14.overload} s.`,
};

// a weapon's reach as shown to the player: "4–13" when it has a minimum
export const rangeText = (w: { range: number; min?: number }) => w.min ? `${w.min}–${w.range}` : `${w.range}`;

// First Contact and the campaign award use the same rack. Other scripted
// training squads still have access to the standard combined-arms loadout.
export const BASTION_START = [null, null, 'lrm'] as const;

export interface Slot { loc: Loc; type: SlotType; size: 1 | 2 | 3; superheavy?: boolean }
// player chassis: hardpoints and how many tons of weapons they carry
export const HARDPOINTS: Record<string, { tons: number; slots: Slot[]; stock: string[] }> = {
  Warden: { tons: 18, slots: [{ loc: 'ra', type: 'B', size: 2 }, { loc: 'la', type: 'E', size: 2 }, { loc: 't', type: 'M', size: 2 }], stock: ['ac', 'las', 'srm4'] },
  Kestrel: { tons: 9, slots: [{ loc: 'la', type: 'E', size: 2 }, { loc: 'ra', type: 'E', size: 2 }], stock: ['las', 'las'] },
  Bastion: { tons: 28, slots: [{ loc: 'ra', type: 'B', size: 3 }, { loc: 'la', type: 'B', size: 3 }, { loc: 't', type: 'M', size: 3, superheavy: true }], stock: ['ac', 'ac', 'srm6'] },
};
export const LOC_NAME: Record<Loc, string> = { la: 'Left arm', ra: 'Right arm', t: 'Torso', ll: 'Left leg', rl: 'Right leg' };
export const fits = (s: Slot, i: Item) => i.size === 4 ? !!s.superheavy && i.type === 'E' : s.type === i.type && i.size <= s.size;
