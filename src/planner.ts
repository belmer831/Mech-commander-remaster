import { forecastAll, type Forecast } from './forecast';
import type { Sim } from './sim';

type Result = { revision: number; plans: (Omit<Forecast,'u'> & { id: number })[] };
type Job = { sim: Sim; apply: (plans: Forecast[]) => void };

// Only attack previews need the expensive firing-position search. Keep normal
// movement synchronous. At most one search runs and one newer edit waits.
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
        job.apply(data.plans.map(({id,...plan}) => ({...plan,u:units.find(u=>u.id===id)!})));
      };
    } catch { this.fallback(); }
  }

  request(sim:Sim, apply:Job['apply']) {
    this.cancel();
    const attack = sim.player.some(u=>u.order==='attack'||u.queue?.some(q=>q.k==='attack'));
    if (attack) this.warm();
    if (!attack || !this.worker) { apply(forecastAll(sim)); return; }
    this.latest = {sim, apply};
    if (this.timer === undefined) this.send(this.latest);
  }
  private send(job:Job) {
    // Never send callbacks, the battle log or cosmetic effects across threads.
    const {onHurt, battle, events, projs, scars, ...sim} = job.sim;
    try {
      this.worker!.postMessage({revision:this.revision,sim});
      this.timer = window.setTimeout(()=>this.fallback(), 1200);
    } catch { this.fallback(); }
  }
  private fallback() {
    this.failed = true;
    const job = this.latest;
    this.destroy();
    if (job) job.apply(forecastAll(job.sim));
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
