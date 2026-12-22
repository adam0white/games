import { RESIDENTS, RIDS, type Rid } from '../sim/building-cast.ts';
import { actBuilding, advanceBuildingMinute as step } from '../sim/hf-game.ts';
import { activeContestedSituation } from '../sim/hf-situations.ts';
import {
  clockOf,
  dayOf,
  faceToFace,
  type GameState,
  openTasks,
  type Task,
  travelMinutes,
} from '../sim/hf-view.ts';
import { PRIVATE_WORK } from '../sim/month.ts';
import { PRIVATE_FACTS } from '../sim/stories.ts';
import { freshWords } from './day-log.ts';
import { departureLine, pendingParcelAtDoor } from './plain-guidance.ts';

/** Game minutes in one second. Automatic chooses its own rate between Slow and Fast. */
export const SPEEDS = [
  ['Automatic', null],
  ['Slow', 2],
  ['Steady', 6],
  ['Fast', 12],
] as const;

export const PLANNING = 'Time waits for your next move.';

/** UI time only. The simulation still advances in whole game minutes. */
export function playback(
  state: GameState,
  talking: boolean,
  inspecting: boolean,
  selectedSpeed: number | null = null,
  resumed = false,
): { rate: number; reason: string } {
  if (inspecting) return { rate: 0, reason: 'You are reading. Time is paused.' };
  if (talking) return { rate: 0, reason: 'You are talking. Time is paused.' };
  if (state.k.walk || state.k.busyUntil > state.minute)
    return { rate: selectedSpeed ?? 6, reason: 'You are travelling or working.' };
  const orders = openTasks(state);
  // Reading must never cost a deadline, and nobody has to watch an empty clock. Automatic waits for the player;
  // a trip, work, a break, Skip or Resume moves time on. A chosen speed keeps the clock running.
  if (selectedSpeed === null && !resumed) return { rate: 0, reason: PLANNING };
  if (
    orders.some(
      (task) =>
        task.kind === 'parcel' &&
        task.carried &&
        task.place === state.k.at &&
        state.residents.find((person) => person.id === task.for)?.where !== 'home',
    )
  )
    return {
      rate: selectedSpeed ?? 6,
      reason: 'You are waiting with a parcel. Time follows your chosen speed.',
    };
  return {
    // Never slower than Slow, and never faster than Fast (see SPEEDS).
    rate: selectedSpeed ?? (orders.length ? 3 : 8),
    reason: orders.length ? 'Orders are waiting.' : 'Time is passing.',
  };
}

export const canWait = (state: GameState, talking: boolean): boolean => state.phase === 'day' && !talking;

const orderName = (task: Task): string =>
  task.kind === 'bins'
    ? 'the bins'
    : `${RESIDENTS[task.for].name}’s ${task.kind === 'bread' || task.kind === 'parcel' || task.kind === 'shopping' ? task.kind : 'job'}`;

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** Private help is open from week three, for a confidence the player knows, once, and ends by 19:00. */
const privateHelpLeft = (state: GameState, who: Rid): boolean =>
  !!state.month &&
  dayOf(state.minute) >= 15 &&
  state.secrets[PRIVATE_FACTS[who]] !== undefined &&
  !state.month.helped[who] &&
  (state.minute % 1440) + PRIVATE_WORK[who].minutes <= 1140;

/** Skip stops this long before the last minute at which a job can still be done in time. */
const SLACK = 10;

type Warning = { key: string; at: number; text: string };

