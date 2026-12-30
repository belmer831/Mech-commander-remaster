import { lab, drills } from './awareness';
import { campaign } from './campaign';
import { rangeName, exercise, targetNames, roostBuilds, type RoostBuild } from './range';
import { finishScore, points } from './rangeScore';
import type { Sim } from './sim';

export interface Run { flight?:{armor:number; down:number; launched:number}; radar?:{shots:number;hits:number}; score?:ReturnType<typeof finishScore>; n: number; win: boolean; time: number; dealt: number; rear: number; taken: number; ps: number; ph: number; es: number; eh: number }
let latest: Run | undefined;
const KEEP = 12;
// Compare runs only with the same terrain, target, conditions and weapons.
let series='';
const key = (id=series) => 'mech-sandbox-runs-'+id;
const soloSeries=(id:RoostBuild)=>'roost-solo-v1-'+id+'-'+roostBuilds[id].loadout.join('.');
const recent=new Map<RoostBuild,Run>();
export function lastFlight(id:RoostBuild) {
  const runs=loadRuns(soloSeries(id));
  return recent.get(id)??runs[runs.length-1];
}

export function resetRuns() {
  for (const k of Object.keys(localStorage)) {
    if (k === 'mech-sandbox-runs' || k.startsWith('mech-sandbox-runs-')) localStorage.removeItem(k);
  }
  recent.clear();
  latest = undefined;
  series='';
}

