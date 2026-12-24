import { boat, centre, half, speed, step } from './sim.js?v=27';

export const TUTOR = [
  {},
  { say: 'tutEmber', again: 'tutEmberAgain', pickup: 'ember', need: 2 },
  { say: 'tutFade', again: 'tutFadeAgain', pickup: 'ember', need: 1, fade: true },
  { say: 'tutHeart', again: 'tutHeartAgain', pickup: 'heart', need: 1 },
  { say: 'tutRock', again: 'tutRockAgain', rocks: 3 },
  { say: 'tutField', again: 'tutFieldAgain', pickup: 'shield', need: 1 },
];
// The line for a repeated lesson: the first repeat uses `again`, the second and third add 2 and 3 to that key, and later repeats keep the third.
export function againKey(key, repeats) {
  return repeats <= 1 ? key : `${key}${Math.min(3, repeats)}`;
}
// Why a lesson repeated, or why an ember did not count: the page says one short line for each (tutWhy_<why> in words.js).
export const WHY = ['hit', 'idle', 'luck', 'missed', 'dark', 'wait', 'expired', 'swerve', 'drift'];
export const whyKey = why => (why === 'hit' ? 'tutHurt' : `tutWhy_${why}`);

const STEER = 0.16;
// Small slides back and forth also teach the control (round five: a blind player's short drags left step one where it was, with no
// sign of progress). Step one completes at a range of STEER or a total steered travel of TRAVEL, whichever comes first.
const TRAVEL = 1.5 * STEER;
const APPROACH = 0.06;
const CLEAR = 0.10;
const WAIT = 20;
const ASSIST_CAP = 3;
// Round eighteen-A (a scripted blind player looped the force-field lesson about eight times): a lesson repeated LESSON_CAP times counts
// as over and the next one starts; tutor.undone keeps it, so the end card does not claim it was learnt. Not the first, steering: without it no river can be played. Skip shows from the third repeat (tutorCanSkip) and the assist grows to ASSIST_CAP before this.
export const LESSON_CAP = 6;
// The practice rock after the field is taken arrives in FIELD_READ seconds, more on a repeat, so the line can be read; the field lasts 4 s.
const FIELD_READ = 2.5, FIELD_MORE = 0.25;
// Off the field rock's lane: "you steered away" only when the player's own steering since the rock was laid points away from the lane
// (round six, 2026-12-01: the line blamed a player the current had carried). Otherwise the boat drifted.
const SWERVE = 0.02;
const offLane = (s, tutor) => (tutor.motion * Math.sign(s.x - tutor.lane) >= SWERVE ? 'swerve' : 'drift');

export function rock(x, y, rad) {
  return { x, x0: x, y, y0: y, rad, kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false };
}

// only: practise just these lessons (the ones an earlier practice moved on from). undone: the lessons this practice moved on from.
export function createTutor(only = null) {
  return { at: only ? only[0] : 0, only, undone: [], repeats: TUTOR.map(() => 0) };
}

export function startTutor(s, tutor) {
  s.next = Infinity;
  s.rocks = [];
  s.embers = [];
  s.powers = [];
  s.gentle = true;
  reset(s, tutor);
}

function reset(s, tutor, again = false) {
  const lesson = TUTOR[tutor.at];
  if (!again) tutor.since = s.t;
  tutor.assist = Math.min(ASSIST_CAP, tutor.repeats[tutor.at]);
  tutor.began = s.t;
  tutor.ready = s.t + (lesson.fade ? 1.4 : again ? 0.85 : 0.45);
  tutor.item = null;
  tutor.why = again ? tutor.why : '';
  tutor.caught = tutor.missed = tutor.passed = 0;
  tutor.field = false;
  resetSteering(tutor);
  s.calm = 0.75 - 0.075 * tutor.assist;
  s.take = 0.05 + 0.004 * tutor.assist;
  if (!again) s.hearts = Math.max(2, s.hearts);
  if (lesson.fade) {
    s.light = 0.36;
    s.warm = 0;
  }
}

function resetSteering(tutor) {
  tutor.steering = false;
  tutor.motion = tutor.left = tutor.right = tutor.travel = 0;
}
// Round ten (a blind player held the ember step with 2 embers caught, on the line "Get in front of the ember and wait"): embers
// alternate sides, so a player slid toward the next one before it was laid and then held still. The boat was still travelling to
// that target when lay() reset the steering, so the rest of its trip did not count and both catches counted as the river's luck.
// A boat still on its way to the player's own target at the moment of laying keeps steering.
const MOVING = 0.002;
function keepSteering(s, tutor, target) {
  if (Math.abs(target - s.x) > MOVING) tutor.steering = true;
}
// How far step one is, 0 to 1: the page draws it as a bar under the line.
export function steerProgress(tutor) {
  if (!tutor || tutor.at !== 0) return 0;
  return Math.min(1, Math.max((tutor.right - tutor.left) / STEER, (tutor.travel || 0) / TRAVEL));
}

