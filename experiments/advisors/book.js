// The book of people, the season's recap and the winter mark: three readings of what is already saved. Pure, like
// layout.js: the same save gives the same book in Node as in the page. Nothing here changes a season or a save, and
// nothing is stored: the book is replayed from the village's seeds and acts (sim toSave()).
//
// The rule of the book: it never tells what the game has not already shown.
//   A garden counts as walked only when the page says so (`walked`): it was entered in this visit to the page, in
//   this very village. Nothing is assumed: after a reload the whole book reads as the cards did.
//   Until a season's garden has been walked, a meeting is kept as the words the keeper read and chose (in the fog, the
//   moon's borrowed words, exactly as they stood on the card) and the consequences that have arrived as cards. That
//   holds on the recap too: the season has closed, its garden has not been seen.
//   Once the garden has been walked, the book speaks as the garden does: what the person says there (<id>.say), what
//   stands behind the wall (<id>.wall), and what came of it later (<id>.after). A later fact waits until the news it
//   speaks of has been read: what is still on its way (queue, pending, carry) is looked at only to keep it back.
//   A person is named as the cards have named them: the owner of the wooden bird is "the child" until a card says
//   "girl", and the trader is "at your grain scale" until a card says "trader".
import { newSeason, nextSeason, card, act, voice, returnKey, forecast, aim, isDawn, seasonName, yearOf, ending, yearEnding, garden, BY_ID, DECIDE, SEASONS, MASK_AT, HELPED_FULL, YEAR, BETTER, seasonsOf } from './sim.js';

// The people of the village, by role (STORY.md keeps roles as names). `scene` is the picture they were met in,
// `colour` their coat in the book. A person met on more than one card is one person: the widow owes three sacks,
// is cold in the firewood dilemma and has the fallow field; the young family's roof burned and they ask for beams;
// the neighbour of the fence is the neighbour you were short with.
export const PEOPLE = {
  stranger: { scene: 'gate', colour: '#c58fb0' },
  trader: { scene: 'scale', colour: '#9a8ac0' },
  neighbour: { scene: 'fence', colour: '#d0a070' },
  girl: { scene: 'toy', colour: '#e0a0b8' },
  widow: { scene: 'sacks', colour: '#8ab0a0' },
  well: { scene: 'well', colour: '#b0a48a' },
  boy: { scene: 'tree', colour: '#b07a6a' },
  headman: { scene: 'bridge', colour: '#7a9ac0' },
  shepherd: { scene: 'sheep', colour: '#c9b78a' },
  family: { scene: 'ember', colour: '#d08a6a' },
  potter: { scene: 'clay', colour: '#c08060' },
  quarrel: { scene: 'pair', colour: '#9a8ac0' },
  purse: { scene: 'purse', colour: '#8ab0a0' },
  beekeeper: { scene: 'hives', colour: '#e0c070' },
  rival: { scene: 'barn', colour: '#b07a6a' },
  school: { scene: 'school', colour: '#c58fb0' },
  harvesters: { scene: 'school', colour: '#d0a070' },
  newborn: { scene: 'ember', colour: '#7a9ac0' },
  cousin: { scene: 'pair', colour: '#d0a070' },
  child: { scene: 'pair', colour: '#e0a0b8' },
  travellers: { scene: 'gate', colour: '#8ab0a0' },
  valley: { scene: 'sacks', colour: '#6a5a7a', gone: true },
};
// Which person a card is about. A dilemma has two parties, one for each side.
const WHO = {
  stranger: 'stranger', scale: 'trader', fence: 'neighbour', sorry: 'neighbour', toy: 'girl', debt: 'widow', fallow: 'widow', 'wood.w': 'widow',
  well: 'well', apples: 'boy', rail: 'headman', flock: 'shepherd', fire: 'family', beams: 'family', clay: 'potter', quarrel: 'quarrel', purse: 'purse',
  bees: 'beekeeper', barn: 'rival', 'roof.w': 'school', 'roof.c': 'harvesters', 'wood.c': 'newborn', 'kin.w': 'cousin', 'kin.c': 'child',
  travellers: 'travellers', winter: 'valley',
};
const other = side => (side === 'w' ? 'c' : 'w');
export const whoOf = (id, side) => WHO[`${id}.${side}`] ?? WHO[id] ?? null;
const both = id => [whoOf(id, 'w'), whoOf(id, 'c')];

