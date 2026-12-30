// One gift per household. The donor signs for stock they can spare. Only
// the change in supply reaches another seat, never the door or the letter.
import { keyChoice, keyEntry, keyVisit } from './key-scenes.js';
import { shelfChoice, shelfEntry, shelfVisit } from './shelf.js';
import { FULL_REVISION } from '../simulation.js';
import { learningRules } from '../rules.js';
import { gone, unavailable } from '../absence.js';
import { conversation as visit, decide as answer, entries as missions } from './treaty.js';
import { canSpare, quote } from '../economy.js';
import { formatGoods, recipeQuote } from '../progress.js';
import { familyPage, fromHome, words } from './mill-note.js';
import { capacity, emptyPantry, received } from '../road-kitchens.js';
import { noteMarket } from './inquest.js';
import { CAST, SITES, person } from './people.js';

const title = 'The Last Notch';
const sacks = 7;
const visitTitle = 'After dark';
const reader = r => CAST.find(c => c.site === r.site)?.id;
const closed = (w, p, npc) => p.story.memorial?.[npc] || gone(w, npc);
const returnDue = (w, p, r) => r && !r.practice && r.generation === p.story.generation && w.day > r.day &&
  !closed(w, p, reader(r));
const claim = {
  grain: 'Your house once gave Greywood three of seven sacks.',
  cart: 'Your house saved the cart. The guild took all seven sacks.',
  case: 'Your house kept the king’s order. The guild took all seven sacks.',
};
const eligible = (w, p) => w.version === FULL_REVISION && p.story.generation > 1 && p.story.legacy?.endings?.bread;
const offerAt = npc => npc === 'home' ? 'camp' : CAST.find(c => c.id === npc)?.site;
const buy = (a, b) => a === b ? 'The price stays at ' + a : 'Buy price ' + a + ' → ' + b;

function receipt(w, r) {
  const place = 'Day ' + r.day + ' · ' + SITES[r.site] + '. ';
  if (r.kind === 'stall') return place + 'Your house gave the stall 7 barley. Stock rose from ' +
    r.before + ' to ' + (r.before + sacks) + '. ' + (r.ask === r.after ? 'The price stayed at ' + r.ask :
      'The price fell from ' + r.ask + ' to ' + r.after) + ' crowns each.';
  const served = w.kitchens.served - r.served;
  return place + 'Your house gave the road kitchens 7 barley. The reserve rose from ' +
    r.before + ' to ' + (r.before + sacks) + ' portions.' + (served ?
      ' Since then the kitchens have served ' + served + (served === 1 ? ' portion.' : ' portions.') : '');
}

function page(w, p, r) {
  if (r.generation !== p.story.generation) return familyPage(p.story);
  const a = r.practice;
  if (!a) return receipt(w, r) +
    (w.day > r.day && closed(w, p, reader(r)) ? ' On the back of the drawing · ' + words : '');
  const work = a.kind === 'bake' ? 'One flatbread for the stall. One for your pack.' :
    'You marked the price of barley at ' + a.price + ' crowns each.';
  return receipt(w, r) + ' Day ' + a.day + ' · ' + work;
}

export function entries(w, p, ctx) {
  const list = missions(w, p, local(w, p, 'oda', ctx));
  const shelf = shelfEntry(w, p);
  if (shelf) list.push(shelf);
  const key = keyEntry(w, p);
  if (key) list.push(key);
  if (!eligible(w, p)) return list;
  const r = p.story.notch;
  if (returnDue(w, p, r)) {
    list.push({ id: 'notch', title: visitTitle, campaign: 'Household', npc: reader(r), site: r.site, optional: true,
      done: false, text: 'Ask about the mill drawing at ' + SITES[r.site] + '. Bring ' +
        formatGoods(recipeQuote(w, p, 'bread').cost) + ' or 1 timber.' });
  } else {
    list.push({ id: 'notch', title, campaign: 'Household', npc: 'home', site: 'camp', optional: true, done: !!r,
      text: r ? page(w, p, r) : 'Read the drawing at home, or bring 7 barley to a village post and ask about Mill door.' });
  }
  return list;
}

