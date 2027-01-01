import { PC14 } from './items';
import type { Ev, Sim, Unit } from './sim';
import { angDiff, toScreen } from './iso';
import { sfx, type Cue } from './sound';

type Bounds = { centerX: number; centerY: number; width: number; height: number };
type Position = { x: number; y: number };
const footsteps = {
  Light: ['kestrel_step', 1.31],
  Medium: ['warden_step', 1.24808],
  Heavy: ['bastion_step', 1.33],
} as const;

// The two vent pops and the main shock share one recording. The VFX clock
// triggers the shock separately so it waits through Plan and slow motion.
const shock = .345;
export class BattleSound {
  private turns = new WeakMap<Unit, number>();
  private strides = new WeakMap<Unit, number>();
  constructor(private sim: Sim, private bounds: Bounds) {}

  private at(cue: Cue, p: Position, gain = 1, offset = 0, duration?: number) {
    const { x, y } = toScreen(p.x, p.y), b = this.bounds;
    const dx = (x - b.centerX) / Math.max(1, b.width / 2);
    const dy = (y - b.centerY) / Math.max(1, b.height / 2);
    const outside = Math.max(0, Math.abs(dx) - 1, Math.abs(dy) - 1);
    if (outside && (cue === 'traverse' || cue.endsWith('_step'))) return;
    const level = Math.max(.17, 1 / (1 + 2.8 * outside));
    sfx.play(cue, gain * level, Math.max(-.65, Math.min(.65, dx * .58)), offset, duration);
  }

  private visible(p: Position) {
    return !!this.sim.vis[Math.floor(p.y) * this.sim.map.w + Math.floor(p.x)];
  }

  // Called once per real simulation tick. Forecasts, saved positions and
  // rendering the same paused frame never retrigger a step or servo.
  move(u: Unit) {
    const oldStride = this.strides.get(u) ?? u.stride;
    this.strides.set(u, u.stride);
    if (!u.alive || u.jump || u.rise || u.shutdown) {
      this.turns.delete(u);
      return;
    }
    const [cue, cycle] = u.cls === 'Light' ? footsteps.Light : u.cls === 'Heavy' ? footsteps.Heavy : footsteps.Medium;
    if (u.moving && Math.floor(oldStride * 2 / cycle) < Math.floor(u.stride * 2 / cycle))
      this.at(cue, u, .72);

    const delta = angDiff(u.ptorso - u.pface, u.torso - u.face);
    const previous = this.turns.get(u) ?? 0;
    const turn = Math.abs(delta) < .004 ? 0 : Math.sign(previous) === Math.sign(delta) ? previous + delta : delta;
    if (Math.abs(previous) < .26 && Math.abs(turn) >= .26) this.at('traverse', u, .57);
    this.turns.set(u, turn);
  }

  rupture(u: Unit) {
    if (u.team === 'player' || this.visible(u)) this.at('reactor', u, .94, shock);
  }

  event(ev: Ev) {
    if ('u' in ev && ev.u.team === 'enemy' && !this.sim.teamSees('player', ev.u)) return;
    switch (ev.e) {
      case 'roost': this.at('traverse',ev.u,.9); break;
      case 'strafe': if(this.visible(ev))this.at('autocannon',ev,.54);break;
      case 'intercept':
        if (ev.w.itemId===PC14.id) this.at('pc_blast',ev.u,1.12);
        else this.at(ev.w.kind==='energy'?'laser':'autocannon',ev.u,.88);
        break;
      case 'fire':
        if (ev.w.itemId===PC14.id) this.at('pc_blast',ev.u,1.12);
        else if (ev.w.kind === 'energy') this.at('laser', ev.u, .88);
        break;
      case 'launch': {
        const p = ev.projectile, muzzle = { x: p.sx, y: p.sy };
        if (p.team === 'player' || this.visible(muzzle)) {
          if (p.kind === 'missile') this.at('sidewinder', muzzle, .61);
          else if (p.heavyCannon) this.at('heavy_cannon',muzzle,1.17);
          else this.at('autocannon', muzzle, p.dmg >= 15 ? .96 : .76);
        }
        break;
      }
      case 'beam': {
        const p = { x: ev.x2, y: ev.y2 };
        if (!this.visible(p)) break;
        const solid = this.sim.map.height[Math.floor(p.y) * this.sim.map.w + Math.floor(p.x)];
        this.at(ev.armor ? 'armor' : solid || ev.hit ? 'ricochet' : 'ground', p, .58);
        break;
      }
      case 'impact':
        if (ev.target?.team === 'player' || this.visible(ev))
          this.at(ev.kind === 'missile' ? 'detonation' : ev.target ? 'armor' :
            ev.hit || ev.obstacleHeight ? 'ricochet' : 'ground', ev, ev.kind === 'missile' ? .71 : .85);
        break;
      case 'death':
        if (ev.u.kind === 'mech') this.at('reactor', ev.u, .94, 0, shock);
        else this.at('detonation', ev.u);
        break;
      case 'limb':
        if (ev.u.alive) this.at('component', ev.u);
        break;
      case 'thrust': this.at('jump_jets',ev.u,.98,0,.45); break;
      case 'avoided': if(ev.boosted) this.at('ricochet',ev.u,.55,0,.27); break;
      case 'ability': this.at(ev.a === 'jump' ? 'jump_jets' : ev.a, ev.u); break;
      case 'land': this.at('landing', ev.u); break;
      case 'vent': this.at('vent', ev.u); break;
      case 'overheat':
        if (ev.u.team === 'player') sfx.play('heat');
        break;
      case 'shutdown': this.at('shutdown', ev.u); break;
      case 'salvage': sfx.play('salvage', .92); break;
      case 'risen': {
        // Match the ONLINE label. Keep the voice centered above the spatial lift sound.
        const bastion = ev.u.team === 'player' && ev.u.name === 'Bastion';
        if (bastion) sfx.play('bastion_online');
        this.at('power_on', ev.u, bastion ? .29 : 1);
        break;
      }
      case 'restart': this.at('power_on', ev.u, .74); break;
      case 'blast':
        if (this.visible(ev)) this.at('detonation', ev);
        break;
    }
  }
}
