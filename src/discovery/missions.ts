import { simulatorCard } from '../rangePanel';
import { campaign } from '../campaign';
import { loadStars, nextTraining, TUT_LIST, type TutDef, type TutId } from '../tutorials';
import { garageLabels, glyph, progressHeading } from './details';
import { activeIds, designName, missionCount } from './project';
import kestrel from '../debrief/kestrel.png';
import bastion from '../debrief/bastion.png';

// Players who have already flown a campaign mission keep their existing access.
export function missionAccess() {
  const next = nextTraining();
  return { next, locked: !!next && campaign().missions === 0 };
}

const objectives: Record<TutId, string> = {
  repair: 'Park Kestrel on the plate to restore armor.',
  garage: 'Open the garage and collect the salvage.',
  terminal: 'Operate a garage shutter from the marked tile.',
  checkpoint: 'Test the alarm at the canal checkpoint.',
  fortress: 'Try the canal crossing and its fortress gate.',
  gateDrill: 'Defend the gate against two waves with an issued squad.',
  tut0: 'Take command of Kestrel and scout the scrapyard.',
  tut1: 'Coordinate Kestrel and Bastion to bring a stranded Warden home.',
  tutAir: 'Hunt the patrols and ambush the Warlord before it reaches the crossing.',
  tut2: 'Turn Bastion to line up shots on the turrets.',
  tut3: 'Use cover to stop a tank assault and protect your flank.',
  tut4: 'Use the wall to shield your squad as you take out two tanks.',
  tut5: 'Draw the Warlord’s fire and slip behind it with Kestrel.',
  tut6: 'Disable the Raiders’ weapons before they can bring down Warden.',
  tut7: 'Slip past a patrol, secure the data core and get out.',
  tut8: 'Combine all three mech abilities to break through the defenses.',
  tut9: 'Choose your route and secure two objectives before extracting.',
};

function trainingCard(t: TutDef) {
  const mech = t.id==='tut1' ? bastion : t.squad[0].c === 'Kestrel' || !t.squad.some(m=>m.c==='Bastion') ? kestrel : bastion;
  return `<section class="s3-deploy training-card">
    <h3>${glyph('training')}Training <small>Mission ${t.n} of ${TUT_LIST.length}</small></h3>
    <div class="training-scene" aria-hidden="true"><img alt="" src="${mech}"></div>
    <div class="training-copy"><b>${t.title}</b><p>${objectives[t.id]}</p></div>
    <button class="go" data-a="training" data-v="${t.id}">View briefing</button>
  </section>`;
}

export function missionSheet(go:string) {
  const c = campaign(), active = activeIds();
  const project = active.length ? `<button data-a="research" class="s3-job">
      <span class="s3-line">${progressHeading(active[0])}</span>
      <b>${designName(active[0])}${active.length > 1 ? ' + ' + (active.length-1) : ''}</b>
      <span>Time remaining · ${missionCount(c.projects![active[0]])}</span></button>` : '';
  const { next, locked } = missionAccess();
  // The old second exercise awarded stars without unlocking Warden. Keep
  // those stars and any later progress, with a way back to the new rescue.
  const stars = loadStars();
  const missingRescue = next && stars.tut0 && stars.tut1 && !c.crossingBanked &&
    !c.roster.some(m => m.chassis === 'Warden');
  const campaignCard = `<section class="s3-deploy">
    <h3>${glyph('campaign')}Campaign · Mission ${c.missions+1}</h3>
    <b>Dustline</b><p>Recover salvage in town to repair your squad and research weapons.</p>
    ${go}
  </section>`;
  const training = next ? trainingCard(next) : `<div class="training-replay">
    <h3>${glyph('check')}Training complete</h3>
    <select aria-label="Mission to replay">${TUT_LIST.map(t=>`<option value="${t.id}">${t.title}</option>`).join('')}</select>
    <button data-a="training">Replay</button>
  </div>`;
  return `<div class="sheet garage-page s3-missions">
    <div class="hd"><h2>${garageLabels.missions}</h2></div>
    ${locked ? training : campaignCard + training}
    ${missingRescue ? `<button class="s3-mode" data-a="replay-crossing">${glyph('training')}<span><b>Rescue Warden</b><span class="mode-description">Play the new second training mission to bring Warden home.</span></span>${glyph('next')}</button>` : ''}
    ${stars.tut0 ? `<button class="s3-mode" data-a="gate-drill">${glyph('training')}<span><b>Hold the Gate · Practice</b><span class="mode-description">${objectives.gateDrill}</span></span>${glyph('next')}</button>` : ''}
    ${simulatorCard()}
    ${locked ? `<p id="training-lock">Finish training to unlock the campaign.</p>
      <button class="s3-mode" data-a="deploy" disabled aria-describedby="training-lock">
        ${glyph('campaign')}<span><b>Campaign</b><span class="mode-description">Deploy your squad and earn salvage.</span></span>
        ${glyph('lock')}</button>` : ''}
    ${project}
  </div>`;
}
