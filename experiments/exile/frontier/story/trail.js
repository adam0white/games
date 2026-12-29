import { fnv1a } from '../../../kit/seed.js';
import { person, SITES } from './people.js';
import { option, topic } from './scenes.js';
import { benefits } from './house.js';

// Finding a cache reveals a word and its position. Visiting alone never marks it
// found. Players may investigate in any order, even before meeting the carter.
const strips = [
  ['woods', 'Darkwood', 'TAP', 'A copper nail in an oak'],
  ['falls', 'King’s Ford', 'THE', 'A silver washer on a stepping stone'],
  ['summit', 'Greyspine', 'COLD', 'A brass strip on the beacon'],
  ['ruins', 'Eastwatch', 'ANVIL', 'A hinge inside the tower'],
  ['hollow', 'Fox Hollow', 'THREE', 'A broken wheel rim'],
  ['harbour', 'Long Quay', 'TIMES', 'A rivet from a barge'],
];

export function findClue(site) {
  const i = strips.findIndex(([id]) => id === site);
  return i < 0 ? '' : strips[i][3] + ' bears mark ' + (i + 1) + ' · ' + strips[i][2] + '. See Trail at home.';
}

const title = 'The seventh mark';
const scene = (stage, npc, text, choices = []) => topic('trail', stage, npc, 'Trail', title, text, choices);
const read = (id, c) => c.finds.includes(id);
const missing = c => strips.find(([id]) => !read(id, c));
const words = c => strips.map(([id, , word], i) => (i + 1) + ' ' + (read(id, c) ? word : '…')).join(' · ');

export function orchard(c) {
  const { guarded, saplings, trees } = c.orchard || {};
  const news = trees > 0 ? (trees === 1 ? 'One new oak. Look beneath it' : trees + ' new oaks. Look beneath them') + ' for fallen wood.' :
    saplings > 0 ? 'The first leaves are out. I had to get down on my knees to see them.' :
    guarded > 0 ? 'Someone’s put a guard up. Look inside it after rain for a green shoot.' :
    'My oldest oak grew from an acorn a jay forgot.';
  return topic('orchard', 'watch', 'oda', 'Jays', 'The Jay’s Orchard', news +
    ' Try the forked oak north of the road from Greywood to Lambing Hill, or north of the road into Darkwood.' +
    ' Blue bars on the wing, white rump. Keep still till the jay flies. Find a striped feather in a ring of stones.' +
    ' Guard the acorn with fallen twigs.', []);
}

const mark = { ivo: 'ferry bell', tam: 'anvils', nell: 'mill wheel' };
const closed = (s, c, id) => c.deceased.includes(id) || !!s.memorial?.[id];
const inspect = (id, site) => 'Check the ' + mark[id] + ' at ' + SITES[site] + '.';

export function trailEntry(s, c) {
  if (!s.trail || s.relic) return null;
  const npc = s.trail.npc;
  if (npc) {
    const p = person(s, npc);
    const text = closed(s, c, npc) ? inspect(npc, p.site) : 'Show the six marks to ' + p.name + '.';
    return { id: 'trail', title, campaign: 'Trail', text, npc, site: p.site, done: false };
  }
  const next = missing(c);
  return { id: 'trail', title, campaign: 'Trail', text: next ? 'Inspect the cache at ' + next[1] + '.' : 'Read all six marks at home.',
    npc: next ? null : 'home', site: next ? next[0] : 'camp', done: false };
}

const tools = [
  ['craft', 'The travelling forge', 'Start a tool library', 'An apprentice takes the first set of tools. The next spring she returns two.'],
  ['guard', 'The river chest', 'Equip a rescue crew', 'The boat crews keep a set on each bank. Every tool bears the seventh mark.'],
  ['rest', 'The first kitchen', 'Furnish a public kitchen', 'The first meal goes to the six makers who left the tools behind.'],
  ['trade', 'The seventh stall', 'Open a repair stall', 'Six makers take turns teaching a trade. A seventh stall stays free for the next learner.'],
];
const toolSerial = s => fnv1a('tools:' + s.seed).toString(36).toUpperCase() + '-' + (s.household + 1);

