// Writes saves-2.3.0.json: intern:run:v3 envelopes at points along build 2.3.0, made by the scripted sensible player.
// Run once, before 2.3.0 ships: node experiments/intern/walks/fixtures.mjs
// After the build is live the file is a record of what it wrote: never run this again (later builds must load it).
import { writeFileSync } from 'node:fs';
import * as sim from '../sim.js';
import { envelope } from '../save.js';
import { play } from '../bots.mjs';

const AT = 1_764_720_000_000;   // one fixed wall time for every envelope
const found = {};
const want = {
  'bench, three fits in': s => s.stage === 0 && s.hand.n >= 3,
  'workshop, the street half done': s => s.stage === 1 && s.lit >= 20,
  'town, three crews': s => s.stage === 2 && s.crews.length === 3,
  'company, just handed over': s => s.stage === 3 && !s.late && s.co.pulls === 0,
  'company, a sample on the tray': s => s.stage === 3 && !s.late && s.co.tray.length === 1 && !s.co.at,
  'company, a unit on the gauge, moved': s => s.stage === 3 && !s.late && s.co.at?.moved === true,
  'company, two readings from one workshop': s => s.stage === 3 && !s.late && s.co.shops.some(shop => shop.fresh >= 2),
  'company, a sign on a chart': s => s.stage === 3 && !s.late && !s.co.at && sim.view(s).co.shops.some(shop => shop.sign),
  'company, a workshop standing still after its reset': s => s.stage === 3 && !s.late && s.co.shops.some(shop => shop.stop > 0),
  'company, a reset waiting on its next 40': s => s.stage === 3 && !s.late && s.co.shops.some(shop => shop.judge && shop.stop === 0 && !shop.proved && shop.bm > 0),
  'company, a door check just changed': s => s.stage === 3 && !s.late && s.co.shops.some(shop => shop.band > 0 && !shop.proved && !shop.judge && shop.held),
  'company, after the first change of method': s => s.stage === 3 && !s.late && s.co.changes === 1,
  'company, after the second change of method, a door check set': s => s.stage === 3 && !s.late && s.co.changes === 2 && s.co.shops.some(shop => shop.band > 0),
  'company, the count met, the line steady, not handed over': s => s.stage === 3 && !s.late && sim.canHandoff(s),
  'company, the account on the table': s => s.stage === 3 && !s.late && s.co.closing,
  'conglomerate, the Company kept as a record': s => s.stage === 4 && s.late && Boolean(s.co),
};
const see = s => { for (const [name, when] of Object.entries(want)) if (!found[name] && when(s)) found[name] = s; };
// play() shows each state before the player's next input: a point is kept the first time it is seen.
play('sensible', { seed: 1, maxSeconds: 3 * 3600, until: s => { see(s); return Object.keys(found).length === Object.keys(want).length; } });
// A unit pulled before a reset, still on the tray after it: struck out.
let struck = found['company, a sign on a chart'];
const shop = sim.view(struck).co.shops.findIndex(one => one.sign);
struck = sim.act(sim.act(sim.act(struck, 'pull', shop), 'pull', (shop + 1) % 3), 'set', shop);
if (!sim.view(struck).co.tray.some(unit => unit.stale)) throw new Error('no struck-out unit');
found['company, a struck-out unit on the tray'] = struck;
// The count met and a workshop keeping Ravi waiting: the steady line, one workshop knocked off its mark, four minutes on (its next 40 take that long).
let waiting = structuredClone(found['company, the count met, the line steady, not handed over']);
waiting.co.shops[1].centre = 15000;
waiting = sim.advance(waiting, 240);
if (sim.canHandoff(waiting) || sim.view(waiting).co.shops[1].need !== 'back' && sim.view(waiting).co.shops[1].need !== 'thin') throw new Error('the failing workshop does not hold the handoff: ' + JSON.stringify(sim.view(waiting).co.shops.map(shop => [shop.need, shop.band, shop.batch])));
found['company, the count met, a workshop keeping Ravi waiting'] = waiting;
// A door check at ±4, its first 40 counted: the door itself keeps the workshop failing, and the card names it.
let tight = sim.advance(sim.act(found['company, after the first change of method'], 'band', 0, 4), 60);
if (sim.view(tight).co.suggest.why !== 'door') throw new Error('the tight door is not what the card names: ' + JSON.stringify(sim.view(tight).co.suggest));
found['company, a door check that keeps a workshop failing'] = tight;
// Jo held the line at a workshop while the player was away (a tool wore a step), and nobody has read it since.
for (let k = 0, s = found['company, just handed over']; k < 400 && !found['company, held by Jo while away']; k++) {
  s = play('sensible', { from: s, maxSeconds: 10 }).state;
  if (s.stage !== 3 || s.late) break;
  const hour = sim.advance(s, 3600, true);
  if (!s.co.at && !s.co.tray.length && hour.co.shops.some(one => one.away)) found['company, held by Jo while away'] = hour;
}
if (!found['company, held by Jo while away']) throw new Error('never held');
for (const name of Object.keys(want)) if (!found[name]) throw new Error(`never reached: ${name}`);
const saves = {};
for (const [name, state] of Object.entries(found)) {
  if (!sim.restore(JSON.parse(JSON.stringify(state)))) throw new Error(`does not load: ${name}`);
  saves[name] = JSON.parse(envelope({ state, at: AT, revision: 3, theme: 'lamp' }));
}
writeFileSync(new URL('../saves-2.3.0.json', import.meta.url), JSON.stringify({
  build: sim.BUILD, key: 'intern:run:v3',
  note: 'intern:run:v3 envelopes written by build 2.3.0 after its third fix round (the scripted sensible player, seed 1; walks/fixtures.mjs). saves-2.3.0-first.json holds the first build\'s, saves-2.3.0-second.json the second round\'s (no co.closing). Once 2.3.0 is live, never regenerate: later builds must load them.',
  saves,
}) + '\n');
console.log(Object.keys(saves).map(name => `${name}: chapter ${saves[name].state.stage + 1}`).join('\n'));