// One part of a line: a word key, its values, and how it is set. 'chose': the keeper's own choice, in quotation marks.
// 'said': what the person says in the garden. 'thing': told plainly. `sub` values are word keys themselves.
// `count` values are [word key, n], said as the page counts them ("3 sacks"). `from` is the season a carried card
// belongs to: the card said "From season 1: ..." and so does the book.
const part = (key, style, vars, sub, more) => ({ key, style, ...(vars ? { vars } : {}), ...(sub ? { sub } : {}), ...(more ?? {}) });
// Round-2 seasons: these two news cards say a family leaves, and under rules 2 none does (sim LEGACY_STAY). The book
// keeps the card's first sentence only, so it does not contradict the recap.
const LEGACY_STAY = new Set(['travellers.w', 'sorry.w']);

const doorsOf = s => [...s.past, ...s.items].filter(i => i.kind === 'door').length;
// Replays a save card by card. `visit(s, c, a, said, before)` is called after each act with the card that was read,
// the act, the words the chosen course was shown in, and what stood before it. Returns the season in hand, or null.
// `sim` are the page's own options for the seasons (dawnFrom), so the book reads the same aims the page shows.
function replay(save, visit, sim = {}) {
  let s = null;
  if (!save || !Array.isArray(save.seasons)) return null;
  for (const [k, x] of save.seasons.entries()) {
    const nx = k === 0 ? newSeason(x.seed, { ...sim, r: x.r }) : nextSeason(s, x.seed, { ...sim, r: x.r });
    if (!nx) break;
    s = nx;
    for (const a of x.acts) {
      const c = card(s); if (!c) break;
      const said = DECIDE.has(c.kind) ? voice(s, c, a).key : null;
      const before = { season: s.season, left: s.left, grain: s.vil.grain, vil: { ...s.vil }, blur: s.blur, empties: s.items.filter(i => i.kind === 'empty').length, doors: doorsOf(s), dawn: isDawn(c, a) };
      if (!act(s, a)) break;
      visit(s, c, a, said, before, k);
    }
  }
  return s;
}

// People whose first card does not say who they are, by that card: named in full only once a later card has.
const EARLY = { toy: 'girl', scale: 'trader' }, EARLY_WHO = new Set(Object.values(EARLY));

// A carried thank-you alternates its words, as the card did (words.js storyLine).
function laterKey(s, c) {
  const key = `later.${c.id}`;
  if (key !== 'later.toy.w') return key;
  const season = c.fromSeason ?? s.season, prior = s.history.slice(0, season - 1).filter(log => log.some(e => e.kind === 'day' && e.id === c.root));
  return prior.length % 2 ? key + '.again' : key;
}

