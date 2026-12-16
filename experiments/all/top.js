// The top right of the site's own pages (the root page, /today/, /small/, /you/; owner, 2026-12-10: "Move account to its
// usual place, top right. Get rid of the plus there, it's confusing. Remove TR from the globe icon, and maybe make that a
// tiny pop up that asks the plus then."). Two entries, in this order:
//   Account  a person icon linking to /you/ (on /you/ itself, marked as the current page). From 700 px it also says
//            "Account". When the account has newer saves or a choice waits (the root page's pass, hub.js), a dot shows on
//            the icon, the full words are its name and tooltip, and from 1024 px they replace "Account".
//   Globe    an icon only. A press adds a small menu to the page (a close takes it out again): English, Türkçe (the one in use checked) and "Request another
//            language…", which opens kit/lang.js's request form.
// Markup each page writes (so the header has its size before any script runs; hub.css or small/style.css sizes it):
//   <span class="top-tools"><a class="top-acct" id="acct" href="/you/">…</a><button id="lang" class="lang" hidden></button></span>
// Use:
//   const top = topBar({ lang, pick: code => { setLang(code); redraw(); } });   lang: the page's language function
//   top.draw()            after the page's language changes (names, the checked row)
//   top.account(state)    null, 'waiting' or 'choice'
// After a language pick the document gets a 'top:lang' event.
// kit/lang.js opens its request form only from the "+" button langAsk adds. That file is in Lantern's imports and stays as
// it is, so the menu's last row makes that button, keeps it hidden, and presses it.
import { langAsk, NAMES } from '/kit/lang.js';

const WORDS = {
  en: { account: 'Account', waiting: 'Account: newer saves waiting', choice: 'Account: a choice is waiting', change: 'Language: English. Choose a language', menu: 'Language', ask: 'Request another language…', discuss: 'Tell us more about the language on Discord' },
  tr: { account: 'Hesap', waiting: 'Hesap: yeni kayıtlar bekliyor', choice: 'Hesap: bir seçim bekliyor', change: 'Dil: Türkçe. Bir dil seç', menu: 'Dil', ask: 'Başka bir dil iste…', discuss: "Discord'da bu dil hakkında daha çok şey anlat" },
};
export const GLOBE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg>';
const LANGS = ['en', 'tr'];

// The menu's own look. Injected once: it only shows after a press, and /small/ does not load hub.css.
const CSS = `
.top-tools { position: relative; }
.top-menu { position: absolute; top: calc(100% + 6px); right: 0; z-index: 60; min-width: 220px; margin: 0; padding: 6px; list-style: none; border: 1px solid #ffffff33; border-radius: 14px; background: #1d1a24; color: #f4efe6; box-shadow: 0 10px 30px #0009; font: 500 16px/1.2 system-ui, sans-serif; text-align: left; letter-spacing: normal; text-transform: none; }
.top-menu[hidden] { display: none; }
.top-menu button { display: flex; align-items: center; gap: 10px; box-sizing: border-box; width: 100%; min-height: 44px; margin: 0; padding: 0 12px; border: 0; border-radius: 10px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; touch-action: manipulation; }
.top-menu button:hover, .top-menu button:focus-visible { background: #ffffff1c; outline: none; }
.top-menu button:focus-visible { box-shadow: inset 0 0 0 2px #f2c66d; }
.top-menu .mark { flex: none; width: 16px; color: #f2c66d; }
.top-menu [aria-checked="true"] .mark::before { content: "\\2713"; }
.top-menu .sep { height: 1px; margin: 4px 8px; background: #ffffff24; }
`;
let styled = false;
const style = () => { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); };

