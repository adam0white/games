import { lab } from '../kit/lab.js';
import { homePlay, homeResult, hubLink } from '../kit/home.js';
import { siteMark } from '../kit/mark.js';

// A Unity WebGL build (source outside this repo; see CONVOY.md). The files are gzip with Unity's own
// unpacking, so they need no content-encoding header from the server.
const canvas = document.getElementById('game'), card = document.getElementById('card'), status = document.getElementById('status');
const q = new URLSearchParams(location.search), box = document.getElementById('rec');
const hf = q.get('hf'), autoplay = q.get('autoplay') === '1';
const startUnity = () => createUnityInstance(canvas, {
  dataUrl: 'Build/webgl.data.unityweb',
  frameworkUrl: 'Build/webgl.framework.js.unityweb',
  codeUrl: 'Build/webgl.wasm.unityweb',
  companyName: 'Lab', productName: 'Exile', productVersion: '0.1',
  devicePixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
  showBanner: (msg, type) => { if (type === 'error') { card.style.display = 'grid'; status.textContent = msg; } }
}, p => { document.getElementById('fill').style.width = Math.round(p * 100) + '%'; })
  .then(() => { card.style.display = 'none'; canvas.focus(); window.exileEvent?.('loaded', JSON.stringify({ s: Math.round(performance.now() / 1000) })); })
  .catch(err => {
    status.textContent = 'Could not start: ' + err;
    const map = document.createElement('a');
    map.href = './?atlas=1'; map.textContent = 'Play Alder Valley on the map'; map.style.color = '#fff1be';
    status.append(document.createElement('br'), map);
    window.exileEvent?.('loadFailed', JSON.stringify({ msg: String(err).slice(0, 200) }));
  });
// ?hf=1: villagers decide with Human Framework, in a worker. The game posts requests through exileHFAsync.send
// and collects answers with exileHFAsync.poll, a frame or more later; it never waits on HF.
if (hf === '1' || hf === '2') {
  try {
    const worker = new Worker('hf/worker.mjs', { type: 'module' });
    const inbox = [];
    worker.onmessage = e => inbox.push(JSON.stringify(e.data));
    worker.onerror = e => inbox.push(JSON.stringify({ id: -1, op: 'error', out: JSON.stringify({ ok: false, error: String(e.message || e) }) }));
    window.exileHFAsync = { send: (id, op, arg) => worker.postMessage({ id, op, arg }), poll: () => inbox.shift() ?? '' };
  } catch (err) { console.warn('HF worker failed', err); }
}
addEventListener('pointerdown', () => canvas.focus());
// A phone must not zoom or scroll the page under the game's own touch controls.
for (const type of ['gesturestart', 'gesturechange', 'dblclick']) addEventListener(type, e => e.preventDefault(), { passive: false });
addEventListener('touchmove', e => e.preventDefault(), { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// Play records for the game lab (kit/lab.js). The game calls window.exileEvent(name, json) for a start, an end,
// a snapshot every 20 s and each choice; this page decides whether anything is kept. The notice and its switch
// sit in the corner while the game loads, on the title screen and after an ending; nothing is recorded before
// the notice is on the page. A bot run (autoplay=1) records nothing unless it says it is an agent's run.
// "More games" to the all-games page (kit/home.js) in the bottom-right corner, for a player who came straight here: while
// the game loads and on its title, until the first tap or key in the game, and again after an ending. Never during play.
const more = document.createElement('div'); let ready = false;
Object.assign(more.style, { position: 'fixed', right: '10px', bottom: '8px', zIndex: '6', padding: '0 6px', borderRadius: '8px', background: 'rgba(14, 20, 24, 0.72)' });
document.body.append(more); hubLink(more, { lang: () => 'en' });
if (!autoplay) siteMark(more, { lang: () => 'en', avoid: box });
const turn = document.getElementById('turn'); // a tap on the turn-sideways screen does not leave the title
const leaveTitle = e => { if (ready && !more.contains(e.target) && !turn.contains(e.target)) more.hidden = true; };
addEventListener('pointerdown', leaveTitle, true); addEventListener('keydown', leaveTitle, true);
if (autoplay) more.remove(); // a bot run has no title to leave
if (autoplay && q.get('labRunSource') !== 'agent') box.remove();
else {
  const rec = lab('exile', { version: hf === '1' ? '0.6-hf' : hf === '2' ? '0.6-hf2' : '0.6' });
  rec.notice(box); rec.toggle(box);
  let errors = 0;
  window.exileEvent = (name, json) => {
    let data = null; try { data = JSON.parse(json); } catch { data = { bad: String(json).slice(0, 200) }; }
    if (name === 'loaded') ready = true;
    if (name === 'start') {
      // A resumed or direct start can bypass the first title input.
      more.hidden = true;
      if (!autoplay) homePlay('exile');
      rec.start(data);
      box.style.display = 'none';
    } else if (name === 'end') { if (!autoplay) homeResult('exile', data.outcome); rec.end(data.outcome, data); box.style.display = ''; more.hidden = false; }
    else rec.event(name, data);
  };
  addEventListener('error', e => { if (errors++ < 3) rec.event('pageError', { msg: String(e.message).slice(0, 200) }); });
}

startUnity();