function reserved(p) {
  if (p.bag.grain < sacks) return 'Need 7 barley.';
  if (canSpare(p, 'grain', sacks)) return '';
  return p.pact?.held && p.pact.key === 'grain' ? 'Keep the barley you promised for work.' :
    'Your trade run needs this barley.';
}

// The caller checks physical reach again before applying a choice. A carter
// on the road cannot put grain on the shelves back home.
function offers(w, p, npc, site) {
  const s = p.story, before = w.market[site].grain, stock = w.kitchens?.stock ?? 0;
  const ask = quote(w, p, site, 'grain').buy, after = quote(w, p, site, 'grain', sacks).buy;
  const stamp = ['notch', s.seed, s.household, s.generation, s.turn, w.day, npc, site, s.opening,
    p.bag.grain, before, ask, after, stock, received(w)];
  const lock = reserved(p);
  const offer = (key, label, detail, disabled) => ({
    id: [...stamp, key].join('.'), key, label, detail, cost: { grain: sacks }, reward: {}, xp: 0, disabled: disabled || lock,
  });
  const space = capacity - stock;
  return [
    offer('stall', 'Give to ' + SITES[site] + ' stall', 'Put 7 barley on the stall. Anyone can buy it. Stock ' + before + ' → ' + (before + sacks) +
      '. ' + buy(ask, after) + ' crowns each.',
      Number.isSafeInteger(before + sacks) && Number.isSafeInteger((w.inquest?.serial ?? 0) + sacks) ? '' : 'The stall is full.'),
    offer('kitchens', 'Give to the road kitchens', 'Give 7 barley for emergency meals. It will not be sold. ' +
      (space < sacks ? 'Reserve ' + stock + ' of ' : 'Reserve ' + stock + ' → ' + (stock + sacks) + ' of ') + capacity + '.',
      space < sacks ? 'Room for ' + space + ' of 7. Try later.' :
        !Number.isSafeInteger(received(w) + sacks) ? 'The kitchens are full.' : ''),
  ];
}

function hold(p, key, n, name) {
  if (p.bag[key] < n) return 'Need ' + n + ' ' + name + '.';
  return canSpare(p, key, n) ? '' : 'Keep what you promised for work or trade.';
}

// The two loaves come from the same recipe as the pack. The stall gets
// one. The host credits only the remainder, with no wage or extra XP.
function returnVisit(w, p, npc) {
  const s = p.story, r = s.notch, site = r.site;
  const ask = quote(w, p, site, 'grain').buy;
  const served = r.kind === 'kitchens' ? w.kitchens.served - r.served : 0;
  const report = r.kind === 'kitchens' ?
    'Since your gift the kitchens have served ' + (served ? served + (served === 1 ? ' portion.' : ' portions.') : 'no portions.') :
    ask === r.after ? 'Barley still costs ' + ask + ' crowns here.' :
    'Barley cost ' + r.after + ' crowns after your gift. Today it costs ' + ask + ' crowns.';
  const stamp = ['notch', s.seed, s.household, s.generation, s.turn, w.day, npc, r.day, r.kind, r.after ?? served, ask];
  const recipe = recipeQuote(w, p, 'bread'), keep = recipe.yield.bread - 1;
  const shelf = w.market[site].bread;
  const room = [p.bag.bread + keep, shelf + 1, (w.inquest?.serial ?? 0) + 1].every(Number.isSafeInteger);
  return { title: visitTitle, text: report + ' Turn the drawing over. The child wrote ' + words,
    choices: [
      { id: [...stamp, recipe.cost.grain, keep, p.bag.grain, p.bag.bread, shelf, 'bake'].join('.'),
        key: 'bake', label: 'Bake for the late shift',
        detail: 'Keep ' + keep + ' flatbread. Give 1 to the stall for sale. Stock ' + shelf + ' → ' + (shelf + 1) + '.',
        cost: recipe.cost, reward: { bread: keep }, xp: 0,
        disabled: recipe.lock || hold(p, 'grain', recipe.cost.grain, 'barley') || (room ? '' : 'No room for more flatbread.') },
      { id: [...stamp, p.bag.wood, 'tally'].join('.'), key: 'tally', label: 'Teach the count',
        detail: 'Carve a tally. Keep today’s barley price in your journal · ' + ask + ' crowns each.',
        cost: { wood: 1 }, reward: {}, xp: 0, disabled: hold(p, 'wood', 1, 'timber') },
    ] };
}

