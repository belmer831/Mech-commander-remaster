// How a player mech fights on its own: how close it gets, whether it looks for cover, and when it pulls back.
// Set per mech from the mission (mech strip) or the hangar, and saved with the campaign roster.

// hold: stays where it was put and only shoots what comes into reach; it never moves unless the player orders it,
// so keep distance and fall back are off while it holds (their settings are kept for when it stops holding)
// long: closes to its longest working weapon's reach
// all: closes until every working weapon reaches
// close: old "point blank", dropped (no damage falloff made it pointless); read as 'all'
export type Range = 'hold' | 'long' | 'all' | 'close';
// cover: looks for cover by itself while fighting. stick: once a player order puts it in cover it stays there instead of pursuing (on unless set to false)
// fallback: armor fraction that triggers it, 0 = never. kite: when an enemy gets inside its range setting, back away to restore it
export interface Behavior { base?: string; range: Range; cover: boolean; stick?: boolean; fallback: number; kite?: boolean }

export const RANGES: { id: Range; name: string; desc: string }[] = [
  { id: 'hold', name: 'Hold', desc: 'Stays where you put it and fires at anything in reach. Never moves unless you order it.' },
  { id: 'long', name: 'Max range', desc: 'Closes only until its longest weapon reaches, so short-range weapons may sit idle.' },
  { id: 'all', name: 'All weapons', desc: 'Closes until every weapon reaches, so it fires everything it carries. Damage does not drop with distance.' },
];
export const FALLBACKS: { v: number; name: string }[] = [
  { v: 0, name: 'Never' }, { v: 0.5, name: 'At 50% armor' }, { v: 0.25, name: 'At 25% armor' },
];
export const PRESETS: { name: string; b: Behavior; desc: string }[] = [
  { name: 'Sniper', b: { range: 'long', cover: true, stick: true, fallback: 0.5, kite: true }, desc: 'Max range, keeps its distance, in cover, pulls back at half armor' },
  { name: 'Skirmisher', b: { range: 'all', cover: true, stick: true, fallback: 0.25, kite: true }, desc: 'All weapons in reach, keeps that distance, in cover, pulls back late' },
  { name: 'Brawler', b: { range: 'all', cover: false, stick: true, fallback: 0, kite: false }, desc: 'Never backs down, all weapons in reach, takes cover only when ordered to' },
  { name: 'Guard', b: { range: 'hold', cover: false, stick: true, fallback: 0, kite: false }, desc: 'Holds its spot, never moves unless ordered' },
];
// Stay on the assigned tile until the player gives an order or chooses another profile.
export const DEFAULT_BEH: Record<string, string> = { Warden: 'Guard', Kestrel: 'Guard', Bastion: 'Guard' };
export function defaultBehavior(chassis: string): Behavior {
  const p = PRESETS.find(q => q.name === (DEFAULT_BEH[chassis] ?? 'Guard'))!;
  return { ...p.b };
}
// profiles saved before Keep distance existed: take it from the matching preset (max range always backed off before)
// and point blank, which is now all weapons
export function normBeh(b: Behavior): Behavior {
  if (b.range === 'close') b = { ...b, range: 'all', cover: false, kite: b.kite ?? false };
  if (b.stick === undefined) b = { ...b, stick: true }; // saved before Stick to cover existed
  if (b.kite !== undefined) return b;
  const p = PRESETS.find(q => q.b.range === b.range && q.b.cover === b.cover && q.b.fallback === b.fallback);
  return { ...b, kite: p ? p.b.kite : b.range === 'long' };
}
// what actually applies: holding switches off keep distance and fall back, and it stays put with or without cover
export const liveBeh = (b: Behavior): Behavior => { const n = normBeh(b); return n.range === 'hold' ? { ...n, stick: true, kite: false, fallback: 0 } : n; };
export const sameBeh = (x: Behavior, y: Behavior) => { const a = liveBeh(x), b = liveBeh(y); return a.range === b.range && a.cover === b.cover && a.stick === b.stick && a.fallback === b.fallback && !!a.kite === !!b.kite; };
export const presetName = (b: Behavior) => PRESETS.find(p => sameBeh(p.b, b))?.name ?? 'Custom';

// Retain provenance across hangar, deploy and save/load. Older custom settings have no known base.
export function profileLabel(b: Behavior) {
  const name = presetName(b);
  const base = PRESETS.find(p => p.name === b.base);
  return base && name !== base.name ? base.name + ' · Customized' : name;
}
