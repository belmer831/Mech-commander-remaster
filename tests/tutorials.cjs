// Headless checks for the training vignettes: each loads from the Missions tab, its brief opens the level in Plan, Execute starts the fight,
// and a scripted squad can finish it. Build, run `npx vite preview --port 4173`, then `node tests/tutorials.cjs`.
// Screenshots go to /tmp/tut-*.png.
const { chromium } = require('playwright');
const ONLY = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 844, height: 390 } });
  const errs = [];
  p.on('pageerror', e => { errs.push(e.message); console.log('ERR', e.message); });
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  const out = [];
  const rec = (name, pass, detail) => { out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); console.log(out[out.length - 1]); };
  const ids = ONLY ? [ONLY] : ['tut1', 'tut2', 'tut3', 'tut4', 'tut5', 'tut6', 'tut7', 'tut8', 'tut9'];
  // 1. each vignette opens as the next mission, shows its brief, opens in Plan on Start, and only runs on Execute
  for (const id of ids) {
    const progress = require('./training-progress.cjs');
    await progress(p, progress.order.indexOf(id));
    await p.click('[data-a=missions]'); await p.click('[data-a="training"]');
    await p.waitForSelector('#sbx [data-a=go]');
    const before = await p.evaluate(() => { const W = window.game.scene.getScene('world'); return { m: W.mission, t: W.sim.time, brief: !!document.querySelector('#sbx [data-a="go"]'), n: W.sim.enemies.length, sal: W.tst.salvageMax }; });
    await p.screenshot({ path: `/tmp/tut-${id}-brief.png` });
    await p.click('#sbx [data-a="go"]');
    if(id==='tut1' && await p.locator('#crossing-tour button').count()){
      rec('Tour holds combat', await p.evaluate(()=>game.scene.keys.world.sim.time===0 && game.scene.keys.world.briefing),'before orders');
      await p.click('#crossing-tour button');
      await p.waitForSelector('#combat .coach:not([hidden])');
    }
    if(id==='tut1')await p.click('[data-cmd=coachnext]');
    await p.waitForTimeout(700);
    const plan = await p.evaluate(() => { const W = window.game.scene.getScene('world'), U = window.game.scene.getScene('ui'); const r = { paused: W.paused, t: W.sim.time }; if(W.mission==='tut1'){
      const [k,b]=W.sim.player;
      W.sim.orderMove(b,23,32);W.sim.orderMove(k,15,26.25);W.sim.appendMove(k,23,26.25);W.sim.loopFrom(k,0);
      W.updateCoach();
    }
    U.btn('mode').on(); return r; });
    await p.waitForFunction(() => window.game.scene.getScene('world').sim.time > 0.5);
    const after = await p.evaluate(() => { const W = window.game.scene.getScene('world'); return { t: W.sim.time, players: W.sim.player.map(u => `${u.name}@${u.x.toFixed(0)},${u.y.toFixed(0)}`).join(' '), blocked: W.sim.player.filter(u => W.sim.map.blocked[Math.floor(u.y) * W.sim.map.w + Math.floor(u.x)]).length }; });
    await p.screenshot({ path: `/tmp/tut-${id}-play.png` });
    rec(`${id} loads with brief`, before.m === id && before.brief && before.t === 0 && plan.paused && plan.t === 0 && after.t > 0.5 && before.n > 0 && after.blocked === 0,
      `mission ${before.m}, brief ${before.brief}, clock ${before.t} -> ${plan.t} in Plan (${plan.paused}) -> ${after.t.toFixed(1)}s after Execute, ${before.n} enemies, salvage available ${before.sal}, squad ${after.players}`);
    await p.evaluate(() => window.game.scene.getScene('ui').toHangar()); await p.waitForTimeout(800);
  }

  // 2. a scripted squad plays each vignette the intended way: it has to finish, earn the lesson star and the ratio star
  const res = await p.evaluate((ids) => {
    const W = window.game.scene.getScene('world') ?? window.game.scene.getScene('hangar');
    const T = window.__tut, X0 = 10, Y0 = 14, L = (x, y) => ({ x: x + X0, y: y + Y0 });
    const rnd0 = Math.random; let seed = 777;
    Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const Sim = window.__Sim;
    const play = (id, bot, secs = 300, sd = 777) => {
      seed = sd;
      const t = T.TUTS[id], s = new Sim(t.map(), T.tutSquad(t)), st = {}; T.setupTut(s, t, st);
      const ctx = { phase: 0, s, st, L, P: s.player, E: s.enemies, d: (a, b) => Math.hypot(a.x - b.x, a.y - b.y), alive: g => s.enemies.filter(e => e.alive && (!g || e.group === g)) };
      for (let i = 0; i < secs * 20; i++) {
        s.step(); if (t.track && !s.result) t.track(s, st); s.events.length = 0;
        if (!s.result) bot(ctx, i);
        // In Crossing the escort keeps moving and uses the coolant vent.
        if (!s.result && id==='tut1') {
          for(const u of s.player) if(s.canVent(u))s.ventHeat(u);
        } else if (!s.result) for (const u of s.player) if (u.alive) { if (u.hot && !u.held && !u.shutdown && !u.path.length) { s.setHeld(u, true); u.vent = true; } else if (u.vent && u.heat < 25) { s.setHeld(u, false); u.vent = false; } }
        if (s.over) break;
      }
      const r = T.grade(s, t, st);
      return { r, txt: `${r.win ? 'won' : s.result === 'lose' ? 'LOST' : 'unfinished'} ${r.time.toFixed(0)}s ${r.stars.map(x => x ? '*' : '-').join('')} ratio ${T.fmtRatio(r)}, ${r.lesson.v}` };
    };
    const near = (c, u, g) => c.alive(g).sort((a, b) => c.d(u, a) - c.d(u, b))[0];
    const keepOn = (c, u, g) => { if (!u.alive) return; const e = near(c, u, g); if (e && (u.order !== 'attack' || !u.target?.alive)) c.s.orderAttack(u, e); };
    const at = (c, u, p, r = 0.8) => c.d(u, p) < r;
    // Use Bastion's burst when enemies are in range, including from cover.
    const overcharge = (c, b) => {
      if (b.alive && c.s.canUse(b) && c.alive().some(e => e.active && c.d(b, e) < 9)) c.s.useAbility(b);
    };
    const bots = {
      // patrol, suppress the crossing, then escort the damaged Warden through three zones
      tut1: c => {
        const {s,st}=c,[k,b,w]=s.player;
        const move=(u,x,y)=>s.orderMove(u,x+10,y+14);
        const patrol=(x,y,x2)=>{move(k,x,y);s.appendMove(k,x2+10,y+14);s.loopFrom(k,0);};
        if(c.phase===0){
          move(b,13,18);patrol(5,12.25,13);
          s.plan(b,{k:'attack',t:s.enemies[0]});c.phase=1;
        }else if(c.phase===1&&!s.enemies[0].alive){
          s.orderStop(k);move(b,10.8,12.5);move(k,4.35,4.11);c.phase=2;
        }else if(c.phase===2&&w){
          move(b,12.6,13.5);
          patrol(3.55,7.1,8.5);c.phase=3;
        }else if(c.phase===3&&st.phase==='fight'&&c.alive('flank').length){
          const j=c.alive('flank')[0];if(b.target!==j)s.orderAttack(b,j);
        }else if(c.phase===3&&st.phase==='bridge'){
          s.orderStop(k);move(k,3.45,12.3);move(w,6.4,12.85);c.phase=4;
        }else if(c.phase===4&&st.phase==='depot'){
          move(k,8.45,17.45);move(b,3,17.5);move(w,4.55,19.8);c.phase=5;
        }else if(c.phase===5&&st.phase==='air'){
          move(w,5.5,22.25);c.phase=6; // waypoint H clears the bombing lane
        }else if(c.phase===6&&st.phase==='pad'){
          move(k,3.1,25.1);s.orderMove(w,s.map.playerStart.x,s.map.playerStart.y);c.phase=7;
        }
      },
      // keep the LRM fed: always attack the nearest turret, the far ones last
      tut2: (c) => keepOn(c, c.P[0]),
      // into cover: Kestrel behind the west barricade, Warden and Bastion against the wall; hold there
      tut3: (c) => { const [k, w, b] = c.P;
        if (c.phase === 0) { for (const u of c.P) u.beh = { ...u.beh, range: 'hold' }; c.s.orderMove(k, L(4.5, 14.5).x, L(4.5, 14.5).y); c.s.orderMove(w, L(12.5, 14.5).x, L(12.5, 14.5).y); c.s.orderMove(b, L(14.5, 14.5).x, L(14.5, 14.5).y); c.phase = 1; }
        // the flanker: the Kestrel steps round to the east side of its barricade's line... simply turn the squad onto it
        if (c.phase === 1 && c.P.every(u => !u.path.length)) c.phase = 2;
        if (c.phase === 2) { overcharge(c, b); const awake = c.alive().filter(e => e.active), t = awake.sort((a, b) => c.d(a, w) - c.d(b, w))[0]; if (t) for (const u of c.P) if (u.alive && u.target !== t && c.d(u, t) < 9) c.s.orderAttack(u, t); } },
      // hug the wall north of the gap and shoot the tanks over it; then walk through and finish the mast
      tut4: (c) => { const [w, k] = c.P;
        if (c.phase === 0) { w.beh = { ...w.beh, range: 'hold' }; k.beh = { ...k.beh, range: 'hold' }; c.s.orderMove(w, L(13.5, 6.5).x, L(13.5, 6.5).y); c.s.orderMove(k, L(10.5, 9.5).x, L(10.5, 9.5).y); c.phase = 1; }
        else if (c.phase === 1 && !w.path.length) { c.phase = 2; }
        else if (c.phase === 2) { const t1 = c.E[0], t2 = c.E[1];
          if (t1.alive) { if (w.target !== t1) c.s.orderAttack(w, t1); }
          else if (t2.alive) { if (c.d(w, L(13.5, 11.5)) > 0.8 && !w.path.length) c.s.orderMove(w, L(13.5, 11.5).x, L(13.5, 11.5).y); else if (!w.path.length && w.target !== t2) c.s.orderAttack(w, t2); }
          else { c.phase = 3; for (const u of c.P) { u.beh = { ...u.beh, range: 'all' }; c.s.orderMove(u, L(20, 8.5).x, L(20, 8.5).y); } } }
        else if (c.phase === 3) { const m = L(23.5, 8.5); for (const u of c.P) if (!u.path.length && u.order !== 'attack') c.s.orderFire(u, m.x, m.y); } },
      // anvil from the front, hammer round the north lane behind the target (as in the flank drill test)
      tut5: (c) => { const [w, k] = c.P, t = c.E[0];
        if (c.phase === 0) { c.s.orderAttack(w, t); c.s.orderMove(k, 37.5, 18.5); c.s.appendMove(k, 41.5, 28.5); c.phase = 1; }
        else if (c.phase === 1 && !k.path.length) { c.s.orderAttack(k, t); c.phase = 2; } },
      // focus fire, one Raider at a time
      tut6: (c) => { const [w, b] = c.P; const e = c.alive()[0]; if (!e) return; overcharge(c, b); for (const u of [w, b]) if (u.alive && u.target !== e) c.s.orderAttack(u, e); },
      // wait for the lance to walk the north side, run the Kestrel along the south lane, hold the core, come back the same way
      tut7: (c) => { const [k, w] = c.P, lance = c.alive('lance'), north = lance.every(e => e.y < Y0 + 2.5 && e.x < X0 + 15);
        w.beh = { ...w.beh, range: 'hold' }; k.beh = { ...k.beh, range: 'hold' };
        if (c.phase === 0 && north) { c.s.orderMove(k, L(8, 15).x, L(8, 15).y); c.s.appendMove(k, L(28, 15).x, L(28, 15).y); c.s.appendMove(k, L(30, 12).x, L(30, 12).y); c.phase = 1; }
        else if (c.phase === 1 && c.s.objectives[0].done) c.phase = 2;
        else if (c.phase === 2 && north) { c.s.orderMove(k, L(28, 15).x, L(28, 15).y); c.s.appendMove(k, L(8, 15).x, L(8, 15).y); c.s.appendMove(k, L(3.5, 13.5).x, L(3.5, 13.5).y); c.phase = 3; } },
      // smoke the gap, Bastion through it; Kestrel jumps the wall near the Warlord; overcharge after the jump once the Warlord is in range
      tut8: (c) => { const [w, k, b] = c.P, boss = c.alive('boss')[0], gap = L(13.5, 9);
        if (c.phase === 0) { c.s.orderMove(w, L(9, 9).x, L(9, 9).y); c.s.orderMove(b, L(10, 9).x, L(10, 9).y); c.s.orderMove(k, L(10, 7).x, L(10, 7).y); c.phase = 1; }
        else if (c.phase === 1 && !w.path.length && !b.path.length && !k.path.length) { c.s.useAbility(w, gap.x, gap.y); c.s.orderMove(b, L(15.5, 9).x, L(15.5, 9).y); c.phase = 2; }
        else if (c.phase === 2 && !b.path.length) { if (boss) c.s.useAbility(k, boss.x - 1.5, boss.y - 1.5); c.phase = 3; }
        else if (c.phase === 3 && !k.jump) { for (const u of c.P) keepOn(c, u, 'boss'); c.phase = 4; }
        else if (c.phase === 4) { if (boss && c.s.canUse(b) && c.d(b, boss) < 9) c.s.useAbility(b); for (const u of c.P) keepOn(c, u, c.alive('boss').length ? 'boss' : undefined); } },
      // northeast first (flank its wall from the south-east), then the mast, then the core, then extract
      tut9: (c) => { const ob = c.s.objectives;
        // attack-move between corners: with narrow firing arcs a mech has to stop and face whatever jumps it on the way
        const go = (p) => { for (const u of c.P) if (u.alive) c.s.orderAttackMove(u, p.x + (u.id % 3) * 0.7, p.y); };
        const [w, k, b] = c.P;
        if (c.phase === 0) { c.s.orderMove(w, L(28, 11).x, L(28, 11).y); c.s.orderMove(b, L(29, 11.5).x, L(29, 11.5).y); c.s.orderMove(k, L(34, 9).x, L(34, 9).y); c.s.appendMove(k, L(33.5, 2.5).x, L(33.5, 2.5).y); c.phase = 0.5; }
        else if (c.phase === 0.5 && !w.path.length && !b.path.length) { keepOn(c, w, 'x2'); keepOn(c, b, 'x2'); c.phase = 0.7; }
        else if (c.phase === 0.7) { keepOn(c, w, 'x2'); keepOn(c, b, 'x2'); if (!k.path.length) c.phase = 1; }
        else if (c.phase === 1) { if (c.alive('x2').length) for (const u of c.P) keepOn(c, u, 'x2'); else { go(L(9, 8)); c.phase = 2; } }
        else if (c.phase === 2) { if (c.alive('x1').length) for (const u of c.P) { if (!u.path.length) keepOn(c, u, 'x1'); } else if (!ob[0].done) { for (const u of c.P) if (u.alive && u.order !== 'attack' && !u.fire) c.s.orderFire(u, L(4, 4).x, L(4, 4).y); } else { go(L(31, 22)); c.phase = 3; } }
        else if (c.phase === 3) { for (const u of c.P) if (u.alive && !u.path.length && c.alive('pat').length) keepOn(c, u, 'pat'); if (ob[2].done) { go(L(18, 13)); c.phase = 4; } } },
    };
    // five runs each (hit locations and reload timers are random): every star has to come up in at least 3 of them
    const out = {}; for (const id of ids) {
      const runs = [11, 222, 3333, 44444, 555555].map(sd => play(id, bots[id], 300, sd));
      const k = i => runs.filter(x => x.r.stars[i]).length;
      out[id] = `complete ${k(0)}/5, lesson ${k(1)}/5, ratio ${k(2)}/5. ${runs.map(x => x.txt).join(' | ')}|${k(0) >= 3 && k(1) >= 3 && k(2) >= 3}`;
    }
    Math.random = rnd0; return out;
  }, ids);
  for (const id of ids) { const i = res[id].lastIndexOf('|'), txt = res[id].slice(0, i), all = res[id].slice(i + 1); rec(`${id} scripted squad earns each star in 3+ of 5 runs`, all === 'true', txt); }
  console.log(errs.length ? `ERRORS: ${errs.join(' | ')}` : 'no page errors');
  await b.close();
})();
