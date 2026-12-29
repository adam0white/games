// Play through the public interface, spending only what the player actually has.
// No scripted step reads or writes a campaign cursor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closePost } from '../experiments/exile/frontier/contracts.js';
import { mulberry32 } from '../experiments/kit/seed.js';
import {
  CAST, benefits, campaigns, cast, choose, createStory, dialogue, family, findClue, journal, timeline, validHousehold,
} from '../experiments/exile/frontier/story/index.js';

function player(difficulty = 'hearth', bag = {}, seed = 41) {
  return { story: createStory({ seed, difficulty }), ctx: { day: 1, bag, stats: {}, built: {} }, xp: 0 };
}
const here = (p, who) => ({ ...p.ctx, site: who === 'home' ? 'camp' : CAST.find(x => x.id === who)?.site });
const visit = (p, who, topic) => dialogue(p.story, who, here(p, who), topic);
function pick(p, who, topic, key) {
  const scene = visit(p, who, topic);
  assert.equal(scene.topic, topic, who + ' has no ' + topic + ' topic');
  const choice = scene.choices.find(x => x.key === key);
  assert.ok(choice, 'No ' + key + ' in ' + scene.title);
  assert.ok(!choice.disabled, choice.disabled);
  const ctx = here(p, who), before = structuredClone(ctx);
  const r = choose(p.story, who, choice.id, ctx);
  assert.ok(r.ok, r.message);
  assert.ok(validHousehold(p.story,p.ctx), 'invalid household after ' + topic + ' · ' + key);
  assert.deepEqual(ctx, before);
  for (const field of ['cost', 'reward', 'xp']) assert.deepEqual(r[field], choice[field]);
  for (const [k, n] of Object.entries(r.cost)) {
    assert.ok(ctx.bag[k] >= n && n > 0, 'cannot overdraw');
    ctx.bag[k] -= n;
  }
  for (const [k, n] of Object.entries(r.reward)) ctx.bag[k] = (ctx.bag[k] || 0) + n;
  p.xp += r.xp;
  return r;
}
function path(p, id, keys) {
  let result;
  for (const key of keys.split(' ')) {
    const q = journal(p.story, p.ctx).find(v => v.id === id && !v.done);
    assert.ok(q, 'No ' + id + ' entry for ' + key);
    assert.equal(q.site, here(p, q.npc).site);
    result = pick(p, q.npc, id, key);
  }
  return result;
}
function refuse(p, npc, id, ctx = here(p, npc)) {
  const before = structuredClone(p);
  assert.equal(choose(p.story, npc, id, ctx).ok, false);
  assert.deepEqual(p, before);
}
function quiet(p) {
  path(p, 'opening', 'cart');
  path(p, 'bread', 'loan owed names wheels commons');
  path(p, 'river', 'light wood three lease mix ferries');
  path(p, 'crown', 'grain scrap ring petition hour assembly');
}

test('Exile opens with three real choices. A story command belongs to one speaker, place and turn.', () => {
  const p = player();
  const choices = visit(p, 'mara').choices;
  assert.deepEqual(choices.map(o => o.key), ['grain', 'cart', 'case']);
  assert.ok(choices.every(o => !o.disabled && !Object.keys(o.cost).length));
  refuse(p, 'mara', choices[0].id, here(p, 'ivo'));
  refuse(p, 'mara', 'toString');
  assert.equal(dialogue(p.story, 'home', here(p, 'home')).choices.length, 0);
  const out = path(p, 'opening', 'grain');
  assert.deepEqual(out.reward, { grain: 4 });
  assert.equal(out.signal.kind, 'cargo');
  refuse(p, 'mara', choices[0].id);
  const first = visit(p, 'ivo', 'personal').choices[0];
  refuse(p, 'nell', first.id);
  const other = player();
  path(other, 'opening', 'case');
  assert.equal(visit(other, 'sefa', 'crown').choices[0].key, 'order');
  assert.ok(!visit(p, 'sefa', 'crown').choices.some(o => o.key === 'order'));
});

test('Safiye keeps the revision 10 receipts while the player sees the toll gate', () => {
  for (const [key, text, shown] of [
    ['petition', 'The watch captain reads the signatures. He unlocks the grille and gives Safiye her own key.', /guard list/],
    ['bond', 'Safiye walks out with her book. She stays at the fort to hear claims from the families.', /through the gate/],
    ['pass', 'Safiye comes out holding a travel pass. “I’ll take my desk outside. Let them come to me.”', /toll book/],
  ]) {
    const p = player('hearth', { grain: 10, coin: 10, wood: 10 });
    path(p, 'opening', 'case');
    const first = path(p, 'crown', 'grain');
    assert.equal(p.story.history[0].text, 'Safiye passes a waybill through the grille. “This load left the keep before the rain. Ask the driver.”');
    assert.match(first.message, /under your cuff/);
    assert.equal(timeline(p.story)[0].text, first.message);
    path(p, 'crown', 'press ring');
    assert.equal(visit(p, 'sefa', 'crown').title, 'The toll gate');
    assert.equal(journal(p.story, p.ctx).find(q => q.id === 'crown').title, 'The toll gate');
    const result = path(p, 'crown', key);
    assert.equal(p.story.history[0].title, 'Outside the grille');
    assert.equal(p.story.history[0].text, text);
    assert.equal(result.signal.text, 'Outside the grille');
    assert.equal(result.title, 'The toll gate');
    assert.match(result.message, shown);
    assert.equal(timeline(p.story)[0].text, result.message);
    assert.equal(timeline(p.story)[0].title, result.title);
  }
});

test('Going straight to court or the ferry earns a personal answer before the claim', () => {
  const p = player('iron');
  const visitors = CAST.filter(c => c.id !== 'mara');
  const first = visitors.map(c => visit(p, c.id));
  assert.equal(new Set(first.map(q => q.text)).size, visitors.length);
  for (const q of first) {
    assert.match(q.text, /Mara.*Greywood Camp/);
    assert.equal(q.choices.length, 0);
  }
  assert.match(visit(p, 'varric').text, /Father.*exile/);
  assert.doesNotMatch(visit(p, 'ivo').text, /exile/);
  p.ctx.deceased = ['mara'];
  for (const c of visitors) {
    const q = visit(p, c.id);
    assert.match(q.text, /cart ledger.*Greywood Camp/);
    assert.doesNotMatch(q.text, /ask Mara|find Mara|see Mara/i);
  }
  assert.equal(p.story.turn, 0);
});

test('Keep talking after the six crews free Safiye cannot send you back to the gate', () => {
  const p = player('iron', { wood: 8 });
  path(p, 'opening', 'case');
  p.ctx.stats.rescue = 1;
  path(p, 'crown', 'order crews petition');
  const result = pick(p, 'varric', 'crown', 'order');
  assert.match(result.message, /grain|granary/);
  assert.match(result.message, /your name/);
  const resumed = JSON.parse(JSON.stringify(p));
  for (const scene of [p, resumed]) {
    const q = visit(scene, 'varric', 'crown');
    assert.match(q.text, /Oda.*Lambing Hill/);
    assert.doesNotMatch(q.text, /guard bars|toll fort/i);
    assert.equal(q.choices.length, 0);
    const record = structuredClone(scene);
    record.ctx.deceased = ['oda'];
    assert.match(visit(record, 'varric').text, /record|book|accounts|papers/);
    path(scene, 'crown', 'boards');
    assert.equal(visit(scene, 'varric', 'crown').title, 'The price of a name');
    path(scene, 'crown', 'compact');
    assert.doesNotMatch(visit(scene, 'varric').text, /guard bars|toll fort/i);
  }
});

test('Mara has already hauled the wreck ashore. Both visits and Nell’s account remember the claim.', () => {
  const encounters = new Set(), memories = new Set();
  for (const claim of ['grain', 'cart', 'case']) {
    const p = player();
    p.ctx.day = 16;
    const opening = visit(p, 'mara');
    assert.equal(opening.title, 'Seven sacks');
    assert.match(opening.text, /your brother Varric says you killed your father, the king.*king’s seal/i);
    assert.match(opening.text, /guild/i);
    const result = path(p, 'opening', claim);
    assert.match(result.message, claim === 'cart' ? /wheel/ : /cart bed/);
    const resumed = JSON.parse(JSON.stringify(p));
    const measured = visit(resumed, 'nell', 'bread');
    assert.match(measured.text, claim === 'grain' ? /Greywood/ : /guild/i);
    const first = visit(resumed, 'mara', 'personal');
    encounters.add(first.text);
    pick(resumed, 'mara', 'personal', '0');
    assert.equal(visit(resumed, 'mara', 'personal').choices.length, 0);
    resumed.ctx.day++;
    const second = visit(resumed, 'mara', 'personal');
    encounters.add(second.text);
    const other = structuredClone(resumed);
    for (const [i, branch] of [resumed, other].entries()) {
      pick(branch, 'mara', 'personal', String(i));
      const memory = family(branch.story).people.find(p => p.id === 'mara').text;
      assert.equal(timeline(branch.story)[0].detail, memory);
      memories.add(memory);
    }
  }
  assert.equal(encounters.size, 6);
  assert.equal(memories.size, 6);
});