/** Everything that must not pass in silence, with the last minute at which the player can still act on it. */
function warnings(state: GameState): Warning[] {
  const day = dayOf(state.minute);
  const midnight = (day - 1) * 1440;
  const month = state.month;
  const busy = !!state.k.walk || state.k.busyUntil > state.minute;
  const orders = openTasks(state).flatMap((task): Warning[] => {
    // They came in time once. The closed door is not their fault, and there is nothing to warn about.
    if (task.tried !== undefined && task.tried <= task.by) return [];
    const due = { key: `due:${task.id}`, at: task.by - 1 };
    if (pendingParcelAtDoor(state, task, state.k.at))
      return [
        {
          ...due,
          text: `${capital(orderName(task))} is due at ${clockOf(task.by)}, and ${RESIDENTS[task.for].name} isn’t back.`,
        },
      ];
    const pickup = !task.carried && task.pickup ? task.pickup : task.place;
    const trip = travelMinutes(state, state.k.at, pickup) + travelMinutes(state, pickup, task.place);
    const needed = trip + (task.work ?? 0);
    // A walk or a job cannot be broken off, so there is nothing to leave now for until it ends.
    const onTime = busy && task.by >= (state.k.walk?.at1 ?? state.k.busyUntil);
    if (
      (task.carried && state.k.walk?.to === task.place && onTime) ||
      (state.k.busyTask === task.id && onTime)
    )
      return [];
    return [
      ...(needed > 1 && !busy
        ? [
            {
              key: `leave:${task.id}`,
              at: task.by - needed - SLACK,
              text: `${trip ? 'Leave' : 'Start'} by ${clockOf(task.by - needed)} for ${orderName(task)}, due at ${clockOf(task.by)}.`,
            },
          ]
        : []),
      { ...due, text: `${capital(orderName(task))} is due at ${clockOf(task.by)}.` },
    ];
  });
  const requests = activeContestedSituation(state);
  return [
    ...orders,
    ...(requests
      ? [
          {
            key: `requests:${requests.id}`,
            at: requests.closesAt - 1,
            text: `Two residents still wait for your answer, until ${clockOf(requests.closesAt)}.`,
          },
        ]
      : []),
    { key: 'day', at: midnight + 1259, text: 'The day ends at 21:00.' },
    ...(day === 6 && !state.stories?.fund.agreed
      ? [
          {
            key: 'evening',
            at: midnight + 1079,
            text: 'It is the last evening before the meeting. Go to the people you still want to see.',
          },
        ]
      : []),
    ...(month
      ? RIDS.filter(
          (who) => privateHelpLeft(state, who) && state.residents.find((r) => r.id === who)?.where === 'home',
        ).map((who) => ({
          key: `private:${who}`,
          at: midnight + 1140 - PRIVATE_WORK[who].minutes - travelMinutes(state, state.k.at, `door:${who}`),
          text: `Leave now if you want to help ${RESIDENTS[who].name} in private today.`,
        }))
      : []),
    ...(month?.invoiceDueAt !== undefined && month.supplierBalance > 0 && !month.supplierLate
      ? [{ key: 'supplier', at: month.invoiceDueAt + 540, text: 'The supplier’s bill is due now.' }]
      : []),
    ...(month?.repaymentAt !== undefined &&
    month.duesBalance > 0 &&
    month.missedPaymentAt !== month.repaymentAt
      ? [{ key: 'repayment', at: month.repaymentAt + 540, text: 'The private repayment is due now.' }]
      : []),
  ];
}

const said = (due: Warning[]): string =>
  due.length > 2
    ? `${due[0]?.text} ${due.length - 1} other things are due soon too.`
    : due.map((warning) => warning.text).join(' ');

/** How far Skip went, and in plain words what it stopped for. */
export type Skipped = { minutes: number; reason: string };

/**
 * Someone the caretaker still has business with: an order in hand, the question about Sunday, private help, or
 * a person who has not said a word to them today.
 */
export const wanted = (state: GameState, resident: GameState['residents'][number]): boolean =>
  (resident.newsDay !== dayOf(state.minute) &&
    !state.said.some(
      (line) => line.who === resident.id && line.kind === 'voice' && dayOf(line.at) === dayOf(state.minute),
    )) ||
  (!resident.word && (dayOf(state.minute) - 1) % 7 >= 3) ||
  privateHelpLeft(state, resident.id) ||
  openTasks(state).some((task) => task.for === resident.id && task.carried);

/**
 * Wait at the parcel's door or advance normally up to the next decision. No due time passes without a stop
 * before it. `warned` says that the player has just read the warning for this minute and skips again.
 */
