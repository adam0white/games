import assert from 'node:assert/strict';
import test from 'node:test';
import {ride,crossingTrip} from './exile-timetable.mjs';
import {
  benefits, cast, choose, createStory, dialogue, journal, validHousehold,
} from '../experiments/exile/frontier/story/index.js';
import { replayPetition } from '../experiments/exile/frontier/story/bowl.js';
import { seaChoose, seaGoal, seaLife, seaVisit, validStraits } from '../experiments/exile/frontier/story/straits.js';
import { conversation, entries } from '../experiments/exile/frontier/story/treaty.js';
import { addPlayer, command, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { currentGoal } from '../experiments/exile/frontier/wayfinding.js';
import { context, nearby, travelCost } from '../experiments/exile/frontier/life.js';
import { quote, residentSpot } from '../experiments/exile/frontier/economy.js';
import { recipeQuote } from '../experiments/exile/frontier/progress.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { bearing, blocked, deltaAngle, distance, homeFor, PLACES, siteAt } from '../experiments/exile/frontier/valley.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { seaRoute } from '../experiments/exile/frontier/sea-chart.js';

const policies = { levy: 'trade', relief: 'craft', kitchen: 'rest' };
const jobs = { pilot: 'light', commons: 'green', charter: 'salt' };
const papers = { roads: 'roll', light: 'order', green: 'marks', salt: 'weight', arch: 'crew' };
function family(seed = 4, difficulty = 'hearth') {
  return {
    w: { day: 1, difficulty, signals: [], seed },
    p: { story: createStory({ seed, difficulty }), straits: null, coasts: [],
      bag: { coin: 40, grain: 45, wood: 50, iron: 4, herb: 8, fish: 4, rope: 3, stone: 4 },
      stats: {}, built: {} },
  };
}
const ctx = ({ w, p }, id) => ({ ...p, day: w.day, deceased: w.deceased,
  site: id === 'home' ? 'camp' : cast(p.story).find(q => q.id === id)?.site });
const item = (f, topic) => journal(f.p.story, ctx(f)).find(q => q.id === topic);
const ask = (f, npc, topic = 'bowl') => dialogue(f.p.story, npc, ctx(f, npc), topic);
function option(f, npc, key, topic) {
  const view = ask(f, npc, topic);
  const r = view.choices.find(c => c.key === key);
  assert.ok(r, npc + ' · ' + key + ' · ' + view.title);
  assert.equal(view.topic, topic ?? 'bowl');
  return r;
}
function pay(f, result) {
  assert.ok(result.ok, result.message);
  const { p, w } = f;
  for (const [k, n] of Object.entries(result.cost)) {
    assert.ok(p.bag[k] >= n);
    p.bag[k] -= n;
  }
  for (const [k, n] of Object.entries(result.reward)) p.bag[k] += n;
  assert.ok(validHousehold(p.story, p), 'household after ' + result.title);
  assert.ok(validStraits(w, p), 'coast after ' + result.title);
  return result;
}
function sign(f, npc, key, topic) {
  const quote = option(f, npc, key, topic);
  assert.ok(!quote.disabled, quote.disabled);
  const out = pay(f, choose(f.p.story, npc, quote.id, ctx(f, npc)));
  for (const field of ['xp', 'cost', 'reward']) assert.deepEqual(out[field], quote[field]);
  return out;
}
function refuse(f, npc, quote) {
  const before = structuredClone(f);
  const result = choose(f.p.story, npc, quote.id, ctx(f, npc));
  assert.equal(result.ok, false);
  assert.deepEqual(f, before);
}
function finish(f, id, keys) {
  for (const key of keys.split(' ')) sign(f, item(f, id).npc, key, id);
}
function port(f, site, key) {
  const { w, p } = f;
  if (!p.coasts.includes(site)) p.coasts.push(site);
  const view = seaVisit(w, p, site);
  assert.ok(view.choices.length <= 4);
  const quote = view.choices.find(q => q.key === key);
  assert.ok(quote, key + ' at ' + site);
  return pay(f, seaChoose(w, p, site, quote.id));
}
function survey(f, end) {
  if (f.p.straits?.ending) port(f, 'roads', 'renew');
  for (const [site, key] of Object.entries(papers)) port(f, site, key);
  port(f, 'arch', 'guide');
  port(f, 'arch', end);
}
function transfer(f, next = 'tenant') {
  for (const key of [next, 'plan', 'sign']) sign(f, 'home', key, 'home');
}
function succeed(f) {
  finish(f, 'bread', 'pool benches late commons');
  finish(f, 'river', 'high crew clerk ferries');
  finish(f, 'crown', 'family vote assembly');
  transfer(f);
}
function founder(f, mark = 'grain', laws = ['commons', 'ferries', 'assembly']) {
  const difficult = ['winter', 'iron'].includes(f.w.difficulty);
  finish(f, 'opening', mark);
  finish(f, 'bread', 'seed loft names wheels ' + laws[0]);
  finish(f, 'river', 'light wood three lease mix ' + (difficult ? 'beds ' : '') + laws[1]);
  finish(f, 'crown', 'grain scrap ring petition hour ' + (difficult ? 'charter ' : '') + laws[2]);
}
function applicant(seed, mark, treaty, mode, laws) {
  const f = family(seed, mode);
  founder(f, mark, laws);
  survey(f, treaty);
  transfer(f);
  return f;
}

function follow(f) {
  sign(f, 'home', 'open');
  const writer = item(f, 'bowl').npc;
  const book = ask(f, writer).text;
  sign(f, writer, 'read');
  return book;
}
function match(view) {
  const fits = view.choices.filter(c => view.text.includes(c.detail));
  assert.equal(fits.length, 1, view.text);
  return fits[0];
}
function hearing(f) {
  follow(f);
  const site = seaGoal(f.w, f.p).site;
  port(f, site, 'slips');
  sign(f, 'sefa', match(ask(f, 'sefa')).key);
  sign(f, 'sefa', 'post');
}

test('The fifteenth bowl waits for both a household succession and a coastal agreement', () => {
  const f = family();
  founder(f);
  const other = structuredClone(f);
  transfer(other);
  assert.equal(item(other, 'bowl'), undefined);
  survey(f, 'pilot');
  assert.equal(item(f, 'bowl'), undefined);
  transfer(f);
  for (const side of [f, other]) {
    if (!side.p.straits) survey(side, 'charter');
    assert.equal(item(side, 'bowl')?.optional, true);
    assert.equal(dialogue(side.p.story, 'home', ctx(side, 'home')).topic, 'home');
    assert.equal(seaGoal(side.w, side.p).done, true);
    const copy = structuredClone(side);
    const intro = ask(side, 'home');
    assert.match(intro.text, /fourteen/i);
    assert.match(intro.text, /fifteen/i);
    assert.ok(intro.text.includes(side.p.story.legacy.from));
    assert.deepEqual(side, copy);
    sign(side, 'home', 'open');
    const writer = side.p.story.legacy.letter.npc;
    assert.equal(item(side, 'bowl').npc, writer);
    assert.ok(ask(side, writer).text.includes(side.p.story.legacy.letter.from));
    sign(side, writer, 'read');
    const goal = seaGoal(side.w, side.p);
    assert.equal(goal.site, jobs[seaLife(side.w, side.p).ending]);
    assert.equal(item(side, 'bowl').site, 'harbour');
  }
});

test('All nine laws lead to readable evidence. The archive and the worker are independent.', () => {
  const books = new Set(), pairs = new Set(), standings = new Set();
  const roles = { lamp: 'Pell', stove: 'Fenna', pump: 'Yetta' };
  for (const laws of [['commons','ferries','assembly'], ['seed','spans','compact'], ['scales','reeds','reign']]) {
    for (const agreement of Object.keys(jobs)) {
      for (let seed = 1; seed <= 12; seed++) {
        const mark = ['grain', 'cart', 'case'][seed % 3];
        const f = applicant(seed, mark, agreement, 'hearth', laws);
        const book = follow(f);
        const { p, w } = f;
        const law = p.story.legacy.letter.law;
        const site = seaGoal(w,p).site;
        assert.equal(site, jobs[agreement]);
        const prior = structuredClone(p.straits);
        const slip = seaVisit(w,p,site).choices.find(c => c.key === 'slips');
        assert.ok(slip);
        const wrong = site === 'salt' ? 'green' : 'salt';
        const untouched = structuredClone(f);
        assert.equal(seaChoose(w,p,wrong,slip.id).ok, false);
        assert.deepEqual(f, untouched);
        port(f,site,'slips');
        assert.deepEqual(p.straits, prior);
        const collected = structuredClone(f);
        assert.equal(seaChoose(w,p,site,slip.id).ok, false);
        assert.deepEqual(f,collected);
        const view = ask(f,'sefa');
        assert.equal(view.choices.length, 3);
        const good = match(view);
        assert.ok(book.includes(good.detail), 'the clerk must read the household’s actual mark');
        for (const invalid of view.choices.filter(c => c !== good)) {
          const answer = sign(f,'sefa',invalid.key);
          assert.equal(answer.xp, 0);
          assert.deepEqual(answer.cost, {});
          assert.equal(match(ask(f,'sefa')).key, good.key);
        }
        refuse(f,'sefa',good);
        const right = sign(f,'sefa',good.key);
        assert.equal(right.xp, 10);
        assert.ok(right.message.includes(roles[good.key]));
        assert.ok(!ask(f, 'sefa').choices.some(c => c.key === 'name'));
        const permission = sign(f,'sefa','ask');
        const choices = ask(f,'sefa').choices;
        if (good.key === 'lamp') {
          assert.match(permission.message, /Leave both/);
          assert.deepEqual(choices.map(c => c.key), ['post']);
        } else assert.ok(choices.some(c => c.key === 'name'));
        sign(f,'sefa',good.key === 'lamp' ? 'post' : 'name');
        assert.equal(item(f, 'bowl').npc, 'varric');
        standings.add(mark);
        books.add(law);
        pairs.add(site + '/' + good.key);
      }
    }
  }
  assert.equal(standings.size,3);
  assert.equal(books.size,9);
  assert.equal(pairs.size,9);
});

test('the old salvage changes the funded terms. A stale, unaffordable or cancelled draft spends nothing.', () => {
  for (const mode of ['hearth','winter','road','iron']) {
    const hard = mode === 'winter' || mode === 'iron';
    for (const mark of ['cart','grain','case']) {
      const f = applicant(13,mark,'commons',mode);
      hearing(f);
      const original = structuredClone(f.p.bag);
      const standing = benefits(f.p.story);
      const notes = new Set();
      for (const [key,rank] of Object.entries(policies)) {
        const e = structuredClone(f);
        const before = sign(e,'varric',key);
        assert.deepEqual(before.cost,{});
        assert.equal(before.xp,0);
        const terms = option(e,'varric','sign');
        const due = key === 'levy' ? {} : key === 'relief' ?
          {coin: (hard ? 6 : 3) - Number(mark !== 'grain')} :
          {grain: (hard ? 4 : 2) - Number(mark === 'grain')};
        assert.deepEqual(terms.cost, due);
        const [goods] = Object.keys(due);
        if (goods) {
          e.p.bag[goods] = 0;
          refuse(e,'varric',terms);
          e.p.bag[goods] = original[goods];
        }
        e.w.day++;
        refuse(e,'varric',terms);
        const fresh = option(e,'varric','sign');
        sign(e,'varric','back');
        refuse(e,'varric',fresh);
        assert.deepEqual(e.p.bag,original);
        assert.deepEqual(benefits(e.p.story),standing);
        sign(e,'varric',key);
        const last = option(e,'varric','sign');
        const result = sign(e,'varric','sign');
        assert.equal(result.xp,32);
        assert.equal(item(e,'bowl').done,true);
        refuse(e,'varric',last);
        const paid = {...original};
        if (goods) paid[goods] -= due[goods];
        assert.deepEqual(e.p.bag, paid);
        assert.deepEqual(benefits(e.p.story),{...standing,[rank]:standing[rank]+1});
        const receipt = seaVisit(e.w,e.p,'green').text;
        assert.ok(receipt.includes(e.p.story.legacy.from));
        assert.ok(!seaVisit(e.w,e.p,'salt').text.includes(e.p.story.legacy.from));
        notes.add(receipt);
      }
      assert.equal(notes.size,3);
    }
  }
});

test('The chest can put the work aside. An island resurvey replaces neither the original receipt nor its destination.', () => {
  const f = applicant(27,'case','charter');
  const { w,p } = f;
  assert.equal(seaLife(w,p).ending,'charter');
  follow(f);
  const old = seaVisit(w,p,'salt').choices.find(v=>v.key==='slips');
  sign(f,'home','shelf');
  assert.ok(item(f,'bowl').optional);
  assert.ok(!seaVisit(w,p,'salt').choices.some(v=>v.key==='slips'));
  assert.equal(seaGoal(w,p).done,true);
  sign(f,'home','resume');
  assert.equal(seaChoose(w,p,'salt',old.id).ok,false);
  port(f,'roads','renew');
  assert.equal(seaVisit(w,p,'salt').choices.length,4);
  for (const site of Object.keys(papers)) port(f,site,papers[site]);
  port(f,'arch','guide');
  port(f,'arch','pilot');
  assert.equal(seaLife(w,p).ending,'pilot');
  assert.equal(seaGoal(w,p).site,'salt');
  port(f,'salt','slips');
  assert.equal(seaGoal(w,p).done,true);
  assert.equal(seaLife(w,p).ending,'pilot');
  assert.equal(item(f,'bowl').npc,'sefa');
});

test('An unsigned draft lapses. Successors inherit the resolution but choose whether to keep it, without payment or XP.', () => {
  const f = applicant(35, 'grain', 'pilot');
  const { p } = f;
  hearing(f);
  sign(f, 'varric', 'kitchen');
  const old = option(f, 'varric', 'sign');
  const paper = structuredClone(p.story.bowl);
  succeed(f);
  refuse(f, 'varric', old);
  assert.ok(!ask(f, 'varric').choices.some(q => q.key === 'sign'));
  assert.deepEqual(p.story.bowl, { ...paper, policy: '' });
  sign(f, 'varric', 'relief');
  sign(f, 'varric', 'sign');
  const signed = structuredClone(p.story.bowl);
  assert.equal(benefits(p.story).craft, 1);
  for (let i = 0; i < 9; i++) {
    succeed(f);
    assert.equal(benefits(p.story).craft, 0);
    assert.equal(item(f, 'bowl').done, false);
    if (i === 1 || i === 3) survey(f, i === 1 ? 'commons' : 'charter');
    const due = structuredClone(p.bag);
    const next = i % 2 ? 'leave' : 'keep';
    const again = option(f, 'home', 'keep');
    const result = sign(f, 'home', next);
    assert.equal(result.xp, 0);
    assert.deepEqual(p.bag, due);
    refuse(f, 'home', again);
    assert.equal(item(f, 'bowl').done, true);
    assert.deepEqual(ask(f, 'home').choices, []);
    assert.ok(ask(f, 'home').text.includes(paper.owner));
    assert.ok(seaVisit(f.w,p,'light').text.includes(paper.owner));
    assert.equal(benefits(p.story).craft, Number(next === 'keep'));
    assert.deepEqual(p.story.bowl, { ...signed, review: p.story.generation, active: next === 'keep' });
    assert.ok(Buffer.byteLength(JSON.stringify(p.story.bowl)) < 450);
  }
  assert.equal(p.story.lineage.length, 6);
  assert.ok(!p.story.lineage.some(row => row.generation === paper.origin - 1));
  assert.equal(p.story.bowl.owner, paper.owner);
});

test('Restore rejects impossible dates, foreign receipts, forged consent and unearned benefits.', () => {
  function corrupt(f, edits) {
    assert.ok(validHousehold(f.p.story, f.p));
    for (const edit of edits) {
      const p = structuredClone(f.p);
      edit(p.story.bowl, p);
      assert.equal(validHousehold(p.story, p), false, String(edit));
    }
  }
  let f;
  for (let seed = 1; seed <= 12; seed++) {
    f = applicant(seed, 'case', 'pilot');
    if (f.p.story.legacy.letter.law === 'ferries') break;
  }
  assert.equal(f.p.story.legacy.letter.law,'ferries');
  sign(f, 'home', 'open');
  corrupt(f, [
    b => b.foreign = true, b => b.owner = 'Someone else', b => b.writer = 'nell', b => b.mark = 'cart',
    b => b.law = 'commons', b => b.origin = 1, b => b.origin++, b => b.day++, b => delete b.read,
    b => b.read = -1, b => b.read = true, b => b.landed = b.day, b => b.asked = true,
    b => b.hint = true, b => b.evidence = 'post', b => b.signed = 2, b => b.review = 2, b => b.active = true,
    b => b.agreement = null, b => b.agreement.ending = 'commons', b => b.agreement.day++,
    b => b.agreement.generation++, b => b.agreement.fee = 1, (_,p) => p.straits = null, (_,p) => p.coasts = [],
  ]);
  const first = family(2);
  founder(first);
  transfer(first);
  survey(first,'pilot');
  sign(first,'home','open');
  corrupt(first, [b => b.agreement.generation--]);
  sign(f, item(f,'bowl').npc, 'read');
  port(f, 'light', 'slips');
  sign(f, 'sefa', 'lamp');
  sign(f, 'sefa', 'ask');
  corrupt(f, [b => b.evidence = 'name', b => b.policy = 'levy', b => b.read = 0, b => b.landed = 0]);
  sign(f, 'sefa', 'post');
  sign(f, 'varric', 'levy');
  sign(f, 'varric', 'sign');
  corrupt(f, [
    b => b.signed = 1, b => b.review = 0, b => b.review++, b => b.active = false,
    b => b.policy = '', b => b.policy = 'unknown', b => b.paused = true, b => b.evidence = 'name',
  ]);
});

// Use ordinary commands from a new pack on the walking and sailing surfaces.
// Only the final isolated comparison below supplies a controlled injury.
test('A second household can follow the clues in a room. The private verdict changes stalls, equipment or recovery.', () => {
  let w = createWorld({ seed: 4, difficulty: 'hearth' });
  let p = addPlayer(w, 'p1'), site = 'roads';
  const reload = (saved = JSON.stringify(w)) => { w = restore(saved); p = w.players.p1; };
  const enter = (kind, fields = {}) => {
    if (kind === 'travel') return ride(w,p,fields.id);
    if (kind === 'passage' || kind === 'packet') return crossingTrip(w,p,{kind,...fields});
    const out = command(w, p.id, { kind, ...fields });
    assert.ok(out.ok, kind + ' · ' + out.message);
    return out;
  };
  const walk = (target, stop = () => false) => {
    for (let i = 0; !stop() && distance(p, target) > .28; i++) {
      assert.ok(i < 120, 'walk blocked at ' + siteAt(p));
      tick(w, { p1: { x: target.x-p.x, z: target.z-p.z, sprint: true } });
    }
  };
  function meet(id) {
    const arrival = () => id === 'harbour' ? siteAt(p) === id && !p.swimming : nearby(w, p, id);
    if (arrival()) return;
    const dest = id === 'harbour' ? PLACES.harbour : id === 'home' ? homeFor(id) : residentSpot(w,id);
    const wave = [{ x: p.x, z: p.z, count: 0, score: 0 }], known = new Set();
    while (wave.length && known.size < 10000) {
      const end = wave.sort((a,b) => b.score-a.score).pop();
      if (distance(end, dest) < 2.4) {
        const path = [];
        for (let q = end; q.parent; q = q.parent) path.push(q);
        for (const q of path.reverse()) walk(q, arrival);
        assert.ok(arrival(), 'unreachable ' + id);
        return;
      }
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const x = end.x+i, z = end.z+j, key = Math.round(x)*1000+Math.round(z);
        if (known.has(key) || blocked(w,x,z,.67) || blocked(w,x-i/2,z-j/2,.6)) continue;
        known.add(key);
        const count = end.count + Math.hypot(i,j);
        wave.push({ x,z,count,parent:end,score:count+1.4*distance({x,z},dest) });
      }
    }
    assert.fail('no way to ' + id);
  }
  function sail(to) {
    enter('course', { id: to });
    enter('sail', { id: site });
    const route = seaRoute(w,p,to);
    for (const q of route.slice(1)) {
      const reach = q === route.at(-1) ? 7 : 2;
      for (let i = 0; distance(p,q) > reach; i++) {
        assert.ok(i < 1800, 'course blocked on the way to ' + to);
        const turn = deltaAngle(p.yaw,bearing(p,q));
        const throttle = Math.abs(turn) < .46 ? Math.min(1,distance(p,q)/9) : 0;
        tick(w, { p1: { x: 2.5*turn, z: -throttle, sprint: true } });
      }
    }
    enter('land', { id: to });
    site = to;
  }
  function station(inland) {
    const path = [...ISLANDS[site].trail];
    for (const q of inland ? path : path.reverse()) walk(q);
  }
  function copy(key) {
    const q = seaVisit(w,p,site).choices.find(c => c.key === key);
    assert.ok(q, key + ' missing at ' + site);
    return { id: site, choice: q.id };
  }
  const goal = topic => entries(w,p,context(w,p)).find(q => q.id === topic);
  const scene = (npc, topic, world = w) =>
    conversation(world, world.players.p1, npc, context(world,world.players.p1), topic);
  const speak = (topic, keys, at) => {
    for (const key of keys.split(' ')) {
      const npc = at || goal(topic).npc;
      meet(npc);
      const d = scene(npc,topic);
      assert.equal(d.topic,topic);
      assert.ok(d.topics.some(q => q.id === topic));
      const q = d.choices.find(c => c.key === key);
      assert.ok(q, topic + ' · ' + key);
      enter('choice', { npc, choice: q.id });
    }
  };
  speak('opening', 'cart');
  speak('bread', 'loan owed names wheels commons');
  speak('river', 'light wood three lease mix ferries');
  speak('crown', 'grain scrap ring petition hour assembly');
  assert.deepEqual(travelCost(w,p,'camp'), { coin: 0 });
  for (const id of ['wind','rider','guide']) enter('study',{id});
  enter('travel',{id:'camp'});
  meet('harbour');
  enter('passage');
  for (const to of ['roads','green','light','arch','salt','roads']) {
    if (to !== site) sail(to);
    station(true);
    const keys = to === 'roads' && p.straits?.marks.length ? ['guide','commons'] : [papers[to]];
    for (const key of keys) enter('straits',copy(key));
    station(false);
  }
  assert.equal(seaLife(w,p).ending,'commons');
  enter('packet',{id:site});
  enter('travel',{id:'camp'});
  speak('home','tenant plan sign','home');
  assert.equal(p.story.generation,2);

  addPlayer(w,'p2');
  const peer = downlink('p2'), take = receiver();
  const own = downlink('p1'), receive = receiver();
  function privateView(force = false) {
    const wire = JSON.stringify(peer.state(w, force));
    assert.doesNotMatch(wire,/Fifteenth Bowl|three slips|\.slips\.|stopped my pay|Fenna|Yetta|Pell|bowl|\.paper\./);
    const other = take(JSON.parse(wire));
    assert.deepEqual(other.players.p1.story, { age: p.story.age, generation: 2 });
    const mine = receive(JSON.parse(JSON.stringify(own.state(w,force))));
    assert.deepEqual(mine.players.p1.story.bowl, p.story.bowl);
    return mine;
  }
  assert.deepEqual(scene('home','bowl',privateView(true)),scene('home','bowl'));
  speak('bowl','open read');
  assert.equal(currentGoal(w,p,'harbour').site,'harbour');
  reload();
  enter('travel',{id:'harbour'});
  enter('passage');
  assert.equal(currentGoal(w,p).site,'green');
  sail('green');
  const slips = copy('slips');
  const rejected = () => assert.equal(command(w,p.id,{kind:'straits',...slips}).ok,false);
  rejected(); // At the pier. The book is at the station.
  assert.equal(goal('bowl').site,'harbour');
  // From the dock the arrow follows the trail, ending at the book.
  const trail = currentGoal(w,p);
  assert.equal(trail.route,true);
  assert.deepEqual(trail.landing,ISLANDS.green.goal);
  assert.ok(distance(p,trail.point)>0 && distance(p,trail.point)<distance(p,trail.landing));
  station(true);
  assert.deepEqual(currentGoal(w,p).point, ISLANDS.green.goal);
  reload();
  const view = privateView();
  assert.deepEqual(seaVisit(view,view.players.p1,site),seaVisit(w,p,site));
  enter('straits',slips);
  rejected();
  assert.equal(currentGoal(w,p).site, 'roads');
  station(false);
  sail('roads');
  enter('packet',{id:site});
  meet('sefa');
  const letter = match(scene('sefa','bowl',privateView()));
  speak('bowl',letter.key + ' ask post');
  assert.equal(goal('bowl').npc,'varric');
  meet('varric');
  reload();
  const hearing = JSON.stringify(w);
  const effects = {};
  for (const key of Object.keys(policies)) {
    reload(hearing);
    const before = p.xp;
    speak('bowl',key);
    assert.equal(p.xp,before);
    reload();
    assert.deepEqual(scene('varric','bowl',privateView()),scene('varric','bowl'));
    const contract = scene('varric','bowl').choices.find(q => q.key === 'sign');
    enter('choice',{npc:'varric',choice:contract.id});
    reload();
    assert.equal(p.xp,before+32);
    assert.equal(command(w,p.id,{kind:'choice',npc:'varric',choice:contract.id}).ok,false);
    assert.ok(goal('bowl').done);
    privateView();
    privateView(true);
    const bad = structuredClone(w);
    bad.players.p1.story.bowl.landed = 0;
    assert.throws(() => restore(JSON.stringify(bad)));
    const sale = quote(w,p,'camp','iron').sell;
    const wood = recipeQuote(w,p,'bow').cost.wood;
    enter('travel',{id:'camp'});
    p.health = 60;
    for (let n = 0; n < HZ; n++) tick(w,{});
    effects[key] = { sale, wood, health: p.health };
    assert.equal(p.stats.kills + p.stats.duels + p.stats.falls, 0);
  }
  const { levy, relief, kitchen } = effects;
  assert.equal(levy.sale, relief.sale+1);
  assert.equal(relief.wood, kitchen.wood-1);
  assert.equal(kitchen.health, levy.health+1);
  assert.equal(levy.wood,kitchen.wood);
  assert.equal(relief.health,levy.health);
  assert.equal(kitchen.sale,relief.sale);
});

