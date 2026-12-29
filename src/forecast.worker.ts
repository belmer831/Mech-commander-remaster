import { fromPlan, projectPlan } from './intent';
import { forecastAll } from './forecast';

// Structured clone preserves Map, Set, typed arrays and cross-unit references.
// Restore the methods only, without spawning another squad or mutating the map.
self.onmessage = ({ data }) => {
  const sim = fromPlan(data.sim);
  const plans = forecastAll(sim).map(({u, ...plan}) => ({...plan, id: u.id}));
  self.postMessage({ revision: data.revision, plans, outlook:sim.playerSees.size ? projectPlan(sim,plans) : undefined });
};