test('the first bearing follows the salvage. Ivo recognises the same three dents in either campaign order.', () => {
  for (const claim of ['grain', 'cart', 'case']) {
    const p = player();
    path(p, 'opening', claim);
    const [first] = journal(p.story, p.ctx);
    assert.equal(first.npc, claim === 'case' ? 'sefa' : 'nell');
    assert.match(first.text, claim === 'case' ? /order/ : claim === 'cart' ? /cart/ : /barley/);
    assert.equal(journal(p.story, p.ctx).length, 3);
    if (claim === 'case') {
      path(p, 'crown', 'order ring');
      assert.match(visit(p, 'ivo', 'river').text, /father/);
      path(p, 'river', 'bell');
      assert.equal(journal(p.story, p.ctx)[0].npc, 'tam');
      continue;
    }
    path(p, 'river', 'bell');
    path(p, 'crown', 'key book');
    assert.match(visit(p, 'ivo', 'crown').text, /dents/);
    path(p, 'crown', 'ring');
  }
});

test('Exile can settle every charter without a fight, an initial balance, a building or prior deeds', () => {
  const a = player(), b = player();
  quiet(a);
  path(b, 'opening', 'cart');
  path(b, 'bread', 'loan owed names wheels commons');
  const loaded = JSON.parse(JSON.stringify(b));
  path(loaded, 'river', 'light wood three lease mix ferries');
  path(loaded, 'crown', 'grain scrap ring petition hour assembly');
  assert.deepEqual(loaded, a);
  assert.deepEqual(benefits(a.story), { craft: 1, guard: 0, harvest: 0, rest: 3, trade: 1 });
  assert.ok(journal(a.story).every(q => q.done));
  assert.equal(a.ctx.stats.kills, undefined);
  const events = timeline(a.story);
  assert.equal(events.at(-1).title, 'Seven sacks');
  assert.equal(events[0].title, 'Thirteen chairs');
});

test('Exile catches a changed public works discount and unaffordable costs before applying a decision', () => {
  const p = player('winter', { wood: 4 });
  path(p, 'opening', 'grain');
  path(p, 'river', 'light wood three');
  p.ctx.built.house = 1;
  const free = visit(p, 'oda', 'river').choices.find(o => o.key === 'plots');
  assert.deepEqual(free.cost, {});
  p.ctx.built.house = 0;
  p.ctx.bag.wood += 6;
  refuse(p, 'oda', free.id);
  const paid = visit(p, 'oda', 'river').choices.find(o => o.key === 'plots');
  assert.ok(paid.cost.wood > 0);
  p.ctx.bag.wood = 0;
  refuse(p, 'oda', paid.id);
  p.ctx.bag.wood = NaN;
  refuse(p, 'oda', paid.id);
});

test('Exile gives a wrong signal a different, recoverable outcome. Winter adds work without forcing combat.', () => {
  const p = player('winter', { stone: 6, herb: 4, wood: 4, grain: 5 });
  path(p, 'opening', 'case');
  path(p, 'river', 'bell stone');
  const skilled = structuredClone(p);
  path(p, 'river', 'two');
  assert.equal(journal(p.story)[0].site, 'hill');
  path(p, 'river', 'work');
  path(skilled, 'river', 'three');
  assert.ok(skilled.xp > p.xp);
  assert.equal(skilled.ctx.bag.coin, 3);
  assert.equal(p.ctx.bag.coin, undefined);
  path(p, 'river', 'road');
  assert.equal(p.ctx.bag.stone, 0);
  assert.equal(journal(p.story)[0].site, 'marsh');
  path(p, 'river', 'tea spans');
  path(p, 'crown', 'order rescue grave');
  p.ctx.stats.kills = 8;
  assert.ok(!visit(p, 'sefa', 'crown').choices.some(o => o.key === 'escort'));
  path(p, 'crown', 'petition order charter compact');
  assert.equal(benefits(p.story).craft, 2);
  assert.equal(benefits(p.story).guard, 1);
});

test('Exile courtship requires separate visits, an unrelated adult, no other partner and two willing people', () => {
  const p = player('road');
  quiet(p);
  for (const id of ['ivo', 'nell', 'ren', 'varric']) pick(p, id, 'personal', '0');
  assert.equal(visit(p, 'ivo', 'personal').choices.length, 0);
  p.ctx.day++;
  for (const id of ['ivo', 'nell', 'ren', 'varric']) pick(p, id, 'personal', id === 'ren' ? '1' : '0');
  assert.equal(visit(p, 'varric', 'personal').choices.length, 0);
  pick(p, 'ren', 'personal', 'ask');
  assert.equal(family(p.story).court, '');
  assert.equal(visit(p, 'ren', 'personal').choices.length, 0);
  const ask = visit(p, 'ivo', 'personal').choices.find(o => o.key === 'ask');
  const child = structuredClone(p);
  child.story.age = 17;
  refuse(child, 'ivo', ask.id);
  const relative = structuredClone(p);
  relative.story.kin.push('ivo');
  refuse(relative, 'ivo', ask.id);
  pick(p, 'ivo', 'personal', 'ask');
  assert.equal(visit(p, 'nell', 'personal').choices.length, 0);
  assert.equal(visit(p, 'ivo', 'personal').choices.length, 0);
  p.ctx.day++;
  const friends = structuredClone(p);
  pick(friends, 'ivo', 'personal', 'no');
  assert.equal(visit(friends, 'ivo', 'personal').choices.length, 0);
  pick(p, 'ivo', 'personal', 'yes');
  assert.equal(family(p.story).partner, 'Ivo');
  assert.deepEqual(benefits(p.story), benefits(friends.story));
  assert.equal(p.xp, friends.xp);
  pick(p, 'home', 'relationship', 'leave');
  assert.equal(family(p.story).partner, '');
  assert.equal(visit(p, 'ivo', 'personal').choices.length, 0);
  assert.ok(visit(p, 'nell', 'personal').choices.some(o => o.key === 'ask'));
});

test('Exile permits a solo succession and changes the cast, crisis, and inherited benefit without resetting the shared world', () => {
  const p = player('hearth', { wood: 4, grain: 4, stone: 4, iron: 4 });
  quiet(p);
  const original = cast(p.story), firstTitles = campaigns(p.story).map(v => v.title);
  pick(p, 'home', 'home', 'apprentice');
  pick(p, 'home', 'home', 'plan');
  const wait = pick(p, 'home', 'home', 'wait');
  assert.doesNotMatch(wait.title, /\?$/);
  assert.equal(p.story.generation, 1);
  assert.equal(p.story.legacy, null);
  pick(p, 'home', 'home', 'plan');
  const prior = structuredClone(p.ctx), successor = family(p.story).heir;
  const signed = pick(p, 'home', 'home', 'sign');
  assert.doesNotMatch(signed.title, /\?$/);
  assert.ok(signed.message.includes(successor));
  assert.match(signed.message, /letter.*household book/i);
  assert.equal(family(p.story).name, successor);
  const resumed = JSON.parse(JSON.stringify(p));
  assert.ok(visit(resumed, 'home', 'home').choices.some(o => o.key === 'letter'));
  assert.deepEqual(journal(resumed.story, resumed.ctx).filter(q => !q.done).map(q => q.id), ['bread', 'river', 'crown']);
  assert.deepEqual(p.ctx, prior);
  assert.equal(family(p.story).generation, 2);
  assert.ok(family(p.story).age >= 18);
  assert.equal(family(p.story).partner, '');
  assert.notDeepEqual(campaigns(p.story).map(v => v.title), firstTitles);
  assert.deepEqual(cast(p.story).map(p => p.site), original.map(p => p.site));
  assert.ok(cast(p.story).every((p, i) => p.name !== original[i].name));
  assert.deepEqual(benefits(p.story), { craft: 1, guard: 0, harvest: 0, rest: 0, trade: 0 });
  path(p, 'crown', 'family vote assembly');
  path(p, 'river', 'high crew clerk ferries');
  path(p, 'bread', 'pool benches return seed');
  assert.ok(journal(p.story).every(q => q.done));
  assert.ok(timeline(p.story).length <= 24);
});

