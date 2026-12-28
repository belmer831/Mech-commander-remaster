import type { Sim, Unit } from './sim';

const KEY = 'mech-pause-on-discovery';
const QUIET_SECONDS = 5;
export function tacticalPausePref() {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
export function saveTacticalPause(on: boolean) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* storage unavailable */ }
}

// Only ground contacts drive tactical pause. Aircraft have timed warnings
// and must never start or extend the ground encounter.
// The squad shares one encounter, even if its mechs are fighting on opposite
// sides of the map. Keep this history separate from fading fog-of-war markers.
export function observeContacts(s: Sim): Unit | null {
  const h = s.contactHistory;
  const quiet = h.last === undefined || s.time - h.last >= QUIET_SECONDS - 1e-8;
  let first: Unit | null = null;
  for (const e of s.units) {
    if (e.team !== 'enemy' || !e.alive || e.rise || !s.teamSees('player', e)) continue;
    h.last = s.time;
    if (h.seen.includes(e.id)) continue;
    // Reinforcements join the current fight unless they open a separate front.
    // A later reappearance of any of these units cannot trigger a pause.
    h.seen.push(e.id);
    if ((quiet || e.independentContact) && !first) first = e;
  }
  // Fire on the discovery tick must not suppress the initial sighting.
  // A volley continuing through smoke keeps the current fight open.
  if (s.projs.length || s.events.some(ev => ev.e === 'fire')) h.last = s.time;
  return first;
}
