// Plan-mode forecast: a rough, fast estimate of where each player mech will be over the next seconds if its orders run
// as planned, so a ghost pip can walk the route in real time and show when each mech should come into range of a known
// enemy. It replays the orders without running the battle: enemies stay where the squad last saw them, and the walk
// uses the mech's own speed (squad pace, leg damage, turning on the spot at sharp corners).
import { ABILITY, DT, FACE_RELEASE, LEG_SLACK, legTurn, Sim, type Unit, type Threat } from './sim';

type P = { x: number; y: number };
// one stretch of the timeline: from a to b between t0 and t1 (a jump is a stretch with arc set)
export interface Seg { ax: number; ay: number; bx: number; by: number; t0: number; t1: number; arc?: boolean }
// moments worth marking on the route: first enemy in range, an ability going off, reaching a waypoint, the end of the plan
export interface Mark { t: number; x: number; y: number; k: 'engage' | 'ability' | 'way' | 'end' }
// the walk an attack order calls for, from where it starts to where the mech will fire from (step: index in the queue, -1 for the order under way)
export interface Walk { step: number; path: P[] }
export interface Forecast {
  u: Unit; segs: Seg[]; marks: Mark[]; end: number; walks: Walk[];
  moves: Map<number, P[]>; // queued moves, including the starting position after earlier orders
}

export function planDuration(plans:readonly Pick<Forecast,'end'>[]) {
  return Math.max(0,...plans.map(f=>f.end));
}

// Only the untraveled part of the current lap remains in u.path. Join its end
// to the next pass through the first remaining patrol point. Never extend the
// approach to a partial loop back to the mech's original starting position.
export function patrolReturn(sim: Sim, u: Unit) {
  if (!u.loop?.length || !u.dest) return [];
  const path: P[] = [u.dest], remaining = sim.routePts(u);
  for (const point of u.loop) {
    const prev = path[path.length - 1], to = sim.cool(point,u);
    const leg = sim.movePath(u, prev.x, prev.y, to.x, to.y);
    if (!leg.length && sim.dist(prev, to) > 1) break;
    path.push(...leg);
    if (sim.dist(u, to) < .05 || remaining.some(p => sim.dist(p, to) < .05)) break;
  }
  return path;
}

// forecasts stop this far ahead: past that the battle will have moved on anyway
export const HORIZON = 45;
// Leave the last salvo visible, then give the return just over a second.
export const SETTLE=.40, REWIND=.74;
export const FORECAST_REST = SETTLE+REWIND;
type Playhead={fcHold:boolean;fcSpan:number;fcClock:number;reduceForecastMotion?:boolean};
export function rewindProgress({fcClock,fcSpan,fcHold}:Playhead) {
  if (fcHold || !fcSpan) return 0;
  return Math.min(1,Math.max(0,(fcClock-fcSpan-SETTLE)/REWIND));
}
// Only the plan cursor and route markers rewind. Fire and lock events never
// replay in reverse. Ease through the idle tail quickly, then settle at zero.
export function forecastTime(view:Playhead) {
  const p=rewindProgress(view);
  if (!p) return Math.min(view.fcClock,view.fcSpan);
  if (view.reduceForecastMotion) return p<.5?view.fcSpan:0;
  const remaining=Math.max(0,1-p/.87);
  return view.fcSpan*remaining*remaining;
}
export function forecastOpacity({fcHold,fcSpan,fcClock}:Playhead) {
  if (fcHold || !fcSpan) return 1;
  const a=Math.max(0,Math.min(1,fcClock/.14,(fcSpan+SETTLE-fcClock)/.15));
  return a*a*(3-2*a);
}
const SAMPLE = 0.2;

// every living player mech's forecast. Mechs choose their firing spots one after another and leave each other's alone, so
// while the rest are worked out, a mech with an attack order counts as heading for the spot it picked.
export function forecastAll(sim: Sim): Forecast[] {
  const us = sim.player.filter(u => u.alive), was = us.map(u => u.path);
  try {
    return us.map(u => { const claim: P[] = [], f = forecast(sim, u, claim); if (u.order === 'attack' && u.target?.alive) u.path = claim; return f; });
  } finally { us.forEach((u, i) => { u.path = was[i]; }); }
}