test('Exile tracks a friend’s actual task. The friend can cover one ordinary assembly job without romance.', () => {
  const p = player();
  path(p, 'opening', 'cart');
  path(p, 'bread', 'loan owed names wheels commons');
  pick(p, 'nell', 'personal', '1');
  p.ctx.day++;
  pick(p, 'nell', 'personal', '0');
  pick(p, 'nell', 'personal', 'friends');
  const entry = () => family(p.story).people.find(v => v.id === 'nell');
  assert.match(entry().hint, /granary/);
  const request = visit(p, 'nell', 'favour').choices[0];
  refuse(p, 'nell', request.id);
  p.ctx.built.granary = 1;
  pick(p, 'nell', 'favour', 'help');
  assert.equal(entry().help, true);
  refuse(p, 'nell', request.id);
  pick(p, 'home', 'assembly', '0');
  assert.equal(journal(p.story, p.ctx)[0].npc, 'nell');
  p.ctx.stats.trade = 1;
  pick(p, 'nell', 'assembly', 'fee');
  assert.equal(p.story.council.support, 3);
  assert.equal(p.story.partner, null);
});

test('Exile times assembly challenges in work shifts. A wrong job costs support. Travel, waiting and passive sales do not.', () => {
  const p = player();
  path(p, 'opening', 'cart');
  path(p, 'bread', 'loan owed names wheels commons');
  pick(p, 'home', 'assembly', '2');
  const late = structuredClone(p);
  late.ctx.stats.craft = 1;
  assert.match(journal(late.story, late.ctx)[0].text, /moved on/);
  pick(late, 'nell', 'assembly', 'withdraw');
  assert.equal(late.story.council.support, 1);
  p.ctx.day += 5;
  p.ctx.stats = { trade: 4, passiveTrade: 4, explore: 12 };
  assert.match(journal(p.story, p.ctx)[0].text, /2 shifts left/);
  p.ctx.stats.trade++;
  p.ctx.stats.harvest = 1;
  p.ctx.stats.fish = 1;
  const fee = pick(p, 'nell', 'assembly', 'fee');
  assert.equal(fee.reward.coin, 6);
  assert.equal(p.story.council.support, 4);
  pick(p, 'home', 'assembly', 'guard');
  assert.equal(benefits(p.story).guard, 1);
  assert.equal(visit(p, 'home', 'assembly').choices.length, 0);
  p.ctx.day++;
  assert.notEqual(visit(p, 'home', 'assembly').title, 'The night shift');
});

test('A restored assembly cannot change the job, count passive orders, keep unearned support or create an adviser',()=>{
  const p=player();
  path(p,'opening','cart');
  path(p,'bread','loan owed names wheels commons');
  p.ctx.stats={trade:7,passiveTrade:3,harvest:8,fish:5};
  pick(p,'home','assembly','2');
  const invalid=(...edits)=>{
    assert.equal(validHousehold(p.story,p.ctx),true);
    for(const edit of edits){
      const {story,ctx}=structuredClone(p);
      edit(story,ctx);
      assert.equal(validHousehold(story,ctx),false,String(edit));
    }
  };
  invalid(
    s=>{s.pledge.key='unknown';},
    s=>{s.pledge.budget++;},
    s=>{s.pledge.goals.trade=0;},
    s=>{s.pledge.start.fish=6;},
    s=>{s.pledge.strict=false;},
    s=>{s.pledge.work=2;},
    (_,c)=>{c.stats.passiveTrade++;},
  );
  p.ctx.stats.trade++;
  p.ctx.stats.fish++;
  p.ctx.stats.harvest++;
  pick(p,'nell','assembly','fee');
  pick(p,'home','assembly','guard');
  invalid(
    s=>{s.council.round++;},
    s=>{s.council.day=0;},
    s=>{s.council.support=5;},
    s=>{s.council.support=0;},
    s=>{s.council.last='reign';},
    s=>{s.council.post='ghost';},
  );
  for(let support=3;support>=0;support--){
    p.ctx.day++;
    pick(p,'home','assembly','0');
    pick(p,'home','assembly','withdraw');
    assert.equal(p.story.council.support,support);
    assert.equal(benefits(p.story).guard,support?1:0);
  }
});

test('The job agreed at the assembly stays the same when a friend offers to help later',()=>{
  const p=player();
  path(p,'opening','cart');
  path(p,'bread','loan owed names wheels commons');
  pick(p,'home','assembly','0');
  const forged=structuredClone(p.story);
  forged.pledge.goals.trade--;
  assert.equal(validHousehold(forged,p.ctx),false);
  pick(p,'nell','personal','1');
  p.ctx.day++;
  pick(p,'nell','personal','0');
  pick(p,'nell','personal','friends');
  p.ctx.built.granary=1;
  pick(p,'nell','favour','help');
  p.ctx.stats.trade=1;
  assert.match(journal(p.story,p.ctx)[0].text,/Trade 1\/2/);
  p.ctx.stats.trade++;
  pick(p,'nell','assembly','fee');
});

test('Exile asks for six investigated landmarks. A wrong turn can be corrected and the numbered tools persist exactly once.', () => {
  const p = player();
  quiet(p);
  p.ctx.visited = ['summit', 'woods', 'ruins', 'harbour', 'hollow', 'falls'];
  p.ctx.finds = [];
  pick(p, 'home', 'trail', 'track');
  assert.equal(journal(p.story, p.ctx)[0].npc, null);
  assert.equal(journal(p.story, p.ctx)[0].site, 'woods');
  assert.equal(findClue('camp'), '');
  for (const site of p.ctx.visited) {
    assert.match(findClue(site), /mark [1-6]/);
    p.ctx.finds.push(site);
  }
  assert.equal(journal(p.story, p.ctx)[0].npc, 'home');
  const line = visit(p, 'home', 'trail').text;
  assert.match(line, /TAP.*COLD.*ANVIL.*THREE/);
  pick(p, 'home', 'trail', 'ivo');
  pick(p, 'ivo', 'trail', 'smith');
  pick(p, 'tam', 'trail', 'new');
  assert.match(visit(p, 'tam', 'trail').text, /COLD/);
  pick(p, 'tam', 'trail', 'old');
  const before = visit(p, 'tam', 'trail').choices[0];
  pick(p, 'tam', 'trail', 'craft');
  assert.equal(validHousehold(p.story,p.ctx),true);
  for(const edit of [
    s=>{s.relic.rank='rest';},s=>{s.relic.serial+='0';},s=>{s.trail={npc:'tam',open:true};},
    (_,c)=>{c.finds.pop();},
  ]){
    const {story,ctx}=structuredClone(p);
    edit(story,ctx);
    assert.equal(validHousehold(story,ctx),false,String(edit));
  }
  refuse(p, 'tam', before.id);
  const mark = p.story.relic.serial;
  assert.ok(mark);
  for (const key of ['tenant', 'plan', 'sign']) pick(p, 'home', 'home', key);
  assert.equal(benefits(p.story).craft, 1);
  assert.equal(p.story.relic.serial, mark);
  assert.equal(visit(p, 'home', 'trail').choices.length, 0);
  assert.ok(Buffer.byteLength(JSON.stringify(p.story)) < 10000);
});

test('Exile’s family transfer needs a partner, explicit confirmation and an adult heir', () => {
  const p = player();
  quiet(p);
  assert.ok(!visit(p, 'home', 'home').choices.some(x => x.key === 'family'));
  pick(p, 'nell', 'personal', '0');
  p.ctx.day++;
  pick(p, 'nell', 'personal', '0');
  pick(p, 'nell', 'personal', 'ask');
  p.ctx.day++;
  pick(p, 'nell', 'personal', 'yes');
  const nomination = pick(p, 'home', 'home', 'family');
  assert.match(nomination.message, /accept as an adult/);
  pick(p, 'home', 'home', 'plan');
  const leave = structuredClone(p);
  pick(leave, 'home', 'relationship', 'leave');
  assert.equal(family(leave.story).heir, '');
  const sign = visit(p, 'home', 'home').choices.find(o => o.key === 'sign');
  refuse(leave, 'home', sign.id);
  const young = structuredClone(p);
  young.story.heir.age = 17;
  refuse(young, 'home', sign.id);
  assert.equal(family(p.story).generation, 1);
  pick(p, 'home', 'home', 'sign');
  assert.equal(family(p.story).generation, 2);
  assert.equal(family(p.story).age, 22);
  assert.equal(family(p.story).partner, '');
  assert.ok(!visit(p, 'nell', 'personal').text.includes('Nell'));
  assert.equal(family(p.story).lineage[0].partner, 'Nell');
  pick(p, 'nell', 'personal', '0');
  p.ctx.day++;
  pick(p, 'nell', 'personal', '0');
  assert.ok(!visit(p, 'nell', 'personal').choices.some(x => x.key === 'ask'));
});