// Every card read so far, as moments between the keeper and a person:
//   { who: [person...], season, day, kind, read: [part...], kept: [part...], cause, src, weight, gone, mark }
// `read` is what the card showed; `kept` is how the garden keeps it once the season has closed.
// Also, for the readings added on 2026-12-22 (the garden's cause, the memory line, the ledgers): `id` the card, `pick`
// the act, `fog` whether the lights were blurred when it was read, `delta` its exact change to the village, and
// `origin`: the day card (or visit) a consequence goes back to, through any ask between.
function moments(save, sim) {
  const out = [], departed = new Map();
  const s = replay(save, (s, c, a, said, before, k) => {
    const e = s.log.at(-1), season = before.season, gone = s.left - before.left;
    const m = { who: [], at: out.length, season, index: k, day: c.day, kind: c.kind, read: [], kept: null, mark: e.mark ?? null, still: e.mark === 'shut' && doorsOf(s) === before.doors, dir: e.dir ?? 0, gone, dawn: before.dawn,
      id: c.id, pick: a, fog: before.blur >= MASK_AT, delta: { g: s.vil.grain - before.vil.grain, c: s.vil.coins - before.vil.coins, f: s.vil.folk - before.vil.folk, ch: s.vil.cheer - before.vil.cheer } };
    // a card read in a later season than its cause said so ("From season 1: ...")
    const from = c.fromSeason && c.fromSeason !== season && c.id !== 'ret.home' ? { from: c.fromSeason } : null;
    // the first card that names them: "the girl whose bird...", "the trader you sold fair to..." (a second paper
    // bird comes from "the child", and names nobody)
    if (c.kind !== 'day' && EARLY[c.root] && !(c.kind !== 'return' && laterKey(s, c) === 'later.toy.w.again')) m.tells = EARLY[c.root];
    const chose = said ? part(said, 'chose') : null;
    if (c.kind === 'day') {
      const d = BY_ID[c.id];
      m.src = `${season}:${c.day}:${c.id}`;
      m.read = [chose];
      if (d.type === 'dilemma') {
        if (a === 't') {
          m.who = e.mark === 'idea' ? [...both(c.id), ...(c.id === 'wood' ? ['stranger'] : [])] : [whoOf(c.id, d.urgent)];
          m.kept = e.mark === 'idea' ? [part(`${c.id}.say.t`, 'thing')] : gone ? [part(`${c.id}.gone`, 'thing')] : null;
        } else { m.who = [whoOf(c.id, a)]; m.kept = [part(`${c.id}.say.${a}`, 'said')]; }
      } else {
        m.who = [whoOf(c.id)];
        if (a === 't') m.kept = null;
        else if (e.mark === 'self') m.kept = [part(`${c.id}.wall`, 'thing')];
        else m.kept = [part(d.type === 'classic' ? `${c.id}.say` : `${c.id}.say.${a}`, 'said')];
      }
    } else if (c.kind === 'ask' || c.kind === 'news') {
      const d = BY_ID[c.root];
      m.cause = `${c.fromSeason ?? season}:${c.from}:${c.root}`;
      m.who = [d.type === 'dilemma' ? whoOf(c.root, c.id.endsWith('.u') ? other(d.urgent) : d.urgent) : whoOf(c.root)];
      const key = laterKey(s, c);
      m.read = [part(s.r === 2 && LEGACY_STAY.has(c.id) ? `${key}.stay` : key, 'thing', { day: c.from }, null, from), ...(chose ? [chose] : [])];
    } else if (c.kind === 'return') {
      m.src = `${season}:${c.day}:${c.id}`;
      if (c.id === 'ret.home') {
        m.who = [departed.get(`${c.fromSeason}:${c.from}:${c.root}`) ?? 'valley'];
        m.read = [part('ret.home', 'thing', { s: c.fromSeason }), chose];
      } else if (c.id === 'ret.wall') {
        m.who = [whoOf(c.root)];
        m.read = [part('ret.wall', 'thing', null, { what: c.text ?? `${c.root}.wall` }, from), chose];
      } else {
        m.who = [whoOf(c.root)];
        m.read = [part(returnKey(c), 'thing', null, null, from), chose];
        if (e.mark === 'kind') m.kept = [part(`ret.${c.root}.say`, 'said')];
        else if (e.mark === 'mend') m.kept = [part(`ret.${c.root}.mend`, 'said')];
        else if (e.mark === 'self') m.kept = [part(`ret.${c.root}.wall`, 'thing')];
      }
    } else if (c.kind === 'winter') {
      m.had = before.grain; m.eat = c.eat; m.fromStore = c.fromStore; m.bought = c.bought; m.missing = c.missing; m.hungry = c.hungry;
      // the winter card's own sentence until the garden is walked; there, the empty house's
      if (gone) {
        m.who = ['valley'];
        m.read = [part(c.line === 'winter_short' && c.families === 1 ? 'winter_short1' : c.line, 'thing', { families: c.families }, { test: s.r === 2 ? 'test_old' : `test_${seasonName(s)}` }, { count: { eat: ['sacks', c.eat], bought: ['sacks', c.bought] } })];
        m.kept = [part('winter.gone', 'thing')];
      }
    } else if (c.kind === 'story') {
      m.who = ['beekeeper']; m.read = [part(c.id, 'thing')];
    }
    m.who = m.who.filter(Boolean);
    m.kept ??= m.read;
    // a family that left belongs to the person it left over: if it comes home, the book puts that with them
    if (gone) for (const it of s.items.filter(i => i.kind === 'empty').slice(before.empties)) departed.set(`${it.season}:${it.day}:${it.id}`, m.who[0] ?? 'valley');
    // an ask answers for itself too: what it schedules names the ask's own day
    if (c.kind === 'ask') m.src = `${season}:${c.day}:${c.root}`;
    // the card that scheduled this one, by its own id where the card carries it (two choices of one morning, or a
    // person's day card and their return, are then never mistaken for each other)
    const cause = !m.cause ? null : c.src
      ? out.findLast(x => x.season === (c.fromSeason ?? season) && x.day === c.from && x.id === c.src && DECIDE.has(x.kind)) ?? null
      : out.findLast(x => x.src === m.cause && DECIDE.has(x.kind)) ?? null;
    m.origin = cause ? cause.origin ?? cause.at : null;
    m.parent = cause ? cause.at : null; // the card that scheduled it, itself
    // a return goes back to the choice whose tree or wall it visits (planReturns: that thing's card, day and season),
    // and a visit to an empty house to the card its family left on (the choice, its news or an answer: the house
    // carries that card's day); `back` is that card's place
    m.root = c.root ?? c.id;
    if (c.kind === 'return') {
      const made = out.findLast(x => x.season === c.fromSeason && x.day === c.from && x.root === c.root && (c.id === 'ret.home' ? x.gone > 0 : DECIDE.has(x.kind))) ?? null;
      m.back = made ? made.at : null;
    }
    out.push(m);
  }, sim);
  return { s, list: out, departed };
}

