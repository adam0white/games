import { reading, readWork, reviewWork } from './keepsake.js';
import { keyNotice } from './second-key.js';
import { passDucks } from './ducks.js';
import { upcoming } from './invitations.js';
import { coatNotice } from './coat.js';
import { passNote, reviewNote } from './mill-note.js';
import { leaveLetter, legacyRank, letterOption, readLetter } from './letters.js';
import { CAST, heirName, person, YEARS } from './people.js';
import { CAMPAIGNS, ENDINGS, option, topic } from './scenes.js';
import { passTable, tableBenefits, tableNotice } from './table.js';
import { bowlBenefits, bowlNotice, passBowl } from './bowl.js';

export { YEARS };
const issue = { harvest: 'Seed stock', trade: 'Cart routes', craft: 'Workshop', guard: 'Watch', rest: 'Guest room' };

export function benefits(s) {
  const ranks = { trade: 0, harvest: 0, craft: 0, guard: 0, rest: 0 };
  if (s.legacy) ranks[legacyRank(s.legacy)] = 1;
  for (const id of Object.values(s.endings)) {
    for (const [key, value] of Object.entries(ENDINGS[id].gain)) ranks[key] = Math.min(3, ranks[key] + value);
  }
  const post = s.council?.post;
  if (post) ranks[post] = Math.min(3, ranks[post] + 1);
  if (s.relic) ranks[s.relic.rank] = Math.min(3, ranks[s.relic.rank] + 1);
  tableBenefits(s, ranks);
  bowlBenefits(s, ranks);
  return ranks;
}

function successor(s, name, age, rank, family = false) {
  return { name, age, rank, family, text: issue[rank] + ' · +1 ' + rank };
}

// Keep the nomination itself stable in old households. The explanation
// follows the active valley's rules and the same three-rank cap as benefits.
export function rankEffect(rank,n=1) {
  if (rank==='guard') return 'Use '+10*n+'% less stamina while swimming';
  if (rank==='rest') return 'Warm up '+25*n+'% faster at fires';
  if (rank==='harvest') return 'Gather '+n+' more in the wild';
  if (rank==='craft') return 'Save up to '+n+' of each gear material';
  return 'Earn up to '+n+' extra '+(n===1?'crown':'crowns')+' per item sold';
}
export function lessonTerms(s, c, to) {
  const from = s.legacy.rank;
  if (c.lived !== 1 || from === to) return null;
  const before = benefits(s);
  if (before[to] === 3) return null;
  const after = benefits({ ...s, legacy: { ...s.legacy, rank: to } });
  const shift = key => key + ' ' + before[key] + ' → ' + after[key];
  return {
    detail: 'Replace your inherited +1 ' + from + ' until handover. ' + shift(from) + ' · ' + shift(to) +
      ' · max 3. ' + rankEffect(to) + '.',
    stamp: [from, before[from], after[from], to, before[to], after[to]].join('.'),
  };
}

function legacyText(who,c){
  return who.text+(c.lived===1?' · '+rankEffect(who.rank):'');
}
function appoint(key, label, who, c) {
  return option(key, label, 'Age ' + who.age + ' at handover · ' + legacyText(who, c),
    who.family ? 'You leave the offer open for ' + who.name + ' to accept as an adult. Review the transfer at home before signing.' :
      who.name + ' agrees to carry on the work. Nothing changes until you sign the transfer at home.',
    { xp: 0, apply: a => { a.heir = who; a.handover = false; } });
}

// Waiting or starting a fresh review after a loss withdraws an unsigned
// page. The next nomination never inherits an earlier candidate’s draft.
function review(s, open) {
  s.handover = open;
  if (s.heir) delete s.heir.keepsake;
  if (s.notch?.generation === s.generation) delete s.notch.note;
}

