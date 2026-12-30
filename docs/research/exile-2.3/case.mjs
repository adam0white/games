// From a games root with dependencies installed: node docs/research/exile-2.3/case.mjs [--sham-case]
// No fixtures from saved games. Each host starts fresh. No timer advances.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
assert(args.length === 0 || (args.length === 1 && args[0] === '--sham-case'));
const sham = args.includes('--sham-case');
const source = path => import(pathToFileURL(resolve(path)).href);
const { addPlayer } = await source('experiments/exile/frontier/simulation.js');
const { storyChoice } = await source('experiments/exile/frontier/life.js');
const { openValley, forSeat, fresh } = await source('experiments/exile/hf/host.js');
const { row, stand, view, act, reject } = await source('scripts/exile-coat-fixture.mjs');
const seed = 41, laws = ['assembly', 'compact', 'reign'];
function start(difficulty) {
  const w = openValley({ seed, difficulty, ...fresh });
  addPlayer(w, 'p1');
  return w;
}
function menu(w, topic) {
  const p = w.players.p1, { npc, done } = row(w, p, topic);
  assert(!done);
  stand(w, p, npc);  // Place at each speaker, even if reaching them on foot would take time.
  const scene = view(w, p, npc, topic);
  assert.equal(scene.topic, topic);
  return { npc, choices: scene.choices };
}
function input({ npc, choices }, key) {
  const choice = choices.find(c => c.key === key);
  assert(choice, npc + ' has no ' + key);
  // Preserve text and menu size but wire the evidence button to the grain lead.
  const target = sham && npc === 'sefa' && key === 'order' ?
    choices.find(c => c.key === 'grain') : choice;
  return { kind: 'choice', npc, choice: target.id };
}
const enabled = m => m.choices.filter(c => !c.disabled).map(c => c.key);
const bag = w => {
  const { coin, grain, wood } = w.players.p1.bag;
  return { coin, grain, wood };
};

// Only commit an option if the seat sees the same terms as the host.
function visible(w, topic) {
  const host = menu(w, topic);
  const seat = forSeat(w, 'p1');
  const p = seat.players.p1;
  assert.equal(row(seat, p, topic).npc, host.npc);
  const scene = view(seat, p, host.npc, topic);
  assert.equal(scene.topic, topic);
  assert.deepEqual(scene.choices, host.choices);
  return { npc: host.npc, choices: scene.choices };
}