// The person a garden figure is, by the same rule.
function personOf(it) {
  if (it.ret) return [whoOf(it.id)];
  const d = BY_ID[it.id];
  if (d?.type === 'dilemma') {
    if (it.say?.endsWith('.say.t')) return both(it.id);
    if (it.say?.endsWith('.say.u')) return [whoOf(it.id, other(d.urgent))];
    return [whoOf(it.id, it.side)];
  }
  return [whoOf(it.id)];
}

// How a person is named: as the cards read so far have named them.
const nameOf = (who, list) => (EARLY_WHO.has(who) && !list.some(m => m.tells === who) ? `who.${who}.early` : `who.${who}`);
// What has not been read yet, as season:day of the choice it comes from. Looked at only to keep a later fact back.
const awaited = s => new Set([...s.queue.filter(c => c.kind === 'news' || c.kind === 'ask'), ...s.pending, ...s.carry].filter(p => p.from != null).map(p => `${p.fromSeason ?? s.season}:${p.from}`));

// The same, by the card that scheduled each (season:day:card id), for the memory line and the ledgers: another
// choice of the same morning does not wait with it.
const awaitedOf = s => new Set([...s.queue.filter(c => c.kind === 'news' || c.kind === 'ask'), ...s.pending, ...s.carry].filter(p => p.from != null && p.src).map(p => `${p.fromSeason ?? s.season}:${p.from}:${p.src}`));

// The book: one entry for each person met, in the order they were met.
//   { who, name, scene, colour, gone, last, moments: [{ season, day, lines: [part...] }], after: { key, season, day } | null }
// `walked` is the last season whose garden the keeper has walked, as the page knows it (0: none). A garden shows
// every season up to its own, so walked seasons are always the first ones.
// A moment of a walked season reads as the garden keeps it; any other reads as its card did. `last` is the place of
// the person's latest card among all cards read, so the page can open at whoever was heard from last.
export function people(save, { walked = 0, sim } = {}) {
  const { s, list } = moments(save, sim);
  if (!s) return [];
  const seen = Math.min(walked, s.done ? s.season : s.season - 1), by = new Map();
  for (const m of list) for (const who of m.who) {
    if (!by.has(who)) by.set(who, { who, name: nameOf(who, list), ...PEOPLE[who], moments: [], after: null, last: 0 });
    const e = by.get(who); e.last = m.at;
    e.moments.push({ season: m.season, day: m.day, lines: m.season <= seen ? m.kept : m.read });
  }
  // what came of it later: only for people who stand in a garden already walked, and never ahead of its news
  const wait = awaited(s);
  for (const it of [...s.past, ...s.items]) {
    if (it.kind !== 'person' || (it.season ?? 1) > seen || it.say?.endsWith('.say.t') || wait.has(`${it.season ?? 1}:${it.day}`)) continue;
    for (const who of personOf(it)) {
      const e = by.get(who); if (!e) continue;
      // a dilemma has one later fact: the school's own (roof), or one that is true only when both were helped in the
      // end, which the person helped second tells (wood, kin)
      if (BY_ID[it.id]?.type === 'dilemma' && !it.ret && (it.id === 'roof' ? who !== 'school' : !it.say?.endsWith('.say.u'))) continue;
      e.after = { key: it.after ?? `${it.id}.after`, season: it.season ?? 1, day: it.day };
    }
  }
  return [...by.values()];
}

