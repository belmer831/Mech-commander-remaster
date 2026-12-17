// How a player mech fights on its own: how close it gets, whether it looks for cover, and when it pulls back.
// Set per mech from the mission (mech strip) or the hangar, and saved with the campaign roster.

// hold: stays where it was put and only shoots what comes into reach
// long: closes to its longest working weapon's reach and keeps that distance (backs off if rushed)
// all: closes until every working weapon reaches
// close: walks right up to the target
export type Range = 'hold' | 'long' | 'all' | 'close';
// fallback: armor fraction that triggers it, 0 = never. kite: when an enemy gets inside its range setting, back away to restore it
export interface Behavior { range: Range; cover: boolean; fallback: number; kite?: boolean }

export const RANGES: { id: Range; name: string; desc: string }[] = [
  { id: 'hold', name: 'Hold', desc: 'Stays where you put it and fires at anything in reach. Never advances on its own.' },
  { id: 'long', name: 'Max range', desc: 'Closes only until its longest weapon reaches, then keeps that distance and backs off if rushed.' },
  { id: 'all', name: 'All weapons', desc: 'Closes until every weapon reaches, so it fires everything it carries.' },
  { id: 'close', name: 'Point blank', desc: 'Walks right up to the target. Best for heavy armor and short-range guns.' },
];
export const FALLBACKS: { v: number; name: string }[] = [
  { v: 0, name: 'Never' }, { v: 0.5, name: 'At 50% armor' }, { v: 0.25, name: 'At 25% armor' },
];
export const PRESETS: { name: string; b: Behavior; desc: string }[] = [
  { name: 'Sniper', b: { range: 'long', cover: true, fallback: 0.5, kite: true }, desc: 'Max range, keeps its distance, in cover, pulls back at half armor' },
  { name: 'Skirmisher', b: { range: 'all', cover: true, fallback: 0.25, kite: true }, desc: 'All weapons in reach, keeps that distance, in cover, pulls back late' },
  { name: 'Brawler', b: { range: 'close', cover: false, fallback: 0, kite: false }, desc: 'Point blank, never backs down' },
  { name: 'Guard', b: { range: 'hold', cover: false, fallback: 0.25, kite: false }, desc: 'Holds its spot, pulls back late' },
];
// each chassis starts with a profile that suits it
export const DEFAULT_BEH: Record<string, string> = { Warden: 'Skirmisher', Kestrel: 'Sniper', Bastion: 'Brawler' };
export function defaultBehavior(chassis: string): Behavior {
  const p = PRESETS.find(q => q.name === (DEFAULT_BEH[chassis] ?? 'Skirmisher'))!;
  return { ...p.b };
}
// profiles saved before Keep distance existed: take it from the matching preset (max range always backed off before)
export function normBeh(b: Behavior): Behavior {
  if (b.kite !== undefined) return b;
  const p = PRESETS.find(q => q.b.range === b.range && q.b.cover === b.cover && q.b.fallback === b.fallback);
  return { ...b, kite: p ? p.b.kite : b.range === 'long' };
}
export const sameBeh = (a: Behavior, b: Behavior) => a.range === b.range && a.cover === b.cover && a.fallback === b.fallback && !!normBeh(a).kite === !!normBeh(b).kite;
export const presetName = (b: Behavior) => PRESETS.find(p => sameBeh(p.b, b))?.name ?? 'Custom';
