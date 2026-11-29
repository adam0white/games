// The one difficulty gradient for Follow Me (experiments/kit/curve.js). Every scalar that difficulty touches in the
// endless pond and in the Marsh and Lake chapters reads it. The first 24 stages are hand-tuned and stay as they were:
// the owner played them and wrote "Difficulty is fine".
//
// Progress is counted in rows of pond met. The endless pond feeds its row count; a campaign stage from 25 on sits at
// MARSH_ROWS rows per stage past 24, so the new chapters climb the same curve the endless pond does.
// Each scalar starts where the old linear rule started (log speed 0.1, pike 0.75 rad/s, rider 0.55, spare 1) and its
// rate matches the old rule's early slope, so the opening is unchanged; the limits are the promises in human units.
import { gradient, grade, toward } from '../kit/curve.js';

export const HALF = 6; // rows at which half the hardening has happened
export const G = gradient({ half: HALF }, {
  // pond widths per second; a log never crosses faster than a mother swims (0.28) times 0.75
  logSpeed: { start: 0.1, limit: 0.2, rate: 0.65, hard: [0.07, 0.21] },
  // the share of spare time a crossing window keeps beyond what the whole line needs
  spare: { start: 1, limit: 0.05, rate: 0.55, hard: [0, 1] },
  // the pike's turn rate, radians per second: one lap never quicker than 4.5 s
  pikeW: { start: 0.75, limit: 1.35, rate: 0.58, hard: [0.5, 1.4] },
  // a rider's speed, pond widths per second; the bell rings 1.1 s ahead whatever the speed
  bikeSpeed: { start: 0.55, limit: 0.95, rate: 0.43, hard: [0.4, 0.95] },
});
export const MARSH_ROWS = 1.25;
export const stageRows = n => Math.max(0, n - 24) * MARSH_ROWS;
export const at = rows => G.at(rows);

// The sunset in the endless pond: the drain per second, 1 at first, then rising after DUSK_ONSET seconds.
// Its early slope is the old rule's (one extra unit per 36 s); it nears 9 units a second and never passes it.
export const DUSK = { limit: 9, half: 288 };
export const drain = since => toward(1, DUSK.limit, grade(Math.max(0, since), DUSK.half));
