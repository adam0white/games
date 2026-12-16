// The root page's later parts, loaded after the first paint (hub.js) so the Trailer's picture comes first:
//   Your shelf        every game this browser has played, with its progress (small/marks.js reads each game's own save).
//   Have 2 minutes?   a pick from the small games that take two minutes or less and play alone, untried ones first.
//   Settings          one sheet for the choices that were spread over the site: language, the moving previews, music,
//                     the small games home's sounds, copies for play without a connection, and the recording switch.
// Nothing here writes a save or sends anything; the sheet's switches write the same keys the pages' own switches do.
import { SMALL, playersOf } from '../small/catalog.js';
import { WORDS as SMALL_WORDS } from '../small/words.js';
import { mark, batch } from '../small/marks.js';
import { artFrame, fillArt } from '../today/art.js';
import { read, write } from '../kit/save.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const two = lang => (String(lang || '').slice(0, 2) === 'tr' ? 'tr' : 'en');
const small = (lang, key, vars = {}) => String(SMALL_WORDS[two(lang)][key] ?? SMALL_WORDS.en[key] ?? '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const smallName = (g, lang) => (two(lang) === 'tr' && g.name?.tr) || g.name?.en || g.slug;

// ---------- Your shelf ----------
// played: [{ slug }] most recent first (played.js playedGames, uncapped). main: the root page's game objects.
// Each tile: the game's picture, its name and what its save says: "8 / 20" with a bar, Finished, Done today or Played.
export function drawShelf({ box, list, line, played, main, total, lang, langQuery, nameOf, t }) {
  list.replaceChildren();
  batch(() => {
    for (const { slug } of played) {
      const m = main.find(g => g.slug === slug), s = m ? null : SMALL.find(g => g.slug === slug);
      if (!m && !s) continue;
      const a = el('a', 'shelf-game'); a.dataset.slug = slug; a.href = (m ? m.play || m.href : s.href) + langQuery;
      let pic;
      if (m?.has) { pic = el('span', 'shelf-pic'); pic.setAttribute('aria-hidden', 'true'); pic.style.backgroundImage = `url(/all/previews/${slug}-s.webp)`; }
      else pic = artFrame(document, slug, 'shelf-pic');
      const k = mark(slug), body = el('span', 'shelf-text');
      const how = k.key === 'of' ? small(lang, 'of', { n: k.n, of: k.of }) : small(lang, ['finished', 'todayDone', 'opened'].includes(k.key) ? k.key : 'played');
      body.append(el('b', 'shelf-name', m ? nameOf(m) : smallName(s, lang)), el('span', 'shelf-how' + (k.cls === 'finished' ? ' done' : ''), how));
      if (k.key === 'of') { const bar = el('span', 'shelf-bar'); bar.setAttribute('aria-hidden', 'true'); bar.style.setProperty('--at', `${Math.round(100 * k.n / k.of)}%`); body.append(bar); }
      a.append(pic, body); list.append(a);
    }
  });
  const n = list.children.length;
  line.textContent = n ? t('shelfLine', { n, all: total }) : '';
  box.hidden = !n;
  if (n) setTimeout(() => fillArt(list), 100);
}

// ---------- Have 2 minutes? ----------
export const QUICK_MIN = 2;
// The games the picker draws from: two minutes or less a go, playable alone, and in the page's language.
export const quickPool = lang => SMALL.filter(g => g.time?.[1] <= QUICK_MIN && playersOf(g).includes('solo') && (two(lang) === 'en' || g.tr));
// One of them: an untried one when there is one, never the one just shown. rand: 0..1.
export function quickPick(lang, tried, last, rand = Math.random()) {
  const pool = quickPool(lang).filter(g => g.slug !== last), fresh = pool.filter(g => !tried.has(g.slug)), from = fresh.length ? fresh : pool;
  return from.length ? from[Math.min(from.length - 1, Math.floor(rand * from.length))] : null;
}
export function drawQuick({ out, game, lang, langQuery, t }) {
  out.replaceChildren(); out.hidden = !game; if (!game) return;
  const a = el('a', 'quick-game'); a.dataset.slug = game.slug; a.href = game.href + langQuery;
  const text = el('span', 'quick-text');
  text.append(el('b', 'quick-name', smallName(game, lang)), el('span', 'quick-line', (two(lang) === 'tr' && game.line?.tr) || game.line?.en || ''),
    el('span', 'quick-time', small(lang, game.time[0], { n: game.time[1] }) + (game.keys ? ' · ' + small(lang, 'keys') : '')));
  a.append(artFrame(document, game.slug, 'quick-pic'), text, el('span', 'go', t('play')));
  out.append(a); fillArt(out);
}

// ---------- Settings ----------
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
    const { musicOn, setMusic } = await import('/kit/audio.js');
    body.append(row(t('setMusic'), t('setMusicNote'), musicOn(), on => setMusic(on)));
  } catch { /* no music row */ }
  body.append(row(t('setSound'), t('setSoundNote'), read(SOUND) !== '0', on => write(SOUND, on ? '1' : '0')));
  try {
    const off = await import('/kit/offline.js');
    // Offered where copies are on by default, or where this browser already chose them: the sheet is not a new way in for
    // the browsers that stay opt-in (kit/offline.js byDefault, bead lab-wxtv).
    if (off.siteHost() && (off.byDefault() || off.allowed())) body.append(row(t('setOffline'), t('setOfflineNote'), off.allowed(), on => off.setOffline(on)));
  } catch { /* no offline row */ }
  // The recording switch is the lab's own (kit/lab.js toggle): the same words and the same effect as in every game,
  // including deleting the stored player id when it is switched off. The root page itself records nothing.
  try {
    const { lab } = await import('/kit/lab.js');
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
