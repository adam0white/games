// The move page (kit/move.js has the rules). src/worker.mjs serves one small HTML page that loads this script:
//   - on the old address at /move/ (the notice's button, and the step the new address calls back), and, while the
//     handoff is on (worker-settings.mjs handoffFrom), in place of every page;
//   - on the new address at /move/, where it receives.
// Steps, every one a top-level location.replace() so no history entry is left with data in it:
//   old page  -> NEW/move/#start&to=T            (nothing carried yet; skipped when nothing changed since the last move)
//   new page  -> OLD/move/#pull=N&i=0&to=T       (N: a fresh nonce, kept in the new address's sessionStorage)
//   old page  -> NEW/move/#nonce=N&i=0&n=K&d=D&c=PART&to=T   (one part; the new page asks for the next until K)
//   new page  -> OLD/move/#ack=N&d=D&to=T        (after importSite; the report shows first if a save was kept)
//   old page  -> NEW/move/#stopped&to=T          (the fourth arrival at one page in one tab within three minutes)
//   old page  -> NEW + T                         (the old address drops the lab records it handed over and notes
//                                                 what it sent, so a later visit carries only what changed)
import { alreadyMoved, DONE, QUEUE, encodeSite, collectSite, digest, groupOf, importSite, isEmpty, isNew, isOld, moveDigest, MOVE_PATH, NEW, OLD, PULL, resetKey, safeTarget, SENT, unpack } from './move.js';
import { downloadSave } from './save-export.js';
import { MAIN, slugOf } from '../experiments/catalog.js';
import { backupFile, moveBackupOptions, selectMoveBackup } from '../you/local-saves.js';

const tr = (() => { try { return (localStorage.getItem('kit:lang') ?? navigator.language ?? '').toLowerCase().startsWith('tr'); } catch { return false; } })();
const T = tr ? {
  moving: 'Kayıtların pocketpicnic.party adresine taşınıyor…',
  kept: list => `Burada zaten kaydı olan oyunlar korundu: ${list}.`,
  brought: n => `${n} oyunun kaydı taşındı.`,
  left: 'Bazı oyun kayıtları otomatik taşınamadı. Eski adreste kalıyorlar.',
  unsupported: list => `Şu oyunların kayıtları taşınamıyor ve eski adreste kalıyor: ${list}.`,
  other: 'adı bilinmeyen oyunlar',
  backup: 'Taşınamayan kayıtların yedeğini al',
  download: 'Kayıt dosyasını indir',
  restore: 'Kayıtlarını yüklemek için pocketpicnic.party/you/ sayfasında “Dosyadan geri yükle”yi seç.',
  backupFailed: 'Kayıt dosyası hazırlanamadı. Eski adresteki kayıtların silinmedi.',
  changed: 'Kayıt değişti. Yeniden bakıp seç.',
  refused: list => `Şu oyunların kayıtları güvenle değiştirilemedi. İki adresteki kopyalar da duruyor: ${list}.`,
  stopped: 'Taşıma tekrar tekrar başladı, bu yüzden durduruldu. Eski adresteki kayıtların silinmedi.',
  go: 'Devam et',
  failed: 'Kayıtlar taşınamadı. Eski adresteki kayıtların silinmedi.',
  pull: 'Eski adresteki kayıtlarımı getir',
  intro: 'Eski adreste oynadıysan kayıtlarını buraya getirebilirsin.',
  choose: 'Bu oyunlar için eski adresteki kaydı seçebilirsin.',
  pair: (name, here, old) => `${name}: burada ${here}, eski adreste ${old}.`,
  afterReset: (name, old) => `${name}: bu tarayıcıda sıfırlandı. Eski adreste ${old}.`,
  useOld: name => `${name}: eski adresteki kaydı kullan`,
  progress: p => (p.at ? `${{ night: 'gece', day: 'gün', level: 'seviye', turn: 'tur', round: 'tur', floor: 'kat', lesson: 'ders' }[p.at[0]]} ${p.at[1]}` : `${p.items} kayıt`),
} : {
  moving: 'Moving your saves to pocketpicnic.party…',
  kept: list => `Kept the saves already here for: ${list}.`,
  brought: n => `Brought saved data for ${n} ${n === 1 ? 'game' : 'games'}.`,
  left: 'Some game saves were too large to move automatically. They stay at the old address.',
  unsupported: list => `Saves for these games cannot move and stay at the old address: ${list}.`,
  other: 'unrecognized games',
  backup: 'Back up saves that could not move',
  download: 'Download save file',
  restore: 'To load your saves, choose “Restore from a file” at pocketpicnic.party/you/.',
  backupFailed: 'The save file could not be prepared. Your saves at the old address are still there.',
  changed: 'A save changed. Review it and choose again.',
  refused: list => `These saves could not be safely replaced. Both addresses keep their copies: ${list}.`,
  stopped: 'The move kept starting again, so it was stopped. Nothing at the old address was deleted.',
  go: 'Continue',
  failed: 'Your saves could not be moved. Nothing at the old address was deleted.',
  pull: 'Bring my saves from the old address',
  intro: 'If you played at the old address, you can bring your saves here.',
  choose: 'You can choose a save from the old address for these games.',
  pair: (name, here, old) => `${name}: ${here} here, ${old} at the old address.`,
  afterReset: (name, old) => `${name}: reset in this browser. The old address has ${old}.`,
  useOld: name => `${name}: use the old address's save`,
  progress: p => (p.at ? `${p.at[0]} ${p.at[1]}` : `${p.items} saved ${p.items === 1 ? 'item' : 'items'}`),
};
const status = document.getElementById('move-status') ?? document.body.appendChild(document.createElement('p'));
const say = text => { status.textContent = text; };
const hash = () => new URLSearchParams(location.hash.slice(1));
const go = url => location.replace(url);
const enc = encodeURIComponent;