test('An absent spouse cannot consent again. A joint offer still needs a new review and an adult choice.', () => {
  const p = player();
  quiet(p);
  function lose(q) {
    q.ctx.deceased = ['nell'];
    const w = { day: ++q.ctx.day, players: { p1: q } };
    closePost(w, 'nell');
    const once = structuredClone(q.story);
    closePost(w, 'nell');
    assert.deepEqual(q.story, once);
    assert.equal(q.story.court, null);
    assert.equal(q.story.partner, null);
    assert.ok(validHousehold(q.story, q.ctx));
  }
  pick(p, 'nell', 'personal', '0');
  p.ctx.day++;
  pick(p, 'nell', 'personal', '0');
  pick(p, 'nell', 'personal', 'ask');
  p.ctx.day++;
  const court = structuredClone(p);
  lose(court);
  assert.equal(court.story.ties.nell.state, 'closed');
  pick(p, 'nell', 'personal', 'yes');
  const noOffer = structuredClone(p);
  lose(noOffer);
  assert.equal(noOffer.story.ties.nell.state, 'widowed');
  assert(!visit(noOffer, 'home', 'home').choices.some(q => q.key === 'family'));
  pick(p, 'home', 'home', 'family');
  pick(p, 'home', 'home', 'plan');
  const sign = visit(p, 'home', 'home').choices.find(o => o.key === 'sign');
  const who = p.story.heir.name;
  lose(p);
  assert.equal(p.story.handover, false);
  assert.match(p.story.history[0].text, /Nell died/);
  assert.equal(p.story.heir.parent,'nell');
  const forged = structuredClone(p);
  forged.story.heir.parent='mara';
  assert(!validHousehold(forged.story, forged.ctx));
  const changed = structuredClone(p);
  pick(changed, 'home', 'home', 'change');
  assert(!visit(changed, 'home', 'home').choices.some(q => q.key === 'family'));
  pick(p, 'home', 'home', 'plan');
  refuse(p, 'home', sign.id);
  pick(p, 'home', 'home', 'sign');
  assert.equal(p.story.name, who);
  assert.equal(p.story.age, 22);
  assert.deepEqual(p.story.kin, ['nell']);
  assert.equal(p.story.lineage[0].partnerAge, 29);
  assert.equal(p.story.lineage[0].late, true);
  assert.equal(family(p.story).people.find(q => q.id === 'nell').name, 'Nell');
  const witness = visit(p,'nell','personal');
  assert(!witness?.topics.some(q => q.id === 'personal'));
  if (witness) assert.equal(witness.speaker, 'Nell · Record');
  const bad = structuredClone(p.story);
  bad.memorial.nell = bad.generation;
  assert(!validHousehold(bad, p.ctx));
  pick(p, 'home', 'home', 'letter');
  const letter = visit(p, 'home', 'home');
  assert.match(letter.text, /late parent, Nell/);
  assert.deepEqual(letter.choices.map(q => q.key), ['file','close']);
  pick(p, 'home', 'home', 'file');
  settleNext(p);
  transfer(p);
  assert.equal(p.story.generation, 3);
  assert.equal(family(p.story).people.find(q => q.id === 'nell').name, 'Nell');
  p.story.lineage[1].partnerAge += 22;
  assert(!validHousehold(p.story, p.ctx));
});

test('A finished assembly claim can be filed once at home. An open promise can end without blame.', () => {
  const p = player();
  path(p, 'opening', 'cart');
  path(p, 'bread', 'loan owed names wheels commons');
  pick(p, 'home', 'assembly', '2');
  p.ctx.deceased = ['nell'];
  const interim = structuredClone(p);
  pick(interim, 'home', 'assembly', 'release');
  assert.equal(interim.story.council.support, 2);
  p.ctx.stats = { trade: 1, harvest: 1, fish: 1 };
  assert.equal(journal(p.story,p.ctx)[0].npc, 'home');
  const stale = visit(p, 'home', 'assembly').choices[0];
  assert.equal(pick(p, 'home', 'assembly', 'fee').reward.coin,6);
  assert.equal(p.story.pledge,null);
  refuse(p, 'home', stale.id);
});

function settleNext(p) {
  path(p, 'crown', 'family vote assembly');
  path(p, 'river', 'high crew clerk ferries');
  path(p, 'bread', 'pool benches return commons');
}

function transfer(p, key = 'apprentice') {
  pick(p, 'home', 'home', key);
  pick(p, 'home', 'home', 'plan');
  pick(p, 'home', 'home', 'sign');
}

test('The shepherd reads both groves across generations without adding a quest or claiming somebody else’s work',()=>{
  const p=player();
  assert.notEqual(visit(p,'oda','orchard').topic,'orchard');
  quiet(p);
  const first=visit(p,'oda','orchard');
  assert.equal(first.speaker,'Oda');
  assert.equal(first.topic,'orchard');
  assert.notEqual(visit(p,'oda').topic,'orchard');
  for(const word of ['forked oak','Lambing Hill','Darkwood','white rump','striped feather','fallen twigs'])
    assert.match(first.text,new RegExp(word));
  for(const [guarded,saplings,trees,news] of [
    [1,0,0,/after rain/],[1,1,0,/first leaves/],[0,0,1,/beneath it for fallen wood/],[0,0,3,/3 new oaks/],
  ]){
    p.ctx.orchard={guarded,saplings,trees};
    const before=structuredClone(p);
    const view=visit(p,'oda','orchard');
    assert.deepEqual(view.choices,[]);
    assert.match(view.text,news);
    assert.ok(!journal(p.story,p.ctx).some(row=>row.id==='orchard'));
    assert.deepEqual(p,before);
  }
  transfer(p);
  const next=visit(p,'oda','orchard');
  assert.notEqual(next.speaker,first.speaker);
  assert.match(next.text,/3 new oaks/);
});

test('A transfer closes the outgoing household’s work. A promise needs an answer even after preparing the papers.', () => {
  const p = player();
  quiet(p);
  pick(p, 'home', 'home', 'apprentice');
  pick(p, 'home', 'home', 'plan');
  pick(p, 'home', 'assembly', '2');
  const sign = () => visit(p, 'home', 'home').choices.find(o => o.key === 'sign');
  assert.match(sign().disabled, /assembly/i);
  refuse(p, 'home', sign().id);
  pick(p, 'home', 'assembly', 'withdraw');
  assert.equal(p.story.council.support, 1);
  pick(p, 'home', 'home', 'sign');
  assert.equal(family(p.story).years, 22);
  assert.equal(family(p.story).lineage[0].age, 47);
  assert.equal(family(p.story).lineage[0].partnerAge, null);
});

test('The child cannot hand over to themself. The parents age through the 22-year jump.', () => {
  const p = player();
  quiet(p);
  pick(p, 'nell', 'personal', '1');
  p.ctx.day++;
  pick(p, 'nell', 'personal', '0');
  pick(p, 'nell', 'personal', 'ask');
  p.ctx.day++;
  pick(p, 'nell', 'personal', 'yes');
  transfer(p, 'family');
  const f = family(p.story);
  pick(p, 'home', 'home', 'apprentice');
  assert.notEqual(family(p.story).heir, f.name);
  assert.equal(f.lineage[0].partnerAge, 51);
  assert.equal(f.lineage[0].heir, f.name);
  assert.equal(f.age, 22);
});

test('Six households keep disjoint names even at different points in the family book', () => {
  const names = new Map();
  for (let household = 0; household < 6; household++) {
    const p = player('hearth', { coin: 100, grain: 100, wood: 100 });
    p.story = createStory({ seed: 41, difficulty: 'hearth', household });
    for (let generation = 1; generation <= 10; generation++) {
      if (generation === 1) quiet(p); else settleNext(p);
      const f = family(p.story);
      for (const key of ['apprentice', 'tenant']) {
        pick(p, 'home', 'home', key);
        const { heir } = family(p.story);
        assert.ok(![f.name, ...f.lineage.map(g => g.name), ...f.people.map(p => p.name)].includes(heir));
        if (names.has(heir)) assert.equal(names.get(heir), household);
        names.set(heir, household);
        pick(p, 'home', 'home', 'change');
      }
      transfer(p, generation % 2 ? 'apprentice' : 'tenant');
    }
    assert.equal(family(p.story).lineage.length, 6);
    assert.equal(family(p.story).years, 220);
    assert.ok(Buffer.byteLength(JSON.stringify(p.story)) < 10000);
  }
});

