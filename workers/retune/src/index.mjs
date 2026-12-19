// games-retune: the lab-data retune report in the cloud, every second day (docs/retune.md, "Cloud run"), and the weekly
// de-identified aggregates (docs/retune.md, "Aggregates"). It serves no requests and has no route. The work is in run.mjs.
import bundledFrozen from '../../../docs/retune-frozen.json';
// The entry module exports only the handler (workerd refuses other named exports). AGG_CRON lives in run.mjs.
import { AGG_CRON, runAggregate, runRetune } from './run.mjs';

// The frozen list as on main now, so a freeze set after this Worker was deployed still gets its banner. If GitHub cannot
// be read, the copy bundled at deploy time is used, and status.json says so.
const FROZEN_URL = 'https://raw.githubusercontent.com/adam0white/games/main/docs/retune-frozen.json';
async function frozenSource() {
  try {
    const res = await fetch(FROZEN_URL, { headers: { 'user-agent': 'games-retune' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || typeof data.frozen !== 'object') throw new Error('no frozen map');
    return { frozen: data.frozen, sampleFrom: data.sampleFrom ?? {}, from: 'main' };
  } catch (err) {
    console.error(new Error(`retune: frozen list not read from main (${err?.message ?? err}); using the copy bundled at deploy`));
    return { frozen: bundledFrozen.frozen ?? {}, sampleFrom: bundledFrozen.sampleFrom ?? {}, from: 'bundled at deploy' };
  }
}

export default {
  async scheduled(event, env, ctx) {
    // Awaited, not waitUntil: a failed run makes the invocation fail (outcome "exception" in the logs) after
    // run.mjs has written status.json with ok: false and logged the cause.
    // Any other cron (a one-off --triggers deploy included) runs the retune report.
    if (event.cron === AGG_CRON) {
      // The long-term write needs AGG_LONG_TERM = "on" (wrangler.jsonc vars); anything else writes a dry run under private/.
      await runAggregate({ bucket: env.LAB, now: event.scheduledTime, mode: env.AGG_LONG_TERM === 'on' ? 'on' : 'dry' });
      return;
    }
    await runRetune({ bucket: env.LAB, now: event.scheduledTime, frozenSource });
  },
};
