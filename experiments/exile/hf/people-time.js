// The host alone knows the identities behind an appointment. An actor sees
// a protected interval, the public board only a time to try again.
import { workTime, toMs } from '../frontier/workdays.js';
import { DAY, time } from './people-cast.js';

export const toTick = (w, at) => Math.ceil((at - time(w, 0)) / (DAY / w.dayLength));

export function reservation(w, id, person, at) {
  const trial = w.trial;
  if (trial?.crew.includes(id) && at < time(w, trial.until)) {
    return { now: true, left: time(w, trial.until) - at, priority: 'ferry' };
  }
  const next = person.holds?.find(([, end]) => at < time(w, end));
  if (!next) return;
  const [first, end, priority] = next;
  const now = time(w, first) <= at;
  return { now, left: time(w, now ? end : first) - at, priority };
}

export function freeFor(w, id, post, at, duration) {
  if (w.trial?.crew.includes(id) && at < time(w, w.trial.until)) return false;
  if (!post.holds) return true;
  const from = toTick(w, at), span = Math.ceil(duration / toMs(1, w));
  return workTime(w, post, from, span, from + span, false).next === from;
}

// Keep room for meals and urgent needs. Choosing a break is always valid.
// A booked commitment may change which work is available, without revealing
// its personal meaning to another house.
export function protectedOffer(hold, current, add, appointment = 'appointment') {
  if (!hold?.now || hold.priority === 'rest') return;
  const action = hold.priority === 'ferry' ? 'assist' : appointment;
  const active = current?.action === action;
  const duration = active ? current.duration : hold.left;
  if (duration > 0) add(action, duration, { belonging: .42, meaning: .35, autonomy: .18 });
}
