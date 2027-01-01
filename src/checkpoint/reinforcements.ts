import { bounds, tile } from '../crossing';
import type { Sim, Unit } from '../sim';

// Both flanks answer the same alarm, on the battle clock. Each entry owns its
// own deployment so blocking one street cannot hold up or duplicate the other.
export const tankDelay = 8;
export class TankEntry {
  tank?: Unit;

  constructor(readonly side: 'west' | 'east', readonly point: {x:number; y:number}) {}

  step(s: Sim, elapsed: number) {
    if (elapsed + 1e-7 < tankDelay) return;
    if (this.tank) {
      const u = this.tank;
      // Follow the road through the outskirts, then resume normal pursuit.
      if (u.approach && s.dist(u,u.approach) < .25) {
        u.approach = undefined;
        u.repath = 0;
      }
      return;
    }
    const { x, y } = this.point;
    if (s.units.some(u => u.alive &&
      Math.hypot((u.jump?.tx ?? u.x) - x, (u.jump?.ty ?? u.y) - y) < u.radius + .55)) return;
    const u = s.spawn({ type: 'tank', tankClass: 'Heavy', x, y, group: 'checkpoint-' + this.side, contactWave: 'checkpoint-armor' });
    this.tank = u;
    u.face = u.pface = u.torso = u.ptorso = this.side === 'west' ? 0 : Math.PI;
    u.active = u.hunts = true;
    u.approach = this.side === 'west' ? tile(5.5,12.5) : tile(12.5,16.5);
    s.updateVision();
    if (s.teamSees('player',u)) s.events.push({ e:'reinforce', x, y });
  }
}

export function tankEntries() {
  return [
    new TankEntry('west', tile(bounds.left + .5, 12.5)),
    new TankEntry('east', tile(bounds.right - .5, 12.5)),
  ];
}
