// An unavailable traveller stays at one exact point. Keep the quoted
// duration, path, meal and pack. Move every remaining stop together
// when the traveller stands again, never by predicting their recovery.
import { DAY_LENGTH, HZ } from './mechanics.js';

export const booked = t => t.depart - (t.delay ?? 0);
export const bookedDay = t => 1 + Math.floor(booked(t) / DAY_LENGTH);
export const stopped = (t, now) => t.stoppedAt !== undefined || now < t.resume;
export const roadTick = (t, now) => Math.max(t.resume ?? 0, Math.min(t.stoppedAt ?? now, now));
const whole = n => Math.ceil(n / HZ) * HZ;

export function pauseRoad(c, at, down) {
  const t = c.trip;
  if (!t || t.late) return;
  if (down) {
    if (at < t.end) t.stoppedAt ??= at;
    return;
  }
  if (t.stoppedAt === undefined) return;
  const anchor = Math.max(t.depart, t.resume ?? 0, t.stoppedAt);
  delete t.stoppedAt;
  if (at <= anchor) return;
  // Pickup and handover land on whole seconds. Dawn itself has no
  // delivery slot. Honour plans made before this delay became known.
  let shift = whole(at - anchor);
  const f = t.forage;
  for (;;) {
    const due = whole(t.end) + shift;
    const clash = c.holds?.find(([from, until]) => from < due && anchor + shift < until);
    if (clash) shift = whole(clash[1] - anchor);
    else if (!(due % DAY_LENGTH) || f && f.found === undefined && !((f.finish + shift) % DAY_LENGTH)) shift += HZ;
    else break;
  }
  t.delay = (t.delay ?? 0) + shift;
  t.resume = anchor + shift;
  t.depart += shift;
  t.end += shift;
  if (f) {
    if (f.found) f.pickedAt ??= f.finish;
    f.at += shift;
    f.finish += shift;
  }
}

export function validPause(w, t, full) {
  if (t.closed !== undefined && (t.closed !== true || t.stoppedAt === undefined)) return false;
  if (t.delay === undefined && t.resume === undefined && t.stoppedAt === undefined) return bookedDay(t) === w.day;
  if (!full || bookedDay(t) < 1 || bookedDay(t) > w.day) return false;
  if (t.stoppedAt !== undefined && (t.late || !Number.isSafeInteger(t.stoppedAt) ||
      t.stoppedAt < (bookedDay(t) - 1) * DAY_LENGTH || t.stoppedAt > w.tick || t.stoppedAt >= t.end)) return false;
  if (t.delay === undefined) return t.resume === undefined;
  return Number.isSafeInteger(t.delay) && t.delay > 0 && t.delay % HZ === 0 &&
    Number.isSafeInteger(t.resume) && t.resume >= t.depart && t.resume < t.end &&
    t.resume < w.tick + 2 * DAY_LENGTH + 3 * HZ && t.resume - t.delay < w.tick &&
    whole(t.end) % DAY_LENGTH !== 0;
}