test('Eight generations have eight different neighbours per post. They remember the visit and can each refuse.', () => {
  const p = player('hearth', { coin: 100, grain: 100, wood: 100 });
  const identities = new Set(), seeds = new Set(), names = new Set(), stories = new Set();
  for (let generation = 1; generation <= 8; generation++) {
    if (generation === 1) quiet(p); else settleNext(p);
    const faces = cast(p.story);
    for (const face of faces) {
      const { id, name, seed, identity } = face;
      const { text } = visit(p, id, 'personal');
      assert.ok(!stories.has(text), name + ' repeated someone else’s story');
      stories.add(text);
      assert.ok(identity && !identities.has(identity), name + ' needs a distinct identity');
      identities.add(identity);
      assert.ok(seed && !seeds.has(seed), name + ' needs a distinct look');
      seeds.add(seed);
      assert.ok(!names.has(name));
      names.add(name);
      pick(p, id, 'personal', '0');
    }
    p.ctx.day++;
    for (const { id, name, age } of faces) {
      if (['nell', 'ivo', 'ren'].includes(id)) {
        assert.ok(age >= 18);
        const replies = new Set();
        for (const answer of ['0', '1']) {
          const copy = structuredClone(p);
          pick(copy, id, 'personal', answer);
          const reply = pick(copy, id, 'personal', 'ask');
          const courts = family(copy.story).court === name;
          replies.add(courts);
          copy.ctx.day++;
          if (courts) {
            pick(copy, id, 'personal', 'yes');
            assert.equal(family(copy.story).partner, name);
            pick(copy, 'home', 'relationship', 'leave');
          } else {
            assert.notEqual(visit(copy, id, 'personal').text, reply.message);
          }
          assert.equal(visit(copy, id, 'personal').choices.length, 0);
        }
        assert.equal(replies.size, 2, name + ' can both accept and decline');
      }
      pick(p, id, 'personal', '1');
    }
    assert.deepEqual(cast(JSON.parse(JSON.stringify(p.story))), faces);
    transfer(p);
  }
});

test('An offer received while the papers are out disables the signature until closed', () => {
  const p = player();
  quiet(p);
  pick(p, 'home', 'home', 'apprentice');
  pick(p, 'home', 'home', 'plan');
  const signature = visit(p, 'home', 'home').choices[0];
  p.ctx.activeContract = true;
  assert.match(visit(p, 'home', 'home').choices[0].disabled, /delivery agreement/);
  refuse(p, 'home', signature.id);
  p.ctx.activeContract = false;
  pick(p, 'home', 'home', 'sign');
  assert.equal(family(p.story).generation, 2);
});

test('An elder can send a letter across a handover. The family keeps a reply. Sending supplies is optional and happens once.', () => {
  const p = player('hearth', { grain: 9, wood: 9 });
  quiet(p);
  pick(p, 'nell', 'personal', '1');
  p.ctx.day++;
  pick(p, 'nell', 'personal', '0');
  pick(p, 'nell', 'personal', 'ask');
  p.ctx.day++;
  pick(p, 'nell', 'personal', 'yes');
  transfer(p, 'family');
  const post = cast(p.story).find(x => x.id === 'nell');
  assert.equal(journal(p.story).some(q => q.id === 'letter'), false);
  pick(p, 'home', 'home', 'letter');
  const note = visit(p, 'home', 'home');
  assert.match(note.title, /Nell/);
  assert.match(note.text, /51/);
  assert.ok(note.text.includes(post.name));
  const local = structuredClone(p);
  pick(local, 'home', 'home', 'reply');
  assert.equal(journal(local.story).some(q => q.id === 'letter'), false);
  pick(local, 'home', 'home', 'letter');
  assert.deepEqual(visit(local,'home','home').choices.map(x=>x.key), ['close']);
  pick(p, 'home', 'home', 'carry');
  const q = journal(p.story, p.ctx).find(q => q.id === 'letter');
  assert.equal(q.npc, 'nell');
  assert.equal(q.site, post.site);
  const rich = JSON.parse(JSON.stringify(p));
  const cost = visit(p, 'nell', 'letter').choices.find(x => x.key === 'supply');
  assert.ok(Object.keys(cost.cost).length);
  p.ctx.bag = {};
  refuse(p, 'nell', cost.id);
  const small = pick(p, 'nell', 'letter', 'work');
  const large = pick(rich, 'nell', 'letter', 'supply');
  assert.notEqual(small.message, large.message);
  assert.notDeepEqual(small.reward, large.reward);
  assert.equal(journal(rich.story).some(q=>q.id==='letter'), false);
  refuse(rich, 'nell', cost.id);
  pick(rich, 'home', 'home', 'letter');
  assert.ok(visit(rich,'home','home').text.includes(large.message));
  pick(rich, 'home', 'home', 'close');
  assert.ok(visit(rich,'home','home').choices.some(x=>x.key==='apprentice'));
});

test('A friend may write without a marriage. A carried letter never traps a player into another trip.', () => {
  const p = player('hearth', { wood: 9, grain: 9, coin: 12 });
  quiet(p);
  pick(p, 'tam', 'personal', '0');
  p.ctx.day++;
  pick(p, 'tam', 'personal', '1');
  transfer(p);
  pick(p, 'home', 'home', 'letter');
  assert.match(visit(p, 'home', 'home').title, /Tam/);
  pick(p, 'home', 'home', 'carry');
  settleNext(p);
  pick(p, 'home', 'home', 'tenant');
  assert.match(visit(p, 'home', 'home').choices.find(x=>x.key==='plan').disabled, /letter/i);
  pick(p, 'home', 'home', 'letter');
  pick(p, 'home', 'home', 'reply');
  pick(p, 'home', 'home', 'plan');
  pick(p, 'home', 'home', 'sign');
  assert.equal(family(p.story).years, 44);
});

test('A friend notices the season, finished works and real help. A declined proposal stays closed.', () => {
  const p = player();
  quiet(p);
  pick(p, 'nell', 'personal', '1');
  p.ctx.day++;
  pick(p, 'nell', 'personal', '1');
  pick(p, 'nell', 'personal', 'ask');
  p.ctx.day++;
  p.ctx.season = 'winter';
  const winter = visit(p,'nell','personal').text;
  p.ctx.season = 'summer';
  assert.notEqual(winter, visit(p,'nell','personal').text);
  const lines = () => Array.from({length: 6}, (_,i) => {
    const scene = dialogue(p.story,'nell',{...here(p,'nell'),day:p.ctx.day+i},'personal');
    assert.equal(scene.choices.length,0);
    return scene.text;
  });
  assert.doesNotMatch(lines().join(' '), /granary|dry shelf/);
  p.ctx.built.granary = 1;
  assert.match(lines().join(' '), /granary/);
  assert.doesNotMatch(lines().join(' '), /dry shelf/);
  pick(p,'nell','favour','help');
  const before = JSON.stringify(p.story);
  const result = lines();
  assert.match(result.join(' '), /dry shelf/);
  assert.equal(new Set(result).size, 5);
  assert.equal(JSON.stringify(p.story), before);
});

test('Opening a household requires an adult, the right decisions for that person, and a consistent family line', () => {
  const p = player();
  assert.ok(validHousehold(p.story));
  quiet(p);
  for (const id of ['nell','ivo','varric']) pick(p,id,'personal','0');
  p.ctx.day++;
  for (const id of ['nell','ivo','varric']) pick(p,id,'personal','0');
  pick(p,'nell','personal','ask');
  p.ctx.day++;
  pick(p,'nell','personal','yes');
  pick(p,'home','home','family');
  function invalid(...edits) {
    for (const edit of edits) {
      const copy = structuredClone(p.story);
      edit(copy);
      assert.equal(validHousehold(copy),false,String(edit));
    }
  }
  invalid(
    s=>{s.age=17;},
    s=>{s.heir.age=15;},
    s=>{s.partner='varric';s.ties.nell.state='friend';s.ties.varric.state='married';},
    s=>{s.court='ivo';s.ties.ivo.state='courting';},
    s=>{s.ties.ivo.state='married';},
    s=>{s.ties.nell.answer=1;},
    s=>{s.ties.nell.state='declined';},
    s=>{s.ties.ivo.day=1;},
    s=>{s.ties.nell.day=2;},
    s=>{s.ties.nell.day=s.day+1;},
    s=>{s.kin.push('nell');},
    s=>{s.history.push(...s.history);},
    s=>{s.history[0].generation++;},
    s=>{s.endings.bread='reign';}
  );
  pick(p,'home','home','plan');
  pick(p,'home','home','sign');
  invalid(
    s=>{s.kin=[];},
    s=>{s.partner='nell';s.ties.nell={state:'married',first:0,answer:0,day:s.day};},
    s=>{s.lineage[0].partnerAge=19;},
    s=>{s.lineage[0].name=s.name;},
    s=>{s.legacy.letter.age=10;},
    s=>{s.legacy.letter.npc='unknown';},
    s=>{s.legacy.letter.answer='work';s.legacy.letter.carry=true;}
  );
});