// Enumerate offers in copies of the public day-one world. Private HF clocks are
// not cloned. Call the story action directly here, check routes via command below.
function branch(w, m, key) {
  const next = structuredClone(w);
  const result = storyChoice(next, next.players.p1, input(m, key));
  assert(result.ok, result.message);
  return next;
}
function enumerate(initial, opening) {
  const w = branch(initial, menu(initial, 'opening'), opening);
  const starting = bag(w);
  let accepted = 0, blocked = 0, signed = 0;
  const best = {}, blockedAt = {};
  function record(goal, path, state) {
    if (!best[goal] || best[goal].path.length > path.length) best[goal] = { path, bag: bag(state) };
  }
  function visit(state, path) {
    assert(path.length < 16, 'Unexpected continuation. Search incomplete.');
    const p = state.players.p1, entry = row(state, p, 'crown');
    if (entry.done) {
      assert(laws.includes(entry.ending));
      record(entry.ending, path, state);
      signed++;
      return;
    }
    const m = menu(state, 'crown'), keys = enabled(m);
    if (keys.length === 0) {
      blocked++;
      blockedAt[m.npc] = (blockedAt[m.npc] ?? 0) + 1;
    }
    for (const k of keys) {
      const child = branch(state, m, k), route = [...path, k];
      accepted++;
      if (m.npc === 'sefa' && row(child, child.players.p1, 'crown').npc === 'varric') {
        record('free', route, child);
        if (Object.entries(starting).every(([k, n]) => bag(child)[k] >= n))
          record('preserve', route, child);
      }
      visit(child, route);
    }
  }
  visit(w, []);
  assert(best.free, 'No route to release Safiye');
  const n = goal => best[goal]?.path.length ?? null;
  return { opening, starting, preserve: n('preserve'), accepted, blocked, blockedAt, signed, shortest: ['free', ...laws].map(n), best };
}
function play(w, topic, ...keys) {
  for (const k of keys) {
    const m = visible(w, topic);
    assert(enabled(m).includes(k), 'Disabled ' + k);
    act(w, w.players.p1, input(m, k));
  }
}
function verify(difficulty, result) {
  // Replay the shortest releases and each reachable charter ending on new
  // attached hosts. A different authority, bag or journal result fails the run.
  for (const goal of ['free', 'preserve', ...laws]) {
    const witness = result.best[goal];
    if (!witness) continue;
    const w = start(difficulty);
    play(w, 'opening', result.opening);
    play(w, 'crown', ...witness.path);
    const q = row(w, w.players.p1, 'crown');
    if (goal === 'free' || goal === 'preserve') assert(!q.done && q.npc === 'varric');
    else assert(q.done && q.ending === goal);
    assert.deepEqual(bag(w), witness.bag);
  }
}
function detour(route) {
  const w = start('iron'), p = w.players.p1;
  play(w, 'opening', 'case');
  play(w, 'crown', route[0]);
  const clues = visible(w, 'crown').choices.map(({label, detail, disabled}) => ({label, detail, disabled}));
  play(w, 'crown', ...route.slice(1));
  const oda = visible(w, 'crown');
  assert.equal(oda.npc, 'oda');
  assert.deepEqual(enabled(oda), []);
  const atOda = bag(w), repairs = oda.choices.map(({label, disabled}) => ({label, disabled}));
  reject(w, p, input(oda, 'grain'));
  play(w, 'bread', 'loan');
  const atMara = bag(w), bill = visible(w, 'bread');
  assert.equal(bill.npc, 'mara');
  const quotes = bill.choices.map(({label, cost, reward, disabled}) => ({label, cost, reward, disabled}));
  const canPay = enabled(bill).includes('paid');
  if (!canPay) {
    reject(w, p, input(bill, 'paid'));
    return { route, clues, atOda, repairs, atMara, quotes, freight: enabled(bill), laws: [] };
  }
  play(w, 'bread', 'paid');
  play(w, 'crown', 'grain');
  const choices = enabled(visible(w, 'crown')).sort();
  play(w, 'crown', 'reign');
  assert.equal(row(w, p, 'crown').ending, 'reign');
  return { route, clues, atOda, repairs, atMara, quotes, freight: enabled(bill), laws: choices, final: bag(w) };
}

const results = {};
for (const mode of ['hearth', 'road', 'winter', 'iron']) {
  const w = start(mode);
  assert.deepEqual(enabled(menu(w, 'opening')).sort(), ['cart', 'case', 'grain']);
  const paths = ['grain', 'cart', 'case'].map(k => enumerate(w, k));
  results[mode] = paths;
  for (const path of paths) verify(mode, path);
}
const failed = Object.keys(results).filter(mode => {
  const [grain, cart, sealed] = results[mode].map(r => r.shortest[0]);
  return !(sealed < grain && sealed < cart);
});
if (failed.length) {
  console.error(JSON.stringify(Object.fromEntries(failed.map(mode => [mode, results[mode].map(r => r.shortest[0])]))));
  throw Error('Evidence no longer shortens the investigation in ' + failed.join(', '));
}
if (sham) process.exit(0); // The control must fail above on the same criterion.
const bond = detour(['order', 'ring', 'bond', 'hour']);
const matchedBond = detour(['order', 'rescue', 'return', 'bond', 'ring']);
const petition = detour(['order', 'rescue', 'return', 'petition', 'ring']);
assert.deepEqual(bond.freight, []);
assert.deepEqual(matchedBond.freight, []);
assert.deepEqual(petition.laws, laws);
console.log(JSON.stringify({ seed, hf: fresh.hf, results, bond, matchedBond, petition }, null, 2));
