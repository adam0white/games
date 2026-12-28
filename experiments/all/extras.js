// The Settings sheet every room opens (all/rooms.js), loaded on the press: language, the moving previews, music, the Pocket
// page's sounds, copies for play without a connection, and the recording switch. It sends nothing; its switches write the
// same keys the pages' own switches do.
import { read, write } from '../kit/save.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const two = lang => (String(lang || '').slice(0, 2) === 'tr' ? 'tr' : 'en');

// ---------- Settings ----------
// A part the sheet can do without: one that has not come in two seconds is left out, so a stalled file never keeps Settings shut.
const part = load => Promise.race([load, new Promise((_, no) => setTimeout(() => no(new Error('late')), 2000))]);
const SOUND = 'hub:small:sound'; // the small games home's own switch (small/main.js): '0' is off
let sheet = null, opening = null, recorder = null, redrawInstall = null;
globalThis.addEventListener?.('picnic-install', () => redrawInstall?.());
// opts: { lang(), pickLang(code), motion: { on(), toggle() }, t }
// One sheet at a time: a second press while the first is still loading its parts gets the same sheet.
export function openSettings(opts) { return opening ??= build(opts).finally(() => { opening = null; }); }
async function build(opts) {
  sheet?.remove();
  redrawInstall = null;
  const { t } = opts, d = sheet = el('dialog', 'sheet'); d.id = 'settings'; d.setAttribute('aria-labelledby', 'settingsTitle');
  const head = el('div', 'sheet-head'), h = el('h2', '', t('settings')); h.id = 'settingsTitle';
  const x = el('button', 'sheet-x', t('close')); x.type = 'button'; x.addEventListener('click', () => d.close());
  head.append(h, x);
  // A switch row: the words, a line under them, and a checkbox drawn as a switch.
  const row = (label, note, on, change) => {
    const l = el('label', 'set-row'), words = el('span', 'set-words'), i = el('input'); i.type = 'checkbox'; i.setAttribute('role', 'switch'); i.checked = !!on;
    words.append(el('b', '', label)); if (note) words.append(el('small', '', note));
    i.addEventListener('change', () => change(i.checked, i)); l.append(words, i); return l;
  };
  const langs = el('div', 'set-row set-langs'); langs.setAttribute('role', 'group'); langs.setAttribute('aria-label', t('setLang'));
  langs.append(el('b', '', t('setLang')));
  for (const [code, name] of [['en', 'English'], ['tr', 'Türkçe']]) {
    const b = el('button', '', name); b.type = 'button'; b.lang = code; b.dataset.lang = code; b.setAttribute('aria-pressed', String(two(opts.lang()) === code));
    // The sheet is drawn again in the new language, with the focus on the language just picked.
    b.addEventListener('click', async () => { if (two(opts.lang()) === code) return; opts.pickLang(code); const next = await build(opts); next.querySelector(`[data-lang="${code}"]`)?.focus(); });
    langs.append(b);
  }
  // "Request another language…" (all/top.js): the globe has it too, but a phone shows no globe.
  if (opts.ask) { const b = el('button', 'set-ask', opts.askWord()); b.type = 'button'; b.addEventListener('click', () => { d.close(); opts.ask(document.getElementById('gear') ?? undefined); }); langs.append(b); }
  const body = el('div', 'sheet-body');
  body.append(langs, row(t('setMotion'), t('setMotionNote'), opts.motion.on(), () => opts.motion.toggle()));
  try {
    const { musicOn, setMusic } = await part(import('/kit/audio.js'));
    body.append(row(t('setMusic'), t('setMusicNote'), musicOn(), on => setMusic(on)));
  } catch { /* no music row */ }
  body.append(row(t('setSound'), t('setSoundNote'), read(SOUND) !== '0', on => write(SOUND, on ? '1' : '0')));
  try {
    const off = await part(import('/kit/offline.js'));
    if (off.siteHost()) {
      // Keep the existing switch eligibility. Safari and Firefox stay opt-in (lab-wxtv).
      const showOffline = off.byDefault() || off.allowed();
      if (off.installEntry) {
        const lang = two(opts.lang());
        installSettings(body, off, t, lang);
        if (showOffline) offlineSettings(body, row, off, t, lang);
      } else if (showOffline) {
        // A room left open across a deploy can still have the earlier offline.js.
        body.append(row(t('setOffline'), t('setOfflineNote'), off.allowed(), on => off.setOffline(on)));
      }
    }
  } catch { /* no offline row */ }
  // The recording switch is the lab's own (kit/lab.js toggle): the same words and the same effect as in every game,
  // including deleting the stored player id when it is switched off. The root page itself records nothing.
  try {
    const { lab } = await part(import('/kit/lab.js'));
    const rec = el('div', 'set-row set-rec');
    (recorder ??= lab('small', { trace: false, lang: opts.lang })).toggle(rec); body.append(rec);
  } catch { /* no recording row */ }
  // Public Notes and site links. The private feedback threads have a separate address.
  const foot = el('p', 'sheet-foot'), tr = two(opts.lang()) === 'tr';
  if (opts.notes) { const a = el('a', '', t('notes')); a.href = opts.notes(); a.dataset.interest = 'settings-notes'; foot.append(a); }
  for (const [key, href] of [['about', '/about/'], ['privacy', '/about/' + (tr ? '#gizlilik' : '#privacy')], ['follow', '/feed.xml']]) { const a = el('a', '', t(key)); a.href = href; foot.append(a); }
  body.append(foot);
  d.append(head, body); document.body.append(d);
  d.addEventListener('close', () => { d.remove(); if (sheet === d) { sheet = null; redrawInstall = null; } opts.closed?.(); });
  // A press on the dimmed page behind the sheet closes it.
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.showModal();
  return d;
}