export function untilSomethingHappens(state: GameState, parcel?: number, warned = false): Skipped {
  const start = state.minute;
  const stopped = (reason: string): Skipped => ({ minutes: state.minute - start, reason });
  const task = parcel === undefined ? undefined : state.tasks.find((task) => task.id === parcel);
  if (
    parcel !== undefined &&
    (!task || state.k.walk || state.k.busyTask !== null || state.k.busyUntil > start)
  )
    return stopped('You are no longer waiting with that parcel.');
  const opening = warnings(state);
  const now = opening.filter((warning) => warning.at === start);
  if (now.length && !warned) return stopped(said(now));
  const passed = new Set(opening.filter((warning) => warning.at <= start).map((warning) => warning.key));
  const line = state.lineNo;
  const orders = openTasks(state);
  const tasks = new Set(orders.map((task) => task.id));
  // After a shift or sleep the resident may go straight out. Keep the time the player saw.
  const returns = orders.map((order) => ({ who: order.for, at: parcelReturn(state, order) }));
  const faces = new Set(faceToFace(state));
  const home = new Set(state.residents.filter((resident) => resident.where === 'home').map((r) => r.id));
  const working = !!state.k.walk || state.k.busyUntil > start;
  const walking = !!state.k.walk && state.k.walk.from !== state.k.walk.to;
  const requests = activeContestedSituation(state)?.id;
  while (
    state.phase === 'day' &&
    (task ? pendingParcelAtDoor(state, task, state.k.at) : state.minute < start + 840)
  ) {
    step(state);
    if (state.phase !== 'day') break;
    const due = warnings(state).filter((warning) => warning.at <= state.minute && !passed.has(warning.key));
    if (due.length) return stopped(said(due));
    const open = activeContestedSituation(state)?.id;
    if (open !== requests)
      return stopped(
        open === undefined ? 'The two requests ran out of time.' : 'Two residents want something from you.',
      );
    if (task && !pendingParcelAtDoor(state, task, state.k.at)) break;
    if (working && !state.k.walk && state.k.busyUntil <= state.minute)
      return stopped(walking ? 'You have arrived.' : 'You have finished.');
    // Talk the player has heard before is no reason to stop.
    const words = freshWords(state.said, line).find((entry) => entry.kind !== 'margin');
    if (words)
      return stopped(
        words.kind === 'heard'
          ? 'You overheard something new.'
          : words.who === 'narrator' || words.who === 'kapici'
            ? 'Something happened. Read it below.'
            : `${RESIDENTS[words.who as Rid].name} spoke.`,
      );
    if (openTasks(state).some((task) => !tasks.has(task.id))) return stopped('A new order came in.');
    const expected = returns.find((entry) => entry.at === state.minute);
    if (expected)
      return stopped(
        faceToFace(state).includes(expected.who)
          ? `${RESIDENTS[expected.who].name} is here.`
          : departureLine(state, expected.who),
      );
    if (task) continue;
    const face = faceToFace(state).find((face) => !faces.has(face));
    if (face) return stopped(`${RESIDENTS[face].name} is here.`);
    const back = state.residents.find(
      (resident) => resident.where === 'home' && !home.has(resident.id) && wanted(state, resident),
    );
    if (back) return stopped(`${RESIDENTS[back.id].name} is home.`);
  }
  if (state.phase !== 'day') return stopped('The day is over.');
  return stopped(task ? `${RESIDENTS[task.for].name} is back.` : 'Nothing new happened.');
}

/** The job that has to start now or within the slack, if Skip stopped for one. */
export function dueJob(state: GameState): Task | undefined {
  const due = warnings(state)
    .filter((warning) => warning.key.startsWith('leave:') && warning.at <= state.minute)
    .sort((a, b) => a.at - b.at)
    .map((warning) => state.tasks.find((task) => `leave:${task.id}` === warning.key));
  return due.find((task) => task !== undefined && task.by >= state.minute && !deferParcel(state, task));
}