// The season that has just closed, before its garden: the choices that mattered, who was helped or turned away, and
// the store against what the lean days asked. null while a season is still being played.
//   choices: up to `most`, weightiest first then in the order they were made; each { who, day, lines, then }
//   helped, turned, mended: people by role. One person, one list: someone met more than once stands where the
//     keeper's latest act toward them put them (a wall gone back to is "mended", not "turned away" as well).
//   helpedCount, turnedCount, mendedCount: the garden's own counts (figures, not people)
//   names: how each person is named so far ({ girl: 'who.girl.early' } until a card has called her a girl)
//   left: families who left; winter: { meals, need, gave, bought, missing, hungry }; store: { grain, coins }
//   mark: the bar for the winter as it was eaten: the grain that stood in the store at the last meal (and what
//     earlier meals took from it), the sacks bought, the need. Grain that came in after the last meal is in `store`,
//     not in the bar.
export function recap(save, most = 3, sim) {
  const { s, list, departed } = moments(save, sim);
  if (!s || !s.done) return null;
  const mine = list.filter(m => m.season === s.season);
  // an ask's answer is not one of them: it stands under the choice it answers (`then`)
  const choices = mine.filter(m => m.src && DECIDE.has(m.kind) && m.kind !== 'ask').map(m => {
    const after = mine.filter(x => x.cause === m.src), then = after.at(-1) ?? null;
    const gone = m.gone + after.reduce((n, x) => n + x.gone, 0), turned = after.some(x => x.mark === 'mend' || x.mark === 'shut');
    return { who: m.who[0] ?? null, day: m.day, lines: m.read.filter(p => p.style === 'chose'), then: then?.read ?? null,
      weight: 1 + (m.dir ? 1 : 0) + (m.mark === 'self' || m.mark === 'shut' ? 2 : 0) + (m.mark === 'mend' ? 3 : 0) + (m.dawn ? 2 : 0) + (gone ? 4 : 0) + (turned ? 2 : 0) + (then ? 1 : 0) };
  }).filter(c => c.who && c.lines.length);
  const top = choices.slice().sort((a, b) => b.weight - a.weight || a.day - b.day).slice(0, most).sort((a, b) => a.day - b.day);
  // an old wall shut or mended this season counts as the garden counts it (sim garden()): by what it is now
  const old = (kind, k) => s.past.filter(i => i.kind === kind && i[k] === s.season);
  const persons = s.items.filter(i => i.kind === 'person'), walls = [...s.items.filter(i => i.kind === 'wall' || i.kind === 'door'), ...old('door', 'shutSeason')];
  const gates = [...s.items.filter(i => i.kind === 'gate'), ...old('gate', 'mendedSeason')];
  const w = mine.filter(m => m.kind === 'winter'), sum = k => w.reduce((n, m) => n + m[k], 0);
  // one person, one list: by the latest act toward them, in the order the cards were read (the widow given firewood
  // in the morning and pressed for her debt after the winter meal is turned away)
  const kindOf = m => (m.mark === 'mend' ? 'mended' : m.mark === 'self' || m.mark === 'shut' ? 'turned' : 'helped');
  const when = (who, name, day) => mine.findLast(m => m.day === day && m.who.includes(who) && kindOf(m) === name)?.at ?? mine.find(m => m.day === day)?.at ?? -1;
  const where = new Map(), put = (items, name, rank, day) => { for (const it of items) for (const who of personOf(it).filter(Boolean)) {
    const at = (day(it) ? when(who, name, day(it)) + 1 : 0) * 4 + rank, was = where.get(who);
    if (!was || at >= was.at) where.set(who, { at, name, first: was?.first ?? where.size });
  } };
  const here = it => (it.season === s.season ? it.day : 0);
  put(walls, 'turned', 0, it => (it.kind === 'door' && it.shut ? it.shut : here(it))); put(persons, 'helped', 1, here); put(gates, 'mended', 2, it => it.mended ?? here(it));
  const names = name => [...where].filter(([, v]) => v.name === name).sort((a, b) => a[1].first - b[1].first).map(([who]) => who);
  const winter = { meals: w.length, need: sum('eat'), gave: sum('fromStore'), bought: sum('bought'), missing: sum('missing'), hungry: sum('hungry') };
  const everyone = [...new Set([...where.keys(), ...top.map(c => c.who)])];
  return {
    season: s.season, name: seasonName(s), year: yearOf(s), rules: s.r, aim: aim(s),
    choices: top,
    helped: names('helped'), helpedCount: persons.length, turned: names('turned'), turnedCount: walls.length, mended: names('mended'), mendedCount: gates.length,
    names: Object.fromEntries(everyone.map(who => [who, nameOf(who, list)]).filter(([who, key]) => key !== `who.${who}`)),
    left: s.left, winter,
    store: { grain: s.vil.grain, coins: s.vil.coins },
    mark: winter.meals ? bar(winter.gave - w.at(-1).fromStore + w.at(-1).had, winter.bought, winter.need) : null,
    why: whySeason(s, mine, departed),
  };
}

