// First contact (the first training encounter), played on a portrait phone with real taps, doing only what the coach says.
// Build, run `npx vite preview --port 4173`, then `node tests/first-contact.cjs`. Screenshots go to /tmp/first-*.png
// Battle time runs three times as fast outside timed shooting, landing and flanking lessons (SLOW=1: real speed); taps wait for the coach either way.
// (SHOTS=1: sharper, and a series of the hatch; SIM=1: only the off-script runs, no phones).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const URL = process.env.URL || 'http://localhost:4173/';
// fights the attack wave well: both on one enemy at a time, minding the heat, getting behind mechs that are busy, and overcharging
const fighter = () => {
  const nearest = window.__nearest = (s, u, es) => es.slice().sort((a, b) => s.dist(a, u) - s.dist(b, u))[0];
  window.__steady = s => {
    const [k, b] = s.player, seen = s.enemies.filter(e => e.alive && s.teamSees('player', e)), lead = b.alive ? b : k, t = nearest(s, lead, seen);
    if (s.canVent(k)) s.ventHeat(k);
    if (!t) return;
    if (b.alive) { if (b.target !== t) s.orderAttack(b, t); if (s.dist(b, t) < 11 && s.canUse(b)) s.useAbility(b); }
    if (!k.alive || k.held || s.dist(k, t) > 14) return;
    const x = t.x - Math.cos(t.torso) * 3, y = t.y - Math.sin(t.torso) * 3;
    if (t.parts && t.target === b && !s.fromRear(t, k.x, k.y) && s.dist(k, { x, y }) > 1.5) { if (!k.path.length || k.order !== 'move') s.orderMove(k, x, y); }
    else if (k.target !== t) s.orderAttack(k, t);
  };
};
(async () => {
  const browser = await chromium.launch();
  try {
    const check = (ok, msg) => assert(ok, msg);
    // the three phones run side by side, each in its own browser: pages of one browser share a single software renderer
    await Promise.all((process.env.SIM ? [] : [[390, 844], [375, 667], [320, 568]]).map(async ([w, h]) => {
      const own = await chromium.launch(); try {
      const page = await own.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: process.env.SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(fighter); await page.goto(URL); await page.tap('[data-a=missions]'); await page.tap('[data-a="training"]');
      await page.waitForSelector('#sbx [data-a="go"]');
      await page.waitForTimeout(600); await page.screenshot({ path: `/tmp/first-${w}-brief.png` });
      await page.tap('#sbx [data-a="go"]'); await page.waitForSelector('#combat .coach:not([hidden])');
      // one phone plays it Brent's way (2026-12-23): Kestrel collects without pausing, then Bastion reaches the barricade first
      const brent = w === (+process.env.BRENT || 375); let picked = ''; let jump = null, kept = null, retried = false, shown = false; const seen = [], cards = new Set(); let last = '', done = false, report = null, points = []; const heats = [];
      const state = () => page.evaluate(() => {
        const W = window.game.scene.getScene('world'), c = W.coach, s = W.sim;
        const r = { part: c?.part, text: c?.text, wave: s.enemies.some(e => e.group === 'wave' && e.alive), over: !!document.querySelector('#sbx .hero, #mission-debrief'), result: s.result, cards: document.querySelectorAll('#combat article').length, rise: !!s.units.find(u => u.rise), hits: W.tst.hits, taken: s.taken, dealt: s.dealt, least: Math.min(...Object.values(s.player[0].parts).map(p => p.hp / p.max)) };
        if (!c) return r;
        const cam = W.cameras.main, box = document.querySelector('canvas').getBoundingClientRect(), k = box.width / cam.width;
        const px = at => {
          const o = W.toWorldPx(0, 0), q = { x: (at.x - at.y) * 32 + 56 * 32 + 64, y: (at.x + at.y) * 16 + 160 - ('hp' in at ? 26 : 0) };
          return { x: (q.x - o.x) * cam.zoom * k + box.left, y: (q.y - o.y) * cam.zoom * k + box.top };
        }, tap = c.at ? px(c.at) : null;
        return { ...r, cover: px({ x: 23.5, y: 19.5 }), sel: W.selected.map(u => u.name).join(), armed: W.ui.mode === 'ability', part: c.part, text: c.text, pickup: !!c.pickup, btn: c.btn, next: !!c.next, first: c.at && !('hp' in c.at) && c.part === 1 ? (c.at.x - c.at.y) - (s.player[0].x - s.player[0].y) : null, bar: c.point && (el => { const b = el.getBoundingClientRect(); return { mark: el.classList.contains('coach-point'), t: performance.now(), fill: parseFloat(el.querySelector('i').style.width), ok: b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && !el.classList.contains('blocked') }; })(document.querySelector(`[data-cmd="${c.point}"],[data-point="${c.point}"]`)), tap, busy: !!W.tst.look || cam.panEffect.isRunning || document.querySelector('.coach').hidden, paused: W.paused, top: document.querySelector('.coach').getBoundingClientRect().bottom, foot: document.querySelector('#combat footer').getBoundingClientRect().top };
      });
      const t0 = Date.now(); let crate = 0;
      while (Date.now() - t0 < 420000 && !done) {
        await page.waitForTimeout(150);
        const s = await state();
        if (s.part === 13) kept ??= await page.evaluate(() => { const { landed, fast, cooled, down, rear } = window.game.scene.getScene('world').tst; return { landed, fast, cooled, down, rear }; });
        // the wave: one phone loses it the first time, and takes the offer to fight it again from just before it
        if (s.over && brent && !retried) {
          retried = true; await page.waitForTimeout(400); await page.screenshot({ path: `/tmp/first-${w}-lost.png` }); await page.tap('#sbx [data-a="retry"]');
          await page.waitForFunction(() => window.game.scene.getScene('world').coach?.step === 'brief', null, { timeout: 10000 }); last = ''; continue;
        }
        if (s.over) { done = true; break; }
        if (s.wave && !s.result) {
          // Once the coach lets go, resume each new sighting just as a player
          // would. After a quiet interval both waves can trigger a tactical pause.
          if (s.paused) { await page.tap('[data-cmd=mode]'); continue; }
          if (!shown && !s.text) {
            // The HUD updates on the next render after the simulation drops its cue.
            await page.waitForFunction(() => {
              const world = window.game.scene.getScene('world');
              return !world.coach?.text && document.querySelector('#combat .coach').hidden;
            }, null, { timeout: 5000 });
            shown = true;
            await page.screenshot({ path: `/tmp/first-${w}-wave.png` });
          }
          await page.evaluate(lose => { const W = window.game.scene.getScene('world'); if (lose) W.sim.finish('lose'); else window.__steady(W.sim); }, brent && !retried && shown);
        }
        if (!s.text || s.result) continue;
        if (s.text !== last) {
          if (process.env.TRACE) console.log(w, s.part, s.text);
          await page.waitForTimeout(process.env.SHOTS ? 700 : 250); last = s.text; seen.push(`${s.part}: ${s.text}`);
          if (process.env.SHOTS) await page.screenshot({ path: `/tmp/first-${w}-${String(seen.length).padStart(2, '0')}.png` });
          if (s.rise && process.env.SHOTS) for (let i = 0; i < 9; i++) { await page.waitForTimeout(400); await page.screenshot({ path: `/tmp/first-${w}-rise${i}.png` }); }
        }
        if (!process.env.SLOW) await page.evaluate(p => { window.game.scene.getScene('world').speed = [5,9,11,12].includes(p) ? 1 : 3; }, s.part);
        const n = await state(); if (n.text !== last || n.busy) continue;
        if (n.bar) (n.part === 5 ? points : heats).push(n.bar);
        if (n.first != null) check(n.first > 3, `the first walk goes right on screen: ${n.first}`);
        // the Bastion has no card before it is up (counted while time is stopped: running, the cards can be a frame behind)
        if (n.paused) cards.add(`${n.part < 5 || n.rise ? 'before' : 'after'}${n.cards}`);
        if (n.part === 3) report = n;
        const inView = m => m.tap.x > 4 && m.tap.x < w - 4 && m.tap.y > m.top && m.tap.y < m.foot;
        if (n.part === 6 && n.pickup) {
          // One player plans the pickup. The other taps the salvage while time runs.
          if (crate++) continue;
          check(!n.paused, 'the salvage prompt leaves time running');
          if (!brent) {
            await page.tap('[data-cmd=mode]');
            if (n.sel !== 'Kestrel') await page.tap('[data-cmd=card0]');
          }
          const m = await state(); check(inView(m), `crate in view: ${JSON.stringify(m)}`);
          await page.tap('[data-cmd=pickup]');
          if (!brent) await page.tap('[data-cmd=mode]');
          continue;
        }
        if (n.part === 7 && !picked) {
          picked = n.sel; check(picked === 'Kestrel', `the Kestrel is the selected mech when the cover part starts: ${picked}`);
          if (brent) { await page.tap('[data-cmd=card1]'); await page.waitForTimeout(800); const m = await state(); check(inView({ ...m, tap: m.cover }), 'barricade in view'); await page.touchscreen.tap(m.cover.x, m.cover.y); await page.tap('[data-cmd=mode]'); await page.waitForTimeout(4000); check((await state()).text.startsWith('The barricade is too low'), 'the coach says the barricade is no use to a Bastion'); continue; }
        }
        if (n.next) { const b = await page.locator('[data-cmd=coachnext]').boundingBox(); check(b.y + b.height <= n.foot + 1, `button clear of the squad bar: ${JSON.stringify([b, n.foot])}`); await page.tap('[data-cmd=coachnext]'); }
        else if (n.btn) await page.tap(`[data-cmd="${n.btn}"]`, { timeout: 20000 }).catch(async e => { if (!(await state()).result) throw e; }); // (the battle can end just before the tap, which hides the buttons)
        else if (n.tap) { if (n.armed) { jump = n; await page.screenshot({ path: `/tmp/first-${w}-jump.png` }); } check(inView(n), `marker in view for "${n.text}": ${JSON.stringify(n)}`); await page.touchscreen.tap(n.tap.x, n.tap.y); }
      }
      await page.waitForTimeout(300); await page.screenshot({ path: `/tmp/first-${w}-end.png` });
      // A victory now opens the interactive debrief, including after a checkpoint retry.
      if (done) {
        const report = page.locator('#mission-debrief');
        await report.locator('#enter').tap();
        const amounts = async () => report.locator('#report').evaluate(el => {
          const sim = window.game.scene.keys.world.sim;
          const values = s => Array.from(el.querySelectorAll(s),b=>Number(b.textContent.replaceAll(',','')));
          const total = key => values('#list .'+key+' b').reduce((a,b)=>a+b,0);
          return {
            score:[sim.taken,sim.dealt], shown:values('#taken').concat(values('#dealt')),
            rows:[total('taken'),total('dealt')], spots:el.querySelectorAll('[data-spot]').length,
            pictures:Array.from(el.querySelectorAll('.member img')).filter(i=>i.naturalWidth).length,
            overflow:el.scrollWidth-el.clientWidth
          };
        });
        await report.locator('#list .member img').first().waitFor();
        const mechs = await amounts();
        const equal = (xs,ys) => xs.length===ys.length && xs.every((x,i)=>Math.abs(x-ys[i])<.04);
        check(equal(mechs.score,mechs.shown) && equal(mechs.rows,mechs.score), 'mech rows match the settled battle');
        check(mechs.pictures===2 && mechs.overflow<2 && mechs.spots>0, JSON.stringify(mechs));
        await page.screenshot({ path: `/tmp/first-${w}-damage.png` });
        await report.locator('[data-by="weapon"]').tap();
        const weapons=await amounts();
        check(Math.abs(weapons.rows[1]-mechs.score[1])<.04, 'weapon totals match damage dealt');
        await report.locator('#list .member').first().tap();
        assert.equal(await report.locator('#list [aria-pressed=true]').count(),1);
        await report.locator('#show-all').tap();
        assert.equal(await report.locator('#show-all').getAttribute('aria-pressed'),'true');
        await report.locator('[data-route=enemies]').tap();
        assert.equal(await report.locator('[data-route=enemies]').getAttribute('aria-pressed'),'true');
        await page.screenshot({ path: `/tmp/first-${w}-damage-all.png` });
        await report.locator('#exit').tap();
        await report.locator('#hangar').waitFor();
      }
      if (!done) console.log(`${w}: stuck`, await page.evaluate(() => { const { sim: s, tst: t, paused } = window.game.scene.getScene('world'); return JSON.stringify({ paused, time: s.time, fast: t.fast, duel: t.duel, units: s.units.filter(u => u.alive).map(u => [u.name, u.x, u.y, u.order, u.guard, u.hp, s.teamSees('player', u), u.weapons.map(w => w.off)]) }); }));
      const r = await page.evaluate(() => { const W = window.game.scene.getScene('world'); return W.tres && { win: W.tres.win, stars: W.tres.stars, taken: W.tres.taken, dealt: W.tres.dealt, sal: W.tres.salvage, max: W.tres.salvageMax, t: W.tres.time }; });
      console.log(`${w}x${h}\n  ` + seen.join('\n  ') + `\n  ${JSON.stringify(r)} cards ${[...cards]} at the report: ${JSON.stringify(report && { hits: report.hits, taken: report.taken, least: report.least })}`);
      check(done && r?.win && (brent || r.stars.every(Boolean)), `finishes with all three stars by following the coach (last seen: ${seen.at(-1)})`);
      assert.deepEqual([...cards].sort(), ['after2', 'before1'], 'the Bastion joins the squad only once it is up');
      const spell = points.length ? (points.at(-1).t - points[0].t) / 1000 : 0, fills = points.map(q => q.fill); console.log(`  ${w}: cooldown bar pointed out for ${spell.toFixed(1)}s, fill ${fills.join(' ')}`);
      check(spell > 5 && points.every(q => q.mark && q.ok) && Math.max(...fills) - Math.min(...fills) > 50, `the cooldown bar is pointed out while it fills: ${JSON.stringify(points)}`);
      check(retried === brent, 'a lost wave can be fought again');
      check(jump && kept?.landed, `Kestrel lands across the wall (armed tap ${!!jump}, landed ${!!kept?.landed})`);
      check(kept.fast >= 2, 'the Bastion fires twice while overcharged');
      check(kept.cooled && !kept.down && kept.rear >= 1, `the Kestrel cools down without shutting down, then lands rear hits: ${JSON.stringify(kept)}`);
      check(heats.length && heats.every(q => q.mark && q.ok), `the heat bar is pointed out: ${JSON.stringify(heats)}`);
      check(report && report.hits >= 3 && report.least > 0.35, 'the turret leaves a mark, and no lost limb');
      errors.push(...await page.evaluate(() => JSON.parse(localStorage.getItem('mc_errors') ?? '[]'))); // caught by the game's own error guard
      assert.deepEqual(errors, []); console.log(`PASS  ${w}x${h}`);
      } finally { await own.close(); }
    }));
    // players who go off script, played straight on the sim: the coach has to lead back to the finish every time
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(fighter); await page.goto(URL + (process.env.WAVES ? '?waves' : '')); await page.waitForFunction(() => window.__Sim);
    const res = await page.evaluate(() => {
      const T = window.__tut, t = T.TUTS.tut0, out = {}, L = (x, y) => ({ x: x + 10, y: y + 14 });
      // ways to fight the attack wave, where the coach says nothing: one call every half second
      const nearest = window.__nearest;
      const FIGHT = {
        steady: window.__steady,
        // the same, from a position: the Kestrel behind the sandbags that face the way they come, until they are busy with the Bastion
        ready(s) {
          const [k, b] = s.player, up = s.enemies.filter(e => e.alive && s.teamSees('player', e)), at = L(8.5, 14.5);
          if (!s.enemies.some(e => e.alive && e.group === 'wave')) return;
          if (k.alive && up.length < 3 && up.every(e => e.kind === 'tank') && !k.hot) { if (s.dist(k, at) > 0.8) { if (!k.path.length) s.orderMove(k, at.x, at.y); return; } if (k.held) s.setHeld(k, false);
            const t = nearest(s, k, up); if (t && b.alive && !s.tooClose(b, s.dist(t, b)) && b.target !== t) s.orderAttack(b, t); if (t && s.dist(b, t) < 11 && s.canUse(b)) s.useAbility(b); return; }
          window.__steady(s);
        },
        // in no hurry: from the same spot, a plain attack order every four seconds and nothing else
        casual(s, j) { if (j % 80 === 0) for (const u of s.player) { const t = u.alive && !u.target?.alive && nearest(s, u, s.enemies.filter(e => e.alive && s.teamSees('player', e))); if (t) s.orderAttack(u, t); } },
        idle() {},
        reckless(s) { for (const u of s.player) if (u.alive && !u.target?.alive) { const t = nearest(s, u, s.enemies.filter(e => e.alive)); if (t) s.orderAttack(u, t); } },
      };
      const b0 = s => s.player[1] ? Math.min(...Object.values(s.player[1].parts).map(p => p.hp / p.max)) : 1;
      const play = mess => {
        const s = new window.__Sim(t.map(), T.tutSquad(t)), st = {}; T.setupTut(s, t, st);
        const [k] = s.player, [gun, tank] = s.enemies, v = { paused: true, selected: [], armed: null };
        let waits = 0, jumps = 0, over = 0, part = 0, step = '', c, own = 0, early = 0, least = 1, hitsAtReport = null; const texts = [];
        // every hit has to take something off the enemy it lands on; and how long each enemy lasts once the squad starts hitting it
        let duds = 0; const from = {}, life = {}, damage = s.damage.bind(s);
        s.damage = (u, n, at, origin) => { const hp = u.hp, was = u.alive; damage(u, n, at, origin); if (!was || u.team !== 'enemy' || !(n > 0)) return; if (u.alive && u.hp >= hp) duds++; from[u.id] ??= s.time; if (!u.alive) life[u.id] = +(s.time - from[u.id]).toFixed(0); };
        const go = (u, p) => s.orderMove(u, p.x, p.y), flag = {}, once = n => !flag[n] && (flag[n] = true);
        for (let i = 0; i < 20 * 420 && !s.over; i++) {
          c = t.coach(s, v, part, st); if (texts.at(-1) !== c.text) texts.push(c.text);
          if (c.part !== part || (c.step ?? '') !== step) {
            part = c.part; step = c.step ?? '';
            if (c.select) v.selected = [c.select];
            if (c.pause) v.paused = true; else if (c.run) v.paused = false;
            if (c.select || c.pause || c.run) c = t.coach(s,v,part,st);
          }
          if (part === 3) hitsAtReport ??= st.hits;
          const b = s.player[1];
          if (!mess({ s, st, k, b, gun, tank, v, L, go, once }, part, i) && i % 10 === 0 && !s.result) {
            if (part === 13) {
              v.paused = false; const m = s.player.filter(u => u.alive)[0];
              if (s.objectives[7].active) { v.selected = [m]; if (m.held) s.setHeld(m, false); if (!m.path.length && s.crates[0]) go(m, nearest(s, m, s.crates)); } else if (c.next) c.next.go();
              if (s.enemies.some(e => e.group === 'wave' && e.alive)) FIGHT.steady(s);
            } else if (part === 6) { v.paused = false; v.selected = [k]; if (c.at && !k.path.length) go(k, c.at); }
            else if (c.next) c.next.go();
            else if (c.btn === 'mode') v.paused = !v.paused;
            else if (c.btn === 'ab0') v.armed = k;
            else if (c.btn === 'stop') s.orderStop(v.selected[0]);
            else if (c.btn === 'vent-0') s.ventHeat(k);
            else if (c.btn === 'pause') { const u=v.selected[0]; if (u.held) waits++; s.setHoldFire(u,!(u.holdFire||u.held)); }
            else if (c.btn === 'ab1') { s.useAbility(b); over++; }
            else if (c.btn) v.selected = [s.player[+c.btn.slice(4)]];
            else if (c.at) { const u = v.selected[0]; if (v.armed) { if (v.paused && v.armed.path.length) s.plan(v.armed, { k: 'ability', x: c.at.x, y: c.at.y }); else s.useAbility(v.armed, c.at.x, c.at.y); v.armed = null; jumps++; } else if ('hp' in c.at) s.orderAttack(u, c.at); else go(u, c.at); }
          }
          if (!v.paused) {
            s.step(); t.track(s, st);
            if (b && !st.salvo && tank.alive && Math.hypot(b.x - tank.x, b.y - tank.y) <= s.sight(b)) own++;
            if (part < 5) early += s.events.filter(q => q.e === 'fire' && q.u.name === 'Bastion').length;
            if (part < 13) least = Math.min(least, ...Object.values(k.parts).map(p => p.hp / p.max)); s.events.length = 0;
          }
        }
        const r = T.grade(s, t, st); return { ...(r.win ? {} : { stuck: JSON.stringify([s.units.filter(u => u.alive).map(u => [u.name, u.x - 10, u.y - 14, u.order, u.path.length, u.held, u.shutdown, u.target?.name, u.hp]), s.crates.map(c => [c.x - 10, c.y - 14])]) }), win: r.win, stars: r.stars, ratio: +r.ratio.toFixed(1), t: Math.round(r.time), own, early, cov: `${s.cov.blocked - (st.cov?.blocked ?? 0)}/${s.cov.shots - (st.cov?.shots ?? 0)}`, hits: hitsAtReport, least: +least.toFixed(2), duds, life: Object.values(life).join(), seen: [st.first ?? '-', st.turned ? 'turned' : '-', st.landed ? 'landed' : '-', st.fast ?? 0, st.cooled ? 'cooled' : '-', st.rear ?? 0].join(), jumps, over, waits, down: !!st.down, lost: r.lesson.v, sal: `${r.salvage}/${r.salvageMax}`, landed: !!st.landed, bas: +(b0(s)).toFixed(2), part, coach: c.text };
      };
      // the wave on its own, from the checkpoint a lost fight goes back to
      const waves = {}; { const s = new window.__Sim(t.map(), T.tutSquad(t)), st = {}; T.setupTut(s, t, st); window.__mark = null; play((x, p) => { window.__mark ??= x.st.mark; return p === 13 && (x.s.finish('lose'), true); }); }
      for (const [n, f] of Object.entries(FIGHT)) { waves[n] = []; for (let i = 0; i < 20; i++) {
        const s = new window.__Sim(t.map(), T.tutSquad(t)), st = {}; T.setupTut(s, t, st); T.retryFrom('tut0', { mark: window.__mark }); T.takeCheckpoint(s, t, st);
        const d0 = s.dealt, t0 = s.taken, at = s.time; st.ready = true;
        if (n === 'ready' || n === 'casual') { s.orderMove(s.player[0], L(8.5, 14.5).x, L(8.5, 14.5).y); st.eta = 12; } else st.eta = 0;
        for (let j = 0; j < 20 * 240 && !s.over; j++) { if (j % 10 === 0 && !s.result) f(s, j); s.step(); t.track(s, st); s.events.length = 0; if (s.objectives[6].done) st.finish = true; }
        const g = T.grade(s, t, st); waves[n].push({ r: s.result, lost: g.lesson.v, up: s.player.filter(u => u.alive).length, dealt: Math.round(s.dealt - d0), taken: Math.round(s.taken - t0), all: +g.ratio.toFixed(1), t: Math.round(s.time - at), left: s.result ? '' : JSON.stringify(s.units.filter(u => u.alive).map(u => [u.name, u.x - 10 | 0, u.y - 14 | 0, u.order, u.target?.name, Math.round(u.hp), u.held, u.weapons.map(w => !w.off)])) });
      } }
      if (new URLSearchParams(location.search).has('waves')) return { waves };
      for (let n = 0; n < 20; n++) out['script' + n] = play(() => false);
      out.wrongSpot = play((x, p, i) => { if (i === 1 || i === 41) { x.go(x.k, x.L(3, 25)); x.v.paused = false; return true; } });
      out.turretFirst = play((x, p, i) => { if (i === 1) { x.go(x.k, x.L(16, 20)); x.v.paused = false; return true; } });
      out.runsFromTurret = play((x, p) => { if (p === 2 && !x.v.paused && x.s.dist(x.k, x.gun) < 7 && x.once('run')) { x.go(x.k, x.L(8, 25)); return true; } });
      out.straightToTank = play((x, p, i) => { if (i === 1) { x.s.orderAttack(x.k, x.tank); x.v.paused = false; return true; } return i < 1000; });
      out.sitsByTurret = play((x, p, i) => { if (p === 2 && !x.v.paused && x.once('sit')) { x.go(x.k, x.L(20, 17)); return true; } });
      out.chargesTank = play((x, p) => { if (p === 4 && !x.v.paused && x.once('charge')) { x.s.orderAttack(x.k, x.tank); return true; } });
      out.standsOnHatch = play((x, p) => { if (p === 5 && !x.b && x.once('hatch')) { x.go(x.k, x.s.map.hatch); return true; } });
      out.bastionFetches = play((x, p) => { if (p === 6) { x.v.paused = false; const c = x.s.crates[0]; if (c && !x.b.path.length) x.go(x.b, c); return true; } });
      let lazy = 0; out.staysInTheOpen = play((x, p) => { if (p === 7 && lazy < 20 * 40) { lazy++; if (x.once('open')) x.go(x.k, x.L(18, 6)); x.v.paused = false; return true; } });
      let slow = 0; out.ignoresTheFlanker = play((x, p) => { if (p === 8 && slow < 20 * 25) { slow++; x.v.paused = false; return true; } });
      out.leavesCover = play((x, p) => { if (p === 7 && !x.v.paused && x.s.dist(x.k, x.L(13.5, 5.5)) < 0.5 && x.once('leave')) { x.go(x.k, x.L(6, 3)); return true; } });
      out.spotterLeaves = play((x, p) => { if (p === 5 && x.b && !x.v.paused && x.once('left')) { x.go(x.k, x.L(9.5, 24)); return true; } });
      out.bastionAway = play((x, p) => { if (p === 5 && x.b && x.once('away')) { x.go(x.b, x.L(18, 25)); return true; } });
      const wall = x => x.L(8, 4);
      out.farFromTheTank = play((x, p, i) => { if (p === 9 && x.once('far')) { x.go(x.k, wall(x)); x.v.paused = false; return true; } });
      out.jumpsAstray = play((x, p) => { if (p === 9 && x.st.raid && x.once('stray')) { x.s.useAbility(x.k, x.L(12, 4).x, x.L(12, 4).y); x.v.paused = false; return true; } });
      let feet = 0; out.walksToTheTank = play((x, p) => { if (p === 9 && x.st.raid && feet++ < 20 * 40) { if (x.once('walk')) x.s.orderAttack(x.k, x.st.tank); x.v.paused = false; return true; } });
      let idle = 0; out.ignoresTheTank = play((x, p) => { if (p === 9 && x.st.raid && idle++ < 20 * 60) { x.v.paused = false; return true; } });
      out.overchargesEarly = play((x, p) => { if (p === 9 && x.st.raid && x.once('early')) { x.s.useAbility(x.b); return true; } });
      let never = 0; out.neverOvercharges = play((x, p) => { if (p === 10 && x.st.met && never++ < 20 * 80) { x.v.paused = false; return true; } });
      // the enemy mech right at the Bastion's feet, under its missiles' minimum range: the coach gets it out of there
      out.crowded = play((x, p) => { const m = x.st.mech; if (p === 10 && x.st.fast >= 2 && m.alive && x.once('crowd')) { x.s.setHeld(x.k, true); m.x = m.px = x.b.x + 2; m.y = m.py = x.b.y; m.speed = 0.001; } return false; });
      let hot = 0; out.neverWaits = play((x, p) => { if (p === 11 && x.st.hot && hot++ < 20 * 60) { x.v.paused = false; return true; } });
      let stay = 0; out.neverFlanks = play((x, p) => { if (p === 12 && stay++ < 20 * 80) { if (x.once('front')) x.s.orderAttack(x.k, x.st.boss); x.v.paused = false; return true; } });
      let shy = 0; out.keepsTheKestrelAway = play((x, p) => { if (p === 11 && x.st.brawl && shy++ < 20 * 70) { if (x.once('shy')) x.go(x.k, x.L(18, 5)); x.v.paused = false; return true; } });
      out.jumpsBehindIt = play((x, p) => { if (p === 12 && x.s.canUse(x.k) && x.once('hop')) { const w = x.st.boss; x.s.useAbility(x.k, w.x - Math.cos(w.torso) * 2, w.y - Math.sin(w.torso) * 2); x.v.paused = false; return true; } });
      // Brent's run (2026-12-23): the Bastion is the selected mech when the cover part starts, so it goes to the barricade first
      let first = 0; out.bastionTakesTheCover = play((x, p) => {
        if (p !== 7 || first > 20 * 25) return false;
        if (x.once('bastion')) x.go(x.b, x.L(13.5, 5.5));
        first++; x.v.paused = false; return true;
      });
      out.bastionTakesItKestrelNeverDoes = play((x, p) => {
        if (p !== 7) return false;
        if (x.once('bastion')) x.go(x.b, x.L(13.5, 5.5));
        if (!x.b.path.length && x.once('shoot')) for (const u of [x.b, x.k]) x.s.orderAttack(u, x.st.one);
        x.v.paused = false; return true;
      });
      // shoots whatever is in sight with everything it has, and only listens to the coach when there is nothing to shoot
      out.onlyShoots = play((x, p, i) => {
        const e = x.s.enemies.find(e => e.alive && x.s.teamSees('player', e)); if (!e || p === 3) return false;
        for (const u of [x.k, x.b]) if (u && !u.rise && u.target !== e) x.s.orderAttack(u, e);
        x.v.paused = false; return i % 200 !== 0 || p !== 4;
      });
      // other ways to get there that the coach never asks for
      out.shootsThroughTheGap = play((x, p) => { if (p !== 4 || !x.tank.alive) return false; x.v.paused = false; if (x.once('gap')) x.go(x.k, x.L(11.9, 10.5)); if (!x.k.path.length && x.once('fire')) x.s.orderAttack(x.k, x.tank); return true; });
      out.tankFirst = play((x, p, i) => { if (i === 1) x.go(x.k, x.L(11.9, 10.5)); if (!x.tank.alive || i > 20 * 90) return false; x.v.paused = false; if (!x.k.path.length && x.once('fire')) x.s.orderAttack(x.k, x.tank); return true; });
      out.coverBehindTheWall = play((x, p) => { if (p !== 7) return false; if (x.once('w')) x.go(x.k, x.L(12.5, 8.5)); x.v.paused = false; return true; });
      out.shootsTheLightTanks = play((x, p) => { const e = [x.st.one, x.st.two].find(e => e?.alive); if ((p !== 7 && p !== 8) || !e) return false; for (const u of [x.k, x.b]) if (u.target !== e) x.s.orderAttack(u, e); x.v.paused = false; return true; });
      out.walksRoundTheWall = play((x, p) => { if (p !== 9 || !x.st.raid) return false; if (x.k.target !== x.st.tank) x.s.orderAttack(x.k, x.st.tank); x.v.paused = false; return true; });
      // a patrol never arrives anywhere: the coach has to be able to go on, and to take the mech off it again
      const loops = new Set(); out.patrols = play((x, p) => { if ([1, 4, 7, 12].includes(p) && !loops.has(p) && x.k.path.length > 0 && !x.v.paused) { loops.add(p); x.s.loopHere(x.k); return true; } });
      return { ...out, waves };
    });
    for (const [n, w] of Object.entries(res.waves ?? {})) console.log(n, w.map(q => `${q.r}/${q.up} ${q.lost} ${q.dealt}:${q.taken} ${q.all}x ${q.t}s${q.left}`).join(' | '));
    if (process.env.WAVES) return;
    const { waves, ...runs } = res;
    for (const [n, r] of Object.entries(runs)) { console.log(n, JSON.stringify(r)); check(r.win, `${n} still finishes`); check(!r.duds, `${n}: every hit on an enemy counts (${r.duds} did nothing)`); check(r.least >= 0.39, `${n}: the Kestrel never loses a limb`); check(n === 'straightToTank' || r.hits == null || r.hits >= 3, `${n}: the turret has landed its hits before the report`); }
    // the wave is a real fight, so luck can cost a star now and then
    let gold = 0; for (const [n, r] of Object.entries(res)) if (n.startsWith('script')) { if (r.stars.every(Boolean)) gold++; check(r.sal === '370/370', `${n} can collect every wreck's salvage: ${r.sal}`); assert.deepEqual([r.own, r.early], [0, 0], 'Bastion needs a spotter for the first volley and never fires before its part'); }
    check(gold >= 17, `good play earns three stars nearly every time: ${gold} of 20`);
    // Both mechs now start with full armor. Active defense should comfortably
    // earn the <35% loss star, with idle play missing it by a clear margin.
    const lost = n => res.waves[n].reduce((a,q) => a + parseInt(q.lost), 0) / res.waves[n].length;
    const active = lost('steady'), idle = lost('idle');
    check(active < 32 && idle > 35 && idle - active >= 20,
      `wave armor lost: ${active}% with active defense, ${idle}% idle`);
    check(res.waves.idle.every(q => q.r), 'an unarmed attacker cannot stall the wave inside missile range');
    // without the Kestrel looking, the Bastion on the hatch has nothing to shoot at, and it sees nothing until it is up
    const alone = await page.evaluate(() => {
      const T = window.__tut, t = T.TUTS.tut0, s = new window.__Sim(t.map(), T.tutSquad(t)), st = {}; T.setupTut(s, t, st); const [k] = s.player;
      k.x = k.px = 18.5; k.y = k.py = 24.2; k.torso=k.face=-Math.PI/2; s.updateVision(); t.coach(s, { paused: true, selected: [k] }, 4, st).next.go();
      s.enemies[0].alive = false; k.x = k.px = 28; k.y = k.py = 39; s.updateVision(); const at = Math.floor(s.map.hatch.y) * s.map.w + Math.floor(s.map.hatch.x), dark = s.vis[at], squad = s.player.length;
      for (let i = 0; i < 700; i++) s.step(); return { dark, squad, after: s.player.length, sees: s.teamSees('player', s.enemies[1]), dealt: s.dealt };
    });
    assert.deepEqual(alone, { dark: 0, squad: 1, after: 2, sees: false, dealt: 0 });
    assert.deepEqual(errors, []); console.log('PASS  off-script play still finishes');
  } finally { await browser.close(); }
})().catch(e => { console.error('FAIL', e.stack); process.exit(1); });