// The old address's service workers (Glance, Murmur, Pass, Rope, Stairwell, Warren) are no use once the player moves:
// remove them here, so no cached page on the old address can answer instead of this one. Never on the new address.
async function dropServiceWorkers() {
  if (!navigator.serviceWorker?.getRegistrations) return;
  const all = await Promise.race([navigator.serviceWorker.getRegistrations(), new Promise(r => setTimeout(() => r([]), 1000))]);
  await Promise.race([Promise.allSettled(all.map(r => r.unregister())), new Promise(r => setTimeout(r, 1000))]);
}

// A round trip that comes back to the old address again and again would keep a player from ever landing (owner report
// 2026-12-15, bead lab-12q3; the cause was not found). Each arrival at an old page is a lap; LAPS of them for the same page in
// one tab within LAP_MS end on the new address's move page, which waits for a press. The steps of one move are not laps,
// and neither is /move/ itself, which only a press opens.
const LAPS = 4, LAP_MS = 180_000, LAP_KEY = 'kit:move:laps';
function tooManyLaps(path = location.pathname, now = Date.now()) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(LAP_KEY) ?? '[]');
    const laps = [...(Array.isArray(saved) ? saved : []).filter(lap => lap?.path === path && lap.at <= now && now - lap.at < LAP_MS), { path, at: now }];
    if (laps.length < LAPS) { sessionStorage.setItem(LAP_KEY, JSON.stringify(laps)); return false; }
    sessionStorage.removeItem(LAP_KEY); // Continue gets a fresh count
    return true;
  } catch { return false; } // no session storage: no count
}

