import { Sim } from './sim';
import { forecastAll } from './forecast';

// Structured clone preserves Map, Set, typed arrays and cross-unit references.
// Restore the methods only, without spawning another squad or mutating the map.
self.onmessage = ({ data }) => {
  const sim: Sim = Object.assign(Object.create(Sim.prototype), data.sim);
  const plans = forecastAll(sim).map(({u, ...plan}) => ({...plan, id: u.id}));
  self.postMessage({ revision: data.revision, plans });
};