export function loadRuns(id=series): Run[] { try { const v = JSON.parse(localStorage.getItem(key(id)) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
export function recordRun(s: Sim) {
  if(s.map.watchRadar)return;
  const c=exercise();
  series=c.mission==='roost' && c.solo?soloSeries(c.solo):[...(s.map.awareness?[s.map.awareness,s.pressureCap]:[]),c.mission?'mission-v1-'+c.mission:'practice-v3',c.mission?1:c.targets.length,c.waves??1,c.course,c.mission?c.targets[0]:c.targets.join('.'),c.live,c.fog,c.trial,...(s.roster??[]).map(m=>m.chassis+'-'+m.loadout.join('.'))].join('-');
  const runs = loadRuns(), n = (runs[runs.length - 1]?.n ?? 0) + 1;
  const radar=c.live && c.targets.includes('radar') ? {...s.radarFire} : undefined;
  runs.push({ n, radar, score:finishScore(s,c), win: s.result === 'win', time: s.endTime || s.time, dealt: s.dealt, rear: s.rearDealt, taken: s.taken, ps: s.shots.player, ph: s.hits.player, es: s.shots.enemy, eh: s.hits.enemy });
  latest = runs[runs.length-1];
  if(c.mission==='roost' && c.solo && s.wing){
    const u=s.player[0];
    latest.flight={armor:Math.round(100*u.hp/u.maxHp),launched:s.wing.serial,
      down:s.losses.filter(l=>l.name==='H3 Hummingbird').length};
    recent.set(c.solo,latest);
  }
  try { localStorage.setItem(key(), JSON.stringify(runs.slice(-KEEP))); } catch { /* storage blocked: this run only */ }
}

const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0);
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const ratio = (r: Run) => (r.taken ? r.dealt / r.taken : 0);
// the measures charted, each with how to read it (higher or lower is better) and how to print a value
const MEASURES: { name: string; hint: string; v: (r: Run) => number; f: (v: number) => string; cap?: number }[] = [
  { name: 'Damage dealt per damage taken', hint: 'higher is better', v: ratio, f: v => `${v.toFixed(1)}x` },
  { name: 'Damage from behind', hint: 'share of damage dealt', v: r => pct(r.rear, r.dealt), f: v => `${Math.round(v)}%` , cap: 100 },
  { name: 'Your hit rate', hint: 'hits per shot', v: r => pct(r.ph, r.ps), f: v => `${Math.round(v)}%` , cap: 100 },
  { name: 'Enemy hit rate', hint: 'lower is better', v: r => pct(r.eh, r.es), f: v => `${Math.round(v)}%` , cap: 100 },
  { name: 'Time', hint: 'lower is better', v: r => r.time, f: clock },
];

const CSS = `
#sbx{position:fixed;inset:0;z-index:5;background:rgba(8,10,12,.78);display:flex;align-items:center;justify-content:center;font:600 13px/1.3 "Chakra Petch",system-ui,sans-serif;color:#e9ecef;
  padding:max(8px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left))}
#sbx *{box-sizing:border-box}
#sbx .card{background:#0f1215;border:1px solid #2f363d;border-radius:8px;width:min(820px,100%);max-height:100%;overflow:auto;padding:12px 14px;display:flex;flex-direction:column;gap:10px}
#sbx h2{margin:0;font-size:18px}#sbx .sub{color:#9ba5af;font-size:12px;font-weight:500}
#sbx .tot{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:6px}
#sbx .tile{background:#161a1e;border-radius:6px;padding:6px 8px}#sbx .tile b{display:block;font-size:17px}#sbx .tile span{color:#9ba5af;font-size:11px;font-weight:500}
#sbx .charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
#sbx .ch{background:#161a1e;border-radius:6px;padding:6px 8px 4px}
#sbx .ch .t{font-size:12px}#sbx .ch .h{color:#9ba5af;font-size:10px;font-weight:500}
#sbx .plot{position:relative;height:64px;margin-top:16px;display:flex;align-items:flex-end;gap:2px;border-bottom:1px solid #3a424b}
#sbx .col{flex:1;height:100%;display:flex;align-items:flex-end;position:relative;cursor:default}
#sbx .bar{width:100%;background:#4f5a64;border-radius:4px 4px 0 0;min-height:2px}
#sbx .col.now .bar{background:#ffc24a}
#sbx .col .val{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:11px;color:#e9ecef}
#sbx .col:hover .bar{filter:brightness(1.25)}
#sbx .xs{display:flex;gap:2px;margin-top:2px}#sbx .xs span{flex:1;text-align:center;color:#7d878f;font-size:9px;font-weight:500}
#sbx .acts{display:flex;gap:8px;justify-content:flex-end}
#sbx button{font:inherit;border-radius:6px;min-height:40px;padding:0 18px;border:1px solid #3a424b;background:#161a1e;color:#e9ecef}
#sbx button.go{background:#ff5a36;border-color:#ff7a5a;color:#170904;font-weight:700}
`;

export function ensureReportCss() { if (!document.getElementById('sbx-css')) { const st = document.createElement('style'); st.id = 'sbx-css'; st.textContent = CSS; document.head.appendChild(st); } }
export function showReport(onAgain: () => void, onLeave: () => void, onSetup:()=>void) {
  hideReport();
  ensureReportCss();
  const runs = loadRuns(), r = latest ?? runs[runs.length - 1]; if (!r) return false;
  if (runs[runs.length-1]?.n !== r.n) runs.push(r);
  const tile = (v: string, l: string) => `<div class="tile"><b>${v}</b><span>${l}</span></div>`;
  const chart = (m: typeof MEASURES[number]) => {
    // percentages share a 0-100 scale; the others scale to the best (or worst) run shown
    const vs = runs.map(m.v), max = m.cap ?? Math.max(...vs, 1e-6);
    const cols = runs.map((x, i) => {
      const h = (vs[i] / max) * 100, now = i === runs.length - 1;
      return `<div class="col${now ? ' now' : ''}" title="Run ${x.n}: ${m.f(vs[i])}${x.win ? '' : ' (squad lost)'}"><div class="bar" style="height:${h}%"></div>${now ? `<div class="val" style="bottom:calc(${h}% + 2px)">${m.f(vs[i])}</div>` : ''}</div>`;
    }).join('');
    return `<div class="ch"><div class="t">${m.name}</div><div class="h">${m.hint}</div><div class="plot">${cols}</div><div class="xs">${runs.map(x => `<span>${x.n}</span>`).join('')}</div></div>`;
  };
  const el = document.createElement('div'); el.id = 'sbx';el.className='sim-results';
  const prev=runs[runs.length-2], c=exercise(),name=targetNames[c.targets[0]];
  const solo=c.mission==='roost' && c.solo?roostBuilds[c.solo]:undefined;
  const hasRear=!!c.mission||c.targets.some(t=>t!=='turret'&&t!=='radar');
  const rate=(hits:number,shots:number)=>shots?hits+'/'+shots:'—';
  const difference = (n:number) => (n>0?'+':'')+n;
  const comparison = !prev ? 'Run again to compare the same setup.' :
    prev.win && r.win ? `${difference(+(r.time-prev.time).toFixed(1))}s · ${difference(Math.round(r.taken-prev.taken))} damage taken vs. last run` :
    `Last run · ${prev.win?'Cleared':'Squad lost'} · ${clock(prev.time)} · ${Math.round(prev.taken)} damage taken`;
  const s=r.score, bestMessage=!s?'':!s.saved?'Couldn’t save on this device':s.improved?'New personal best':
    s.best && s.total===s.best?'Matched personal best':s.best?'Personal best':'Destroy an enemy to score';
  const record=s?.improved&&s.saved?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v6a6 6 0 0 1-12 0V3Zm0 2H2v2q0 5 5 5m11-7h4v2q0 5-5 5m-5 3v5m-5 1h10"/></svg>':'';
  const scoreboard=s?`<section class="sim-score">
    <div><strong>${points(s.total)} <small>pts</small></strong><span>${record}${bestMessage}
    ${s.saved&&s.best>0&&(s.total<s.best || s.improved&&s.previous>0)?`<b>${s.improved&&s.previous?'+'+points(s.best-s.previous):points(s.best)}</b>`:''}</span></div>
    <div class="sim-split"><span>Enemies <b>${points(s.combat)}</b></span><span>Armor <b>+${points(s.armor)}</b></span><span>Time <b>+${points(s.speed)}</b></span></div>
    ${!r.win?'<small>Clear every wave to earn armor and time bonuses.</small>':''}
  </section>`:'';
  const title=!r.win?'Squad offline':c.mission?'Mission clear':c.targets.length*(c.waves??1)>1?'All targets down':name+' down';
  el.innerHTML = `<div class="card" role="dialog" aria-label="Simulator results">
    <div class="sim-label">Simulator · ${lab.drill?drills[lab.drill]:rangeName(c)}${solo?' · '+solo.label:''} · Run ${r.n}</div>
    <h2>${title} <em>${clock(r.time)}</em></h2>
    ${scoreboard}
    <div class="sub">${comparison}</div>
    <div class="tot">${tile(String(Math.round(r.dealt)), 'Damage dealt')}${tile(String(Math.round(r.taken)), 'Damage taken')}
      ${tile(r.ps?Math.round(pct(r.ph,r.ps))+'%':'–','Hit rate · '+r.ph+'/'+r.ps)}
      ${r.flight?tile(r.flight.down+' / '+r.flight.launched,'H3s down / launched'):hasRear&&!r.radar?tile(Math.round(pct(r.rear,r.dealt))+'%','Rear damage'):tile(r.es?Math.round(pct(r.eh,r.es))+'%':c.live?'–':'Off','Enemy hit rate')}</div>
    ${r.radar?`<div class="sub">Enemy hits · Linked ${rate(r.radar.hits,r.radar.shots)} · Unlinked ${rate(r.eh-r.radar.hits,r.es-r.radar.shots)}</div>`:''}
    <details><summary>Run history · ${runs.length}</summary>
      <div class="charts">${s?chart({name:'Mission score',hint:'higher is better',v:x=>x.score?.total??0,f:points}):''}${MEASURES.filter((m,i)=>i===0 ? runs.every(v=>v.taken>0) : i===1?hasRear:i!==3||c.live).map(chart).join('')}</div>
    </details>
    <p>Your garage is unchanged.</p>
    <div class="sim-repeat"><button class="go sim-cta" data-a="again">Run again</button>
      <button data-a="setup">${c.mission==='roost'?'Change mech':c.mission?'Missions':'Change setup'}</button></div>
    <button data-a="leave">Back to garage</button>
  </div>`;
  el.addEventListener('click', e => {
    const a = (e.target as HTMLElement).closest('button')?.dataset.a;
    if(a==='setup')onSetup();
    else if (a === 'again') { hideReport(); onAgain(); } else if (a === 'leave') { hideReport(); onLeave(); }
  });
  document.body.appendChild(el);
  return true;
}
export function hideReport() { document.getElementById('sbx')?.remove(); }

/** Read-only debrief. World.settle already banked the rewards and roster damage. */
export function showMissionReport(sim: Sim, leave: () => void) {
  hideReport();
  ensureReportCss();
  const el = document.createElement('div');
  el.id = 'sbx';
  const win = sim.result === 'win';
  const ratio = sim.taken ? (sim.dealt / sim.taken).toFixed(1) + '×' : sim.dealt ? 'Clean' : '–';
  const done = sim.objectives.filter(o=>o.done).length;
  el.innerHTML = `<div class="card mission">
    <div><div class="sub">MISSION ${campaign().missions} · ${clock(sim.endTime||sim.time)}</div>
    <h2>${win?'Mission complete':'Squad destroyed'}</h2></div>
    <div class="hero">
      <div class="big"><span>Damage ratio</span><b>${ratio}</b><span>${Math.round(sim.dealt)} dealt / ${Math.round(sim.taken)} taken</span></div>
      <div class="sal"><span>Salvage recovered</span><b>+${sim.salvage}</b><span>${campaign().salvage} in garage</span></div>
    </div>
    <div class="sub">OBJECTIVES · ${done} / ${sim.objectives.length}</div>
    <div class="rows">${sim.objectives.map(o=>`<div class="row"><span class="${o.done?'ok':'no'}">${o.done?'✓':'–'}</span><span class="nm">${o.name}${o.optional?' · Optional':''}</span></div>`).join('')}</div>
    <div class="sub">RETURNING SQUAD</div>
    <div class="rows">${sim.player.map(u=>`<div class="row"><span class="nm">${u.name}</span><span class="${u.alive?'ok':'no'}">${u.alive?Math.round(u.hp/u.maxHp*100)+'% armor':'Wrecked'}</span></div>`).join('')}</div>
    <div class="acts"><button class="go" data-a="leave">Return to hangar</button></div></div>`;
  el.querySelector('button')!.addEventListener('click', leave, { once:true });
  document.body.appendChild(el);
  return true;
}
