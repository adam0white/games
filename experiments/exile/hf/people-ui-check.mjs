import { CAST } from '../frontier/story/people.js';
import { PLACES } from '../frontier/valley.js';
import { clockText, HZ } from '../frontier/mechanics.js';

const morning = TRIAL_CREW ? 'One crown' : 'Eight lives';
const worker = new Worker('/people/session.js', { type: 'module' });
const el = key => document.getElementById(key);
const at = (w, tick) => clockText({ dayLength: w.dayLength, dayTime: tick % w.dayLength });
const kb = bytes => Math.round(bytes / 1000).toLocaleString('en') + ' kB';
const cost = ms => ms >= 1000 ? (ms / 1000).toFixed(2) + ' s' : Math.round(ms) + ' ms';
const stats = { tick: 0, waiting: 0, slowest: 0, samples: 0 };
let api, home, clock, dialog, busy, last, waiting, pending, stop = false;
let opening = true, held = false, stepping = false, previous;
let queued = 0, latest;

function fail(reason) {
  stop = true;
  worker.terminate();
  dialog?.close();
  busy.hidden = true;
  home.hidden = false;
  home.innerHTML = `<article><small>Exile · Local trial</small><h1>Valley paused</h1>
    <p role="alert"></p><button class="mainBtn" type="button">Reload the trial</button></article>`;
  home.querySelector('p').textContent = reason;
  home.querySelector('button').onclick = () => location.reload();
}
function landed(data) {
  if (!data.world) return;
  last = data;
  const { cost: { op, simulatedMs }, world: w } = data;
  if (op === 'tick') {
    stats.samples++;
    stats.tick += simulatedMs;
    stats.slowest = Math.max(stats.slowest, simulatedMs);
  }
  if (op === 'wait') stats.waiting = simulatedMs;
  api.show(w);
  const post = w.postTraffic.ivo;
  const tailor = data.roads.find(r => r.id === 'carrier-tailor');
  const line = TRIAL_CREW ? tailor.name + ' · ' + tailor.label :
    'Ivo · ' + (w.residents.ivo.contribution ? w.residents.ivo.contribution + ' trout landed' :
      post.report.includes('empty') || post.report.includes('gone') ? 'No timber' : post.label);
  if (line !== previous) {
    clock.querySelector('strong').textContent = line;
    previous = line;
  }
  clock.dataset.tick = w.tick;
  clock.dataset.saved = data.info.tick;
  clock.hidden = false;
}

worker.onmessage = ({ data }) => {
  if (data.progress) {
    busy.querySelector('progress').value = data.progress - last.world.tick;
    return;
  }
  if (!pending) return;
  const { resolve, reject } = pending;
  pending = null;
  if (data.error) return reject(Error(data.error));
  try {
    landed(data);
    resolve(data);
  } catch (e) { console.error(e.stack);reject(e); }
};
worker.onerror = () => {
  const reason = 'The simulation worker stopped. Reload the last local checkpoint.';
  if (pending) pending.reject(Error(reason));
  else fail(reason);
};

function send(request) {
  if (pending) throw Error('Only one request may be in flight.');
  waiting = new Promise((resolve, reject) => {
    pending = { resolve, reject };
    worker.postMessage(request);
  });
  return waiting;
}

// A delayed reply can hold at most five ticks of steering. Never let an
// old key press delay a command, a checkpoint or a return to the title.
function move(ticks, input) {
  if (held || opening || stepping || stop) return;
  queued = Math.min(5, queued + ticks);
  latest = input;
  if (pending) return;
  const request = { op: 'tick', ticks: queued, input: latest };
  queued = 0;
  send(request).catch(e => fail(e.message));
}
async function run(request, label) {
  if (stepping || stop) return;
  stepping = true;
  queued = 0;
  if (label) {
    (dialog.open ? dialog : document.body).append(busy);
    busy.hidden = false;
    busy.querySelector('span').textContent = label;
    const bar = busy.querySelector('progress');
    if (last && ['wait', 'act'].includes(request.op)) {
      bar.max = request.ticks || last.world.dayLength - last.world.dayTime;
      bar.value = 0;
    } else bar.removeAttribute('value');
  }
  try {
    if (waiting) await waiting;
    return await send(request);
  } catch (e) {
    fail(e.message);
  } finally {
    busy.hidden = true;
    document.body.append(busy);
    stepping = false;
  }
}