export function validTrail(s, finds) {
  const t = s.trail, item = s.relic;
  if (t === null && item === null) return true;
  if (!s.opening || (t !== null && item !== null)) return false;
  if (finds !== undefined && (item || t?.npc) && (!Array.isArray(finds) || missing({finds}))) return false;
  if (item !== null) return Boolean(item && Object.keys(item).length === 4 && item.serial === toolSerial(s) &&
    tools.some(([rank,name,,text]) => rank === item.rank && name === item.name && text === item.text));
  if (!t || typeof t !== 'object' || Array.isArray(t)) return false;
  return !Object.keys(t).length || ['ivo','tam','nell'].includes(t.npc) && Object.keys(t).every(k =>
    k === 'npc' || t.npc === 'tam' && ['open','hint'].includes(k) && t[k] === true);
}

function keep(s, rank, name, label, text) {
  const serial = toolSerial(s);
  return option(rank, label, name + ' · +1 ' + rank + ' across generations.', text, {
    disabled: benefits(s)[rank] >= 3 ? 'Already at the limit of 3.' : '',
    xp: 28, signal: 'bell', apply: a => {
      a.relic = { name, rank, serial, text };
      a.trail = null;
    },
  });
}

export function trail(s, c, npc) {
  if (!s.opening) return null;
  const t = s.trail;
  if (npc === 'home') {
    if (s.relic) return scene('kept', npc, s.relic.name + ' · ' + s.relic.serial + '. ' + s.relic.text + ' +1 ' + s.relic.rank + ' across generations.');
    const next = missing(c);
    if (t?.npc) {
      const p = person(s, t.npc);
      const next = closed(s, c, t.npc) ? inspect(t.npc, p.site) : 'Meet ' + p.name + ' at ' + SITES[p.site] + '.';
      return scene('route', npc, words(c) + '. ' + next);
    }
    if (next) {
      return scene('search', npc, 'Six road marks and an empty seventh slot. Inspect the cache at ' + next[1] + '. ' + words(c),
        [option(t ? 'unpin' : 'track', t ? 'Stop tracking' : 'Track these marks', 'Your discoveries stay in the book.',
          t ? 'You close the road book.' : 'Next stop, ' + next[1] + '.', { record: false, apply: a => { a.trail = t ? null : {}; } })]);
    }
    return scene('follow', npc, words(c) + '. Where should we try it?',
      ['ivo', 'tam', 'nell'].map(id => {
        const p = person(s, id);
        const detail = closed(s, c, id) ? 'Check the ' + mark[id] + '.' : 'Ask ' + p.name + '.';
        const reply = c.lived === 1 && closed(s, c, id) ? inspect(id, p.site) : p.name + ' can take a look at the marks.';
        return option(id, SITES[p.site], detail, reply, {
          apply: a => { a.trail = { npc: id }; },
        });
      }));
  }
  if (npc !== t?.npc || missing(c)) return null;
  const record = c.record || closed(s, c, npc);
  if (npc !== 'tam') {
    const item = npc === 'ivo' ? 'bell' : 'wheel';
    const text = record ? (npc === 'ivo' ? 'A tiny anvil is stamped inside the bell.' :
      'A tiny anvil is stamped on the iron band around the mill wheel.') + ' Two words beneath it read “Cinder Mine”.' :
      'Our ' + item + ' has a maker’s mark too. See the little anvil? The smith made it up at Cinder Mine.';
    return scene('detour', npc, text,
      [option('smith', 'Follow the maker’s mark', 'Visit Cinder Mine.', 'You copy the mark and take the road to the mine.', {
        apply: a => { a.trail.npc = 'tam'; },
      })]);
  }
  if (!t.open) return scene('anvil', npc,
    (t.hint ? words(c) + '. ' : '') + 'The road marks give an instruction. Which anvil will you tap, and how many times?',
    [
      option('new', 'Tap the new one three times', '', record ? 'Nothing moves. You lay the strips in order.' : 'Nothing moves. The smith turns the strips over in order.', {
        record: false, apply: a => { a.trail.hint = true; } }),
      option('old', 'Tap the old one three times', '', 'The base opens. Six sets of tools and a seventh slot. Someone left you a note.', {
        xp: 8, signal: 'bell', apply: a => { a.trail.open = true; } }),
      option('once', 'Strike the old one once', '', 'A latch rattles inside, then drops back into place.', {
        record: false, apply: a => { a.trail.hint = true; } }),
    ]);
  return scene('tools', npc, '“For anyone starting out. Take a set. When you have work of your own, leave one.” There’s a tiny iron duck on the note.',
    tools.map(row => keep(s, ...row)));
}