test('The Fifteenth Bowl keeps the writer’s copy at home when that post closes', () => {
  for (const beforeOpening of [false, true]) {
    const f = applicant(4, 'grain', 'pilot', 'hearth');
    const writer = f.p.story.legacy.letter.npc;
    assert.equal(writer, 'nell');
    if (beforeOpening) {
      const old = option(f, 'home', 'open');
      f.w.deceased = [writer];
      refuse(f, 'home', old);
      assert.match(option(f, 'home', 'open').detail, /chest/);
    }
    sign(f, 'home', 'open');
    if (!beforeOpening) {
      const old = option(f, writer, 'read');
      f.w.unavailable = [writer];
      assert.equal(entries(f.w, f.p, ctx(f, 'home')).find(q => q.id === 'bowl').npc, writer);
      delete f.w.unavailable;
      f.w.deceased = [writer];
      refuse(f, writer, old);
    }
    const lead = entries(f.w, f.p, ctx(f, 'home')).find(q => q.id === 'bowl');
    assert.equal(lead.npc, 'home');
    assert.match(lead.text, /chest/);
    assert.match(ask(f, 'home').text, /Nell/);
    assert.ok(ask(f, 'home').choices.some(c => c.key === 'shelf'));
    const copy = option(f, 'home', 'read');
    assert.equal(sign(f, 'home', 'read').xp, 8);
    refuse(f, 'home', copy);
    assert.equal(seaGoal(f.w, f.p).site, 'light');
    port(f, 'light', 'slips');
    sign(f, 'sefa', match(ask(f, 'sefa')).key);
    sign(f, 'sefa', 'post');
    sign(f, 'varric', 'kitchen');
    sign(f, 'varric', 'sign');
    assert.equal(item(f, 'bowl').done, true);
  }
});