async function onOld() {
  await dropServiceWorkers().catch(() => {});
  const h = hash();
  const pull = h.get('pull');
  if (pull !== null) {
    // The new address asks for part i. Answer only to NEW, whatever the request says.
    if (!/^[a-f0-9]{32}$/.test(pull)) return go(NEW + '/');
    const to = safeTarget(h.get('to')), i = Number(h.get('i'));
    say(T.moving);
    const payload = await collectSite(), stable = await moveDigest(payload), site = await encodeSite(payload);
    if (!Number.isInteger(i) || i < 0 || i >= Math.max(1, site.parts.length)) return go(NEW + to);
    const part = site.parts[i] ?? '';
    return go(`${NEW}${MOVE_PATH}#nonce=${pull}&i=${i}&n=${site.parts.length}&d=${site.digest}&s=${stable}&left=${enc(site.left.join(','))}&dbs=${enc(JSON.stringify(site.left))}&to=${enc(to)}&c=${part}`);
  }
  const ack = h.get('ack');
  if (ack !== null) {
    // The new address imported what this page sent (digest d). Its unsent lab records now live there: drop them here,
    // so they are sent once. If storage changed in between (play on this address during the move), they are kept
    // here too and may be sent from both addresses; the next visit carries what changed.
    const to = safeTarget(h.get('to'));
    try {
      if (/^[a-f0-9]{32}$/.test(ack)) {
        const snapshot = await collectSite(), stable = await moveDigest(snapshot);
        const wire = await encodeSite(snapshot);
        const matched = wire.digest === h.get('d');
        if (matched && localStorage.getItem(QUEUE) === (snapshot.localStorage[QUEUE] ?? null)) {
          localStorage.removeItem(QUEUE);
          delete snapshot.localStorage[QUEUE];
        }
        if (stable === h.get('s') || matched) localStorage.setItem(SENT, JSON.stringify({ at: new Date().toISOString(), d: await moveDigest(snapshot) }));
      }
    } catch (error) { console.error(error); }
    if (!h.has('backup')) return go(NEW + to);
  }
  if (h.has('backup')) return oldBackup(h.get('backup'), safeTarget(h.get('to')));
  // A page (or /move/#to=T from the notice): send the player on, carrying saves only if there is something new.
  const to = location.pathname === MOVE_PATH ? safeTarget(h.get('to') ?? '/') : safeTarget(location.pathname + location.search + location.hash);
  if (location.pathname !== MOVE_PATH && tooManyLaps()) return go(`${NEW}${MOVE_PATH}#stopped=1&to=${enc(to)}`);
  say(T.moving);
  const payload = await collectSite();
  if (isEmpty(payload) || await alreadyMoved(payload)) return go(NEW + to);
  return go(`${NEW}${MOVE_PATH}#start=1&to=${enc(to)}`);
}

const nonce = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const startPull = (to, replace = [], expected = {}) => {
  const n = nonce();
  sessionStorage.setItem(PULL, JSON.stringify({ nonce: n, to, parts: [], replace, expected }));
  go(`${OLD}${MOVE_PATH}#pull=${n}&i=0&to=${enc(to)}`);
};

async function onNew() {
  const h = hash();
  // The data leaves the address bar before anything else runs.
  if (location.hash) history.replaceState(null, '', MOVE_PATH);
  if (h.has('stopped')) { sessionStorage.removeItem(PULL); say(T.stopped); return land(NEW + safeTarget(h.get('to')), 0); }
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
    const text = state.parts.join('');
    const left = h.has('dbs') ? JSON.parse(h.get('dbs')) : (h.get('left') ?? '').split(',').filter(Boolean);
    let report = { brought: [], kept: [], site: 0, id: 'none', left };
    try {
      if (n > 0) {
        if (await digest(text) !== h.get('d')) throw new Error('move digest differs');
        report = await importSite(await unpack(text), localStorage, { replace: state.replace ?? [], expected: state.expected, left });
      }
      localStorage.setItem(DONE, JSON.stringify({ at: new Date().toISOString(), from: OLD, ...report }));
    } catch (error) { console.error(error); say(T.failed); return land(NEW + state.to, 2500); }
    const stable = /^[a-f0-9]{64}$/.test(h.get('s') ?? '') ? h.get('s') : '';
    const lines = [], onward = `${OLD}${MOVE_PATH}#ack=${state.nonce}&d=${h.get('d')}&s=${stable}&to=${enc(state.to)}`;
    if (report.brought.length) lines.push(T.brought(report.brought.length));
    const { backup, skipped } = moveBackupOptions(report.left);
    if (backup.length) lines.push(T.left);
    if (skipped.length) lines.push(await unsupportedSaves(skipped));
    const refused = [...new Set(report.refused ?? [])];
    if (refused.some(slug => report.choiceHashes[slug])) lines.push(T.changed);
    const unavailable = refused.filter(slug => !report.choiceHashes[slug]);
    if (unavailable.length) {
      const named = await names();
      lines.push(T.refused(unavailable.map(slug => named[slug] ?? slug).join(', ')));
    }
    if (!report.keptDetail?.length && !backup.length && !skipped.length && !refused.length) return go(onward);
    say(lines.join(' '));
    if (backup.length) backupOffer(backup, onward);
    // A save was kept here: the player may take the old one instead (no timer; the same choice stays on /move/).
    if (report.keptDetail?.length) await choices(report.keptDetail, report.choiceHashes, state.to);
    return land(onward, report.keptDetail?.length || backup.length ? 0 : 6000);
  }
  return manual();
}

