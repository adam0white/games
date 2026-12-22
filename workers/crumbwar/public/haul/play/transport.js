import { ANTS } from './rules.js';
import { HAUL_ADDRESS_LIMIT_CODE, HAUL_VERSION, PRACTICE_MODE, unpackFrame } from './wire.js';
import { REPEATED_LAG_CODE } from '../../crumbwar/shared/config.js';
import { budgetClose, lagCloseCode, UPDATE_CODE } from '../../crumbwar/shared/version.js';

export function connectHaul({ mode = 'rival', onState, onStatus, onEvent }) {
  let socket, seat, room, token, retry, watchdog, round, attempts = 0, closed = false;
  const session = { lagRetryUntil: 0 };
  const send = data => {
    if (socket?.readyState !== WebSocket.OPEN) return false;
    socket.send(data);
    return true;
  };

  function dial() {
    if (closed) return;
    onStatus('connecting');
    const url = new URL('/haul/socket', location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.searchParams.set('mode', mode === 'practice' ? PRACTICE_MODE : 'haul');
    url.searchParams.set('v', HAUL_VERSION);
    if (token) {
      url.searchParams.set('room', room);
      url.searchParams.set('resume', token);
    }
    const current = socket = new WebSocket(url);
    let received = Date.now(), admitted = false, reassigned = false;
    round = null;
    function ended(code, reason) {
      if (socket !== current) return code;
      socket = null;
      clearInterval(watchdog);
      if (closed) return code;
      if (code === 4004) code = lagCloseCode(session);
      round = null; // Never replay an uncertain purchase or allocation on reconnect.
      const budget = budgetClose(code, reason);
      if (budget) onStatus(budget);
      else if (code === UPDATE_CODE) onStatus('updated');
      else if (code === HAUL_ADDRESS_LIMIT_CODE) onStatus('addressLimit');
      else if (token && ![4001, 4003, REPEATED_LAG_CODE, 1008].includes(code) && attempts < 4) {
        onStatus('connecting');
        retry = setTimeout(dial, [250, 750, 1500, 3000][attempts++]);
      } else onStatus('lost');
      return code;
    }
    watchdog = setInterval(() => {
      if (Date.now() - received > 9000) {
        // Do not wait for a dead transport to complete its close handshake before dialing.
        current.close(ended(4004), 'timeout');
      } else if (admitted) send('p');
    }, 3000);
    current.onmessage = e => {
      if (closed || socket !== current) return;
      received = Date.now();
      const message = JSON.parse(e.data);
      if (message.kind === 'welcome') {
        reassigned = !!token && message.token !== token;
        if (reassigned) session.lagRetryUntil = 0;
        ({ room, token, seat } = message);
        admitted = true;
        onStatus('connected');
      } else if (!admitted) return;
      else if (message.kind === 'waiting' && round != null) onStatus('waiting');
      else if (Array.isArray(message)) {
        const { state, events, humans } = unpackFrame(message);
        attempts = 0;
        round = state.round;
        for (const event of events) onEvent(event);
        onState(state, seat, humans, reassigned);
        reassigned = false;
      }
    };
    current.onclose = e => ended(e.code, e.reason);
  }
  dial();
  return {
    allocate(pull) {
      return !closed && round != null && Number.isInteger(pull) && pull >= 0 && pull <= ANTS &&
        send(JSON.stringify([round, 'pull', pull]));
    },
    spend(effect) {
      return !closed && round != null && (effect === 'rush' || effect === 'grip') &&
        send(JSON.stringify([round, 'spend', effect]));
    },
    again(cloth = false) {
      const vote = cloth ? [round, 'again', 1] : [round, 'again'];
      return round != null && send(JSON.stringify(vote));
    },
    close() { closed = true; clearTimeout(retry); clearInterval(watchdog); socket?.close(); },
  };
}