test('Three family transfers exclude every related post. A tenant takes over independently of the former family.', () => {
  let p = player('hearth', { coin: 100, grain: 100, wood: 100 });
  const familyPosts = ['nell', 'ivo', 'ren'];
  quiet(p);
  for (const post of familyPosts) {
    pick(p, post, 'personal', '1');
    p.ctx.day++;
    let accepted;
    for (const answer of ['0','1']) {
      const fork = structuredClone(p);
      pick(fork, post, 'personal', answer);
      pick(fork, post, 'personal', 'ask');
      if (family(fork.story).court) accepted = fork;
    }
    assert.ok(accepted);
    p = accepted;
    p.ctx.day++;
    pick(p, post, 'personal', 'yes');
    transfer(p, 'family');
    settleNext(p);
  }
  assert.deepEqual(p.story.kin, familyPosts);
  for (const post of familyPosts) pick(p, post, 'personal', '0');
  p.ctx.day++;
  for (const post of familyPosts) {
    pick(p, post, 'personal', '0');
    assert.equal(visit(p, post, 'personal').choices.length, 0);
  }
  const relatives = cast(p.story).filter(person => familyPosts.includes(person.id));
  transfer(p, 'tenant');
  assert.deepEqual(p.story.kin, []);
  for (const post of familyPosts) pick(p, post, 'personal', '0');
  p.ctx.day++;
  // This tenant can form a new family at a formerly protected post.
  const courted = new Set();
  for (const post of familyPosts) {
    for (const answer of ['0','1']) {
      const tenant = structuredClone(p);
      pick(tenant, post, 'personal', answer);
      pick(tenant, post, 'personal', 'ask');
      if (!tenant.story.court) continue;
      tenant.ctx.day++;
      pick(tenant, post, 'personal', 'yes');
      settleNext(tenant);
      transfer(tenant, 'family');
      assert.deepEqual(tenant.story.kin, [post]);
      courted.add(post);
    }
    pick(p, post, 'personal', '1');
    assert.ok(visit(p, post, 'personal').choices.some(c => c.key === 'ask'));
  }
  assert.deepEqual([...courted], familyPosts);
  settleNext(p);
  transfer(p, 'apprentice');
  // The household now has no kin at those posts. A file cannot backdate
  // that exception to a marriage of the previous family.
  for (const person of relatives) {
    const edited = structuredClone(p.story), lastRelative = edited.lineage[1];
    assert.equal(lastRelative.generation, 4);
    lastRelative.partner = person.name;
    lastRelative.partnerAge = person.age + 22;
    assert.equal(validHousehold(edited), false, person.name);
  }
});

test('Seeded campaign interleavings reach every charter, preserve the household and stay below 10 kB', () => {
  const endings = new Set();
  for (let seed = 0; seed < 12; seed++) {
    const random = mulberry32(seed);
    const draw = list => list[Math.floor(random()*list.length)];
    const difficulty = ['winter','road','iron','hearth'][seed%4];
    const supplies = ['wood','grain','fish','stone','iron','herb','coin'];
    const p = player(difficulty,Object.fromEntries(supplies.map(k=>[k,240])),seed);
    p.story = createStory({ seed, difficulty, household: seed%6 });
    p.ctx.stats = { rescue: 5, kills: 5, explore: 6, craft: 4, trade: 3, fish: 4, harvest: 7 };
    p.ctx.built = { house: 1, boat: 1 };
    p.ctx.finds = ['woods','hollow','harbour','summit','ruins','falls'];
    const chooseAny = (who, id) => {
      const scene = visit(p,who,id);
      const choice = draw(scene.choices.filter(o=>!o.disabled));
      assert.ok(choice, 'No action at ' + scene.title);
      const result = pick(p,who,id,choice.key);
      if (result.ending) endings.add(result.ending);
      assert.ok(Buffer.byteLength(JSON.stringify(p.story)) < 10000);
    };
    chooseAny('mara','opening');
    for (let i = 0; i < (seed===0 ? 10 : 3); i++) {
      const active = () => journal(p.story,p.ctx).filter(q=>!q.done);
      if (i) {
        pick(p,'home','home','letter');
        pick(p,'home','home','carry');
        chooseAny(active().find(q=>q.id==='letter').npc,'letter');
      }
      for (let step = 0; step < 35 && active().length; step++) {
        const q = draw(active());
        chooseAny(q.npc,q.id);
      }
      assert.equal(active().length,0);
      for (const who of CAST) chooseAny(who.id,'personal');
      p.ctx.day++;
      for (const who of CAST) {
        chooseAny(who.id,'personal');
        chooseAny(who.id,'favour');
      }
      pick(p,'home','assembly','2');
      for (const [job, count] of Object.entries(p.story.pledge.goals)) {
        p.ctx.stats[job] += count;
        if (job === 'fish') p.ctx.stats.harvest += count;
      }
      pick(p,active()[0].npc,'assembly','fee');
      chooseAny('home','assembly');
      if (!i) {
        pick(p,'home','trail','tam');
        pick(p,'tam','trail','old');
        chooseAny('tam','trail');
      }
      transfer(p,'tenant');
    }
  }
  assert.deepEqual([...endings].sort(), ['assembly','commons','compact','ferries','reeds','reign','scales','seed','spans']);
});

test('Each of the first seven successors can prove a different local claim, hire help or pass along an unproven account', () => {
  const p = player('hearth', { coin: 90, grain: 90, stone: 90, wood: 90, wool: 90, iron: 90, rope: 90 });
  quiet(p);
  const work = [
    ['bread','fish','seed'], ['river','harvest','reeds'], ['crown','craft','assembly'],
    ['bread','trade','seed'], ['river','craft','ferries'], ['crown','trade','compact'],
    ['bread','fish','scales'],
  ];
  const incidents = new Set();
  for (const [focus,job,law] of work) {
    transfer(p);
    p.ctx.stats[job] = 17;
    const start = journal(p.story,p.ctx).find(q=>q.id===focus);
    const q = visit(p,start.npc,focus);
    assert.ok(q.choices.some(c=>c.key==='commission'));
    path(p,focus,'commission');
    const offer = journal(p.story,p.ctx).find(q=>q.id===focus);
    incidents.add(offer.title);
    const evidence = visit(p,offer.npc,focus).choices.find(c=>c.key==='own');
    assert.ok(evidence.disabled);
    refuse(p,offer.npc,evidence.id);
    const beneficiary = structuredClone(p), messenger = structuredClone(p);
    path(beneficiary,focus,'hire b');
    path(messenger,focus,'word a');
    assert.equal(messenger.story.decisions.grant, undefined);
    assert.ok(beneficiary.story.decisions.grant);
    assert.notEqual(beneficiary.story.decisions.grant,law);
    if (job === 'trade') {
      p.ctx.stats.trade++;
      p.ctx.stats.passiveTrade = (p.ctx.stats.passiveTrade || 0) + 1;
      refuse(p,offer.npc,evidence.id);
    }
    p.ctx.stats[job]++;
    path(p,focus,'own a');
    assert.equal(p.story.decisions.grant,law);
    assert.ok(validHousehold(p.story,p.ctx));
    const beforeWork=structuredClone(p.ctx);
    beforeWork.stats[job]--;
    assert.equal(validHousehold(p.story,beforeWork),false);
    const invalid = structuredClone(p.story);
    invalid.decisions.grant = beneficiary.story.decisions.grant;
    assert.equal(validHousehold(invalid), false);
    for(const fork of [p,messenger]) {
      if(focus==='bread')path(fork,focus,'late');
      if(focus==='river')path(fork,focus,'crew');
    }
    const offerTo = fork => {
      const row = journal(fork.story,fork.ctx).find(q=>q.id===focus);
      return visit(fork,row.npc,focus).choices.find(c=>c.key===law);
    };
    const proved=offerTo(p), ordinary=offerTo(messenger);
    assert.deepEqual(proved.cost,{});
    if(!Object.keys(ordinary.cost).length)assert.deepEqual(proved.reward,{coin:3});
    else assert.notDeepEqual(proved.cost,ordinary.cost);
    path(p,focus,law);
    if (focus!=='river')path(p,'river','high crew clerk ferries');
    if (focus!=='bread')path(p,'bread','pool benches late commons');
    if (focus!=='crown')path(p,'crown','family vote assembly');
  }
  assert.equal(incidents.size,7);
});

test('A Long winter field commission needs two fresh observations. An unpaid courier always has a route.', () => {
  const p = player('winter',{ wood:12, grain:10, stone:6 });
  path(p,'opening','cart');
  path(p,'bread','loan owed names wheels commons');
  path(p,'river','bell stone three lease back beds ferries');
  path(p,'crown','grain scrap ring petition hour charter assembly');
  transfer(p);
  p.ctx.stats.fish=40;
  path(p,'bread','commission');
  const proof=visit(p,'ren','bread').choices.find(c=>c.key==='own');
  p.ctx.stats.fish++;
  refuse(p,'ren',proof.id);
  const unpaid=structuredClone(p);
  unpaid.ctx.bag={};
  path(unpaid,'bread','word b late commons');
  p.ctx.stats.fish++;
  path(p,'bread','own b late scales');
});

