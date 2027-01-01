import { crossing, tile } from '../crossing';
import { engageContact } from '../enemyAwareness';
import { angDiff } from '../iso';
import { DT, type Unit } from '../sim';
import type { TutDef } from '../tutorials';

type Point = { x: number; y: number };
export const garage = tile(7, 12);
export const consoleCell = tile(11, 13);
const holdSeconds = 3;

// The switch fires once per visit. Movement within the cell can't re-arm it.
export class Terminal {
  readonly pad: Point;
  private operator?: number;
  private ticks = 0;
  private latched = false;
  private lostTicks = 0;
  private completedTicks = 0;

  constructor(cell: Point, readonly seconds: number, readonly onComplete: () => void) {
    this.pad = { x: cell.x + .5, y: cell.y + 1.5 };
  }

  onPad(p: Point) {
    return Math.floor(p.x) === Math.floor(this.pad.x) && Math.floor(p.y) === Math.floor(this.pad.y);
  }

  get fraction() { return Math.min(1, this.ticks * DT / this.seconds); }
  get active() { return this.ticks > 0 && !this.latched; }
  get complete() { return this.latched; }
  get interrupted() { return this.lostTicks > 0; }
  get completedFor() { return this.completedTicks * DT; }

  step(squad: Unit[]) {
    const present = squad.find(u => u.alive && !u.jump && this.onPad(u));
    if (this.lostTicks) this.lostTicks--;
    if (this.latched) {
      if (present) { this.completedTicks++; return; }
      this.latched = false;
      this.ticks = this.completedTicks = 0;
      this.operator = undefined;
    }
    const u = present && !present.moving && !present.shutdown && !present.dest ? present : undefined;
    if (!u || u.id !== this.operator) {
      if (this.active) this.lostTicks = Math.ceil(.9 / DT);
      this.ticks = 0;
    }
    this.operator = u?.id;
    if (!u) return;
    this.lostTicks = 0;
    if (++this.ticks >= Math.ceil(this.seconds / DT)) {
      this.latched = true;
      this.onComplete();
    }
    return u;
  }
}

export class GarageTrial {
  open = false;
  lift = 0;
  readonly terminal = new Terminal(consoleCell, holdSeconds, () => { this.open = !this.open; });

  step(squad: Unit[]) {
    const u = this.terminal.step(squad);
    // Turn toward the console at the chassis turn rate. The normal torso
    // tracking follows the legs when the pilot has no target.
    if (u && !u.target && !u.fire && !u.aim && u.watch == null) {
      const facing = Math.atan2(consoleCell.y + .5 - u.y, consoleCell.x + .5 - u.x);
      const limit = u.turn * DT;
      u.face += Math.max(-limit, Math.min(limit, angDiff(u.face, facing)));
    }
    this.lift = Math.max(0, Math.min(1, this.lift + (this.open ? DT : -DT)));
  }

  prompt(paused: boolean, u: Unit) {
    if (this.lift !== Number(this.open)) return this.open ? 'Opening garage' : 'Closing garage';
    if (this.terminal.complete) return 'Step off to reset';
    if (this.terminal.active) return paused ? 'Execute to resume' : 'Hold position';
    if (this.terminal.interrupted) return 'Return to the gold tile';
    if (u.dest && this.terminal.onPad(u.dest)) return paused ? 'Tap Execute' : 'Approaching';
    return 'Tap the gold tile';
  }
}

export function terminalMap(underFire: boolean) {
  const m = crossing.map();
  m.spawns = underFire ? [{ ...tile(15.5, 14.5), type:'turret', group:'sentry' }] : [];
  m.reveal = true;
  // The garage houses freight. Opening its shutter does not clear the crates inside.
  for (const cell of [consoleCell, garage, tile(8, 12), tile(9, 12)]) {
    const i = cell.y * m.w + cell.x;
    m.blocked[i] = 1;
    m.height[i] = cell === consoleCell ? 1 : 3;
  }
  return m;
}

export const terminalDrill: TutDef = {
  id: 'terminal', n: 0, title: 'Canal garage', teaches: 'Operate a terminal from its marked tile.',
  steps: ['Reach the terminal'], hint: 'Stay on the gold tile to operate the door.',
  squad: [{ c: 'Kestrel', at: [10.5, 16.5], hold: true }],
  ratio: 0, lesson: { name: 'Terminal', target: 'Open the garage', tip: 'Hold for three seconds.' },
  map() {
    return terminalMap(typeof location !== 'undefined' && new URLSearchParams(location.search).get('fire') === '1');
  },
  setup(s, st) {
    st.reviewed = true;
    st.garage = new GarageTrial();
    const u = s.player[0];
    u.face = u.pface = u.torso = u.ptorso = -Math.PI / 2;
    const gun = s.enemies[0];
    if (gun) {
      gun.active = true;
      gun.face = gun.pface = gun.torso = gun.ptorso = Math.atan2(u.y-gun.y, u.x-gun.x);
      engageContact(s, gun, [u], u);
      s.orderAttack(gun, u, true);
      s.updateVision();
    }
  },
  track(s, st) { st.garage.step(s.player); },
  lessonVal: (_, st) => ({ ok: st.garage.open, v: st.garage.open ? 'Open' : 'Closed' }),
};