function backupOffer(left, url = OLD + MOVE_PATH + '#to=%2Fmove%2F') {
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: T.backup });
  button.addEventListener('click', () => go(`${url}&backup=${enc(JSON.stringify(left))}`));
  document.body.append(button);
}

async function oldBackup(selection, to) {
  say('');
  try {
    const names = JSON.parse(selection);
    if (!Array.isArray(names) || !names.length || names.some(name => typeof name !== 'string')) throw new Error('Invalid backup selection');
    const options = moveBackupOptions(names), games = new Set(options.backup.map(groupOf));
    if (!games.size && !options.skipped.length) return go(NEW + to);
    const snapshot = await collectSite(localStorage, { filter: key => games.has(groupOf(key)) });
    const { ready, skipped } = selectMoveBackup(snapshot);
    if (options.backup.some(name => !Object.hasOwn(snapshot.indexedDB, name))) throw new Error('The backup selection changed');
    const lines = ready.size ? [T.left, T.restore] : [];
    if (options.skipped.length || skipped.length) lines.push(await unsupportedSaves([...options.skipped, ...skipped]));
    say(lines.join(' '));
    if (ready.size) {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: T.download });
      button.addEventListener('click', () => {
        try { downloadSave(backupFile(ready)); }
        catch (error) { console.error(error); say(T.backupFailed); }
      });
      document.body.append(button);
    }
  } catch (error) { console.error(error); say(T.backupFailed); }
  return land(NEW + to, 0);
}

// Shows a Continue button and goes on to `url` by itself after `wait` ms (0: only on a press).
function land(url, wait) {
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: T.go });
  button.addEventListener('click', () => go(url));
  document.body.append(button);
  if (wait) setTimeout(() => go(url), wait);
}

// The games' names, from the list the notes page uses; the slug when a game is not on it.
async function names() {
  try { return Object.fromEntries((await (await fetch('/kit/games.json', { credentials: 'omit' })).json()).games.map(g => [g.slug, g.name])); } catch { return {}; }
}
async function unsupportedSaves(slugs) {
  const titles = Object.fromEntries(MAIN.map(([path, title, , facts]) => [slugOf(path), (tr && facts?.trTitle) || title]));
  const named = { unity: tr ? 'Exile · İlk Unity sürümü' : 'Exile · Original Unity campaign', hearsay: 'Hearsay', goodhands: 'Good Hands', commonstead: 'Commonstead',
    neighbours: 'Neighbours', smallworks: 'Small Works', valley: 'Valley', warren: 'The Warren', ...await names(), ...titles };
  return T.unsupported([...new Set(slugs.map(slug => named[slug] ?? T.other))].join(', '));
}
// One line and one button per game whose save here was kept. A press pulls again and swaps that game's save.
async function choices(kept, hashes = {}, to = MOVE_PATH) {
  const named = await names(), list = document.createElement('div');
  list.className = 'move-choices';
  list.append(Object.assign(document.createElement('p'), { textContent: T.choose }));
  for (const { slug, here, old } of kept) {
    const name = named[slug] ?? slug;
    const afterReset = here.items === 0 && localStorage.getItem(resetKey(slug)) !== null;
    const line = afterReset ? T.afterReset(name, T.progress(old)) : T.pair(name, T.progress(here), T.progress(old));
    list.append(Object.assign(document.createElement('p'), { textContent: line }));
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: T.useOld(name) });
    button.dataset.slug = slug;
    button.addEventListener('click', () => {
      if (!hashes[slug]) { say(T.refused(name)); return; }
      say(T.moving); startPull(to, [slug], { [slug]: hashes[slug] });
    });
    list.append(button);
  }
  document.body.append(list);
}

// /move/ opened on the new address by hand: the one-tap fallback.
async function manual() {
  let done = null; try { done = JSON.parse(localStorage.getItem(DONE) ?? 'null'); } catch { /* none */ }
  const { backup, skipped } = moveBackupOptions(done?.left ?? []);
  const lines = [T.intro];
  if (backup.length) lines.push(T.left);
  if (skipped.length) lines.push(await unsupportedSaves(skipped));
  say(lines.join(' '));
  if (backup.length) backupOffer(backup);
  if (done?.keptDetail?.length) await choices(done.keptDetail, done.choiceHashes);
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