function title(info) {
  home.innerHTML = `<article>
    <header><img src="/exile/frontier/mark.svg" width="44" height="44" alt=""><small>Exile · Local trial</small></header>
    <h1>${morning}</h1>
    ${TRIAL_CREW ?
      '<p>Dov, the tailor at Reed Marsh, has one crown. A bundle of yarrow could pay for a meal.</p><p>Change how rested he feels. Everything else starts the same.</p>' :
      '<p>Greywood has one spare timber. Ivo is on his way from Bell Ferry. He needs it for his nets.</p><p>What happens to the catch if you get there first?</p>'}
    <div class="postChoices">
      ${info ? `<button id="post-resume" class="mainBtn">Resume day ${info.day} · ${at({ dayLength: 6000 }, info.tick)}${info.backup ? ' · backup' : ''}</button>` : ''}
      <button id="post-leave" class="${info ? '' : 'mainBtn'}">${TRIAL_CREW ? 'Start rested' : 'Leave it for Ivo'}</button>
      <button id="post-buy">${TRIAL_CREW ? 'Start tired' : 'Buy the timber <b>6 crowns</b>'}</button>
    </div>
    <footer>${info ? 'Starting again replaces the current trial. ' : ''}One local save with a backup. No account or recording.</footer>
  </article>`;
  home.onclick = async e => {
    const id = e.target.closest('button')?.id;
    if (!id || stepping) return;
    const branch = TRIAL_CREW ? (id === 'post-buy' ? 'tired' : 'rested') : (id === 'post-buy' ? 'buy' : 'leave');
    const request = id === 'post-resume' ? { op: 'resume' } : { op: 'new', branch };
    home.inert = true;
    const data = await run(request, 'Opening the valley');
    home.inert = false;
    if (!data) return;
    home.hidden = true;
    opening = false;
    el('scene').focus({ preventScroll: true });
    api.notify(TRIAL_CREW ? 'Open One crown to follow Dov or wait for the market.' :
      'Open Eight lives to follow Ivo or wait for the catch.', 4500);
  };
}

function sheet(message = '') {
  const { world: w, counts, info, recent, branch } = last;
  const expand = dialog.querySelector('details')?.open;
  const times = TRIAL_CREW ? [6960, 7001, 7250, 8300] : [6250, 6502, 7700];
  const target = times.find(t => t > w.tick) ?? w.tick + 250;
  const choice = TRIAL_CREW ? (branch === 'tired' ? 'Dov started tired' : 'Dov started rested') :
    (branch === 'buy' ? 'You bought the timber' : 'You left the timber');
  const heading = w.day === 2 ? choice : 'Alder Valley · ' + clockText(w);
  const tailor = w.carriers.find(c => c.trade === 'tailor');
  const traders = TRIAL_CREW ? last.roads.slice().sort((a, b) =>
    Number(b.id === 'carrier-tailor') - Number(a.id === 'carrier-tailor')).map(r =>
    `<li><span>${r.name}<small>${r.role} · ${PLACES[r.site].name}</small></span><span>${r.label}</span></li>`).join('') : '';
  const rows = CAST.map(c => {
    const post = w.postTraffic[c.id], site = post.point ? post.point.site : c.site;
    return `<li><span>${c.name}<small>${site ? PLACES[site].name : 'On the road'}</small></span>
      <span>${post.label}${post.sign ? ' · ' + post.sign : ''}</span></li>`;
  }).join('');
  const reports = recent.slice(0, 4).map(q =>
    `<li><time>D${q.day} · ${at(w, q.dayTime)}</time><span>${q.line}</span></li>`).join('');
  const elapsed = stats.samples ? (stats.tick / stats.samples).toFixed(1) + ' ms per update' : 'No travel yet';
  dialog.innerHTML = `<header><small>Day ${w.day} · ${clockText(w)} · Paused</small>
      <button id="post-back" autofocus>Resume</button></header>
    <h2 id="post-heading">${heading}</h2>
    <p id="post-message"></p>
    <div class="postActions">
      <button id="post-wait" class="mainBtn" data-target="${target}">Wait until ${at(w, target)}</button>
      <button id="post-rest">Rest until dawn</button>
    </div>
    <section aria-label="Stall changes"><ol>${reports}</ol></section>
    ${TRIAL_CREW ? `<section aria-label="Six travelling workshops"><ul>${traders}</ul></section>` : ''}
    <section aria-label="Eight residents"><ul>${rows}</ul></section>
    <details ${expand ? 'open' : ''}><summary>Simulation · ${kb(info.compressed)} saved</summary>
      <p>${counts.decisions} decisions · ${counts.steps} HF steps · ${cost(counts.steppedMs)} total</p>
      <p>${elapsed} · ${cost(stats.slowest)} peak</p>
      <p>${stats.waiting ? 'Wait ' + cost(stats.waiting) + ' · ' : ''}${stats.sleep ? 'Sleep ' + cost(stats.sleep) : ''}</p>
      <p>Checkpoint ${kb(info.raw)} · compressed ${kb(info.compressed)} · previous ${kb(info.previous)}</p>
      <p>${TRIAL_CREW ? 'Fourteen HF 5.1 residents, including six travelling workshops.' :
        'Eight HF 5.1 residents. Six workshops use the ordinary trade planner.'} This trial stays on this browser.</p>
    </details>
    <div class="postActions"><button id="post-save">Save now</button><button id="post-quit">Save &amp; quit</button></div>`;
  const helper = el('post-message');
  const purse = 'Dov · ' + tailor.coin + (tailor.coin === 1 ? ' crown' : ' crowns') + ' · ' + PLACES[tailor.site].name;
  helper.textContent = message || (TRIAL_CREW ? purse : w.day === 2 ? 'Bell Ferry · ' + w.market.crossing.wood + ' timber · ' +
    w.residents.ivo.contribution + ' trout landed today' : 'Waiting keeps you here. Sleep requires shelter.');
  dialog.inert = false;
}

