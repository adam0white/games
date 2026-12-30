// The host supplies two local appointments in the first fictional spring.
// HF chooses whether to keep them. Neither repeats on the 16-day crop year.
// All three supported editions publish the identical Eid appointment.
import { DEFAULT_NORMS } from './engine-5.3.1.js';
import { protectTime, workday } from '../frontier/workdays.js';

const hour = 3_600_000, day = 24 * hour;
const spring = 3; // calendar day index 3 is the fourth day of play
const eid = DEFAULT_NORMS.find(n => n.id === 'eid-prayer');
const plans = {
  sefa: {
    from: 10, action: 'pray-eid', title: 'Blue shoes',
    kept: 'My sister saved me a place for Eid prayers. Afterwards I spent an hour looking for my blue shoes. She’d walked home in them.',
    missed: 'I missed the Eid gathering. My sister left a plate on my doorstep. She’s forgiven me, I think. She put the big piece of honey cake on top.',
  },
  tam: {
    from: 17, action: 'chapel', title: 'Bell practice',
    kept: 'I taught the children to ring the chapel bell. They got the rhythm the moment I told them to listen to the hammer.',
    missed: 'I missed the bell practice. The little ones sent me a drawing of the knot they couldn’t tie.',
  },
};
const starts = q => (spring * 24 + q.from) * hour;
const period = q => ({ from: starts(q), until: starts(q) + hour });

export function occasions(definitions) {
  if (!eid) throw Error('The published Eid definition is required.');
  definitions.norms.push(eid);
  while (definitions.calendar.days.length <= spring) {
    const dayIndex = definitions.calendar.days.length;
    definitions.calendar.days.push({ dayIndex, start: dayIndex * day, windows: [] });
  }
  definitions.calendar.days[spring].eid = {
    normId: eid.id, ...period(plans.sefa), provenance: eid.provenance,
  };
}

export function personalPlan(person) {
  if (person.id === 'sefa') person.state.heldNorms.push({
    normId: eid.id, standing: 'recommended', conviction: .9, provenance: eid.provenance,
  });
  if (person.id === 'tam') person.state.agenda.commitments.push({
    id: 'chapel-bell', kind: 'appointment', label: 'Teach the bell ringers',
    actions: [plans.tam.action], ...period(plans.tam), importance: .87,
  });
}

// Reserve tomorrow's hour if it does not overlap an earlier appointment.
// The public opening hours carry no reason for an absence.
export function bookPlan(w, h, c) {
  const plan = plans[c.id];
  if (!plan || w.day !== spring) return;
  const { hourTicks } = workday(w);
  const from = spring * w.dayLength + (plan.from - 8) * hourTicks;
  h.posts[c.id].booked = protectTime(w, c.id, { from, until: from + hourTicks });
}

export function planned(r, id, at) {
  const q = plans[id];
  if (q && r.booked && !r.attended && at >= starts(q) && at < starts(q) + hour) return q.action;
}

// A friend hears the outcome only after the host has settled that hour.
export function recollection(w, story, id, r) {
  const q = plans[id], tie = story?.ties?.[id]?.state;
  if (!q || story?.generation !== 1 || !tie || tie === 'known' || w.day < spring + 1 || w.day > spring + 2) return;
  if (w.day === spring + 1 && w.dayTime <= (q.from - 7) * workday(w).hourTicks) return;
  return { title: q.title, text: r.attended ? q.kept : q.missed };
}