function helpNeighbour(p, post) {
  pick(p, post, 'personal', '0');
  assert.notEqual(visit(p, post, 'table').topic, 'table');
  p.ctx.day++;
  pick(p, post, 'personal', '0');
  assert.notEqual(visit(p, post, 'table').topic, 'table');
  pick(p, post, 'favour', 'help');
  assert.equal(visit(p, post, 'table').topic, 'table');
}

function tableFounder(post) {
  const p = player('hearth', { wood: 60, grain: 60, rope: 20, coin: 30, fish: 10, stone: 10 });
  quiet(p);
  p.ctx.stats = { trade: 6, harvest: 9, craft: 3, fish: 4, explore: 6, rescue: 1 };
  p.ctx.visited = ['summit'];
  p.ctx.built = { house: 1, tower: 0 };
  helpNeighbour(p, post);
  return p;
}

test('Ren’s letter and room keep 2.0 receipts while the family reads about medicine', () => {
  const p = tableFounder('ren');
  pick(p, 'ren', 'table', 'hire');
  const release = 'The two households part on good terms. ';
  const room = 'The healer keeps a dry bed. Salves come downriver with the morning boat.';
  function check(q, result, saved) {
    assert.equal(q.story.history[0].text, saved);
    assert.equal(timeline(q.story)[0].text, result.message);
    assert.match(result.message, /medicine/i);
  }
  const first = structuredClone(p);
  check(first, pick(first, 'ren', 'table', 'end'), release + room);
  transfer(p);
  pick(p, 'home', 'home', 'letter');
  pick(p, 'home', 'home', 'carry');
  const reply = pick(p, 'ren', 'letter', 'supply');
  check(p, reply, 'Every boat on the water can see the way back. The healer tucks a little salve into your bag.');
  pick(p, 'home', 'home', 'letter');
  assert.ok(visit(p, 'home', 'home').text.includes(reply.message));
  pick(p, 'home', 'home', 'close');
  const heir = structuredClone(p);
  check(heir, pick(heir, 'home', 'table', 'leave'), release + room);
  pick(p, 'home', 'table', 'private');
  const buyer = visit(p, 'ren', 'table').speaker;
  check(p, pick(p, 'ren', 'table', 'sell'), buyer + ' pays you six crowns and takes the key. ' + room);
  assert.match(family(p.story).table.text, /Medicine comes downriver/);
  assert.match(visit(p, 'home', 'table').text, /Medicine comes downriver/);
});

test('Any of eight neighbours can make an offer after a joint errand. The two holders decide for themselves.', () => {
  const wants = { mara:'open', ivo:'hire', nell:'open', tam:'hire', sefa:'open', varric:'hire', oda:'open', ren:'open' };
  const records = new Set(), objects = new Set();
  for (const { id, site, name, age } of CAST) {
    const start = tableFounder(id);
    assert.equal(family(start.story).table.site, site);
    assert.equal(family(start.story).table.npc, id);
    assert.match(family(start.story).people.find(x => x.id === id).hint, /Long table/);
    for (const terms of ['hire','open']) {
      const p = structuredClone(start), proposal = visit(p, id, 'table');
      const first = proposal.choices.find(row => row.key === terms);
      const broke = structuredClone(p);
      broke.ctx.bag = {};
      refuse(broke, id, first.id);
      pick(p, id, 'table', terms);
      const signing = timeline(p.story)[0];
      assert.ok(signing.detail.startsWith(first.label + '. '));
      refuse(p, id, first.id);
      assert.equal(family(p.story).partner, '');
      const bad = structuredClone(p.story);
      bad.ties[id].help = false;
      assert.equal(validHousehold(bad), false);
      transfer(p);
      assert.deepEqual(timeline(p.story).find(row => row.npc === id && row.title === proposal.title), signing);
      const card = family(p.story).table;
      assert.equal(card.site, 'camp');
      assert.equal(card.npc, 'home');
      assert.equal(journal(p.story, p.ctx).find(q => q.id === 'table').optional, true);
      const elder = visit(p, 'home', 'table');
      assert.ok(elder.text.includes(name + ', now ' + (age + 22)));
      records.add(elder.text);
      objects.add(card.title);
      pick(p, 'home', 'table', 'private');
      const q = family(p.story).table;
      assert.equal(q.npc, id);
      assert.equal(q.site, site);
      const speaker = visit(p, id, 'table');
      assert.notEqual(speaker.speaker, name);
      assert.ok(q.text.includes(speaker.speaker));
      const keep = speaker.choices.find(x => x.key === 'keep');
      if (terms !== wants[id]) {
        assert.ok(keep.disabled.includes(speaker.speaker));
        refuse(p, id, keep.id);
        pick(p, id, 'table', 'leave');
      } else {
        assert.equal(keep.disabled, '');
        pick(p, id, 'table', 'keep');
      }
      const memory = visit(p, 'home', 'table').text;
      assert.ok(memory.includes(name) && memory.includes(speaker.speaker));
      assert.ok(!journal(p.story,p.ctx).some(item => item.id === 'table'));
      assert.equal(family(p.story).table.npc, 'home');
    }
  }
  assert.equal(objects.size, 8);
  assert.equal(records.size, 16);
});

test('Turning down a lease closes it. Giving up signed work does not sell it or compel the other household.', () => {
  const p = tableFounder('nell');
  const xp = p.xp;
  pick(p, 'nell', 'personal', 'friends');
  const no = structuredClone(p);
  pick(no, 'nell', 'table', 'decline');
  assert.notEqual(visit(no, 'nell', 'table').topic, 'table');
  assert.deepEqual(no.ctx.bag, p.ctx.bag);
  assert.equal(family(no.story).table, null);
  pick(p, 'nell', 'table', 'hire');
  assert.equal(benefits(p.story).harvest, 1);
  const paid = structuredClone(p.ctx.bag);
  pick(p, 'nell', 'table', 'end');
  assert.deepEqual(paid, p.ctx.bag);
  assert.equal(benefits(p.story).harvest, 0);
  assert.notEqual(visit(p, 'nell', 'table').topic, 'table');
  assert.equal(p.xp, xp);
  assert.equal(family(p.story).people.find(row => row.id === 'nell').relation, 'Friend');
  helpNeighbour(p, 'ren');
  pick(p, 'ren', 'table', 'open');
  assert.equal(family(p.story).table.npc, 'ren');
  transfer(p);
  assert.match(visit(p, 'home', 'table').text, /Ren, now 50/);
  assert.ok(!visit(p, 'home', 'table').text.includes('Nell'));
});

test('A missing partner leaves a deed, without a false appearance at supper or a second payment.', () => {
  const p = tableFounder('nell');
  pick(p, 'nell', 'table', 'hire');
  const before = structuredClone(p);
  const lose = q => {
    q.ctx.deceased = ['nell'];
    const w = { day: ++q.ctx.day, players: { p1: q } };
    closePost(w,'nell');
    const once = structuredClone(q.story);
    closePost(w,'nell');
    assert.deepEqual(q.story, once);
    assert.ok(validHousehold(q.story,q.ctx));
  };
  const earned = benefits(before.story);
  lose(before);
  assert.deepEqual(benefits(before.story), earned);
  transfer(before);
  transfer(p);
  const stale = visit(p, 'home', 'table').choices[0].id;
  lose(p);
  refuse(p, 'home', stale);
  for (const q of [p,before]) {
    assert.equal(q.story.lineage[0].table.outcome, 'closed');
    assert.match(visit(q, 'home', 'table').text, /The post closed/);
    assert.deepEqual(visit(q, 'home', 'table').choices, []);
    assert.equal(q.ctx.bag.coin,p.ctx.bag.coin);
    assert.ok(!journal(q.story,q.ctx).some(m=>m.id==='table'));
  }
});

test('A working parent can come to supper. The same record can lead to a buyout, a trial, or a quiet expiry.', () => {
  const p = tableFounder('nell');
  pick(p, 'nell', 'table', 'hire');
  pick(p, 'nell', 'personal', 'ask');
  p.ctx.day++;
  pick(p, 'nell', 'personal', 'yes');
  transfer(p, 'family');
  assert.match(visit(p, 'home', 'table').text, /Your parent Nell, now 51/);
  assert.equal(benefits(p.story).harvest, 0);
  pick(p, 'home', 'home', 'letter');
  pick(p, 'home', 'home', 'reply');
  assert.match(visit(p, 'home', 'table').text, /I kept your reply/);
  pick(p, 'home', 'table', 'private');
  const sale = visit(p, 'nell', 'table').choices.find(c => c.key === 'sell');
  const expired = structuredClone(p), bought = structuredClone(p);
  pick(bought, 'nell', 'table', 'sell');
  assert.equal(bought.ctx.bag.coin, p.ctx.bag.coin + 6);
  refuse(bought, 'nell', sale.id);
  assert.equal(benefits(bought.story).harvest, 0);
  pick(p, 'nell', 'table', 'joint');
  refuse(p, 'nell', sale.id);
  const share = visit(p, 'nell', 'table').choices.find(c => c.key === 'share');
  refuse(p, 'nell', share.id);
  p.ctx.stats.harvest++;
  pick(p, 'nell', 'table', 'share');
  assert.equal(benefits(p.story).harvest, 1);
  assert.equal(benefits(p.story).rest, 2);
  assert.equal(p.ctx.bag.coin, expired.ctx.bag.coin);
  assert.equal(validHousehold(p.story, expired.ctx), false);
  settleNext(expired);
  for (const key of ['apprentice','plan']) pick(expired, 'home', 'home', key);
  assert.match(visit(expired, 'home', 'home').text, /Long table expires/);
  pick(expired, 'home', 'home', 'sign');
  assert.match(family(expired.story).table.text, /agreement ran out/);
  assert.equal(benefits(expired.story).harvest, 0);
  refuse(expired, 'nell', sale.id);
});

