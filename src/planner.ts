import { copyForPlan, fromPlan, projectPlan, type Outlook } from './intent';
import { forecastAll, type Forecast } from './forecast';
import type { Sim } from './sim';

type Result = { outlook?:Outlook; revision: number; plans: (Omit<Forecast,'u'> & { id: number })[] };
type Job = { sim: Sim; apply: (plans: Forecast[], outlook?:Outlook) => void };

// With no contacts, movement stays synchronous. Combat forecasts and attack
// searches share one worker, with at most one newer edit waiting.
export class Planner {
  private worker?: Worker;
  private failed = false;
  private revision = 0;
  private latest?: Job;
  private timer?: number;

  warm() {
    if (this.failed || this.worker || typeof Worker === 'undefined') return;
    try {
      const w = this.worker = new Worker(new URL('./forecast.worker.ts',import.meta.url),{type:'module'});
      w.onerror = w.onmessageerror = () => this.fallback();
      w.onmessage = ({data}: MessageEvent<Result>) => {
        clearTimeout(this.timer);
        this.timer = undefined;
        const job = this.latest;
        if (!job) return;
        if (data.revision !== this.revision) { this.send(job); return; }
        this.latest = undefined;
        const units = job.sim.player;
        job.apply(data.plans.map(({id,...plan}) => ({...plan,u:units.find(u=>u.id===id)!})),data.outlook);
      };
    } catch { this.fallback(); }
  }

  request(sim:Sim, apply:Job['apply']) {
    this.cancel();
    const attack = sim.playerSees.size>0 || sim.player.some(u=>u.order==='attack'||u.queue?.some(q=>q.k==='attack'));
    if (attack) this.warm();
    if (!attack || !this.worker) { this.local({sim,apply}); return; }
    this.latest = {sim, apply};
    if (this.timer === undefined) this.send(this.latest);
  }
  private local({sim,apply}:Job) {
    const plans=forecastAll(sim);
    apply(plans,sim.playerSees.size ? projectPlan(fromPlan(structuredClone(copyForPlan(sim))),plans) : undefined);
  }
  private send(job:Job) {
    // Never send callbacks, the battle log or cosmetic effects across threads.
    const sim = copyForPlan(job.sim);
    try {
      this.worker!.postMessage({revision:this.revision,sim});
      this.timer = window.setTimeout(()=>this.fallback(), 1200);
    } catch { this.fallback(); }
  }
  private fallback() {
    this.failed = true;
    const job = this.latest;
    this.destroy();
    if (job) this.local(job);
  }
  cancel() { this.latest = undefined; this.revision++; }
  destroy() {
    this.cancel();
    clearTimeout(this.timer);
    this.timer = undefined;
    this.worker?.terminate();
    this.worker = undefined;
  }
}