/**
 * Nothing is left today but the bins: no order, request or scene still to come, and nobody at home whose vote is
 * open. The page then offers to finish the day.
 */
export function onlyBinsLeft(state: GameState): boolean {
  if (state.phase !== 'day' || state.k.walk || state.k.busyTask !== null || activeContestedSituation(state))
    return false;
  const day = dayOf(state.minute);
  const weekday = ((day - 1) % 7) + 1;
  const time = state.minute % 1440;
  // The last evening before a meeting has scenes of its own until 18:30, and Derya leaves for work at 19:30.
  if (time < (weekday === 6 ? 1111 : 900)) return false;
  return (
    !state.situations?.some((entry) => dayOf(entry.opensAt) === day && entry.opensAt > state.minute) &&
    !state.tasks.some(
      (task) => task.done === undefined && task.kind !== 'bins' && dayOf(task.from) <= day && !task.wrongDoor,
    ) &&
    !(
      weekday >= 4 &&
      state.residents.some((resident) => !resident.word && resident.where !== 'work' && time < 1170)
    )
  );
}

/** Take the bins out if they are still in, and let the evening pass. Every step is an ordinary move. */
export function finishDay(state: GameState): Skipped {
  const start = state.minute;
  const day = dayOf(start);
  while (state.phase === 'day' && dayOf(state.minute) === day && onlyBinsLeftOrBusy(state)) {
    const bins = openTasks(state).find((task) => task.kind === 'bins');
    if (bins && !state.k.walk && state.k.busyUntil <= state.minute) {
      const to = bins.carried || !bins.pickup ? bins.place : bins.pickup;
      if (to !== state.k.at) actBuilding(state, { kind: 'go', to });
    }
    step(state);
  }
  return {
    minutes: state.minute - start,
    reason: state.phase === 'day' ? 'Something needs you. Read it below.' : 'The day is over.',
  };
}
const onlyBinsLeftOrBusy = (state: GameState) =>
  !!state.k.walk || state.k.busyTask !== null || onlyBinsLeft(state);

/** When somebody who sleeps or works can be met again. */
export function backAt(state: GameState, who: Rid): number | undefined {
  const resident = state.residents.find((entry) => entry.id === who);
  const midnight = (dayOf(state.minute) - 1) * 1440;
  if (resident?.where === 'asleep') return resident.until;
  if (resident?.where !== 'work') return undefined;
  const { work } = RESIDENTS[who];
  // After a night shift she comes home to sleep, so the time that helps the caretaker is when she wakes.
  if (work) return midnight + work[1];
  return midnight + (state.minute % 1440 < 720 ? 0 : 1440) + 930;
}

function parcelReturn(state: GameState, task: Task): number | undefined {
  if (task.kind !== 'parcel' || task.wrongDoor || task.custody) return undefined;
  const at = backAt(state, task.for);
  return at !== undefined && at > state.minute ? at : undefined;
}

/** An on-time first visit counts even if the door stays closed. */
export function deferParcel(state: GameState, task: Task): boolean {
  const at = parcelReturn(state, task);
  return at !== undefined && (task.tried !== undefined || at <= task.by);
}

export function absenceWords(state: GameState, who: Rid): string {
  const at = backAt(state, who);
  const where = state.residents.find((entry) => entry.id === who)?.where;
  if (at === undefined) return 'out';
  if (where === 'asleep') return `asleep until about ${clockOf(at)}`;
  if (RESIDENTS[who].work) return `at work until about ${clockOf(at)}`;
  return dayOf(at) > dayOf(state.minute)
    ? 'at work until the morning'
    : `at work, and then asleep until about ${clockOf(at)}`;
}
/** Who will not be there to take a parcel at that minute, as far as the page shows now. */
export function awayOnArrival(state: GameState, who: Rid, at: number): string {
  const where = state.residents.find((entry) => entry.id === who)?.where;
  const back = backAt(state, who);
  if (!where || where === 'home' || (back !== undefined && back <= at)) return '';
  return `${RESIDENTS[who].name} is ${absenceWords(state, who)}`;
}
