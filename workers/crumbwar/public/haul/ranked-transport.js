import { ANTS } from './play/rules.js';
import { HAUL_VERSION, unpackFrame } from './play/wire.js';
import { budgetClose, budgetUntil, UPDATE_CODE } from '../crumbwar/shared/version.js';

export const apiBase = '/haul/api/arena/';

export function recordingFields(kind, match) {
  switch (kind) {
    case 'ranked': return { mode: 'haul-ranked', rivalMode: 'rival', ratingEligible: true };
    case 'invite': return { mode: 'haul-invite', rivalMode: 'rival', ratingEligible: false };
    case 'practice': return { mode: 'haul-practice', rivalMode: 'practice', ratingEligible: false };
    case 'bot': return { mode: 'haul-bot', rivalMode: match.botId, ratingEligible: match.rated === true };
    default: throw new Error('Unknown duel mode');
  }
}

export function connectDuel(match, { onState, onEvent, onStatus }, { phase, result, lost }) {
  const recordingMode = recordingFields(match.kind, match);
  const wireMode = match.kind === 'bot' ? 'practice' : match.kind;
  let socket, seat, retryTimer, heartbeat, countdown, deadline, round, closed = false;
  let recheckedBudget = false;
  const send = data => {
    if (socket?.readyState !== WebSocket.OPEN) return false;
    socket.send(data);
    return true;
  };
  function detach() {
    clearInterval(heartbeat);
    clearInterval(countdown);
    clearTimeout(retryTimer);
    round = null;
    seat = null;
    const old = socket;
    socket = null;
    old?.close();
  }
  function disconnected(code, reason) {
    detach();
    if (closed) return;
    const budget = budgetClose(code, reason);
    if (budget) {
      const until = budgetUntil(reason);
      if (!recheckedBudget && until != null && until <= Date.now()) {
        recheckedBudget = true;
        return dial();
      }
      closed = true;
      lost(code, budget, until);
      return;
    }
    onStatus('connecting');
    phase('reconnecting');
    // The match owns the grace period. A longer client deadline allows time to
    // receive a committed forfeit or void, even after a missed acknowledgment.
    deadline ??= Date.now() + 22000;
    // 4005: this page runs older rules than the Worker. Redialing cannot help (F6).
    if ([4001, 1008, UPDATE_CODE].includes(code) || Date.now() >= deadline) {
      closed = true;
      lost(code);
    } else retryTimer = setTimeout(dial, 500);
  }
  function dial() {
    if (closed) return;
    const url = new URL(apiBase + 'play', location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.searchParams.set('match', match.id);
    url.searchParams.set('v', HAUL_VERSION);
    const current = socket = new WebSocket(url);
    let received = Date.now(), running = false;
    heartbeat = setInterval(() => {
      if (socket !== current) return;
      if (Date.now() - received > 6000) disconnected(1006);
      else if (seat != null) send('p');
    }, 2000);
    current.onclose = e => { if (socket === current) disconnected(e.code, e.reason); };
    current.onmessage = e => {
      if (closed || socket !== current) return;
      received = Date.now();
      const data = JSON.parse(e.data);
      if (data.kind === 'welcome') {
        if (![0, 1].includes(data.seat) || data.mode !== wireMode) {
          disconnected(1008);
          return;
        }
        seat = data.seat;
      } else if (seat == null) return;
      else if (data.kind === 'waiting' || data.kind === 'reconnecting') {
        running = false;
        round = null;
        onStatus('connecting');
        clearInterval(countdown);
        if (data.kind === 'reconnecting') {
          const until = Date.now() + (data.remainingMs ?? 12_000);
          const remaining = () => phase('opponentAway', Math.max(0, Math.ceil((until - Date.now()) / 1000)));
          remaining();
          countdown = setInterval(remaining, 250);
        } else phase(data.kind);
      } else if (Array.isArray(data)) {
        const { state, events, humans } = unpackFrame(data);
        if (!running) {
          clearInterval(countdown);
          onStatus('connected');
          phase('playing');
        }
        running = true;
        deadline = null;
        round = state.result ? null : state.round;
        for (const event of events) onEvent(event);
        onState(state, seat, humans, false);
        if (state.result) phase('settling');
      } else if (data.kind === 'result') {
        const mySeat = seat;
        closed = true;
        detach();
        result(data.reason, data.winner, mySeat);
      }
    };
  }
  dial();
  return {
    recordingMode,
    allocate(pull) {
      return round != null && Number.isInteger(pull) && pull >= 0 && pull <= ANTS
        && send(JSON.stringify([round, 'pull', pull]));
    },
    spend(effect) {
      return round != null && ['rush', 'grip'].includes(effect)
        && send(JSON.stringify([round, 'spend', effect]));
    },
    close() { closed = true; detach(); },
  };
}
