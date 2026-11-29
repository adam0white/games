import { boat, centre, half, step } from './sim.js?v=19';

export const TUTOR = [
  {},
  { say: 'tutEmber', again: 'tutEmberAgain', pickup: 'ember', need: 2 },
  { say: 'tutFade', again: 'tutFadeAgain', pickup: 'ember', need: 1, fade: true },
  { say: 'tutHeart', again: 'tutHeartAgain', pickup: 'heart', need: 1 },
  { say: 'tutRock', again: 'tutRockAgain', rocks: 3 },
  { say: 'tutField', again: 'tutFieldAgain', pickup: 'shield', need: 1 },
];

const STEER = 0.16;
const APPROACH = 0.06;
const CLEAR = 0.10;
const WAIT = 20;
const ASSIST_CAP = 3;

export function rock(x, y, rad) {
  return { x, x0: x, y, y0: y, rad, kind: '', len: 0, on: true, a: 0, w: 0, b: 0, wy: 0, ph: 0, phy: 0, vy: 0, ice: false, grazed: false };
}

export function createTutor() {
  return { at: 0, repeats: TUTOR.map(() => 0) };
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
  tutor.motion = tutor.left = tutor.right = 0;
}

function lay(s, tutor, kind) {
  const dy = kind === 'fieldRock' ? 0.48 : kind === 'rock' ? 0.75 : 0.9;
  const y = s.y + dy + 0.08 * tutor.assist, c = centre(s, y), h = half(s, y) - 0.08;
  // Rock starts on the boat's course where possible. Pickups always start across from the boat.
  const x = kind === 'rock' || kind === 'fieldRock' ? Math.max(c - h, Math.min(c + h, s.x)) : c + (s.x <= c ? h : -h);
  resetSteering(tutor);
  if (kind === 'rock' || kind === 'fieldRock') {
    tutor.item = rock(x, y, 0.049);
    s.rocks.push(tutor.item);
  } else {
    tutor.item = { x, y, got: false, kind };
    tutor.direction = Math.sign(x - s.x);
    tutor.approach = Math.max(0.025, Math.min(APPROACH, (Math.abs(x - s.x) - s.take) * 0.8));
    s.embers.push(tutor.item);
  }
}

function retry(s, tutor) {
  // A missed item stays behind as the river moves on. A rock already hit cannot take a second heart.
  if (tutor.item?.on) tutor.item.on = false;
  else if (tutor.item && !tutor.item.got && tutor.item.y >= s.y) s.embers = s.embers.filter(e => e !== tutor.item);
  if (tutor.field) s.field = 0;
  tutor.repeats[tutor.at]++;
  s.over = null;
  reset(s, tutor, true);
  return 'retry';
}

function complete(s, tutor) {
  tutor.at++;
  if (tutor.at === TUTOR.length) return 'done';
  reset(s, tutor);
  return 'next';
}

export function tutorCanSkip(s, tutor) {
  return s.t - tutor.since >= WAIT || tutor.repeats[tutor.at] >= 3;
}

export function stepTutor(s, tutor, target) {
  const lesson = TUTOR[tutor.at], was = s.x;
  // Never finish a story night or run out of light outside the lesson about fading.
  s.bonus = -s.y;
  if (!lesson.fade) s.light = Math.max(0.76, s.light);
  step(s, target);
  const events = s.events;
  if (s.over || events.includes('hurt') || (lesson.fade && s.light < 0.12) || s.t - tutor.began >= WAIT) return retry(s, tutor);

  const wanted = target - was, moved = s.x - was;
  const atBank = Math.abs(s.x - centre(s, s.y)) >= half(s, s.y) - boat(s) - 1e-9;
  if (tutor.steering && Math.sign(wanted) === Math.sign(moved) && !atBank) {
    // Count lateral motion caused by steering. A bank pushing the boat does not teach the control.
    tutor.motion += Math.sign(wanted) * Math.min(Math.abs(wanted), Math.abs(moved));
    tutor.left = Math.min(tutor.left, tutor.motion);
    tutor.right = Math.max(tutor.right, tutor.motion);
  }
  if (tutor.at === 0) return tutor.right - tutor.left >= STEER ? complete(s, tutor) : null;

  const item = tutor.item;
  if (!item) {
    if (s.t >= tutor.ready) {
      s.hearts = Math.max(2, s.hearts);
      lay(s, tutor, lesson.rocks ? 'rock' : lesson.pickup);
    }
  } else if (lesson.rocks) {
    if (s.y - item.y > CLEAR) {
      const away = Math.sign(s.x - item.x) * tutor.motion;
      if (away < APPROACH) return retry(s, tutor);
      if (++tutor.passed === lesson.rocks) return complete(s, tutor);
      tutor.item = null;
      tutor.ready = s.t + 0.30;
    }
  } else if (tutor.field) {
    if (item.pushed) {
      item.on = false;
      return complete(s, tutor);
    }
    if (!s.field || s.y - item.y > CLEAR) return retry(s, tutor);
  } else if (item.got || s.y - item.y > CLEAR) {
    const approach = tutor.direction * tutor.motion;
    if (item.got && approach >= tutor.approach) {
      if (++tutor.caught === lesson.need) {
        if (lesson.pickup !== 'shield') return complete(s, tutor);
        tutor.field = true;
        lay(s, tutor, 'fieldRock');
        return null;
      }
    } else {
      // A shield caught without steering cannot carry over to the next attempt.
      if (item.got && lesson.pickup === 'shield') s.field = 0;
      if (++tutor.missed >= 2) return retry(s, tutor);
    }
    tutor.item = null;
    tutor.ready = s.t + 0.30;
  }
  return null;
}