test('A kept promise leaves one generation a skill. The household remembers the people after the skill expires.', () => {
  const p = tableFounder('tam');
  pick(p, 'tam', 'table', 'hire');
  transfer(p, 'tenant');
  pick(p, 'home', 'table', 'private');
  pick(p, 'tam', 'table', 'keep');
  assert.equal(benefits(p.story).craft, 1);
  const copy = family(p.story);
  copy.lineage[0].table.outcome = 'leave';
  assert.equal(benefits(p.story).craft, 1);
  const old = visit(p,'home','table').text;
  settleNext(p);
  transfer(p, 'tenant');
  assert.equal(benefits(p.story).craft, 1);
  assert.equal(family(p.story).table.text, old);
  assert.match(visit(p,'tam','personal').text,/double hinge/);
  settleNext(p);
  transfer(p, 'tenant');
  assert.equal(benefits(p.story).craft, 0);
  assert.equal(visit(p, 'home', 'table').text, old);
  assert.match(old, /Tam left us a double hinge/);
});

test('A hard winter trial needs two new active trades. Restore refuses invented work, terms or a coerced signature.', () => {
  const p = player('winter', { wood: 16, grain: 12, stone: 6, rope: 2, coin: 12 });
  path(p,'opening','cart');
  path(p,'bread','loan owed names wheels commons');
  path(p,'river','bell stone three lease back beds ferries');
  path(p,'crown','grain scrap ring petition hour charter assembly');
  p.ctx.stats = { trade: 16, passiveTrade: 4 };
  helpNeighbour(p, 'mara');
  pick(p, 'mara', 'table', 'hire');
  transfer(p);
  pick(p, 'home', 'table', 'joint');
  const offer = visit(p, 'mara', 'table').choices.find(c => c.key === 'share');
  p.ctx.stats.trade += 2;
  p.ctx.stats.passiveTrade++;
  refuse(p, 'mara', offer.id);
  assert.match(journal(p.story,p.ctx).find(q=>q.id==='table').text, /1\/2/);
  const waiting = structuredClone(p);
  p.ctx.stats.trade++;
  pick(p, 'mara', 'table', 'share');
  assert.equal(benefits(p.story).trade, 1);
  assert.equal(benefits(p.story).rest, 1);
  assert.equal(validHousehold(p.story, waiting.ctx), false);
  assert.equal(validHousehold(p.story, { stats: { trade: '18', passiveTrade: 4 } }), false);
  for (const edit of [
    row=>row.mark++, row=>row.day++, row=>row.day=1, row=>row.post='stranger', row=>row.outcome='keep',
    row=>row.outcome='sell', row=>row.outcome='lapse', row=>row.route='private', row=>row.terms='mine',
  ]) {
    const s = structuredClone(p.story);
    edit(s.lineage[0].table);
    assert.equal(validHousehold(s,p.ctx), false, String(edit));
  }
});

test('A gift of a half share requires a second visit. Hearing, refusal, a changed fee and an offer from another seat cannot sign it.', () => {
  const claims = [
    ['mara','open','Ada'], ['ivo','hire','Edra'], ['nell','open','Orla'], ['tam','hire','Piet'],
    ['sefa','open','Bea'], ['varric','hire','Aksel'], ['oda','open','Tess'], ['ren','open','Frida'],
  ];
  for (const [post, use, tenant] of claims) {
    const p = tableFounder(post);
    pick(p, post, 'table', use);
    transfer(p);
    const holder = cast(p.story).find(h => h.id === post);
    const old = CAST.find(h => h.id === post);
    pick(p, 'home', 'table', 'private');
    pick(p, post, 'table', 'keep');
    const before = benefits(p.story);
    path(p, 'crown', 'family ask');
    assert.deepEqual(benefits(p.story), before);
    const deed = visit(p, post, 'crown');
    assert.equal(deed.speaker, holder.name);
    assert.ok(deed.text.includes(tenant));
    assert.deepEqual(deed.choices.map(row => row.key), ['back','give']);
    const giving = deed.choices.at(-1);
    assert.match(giving.detail, /Permanently give up/);
    assert.ok(giving.id.length < 256);
    const forged = structuredClone(p);
    forged.story.household++;
    refuse(forged, post, giving.id);
    refuse(p, post, giving.id, { ...here(p,post), day: p.ctx.day + 1 });
    const revised = structuredClone(p);
    revised.ctx.built.tower++;
    assert.match(visit(revised, post, 'crown').text, /already covers/);
    refuse(revised, post, giving.id);
    const retreat = structuredClone(p);
    path(retreat, 'crown', 'back');
    refuse(retreat, post, giving.id);
    assert.deepEqual(benefits(retreat.story), before);
    path(retreat, 'crown', 'vote');
    assert.ok(visit(retreat, 'varric', 'crown').choices.find(o=>o.key==='reign').cost.coin > 0);
    const good = structuredClone(p);
    path(good, 'crown', 'give');
    refuse(good, post, giving.id);
    assert.equal(Object.values(benefits(good.story)).reduce((a,b)=>a+b,0),1);
    assert.deepEqual(visit(good, 'varric', 'crown').choices.find(o=>o.key==='reign').cost, {});
    const tampered = structuredClone(good);
    tampered.story.lineage[0].table.given = false;
    assert.equal(validHousehold(tampered.story,tampered.ctx),false);
    path(good, 'crown', 'reign');
    path(good, 'river', 'high crew clerk ferries');
    path(good, 'bread', 'pool benches return commons');
    transfer(good);
    const memory = family(good.story).table.text;
    for (const name of [old.name,holder.name,tenant]) assert.ok(memory.includes(name), memory);
    assert.equal(Object.values(benefits(good.story)).reduce((a,b)=>a+b,0),1);
  }
});

test('a decision entered by the flood register preserves its revision 10 wording on disk',()=>{
  const p=player('hearth',{wood:8,stone:8,grain:8});
  path(p,'opening','cart');
  path(p,'river','light wood three');
  p.ctx.deceased=['oda','ivo'];
  for(const [npc,key,stored,label] of [
    ['oda','plots','Move the homes uphill','Mark out house plots uphill'],
    ['ivo','reeds','Pay crews to move homes uphill','Pay crews to clear the high plots'],
  ]){
    const offer=visit(p,npc,'river').choices.find(c=>c.key===key);
    assert.equal(offer.label,label);
    const reply=pick(p,npc,'river',key);
    const receipt=name=>'You enter “'+name+'” in the flood register. The seal goes beside your name.';
    assert.equal(p.story.history[0].text,receipt(stored));
    assert.equal(reply.message,receipt(label));
    assert.equal(timeline(p.story)[0].text,receipt(label));
  }
});


test('Safiye introduces both leads for each opening without changing their receipts',()=>{
  for(const opening of ['grain','cart','case']) {
    for(const key of ['key','grain',...(opening==='case'?['order']:[])]) {
      const p=player();
      path(p,'opening',opening);
      if(opening==='cart') path(p,'river','bell');
      const before=visit(p,'sefa','crown');
      assert.match(before.text,/bill for two keys and a grain shipment record/);
      assert(before.text.trim().split(/\s+/).length<43);
      assert.equal(before.choices.some(o=>o.key==='order'),opening==='case');
      if(key==='order') assert.match(before.choices.find(o=>o.key==='order').detail,/ferry bell/);
      const result=pick(p,'sefa','crown',key);
      const expected={key:'Safiye points to the bill for two keys in the old king’s name. “Ask Tam who took the second.”',
        grain:'Safiye passes a waybill through the grille. “This load left the keep before the rain. Ask the driver.”',
        order:'“That’s his hand. He chose to flood the farms.” Safiye points to a second line. “Ring the bell at midnight.”'};
      assert.equal(p.story.history[0].text,expected[key]);
      assert(result.ok);
    }
  }
});
