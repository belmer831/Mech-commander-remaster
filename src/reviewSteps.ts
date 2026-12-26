import type { Coach } from './tutorials';
import type { World } from './world';
import { DT, type Unit } from './sim';

// Only included by vite build --mode review. Follow the live coach, so a
// changed lesson or a player taking over midway doesn't invalidate snapshots.
export const reviewBuild = import.meta.env.MODE === 'review';
const prompt = (c: Coach) => c.text && [c.part, c.title, c.description, c.text, c.btn, c.next?.label].join('|');

function follow(w: World, c: Coach) {
  const s = w.sim, ui = w.ui;
  if (c.free && c.step === 'ready' && w.paused) {
    // Use the same defensive positions as the mission hint. Honor a plan
    // already made by the reviewer and let Execute be its own prompt.
    if (s.player.some(u => u.alive && u.path.length)) w.setPaused(false);
    else {
      const gate = s.objectives[6];
      for (const u of s.player) if (u.alive) {
        w.selected = [u];
        w.groupMove(gate.x + (u.name === 'Kestrel' ? 9 : 11), gate.y + (u.name === 'Kestrel' ? 4.5 : 2.5));
      }
    }
  } else if (c.next) {
    if (c.next.plan) w.setPaused(true);
    c.next.go();
  } else if (c.btn === 'mode') w.togglePause();
  else if (c.btn?.startsWith('card')) { ui.clearAim(); ui.onCard(+c.btn.slice(4)); }
  else if (c.btn?.startsWith('ab')) ui.onAbility(+c.btn.slice(2));
  else if (c.btn === 'pause') s.setHeld(s.player[0], true);
  else if (c.at) {
    const {x, y} = c.at;
    if (ui.mode === 'ability' && ui.abUnit) {
      w.castAt(ui.abUnit, x, y);
      ui.clearAim();
    } else if ('hp' in c.at) {
      w.targetEnemy(c.at as Unit);
    } else {
      if (c.part === 6) w.selected = [s.player[0]];
      w.groupMove(x, y);
    }
  } else if (c.part === 6 && !w.live().length) w.selected = [s.player[0]];
}

// During the unguided defense, focus the squad on a visible attacker.
function defend(w: World) {
  const s = w.sim;
  const foes = s.enemies.filter(e => e.alive && s.teamSees('player', e));
  const lead = s.player.find(u => u.alive && u.name === 'Bastion') ?? s.player[0];
  const enemy = foes.sort((a,b) => s.dist(lead,a) - s.dist(lead,b))[0];
  for (const u of s.player) {
    if (!u.alive) continue;
    if (u.hot && s.canVent(u)) s.ventHeat(u);
    if (!enemy) {
      // Walk toward the gate if the squad lost sight of the wave.
      const gate = s.objectives[6];
      if (!u.path.length && s.dist(u, gate) > 7) s.orderMove(u, gate.x + 4, gate.y + 1);
      continue;
    }
    if (u.target !== enemy) s.orderAttack(u,enemy);
    if (u === lead && u.name === 'Bastion' && s.dist(u,enemy) < 11 && s.canUse(u)) s.useAbility(u);
  }
}

export function nextPrompt(w: World) {
  if (!reviewBuild || w.mission !== 'tut0' || !w.coach || w.sim.result || w.briefing) return;
  const s = w.sim, previous = prompt(w.coach);
  w.reviewHeld = false;
  w.tst.reviewed = true;
  w.cameras.main.panEffect.reset();
  w.acc = 0;
  follow(w, w.coach);
  // No intermediate renders, queued sounds, or bursts of combat effects.
  // The normal coach still owns selection, targeting, and tactical pauses.
  for (let i = 0; i < 90 / DT && !s.result; i++) {
    w.updateCoach(true);
    const c = w.coach;
    if (c.text && prompt(c) !== previous) {
      w.reviewHeld = !w.paused;
      w.tst.look = c.look ?? w.tst.look;
      w.tst.lookT = w.time.now + 60;
      w.tst.at = '';
      return;
    }
    if (w.paused) {
      if (c.text && !c.free) break;
      w.setPaused(false);
    }
    if (c.free && w.tst.t0 && i % 10 === 0) defend(w);
    w.simulationTick(true);
  }
  if (s.result) w.settle();
  else w.ui.toast('No new prompt yet. Continue playing and try again.');
}
