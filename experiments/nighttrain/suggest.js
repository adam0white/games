import { SKILL, danger, yields } from './sim.js';

// The plan the page lays out at dusk, before anybody is asked for anything more.
// Each crew keeps last night's job, or takes its own trade, or the next job that
// really adds something tonight. It never reads the answers for the player.
// `s` is the evening state; `previous` is last night's orders.
const ORDER = ['track', 'bridge', 'tunnel', 'shore', 'haul'];
export function suggest(s, previous = []) {
  const orders = s.crews.map(() => ({ job: 'camp' }));
  const ahead = s.works.reduce((sum, w) => sum + (w.kind === 'plain' ? Math.max(0, w.need - w.done) : 0), 0);
  s.crews.forEach((c, i) => {
    if (c.hurt || c.rest || c.owed === 'rest') return;
    const jobs = [previous[i]?.job, SKILL[i], ...ORDER].filter(job => job && job !== 'camp' && !danger(s, job)
      && (job !== 'haul' || s.rails + orders.filter(o => o.job === 'haul').length * 3 < ahead));
    // First a job that adds something however the crews ahead answer, then one that adds something as they answer now.
    for (const sure of [true, false]) {
      const row = yields(s, orders, sure)[i], job = jobs.find(job => row[job].adds);
      if (job) { orders[i] = { job }; return; }
    }
  });
  return orders;
}
