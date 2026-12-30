// Match the surrounding charter fixtures. Place and stock are controlled.
// Day labels stand in for the two nights. The clock and full journey run
// separately. Every offer, answer, debit, transfer and projection is real.
import assert from 'node:assert/strict';
import test from 'node:test';
import { lotQuote } from '../experiments/exile/frontier/economy.js';
import { addPlayer } from '../experiments/exile/frontier/simulation.js';
import { timeline, validHousehold } from '../experiments/exile/frontier/story/index.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { openValley, fresh, forSeat } from '../experiments/exile/hf/host.js';
import { stand, founder, ask, act, finish, reject, view, row, option } from './exile-coat-fixture.mjs';

const options = (w, p, npc) => view(w, p, npc, 'river').choices.map(c => c.key);
function drawing(answer, rules = fresh) {
  const w = openValley({ seed: 258, difficulty: 'hearth', ...rules }), p = addPlayer(w, 'p1');
  founder(w, p);
  for (let day = 1; day <= 3; day++) {
    w.day = day;
    w.tick = (day - 1) * w.dayLength;
    if (day < 3) act(w, p, ask(w, p, 'tam', '0', 'personal'));
  }
  if (answer) {
    act(w, p, ask(w, p, 'tam', answer, 'invitation'));
    const visit = () => view(w, p, 'tam', 'invitation').text;
    const today = visit();
    w.day++;
    w.tick += w.dayLength;
    const later = visit();
    if (rules.hf) {
      assert.notEqual(today, later);
      assert.match(later, answer === 'door' ? /before breakfast/ : /ducklings/);
    } else assert.equal(today, later);
  }
  finish(w, p, 'home', 'tenant plan');
  const review = () => view(w, p, 'home', 'home').text;
  const terms = review();
  if (!answer) assert.match(terms, /miss your visit with Tam today/);
  else if (!rules.hf) assert.doesNotMatch(terms, /visit with Tam|inherits your sketch/);
  else {
    const subject = answer === 'door' ? 'the duck on the door' : 'all twelve ducks on the beam';
    assert.ok(terms.includes(p.story.heir.name + ' inherits your sketch of ' + subject));
    assert.doesNotMatch(terms, /visit with Tam|Marit|bell pull|folding/i);
  }
  finish(w, p, 'home', 'wait');
  assert.equal(p.story.lineage.length, 0);
  finish(w, p, 'home', 'plan');
  assert.equal(review(), terms);
  finish(w, p, 'home', 'sign');
  assert.equal(row(w, p, 'guest-tam'), undefined);
  finish(w, p, 'river', 'high crew');
  stand(w, p, 'tam');
  assert.ok(validHousehold(p.story, p, w));
  return { w, p };
}
function transfer(w, p, charter = 'ferries') {
  finish(w, p, 'river', charter);
  finish(w, p, 'crown', 'family vote assembly');
  finish(w, p, 'bread', 'pool benches late commons');
  finish(w, p, 'home', 'apprentice plan sign');
  stand(w, p, 'ivo');
  assert.ok(validHousehold(p.story, p, w));
}
function pay(w, p, npc, choice, key) {
  const input = ask(w, p, npc, choice, 'river');
  const before = { ...p.bag };
  p.tradeSlip = { key, amount: before[key], sold: 0, to: 'camp' };
  assert.match(option(w, p, npc, choice, 'river').disabled, /work or trade/);
  reject(w, p, input);
  delete p.tradeSlip;
  p.pact = { key, site: 'marsh', held: true, units: before[key] };
  reject(w, p, input);
  p.pact = null;
  p.bag[key] = 0;
  reject(w, p, input);
  p.bag[key] = before[key];
  w.deceased = [npc];
  reject(w, p, input);
  delete w.deceased;
  stand(w, p, 'home');
  reject(w, p, input);
  stand(w, p, npc);
  const receipt = act(w, p, input);
  assert.deepEqual(p.bag, { ...before, [key]: before[key] - 1 });
  reject(w, p, input);
  return receipt;
}

