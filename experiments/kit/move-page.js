// The move page (kit/move.js has the rules). src/worker.mjs serves one small HTML page that loads this script:
//   - on the old address at /move/ (the notice's button, and the step the new address calls back), and, while the
//     handoff is on (worker-settings.mjs handoffFrom), in place of every page;
//   - on the new address at /move/, where it receives.
// Steps, every one a top-level location.replace() so no history entry is left with data in it:
//   old page  -> NEW/move/#start&to=T            (nothing carried yet; skipped when nothing changed since the last move)
//   new page  -> OLD/move/#pull=N&i=0&to=T       (N: a fresh nonce, kept in the new address's sessionStorage)
//   old page  -> NEW/move/#nonce=N&i=0&n=K&d=D&c=PART&to=T   (one part; the new page asks for the next until K)
//   new page  -> OLD/move/#ack=N&d=D&to=T        (after importSite; the report shows first if a save was kept)
//   old page  -> NEW + T                         (the old address drops the lab records it handed over and notes
//                                                 what it sent, so a later visit carries only what changed)
import { DONE, QUEUE, encodeSite, collectSite, digest, importSite, isEmpty, isNew, isOld, MOVE_PATH, NEW, OLD, PULL, safeTarget, SENT, unpack } from './move.js';

const tr = (() => { try { return (localStorage.getItem('kit:lang') ?? navigator.language ?? '').toLowerCase().startsWith('tr'); } catch { return false; } })();
const T = tr ? {
  moving: 'Kayıtların pocketpicnic.party adresine taşınıyor…',
  kept: list => `Burada zaten kaydı olan oyunlar korundu: ${list}.`,
  brought: n => `${n} oyunun kaydı taşındı.`,
  left: 'Bazı büyük kayıtlar otomatik taşınamadı; eski adreste kalıyorlar.',
  go: 'Devam et',
  failed: 'Kayıtlar taşınamadı. Eski adresteki kayıtların silinmedi.',
  pull: 'Eski adresteki kayıtlarımı getir',
  intro: 'Daha önce play.adamwhite.work adresinde oynadıysan kayıtlarını buraya getirebilirsin.',
} : {
  moving: 'Moving your saves to pocketpicnic.party…',
  kept: list => `Kept the saves already here for: ${list}.`,
  brought: n => `Brought saves for ${n} ${n === 1 ? 'game' : 'games'}.`,
  left: 'Some large saves could not move on their own; they stay at the old address.',
  go: 'Continue',
  failed: 'Your saves could not be moved. Nothing at the old address was deleted.',
  pull: 'Bring my saves from the old address',
  intro: 'If you played at play.adamwhite.work before, you can bring your saves here.',
};
const status = document.getElementById('move-status') ?? document.body.appendChild(document.createElement('p'));
const say = text => { status.textContent = text; };
const hash = () => new URLSearchParams(location.hash.slice(1));
const go = url => location.replace(url);
const enc = encodeURIComponent;

async function onOld() {
  const h = hash();
  const pull = h.get('pull');
  if (pull !== null) {
    // The new address asks for part i. Answer only to NEW, whatever the request says.
    if (!/^[a-f0-9]{32}$/.test(pull)) return go(NEW + '/');
    const to = safeTarget(h.get('to')), i = Number(h.get('i'));
    say(T.moving);
    const site = await encodeSite(await collectSite());
    if (!Number.isInteger(i) || i < 0 || i >= Math.max(1, site.parts.length)) return go(NEW + to);
    const part = site.parts[i] ?? '';
    return go(`${NEW}${MOVE_PATH}#nonce=${pull}&i=${i}&n=${site.parts.length}&d=${site.digest}&left=${enc(site.left.join(','))}&to=${enc(to)}&c=${part}`);
  }
  const ack = h.get('ack');
  if (ack !== null) {
    // The new address imported what this page sent (digest d). Its unsent lab records now live there: drop them here,
    // so they are sent once. If storage changed in between (play on this address during the move), they are kept
    // here too and may be sent from both addresses; the next visit carries what changed.
    const to = safeTarget(h.get('to'));
    try {
      if (/^[a-f0-9]{32}$/.test(ack) && (await encodeSite(await collectSite())).digest === h.get('d')) {
        localStorage.removeItem(QUEUE);
        const now = await encodeSite(await collectSite());
        localStorage.setItem(SENT, JSON.stringify({ at: new Date().toISOString(), d: now.digest }));
      }
    } catch (error) { console.error(error); }
    return go(NEW + to);
  }
  // A page (or /move/#to=T from the notice): send the player on, carrying saves only if there is something new.
  const to = location.pathname === MOVE_PATH ? safeTarget(h.get('to') ?? '/') : safeTarget(location.pathname + location.search + location.hash);
  say(T.moving);
  let site = null;
  try { const payload = await collectSite(); if (!isEmpty(payload)) site = await encodeSite(payload); } catch (error) { console.error(error); }
  let sent = null; try { sent = JSON.parse(localStorage.getItem(SENT) ?? 'null'); } catch { /* none */ }
  if (!site || sent?.d === site.digest) return go(NEW + to);
  return go(`${NEW}${MOVE_PATH}#start=1&to=${enc(to)}`);
}

