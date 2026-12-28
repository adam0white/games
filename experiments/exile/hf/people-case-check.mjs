// The two mornings use the same valley and offers. Only the tailor's
// starting sleep pressure changes. Low cash is an authored opening fact.
import { addPlayer } from '../frontier/simulation.js';
import { HZ } from '../frontier/mechanics.js';
import { frame } from './people-posts.js';
import { carrierSpot, marker, wayfarer } from '../frontier/wayfarers.js';
import { bearing, findSpace, siteAt, floorAt } from '../frontier/valley.js';
import { unavailable } from './people-roads.js';
import { open, advance } from './people-run-check.mjs';

const seed = 11, trade = 'tailor';
export const outset = { seed, trade, id: marker(trade), name: wayfarer(seed, trade).name, ticks: 100 };

export function workshop(branch) {
  if (branch !== 'rested' && branch !== 'tired') throw Error('Unknown workshop comparison.');
  return open(seed, w => {
    const c = w.carriers.find(c => c.trade === trade);
    if (c.count || c.site !== 'marsh' || c.trip) throw Error('Inspect the opening position and purse.');
    c.coin = 1;
    const p = addPlayer(w, 'p1');
    const at = carrierSpot(w, c);
    Object.assign(p, findSpace(w, at.x + 4, at.z + 1));
    p.yaw = bearing(p, at);
  }, { workshops: true, tired: branch === 'tired' ? trade : null });
}

// Public freight and outward actions only. Retain the eight-post stream
// shape so the same observers can play both scenarios.
export function workshopRecording() {
  const round = v => Math.round(v * 1000) / 1000;
  const stride = HZ / 5;
  const branches = [];
  let dayLength;
  for (const id of ['rested', 'tired']) {
    const session = workshop(id), { w } = session;
    dayLength = w.dayLength;
    const home = Object.fromEntries(w.carriers.map(c => [c.trade, c.site]));
    const ticks = new Set([6960, 7080, 7120, 7240, 7250]);
    for (let t = dayLength; t <= 7250; t += stride) ticks.add(t);
    const frames = [];
    for (const tick of [...ticks].sort((a, b) => a - b)) {
      advance(session, tick - w.tick);
      const state = frame(session);
      for (const c of w.carriers) {
        const p = carrierSpot(w, c);
        const action = p.speed ? 'walk' : p.gathering ? 'gather' :
          unavailable(session.h, c.trade) ? 'sit' : 'idle';
        state.actors.push({
          id: marker(c.trade), name: wayfarer(seed, c.trade).name, home: home[c.trade], spot: siteAt(p),
          x: round(p.x), y: round(floorAt(w, p.x, p.z)), z: round(p.z), yaw: round(p.yaw), speed: round(p.speed),
          action, freight: c.count ? [{ key: c.key, count: c.count }] : [],
        });
      }
      state.yarrow = w.market.marsh.herb;
      state.crowns = w.carriers.find(c => c.trade === trade).coin;
      frames.push(state);
    }
    branches.push({ id, events: [], frames });
  }
  return { format: 'exile-posts/1', revision: 'marsh-1-hf-5.1.3', seed, hz: HZ, stride, dayLength, branches };
}
