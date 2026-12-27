import { leaveLetter, letterOption, readLetter } from './letters.js';
import { heirName, person, YEARS } from './people.js';
import { CAMPAIGNS, ENDINGS, option, topic } from './scenes.js';
import { passTable, tableBenefits, tableNotice } from './table.js';
import { bowlBenefits, bowlNotice, passBowl } from './bowl.js';

export { YEARS };
const issue = { harvest: 'Seed stock', trade: 'Cart routes', craft: 'Workshop', guard: 'Watch', rest: 'Guest room' };

export function benefits(s) {
  const ranks = { trade: 0, harvest: 0, craft: 0, guard: 0, rest: 0 };
  if (s.legacy) ranks[s.legacy.rank] = 1;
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

function appoint(key, label, who) {
  return option(key, label, 'Age ' + who.age + ' at handover · ' + who.text,
    who.family ? 'You leave the offer open for ' + who.name + ' to accept as an adult. Review the transfer at home before signing.' :
      who.name + ' agrees to carry on the work. Nothing changes until you sign the transfer at home.',
    { xp: 0, apply: a => { a.heir = who; a.handover = false; } });
}

function inherit(s) {
  const heir = s.heir;
  passBowl(s);
  s.legacy = {
    rank: heir.rank, text: heir.text, endings: s.endings, from: s.name, letter: leaveLetter(s, YEARS),
    partner: person(s, s.partner)?.name || '', family: heir.family,
  };
  // A post may pass to the former office holder's relative. Keep that post
  // outside this family’s courtship pool through successive family transfers.
  s.kin = heir.family ? [...new Set([...s.kin, s.partner])] : [];
  s.lineage.unshift({ generation: s.generation, name: s.name, age: s.age + YEARS,
    partner: s.legacy.partner, partnerAge: s.partner ? person(s, s.partner).age + YEARS : null,
    heir: heir.name, family: heir.family, ...passTable(s) });
  if (s.lineage.length > 6) s.lineage.length = 6;
  s.generation++;
  s.name = heir.name;
  s.age = heir.age;
  s.endings = {};
  s.decisions = {};
  s.lastCampaign = '';
  s.partner = s.court = s.heir = null;
  s.ties = {};
  s.handover = false;
  s.council = null;
  s.pledge = null;
}

export function candidates(s) {
  const first = successor(s, heirName(s, 0), 42, s.generation % 2 ? 'craft' : 'trade');
  const second = successor(s, heirName(s, 1), 45, s.generation % 2 ? 'harvest' : 'guard');
  const child = successor(s, heirName(s, 2), 22, 'rest', true);
  return [first, second, ...(s.partner ? [child] : [])];
}

export function home(s, c) {
  const scene = (stage, title, text, choices = []) => topic('home', stage, 'home', 'Household', title, text, choices);
  if (!s.opening) return scene('start', 'The campfire', 'Mara has a claim on the wreck. Find her by the fire and choose what to keep.');
  const note = readLetter(s);
  if (note) return note;
  const done = CAMPAIGNS.filter(q => s.endings[q.id]).length;
  const heir = s.heir;
  const blocked = c.activeContract ? 'Close your delivery agreement in Work or the journal before signing.' :
    s.legacy?.letter?.carry ? 'Deliver the letter or send a reply from home first.' :
    s.pledge ? 'Settle or withdraw from your assembly case first.' :
    done === CAMPAIGNS.length ? '' : 'Finish all three campaigns.';
  if (s.handover && heir) {
    return scene('confirm', 'Sign the transfer?',
      'Your household moves ahead 22 years. The shared day, valley, goods and unfinished investigations stay. New people take office. ' +
        (s.council?.post ? 'Your adviser leaves. ' : '') +
        (s.court ? 'Your courtship with ' + person(s, s.court).name + ' ends here. ' : '') +
        'Your charter bonuses give way to ' +
        heir.text + '.' + (s.relic ? ' You keep the marked tools.' : '') + tableNotice(s) + bowlNotice(s),
      [
        option('sign', 'Play as ' + heir.name + ', ' + heir.age, 'Start the next generation. You cannot undo this.',
          'Twenty-two years later, ' + heir.name + ' chooses to take the keys. The flood line is still carved into the door.', {
            disabled: blocked || (Number.isSafeInteger(heir.age) && heir.age >= 18 && (!heir.family || s.partner)
              ? '' : 'Name an adult successor first.'),
            xp: 0, apply: inherit, signal: 'bell' }),
        option('wait', 'Keep playing this household', 'Return to the transfer later.',
          'You put the papers back in the drawer.', { xp: 0, apply: a => { a.handover = false; } }),
      ]);
  }
  if (heir) return scene('transfer', 'A name in the book',
    heir.name + (heir.family ? ' can choose to inherit ' : ' will inherit ') + issue[heir.rank].toLowerCase() + '. You’ve settled ' + done + ' of three charters. You can stay here as long as you like.',
    [
      option('plan', 'Review the handover', 'Read the changes before you decide.',
        'Your household gathers at the table. Read the transfer before signing.', {
          disabled: blocked,
          xp: 0, record: false, apply: a => { a.handover = true; } }),
      option('change', 'Name someone else', 'Choose a new successor.',
        'The nomination is open again.', { xp: 0, record: false, apply: a => { a.heir = null; } }),
      ...letterOption(s),
    ]);

  const [first, second, child] = candidates(s);
  return scene('nominate', 'The household book',
    'Name an adult successor. Handover is optional once you’ve settled the mill, the river and the keep.' +
      (s.partner ? ' ' + person(s, s.partner).name + ' also supports a grown child taking over in 22 years.' : ''),
    [
      appoint('apprentice', 'Nominate ' + first.name + ', an apprentice', first),
      appoint('tenant', 'Nominate ' + second.name + ', a tenant', second),
      ...(s.partner ? [appoint('family', 'Pass it to your future adult child', child)] : []),
      ...letterOption(s),
    ]);
}
