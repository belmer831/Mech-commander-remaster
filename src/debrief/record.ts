import type { HitHow, Sim, Unit } from '../sim';
import type { TutResult } from '../tutorials';

// Plain data so checkpoint saves and the review player's structuredClone
// restore the exact route up to the checkpoint, including late spawns.
type Sample = [time: number, x: number, y: number, jumping: number];
type Hit = [time: number, x: number, y: number, source: string, target: string,
  damage: number, how: HitHow, incoming: boolean, enemyId?: number, weaponId?: string];
export interface BattleRecord {
  origin: { x: number; y: number };
  paths: Record<string, Sample[]>;
  foes: Record<number, { id: number; name: string; path: Sample[] }>;
  hits: Hit[];
}

export function startRecord(sim: Sim, x: number, y: number) {
  sim.battle = { origin: { x, y }, paths: {}, foes: {}, hits: [] };
  recordPositions(sim.battle, sim);
}

export function recordHit(record: BattleRecord, time: number, target: Unit, amount: number,
  source: Unit | undefined, name: string, how: HitHow, weaponId?: string) {
  const incoming = target.team === 'player';
  record.hits.push([time, target.x - record.origin.x, target.y - record.origin.y,
    name, target.name, amount, how, incoming, incoming ? source?.id : target.id, weaponId]);
}

export function recordPositions(record: BattleRecord, sim: Sim, last = false) {
  for (const u of sim.units) {
    const path = u.team === 'player' ? (record.paths[u.name] ??= []) :
      (record.foes[u.id] ??= { id: u.id, name: u.name, path: [] }).path;
    const x = u.x - record.origin.x, y = u.y - record.origin.y, jump = Number(!!u.jump);
    const prev = path[path.length - 1];
    if (prev && prev[3] === jump && Math.hypot(x - prev[1], y - prev[2]) < (last || !u.alive ? .002 : .105)) continue;
    // Bound long free-play detours while retaining takeoffs and landings.
    if (path.length >= 4096) {
      const shorter = path.filter((p, i) => i % 2 === 0 || p[3] !== path[i-1][3] || p[3] !== path[i+1]?.[3]);
      path.splice(0, path.length, ...shorter);
    }
    path.push([sim.time, x, y, jump]);
  }
}

export function battleReport(sim: Sim, grade: TutResult, target: number) {
  const record = sim.battle!;
  const { origin, paths, hits, foes } = record, map = sim.map;
  const cells: number[][] = [];
  map.island?.forEach((land, i) => {
    if (land) cells.push([i % map.w - origin.x, Math.floor(i / map.w) - origin.y]);
  });
  const local = <T extends { x: number; y: number }>(p: T) =>
    ({ ...p, x: p.x - origin.x, y: p.y - origin.y });
  const weapons = sim.player.flatMap(u => u.weapons.map(w => ({
    owner: u.name, id: w.itemId, name: w.name, kind: w.kind
  })));
  return {
    weapons, grade, target, duration: grade.time, cells, paths, hits, foes: Object.values(foes),
    walls: map.walls.map(local), rocks: map.rocks.map(local), bld: map.buildings.map(local),
    zones: (map.approaches ?? []).map(local)
  };
}
