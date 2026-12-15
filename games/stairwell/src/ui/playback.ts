import { RIDS } from '../sim/building-cast.ts';
import { advanceBuildingMinute as step } from '../sim/hf-game.ts';
import { activeContestedSituation, contestedSituationBoundary } from '../sim/hf-situations.ts';
import { dayOf, faceToFace, type GameState, openTasks, travelMinutes } from '../sim/hf-view.ts';
import { usesRevisedRules, usesRoundTwoRules } from '../sim/hf-world.ts';
import { PRIVATE_WORK } from '../sim/month.ts';
import { PRIVATE_FACTS } from '../sim/stories.ts';
import { pendingParcelAtDoor } from './plain-guidance.ts';

export const PLANNING = 'Time waits for your next move.';

/** UI time only. The simulation still advances in whole game minutes. */
export function playback(
  state: GameState,
  talking: boolean,
  inspecting: boolean,
  selectedSpeed: number | null = null,
  resumed = false,
): { rate: number; reason: string } {
  const revised = usesRevisedRules(state.version);
  if (!revised && state.month && (inspecting || talking))
    return {
      rate: 0.6,
      reason: inspecting ? 'You are reading. Time moves slowly.' : 'You are talking. Time moves slowly.',
    };
  if (inspecting) return { rate: 0, reason: 'You are reading. Time is paused.' };
  if (talking) return { rate: 0, reason: 'You are talking. Time is paused.' };
  if (state.k.walk || state.k.busyUntil > state.minute)
    return { rate: selectedSpeed ?? 6, reason: 'You are travelling or working.' };
  const orders = openTasks(state);
  // Reading must never cost a deadline. Automatic waits while there is something to decide;
  // a trip, work, a break, Skip or Resume moves time on. A chosen speed keeps the clock running.
  if (
    usesRoundTwoRules(state.version) &&
    selectedSpeed === null &&
    !resumed &&
    (orders.length > 0 || activeContestedSituation(state))
  )
    return { rate: 0, reason: PLANNING };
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
  if (!revised)
    return orders.length
      ? { rate: 0.6, reason: 'Orders are waiting.' }
      : { rate: selectedSpeed ?? 6, reason: 'Time is passing.' };
  return {
    rate: selectedSpeed ?? (orders.length ? 2 : 8),
    reason: orders.length ? 'Orders are waiting.' : 'Time is passing.',
  };
}

export function canWait(state: GameState, talking: boolean, inspecting = false): boolean {
  if (state.phase !== 'day' || talking) return false;
  return (
    usesRevisedRules(state.version) ||
    (!inspecting && !state.k.walk && state.k.busyUntil <= state.minute && openTasks(state).length === 0)
  );
}

/** In the original editions any journal line, order change or change of faces ended Skip. */
function waitForEvent(state: GameState): number {
  const orderIds = () =>
    openTasks(state)
      .map((task) => task.id)
      .join(',');
  const facesHere = () => faceToFace(state).join(',');
  const line = state.lineNo;
  const tasks = orderIds();
  const faces = facesHere();
  const start = state.minute;
  while (state.phase === 'day' && state.minute - start < 840) {
    step(state);
    if (state.lineNo !== line || orderIds() !== tasks || facesHere() !== faces) break;
  }
  return state.minute - start;
}

function taskCutoffs(state: GameState): number[] {
  return openTasks(state).flatMap((task) => {
    const pickup = !task.carried && task.pickup ? task.pickup : task.place;
    const trip = travelMinutes(state, state.k.at, pickup) + travelMinutes(state, pickup, task.place);
    return [task.by - trip - (task.work ?? 0), task.by - 1];
  });
}

/** Wait at the parcel's door or advance normally up to the next decision. */
export function untilSomethingHappens(state: GameState, parcel?: number): number {
  if (!usesRevisedRules(state.version)) return parcel === undefined ? waitForEvent(state) : 0;
  const start = state.minute;
  if (parcel !== undefined) {
    const task = state.tasks.find((task) => task.id === parcel);
    if (task && !state.k.walk && state.k.busyTask === null && state.k.busyUntil <= start) {
      while (state.phase === 'day' && pendingParcelAtDoor(state, task, state.k.at)) {
        const contested = contestedSituationBoundary(state, state.minute + 1);
        step(state);
        if (contested) break;
      }
    }
    return state.minute - start;
  }
  const day = dayOf(start);
  const midnight = (day - 1) * 1440;
  const line = state.lineNo;
  const tasks = new Set(openTasks(state).map((task) => task.id));
  const faces = new Set(faceToFace(state));
  const home = new Set(state.residents.filter((resident) => resident.where === 'home').map((r) => r.id));
  const working = !!state.k.walk || state.k.busyUntil > start;
  const month = state.month;
  const stops = [
    ...taskCutoffs(state),
    midnight + 1259,
    ...(day === 3 ? [midnight + 599] : []),
    ...(day === 6 && !state.stories?.fund.agreed ? [midnight + 1079] : []),
    ...(day === 6 && state.ring.answer === null ? [midnight + 1109] : []),
    ...(month && day >= 15
      ? RIDS.filter((who) => state.secrets[PRIVATE_FACTS[who]] !== undefined && !month.helped[who]).map(
          (who) =>
            midnight + 1140 - PRIVATE_WORK[who].minutes - travelMinutes(state, state.k.at, `door:${who}`),
        )
      : []),
    ...(month?.invoiceDueAt !== undefined && month.supplierBalance > 0 && !month.supplierLate
      ? [month.invoiceDueAt + 540]
      : []),
    ...(month?.repaymentAt !== undefined &&
    month.duesBalance > 0 &&
    month.missedPaymentAt !== month.repaymentAt
      ? [month.repaymentAt + 540]
      : []),
  ];
  const stop = Math.min(start + 840, ...stops.filter((minute) => minute >= start));
  while (state.phase === 'day' && state.minute < stop) {
    step(state);
    if (
      (working && !state.k.walk && state.k.busyUntil <= state.minute) ||
      state.said.some(
        (entry) => (entry.n ?? -1) >= line && entry.kind !== 'journal' && entry.kind !== 'margin',
      ) ||
      openTasks(state).some((task) => !tasks.has(task.id)) ||
      faceToFace(state).some((face) => !faces.has(face)) ||
      state.residents.some((resident) => resident.where === 'home' && !home.has(resident.id))
    )
      break;
  }
  return state.minute - start;
}
