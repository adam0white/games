// games-retune: the lab-data retune report in the cloud, every second day (docs/retune.md, "Cloud run"). It serves no
// requests and has no route. The work is in run.mjs.
import bundledFrozen from '../../../docs/retune-frozen.json';
import { runRetune } from './run.mjs';

// The frozen list as on main now, so a freeze set after this Worker was deployed still gets its banner. If GitHub cannot
// be read, the copy bundled at deploy time is used, and status.json says so.
const FROZEN_URL = 'https://raw.githubusercontent.com/adam0white/games/main/docs/retune-frozen.json';
async function frozenSource() {
  try {
    const res = await fetch(FROZEN_URL, { headers: { 'user-agent': 'games-retune' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || typeof data.frozen !== 'object') throw new Error('no frozen map');
    return { frozen: data.frozen, from: 'main' };
  } catch (err) {
    console.error(new Error(`retune: frozen list not read from main (${err?.message ?? err}); using the copy bundled at deploy`));
    return { frozen: bundledFrozen.frozen ?? {}, from: 'bundled at deploy' };
  }
}

export default {
  async scheduled(event, env, ctx) {
    // Awaited, not waitUntil: a failed run makes the invocation fail (outcome "exception" in the logs) after
    // run.mjs has written status.json with ok: false and logged the cause.
    await runRetune({ bucket: env.LAB, now: event.scheduledTime, frozenSource });
  },
};
