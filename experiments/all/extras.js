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
    // Offered where copies are on by default, or where this browser already chose them: the sheet is not a new way in for
    // the browsers that stay opt-in (kit/offline.js byDefault, bead lab-wxtv).
    if (off.siteHost() && (off.byDefault() || off.allowed())) body.append(row(t('setOffline'), t('setOfflineNote'), off.allowed(), on => off.setOffline(on)));
  } catch { /* no offline row */ }
  // The recording switch is the lab's own (kit/lab.js toggle): the same words and the same effect as in every game,
  // including deleting the stored player id when it is switched off. The root page itself records nothing.
  try {
    const { lab } = await part(import('/kit/lab.js'));
    const rec = el('div', 'set-row set-rec'), link = el('a', '', t('privacy')); link.href = '/about/' + (two(opts.lang()) === 'tr' ? '#gizlilik' : '#privacy');
    (recorder ??= lab('small', { trace: false, lang: opts.lang })).toggle(rec); rec.append(link); body.append(rec);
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
