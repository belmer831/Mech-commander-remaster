// Headless check: a destroyed mech fires its pilot straight up out of sight; tanks and other vehicles don't.
// Build, run `npx vite preview --port 4173`, then `node tests/pilot-eject.cjs` (frames go to /tmp/eject-*.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await require('./training-progress.cjs')(p);
  await p.click('[data-a=missions]'); await p.click('[data-a="deploy"]'); await p.waitForTimeout(300); await p.evaluate(() => window.game.scene.getScene('world').setPaused(false)); // levels open in Plan
  await p.waitForTimeout(1500);
  const out = [], rec = (name, pass, detail) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
  const pilotY = () => p.evaluate(() => { const pl = window.game.scene.getScene('world').children.getByName('pilot'); return pl ? pl.y : null; });
  const start = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), u = W.sim.player[1], v = W.views.find(q => q.u === u);
    W.cameras.main.centerOn(v.low.x, v.low.y - 120);
    for (const l in u.parts) u.parts[l].hp = 1; let n = 0; while (u.alive && n++ < 500) W.sim.damage(u, 5);
    return { alive: u.alive, y: v.low.y };
  });
  // The reactor drives the pilot directly. Capture visible frames together
  // so screenshot overhead cannot consume the rest of the flight.
  const ys = await p.evaluate(() => new Promise((resolve, reject) => {
    const world = window.game.scene.getScene('world'), positions = [];
    const deadline = performance.now() + 30000;
    const frame = () => {
      if (performance.now() > deadline) return reject(Error('Pilot animation timed out'));
      const pilot = world.children.getByName('pilot');
      if (pilot?.visible) positions.push(pilot.y);
      if (!pilot && positions.length) {
        if (positions.length < 3) return reject(Error('Too few pilot frames'));
        return resolve([positions[0], positions[Math.floor(positions.length / 2)], positions.at(-1)]);
      }
      requestAnimationFrame(frame);
    };
    frame();
  }));
  await p.screenshot({ path: '/tmp/eject-end.png' });
  rec('Pilot pops out of the dying mech', !start.alive && ys[0] !== null && ys[0] < start.y, `mech at y ${Math.round(start.y)}, pilot at ${Math.round(ys[0])}`);
  rec('Pilot climbs and keeps climbing', ys[1] < ys[0] && ys[2] < ys[1] - 100, ys.map(Math.round).join(' -> '));
  rec('Pilot leaves and is cleaned up', (await pilotY()) === null, 'gone after flight');
  const tank = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), t = W.sim.units.find(q => q.kind !== 'mech' && q.alive);
    if (!t) return 'none';
    W.sim.events.length = 0; W.sim.events.push({ e: 'death', u: t }); W.handleEvents(); W.sim.events.length = 0;
    return W.children.getByName('pilot') ? 'ejected' : 'no pilot';
  });
  rec('Non-mech units have no pilot to eject', tank !== 'ejected', tank);
  rec('No script errors', !errs.length, errs.join(' | ') || 'none');
  console.log(out.join('\n')); await b.close();
  process.exit(out.some(l => l.startsWith('FAIL')) ? 1 : 0);
})();
