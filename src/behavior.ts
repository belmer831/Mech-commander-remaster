// How a player mech fights on its own: how close it gets, whether it looks for cover, and when it pulls back.
// Set per mech from the mission (mech strip) or the hangar, and saved with the campaign roster.

// hold: stays where it was put and only shoots what comes into reach
// long: closes to its longest working weapon's reach
// all: closes until every working weapon reaches
// close: old "point blank", dropped (no damage falloff made it pointless); read as 'all'
export type Range = 'hold' | 'long' | 'all' | 'close';
// fallback: armor fraction that triggers it, 0 = never. kite: when an enemy gets inside its range setting, back away to restore it
export interface Behavior { range: Range; cover: boolean; fallback: number; kite?: boolean }

export const RANGES: { id: Range; name: string; desc: string }[] = [
  { id: 'hold', name: 'Hold', desc: 'Stays where you put it and fires at anything in reach. Never advances on its own.' },
  { id: 'long', name: 'Max range', desc: 'Closes only until its longest weapon reaches, so short-range weapons may sit idle.' },
  { id: 'all', name: 'All weapons', desc: 'Closes until every weapon reaches, so it fires everything it carries. Damage does not drop with distance.' },
];
export const FALLBACKS: { v: number; name: string }[] = [
  { v: 0, name: 'Never' }, { v: 0.5, name: 'At 50% armor' }, { v: 0.25, name: 'At 25% armor' },
];
export const PRESETS: { name: string; b: Behavior; desc: string }[] = [
  { name: 'Sniper', b: { range: 'long', cover: true, fallback: 0.5, kite: true }, desc: 'Max range, keeps its distance, in cover, pulls back at half armor' },
  { name: 'Skirmisher', b: { range: 'all', cover: true, fallback: 0.25, kite: true }, desc: 'All weapons in reach, keeps that distance, in cover, pulls back late' },
  { name: 'Brawler', b: { range: 'all', cover: false, fallback: 0, kite: false }, desc: 'Never backs down, all weapons in reach, no cover' },
  { name: 'Guard', b: { range: 'hold', cover: false, fallback: 0.25, kite: false }, desc: 'Holds its spot, pulls back late' },
];
// each chassis starts with a profile that suits it
export const DEFAULT_BEH: Record<string, string> = { Warden: 'Skirmisher', Kestrel: 'Sniper', Bastion: 'Brawler' };
export function defaultBehavior(chassis: string): Behavior {
  const p = PRESETS.find(q => q.name === (DEFAULT_BEH[chassis] ?? 'Skirmisher'))!;
  return { ...p.b };
}
// profiles saved before Keep distance existed: take it from the matching preset (max range always backed off before)
// and point blank, which is now all weapons
export function normBeh(b: Behavior): Behavior {
  if (b.range === 'close') b = { ...b, range: 'all', cover: false, kite: b.kite ?? false };
  if (b.kite !== undefined) return b;
  const p = PRESETS.find(q => q.b.range === b.range && q.b.cover === b.cover && q.b.fallback === b.fallback);
  return { ...b, kite: p ? p.b.kite : b.range === 'long' };
}
export const sameBeh = (x: Behavior, y: Behavior) => { const a = normBeh(x), b = normBeh(y); return a.range === b.range && a.cover === b.cover && a.fallback === b.fallback && !!a.kite === !!b.kite; };
export const presetName = (b: Behavior) => PRESETS.find(p => sameBeh(p.b, b))?.name ?? 'Custom';
