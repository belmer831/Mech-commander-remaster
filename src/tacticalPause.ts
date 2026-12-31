import type { Sim, Unit } from './sim';

const KEY = 'mech-pause-on-discovery';
export function tacticalPausePref() {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
export function saveTacticalPause(on: boolean) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* storage unavailable */ }
}

// First sight of each ground unit, or of its explicitly authored wave.
// Radio/mission groups can span multiple attacks, so they are not wave IDs.
// Keep recording every sighting even with auto-pause off. Simultaneous
// contacts share the same Plan without a second pause on resume.
export function observeContacts(s: Sim): Unit | null {
  const h = s.contactHistory;
  let first: Unit | null = null;
  for (const e of s.units) {
    if (e.team !== 'enemy' || !e.alive || e.rise || h.seen.includes(e.id) || !s.teamSees('player', e)) continue;
    h.seen.push(e.id);
    if (e.contactWave) {
      const waves = h.waves ??= [];
      if (waves.includes(e.contactWave)) continue;
      waves.push(e.contactWave);
    }
    first ??= e;
  }
  return first;
}