for (const [answer, choice, cost] of [['door', 'bellPull', 'rope'], ['nest', 'duckBoard', 'wood']]) {
  test('The chapel drawing passes through two signatures · ' + choice, () => {
    const { w, p } = drawing(answer);
    for (let i = 2; i <= 6; i++) addPlayer(w, 'p' + i);
    const party = Object.keys(w.players).map(id => ({ id, send: downlink(id, forSeat), read: receiver() }));
    function verify() {
      for (const { id, send, read } of party) {
        const wire = JSON.stringify(send.state(w));
        if (id !== p.id) assert.doesNotMatch(wire, /ducks|bellPull|duckBoard|duckBoat|reliefBoat|Marit/);
        const world = read(JSON.parse(wire));
        assert.deepEqual(world.players.p1.story, id === 'p1' ? p.story :
          { age: p.story.age, generation: p.story.generation });
        if (id === 'p1') assert.deepEqual(view(world, world.players.p1, row(w, p, 'river').npc, 'river'),
          view(w, p, row(w, p, 'river').npc, 'river'));
      }
    }
    verify();
    assert.deepEqual(options(w, p, 'tam'), ['crew', 'clerk', choice]);
    pay(w, p, 'tam', choice, cost);
    stand(w, p, 'ivo');
    assert.match(view(w, p, 'ivo', 'river').text, /Marit.*Count again/);
    verify();
    transfer(w, p);
    verify();
    const call = ask(w, p, 'ivo', 'duckBoat', 'river');
    for (const npc of ['ivo', 'ren']) {
      w.deceased = [npc];
      reject(w, p, call);
    }
    delete w.deceased;
    assert.deepEqual(options(w, p, 'ivo'), ['reed', 'high', 'commission', 'duckBoat']);
    const bag = { ...p.bag };
    act(w, p, call);
    reject(w, p, call);
    assert.deepEqual(p.bag, bag);
    assert.equal(row(w, p, 'river').site, 'marsh');
    stand(w, p, 'ren');
    verify();
    const receipt = pay(w, p, 'ren', 'reliefBoat', 'bread');
    assert.match(receipt.message, /Marit.*brother/);
    stand(w, p, 'tam');
    verify();
    finish(w, p, 'river', 'crew');
    stand(w, p, 'ivo');
    assert.match(view(w, p, 'ivo', 'river').text, /grain.*passenger list/);
    assert.deepEqual(view(w, p, 'ivo', 'river').choices.find(q => q.key === 'reeds').cost, {});
    finish(w, p, 'river', 'reeds');
    const copy = JSON.parse(JSON.stringify(p.story));
    assert.ok(validHousehold(copy, p, w));
    assert.equal(validHousehold(copy, p, { lived: 1 }), false);
    copy.decisions.fleet = 'high';
    assert.equal(validHousehold(copy, p, w), false);
    copy.decisions.fleet = 'duckBoat';
    copy.lineage[1].ducks = answer === 'door' ? 'beam' : 'door';
    assert.equal(validHousehold(copy, p, w), false);
  });
}

test('The folding sign leaves the Assembly its timber on the last shift', () => {
  const { w, p } = drawing('nest');
  finish(w, p, 'crown', 'family vote assembly');
  act(w, p, ask(w, p, 'home', '2', 'assembly'));
  assert.deepEqual(p.story.pledge.goods, { wood: 2, grain: 2 });
  p.bag.wood = 3;
  const sign = ask(w, p, 'tam', 'duckBoard', 'river');
  p.tradeSlip = { key: 'wood', amount: 1, sold: 0, to: 'fort' };
  reject(w, p, sign);
  delete p.tradeSlip;
  stand(w, p, 'home');
  for (const key of ['wood', 'grain']) act(w, p, lotQuote(w, p, 'camp', key, 'sell', 1));
  assert.match(row(w, p, 'assembly').text, /0 shifts left/);
  stand(w, p, 'tam');
  assert.match(option(w, p, 'tam', 'duckBoard', 'river').disabled, /Assembly/);
  reject(w, p, sign);
  act(w, p, ask(w, p, 'sefa', 'fee', 'assembly'));
  assert.equal(p.story.pledge, null);
  assert.equal(p.story.council.support, 4);
  assert.equal(p.bag.wood, 0);
  stand(w, p, 'home');
  act(w, p, lotQuote(w, p, 'camp', 'wood', 'buy', 1));
  stand(w, p, 'tam');
  reject(w, p, sign);
  finish(w, p, 'river', 'duckBoard');
  assert.equal(p.bag.wood, 0);
  assert.ok(validHousehold(p.story, p, w));
});