async function openSheet() {
  if (opening || stepping || held || stop || document.body.classList.contains('reading')) return;
  held = true;queued = 0;api.silence();
  if (waiting) await waiting.catch(() => {});
  if (stop) return;
  sheet();
  dialog.showModal();
  dialog.scrollTop = 0;
}

async function act(action) {
  const sleep = action.kind === 'rest';
  const data = await run({ op: 'act', action }, sleep ? 'Until dawn' : '');
  if (sleep && data?.answer.ok) stats.sleep = data.cost.simulatedMs;
  return data?.answer ?? { ok: false, message: 'Wait for the current action.' };
}
async function save(show) {
  if (opening || stop || stepping) return;
  const data = await run({ op: 'save' });
  if (show && data) api.notify('Saved in this browser.');
  return data;
}
async function quit() {
  if (await save(false)) {
    stop = true;
    location.reload();
  }
}

function connect(host) {
  api = host;
  document.body.insertAdjacentHTML('beforeend', `
    <div id="post-home"></div>
    <button id="post-clock" hidden aria-haspopup="dialog"><small>${morning}</small><strong></strong></button>
    <dialog id="post-sheet" aria-labelledby="post-heading"></dialog>
    <div id="post-busy" role="status" hidden><span></span><progress></progress></div>`);
  home = el('post-home');clock = el('post-clock');dialog = el('post-sheet');busy = el('post-busy');
  clock.onclick = openSheet;
  dialog.onclose = () => { held = false;el('scene').focus({ preventScroll: true }); };
  dialog.oncancel = e => { if (stepping) e.preventDefault(); };
  dialog.onclick = async e => {
    const button = e.target.closest('button');
    if (!button || stepping) return;
    if (button.id === 'post-back') return dialog.close();
    if (button.id === 'post-quit') return quit();
    dialog.inert = true;
    if (button.id === 'post-wait') {
      const ticks = Number(button.dataset.target) - last.world.tick;
      if (await run({ op: 'wait', ticks }, 'Time passes')) sheet();
    } else if (button.id === 'post-rest') {
      const answer = await act({ kind: 'rest' });
      if (!stop) sheet(answer.message);
    } else if (button.id === 'post-save' && await save(false)) sheet('Saved in this browser.');
  };
  run({ op: 'inspect' }, 'Reading the local checkpoint').then(data => { if (data) title(data.info); });
}
// Use the trial Worker's last accepted position. Opening a panel drops
// unsent movement and waits for any in-flight tick before drawing it.
let elapsed = 0;
const solo = {
  act, save, close() { worker.terminate(); },
  local(_w, p) { return p; },
  clearMotion() { elapsed = 0; queued = 0; latest = undefined; },
  afterUpdate(draw) {
    if (pending) waiting.then(draw, () => {}); // The sender reports errors.
    else draw();
  },
  ask(op, { n, controls }) {
    if (op !== 'advance') throw Error('Unsupported trial request: ' + op);
    return run({ op: 'tick', ticks: n, input: controls });
  },
  step(packet, dt) {
    elapsed += dt;
    const ticks = Math.floor(elapsed * HZ);
    if (ticks) {
      move(Math.min(5, ticks), packet);
      elapsed -= ticks / HZ;
    }
  },
};
export const trial = { connect, solo, quit, get hold() { return opening || held || stop || stepping; } };