// ---------------------------------------------------------------- why the garden is what it is (2026-12-22)
// The cause of a season's garden, read from the same tests sim ending() makes, in its order, and named by the picks
// in the log (playtest C2: "An overgrown garden. Nothing here was planned." named no cause, and one pick is enough).
//   { ending, kind, ... }
//   court    no tree was planted against the easy road
//   orchard  nobody wronged, nobody left, `helped` people helped
//   wall     a wall went up this season (the first one decides it): { day, who, lines, walls, mended }
//            `mended`: that wall is a gate now; a garden with a gate is not the orchard either
//   oldGate, oldDoor   an old wall was gone back to, or shut, this season: { day, who, lines }
//   oldDoorStill       an old door, shut in an earlier season, was left shut: the same
//   left     no wall, but families left: { families: [{ day, id, who }] } (id 'winter' for the lean days)
//   few      no wall and nobody left, but fewer than HELPED_FULL were helped: { helped, need }
function whySeason(s, mine, departed) {
  const e = ending(s), gd = garden(s);
  if (e === 'court') return { ending: e, kind: 'court' };
  if (e === 'orchard') return { ending: e, kind: 'orchard', helped: gd.people };
  const turned = mine.filter(m => DECIDE.has(m.kind) && ['self', 'shut', 'mend'].includes(m.mark));
  const first = turned[0];
  if (first && (gd.wronged > 0 || gd.gates > 0)) {
    const lines = first.read.filter(p => p.style === 'chose'), base = { ending: e, day: first.day, who: first.who[0] ?? null, lines, walls: turned.filter(m => m.mark === 'self').length };
    if (first.mark !== 'self') return { ...base, kind: first.mark === 'mend' ? 'oldGate' : first.still ? 'oldDoorStill' : 'oldDoor' };
    const it = s.items.find(i => ['wall', 'gate', 'door'].includes(i.kind) && i.day === first.day && (first.kind === 'return' ? !!i.ret : !i.ret && i.id === first.id));
    return { ...base, kind: 'wall', mended: it?.kind === 'gate' };
  }
  if (s.left > 0) return { ending: e, kind: 'left', families: s.items.filter(i => i.kind === 'empty').map(i => ({ day: i.day, id: i.id, who: departed.get(`${i.season}:${i.day}:${i.id}`) ?? 'valley' })) };
  return { ending: e, kind: 'few', helped: gd.people, need: HELPED_FULL };
}
// The cause of a year's garden, by sim yearEnding()'s tests. null unless a year has just closed.
//   court | orchard { orchards } | standing { walls, first: { season, day, who } } | gates { walls, orchards } | few { orchards }
function whyYear(s) {
  const y = yearEnding(s); if (!y) return null;
  const all = [...s.past, ...s.items], ends = [...s.endings, ending(s)].slice(-YEAR), orchards = ends.filter(e => e === 'orchard').length;
  if (y === 'court') return { ending: y, kind: 'court' };
  if (y === 'orchard') return { ending: y, kind: 'orchard', orchards };
  const at = i => (i.season ?? 1) * 100 + i.day, standing = all.filter(i => i.kind === 'wall' || i.kind === 'door').sort((a, b) => at(a) - at(b));
  if (standing.length) return { ending: y, kind: 'standing', walls: standing.length, first: { season: standing[0].season ?? 1, day: standing[0].day, who: whoOf(standing[0].id) } };
  // a gate counts for the whole village (sim yearEnding); the words say "this year" only of a wall that went up in it
  const first = (yearOf(s) - 1) * YEAR + 1, gates = all.filter(i => i.kind === 'gate');
  const walls = gates.filter(i => (i.season ?? s.season) >= first).length; // built this year, each a gate now
  return { ending: y, kind: !gates.length ? 'few' : walls ? 'gates' : 'oldGates', walls, orchards };
}
// For a garden on screen: the season's cause and, at a year's close, the year's. `save` ends in a closed season.
export function cause(save, sim) {
  const { s, list, departed } = moments(save, sim);
  if (!s || !s.done) return null;
  const names = Object.fromEntries([...new Set(list.flatMap(m => m.who))].map(who => [who, nameOf(who, list)]));
  return { season: whySeason(s, list.filter(m => m.season === s.season), departed), year: whyYear(s), names };
}

// ---------------------------------------------------------------- what came of a choice (the memory line, the ledgers)
// Everything that has been read so far about one choice: the exact change its consequences made (summed, as each
// card printed it), whether a family left over it, whether its wall was gone back to or shut, and whether word is
// still on its way. Only cards already read are counted; what is still to come is looked at only to say "still to come".
function outcome(list, m, wait) {
  // everything that goes back to this choice: its asks and news, a later return to its thing, and what came of that
  const mine = new Set([m.at]), after = [];
  for (const x of list) { if (x.at <= m.at || !(mine.has(x.parent) || mine.has(x.back))) continue; after.push(x); mine.add(x.at); }
  const d = { g: 0, c: 0, f: 0, ch: 0 };
  // an ask's own answer is the keeper's later choice: its cost is part of what came of the first one
  for (const x of after) for (const k of Object.keys(d)) d[k] += x.delta[k];
  const own = m.gone, gone = own + after.reduce((n, x) => n + x.gone, 0);
  // a family's leaving already took its people: the count says it, so the number does not say it twice
  if (gone) d.f = 0;
  // still to come: a card this choice, or an answer that goes back to it, has scheduled and the keeper has not read
  // families of this choice who have come home since
  const home = after.filter(x => x.id === 'ret.home' && x.mark === 'help').length;
  const pending = [m, ...after].some(x => DECIDE.has(x.kind) && wait.has(`${x.season}:${x.day}:${x.id}`));
  // a door shut and later opened is mended; opened and later shut again is shut: the latest of the two stands
  const turn = after.findLast(x => x.mark === 'mend' || x.mark === 'shut')?.mark ?? null;
  return { delta: d, gone, home, mended: turn === 'mend', shut: turn === 'shut', heard: after.length, pending };
}

