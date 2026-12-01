// Room choice, kept apart from the Durable Object so the tests can drive it with a clock of their own.
import { LEGACY_PROTO } from '../public/crumbwar/shared/version.js';
const STALE = 45_000;
export const RESERVATION_MS = 5_000;

export function clearReservations(room, now, completed) {
  room.pending = room.pending.filter(p => now - p.at < RESERVATION_MS && (!completed || p.id !== completed));
}

// `proto` is the asking Worker's protocol. A room that reports another one (old code still running after a deploy)
// is not offered to anyone new; its players finish there, and it leaves the list when it reports that it is empty.
// A room that never said is from before rooms reported it, so it ran LEGACY_PROTO. Without `proto`, no filter.
export function assign(rooms, prefix, cap, exclude, now, proto, reservation, resumeRoom) {
  let best = null, bestLoad = -1;
  for (const [name, r] of rooms) {
    clearReservations(r, now);
    if (now - r.at > STALE) {
      // Keep in-flight reservations until they finish, but stop assigning the stale room.
      if (!r.pending.length) rooms.delete(name);
      continue;
    }
    const load = r.people + r.pending.length;
    // Held seats consume capacity. Pack new players with the most people playing or joining.
    if (!r.sealed && load + (r.heldSeats ?? 0) < cap && load > bestLoad && !exclude.includes(name) && (proto === undefined || (r.proto ?? LEGACY_PROTO) === proto)) { best = name; bestLoad = load; }
  }
  if (resumeRoom) best = resumeRoom;
  if (!best) {
    let n = 0;
    while (rooms.has(`${prefix}-${n}`) || exclude.includes(`${prefix}-${n}`)) n++;
    best = `${prefix}-${n}`;
  }
  if (!rooms.has(best)) rooms.set(best, { people: 0, at: now, pending: [], proto });
  rooms.get(best).pending.push({ at: now, id: reservation });
  return best;
}
