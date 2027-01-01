import { crossing, tile } from '../crossing';
import { engageContact } from '../enemyAwareness';
import { DT, type Sim, type Unit } from '../sim';
import { Terminal } from '../terminal/drill';
import type { TutDef } from '../tutorials';

// The bay faces +Y. The pallet and its hit target stop together on the first
// walkable tile. Use the ordinary pickup radius and line-of-sight check.
export const apron = .75;
export const cacheValue = 30;
export const bay = tile(7, 11);
const consoleCell = tile(12, 13);
const clamp = (n: number) => Math.max(0, Math.min(1, n));

export class SalvageGarage {
  readonly linkedLabel = 'Linked';
  readonly terminal: Terminal;
  readonly pickup: { x: number; y: number };
  private crateId?: number;
  private emptyTicks = 0;

  constructor(readonly origin = bay, control = consoleCell, readonly value = cacheValue) {
    this.pickup = { x: origin.x + 1.5, y: origin.y + 2 + apron };
    this.terminal = new Terminal(control, 3, () => {}, true);
  }

  get open() { return this.terminal.complete; }
  get collected() { return this.emptyTicks > 0; }
  get ready() { return this.crateId !== undefined && !this.collected; }

  // Interpolate between fixed ticks only for rendering. When the game is
  // paused the accumulator is frozen, including during retraction.
  lift(extra = 0) {
    return this.open ? clamp((this.terminal.completedFor + extra) / .85) : 0;
  }
  tray(extra = 0) {
    if (this.collected) return 1 - clamp(((this.emptyTicks-1) * DT + extra - .25) / .5);
    return clamp((this.terminal.completedFor + extra - .75) / .65);
  }

  step(sim: Sim) {
    this.terminal.step(sim.player);
    if (!this.open) return;
    if (this.crateId === undefined) {
      if (this.tray() < 1) return;
      this.crateId = sim.nid++;
      sim.crates.push({ ...this.pickup, id: this.crateId, v: this.value, pallet: true });
    } else if (this.collected || !sim.crates.some(c => c.id === this.crateId)) {
      this.emptyTicks++;
    }
  }

  get title() {
    if (this.collected) return '+' + this.value + ' scrap recovered';
    if (this.ready) return 'Collect the salvage';
    if (this.open) return this.lift() < 1 ? 'Opening garage' : 'Deploying salvage';
    return this.terminal.active ? 'Unlocking garage' : 'Salvage garage';
  }

  prompt(paused: boolean, u: Unit) {
    if (this.collected) return 'Bay empty · Replay options';
    if (this.ready) {
      if (u.dest && Math.hypot(u.dest.x-this.pickup.x, u.dest.y-this.pickup.y) < 1)
        return paused ? 'Tap Execute' : 'Approaching gear';
      return 'Tap the brass gear';
    }
    if (this.open) return paused ? 'Execute to resume' : 'Link complete';
    if (this.terminal.active) return paused ? 'Execute to resume' : 'Hold position';
    if (this.terminal.interrupted) return 'Return to the gold tile';
    if (u.dest && this.terminal.onPad(u.dest)) return paused ? 'Tap Execute' : 'Approaching';
    return 'Tap the gold tile · Hold 3s';
  }
}

export function garageMap(underFire: boolean) {
  const m = crossing.map();
  m.spawns = underFire ? [{ ...tile(16.5, 17.5), type: 'turret', group: 'sentry' }] : [];
  m.reveal = true;
  // Opening the shutter does not remove the walls or make the roof walkable.
  for (let x=bay.x; x<bay.x+3; x++) for (let y=bay.y; y<bay.y+2; y++) {
    m.blocked[y*m.w+x]=1;
    m.height[y*m.w+x]=3;
  }
  const i = consoleCell.y * m.w + consoleCell.x;
  m.blocked[i]=1;
  m.height[i]=1;
  return m;
}

export const garageDrill: TutDef = {
  id: 'garage', n: 0, title: 'Salvage garage', teaches: 'Unlock a garage and recover its cargo.',
  steps: ['Link the terminal', 'Collect the salvage'], hint: 'Hold the gold tile for three seconds, then move to the gear.',
  squad: [{ c: 'Kestrel', at: [12.5, 17.5], hold: true }],
  ratio: 0, lesson: { name: 'Salvage', target: 'Collect the gear', tip: 'Move to the loading apron.' },
  map() {
    return garageMap(typeof location !== 'undefined' && new URLSearchParams(location.search).get('fire') === '1');
  },
  setup(s, st) {
    st.reviewed = true;
    st.garage = new SalvageGarage();
    const u = s.player[0], gun = s.enemies[0];
    u.face = u.pface = u.torso = u.ptorso = -Math.PI / 2;
    if (gun) {
      gun.active = true;
      gun.face = gun.pface = gun.torso = gun.ptorso = Math.atan2(u.y - gun.y, u.x - gun.x);
      engageContact(s, gun, [u], u);
      s.orderAttack(gun, u, true);
      s.updateVision();
    }
  },
  track(s, st) { st.garage.step(s); },
  lessonVal: (_, st) => ({ ok: st.garage.collected, v: st.garage.collected ? 'Recovered' : st.garage.open ? 'Open' : 'Closed' }),
};
