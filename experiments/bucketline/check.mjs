import assert from 'node:assert/strict';
import { start, villages, hottest, council, play, save, replay, legal, gear, RUIN, losses, dispatch } from './sim.js';
import { choose } from './bots.js';
import { briefing } from './people.js';
import { ask, version } from './hf/brigade-hf.js';

assert.equal(version,'4.17.0');
const tired = briefing(0,1,3,false,false,false);
assert.equal(ask(tired).action,'pump');
tired.actor.conviction = 0;
assert.equal(ask(tired).action,'line');
assert.equal(ask(briefing(0,3,1,false,true,false)).action,'screen');
assert.equal(ask(briefing(0,3,2,false,true,false)).action,'line');
// Hand-worked shift. Flames spread before growth, once per source, never
// wrapping a row. A soaked roof blocks incoming embers until its last turn.
const cross = {...start(),heat:[6,0,6,0,5,0],wind:[1],wet:[0,0,0,0,0,0]};
assert.deepEqual(play(cross,[]).heat,[7,2,7,0,6,0]);
assert.deepEqual(play({...cross,level:4,turn:1,wind:[1,1],sparks:[[],[]]},[]).heat,[7,3,7,0,6,0]);
assert.deepEqual(play({...cross,wet:[0,1,0,0,0,0]},[]).heat,[7,0,7,0,6,0]);
assert.deepEqual(play({...cross,heat:[10,0,10,0,0,0]},[]).outcome,'lost');
assert.throws(() => play(start(),[0,1,1]));
assert.throws(() => replay({v:1,moves:[[6,1,2]]}));

// Ali offers his own barrel while Ece wets Su's roof. Using it stocks a
// spare for Ali alone and changes how far his next carry can reach.
const ridge = play(start({level:1,seed:1}), [0,0,1]);
assert.equal(council(ridge,4)[3].action,'home');
const stocked = play(ridge,[4,2,3]);
assert.deepEqual(stocked.spare,[0,0,0,2,0,0]);
const carry = [3,3,5];
const plan = dispatch(stocked,carry,council(stocked,3));
assert.deepEqual(plan.brought,[3]);
assert.equal(plan.cool[3],4);
assert.equal(play(stocked,carry).spare[3],0);
const dry = {...stocked,water:0};
assert.equal(dispatch(dry,carry,council(dry,3)).cool[3],2);
assert.equal(play(play(stocked,[]),[]).spare[3],0);

const n = 100;
const changes = {}, selected = {};
let repeats = 0, refusals = 0, replays = 0;
function run(root,bot) {
  let s = root;
  while (!s.outcome) {
    const move = choose(s,bot);
    if (bot === 'careful' && move.length) {
      const offers = council(s,move[0]);
      for (const i of move.slice(1)) {
        const {action} = offers[i];
        selected[action] = (selected[action] || 0) + 1;
      }
    }
    s = play(s,move);
  }
  assert.deepEqual(replay(JSON.parse(JSON.stringify(save(s)))),s);
  assert.throws(() => play(s,[]));
  replays++;
  return s;
}

console.log('HF',version,'· wins out of',n,'per village, seeds 1–100, no equipment');
for (const [level,village] of villages.entries()) {
  const wins = { careless:0, fire:0, careful:0 };
  let repeated = 0, changed = 0, intact = 0;
  for (let seed=1;seed<=n;seed++) {
    const root = start({level,seed});
    const open = council(root,hottest(root)).filter(r => r.action !== 'line');
    if (open.length) changed++;
    for (const {verdict,reason} of open) {
      assert.ok(reason && ['refused','deferred','modified'].includes(verdict));
      if (verdict === 'refused') refusals++;
      changes[reason] = (changes[reason] || 0) + 1;
    }
    for (const bot of Object.keys(wins)) {
      const s = run(root,bot);
      if (s.outcome === 'won') {
        wins[bot]++;
        if (bot === 'careful' && !losses(s)) intact++;
      }
    }
    for (const move of legal(root)) {
      let s = root;
      // If the fixed target collapses, give them rest for the remaining turns.
      while (!s.outcome) s = play(s,s.heat[move[0]] === RUIN ? [] : move);
      repeats++;
      if (s.outcome === 'won') repeated++;
    }
  }
  console.log(village, { ...wins, intact, repeated, changedAtPlay:changed });
  assert.equal(repeated,0);
  assert.equal(changed,n);
  if (level >= 1 && level <= 3) {
    assert.ok(wins.careless <= n*.3 && wins.careful >= n*.7 && wins.fire <= wins.careful - n*.2);
  }
}
console.log('Opening responses', { refusals, changes }, '· fixed orders tested', repeats);
console.log('Careful bot posts', selected);
for (const tool of gear) run(start({level:4,tool}), 'careful');
for (let i=1;i<=31;i++) {
  const day = '2027-01-' + String(i).padStart(2,'0');
  const s = start({day});
  assert.deepEqual(s,start({day,tool:'tank',seed:7}));
  run(s,'careful');
}
console.log(replays,'finished runs replayed identically. HF conviction and trust controls passed.');
