// node scripts/threat-balance.mjs [seeds]. No campaign saves or player orders.
import {runnerImport} from 'vite';
const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {Sim,DT}=await load('sim');
const {deploy,drillMap,drillSquad,drills}=await load('awareness');
const {THREAT}=await load('combatRules');
const runs=Number(process.argv[2]??100);
if(!Number.isSafeInteger(runs)||runs<1)throw Error('Supply a positive number of seeds.');
const horizon=25, reversal=1.5, previousRetention=1;
const eligible=(s,e,t)=>t?.alive && s.hasContact(e,t) && s.dist(e,t)<e.maxRange+3;
const current=(s,e)=>{
  const t=e.target??e.aim;
  return e.alive && !e.rise && t?.alive && s.hasContact(e,t) ? t : undefined;
};

function measure(drill,cap,retention=THREAT.current) {
  const chances=[],pullTimes=[];
  let runsWithReturn=0,switches=0,forced=0,returns=0,lockTicks=0,bothTicks=0,bastionTicks=0,disengaged=0;
  for(let i=0;i<runs;i++){
    const s=new Sim(drillMap(drill),drillSquad(drill));
    // Spread neighboring runs across the exercise RNG's 32-bit state.
    s.seed=Math.imul(i+1,0x9e3779b1)>>>0;
    deploy(s,drill);
    s.pressureCap=cap; // No opening damage. The control changes only this simulation.
    // Keep the previous weight available as a comparison for these seeds.
    if(retention!==THREAT.current){
      const score=s.targetScore.bind(s);
      s.targetScore=(e,t)=>score(e,t)-(e.target===t?retention-THREAT.current:0);
    }
    const [k,b]=s.player;
    const records=s.enemies.map(e=>({e,prev:current(s,e),last:-Infinity,from:null}));
    const priorReturns=returns;
    let swaps=0,pull;
    for(let tick=1;tick<=horizon/DT&&!s.result;tick++){
      s.step(false);
      for(const r of records){
        const {e,prev}=r,now=current(s,e);
        r.prev=now;
        if(now){
          lockTicks++;
          if(eligible(s,e,k)&&eligible(s,e,b)){
            bothTicks++;
            if(now===b)bastionTicks++;
          }
        }
        if(prev===now)continue;
        // Require back-to-back locks and two eligible options. Never count
        // acquisition, a contact gap, a kill or a retreat as a voluntary swap.
        if(!prev||!now||!eligible(s,e,prev)||!eligible(s,e,now)){
          if(prev&&now)forced++;
          if(prev&&!now&&e.alive)disengaged++;
          r.from=null;
          continue;
        }
        if(r.from===now&&(tick-r.last)*DT<=reversal)returns++;
        r.from=prev;r.last=tick;
        switches++;swaps++;
        if(prev===k&&now===b)pull??=tick*DT;
      }
    }
    if(returns>priorReturns)runsWithReturn++;
    chances.push(swaps);
    if(pull!=null)pullTimes.push(pull);
  }
  pullTimes.sort((a,b)=>a-b);
  const median=pullTimes.length? (pullTimes[Math.floor((pullTimes.length-1)/2)]+pullTimes[Math.floor(pullTimes.length/2)])/2:null;
  return {drill,cap,retention,runs,runsWithReturn,switches,forced,disengaged,returns,
    runsWithSwap:chances.filter(Boolean).length,runsWithKtoB:pullTimes.length,
    medianFirstKtoB:median==null?null:+median.toFixed(3),
    lockSeconds:+(lockTicks*DT).toFixed(2),bothSeconds:+(bothTicks*DT).toFixed(2),
    bastionPct:bothTicks?+(100*bastionTicks/bothTicks).toFixed(1):null};
}
console.log(JSON.stringify({horizon,reversal,results:Object.keys(drills).flatMap(d=>[
  measure(d,THREAT.cap),measure(d,0),measure(d,THREAT.cap,previousRetention)
])},null,2));