function inherit(s, c) {
  const heir = s.heir, parent = heir.parent || s.partner;
  const years = heir.parent ? 0 : YEARS;
  passBowl(s);
  passNote(s);
  if (s.secondKey) delete s.secondKey.draft;
  s.legacy = {
    rank: heir.rank, text: heir.text, endings: s.endings, from: s.name, letter: leaveLetter(s, years, parent, c.deceased),
    partner: person(s, parent)?.name || '', family: heir.family,
  };
  // A post may pass to the former office holder's relative. Keep that post
  // outside this family’s courtship pool through successive family transfers.
  s.kin = heir.family ? [...new Set([...s.kin, parent])] : [];
  s.lineage.unshift({ generation: s.generation, name: s.name, age: s.age + YEARS,
    partner: s.legacy.partner, partnerAge: parent ? person(s, parent).age + years : null,
    ...(heir.parent ? { late: true } : {}),
    ...(heir.keepsake ? { keepsake: heir.keepsake } : {}),
    heir: heir.name, family: heir.family, ...passTable(s, c), ...passDucks(s, c) });
  if (s.lineage.length > 6) s.lineage.length = 6;
  // A closed post has no new holder. Remember the generation which
  // actually knew the person, even after the six-row family book turns.
  for (const { id } of CAST) {
    if (c.deceased.includes(id)) (s.memorial ??= {})[id] ??= s.generation;
  }
  s.generation++;
  s.name = heir.name;
  s.age = heir.age;
  s.endings = {};
  s.decisions = {};
  s.lastCampaign = '';
  s.partner = s.court = s.heir = null;
  s.ties = {};
  delete s.invitations;
  s.handover = false;
  s.council = null;
  s.pledge = null;
}

export function candidates(s, nominated = false) {
  const first = successor(s, heirName(s, 0, nominated), 42, s.generation % 2 ? 'craft' : 'trade');
  const second = successor(s, heirName(s, 1, nominated), 45, s.generation % 2 ? 'harvest' : 'guard');
  const child = successor(s, heirName(s, 2, nominated), 22, 'rest', true);
  return [first, second, ...(s.partner || s.heir?.parent ? [child] : [])];
}

function visitNotice(s, c) {
  if (!s.invitations) return '';
  const pending = upcoming(s, c.day).filter(q => !c.deceased.includes(q.npc))
    .map(q => 'your visit with ' + q.name + ' ' + q.when.toLowerCase()).join(' and ');
  const visits = pending ? ' Sign now and you’ll miss ' + pending + '.' : '';
  const sketch = passDucks(s, c).ducks;
  if (!sketch) return visits;
  const subject = sketch === 'door' ? 'the duck on the door' : 'all twelve ducks on the beam';
  return visits + ' ' + s.heir.name + ' inherits your sketch of ' + subject + '.';
}