test('A closed office keeps unsigned papers at home without inventing consent, payment or a verdict', () => {
  for (const dead of ['sefa', 'varric']) {
    const f = applicant(4, 'grain', 'pilot', 'hearth');
    const unopened = structuredClone(f);
    const old = option(unopened, 'home', 'open');
    unopened.w.deceased = [dead];
    refuse(unopened, 'home', old);
    assert.equal(item(unopened, 'bowl'), undefined);
    assert.match(ask(unopened, 'home').text, /closed/);
    assert.deepEqual(ask(unopened, 'home').choices, []);

    follow(f);
    const sea = structuredClone(f);
    const slip = seaVisit(sea.w, sea.p, 'light').choices.find(q => q.key === 'slips');
    sea.w.deceased = [dead];
    // A ship already under way keeps the same course. The local station
    // can still copy its own papers but never promises a hearing.
    assert.equal(seaGoal(sea.w, sea.p).site, 'light');
    const local = seaVisit(sea.w, sea.p, 'light').choices.find(q => q.key === 'slips');
    assert.equal(local.id, slip.id);
    assert.match(local.detail, /closed.*household/);
    const result = seaChoose(sea.w, sea.p, 'light', slip.id);
    assert.ok(result.ok);
    assert.equal(result.xp, 0);
    assert.match(result.message, /closed.*chest/);
    assert.equal(seaChoose(sea.w, sea.p, 'light', slip.id).ok, false);
    assert.equal(item(sea, 'bowl').npc, 'home');

    port(f, 'light', 'slips');
    if (dead === 'varric') {
      sign(f, 'sefa', match(ask(f, 'sefa')).key);
      sign(f, 'sefa', 'post');
      // Once the clerk has done the work, that post is no longer needed.
      f.w.deceased = ['sefa'];
      assert.equal(item(f, 'bowl').npc, 'varric');
      sign(f, 'varric', 'kitchen');
    }
    const next = ask(f, dead).choices[0];
    const oldShelf = option(f, 'home', 'shelf');
    const shelved = structuredClone(f);
    sign(shelved, 'home', 'shelf');
    const resume = option(shelved, 'home', 'resume');
    shelved.w.deceased = [dead];
    refuse(shelved, 'home', resume);
    assert.deepEqual(ask(shelved, 'home').choices, []);
    f.w.deceased = [dead];
    refuse(f, dead, next);
    refuse(f, 'home', oldShelf);
    const lead = entries(f.w, f.p, ctx(f, 'home')).find(q => q.id === 'bowl');
    assert.equal(lead.npc, 'home');
    assert.match(lead.text, /closed/);
    const { bag, story } = structuredClone(f.p);
    const receipt = sign(f, 'home', 'file');
    assert.equal(receipt.xp, 0);
    assert.deepEqual(f.p.bag, bag);
    assert.deepEqual(f.p.story.bowl, { ...story.bowl, policy: '', paused: true });
    assert.deepEqual(benefits(f.p.story), benefits(story));
    assert.equal(item(f, 'bowl').done, true);
    assert.deepEqual(ask(f, 'home').choices, []);
    assert.match(ask(f, 'home').text, /unsigned/);
  }
});

