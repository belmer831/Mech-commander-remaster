// Headless checks for where hits land and what losing an arm or leg does.
// Build, run `npx vite preview --port 4173`, then `node tests/limb-damage.cjs` (screenshot goes to /tmp/limb-*.png).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => { errs.push(e.message); console.log('ERR', e.message); });
  await p.goto('http://localhost:4173/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await require('./training-progress.cjs')(p);
  await p.click('[data-a=missions]'); await p.click('[data-a="deploy"]'); await p.waitForTimeout(300); await p.evaluate(() => window.game.scene.getScene('world').setPaused(false)); // levels open in Plan
  await p.waitForTimeout(1500);
  const out = [];
  const rec = (name, pass, detail) => out.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
  // 1. hit odds: 20,000 one-point hits on a mech with huge armor, counted by location
  const odds = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), u = W.sim.player[0], saved = JSON.parse(JSON.stringify(u.parts));
    for (const l in u.parts) u.parts[l].hp = u.parts[l].max = 1e9;
    const n = {}, N = 20000;
    for (let i = 0; i < N; i++) { const before = Object.fromEntries(Object.entries(u.parts).map(([l, q]) => [l, q.hp])); W.sim.damage(u, 1); for (const l in u.parts) if (u.parts[l].hp < before[l]) n[l] = (n[l] || 0) + 1; }
    u.parts = saved; u.hp = Object.values(saved).reduce((a, q) => a + q.hp, 0);
    return Object.fromEntries(Object.entries(n).map(([l, c]) => [l, c / N]));
  });
  const near = (a, b) => Math.abs(a - b) < 0.015;
  rec('Hit odds are torso 25%, arms 20%, legs 17.5%', near(odds.t, 0.25) && near(odds.la, 0.2) && near(odds.ra, 0.2) && near(odds.ll, 0.175) && near(odds.rl, 0.175),
    Object.entries(odds).map(([l, v]) => `${l} ${(v * 100).toFixed(1)}%`).join(', '));
  // 2. chew through the Warden's right arm: its autocannon goes offline, the mech lives, the squad hears about it
  const arm = await p.evaluate(async () => {
    const W = window.game.scene.getScene('world'), U = window.game.scene.getScene('ui'), u = W.sim.player[0];
    const toasts = []; const orig = U.toast.bind(U); U.toast = t => { toasts.push(t); return orig(t); };
    let n = 0; while (u.parts.ra.hp > 0 && n < 5000) { const saveT = u.parts.t.hp; W.sim.damage(u, 3); if (u.parts.ra.hp > 0) u.parts.t.hp = saveT; u.parts.la.hp = u.parts.la.max; u.parts.ll.hp = u.parts.ll.max; u.parts.rl.hp = u.parts.rl.max; u.parts.t.hp = u.parts.t.max; n++; }
    const evs = W.sim.events.slice(); W.handleEvents(); W.sim.events.length = 0;
    return { name: u.name, alive: u.alive, ra: u.parts.ra.hp, ac: u.weapons.filter(w => w.loc === 'ra').map(w => ({ n: w.short, off: w.off })), others: u.weapons.filter(w => w.loc !== 'ra').every(w => !w.off), limb: evs.some(e => e.e === 'limb' && e.loc === 'ra'), toasts };
  });
  rec('Right arm destroyed takes its autocannon offline', arm.ra === 0 && arm.ac.length > 0 && arm.ac.every(w => w.off) && arm.others, `arm ${arm.ra}, ${JSON.stringify(arm.ac)}, other guns working ${arm.others}`);
  rec('Mech survives losing an arm', arm.alive, `alive ${arm.alive}`);
  rec('Squad gets a toast naming the part and the gun', arm.toasts.some(t => /right arm destroyed, AC offline/.test(t)), JSON.stringify(arm.toasts));
  // smoke from the stump: a thicker plume for the first seconds after the arm goes, thinner after
  const puffs = (tint) => p.evaluate(tint => window.game.scene.getScene('world').children.list.filter(o => o.texture?.key === 'puff' && o.tintTopLeft === tint).length, tint);
  await p.evaluate(() => { const W = window.game.scene.getScene('world'), v = W.views.find(q => q.u === W.sim.player[0]); W.cameras.main.centerOn(v.low.x, v.low.y - 30); });
  // Sample after the effects are rendered, independent of the device frame rate.
  await p.waitForFunction(() => game.scene.keys.world.children.list.filter(o => o.texture?.key === 'puff' && o.tintTopLeft === 0x5a5550).length >= 3);
  const fresh = await puffs(0x5a5550); await p.screenshot({ path: '/tmp/limb-smoke.png' });
  await p.evaluate(() => { const W = window.game.scene.getScene('world'), u = W.sim.player[0]; W.limbAt.set(u.id, { ra: W.time.now - 10000 }); });
  await p.waitForFunction(() => {
    const smoke = game.scene.keys.world.children.list.filter(o => o.texture?.key === 'puff');
    return smoke.some(o => o.tintTopLeft === 0x3a3633) && !smoke.some(o => o.tintTopLeft === 0x5a5550);
  });
  const late = await puffs(0x5a5550), wisp = await puffs(0x3a3633);
  rec('Fresh stump smokes, then settles to a thin wisp', fresh >= 3 && late === 0 && wisp >= 1, `${fresh} thick puffs while fresh; after 10s ${late} thick, ${wisp} thin`);
  await p.evaluate(() => { const W = window.game.scene.getScene('world'); W.selected = [W.sim.player[0]]; });
  await p.waitForTimeout(400); await p.screenshot({ path: '/tmp/limb-arm.png' });
  // the mech's squad card (the weapon strip folded into the cards when the HUD became one row)
  const strip = await p.evaluate(() => { const U = window.game.scene.getScene('ui'); return [0, 1, 2].map(j => U.texts[`cc${j}`]).filter(t => t.visible).map(t => t.text); });
  rec('Squad card labels the gun AC OFF', strip.some(t => t === 'AC OFF'), JSON.stringify(strip));
  await p.evaluate(() => { window.game.scene.getScene('ui').sysOpen = true; }); await p.waitForTimeout(300);
  await p.screenshot({ path: '/tmp/limb-panel.png' });
  const st = await p.evaluate(() => window.game.scene.getScene('ui').texts.sysS0.text);
  rec('Expanded panel says OFFLINE for the gun', st === 'OFFLINE', `status "${st}"`);
  await p.evaluate(() => { window.game.scene.getScene('ui').sysOpen = false; });
  // 3. a mech that has lost an arm is not shooting with that arm's gun in a real fight
  const fire = await p.evaluate(() => {
    const W = window.game.scene.getScene('world'), u = W.sim.player[0];
    let fromArm = 0; for (let i = 0; i < 1200; i++) { W.sim.step(); for (const e of W.sim.events) if (e.e === 'fire' && e.u === u && e.w.loc === 'ra') fromArm++; W.sim.events.length = 0; }
    return fromArm;
  });
  rec('Destroyed arm gun never fires', fire === 0, `${fire} shots from the right arm over 1200 ticks`);
  // 4. lost limbs stay visible on the mech: stump textures for the torso (right arm) and legs (left leg)
  const look = await p.evaluate(async () => {
    const W = window.game.scene.getScene('world'), u = W.sim.player[0];
    u.parts.ll.hp = 0; u.parts.t.hp = u.parts.t.max;
    W.cameras.main.centerOn(...(() => { const v = W.views.find(q => q.u === u); return [v.low.x, v.low.y - 30]; })());
    await new Promise(r => setTimeout(r, 400));
    const v = W.views.find(q => q.u === u), other = W.views.find(q => q.u === W.sim.player[1]);
    // A live rig hides its shoulder. Force a fallback draw separately
    // to check both original stump textures on the same damaged units.
    // Let the authored separation finish before probing the attached model.
    v.hunter?.battle(W.sim, u, 1.5, u.face, u.torso, 0, W.zoom);
    const rig = v.hunter?.rig;
    const i = rig?.model.id.R_Shoulder * 16;
    const hidden = rig && Math.hypot(...rig.world.slice(i, i+3)) < .001;
    const models = [v.hunter, other.hunter];
    v.hunter = other.hunter = undefined;
    W.render(0);
    [v.hunter, other.hunter] = models;
    return { hidden, high: v.high.texture.key, low: v.low.texture.key, otherHigh: other.high.texture.key, otherLow: other.low.texture.key };
  });
  rec('Damaged Warden rig hides the right shoulder', look.hidden, look.hidden);
  rec('Lost right arm shows as a stump on the torso sprite', /_x2$/.test(look.high), look.high);
  rec('Lost left leg shows as a stump on the legs sprite', /_x1$/.test(look.low), look.low);
  rec('An undamaged mech keeps its normal sprites', !/_x/.test(look.otherHigh + look.otherLow), `${look.otherHigh}, ${look.otherLow}`);
  await p.screenshot({ path: '/tmp/limb-look.png' });
  rec('No page errors', errs.length === 0, errs.join(' | ') || 'none');
  console.log(out.join('\n'));
  await b.close();
  process.exit(out.some(l => l.startsWith('FAIL')) ? 1 : 0);
})();