// Keep personal offers out of earlier households. Do not ask about a
// worker or a marked load until this step actually needs them.
function duckTerms(w, p) {
  if (!learningRules(w)) return;
  const { generation, lineage, invitations, decisions } = p.story;
  if (generation === 1) return invitations?.tam ? {} : undefined;
  const drawing = lineage[0]?.ducks;
  if (!drawing || generation > 3) return;
  if (generation === 2 ? decisions.safety || !decisions.pass : decisions.pass) return {};
  const contact = generation === 2 ? 'tam' : decisions.fleet ? 'ren' : 'ivo';
  const item = generation === 3 ? 'bread' : drawing === 'door' ? 'rope' : 'wood';
  const promised = p.story.pledge?.goods?.[item] || 0;
  return {
    ready: !closed(w, p, 'ren') && (contact === 'ren' || !closed(w, p, 'ivo')) &&
      !w.postTraffic?.[contact]?.point && !unavailable(w, contact),
    reserved: !p.bag[item] || canSpare(p, item, 1 + promised) ? '' :
      promised ? 'Keep what you promised the Assembly.' : 'Keep what you promised for work or trade.',
  };
}

// The hill kitchen has its usual two choices even when the new one
// cannot be witnessed. It cannot spend a promised load from the pack.
function local(w, p, npc, ctx) {
  const ducks = duckTerms(w, p);
  if (ducks) ctx = { ...ctx, ducks };
  if (npc !== 'oda' || !fromHome(p.story) || closed(w, p, npc) || w.postTraffic?.[npc]?.point || unavailable(w, npc)) return ctx;
  const [key, n] = p.story.notch.note === 'words' ? ['bread', 2] : ['wood', 1];
  return { ...ctx, doorFree: p.bag[key] < n || canSpare(p, key, n) };
}

function atPost(w, p, npc, ctx) {
  if (!eligible(w, p) || ctx.day !== w.day || w.day < p.story.day || !ctx.site || offerAt(npc) !== ctx.site) return false;
  if (npc === 'home') return true;
  if (closed(w, p, npc) || w.postTraffic?.[npc]?.point || unavailable(w, npc)) return false;
  const r = p.story.notch;
  return r ? ctx.site === r.site && returnDue(w, p, r) : p.bag.grain >= sacks;
}

export function conversation(w, p, npc, ctx, topic) {
  const ordinary = visit(w, p, npc, local(w, p, npc, ctx), topic);
  const scene = keyVisit(w, p, npc, ctx, topic, shelfVisit(w, p, npc, ctx, topic, ordinary, canSpare));
  if (!scene || !atPost(w, p, npc, ctx)) return scene;
  const topics = [...scene.topics, { id: 'notch', label: 'Mill door' }];
  if (topic !== 'notch') return { ...scene, topics };
  const s = p.story;
  if (s.notch && npc !== 'home') return { ...returnVisit(w, p, npc), speaker: scene.speaker, topic, topics };
  return { title, speaker: scene.speaker, topic, topics,
    text: s.notch ? page(w, p, s.notch) :
      'The miller cut a notch for each family owed bread. A child drew the lowest one. “She let me hold the knife. She held my hand.” ' +
      claim[s.opening] + ' You can give 7 barley once, or decide later. No one pays you.',
    choices: s.notch ? [] : offers(w, p, npc, ctx.site) };
}

// An aid mark is one item. Prepare all marks before changing the room.
function stockStall(w, site, key, count) {
  const stall = { ...w.market[site] };
  const draft = { day: w.day, market: { [site]: stall }, inquest: w.inquest && { ...w.inquest } };
  for (let i = 0; i < count; i++) {
    stall[key]++;
    if (!noteMarket(draft, site, key, 1, 'aid')) return false;
  }
  w.market[site][key] = stall[key];
  w.inquest = draft.inquest;
  return true;
}

