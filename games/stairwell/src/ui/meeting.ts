/**
 * The Sunday meeting as a scene: Burak's flat, one resident speaking at a time, one thing you may say, then the hands.
 * Everything shown was already decided and recorded by the rules in hf-vote.ts. This page only sets the pace.
 */
import { RESIDENTS } from '../sim/building-cast.ts';
import type { Stand } from '../sim/building-types.ts';
import { dayOf, type GameState, type NewInput, nameOf, rOf } from '../sim/hf-view.ts';
import { type MeetingOption, meetingOptions, VOTES_NEEDED } from '../sim/hf-vote.ts';
import { mainCounts, memoryWords, moveWords, pronounOf, standWords, weekdayOf } from '../sim/vote-words.ts';
import { floorY, meetingSpot } from './scene/layout.ts';
import { drawBuilding } from './scene/scene.ts';
import { meetingView } from './scene/view.ts';

const esc = (x: string) =>
  x.replace(
    /[&<>"]/g,
    (c) => (({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }) as Record<string, string>)[c] ?? c,
  );
const HAND_MS = 800;

/** Where the reader is. A reload starts the speeches again, and goes straight to the result after the vote. */
let reading:
  | { key: string; stage: 'speak' | 'choose' | 'answer' | 'hands' | 'over'; step: number }
  | undefined;
let timer = 0;
const keyOf = (s: GameState) => `${s.version}:${s.seed}:${dayOf(s.minute)}`;
const finalWeek = (s: GameState) => !!s.month && dayOf(s.minute) === 28;
export const isMeetingOpen = (s: GameState): boolean =>
  s.phase === 'sunday' && !!s.meeting?.stands && !s.meeting.done;

/** True while the scene still has something to show. */
export function meetingPlaying(s: GameState): boolean {
  const key = keyOf(s);
  if (isMeetingOpen(s)) {
    if (reading?.key !== key) reading = { key, stage: 'speak', step: 0 };
    return true;
  }
  if (!s.meeting?.stands || reading?.key !== key) return false;
  if (reading.stage === 'speak' || reading.stage === 'choose')
    reading = { key, stage: s.meeting.move ? 'answer' : 'hands', step: 0 };
  return reading.stage !== 'over';
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Burak's flat and the landing outside it, with a little of the floors above and below.
const FLOOR = floorY(RESIDENTS.burak.floor);
const ROOM = { x: 186, y: FLOOR - 50, w: 157, h: 63 };
let zoomed = '';

/** The room, with a name under each person and a mark over each hand. */
export function drawMeeting(box: HTMLElement, s: GameState, shown: number, speaker?: string): void {
  const view = meetingView(s, shown);
  drawBuilding(box, view, true);
  const art = box.querySelector<SVGSVGElement>('.cutaway');
  if (!art || !view.meeting) return;
  art.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  const { here, hands } = view.meeting;
  let names = box.querySelector<SVGSVGElement>('.meeting-marks');
  if (!names) {
    names = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    names.setAttribute('class', 'meeting-marks');
    names.setAttribute('aria-hidden', 'true');
    names.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    names.setAttribute('viewBox', `${ROOM.x} ${ROOM.y} ${ROOM.w} ${ROOM.h}`);
    box.append(names);
  }
  names.innerHTML = here
    .map((id, i) => {
      const { x, y } = meetingSpot(i);
      const vote = hands[id];
      const at = `translate(${x + 3},${y - 44})`;
      const mark =
        vote === 'yes'
          ? `<g class="for" transform="${at}"><circle r="4.2"/><path d="M-2,0l1.500,1.800l2.600,-3.400"/></g>`
          : vote === 'no'
            ? `<g class="against" transform="${at}"><circle r="4.2"/><path d="M-1.600,-1.600l3.200,3.200m0,-3.200l-3.200,3.200"/></g>`
            : speaker === id
              ? `<path class="speaking" d="M${x - 3},${y - 44}h6l-3,4.500z"/>`
              : '';
      return `<text x="${x}" y="${y + 8}" class="${speaker === id ? 'now' : ''}">${esc(nameOf(id))}</text>${mark}`;
    })
    .join('');
  const key = keyOf(s);
  const close = () => art.setAttribute('viewBox', `${ROOM.x} ${ROOM.y} ${ROOM.w} ${ROOM.h}`);
  // Once, the picture moves in from the whole building to the flat where they meet.
  if (zoomed === key || calm() || document.hidden) {
    if (zoomed !== `${key}:moving`) close();
    if (zoomed !== `${key}:moving`) zoomed = key;
    return;
  }
  if (zoomed === `${key}:moving`) return;
  zoomed = `${key}:moving`;
  names.style.opacity = '0';
  const from = { x: 0, y: 70, w: 360, h: 147 };
  const start = performance.now();
  const move = (now: number) => {
    if (!art.isConnected) {
      zoomed = key;
      return;
    }
    const t = document.hidden ? 1 : Math.min(1, Math.max(0, (now - start) / 1100));
    const k = t * t * (3 - 2 * t);
    const at = (a: number, b: number) => (a + (b - a) * k).toFixed(2);
    art.setAttribute(
      'viewBox',
      `${at(from.x, ROOM.x)} ${at(from.y, ROOM.y)} ${at(from.w, ROOM.w)} ${at(from.h, ROOM.h)}`,
    );
    if (t < 1) requestAnimationFrame(move);
    else {
      zoomed = key;
      const marks = box.querySelector<SVGSVGElement>('.meeting-marks');
      if (marks) marks.style.opacity = '';
    }
  };
  requestAnimationFrame(move);
}

const leaning = (stand: Stand) =>
  stand.vote === 'yes' ? 'for you' : stand.vote === 'no' ? 'against you' : 'not here';
const count = (stands: Stand[], vote: Stand['vote']) => stands.filter((x) => x.vote === vote).length;

function speech(s: GameState, stand: Stand): string {
  const words = standWords(s, stand);
  const name = nameOf(stand.who);
  if (stand.vote === 'away') return `<p><b>${esc(name)}</b> did not come.</p>`;
  return `<p><b>${esc(name)}</b> <span class="lean ${stand.vote}">${leaning(stand)}</span></p><p class="hand">${stand.absent ? `A note, read out by Mr Burak: ` : ''}“${esc(words)}”</p>`;
}

export interface MeetingHost {
  app: HTMLElement;
  topbar: string;
  mountMenu: () => void;
  send: (input: NewInput) => Promise<unknown>;
  /** Draw the page again after the last hand. */
  finish: () => void;
}

export function meetingPage(s: GameState, host: MeetingHost): void {
  const now = reading;
  const stands = s.meeting?.stands;
  if (!now || !stands) throw Error('The meeting has not opened.');
  clearTimeout(timer);
  const { app } = host;
  if (app.querySelector('.meeting')?.getAttribute('data-meeting') !== now.key) {
    app.innerHTML = `<div class="page meeting" data-meeting="${esc(now.key)}">${host.topbar}<main class="page-body"><h1 class="visually-hidden">The residents’ meeting</h1><div class="meeting-room"></div><p class="meeting-count"></p><div class="meeting-said" aria-live="polite"></div><div class="meeting-choice"></div></main><div class="action-bar"><button class="primary" data-a="on"></button><button data-a="skip"></button></div></div>`;
    host.mountMenu();
  }
  const part = <T extends HTMLElement>(sel: string) => app.querySelector<T>(sel) as T;
  const said = part('.meeting-said');
  const choice = part('.meeting-choice');
  const tally = part('.meeting-count');
  // New buttons each time, so that no old listener stays. The reader's focus moves with them.
  const bar = part('.action-bar');
  const focused = bar.contains(document.activeElement);
  const buttons = (first: [string, () => void] | null, second: [string, () => void] | null) => {
    bar.innerHTML = '';
    for (const [i, entry] of [first, second].entries()) {
      if (!entry) continue;
      const button = document.createElement('button');
      button.textContent = entry[0];
      if (i === 0 && !choice.querySelector('button')) button.className = 'primary';
      button.addEventListener('click', () => {
        for (const each of app.querySelectorAll<HTMLButtonElement>(
          '.action-bar button, .meeting-choice button',
        ))
          each.disabled = true;
        entry[1]();
      });
      bar.append(button);
    }
    if (focused) bar.querySelector('button')?.focus({ preventScroll: true });
  };
  const go = (stage: typeof now.stage, step: number) => {
    reading = { key: now.key, stage, step };
    if (stage === 'over') host.finish();
    else meetingPage(s, host);
    if (stage === 'choose')
      app.querySelector<HTMLElement>('.meeting-choice h2')?.focus({ preventScroll: true });
  };
  const room = part('.meeting-room');
  const set = (el: HTMLElement, html: string) => {
    if (el.innerHTML !== html) el.innerHTML = html;
  };
  const what = finalWeek(s) ? 'renewing your agreement' : 'your raise';

  if (now.stage === 'speak') {
    const stand = stands[now.step - 1];
    drawMeeting(room, s, 0, stand?.absent ? 'burak' : stand?.who);
    const heard = stands.slice(0, now.step);
    set(
      tally,
      now.step
        ? `${count(heard, 'yes')} for, ${count(heard, 'no')} against so far. You need ${VOTES_NEEDED} for.`
        : `You need ${VOTES_NEEDED} votes out of 5.`,
    );
    set(
      said,
      stand
        ? speech(s, stand)
        : `<p>It is Sunday, 11:00. The residents meet in Mr Burak’s flat. He serves tea in the good glasses.</p><p>Each of them says what they think about ${what}. Then you may say one thing before they vote.</p>`,
    );
    set(choice, '');
    const last = now.step === stands.length;
    const next = stands[now.step];
    buttons(
      [
        last || !next ? 'Your turn' : `Hear ${nameOf(next.who)}`,
        () => (last ? go('choose', 0) : go('speak', now.step + 1)),
      ],
      last ? null : ['Skip to your turn', () => go('choose', 0)],
    );
    return;
  }

  if (now.stage === 'choose') {
    drawMeeting(room, s, 0);
    set(tally, `${count(stands, 'yes')} for, ${count(stands, 'no')} against. You need ${VOTES_NEEDED} for.`);
    set(said, '');
    const options = meetingOptions(s);
    const against = stands.filter((stand) => stand.vote === 'no');
    // One thing said can change one vote at most.
    const yes = count(stands, 'yes');
    const settled =
      yes >= VOTES_NEEDED
        ? 'You already have the votes you need. What you say now is only for the person you say it to.'
        : yes < VOTES_NEEDED - 1
          ? `This will not change the result today. You need ${VOTES_NEEDED} votes, and what you say can change only one. You may still say it, for their sake.`
          : '';
    choice.innerHTML = `<h2 tabindex="-1">${against.length ? 'Say one thing before they vote' : 'Nobody is against you'}</h2>${
      against.length ? (settled ? `<p>${settled}</p>` : '') : '<p>You can let them vote.</p>'
    }${against
      .map((stand) => {
        const name = nameOf(stand.who);
        const memories = rOf(s, stand.who).memories ?? [];
        const mine = options.filter((option) => option.who === stand.who);
        return `<section aria-label="${esc(name)}"><p><b>${esc(name)}</b> <span class="small">${esc(standWords(s, stand))}</span></p><p class="small soft">${esc(mainCounts(memories, stand.why))}</p>${mine
          .map(
            (option) =>
              `<button data-move="${option.move}" data-who="${option.who}">${esc(optionLabel(option))}${option.friend ? `<span class="h">${esc(favourNote(s, option))}</span>` : ''}</button>`,
          )
          .join(
            '',
          )}${mine.some((o) => o.move === 'apologise' || o.move === 'ask') ? '' : `<p class="small soft">${stand.why ? `An apology will not change ${pronounOf(stand.who)} mind.` : `${esc(name)} named nothing you could apologise for.`}</p>`}</section>`;
      })
      .join(
        '',
      )}${against.length ? '<p class="small soft">An apology makes up for the one thing they named. A neighbour’s word helps more when their week with you was about even.</p>' : ''}`;
    for (const button of choice.querySelectorAll<HTMLButtonElement>('[data-move]'))
      button.addEventListener('click', () => {
        for (const each of app.querySelectorAll<HTMLButtonElement>(
          '.action-bar button, .meeting-choice button',
        ))
          each.disabled = true;
        void host.send({
          kind: 'speak',
          move: button.dataset.move as MeetingOption['move'],
          who: button.dataset.who as MeetingOption['who'],
        });
      });
    buttons(
      [against.length ? 'Say nothing' : 'Let them vote', () => void host.send({ kind: 'next' })],
      ['Hear them again', () => go('speak', 0)],
    );
    return;
  }

  set(choice, '');
  if (now.stage === 'answer' && s.meeting?.move) {
    const { move } = s.meeting;
    const stand = stands.find((entry) => entry.who === move.who) as Stand;
    const words = moveWords(s, move, stand);
    drawMeeting(room, s, 0, move.who);
    set(tally, '');
    set(
      said,
      `${move.friend ? `<p class="hand">${esc(words.you)}</p>` : `<p><b>You</b></p><p class="hand">“${esc(words.you)}”</p>`}<p><b>${esc(nameOf(move.who))}</b></p><p class="hand">“${esc(words.answer)}”</p>`,
    );
    buttons(['Raise the hands', () => go('hands', 0)], ['Skip to the result', () => go('over', 0)]);
    return;
  }

  // The hands, in order. They go up at once when motion is off.
  const shown = calm() ? stands.length : now.step;
  drawMeeting(room, s, shown);
  const named = (vote: 'yes' | 'no') =>
    stands
      .slice(0, shown)
      .filter(({ who }) => rOf(s, who).vote === vote)
      .map(({ who, absent }) => `${nameOf(who)}${absent ? ' (by note)' : ''}`);
  const [yes, no] = [named('yes'), named('no')];
  const done = shown >= stands.length;
  set(tally, done ? 'All the votes are in.' : 'They vote.');
  // Read out once, when the last vote is in.
  said.setAttribute('aria-live', done ? 'polite' : 'off');
  set(
    said,
    `<p><b class="lean yes">For you: ${yes.length}</b> ${esc(yes.join(', '))}</p><p><b class="lean no">Against you: ${no.length}</b> ${esc(no.join(', '))}</p>`,
  );
  buttons(['See the result', () => go('over', 0)], null);
  if (shown < stands.length)
    timer = window.setTimeout(() => {
      if (reading === now && app.querySelector('.meeting')) go('hands', shown + 1);
    }, HAND_MS);
}

function optionLabel({ move, who, friend }: MeetingOption): string {
  if (move === 'ask') return `Ask ${nameOf(who)} for ${pronounOf(who)} vote now`;
  if (move === 'apologise') return `Apologise to ${nameOf(who)}`;
  return `Ask ${friend ? nameOf(friend) : 'a neighbour'} to speak for you`;
}
function favourNote(s: GameState, { friend }: MeetingOption): string {
  const help = friend && rOf(s, friend).memories?.findLast((m) => m.kind === 'helped');
  return help ? `You settled a request for ${nameOf(friend)} on ${weekdayOf(help.at)}.` : '';
}

/** What a resident's answer about Sunday is, for the Residents list and the notebook. */
export function answerWords(s: GameState, stand: Stand['who']): string {
  const r = rOf(s, stand);
  const given = r.answered;
  const why = given?.why;
  if (!r.word || !given) return 'Not asked about Sunday yet.';
  const day = weekdayOf(given.at);
  if (r.word === 'yes') return `Promised on ${day} to vote for you.`;
  const reason = why ? ` “${memoryWords(s, stand, why)}”` : '';
  return `${given.tookBack ? `Took back ${pronounOf(stand)} promise on ${day}.` : `Said no on ${day}.`}${reason}`;
}