function lay(s, tutor, kind, aim = s.x) {
  // The field rock is laid by time, so a slower river on a repeat still gives the reading time and still meets the field before it fades.
  const y = kind === 'fieldRock' ? s.y + speed(s) * (FIELD_READ + FIELD_MORE * tutor.assist) : s.y + (kind === 'rock' ? 0.75 : 0.9) + 0.08 * tutor.assist;
  const c = centre(s, y), h = half(s, y) - 0.08;
  // A rock starts on the boat's course where possible (the field rock where the player is steering to). Pickups always start across from the boat.
  const x = kind === 'rock' ? Math.max(c - h, Math.min(c + h, s.x)) : kind === 'fieldRock' ? Math.max(c - h, Math.min(c + h, aim)) : c + (s.x <= c ? h : -h);
  resetSteering(tutor);
  if (kind === 'rock' || kind === 'fieldRock') {
    tutor.item = rock(x, y, 0.049);
    tutor.lane = x;
    tutor.laid = s.t;
    s.rocks.push(tutor.item);
  } else {
    tutor.item = { x, y, got: false, kind };
    tutor.direction = Math.sign(x - s.x);
    tutor.approach = Math.max(0.025, Math.min(APPROACH, (Math.abs(x - s.x) - s.take) * 0.8));
    s.embers.push(tutor.item);
  }
}

function retry(s, tutor, why) {
  tutor.why = why;
  // A missed item stays behind as the river moves on. A rock already hit cannot take a second heart.
  if (tutor.item?.on) tutor.item.on = false;
  else if (tutor.item && !tutor.item.got && tutor.item.y >= s.y) s.embers = s.embers.filter(e => e !== tutor.item);
  if (tutor.field) s.field = 0;
  tutor.repeats[tutor.at]++;
  s.over = null;
  if (tutor.at > 0 && tutor.repeats[tutor.at] >= LESSON_CAP) { tutor.undone.push(tutor.at); return complete(s, tutor); }
  reset(s, tutor, true);
  return 'retry';
}

function complete(s, tutor) {
  do tutor.at++; while (tutor.only && tutor.at < TUTOR.length && !tutor.only.includes(tutor.at));
  if (tutor.at === TUTOR.length) return 'done';
  reset(s, tutor);
  return 'next';
}

export function tutorCanSkip(s, tutor) {
  return s.t - tutor.since >= WAIT || tutor.repeats[tutor.at] >= 3;
}

export function stepTutor(s, tutor, target) {
  const lesson = TUTOR[tutor.at], was = s.x;
  // Never finish a story night or run out of light outside the lesson about fading. Round fourteen (a blind phone player: the flame
  // drained while the practice waited for the first slide, and each brush of the reeds dimmed it): outside that lesson the flame
  // never falls, so a lesson cannot leave the player in the dark.
  s.bonus = -s.y;
  const lit = Math.max(0.76, s.light);
  if (!lesson.fade) s.light = lit;
  step(s, target);
  if (!lesson.fade && !s.over) s.light = Math.max(lit, s.light);
  const events = s.events;
  if (s.over || events.includes('hurt')) return retry(s, tutor, 'hit');
  if (lesson.fade && s.light < 0.12) return retry(s, tutor, 'dark');
  if (s.t - tutor.began >= WAIT) return retry(s, tutor, 'wait');

  const wanted = target - was, moved = s.x - was;
  const atBank = Math.abs(s.x - centre(s, s.y)) >= half(s, s.y) - boat(s) - 1e-9;
  if (tutor.steering && Math.sign(wanted) === Math.sign(moved) && !atBank) {
    // Count lateral motion caused by steering. A bank pushing the boat does not teach the control.
    const counted = Math.min(Math.abs(wanted), Math.abs(moved));
    tutor.motion += Math.sign(wanted) * counted;
    tutor.travel += counted;
    tutor.left = Math.min(tutor.left, tutor.motion);
    tutor.right = Math.max(tutor.right, tutor.motion);
  }
  if (tutor.at === 0) return steerProgress(tutor) >= 1 ? complete(s, tutor) : null;

  const item = tutor.item;
  if (!item) {
    if (s.t >= tutor.ready) {
      s.hearts = Math.max(2, s.hearts);
      lay(s, tutor, lesson.rocks ? 'rock' : lesson.pickup);
      keepSteering(s, tutor, target);
    }
  } else if (lesson.rocks) {
    if (s.y - item.y > CLEAR) {
      const away = Math.sign(s.x - item.x) * tutor.motion;
      if (away < APPROACH) return retry(s, tutor, 'idle');
      if (++tutor.passed === lesson.rocks) return complete(s, tutor);
      tutor.item = null;
      tutor.ready = s.t + 0.30;
    }
  } else if (tutor.field) {
    if (item.pushed) {
      // Contact counts only head on: the boat still in the rock's lane, not a graze while steering away.
      item.on = false;
      return Math.abs(s.x - tutor.lane) <= item.rad ? complete(s, tutor) : retry(s, tutor, offLane(s, tutor));
    }
    if (!s.field) return retry(s, tutor, 'expired');
    if (s.y - item.y > CLEAR) return retry(s, tutor, offLane(s, tutor));
  } else if (item.got || s.y - item.y > CLEAR) {
    const approach = tutor.direction * tutor.motion;
    if (item.got && approach >= tutor.approach) {
      if (++tutor.caught === lesson.need) {
        if (lesson.pickup !== 'shield') return complete(s, tutor);
        tutor.field = true;
        lay(s, tutor, 'fieldRock', target);
        keepSteering(s, tutor, target);
        return null;
      }
    } else {
      // A shield caught without steering cannot carry over to the next attempt.
      if (item.got && lesson.pickup === 'shield') s.field = 0;
      const why = item.got ? 'luck' : 'missed';
      if (++tutor.missed >= 2) return retry(s, tutor, why);
      tutor.why = why;
      tutor.item = null;
      tutor.ready = s.t + 0.30;
      return 'miss';
    }
    tutor.item = null;
    tutor.ready = s.t + 0.30;
  }
  return null;
}