function reply(w, s, npc, offer, title, message) {
  s.day = w.day;
  s.turn++;
  s.history.unshift({ day: w.day, generation: s.generation, npc, title, text: message, speaker: 'Household' });
  s.history.length = Math.min(s.history.length, 24);
  return { ok: true, title, message, receipt: true, topic: 'notch', campaign: null, ending: null,
    xp: offer.xp, cost: offer.cost, reward: offer.reward };
}

// Read this from the authority's accepted result, never the outgoing choice.
export function notchPractice(result) {
  return result?.ok === true && result.topic === 'notch' && ['bake', 'tally'].includes(result.practice) ? result.practice : null;
}

function practice(w, p, npc, offer) {
  const s = p.story, r = s.notch, kind = offer.key;
  const work = { kind, day: w.day }, name = person(s, npc).name;
  let line;
  if (kind === 'bake') {
    if (!stockStall(w, r.site, 'bread', 1)) return { ok: false, message: 'The stall cannot take the flatbread.' };
    line = 'You tuck one flatbread into your pack. ' + name + ' sets the other on the stall, still warm.';
  } else {
    work.price = quote(w, p, r.site, 'grain').buy;
    line = 'You cut one notch for each crown. ' + name + ' counts them back by touch.';
  }
  r.practice = work;
  return { ...reply(w, s, npc, offer, visitTitle, line), practice: kind };
}

export function decide(w, p, npc, choice, ctx) {
  if (typeof choice === 'string' && choice.startsWith('secondKey.')) return keyChoice(w, p, npc, choice, ctx);
  if (typeof choice === 'string' && choice.startsWith('shelf.')) return shelfChoice(w, p, npc, choice, ctx, canSpare);
  if (typeof choice !== 'string' || !choice.startsWith('notch.')) return answer(w, p, npc, choice, local(w, p, npc, ctx));
  const s = p.story, site = ctx.site;
  const choices = !atPost(w, p, npc, ctx) ? [] : !s.notch ? offers(w, p, npc, site) :
    npc === 'home' ? [] : returnVisit(w, p, npc).choices;
  const offer = choices.find(o => o.id === choice);
  if (!offer || offer.disabled) return { ok: false, message: offer?.disabled || 'Check the stock and choose again.' };
  if (s.notch) return practice(w, p, npc, offer);
  const r = { kind: offer.key, generation: s.generation, day: w.day, site };
  let line;
  if (r.kind === 'stall') {
    const old = quote(w, p, site, 'grain');
    if (!stockStall(w, site, 'grain', sacks)) return { ok: false, message: 'The stall cannot take the grain.' };
    Object.assign(r, { before: old.stock, ask: old.buy, after: quote(w, p, site, 'grain').buy });
    line = 'You put one sack on a low bench. Small hands can reach the grain.';
  } else {
    const store = w.kitchens ??= emptyPantry();
    Object.assign(r, { before: store.stock, served: store.served });
    store.stock += sacks;
    store.gifts += sacks;
    line = 'You send the sacks without a price. The cook leaves room for seven marks.';
  }
  s.notch = r;
  const result = reply(w, s, npc, offer, title, line + ' ' + receipt(w, r));
  if (r.kind === 'kitchens') result.portions = sacks;
  return result;
}

export function validGifts(w) {
  let kitchen = 0, stall = 0;
  for (const p of Object.values(w.players)) {
    const key = p.story.secondKey, last = key?.last;
    if (last) {
      const room = last.stock < capacity && Number.isSafeInteger(last.stock + last.served + 1);
      if (last.stock > capacity || last.stock + last.served + Number(last.gave) > received(w) ||
          last.gave && !room || key.deed.keeper === 'ferry' && last.gave !== room) return false;
      kitchen += last.total;
    }
    const r = p.story.notch;
    if (!r) continue;
    if (!eligible(w, p)) return false;
    if (r.practice?.kind === 'bake') stall++;
    if (r.kind === 'stall') stall += sacks;
    else {
      if (r.before + sacks > capacity || r.served > (w.kitchens?.served ?? 0)) return false;
      kitchen += sacks;
    }
  }
  return kitchen <= (w.kitchens?.gifts ?? 0) && stall <= (w.inquest?.serial ?? 0);
}