// "You have stood here before" (2026-12-22): for the day card in hand, the last time this village met the same
// situation: when, the words the keeper chose then (as that card voiced them), and what has come of it since.
// null on a first meeting and on a card that is not a day card. Only earlier seasons count (a season deals each
// situation once), so the memory is always of a closed season. In the fog (`fog`: the lights are blurred now) the chosen words are kept back:
// they would name a side, and the fog is that the sides cannot be told apart. The book follows the same rule.
export function memory(save, sim) {
  const { s, list } = moments(save, sim);
  const c = s && !s.done ? card(s) : null;
  if (!c || c.kind !== 'day') return null;
  const m = list.findLast(x => x.kind === 'day' && x.id === c.id && x.season < s.season);
  if (!m) return null;
  const fog = s.blur >= MASK_AT;
  return { at: m.at, id: m.id, season: m.season, name: seasonNameOf(m.season), year: Math.ceil(m.season / YEAR), sameYear: Math.ceil(m.season / YEAR) === yearOf(s), day: m.day, pick: m.pick, fog,
    lines: fog ? [] : m.read.filter(p => p.style === 'chose'), ...outcome(list, m, awaitedOf(s)) };
}
const seasonNameOf = n => ['spring', 'summer', 'autumn', 'winter'][(n - 1) % YEAR];

// The advisors' ledgers (2026-12-22): this season's advice taken, by the light it came from, each with what came
// back or that it is still to come. Like the book, it shows only advice already taken and news already read.
//   { sun: [row], moon: [row], blur: [row], own: [row], merged }
//   row: { day, who, lines, delta, gone, home, mended, shut, heard, pending }
// A choice made in the fog stands under `blur` ("a light said"), whatever the lights are now: the ledger never tells
// afterwards which light spoke in the fog. `merged`: the lights are blurred now, and the page shows one list.
// `own`: the rare third course, which neither light offered.
export function ledger(save, sim) {
  const { s, list } = moments(save, sim);
  if (!s) return null;
  const wait = awaitedOf(s), out = { sun: [], moon: [], blur: [], own: [], merged: s.blur >= MASK_AT, season: s.season };
  for (const m of list) {
    if (m.season !== s.season || !DECIDE.has(m.kind)) continue;
    const row = { at: m.at, id: m.id, pick: m.pick, day: m.day, who: m.who[0] ?? null, name: m.who[0] ? nameOf(m.who[0], list) : null, lines: m.read.filter(p => p.style === 'chose'), ...outcome(list, m, wait) };
    // an ask's answer has no later of its own to wait for unless it scheduled one
    out[m.pick === 't' ? 'own' : m.fog ? 'blur' : m.pick === 'w' ? 'sun' : 'moon'].push(row);
  }
  return out;
}

// ---------------------------------------------------------------- where the new winter goal begins (2026-12-22)
// The winter aim asks for min(3, hard cards dealt) from the season `dawnFrom` on (sim aim()). The save cannot say
// which seasons were dealt before that change, so the page keeps a marker beside it (a new key; the save is untouched):
//   { v: 1, list: [[first seed of a village, first season under the new goal], ...] }   (the last AIMS_KEEP villages)
// The marker is a cache, never the only source: without a valid entry for the village in hand the cutoff is derived
// from the save alone, as "every season dealt so far keeps the old goal". That reading can only make a goal the old,
// higher one, so a lost, foreign or malformed marker never turns a missed aim into a met one. Accepted: exactly this
// version and shape, an entry whose seed is the save's first seed, and a cutoff from 1 to one past the seasons dealt.
export const AIMS_V = 1, AIMS_KEEP = 4;
const plain = o => !!o && typeof o === 'object' && !Array.isArray(o);
const aimsList = marker => (plain(marker) && marker.v === AIMS_V && Object.keys(marker).length === 2 && Array.isArray(marker.list) && marker.list.length <= AIMS_KEEP
  && marker.list.every(e => Array.isArray(e) && e.length === 2 && Number.isInteger(e[0]) && e[0] >= 0 && Number.isInteger(e[1]) && e[1] >= 1 && e[1] <= SEASONS + 1)
  && new Set(marker.list.map(e => e[0])).size === marker.list.length ? marker.list : null);