// claim: filled with the spot its attack order under way heads for
export function forecast(sim: Sim, u: Unit, claim: P[] = []): Forecast {
  const segs: Seg[] = [], marks: Mark[] = [], walks: Walk[] = [];
  const moves = new Map<number, P[]>();
  const legs = u.parts ? (u.parts.ll.hp > 0 ? 0.5 : 0) + (u.parts.rl.hp > 0 ? 0.5 : 0) : 1;
  const spd = Math.max(0.05, (u.pace ? Math.min(u.speed, u.pace) : u.speed) * (0.35 + 0.65 * legs));
  const threats = sim.knownThreats();
  const focus = threats.find(h => h.u === u.aim) ?? threats.find(h => h.u.id === u.fpId);
  const rng = Math.max(0, ...sim.guns(u).map(w => w.range));
  const missilesOnly = rng > 0 && sim.guns(u).every(w => w.kind === 'missile');
  let t = 0, at: P = { x: u.x, y: u.y }, face = u.face, abT = Math.max(0, u.abT);
  let gait = u.walkBack;
  const still = (dt: number) => { if (dt > 0) { segs.push({ ax: at.x, ay: at.y, bx: at.x, by: at.y, t0: t, t1: t + dt }); t += dt; } };
  // walk a polyline; stopAt (for attack orders) ends the walk early once it returns true at a sample point
  // ways: the player's waypoints along this path, marked as the walk reaches each one
  const walk = (path: P[], stopAt?: (x: number, y: number) => boolean, ways: P[] = [], target?: P) => {
    for (const wp of path) {
      if (t >= HORIZON) return;
      const dx = wp.x - at.x, dy = wp.y - at.y, d = Math.hypot(dx, dy);
      if (d < 0.01) continue;
      const isWay = ways.some(w => Math.hypot(w.x - wp.x, w.y - wp.y) < 0.05);
      const want = Math.atan2(dy, dx);
      // Decide at the start of a segment, never because the guns crossed the route.
      const th = rng <= 0 ? undefined : focus && inReach(focus, at.x, at.y, rng) ? focus : threats.find(h => inReach(h, at.x, at.y, rng));
      const look = target ?? th ?? (u.fp && sim.dist(at, u.fp) <= FACE_RELEASE ? u.fp : null);
      const watch = look ? Math.atan2(look.y - at.y, look.x - at.x) : u.fp ? null : u.watch;
      const {delta, backward} = legTurn(face, want, watch, gait);
      gait = backward;
      const turn = Math.abs(delta);
      // The tick that brings the legs within slack already includes a stride.
      if (watch != null || backward) {
        if (turn > LEG_SLACK) still((Math.ceil((turn - LEG_SLACK) / (u.turn * DT)) - 1) * DT);
      } else if (turn > .3) still((turn - .3) / u.turn);
      face += delta;
      const v = spd * (backward ? .8 : 1);
      let left = d, x = at.x, y = at.y;
      while (left > 1e-6) {
        const step = Math.min(left, v * SAMPLE), nx = x + dx / d * step, ny = y + dy / d * step;
        segs.push({ ax: x, ay: y, bx: nx, by: ny, t0: t, t1: t + step / v }); t += step / v; x = nx; y = ny; left -= step;
        at = { x, y };
        if (stopAt?.(x, y)) return true;
        if (t >= HORIZON) return;
      }
      if (isWay) marks.push({ t, x: at.x, y: at.y, k: 'way' });
    }
    return false;
  };
  const inReach = (th: Threat, x: number, y: number, r: number) =>
    Math.hypot(th.x - x, th.y - y) <= r && (sim.guns(u).some(w => w.kind === 'missile' && Math.hypot(th.x - x, th.y - y) >= w.min)
      || !missilesOnly && sim.los(x, y, th.x, th.y, 2, sim.size(u), sim.size(th.u)));
  // walk toward an enemy until it is within the mech's engage distance with a clear shot
  const closeOn = (tu: Unit, stay: boolean, step: number) => {
    const from = at, n = segs.length;
    approach(tu, stay, step < 0);
    const path = [from]; for (const s of segs.slice(n)) if (Math.hypot(s.bx - s.ax, s.by - s.ay) > 1e-6) path.push({ x: s.bx, y: s.by });
    if (Math.hypot(at.x - from.x, at.y - from.y) > 0.3) walks.push({ step, path });
  };
  const approach = (tu: Unit, stay: boolean, now: boolean) => {
    // in view: exactly what the mech would do. (A queued attack is a new order; the one under way may already have a route.)
    if (u.beh && sim.teamSees(u.team, tu)) {
      const r = sim.attackRoute(u, at, tu, face, !now, now ? u.post : stay ? { x: at.x, y: at.y } : null, HORIZON - t);
      if (now && r.goal) claim.push(r.goal);
      walk(r.pts, undefined, [], tu); return;
    }
    const th = threats.find(h => h.u === tu); const tx = th?.x ?? tu.x, ty = th?.y ?? tu.y;
    const tgt: Threat = th ?? { u: tu, x: tx, y: ty, reach: tu.maxRange, now: false };
    const want = u.beh ? sim.standoff(u) : u.engage;
    if (inReach(tgt, at.x, at.y, want)) return;
    // a missile mech already in range fires from there (as Sim.missilesBear)
    const ws = sim.guns(u), d = Math.hypot(tx - at.x, ty - at.y);
    if (ws.length && !tu.moving && ws.every(w => w.kind === 'missile' && d <= w.range && d >= w.min)) return;
    // sticking to cover: it shoots from there if any weapon reaches
    if (stay && inReach(tgt, at.x, at.y, rng)) return;
    // the nearest spot it can fire from (missiles: this side of a wall will do), or the target itself when there is none
    const s = sim.firingSpot(u, at, tu, tgt, want, true) ?? tgt;
    walk(sim.movePath(u, at.x, at.y, s.x, s.y), (x, y) => inReach(tgt, x, y, want), [], tgt);
  };
  const jump = (tx: number, ty: number, dur: number) => {
    gait = undefined;
    segs.push({ ax: at.x, ay: at.y, bx: tx, by: ty, t0: t, t1: t + dur, arc: true }); t += dur; at = { x: tx, y: ty };
    face = Math.atan2(ty - segs[segs.length - 1].ay, tx - segs[segs.length - 1].ax);
  };
  const ability = (x: number, y: number) => {
    if (!u.ability) return;
    // a recharging ability waits for its cooldown
    if (abT > t) still(abT - t);
    const A = ABILITY[u.ability];
    marks.push({ t, x: at.x, y: at.y, k: 'ability' });
    if (u.ability === 'jump') { const tg = sim.abilityTarget({ ...u, x: at.x, y: at.y } as Unit, x, y); if (tg.ok) jump(tg.x, tg.y, 0.6 + Math.hypot(tg.x - at.x, tg.y - at.y) * 0.08); }
    abT = t + A.cd;
  };

  // a shut-down mech starts moving once it is running again
  if (u.shutdown > 0 && (u.path.length || u.order === 'attack' || u.queue?.length)) still(u.shutdown);
  // the order under way now
  if (u.jump) { const j = u.jump, k = Math.min(1, j.t / j.dur); at = { x: j.sx + (j.tx - j.sx) * k, y: j.sy + (j.ty - j.sy) * k }; jump(j.tx, j.ty, Math.max(0, j.dur - j.t)); }
  else if (u.path.length && (u.order === 'move' || u.order === 'attackmove')) walk(u.path, undefined, [...(u.wps ?? []), ...(u.dest ? [u.dest] : [])]);
  else if (u.order === 'attack' && u.target?.alive) closeOn(u.target, sim.sticking(u), -1);
  // Preview the return as well, so a contact first made on that leg has a time.
  if (u.loop?.length && u.dest && t < HORIZON) {
    const back = patrolReturn(sim, u);
    // Mid-patrol, end the lap when we pass the paused position in the
    // original direction. Matching the next path point avoids ending it
    // on the opposite leg of an out-and-back patrol.
    const next = u.path[0];
    for (let i = back.length - 1; next && i > 0; i--) {
      const a = back[i-1], b = back[i];
      if (sim.dist(b, next) > .05) continue;
      if (sim.dist(a, u) + sim.dist(u, b) <= sim.dist(a, b) + 1e-6)
        back.splice(i, back.length - i, { x: u.x, y: u.y });
      break;
    }
    walk(back.slice(1), undefined, u.loop);
  }
  // then everything queued behind it
  for (const [i, st] of (u.queue ?? []).entries()) {
    if (t >= HORIZON) break;
    if (st.k === 'move') { const pth = sim.movePath(u, at.x, at.y, st.x, st.y); moves.set(i, [at, ...pth]); walk(pth, undefined, pth.slice(-1)); }
    else if (st.k === 'attack') { if (st.t.alive && sim.teamSees(u.team,st.t)) closeOn(st.t, sim.sticks(u) && sim.hasCover(at, sim.size(u)), i); }
    else ability(st.x, st.y);
  }
  const end = Math.min(t, HORIZON);
  // the last waypoint is the end of the plan, which has its own mark
  for (let i = marks.length - 1; i >= 0; i--) if (marks[i].k === 'way' && end - marks[i].t < 0.05) marks.splice(i, 1);
  if (segs.length) marks.push({ t: end, x: at.x, y: at.y, k: 'end' });
  // the first moment a known enemy is in range of any working weapon along the way (with a clear shot for direct fire)
  // The longest gun may be an indirect weapon inside its minimum range.
  // Test the reach of each enabled weapon instead of borrowing another gun's range.
  const enabled = u.weapons.filter(w => !w.off && !w.rest);
  const contact = (p: P) => threats.some(h => {
    const d = sim.dist(h, p);
    // Repeated walk samples accumulate small errors right at a range boundary.
    return enabled.some(w => d >= w.min - 1e-6 && d <= w.range + 1e-6 &&
      (w.kind === 'missile' || sim.los(p.x, p.y, h.x, h.y, 2, sim.size(u), sim.size(h.u))));
  });
  if (threats.length && enabled.length && segs.length) {
    // Walk samples are already at most SAMPLE apart. Subdivide jumps too,
    // then refine just the first crossing to keep the marker stable at zoom.
    let prev = 0;
    scan: for (const s of segs) {
      const until = Math.min(s.t1, end);
      const samples = Math.max(1, Math.ceil((until - s.t0) / SAMPLE - 1e-6));
      for (let i = s === segs[0] ? 0 : 1; i <= samples; i++) {
        const now = s.t0 + (until - s.t0) * i / samples;
        if (contact(posOnSeg(s, now))) {
          let lo = prev, hi = now;
          while (hi - lo > .005) {
            const mid = (lo + hi) / 2;
            if (contact(posOnSeg(s, mid))) hi = mid;
            else lo = mid;
          }
          marks.push({ t: hi, ...posOnSeg(s, hi), k: 'engage' });
          break scan;
        }
        prev = now;
      }
      if (until >= end) break;
    }
  }
  marks.sort((a, b) => a.t - b.t);
  return { u, segs, marks, end, walks, moves };
}

function posOnSeg(s: Seg, t: number): P {
  const k = s.t1 > s.t0 ? Math.max(0, Math.min(1, (t - s.t0) / (s.t1 - s.t0))) : 1;
  return { x: s.ax + (s.bx - s.ax) * k, y: s.ay + (s.by - s.ay) * k };
}
// where the mech is expected to be at time t (and whether it is in the air on a jump at that moment)
export function posAt(f: Forecast, t: number): P & { air: number } {
  if (!f.segs.length) return { x: f.u.x, y: f.u.y, air: 0 };
  let lo = 0, hi = f.segs.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (f.segs[m].t1 < t) lo = m + 1; else hi = m; }
  const s = f.segs[lo], p = posOnSeg(s, t);
  const k = s.t1 > s.t0 ? Math.max(0, Math.min(1, (t - s.t0) / (s.t1 - s.t0))) : 1;
  return { ...p, air: s.arc && t >= s.t0 && t <= s.t1 ? Math.sin(k * Math.PI) : 0 };
}