export function topBar({ lang, pick, doc = document } = {}) {
  const say = () => WORDS[String(lang() || '').slice(0, 2) === 'tr' ? 'tr' : 'en'];
  const button = doc.getElementById('lang'), acct = doc.getElementById('acct');
  let state = null;
  style();
  button.innerHTML = GLOBE; button.hidden = false;
  button.setAttribute('aria-haspopup', 'menu'); button.setAttribute('aria-expanded', 'false');
  const menu = doc.createElement('div'); menu.className = 'top-menu'; menu.id = 'topLangMenu'; menu.setAttribute('role', 'menu'); menu.hidden = true;
  const item = (role, code) => {
    const b = doc.createElement('button'); b.type = 'button'; b.setAttribute('role', role); b.tabIndex = -1;
    if (code) { b.dataset.lang = code; b.lang = code; const m = doc.createElement('span'); m.className = 'mark'; m.setAttribute('aria-hidden', 'true'); b.append(m, doc.createElement('span')); }
    return b;
  };
  const choices = LANGS.map(code => item('menuitemradio', code));
  const sep = doc.createElement('div'); sep.className = 'sep'; sep.setAttribute('role', 'separator');
  const ask = item('menuitem'); ask.className = 'ask';
  menu.append(...choices, sep, ask);
  // The menu is in the page only while it is open (2026-12-15): a reader that ignores the hidden attribute listed the
  // closed menu, its check mark and the "+" below after the globe on every page.
  // kit/lang.js's own "+", made beside an anchor that is never in the page; the last row presses it.
  const holder = doc.createElement('div'), anchor = doc.createElement('span'); holder.append(anchor);
  // lang.js styles it display: inline-flex, which beats the hidden attribute, so it is hidden inline too.
  const plus = langAsk(anchor, { lang }).button; plus.hidden = true; plus.style.display = 'none'; plus.tabIndex = -1;
  const rows = () => [...choices, ask];

  const isOpen = () => !menu.hidden;
  function open(focus = 'current') {
    button.after(menu); menu.hidden = false; button.setAttribute('aria-expanded', 'true'); button.setAttribute('aria-controls', 'topLangMenu');
    const cur = choices.find(b => b.getAttribute('aria-checked') === 'true') ?? choices[0];
    (focus === 'last' ? ask : cur).focus();
  }
  function close(back = true) {
    if (!isOpen()) return;
    menu.hidden = true; menu.remove(); button.setAttribute('aria-expanded', 'false'); button.removeAttribute('aria-controls');
    if (back) button.focus();
  }
  button.addEventListener('click', () => (isOpen() ? close() : open()));
  button.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); open(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); open('last'); }
  });
  menu.addEventListener('keydown', e => {
    const list = rows(), i = list.indexOf(doc.activeElement);
    const go = n => { e.preventDefault(); list[(n + list.length) % list.length].focus(); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(list.length - 1);
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    // Tab leaves the menu: it closes and the browser moves the focus on from the globe, as from any button.
    else if (e.key === 'Tab') { close(false); button.focus(); }
  });
  // A press or tap anywhere else closes it.
  doc.addEventListener('pointerdown', e => { if (isOpen() && !menu.contains(e.target) && !button.contains(e.target)) close(false); });
  // After a switch, 'top:lang' on the document tells other scripts of the page (today/river.js) to redraw.
  for (const b of choices) b.addEventListener('click', () => { close(); if (b.dataset.lang !== String(lang() || '').slice(0, 2)) { pick(b.dataset.lang); doc.dispatchEvent(new Event('top:lang')); } });
  // back: what gets the focus when the form closes (the globe, or the Settings cog on a phone, where the globe is hidden).
  const request = (back = button) => {
    close(false);
    plus.click();
    // The form gives the focus back to its "+" when it closes; the caller's button is what the visitor pressed.
    const dialog = doc.querySelector('dialog.kit-lang-dialog');
    const discord = dialog?.querySelector('.discord a[href]');
    if (discord) discord.textContent = say().discuss;
    if (dialog) dialog.addEventListener('close', () => setTimeout(() => back.focus()), { once: true });
  };
  ask.addEventListener('click', () => request());

  function draw() {
    const w = say(), cur = String(lang() || '').slice(0, 2) === 'tr' ? 'tr' : 'en';
    button.setAttribute('aria-label', w.change); button.title = w.change; button.removeAttribute('lang');
    menu.setAttribute('aria-label', w.menu);
    for (const b of choices) { b.setAttribute('aria-checked', String(b.dataset.lang === cur)); b.lastChild.textContent = NAMES[b.dataset.lang]; }
    ask.textContent = w.ask;
    if (acct) {
      const name = state ? w[state] : w.account;
      acct.setAttribute('aria-label', name); acct.title = name;
      const word = acct.querySelector('.top-word'), full = acct.querySelector('.top-full'), dot = acct.querySelector('.top-dot');
      if (word) word.textContent = w.account;
      if (full) full.textContent = state ? w[state] : '';
      if (dot) dot.hidden = !state;
      if (state) acct.dataset.state = state; else delete acct.dataset.state;
    }
  }
  draw();
  return { draw, account(next) { state = next === 'waiting' || next === 'choice' ? next : null; draw(); }, close: () => close(false), ask: request, askWord: () => say().ask, menu, button };
}