function installSettings(body, off, t, lang) {
  const entry = el('div', 'set-install');
  body.append(entry);
  redrawInstall = () => {
    entry.replaceChildren();
    const kind = off.installEntry();
    if (kind === 'prompt') {
      const button = el('button', 'set-ask', t('install'));
      button.type = 'button';
      button.addEventListener('click', () => off.promptInstall().catch(() => {}));
      entry.append(button);
    } else if (kind === 'ios') {
      const saves = el('a', '', t('saves'));
      saves.href = '/you/' + (lang === 'tr' ? '?lang=tr' : '') + '#local-saves';
      entry.append(el('b', '', t('install')), el('p', '', t('ios')), el('p', '', t('carry')), saves);
    }
  };
  redrawInstall();
}

// Load the catalogues separately so a missing file offline never prevents opening Settings.
async function copyNames(off, lang) {
  // open() creates an empty cache if absent. Looking at Settings should leave storage alone.
  if (!await caches.has(off.OFFLINE_CACHE) || !off.allowed()) return [];
  const cache = await caches.open(off.OFFLINE_CACHE);
  const [keys, { MAIN, slugOf }, { SMALL }, { gameName }] = await Promise.all([
    cache.keys(), import('../experiments/catalog.js'), import('../small/catalog.js'), import('../today/names.js'),
  ]);
  const games = [...MAIN.map(([href]) => ({ href, slug: slugOf(href) })), ...SMALL];
  return off.copiedGames(keys, location.origin, games).map(game => gameName(game.slug, lang));
}

function offlineSettings(body, row, off, t, lang) {
  const panel = el('div', 'set-offline'), details = el('div');
  const toggle = row(t('setOffline'), t('setOfflineNote'), off.allowed(), async on => {
    details.replaceChildren();
    const done = off.setOffline(on);
    // Wait for removal before measuring. Enabling can wait indefinitely for a ready worker.
    if (!on) await done;
    draw();
  });
  panel.append(el('p', '', t('onlineOnly')), details);
  body.append(toggle, panel);
  async function showUsage(size) {
    try {
      const usage = (await navigator.storage?.estimate?.())?.usage;
      if (Number.isFinite(usage)) size.textContent = t('stored', { size: (usage / 1e6).toLocaleString(lang, { maximumFractionDigits: 2 }) });
    } catch { /* The list also works without a storage estimate. */ }
  }
  function draw() {
    // Fresh nodes on each change keep late results from replacing the current list.
    const size = el('p'), copies = el('div');
    copies.setAttribute('role', 'status');
    details.replaceChildren(size, copies);
    showUsage(size);
    if (!off.allowed()) return;
    copies.textContent = t('checking');
    copyNames(off, lang).then(names => {
      if (!names.length) { copies.textContent = t('noCopies'); return; }
      const list = el('ul');
      for (const name of names) list.append(el('li', '', name));
      copies.replaceChildren(el('b', '', t('copiedPages')), list);
    }).catch(() => { copies.textContent = t('copiesUnavailable'); });
  }
  draw();
}
