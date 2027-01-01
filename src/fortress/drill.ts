import { crossing, bounds, tile } from '../crossing';
import type { TutDef } from '../tutorials';
import { BASTION_START } from '../items';
import { placeFortress } from './gate';

// Direct practice link only. Leave the campaign crossing and its patrols intact.
export const fortressDrill: TutDef = {
  id: 'fortress', n: 0, title: 'Gate 07', teaches: 'Explore the canal wall.',
  squad: [
    { c: 'Kestrel', at: [4.55, 5.85], hold: true },
    { c: 'Bastion', at: [9.9, 13.1], load: [...BASTION_START], hold: true },
    { c: 'Warden', at: [6.75, 14.2], load: [null, null, null], hold: true }
  ],
  steps: ['Cross the gate or walk behind the wall.'],
  hint: '',
  map() {
    const map = crossing.map();
    map.spawns = [];
    map.sites = [];
    map.reveal = true;
    const origin = tile(3, 7);
    const left = tile(bounds.left, 0).x, right = tile(bounds.right, 0).x;
    // Clear the quay and its service lane without modifying the shared map.
    const outside = (p: { x: number; y: number }) =>
      p.x < left || p.x >= right || p.y < origin.y - 1 || p.y > origin.y;
    map.walls = map.walls.filter(outside);
    map.rocks = map.rocks.filter(outside);
    const row = (origin.y - 1) * map.w;
    map.height.fill(0, row + left, row + right);
    map.blocked.fill(0, row + left, row + right);
    // The east wing steps back five rows. Remove the 2×2 block
    // on the new alignment in the two Gate 07 sandboxes only.
    const corner = tile(12, 2);
    map.buildings = map.buildings.filter(b => {
      if (b.x !== corner.x+1 || b.y !== corner.y) return true;
      for (let y=b.y; y<b.y+b.d; y++) {
        const i = y*map.w + b.x;
        map.blocked.fill(0,i,i+b.w);
        map.height.fill(0,i,i+b.w);
      }
      return false;
    });
    placeFortress(map, { ...origin, width: 4, wallSpan: [left, corner.x+1],
      returnWing: { y: corner.y, end: right }, progress: 0, travel: 1.2, opening: false });
    return map;
  },
  setup(sim, state) {
    const u = sim.player[0];
    const bridge = typeof location !== 'undefined' && new URLSearchParams(location.search).get('start') === 'bridge';
    if (bridge) {
      const p = tile(5.05, 10.4);
      u.x = u.px = p.x;
      u.y = u.py = p.y;
    }
    for (const mech of sim.player)
      mech.face = mech.pface = mech.torso = mech.ptorso = mech === u && !bridge ? 0 : -Math.PI / 2;
    state.reviewed = true;
  },
  ratio: 1,
  lesson: { name: 'Gate 07', target: 'Explore both sides of the gate.', tip: 'The green lights signal a clear crossing.' },
  lessonVal: () => ({ v: 'Practice', ok: true })
};