const nonce = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const startPull = to => {
  const n = nonce();
  sessionStorage.setItem(PULL, JSON.stringify({ nonce: n, to, parts: [] }));
  go(`${OLD}${MOVE_PATH}#pull=${n}&i=0&to=${enc(to)}`);
};

async function onNew() {
  const h = hash();
  // The data leaves the address bar before anything else runs.
  if (location.hash) history.replaceState(null, '', MOVE_PATH);
  if (h.has('start')) { say(T.moving); return startPull(safeTarget(h.get('to'))); }
  if (h.has('nonce')) {
    let state = null; try { state = JSON.parse(sessionStorage.getItem(PULL) ?? 'null'); } catch { /* none */ }
    // Only an answer to this page's own request counts.
    if (!state || h.get('nonce') !== state.nonce) { sessionStorage.removeItem(PULL); return manual(); }
    const i = Number(h.get('i')), n = Number(h.get('n')), part = h.get('c') ?? '';
    if (i !== state.parts.length || !Number.isInteger(n) || n < 0 || n > 64 || !/^[A-Za-z0-9_-]*$/.test(part)) { sessionStorage.removeItem(PULL); say(T.failed); return land(NEW + state.to, 1500); }
    state.parts.push(part);
    if (state.parts.length < n) { sessionStorage.setItem(PULL, JSON.stringify(state)); say(T.moving); return go(`${OLD}${MOVE_PATH}#pull=${state.nonce}&i=${state.parts.length}&to=${enc(state.to)}`); }
    sessionStorage.removeItem(PULL);
    say(T.moving);
    const text = state.parts.join(''), left = (h.get('left') ?? '').split(',').filter(Boolean);
    let report = { brought: [], kept: [], site: 0, id: 'none', left };
    try {
      if (n > 0) {
        if (await digest(text) !== h.get('d')) throw new Error('move digest differs');
        report = { ...(await importSite(await unpack(text))), left };
      }
      localStorage.setItem(DONE, JSON.stringify({ at: new Date().toISOString(), from: OLD, ...report }));
    } catch (error) { console.error(error); say(T.failed); return land(NEW + state.to, 2500); }
    const lines = [], onward = `${OLD}${MOVE_PATH}#ack=${state.nonce}&d=${h.get('d')}&to=${enc(state.to)}`;
    if (report.brought.length) lines.push(T.brought(report.brought.length));
    if (report.kept.length) lines.push(T.kept(report.kept.join(', ')));
    if (report.left.length) lines.push(T.left);
    if (!report.kept.length && !report.left.length) return go(onward);
    say(lines.join(' '));
    return land(onward, 6000);
  }
  return manual();
}

// Shows a Continue button and goes on to `url` by itself after `wait` ms.
function land(url, wait) {
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: T.go });
  button.addEventListener('click', () => go(url));
  status.after(button);
  setTimeout(() => go(url), wait);
}

// /move/ opened on the new address by hand: the one-tap fallback.
function manual() {
  say(T.intro);
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: T.pull });
  button.addEventListener('click', () => startPull('/'));
  status.after(button);
}

// Any failure still lands the player on the page they asked for, with their query, carrying nothing.
const fallback = () => {
  const h = hash();
  if (h.has('to')) return safeTarget(h.get('to'));
  try { const state = JSON.parse(sessionStorage.getItem(PULL) ?? 'null'); if (state?.to) return safeTarget(state.to); } catch { /* none */ }
  return location.pathname === MOVE_PATH ? '/' : safeTarget(location.pathname + location.search + location.hash);
};
if (isOld(location.origin)) { const to = fallback(); onOld().catch(error => { console.error(error); go(NEW + to); }); }
else if (isNew(location.origin)) { const to = fallback(); onNew().catch(error => { console.error(error); say(T.failed); land(NEW + to, 2500); }); }
