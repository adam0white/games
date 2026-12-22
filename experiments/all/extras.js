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
let sheet = null, opening = null, recorder = null;
// opts: { lang(), pickLang(code), motion: { on(), toggle() }, t }
// One sheet at a time: a second press while the first is still loading its parts gets the same sheet.
export function openSettings(opts) { return opening ??= build(opts).finally(() => { opening = null; }); }
async function build(opts) {
  sheet?.remove();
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
    if (off.siteHost()) appSettings(body, row, off, t, two(opts.lang()));
  } catch { /* no offline row */ }
  // The recording switch is the lab's own (kit/lab.js toggle): the same words and the same effect as in every game,
  // including deleting the stored player id when it is switched off. The root page itself records nothing.
  try {
    const { lab } = await part(import('/kit/lab.js'));
    const rec = el('div', 'set-row set-rec');
    (recorder ??= lab('small', { trace: false, lang: opts.lang })).toggle(rec); body.append(rec);
  } catch { /* no recording row */ }
  // About, Privacy and the feed: the rooms have no footer of their own.
  const foot = el('p', 'sheet-foot'), tr = two(opts.lang()) === 'tr';
  for (const [key, href] of [['about', '/about/'], ['privacy', '/about/' + (tr ? '#gizlilik' : '#privacy')], ['follow', '/feed.xml']]) { const a = el('a', '', t(key)); a.href = href; foot.append(a); }
  body.append(foot);
  d.append(head, body); document.body.append(d);
  d.addEventListener('close', () => { d.remove(); if (sheet === d) sheet = null; opts.closed?.(); });
  // A press on the dimmed page behind the sheet closes it.
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.showModal();
  return d;
}

// A late install offer can arrive while the sheet is open.
let redrawInstall;
globalThis.addEventListener?.('picnic-install', () => { if (sheet) redrawInstall?.(); });

function appSettings(body, row, off, t, lang) {
  const action = (text, run) => {
    const button = el('button', 'set-action', text); button.type = 'button';
    button.addEventListener('click', run); return button;
  };
  const link = (text, path) => {
    const a = el('a', '', text); a.href = path + (lang === 'tr' ? '?lang=tr' : ''); return a;
  };
  const install = el('div', 'set-app');
  body.append(install);
  redrawInstall = () => {
    install.replaceChildren();
    const kind = off.installKind();
    if (kind === 'prompt') install.append(action(t('install'), async () => {
      try { await off.promptInstall(); } catch { /* the browser withdrew the offer */ }
      redrawInstall();
    }));
    if (kind === 'ios') {
      const saves = link(t('saves'), '/you/'); saves.hash = 'local-saves';
      install.append(el('b', '', t('install')), el('p', '', t('ios')), el('p', '', t('carry')), saves);
    }
  };
  redrawInstall();
  if (!off.copiesAvailable()) return;
  const status = el('p'), games = el('div', 'set-copies'), details = el('details'), list = el('div');
  status.setAttribute('role', 'status');
  details.append(el('summary', '', t('choose')), list);
  let attempt = 0, retryChoice = null;
  const retry = action(t('retry'), () => retryChoice === null ? update() : change(retryChoice));
  const toggle = row(t('setOffline'), t('setOfflineNote'), off.allowed(), change);
  async function change(on) {
    ++attempt;
    check.disabled = true;
    retry.hidden = true;
    try {
      await off.setOffline(on);
      check.checked = on;
      retryChoice = null;
      return update();
    } catch {
      check.checked = !on;
      retryChoice = on;
      status.textContent = t(on ? 'unavailable' : 'cleanupFailed');
      retry.hidden = false;
      details.hidden = true; games.replaceChildren();
    } finally { check.disabled = false; }
  }
  const panel = el('div', 'set-app');
  panel.append(el('p', '', t('onlineOnly')), status, retry, games, details);
  body.append(toggle, panel);
  const check = toggle.querySelector('input');
  const title = game => game.name[lang] || game.name.en;
  async function update(href) {
    const current = ++attempt;
    retry.hidden = true;
    if (!off.allowed()) {
      status.textContent = off.cleanupFailed ? t('cleanupFailed') : '';
      if (off.cleanupFailed) { retryChoice = false; retry.hidden = false; }
      games.replaceChildren(); list.replaceChildren(); details.hidden = true; return;
    }
    for (const b of list.querySelectorAll('button')) b.disabled = true;
    status.textContent = t(href ? 'copying' : 'checking');
    try {
      const data = await off.copies(href);
      if (current !== attempt) return;
      const copied = data.games.filter(game => game.copied);
      const size = (data.bytes / 1e6).toLocaleString(lang, { maximumFractionDigits: 2 });
      status.textContent = t('stored', { size });
      games.replaceChildren(el('b', '', t('savedGames')));
      if (!copied.length) games.append(el('p', '', t('noCopies')));
      for (const game of copied) games.append(link(title(game), game.href));
      list.replaceChildren(); details.hidden = false;
      for (const game of data.games) {
        const line = el('div', 'set-game'), name = title(game);
        line.append(el('span', '', name));
        const label = t(game.complete ? 'refresh' : 'keep');
        const button = action(label, () => { button.textContent = t('copying'); return update(game.href); });
        button.setAttribute('aria-label', label + ' · ' + name);
        line.append(button);
        if (game.href === href && (!data.ok || !game.complete)) {
          const message = el('p', '', t(data.failure === 'space' ? 'noSpace' : 'copyFailed')); message.setAttribute('role', 'alert'); line.append(message);
        }
        list.append(line);
      }
    } catch {
      if (current !== attempt) return;
      status.textContent = t('unavailable'); retry.hidden = false;
      details.hidden = true; games.replaceChildren();
    }
  }
  update();
}
