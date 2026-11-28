import { HAUL_VERSION, unpackFrame } from './wire.js';
import { REPEATED_LAG_CODE } from '../shared/config.js';
import { lagCloseCode, UPDATE_CODE } from '../shared/version.js';

export function connectHaul({ onState, onStatus, onEvent }) {
  let socket, seat, room, token, retry, watchdog, round, attempts = 0, closed = false;
  const openingOrders = new Map();
  const session = { lagRetryUntil: 0 };
  const send = data => {
    if (socket?.readyState !== WebSocket.OPEN) return false;
    socket.send(data);
    return true;
  };

  function dial() {
    if (closed) return;
    onStatus('connecting');
    const url = new URL('/crumbwar/play', location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.searchParams.set('mode', 'haul');
    url.searchParams.set('v', HAUL_VERSION);
    if (token) {
      url.searchParams.set('room', room);
      url.searchParams.set('resume', token);
    }
    const current = socket = new WebSocket(url);
    let received = Date.now(), admitted = false, reassigned = false;
    round = null;
    function ended(code) {
      if (socket !== current) return code;
      socket = null;
      clearInterval(watchdog);
      if (closed) return code;
      if (code === 4004) code = lagCloseCode(session);
      openingOrders.clear(); // an uncertain order is never replayed
      if (code === UPDATE_CODE) onStatus('updated');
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
        for (const [crew, job] of openingOrders) send(JSON.stringify([round, crew, job]));
        openingOrders.clear();
      }
    };
    current.onclose = e => ended(e.code);
  }
  dial();
  return {
    order(crew, job) {
      if (closed || ![0, 1].includes(crew) || !['haul', 'sugar'].includes(job)) return false;
      if (round != null) return send(JSON.stringify([round, crew, job]));
      if (token) return false; // await the resumed or replacement table's first frame
      openingOrders.set(crew, job);
      return true;
    },
    again(cloth = false) {
      const vote = cloth ? [round, 'again', 1] : [round, 'again'];
      return round != null && send(JSON.stringify(vote));
    },
    close() { closed = true; clearTimeout(retry); clearInterval(watchdog); socket?.close(); },
  };
}
