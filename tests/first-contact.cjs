// First contact (the first training encounter), played on a portrait phone with real taps, doing only what the coach says.
// Build, run `npx vite preview --port 4173`, then `node tests/first-contact.cjs`. Screenshots go to /tmp/first-*.png.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  try {
    for (const [w, h] of [[390, 844], [375, 667], [320, 568]]) {
      const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto('http://localhost:4173/'); await page.tap('[data-a="training"]');
      await page.tap('#sbx [data-a="tut0"]'); await page.waitForSelector('#sbx [data-a="go"]');
      await page.waitForTimeout(900); await page.screenshot({ path: `/tmp/first-${w}-brief.png` });
      await page.tap('#sbx [data-a="go"]'); await page.waitForSelector('#combat .coach:not([hidden])');
      const seen = []; let last = '', done = false;
      const state = () => page.evaluate(() => {
        const W = window.game.scene.getScene('world'), c = W.coach;
        const r = { over: !!document.querySelector('#sbx .hero'), result: W.sim.result, t: W.sim.time };
        if (!c) return r;
        const cam = W.cameras.main, box = document.querySelector('canvas').getBoundingClientRect(), k = box.width / cam.width;
        let tap = null;
        if (c.at) {
          const o = W.toWorldPx(0, 0), at = c.at, s = { x: (at.x - at.y) * 32 + 56 * 32 + 64, y: (at.x + at.y) * 16 + 160 - ('hp' in at ? 26 : 0) };
          tap = { x: (s.x - o.x) * cam.zoom * k + box.left, y: (s.y - o.y) * cam.zoom * k + box.top };
        }
        return { ...r, part: c.part, text: c.text, btn: c.btn, tap, paused: W.paused, top: document.querySelector('.coach').getBoundingClientRect().bottom, foot: document.querySelector('#combat footer').getBoundingClientRect().top };
      });
      for (let i = 0; i < 160 && !done; i++) {
        await page.waitForTimeout(250);
        const s = await state();
        if (s.over) { done = true; break; }
        if (!s.text) continue;
        if (s.text !== last) {
          await page.waitForTimeout(900); last = s.text; seen.push(`${s.part}: ${s.text}`);
          await page.screenshot({ path: `/tmp/first-${w}-${String(seen.length).padStart(2, '0')}.png` });
        }
        const n = await state(); if (n.text !== last) continue;
        if (n.part === 4) {
          // on their own: stop time, pick the Kestrel, tap the crate, run it
          if (n.sent) continue;
          if (!(await page.evaluate(() => window.__sent))) {
            await page.waitForTimeout(700);
            await page.tap('[data-cmd=mode]'); await page.tap('[data-cmd=card0]'); await page.waitForTimeout(200);
            const m = await state(); assert(m.tap.y > m.top && m.tap.y < m.foot, `crate in view: ${JSON.stringify(m)}`);
            await page.touchscreen.tap(m.tap.x, m.tap.y); await page.waitForTimeout(200); await page.screenshot({ path: `/tmp/first-${w}-crate.png` });
            await page.tap('[data-cmd=mode]'); await page.evaluate(() => { window.__sent = true; });
          }
          continue;
        }
        if (n.btn) await page.tap(`[data-cmd="${n.btn}"]`);
        else if (n.tap) {
          assert(n.tap.x > 4 && n.tap.x < w - 4 && n.tap.y > n.top && n.tap.y < n.foot, `marker in view for "${n.text}": ${JSON.stringify(n)}`);
          await page.touchscreen.tap(n.tap.x, n.tap.y);
        }
      }
      console.log(`${w}x${h}\n  ` + seen.join('\n  '));
      await page.waitForTimeout(300); await page.screenshot({ path: `/tmp/first-${w}-end.png` });
      const r = await page.evaluate(() => { const W = window.game.scene.getScene('world'); return W.tres && { win: W.tres.win, stars: W.tres.stars, taken: W.tres.taken, dealt: W.tres.dealt, sal: W.tres.salvage, max: W.tres.salvageMax, t: W.tres.time }; });
      console.log(' ', JSON.stringify(r));
      assert(done && r?.win && r.stars.every(Boolean), 'finishes with all three stars by following the coach');
      assert.deepEqual(errors, []); console.log(`PASS  ${w}x${h}`);
      await page.close();
    }
    // a player who goes off script: the coach has to lead back to the finish every time
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://localhost:4173/'); await page.waitForFunction(() => window.__Sim);
    const res = await page.evaluate(() => {
      const T = window.__tut, t = T.TUTS.tut0, out = {};
      const play = mess => {
        const s = new window.__Sim(t.map(), T.tutSquad(t)), st = {}; T.setupTut(s, t, st);
        const [k, b] = s.player, v = { paused: true, selected: [k] }; let part = 0, c, calls = 0; let own = 0, early = 0; const cx = { s, k, b, v, L: (x, y) => ({ x: x + 10, y: y + 14 }) };
        const go = (u, p) => s.orderMove(u, p.x, p.y);
        for (let i = 0; i < 20 * 240 && !s.over; i++) {
          c = t.coach(s, v, part); if (c.part !== part) { part = c.part; if (c.pause) v.paused = true; }
          if (mess(cx, part, i, go)) continue;
          if (i % 10 === 0 && !s.result) { calls++;
            if (part === 4) { v.paused = false; if (c.at && !k.path.length) go(k, c.at); }
            else if (c.btn === 'mode') v.paused = !v.paused;
            else if (c.btn) v.selected = [s.player[+c.btn.slice(4)]];
            else if (c.at) { const u = v.selected[0]; if ('hp' in c.at) s.orderAttack(u, c.at); else go(u, c.at); } }
          if (!v.paused) { s.step(); t.track(s, st); const e = s.enemies[0]; if (e.alive && Math.hypot(b.x - e.x, b.y - e.y) <= s.sight(b)) own++; if (part < 3) early += s.events.filter(q => q.e === 'fire' && q.u === b).length; s.events.length = 0; }
        }
        const r = T.grade(s, t, st); return { win: r.win, stars: r.stars, t: Math.round(r.time), own, early, part, coach: c.text, tank: s.enemies[0].hp, k: [k.x, k.y], b: [b.x, b.y], sel: v.selected.length };
      };
      out.script = play(() => false);
      out.wrongSpot = play((x, p, i, go) => { if (i === 1 || i === 41) { go(x.k, x.L(3, 18)); x.v.paused = false; return true; } });
      out.bastionFirst = play((x, p, i, go) => { if (i === 1) { go(x.b, x.L(12, 12.5)); go(x.k, x.L(9.5, 10.5)); x.v.paused = false; return true; } });
      let left = false; out.spotterLeaves = play((x, p, i, go) => { if (p === 3 && !left && !x.v.paused) { left = true; go(x.k, x.L(9.5, 20)); return true; } });
      let sent = false; out.bastionAway = play((x, p, i, go) => { if (p === 3 && !sent) { sent = true; go(x.b, x.L(15, 20)); return true; } });
      return out;
    });
    console.log(JSON.stringify(res));
    for (const [n, r] of Object.entries(res)) assert(r.win, `${n} still finishes`);
    assert.deepEqual([res.script.own, res.script.early], [0, 0], 'the Bastion never sees the tank itself, and never fires before the Kestrel spots it');
    // and without the Kestrel, the Bastion on its marker has nothing to shoot at
    const alone = await page.evaluate(() => { const T = window.__tut, t = T.TUTS.tut0, s = new window.__Sim(t.map(), T.tutSquad(t)); T.setupTut(s, t, {}); const b = s.player[1]; s.orderMove(b, 23, 29); for (let i = 0; i < 600; i++) s.step(); return { sees: s.teamSees('player', s.enemies[0]), dealt: s.dealt }; });
    assert.deepEqual(alone, { sees: false, dealt: 0 });
    assert.deepEqual(errors, []); console.log('PASS  off-script play still finishes');
  } finally { await browser.close(); }
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