test('An old petition replays exactly without permitting old directions in a live scene', () => {
  const f = applicant(4, 'grain', 'pilot', 'hearth');
  f.w.deceased = ['varric'];
  const s = f.p.story;
  // Fixed IDs captured on 2.1.0 with the steward's office closed.
  const mark = '4.0.2.1.2.nell.commons.grain.pilot.1.1..';
  function earlier(npc, prefix) {
    const action = { kind: 'choice', npc, choice: prefix + mark };
    const replay = a => replayPetition(s, a, () => choose(s, npc, a.choice, ctx(f, npc)));
    const before = structuredClone(f);
    refuse(f, npc, { id: action.choice });
    assert.ok(!replay({ ...action, choice: action.choice + '.1' })?.ok);
    assert.ok(!replay({ ...action, kind: 'help' })?.ok);
    assert.deepEqual(f, before);
    const result = pay(f, replay(action));
    refuse(f, npc, { id: action.choice });
    return result;
  }
  assert.equal(earlier('home', '21.home.petition.open.').message,
    'The bill bears the same mark as the letter from Nell. Ask Lula for the relief book.');
  earlier('home', '22.home.book.shelf.');
  earlier('home', '23.home.shelf.resume.');
  earlier('nell', '24.nell.book.read.');
  const copy = seaChoose(f.w, f.p, 'light', 'bowl.25.' + mark + '.light');
  assert.ok(copy.ok);
  assert.match(copy.message, /closed/);
  earlier('sefa', '26.sefa.match.stove.');
  earlier('sefa', '27.sefa.permission.post.');
  assert.equal(s.bowl.evidence, 'post');
  assert.equal(s.bowl.signed, 0);
  assert.deepEqual(ask(f, 'home').choices.map(c => c.key), ['file']);
  const draft = { kind: 'choice', npc: 'varric', choice: '28.varric.hearing.kitchen.' + mark.slice(0, -1) + 'post.' };
  assert.equal(replayPetition(s, draft, () => assert.fail('No verdict in replay fallback')), undefined);
});