test('Waiting lets the founder attend before signing. A missed visit expires.', () => {
  const w = openValley({ seed: 258, difficulty: 'hearth', ...fresh }), p = addPlayer(w, 'p1');
  founder(w, p);
  const tomorrow = () => { w.day++; w.tick += w.dayLength; };
  for (const day of [1, 2]) {
    if (day === 2) tomorrow();
    for (const id of ['tam', 'sefa']) act(w, p, ask(w, p, id, '0', 'personal'));
  }
  finish(w, p, 'home', 'apprentice plan');
  const review = () => view(w, p, 'home', 'home').text;
  assert.match(review(), /visit with Tam tomorrow/);
  assert.match(review(), /visit with Safiye tomorrow/);
  finish(w, p, 'home', 'wait');
  tomorrow();
  act(w, p, ask(w, p, 'tam', 'door', 'invitation'));
  finish(w, p, 'home', 'plan');
  assert.doesNotMatch(review(), /visit with Tam/);
  assert.match(review(), /visit with Safiye today/);
  assert.match(review(), /sketch of the duck on the door/);
  tomorrow();
  assert.doesNotMatch(review(), /miss your visit/);
  finish(w, p, 'home', 'sign');
  assert.equal(p.story.lineage[0].ducks, 'door');
});

test('Missing chapel, keeping the crew in charge and playing an earlier edition leave the original crossing', () => {
  for (const [answer, rules] of [[null, fresh], ['door', { lived: true }], ['nest', fresh]]) {
    const { w, p } = drawing(answer, rules);
    if (answer !== 'nest') assert.deepEqual(options(w, p, 'tam'), ['crew', 'clerk']);
    finish(w, p, 'river', 'crew');
    transfer(w, p);
    assert.deepEqual(options(w, p, 'ivo'), ['reed', 'high', 'commission']);
    finish(w, p, 'river', 'reed');
    stand(w, p, 'ren');
    assert.deepEqual(options(w, p, 'ren'), ['crew', 'cargo', 'help']);
  }
});

test('Calling the relief boat never commits its wage. The family can still take the old route.', () => {
  const { w, p } = drawing('door');
  finish(w, p, 'river', 'bellPull');
  transfer(w, p);
  const before = { ...p.bag };
  finish(w, p, 'river', 'duckBoat crew');
  assert.deepEqual(p.bag, before);
  assert.equal(p.story.decisions.pass, 'crew');
  assert.ok(validHousehold(p.story, p, w));
});

test('The rescue team brings everyone and the load home after the fire crews take the carts', () => {
  const { w, p } = drawing('nest');
  finish(w, p, 'river', 'duckBoard');
  transfer(w, p, 'reeds');
  finish(w, p, 'river', 'duckBoat');
  const input = ask(w, p, 'ren', 'help', 'river');
  assert.match(view(w, p, 'ren', 'river').text, /took the last three carts/);
  const events = structuredClone(w.events);
  const { message } = act(w, p, input);
  assert.match(message, /everyone is safe.*last load/);
  assert.deepEqual(w.events, events);
  const copy = JSON.parse(JSON.stringify(p.story));
  assert.equal(copy.history[0].text, 'The team makes three trips. By dusk the last cart is on dry ground.');
  assert.equal(timeline(copy)[0].text, message);
});