// { seed, seasons, from, kept }: `kept` says the marker held this village's cutoff; null when `save` is no village.
export function dawnCut(save, marker) {
  const list = seasonsOf(save); if (!list) return null;
  const seed = list[0].seed, held = aimsList(marker)?.find(e => e[0] === seed)?.[1] ?? null;
  const kept = held !== null && held <= list.length + 1;
  return { seed, seasons: list.length, from: kept ? held : list.length + 1, kept };
}
// The marker to store so that it holds `from` for the village `seed`, or null when it already holds a cutoff for it
// (a village's cutoff is written once and never rebuilt with another). `fresh`: a village begun just now, which
// replaces whatever an earlier village of the same seed left. Pass the marker as stored now (read again before writing).
export function aimsWith(marker, seed, from, fresh = false) {
  if (!Number.isInteger(seed) || seed < 0) return null; // no entry the reader would refuse
  const list = aimsList(marker) ?? [], had = list.find(e => e[0] === seed);
  if (had && !fresh) return null;
  if (had && had[1] === from) return null;
  return { v: AIMS_V, list: [...list.filter(e => e[0] !== seed), [seed, from]].slice(-AIMS_KEEP) };
}

// ---------------------------------------------------------------- stretch aims (2026-12-22)
// A harder aim for each season, for a keeper who meets the village's aim by day 4. Read from the season as aim() is;
// no rule changes. Spring: no family leaves and `spare` sacks stand in the store when the season closes (ten in year
// one, fifty-four in year two, about the careful bots' median). Summer: `trees` trees by day `by`. Autumn: help `help`
// people. Winter: every hard day met at dawn. A keeper who always follows care plants and helps at a fixed pace, so
// the summer and autumn aims move the day the aim is met (from day 3 or 4 to about day 11), not the chance of it.
export const STRETCH = { spare: [10, 54], trees: 10, by: 12, help: 16 };
export function stretch(s) { const x = stretchOf(s); return x && { ...x, met: x.met && aim(s).met }; } // a harder aim is never met without the village's
function stretchOf(s) {
  const a = aim(s); if (!a) return null;
  const done = s.done;
  if (a.key === 'stay') { const have = s.vil.grain, held = s.left === 0, goal = STRETCH.spare[Math.min(yearOf(s), STRETCH.spare.length) - 1]; return { key: 'stay', goal, have, left: s.left, met: done && held && have >= goal, failed: !held || (done && have < goal), final: done }; }
  if (a.key === 'trees') { const have = s.items.filter(i => i.kind === 'tree' && i.day <= STRETCH.by).length; return { key: 'trees', goal: STRETCH.trees, by: STRETCH.by, have, met: have >= STRETCH.trees, failed: have < STRETCH.trees && (done || s.day > STRETCH.by), final: done }; }
  if (a.key === 'help') { const have = a.have; return { key: 'help', goal: STRETCH.help, have, met: have >= STRETCH.help, failed: done && have < STRETCH.help, final: done }; }
  // a hard day that has passed without its dawn choice cannot be made up
  const past = s.log.filter(e => e.kind === 'day' && a.possible !== undefined && isHard(e.id)).length;
  // never less than the village's own goal: a winter dealt before 2026-12-22 keeps three, also here
  const goal = Math.max(a.goal, a.possible);
  return { key: 'dawn', goal, possible: a.possible, have: a.have, met: a.met && a.have >= goal, failed: a.failed || past > a.have || goal > a.possible, final: done };
}
const isHard = id => BY_ID[id].type !== 'classic';

// The day the season in hand first had its aim met, or null: never met, or the spring aim (no family leaves), which only
// the season's close can meet. Read by the owner's question on pace (NOTES), recorded at a season's close.
export function aimDay(save, sim) {
  let day = null, season = 0;
  const s = replay(save, (s, c) => { if (s.season !== season) { season = s.season; day = null; } const a = aim(s); if (day === null && a && a.key !== 'stay' && a.met) day = c.day; }, sim);
  return s && s.season === season ? day : null;
}

// The bar: the store against what winter still needs. `fill`, `buy` and `notch` are shares of the bar's width:
// the grain in the store, the sacks the coins could buy, and the mark where the winter's need stands.
export function bar(store, cover, need) {
  const scale = Math.max(12, Math.ceil(need * 1.25), store + cover);
  return { store, cover, need, scale, fill: store / scale, buy: cover / scale, notch: need / scale, enough: store >= need, covered: store + cover >= need };
}
// The winter mark for the season in hand, from the same forecast the strip reads, so the two can never disagree.
// null when there is nothing to mark: rules 2 (no forecast), a closed season, or the last meal eaten.
export function winterMark(s) {
  if (!s || s.r === 2 || s.done || s.season > SEASONS) return null;
  const f = forecast(s);
  if (!f.meals || !f.needs) return null;
  return bar(f.store, f.cover, f.needs);
}