export function home(s, c) {
  const scene = (stage, title, text, choices = []) => topic('home', stage, 'home', 'Household', title, text, choices);
  if (!s.opening && c.deceased.includes('mara')) return scene('start', 'The campfire', 'Read the cart ledger by the fire and choose what to keep.');
  if (!s.opening) return scene('start', 'The campfire', 'Mara has a claim on the wreck. Find her by the fire and choose what to keep.');
  const note = readLetter(s, c, lessonTerms);
  if (note) return note;
  const done = CAMPAIGNS.filter(q => s.endings[q.id]).length;
  const heir = s.heir;
  if (!done && !c.built?.house && !heir && !s.legacy)
    return scene('chest', 'The spare key', 'The household book has a page for the next person. Build a longhouse or settle a charter before you name a successor.');
  const blocked = c.activeContract ? 'Close your delivery agreement in Work or the journal before signing.' :
    s.legacy?.letter?.carry ? 'Answer the letter from home first.' :
    s.pledge ? 'Settle or withdraw from your assembly case first.' :
    done === CAMPAIGNS.length ? '' : 'Finish all three campaigns.';
  if (s.handover && heir) {
    const page = reviewNote(s, blocked), work = reviewWork(s, c, blocked);
    const lived = c.lived === 1;
    const family =
      (s.partner ? s.name + ' and ' + person(s, s.partner).name + ' hand over the keys together. ' : '') +
      (heir.parent ? 'You and the late ' + person(s, heir.parent).name + ' chose ' + heir.name + ' together. ' : '') +
      (s.court ? 'Your courtship with ' + person(s, s.court).name + ' ends here. ' : '') +
      (s.council?.post ? 'Your adviser leaves. ' : '');
    const transfer = [
      ['', '22 years pass for your family. The valley stays on day ' + c.day + '.'],
      ['', visitNotice(s, c).trim()],
      ['Inherits', legacyText(heir, c) + '.'],
      ['Keeps', (lived ? 'Goods, open cases, XP, points, talents and your standing with traders.' : 'Goods, open cases and your standing with traders.') + (s.relic ? ' You keep the marked tools.' : '')],
      ['Fresh start', (lived ? 'Practice and friendships reset.' : 'Friendships reset.') +
        ' Charter bonuses end. ' + (c.deceased.length ? 'Three new charters. Closed posts stay closed.' : 'New neighbours offer three charters.')],
      ['', family.trim()],
      ['', (tableNotice(s, c) + bowlNotice(s) + coatNotice(s) + keyNotice(s)).trim()],
      ['', (page.line + work.line).trim()],
    ].filter(([, text]) => text);
    const form = scene('confirm', 'The household transfer',
      transfer.map(([label, text]) => [label, text].filter(Boolean).join(' ')).join(' '),
      [
        option('sign', 'Play as ' + heir.name + ', ' + heir.age, 'Sign the transfer. You cannot undo this.',
          'Twenty-two years later, ' + heir.name + ' chooses to take the keys. The flood line is still carved into the door. A letter waits in the household book.' +
            reading(heir.keepsake, s.name), {
            disabled: blocked || (Number.isSafeInteger(heir.age) && heir.age >= 18 && (!heir.family || s.partner || s.ties[heir.parent]?.state === 'widowed')
              ? '' : 'Name an adult successor first.'),
            xp: 0, apply: a => inherit(a, c), signal: 'bell' }),
        option('wait', 'Keep playing this household',
          s.notch?.note && s.notch.generation === s.generation ? 'Put the note back. Choose again later.' : 'Return to the transfer later.',
          'You put the papers back in the drawer.', { xp: 0, apply: a => review(a, false) }),
        ...work.choices, ...page.choices,
      ]);
    return { ...form, transfer };
  }
  if (heir) return scene('transfer', 'A name in the book',
    (heir.parent ? 'You and ' + person(s, heir.parent).name + ' made this nomination together. ' : '') +
    heir.name + (heir.family ? ' can choose to inherit the ' : ' will inherit the ') + issue[heir.rank].toLowerCase() + '. You’ve settled ' + done + ' of ' + CAMPAIGNS.length + ' charters. You can stay here as long as you like.',
    [
      option('plan', 'Review the handover', 'Read the changes before you decide.',
        'Your household gathers at the table. Read the transfer before signing.', {
          disabled: blocked,
          xp: 0, record: false, apply: a => review(a, true) }),
      option('change', 'Name someone else', heir.parent ? 'This ends the joint nomination permanently.' : 'Choose a new successor.',
        'The nomination is open again.', { xp: 0, record: false, apply: a => { a.heir = null; } }),
      ...letterOption(s), ...readWork(s),
    ]);

  const [first, second, child] = candidates(s);
  return scene('nominate', 'The household book',
    'You’ll keep playing as ' + s.name + '. A nomination changes nothing until you sign after all three charters.' +
      (s.partner ? ' ' + person(s, s.partner).name + ' also supports a grown child taking over in 22 years.' : ''),
    [
      appoint('apprentice', 'Nominate ' + first.name + ', an apprentice', first, c),
      appoint('tenant', 'Nominate ' + second.name + ', a tenant', second, c),
      ...(s.partner ? [appoint('family', 'Nominate ' + child.name + ', your future adult child', child, c)] : []),
      ...letterOption(s), ...readWork(s),
    ]);
}
