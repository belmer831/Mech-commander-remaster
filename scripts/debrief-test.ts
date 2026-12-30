import { Sim } from '../src/sim';
import { TUTS, tutSquad, setupTut, grade, retryFrom, takeCheckpoint, type TutState } from '../src/tutorials';
import { battleReport } from '../src/debrief/record';
import { campaign, finishFirstContact, unlocked } from '../src/campaign';
import { projectStage, startResearch, advanceResearch, fitOptions } from '../src/discovery/project';

// This test is type-checked by the browser build, without Node type declarations.
function assert(ok: unknown, message: string) {
  if (!ok) throw new Error(message);
}
const t = TUTS.tut0;
function start(state: TutState) {
  const sim = new Sim(t.map(), tutSquad(t));
  setupTut(sim, t, state);
  return sim;
}
const state: TutState = {}, s = start(state), scout = s.player[0], gun = s.enemies[0];
assert(s.battle!.paths.Kestrel.length === 1, 'Start at the deployment position');
s.tally(gun, 5, 'player', scout, 'behind');
s.tally(gun, 7, 'player', scout, 'behind');
s.tally(scout, 4, 'enemy', gun, 'open');
// The compact log merges these shots. The map needs every impact.
assert(s.log.length === 2, 'The existing combat log still groups hits');
assert(s.battle!.hits.length === 3, 'Record individual damage events');
scout.x += 1;
s.step();
assert(s.battle!.paths.Kestrel.length > 1, 'Capture movement');
s.salvage = 10;
state.prep = true;
t.track!(s, state);
const checkpoint = structuredClone(s.battle);
s.tally(scout, 10, 'enemy', gun, 'open');
s.finish('lose');
retryFrom(t.id, state);
const nextState: TutState = {}, retry = start(nextState);
assert(takeCheckpoint(retry, t, nextState), 'Resume the final wave');
assert(JSON.stringify(retry.battle) === JSON.stringify(checkpoint), 'Discard the failed attempt and retain the earlier route');
retry.finish('win');
const report = battleReport(retry, grade(retry, t, nextState), t.ratio);
assert(report.hits.filter(h => !h[7]).reduce((n, h) => n + h[5], 0) === report.grade.dealt, 'Outgoing damage matches the grade');
assert(report.hits.filter(h => h[7]).reduce((n, h) => n + h[5], 0) === report.grade.taken, 'Incoming damage matches the grade');
assert(report.hits[2][8] === gun.id, 'Associate return fire with the firing unit');
assert(report.cells.length === t.map().island!.filter(Boolean).length, 'Include the full island');
const other = TUTS.tut1, ordinary = new Sim(other.map(), tutSquad(other));
setupTut(ordinary, other, {});
assert(!ordinary.battle, 'Other tutorials skip route recording');
assert(!('battle' in JSON.parse(ordinary.save())), 'Ordinary saves have no extra payload');

const c = campaign();
assert(projectStage() === 'hidden' && !startResearch(), 'A new roster needs the recovery first');
assert(retry.salvage === 10 && finishFirstContact(retry) === 10 && finishFirstContact(retry) === null && c.salvage === 10, 'Grant the recovery only once');
assert(!unlocked('drum') && projectStage() === 'ready', 'Do not sell the design as instant research');
assert(['ac','lac','drum','hac'].every(id => !fitOptions(id).length), 'No unresearched guns on the starter Bastion');
assert(fitOptions('lrm').some(o => o.old === 'lrm'), 'The issued launcher can be refitted');
assert(!startResearch() && c.salvage === 10, 'An incomplete recovery cannot fund the guns');
c.salvage = 180;
assert(startResearch() && !startResearch() && c.salvage === 0, 'Charge the project once');
assert(projectStage() === 'active' && !unlocked('drum'), 'Require another mission');
advanceResearch();
advanceResearch();
assert(projectStage() === 'complete' && c.researched.join(',') === 'drum', 'Unlock one design');
assert(finishFirstContact(retry) === null && c.salvage === 0, 'A replay gives no additional salvage');
assert(fitOptions('drum').filter(o => !o.blocked && o.mech.chassis === 'Bastion').length === 2, 'Both arms are eligible');
assert(!startResearch('hac'), 'Insufficient salvage must block a catalog project');
c.salvage = 120;
assert(!startResearch('hac'), 'The full catalog stays closed until the rescue');
c.crossingBanked = true;
assert(startResearch('hac') && !unlocked('hac') && c.salvage === 0, 'Standard designs also cost salvage and take time');
advanceResearch();
assert(unlocked('hac') && !startResearch('hac'), 'Completed designs are permanently available');
console.log('PASS: damage, paths, checkpoint retry, training isolation, S3 recovery, project cost and unlock.');
