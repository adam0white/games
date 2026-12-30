// A personal invitation belongs to the two people who met. Anyone at the
// counter can see when work resumes. No player books a resident's time.
import { option, topic } from './scenes.js';

const plans = {
  sefa: {
    name: 'Safiye', site: 'fort', hours: 2, label: 'Two places',
    invitation: 'My sister is coming at eight tomorrow. I’ve kept the morning free. She wants to meet the person who helped with my letter.',
    story: 'I used to be the only Muslim at this gate. Look at us now. My sister brought her whole street for Eid, two chairs between them. Then she unrolled that rug. She’d planned it all.',
    options: [
      ['rug', 'Make room on the rug', 'I put the toll book under the short leg of the table. My sister laughed so hard she had to put down the tea.'],
      ['ribbon', 'Ask about the green ribbon', 'She took it straight off my wrist and tied it round her plait. All those years I spent trying to write an apology.'],
    ],
    later: ['The toll book still has a ring of tea on the cover. Safiye keeps the book on the table now.', 'A braid of green thread holds the two letters together. There is fresh ink on a third.'],
    missed: 'The rug is dry again. We made up. She still wants you to teach her to write a decent insult.',
  },
  tam: {
    name: 'Tam', site: 'mine', hours: 1, label: 'A crooked nail',
    invitation: 'We’re hanging the chapel bell at eight tomorrow. My apprentice has a job for you.',
    story: 'When I became a Christian they put me in charge of the bell. First thing my apprentice said was, “Does God mind ducks?” Look at those nails. He’s made twelve.',
    options: [
      ['door', 'Put one on the door', 'By the time we got back from prayers someone had given it a pond. Blue chalk, right there on the step.'],
      ['nest', 'Keep the clutch together', 'We set them along the beam. One for every child who couldn’t see over the grown-ups. By the last hymn every head was tipped right back.'],
    ],
    today: ['A boy pulled on the duck’s beak just now. First time he’s opened that door by himself.',
      'They’re counting the ducks from the very back pew. My apprentice ran down to check they got to twelve.'],
    later: ['Rain took the chalk. Someone drew the pond back in before breakfast.', 'Tam’s apprentice has stopped making ducks. People keep asking him for ducklings.'],
    missed: 'We got the bell up. The boy’s been drawing ducks on my invoices ever since.',
  },
};

export function invitation(s, id, day, ducks) {
  const mark = s.invitations?.[id];
  if (!mark || !Object.hasOwn(plans, id)) return null;
  const q = plans[id];
  const scene = (stage, text, actions = []) => topic('invitation', stage, id, q.label, q.label, text, actions);
  if (day < mark.day) return scene('expected', q.invitation);
  if (mark.choice !== undefined) {
    const memory = ducks && q.today && day === mark.day ? q.today : q.later;
    return scene('remember', memory[mark.choice]);
  }
  if (day > mark.day) return scene('after', q.missed);
  const drawings = id === 'tam' && ducks && ['Sketch the low duck for the family book.', 'Draw all twelve in the family book.'];
  return scene('visit', q.story, q.options.map(([key, label, line], i) =>
    option(key, label, drawings ? drawings[i] : '', line,
      { xp: 0, apply: a => { a.invitations[id].choice = i; } })));
}

export function makeInvitation(w, s, id, protect) {
  if (s.generation !== 1 || !Object.hasOwn(plans, id) || s.ties[id]?.state !== 'friend' ||
      s.ties[id].day !== w.day || s.invitations?.[id]) return '';
  const from = w.day * w.dayLength;
  const q = plans[id];
  if (!protect(w, id, { from, until: from + q.hours * w.dayLength / 24 })) return '';
  (s.invitations ??= {})[id] = { day: w.day + 1 };
  return q.invitation;
}

export function upcoming(s, day) {
  return Object.entries(s.invitations || {}).flatMap(([npc, mark]) => {
    if (mark.choice !== undefined || mark.day < day) return [];
    const { site, name, label } = plans[npc];
    return [{ npc, site, title: label, when: mark.day === day ? 'Today' : 'Tomorrow', name }];
  });
}

export function validInvitations(s) {
  if (s.invitations === undefined) return true;
  if (s.generation !== 1 || !s.invitations || typeof s.invitations !== 'object' || Array.isArray(s.invitations)) return false;
  return Object.entries(s.invitations).every(([id, v]) => {
    const tie = s.ties[id];
    return Object.hasOwn(plans, id) && tie && tie.state !== 'known' &&
      (id !== 'sefa' || s.decisions.testimony) &&
      v && !Array.isArray(v) && Number.isSafeInteger(v.day) && v.day >= 3 && v.day <= s.day + 1 &&
      Object.keys(v).every(k => k === 'day' || k === 'choice') &&
      (v.choice === undefined || v.day <= s.day && [0, 1].includes(v.choice));
  });
}
