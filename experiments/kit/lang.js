// The language button, one convention for every page (owner, 2026-12-01). The button shows the language a press switches
// TO, never the one in use: on an English page it reads "TR", on a Turkish page "EN". Its accessible name starts with the
// text it shows, so a voice command that says what it sees finds it (WCAG 2.5.3): "TR · Türkçe", "EN · English".
// A press switches at once; the menu of other choices is a separate, smaller button beside it.
//   import { langLabel, langAsk } from '/kit/lang.js';
//   langLabel(button, lang())            draws the globe and the target code and names the button; call again after a switch
//   langLabel(button, lang(), { globe: false })   the code only, for a page that draws its own icon
//   langAsk(button, { lang })            adds a "+" button right after `button`: "Request another language". It opens a
//                                        small form (a language name, Send) and posts the name to /lab-api/lang-request.
//                                        lang: the page's language function (`lang` from kit/i18n.js words()). The form
//                                        also links to the Discord channel for language requests (LANG_DISCORD, kit/community.js).
// The server keeps only which known language was asked for (workers/lab-ai/src/langreq.mjs); the typed text is not stored.
import { LANG_DISCORD } from './community.js';

export const NAMES = Object.freeze({ en: 'English', tr: 'Türkçe' });
// The language a press switches to.
export const targetOf = cur => (String(cur || '').slice(0, 2).toLowerCase() === 'tr' ? 'en' : 'tr');
const GLOBE = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="8"/><ellipse cx="10" cy="10" rx="3.5" ry="8"/><path d="M2 10h16"/></svg>';

export function langLabel(button, cur, { globe = true } = {}) {
  const to = targetOf(cur), code = to.toUpperCase(), span = document.createElement('span');
  span.className = 'kit-lang-code'; span.textContent = code; span.setAttribute('aria-hidden', 'true');
  if (globe) button.innerHTML = GLOBE; else button.replaceChildren();
  button.append(span);
  button.setAttribute('aria-label', `${code} · ${NAMES[to]}`);
  button.title = NAMES[to];
  button.lang = to;
  button.dataset.to = to;
  return to;
}

const WORDS = {
  en: { ask: 'Request another language', title: 'Which language should we add?', field: 'Language', send: 'Send', cancel: 'Close', thanks: 'Thanks, noted.', unknown: 'We do not know that name. Check the spelling, or try its English name.', fail: 'Could not send. Try again later.', hint: 'Only the language is counted, with this page and the language it is in now. To limit repeats, a scrambled form of your address is kept until midnight UTC.', discord: 'Tell us more about the language on Discord' },
  tr: { ask: 'Başka bir dil iste', title: 'Hangi dili ekleyelim?', field: 'Dil', send: 'Gönder', cancel: 'Kapat', thanks: 'Teşekkürler, not edildi.', unknown: 'Bu adı tanıyamadık. Yazımını denetle ya da Türkçe adını dene.', fail: 'Gönderilemedi. Sonra yeniden dene.', hint: 'Yalnızca dil, bu sayfa ve sayfanın şu anki diliyle birlikte sayılır. Tekrarları sınırlamak için adresinin karıştırılmış bir biçimi UTC gece yarısına kadar tutulur.', discord: "Discord'da bu dil hakkında daha çok şey anlat" },
};
// Suggestions for the field, in the page's language. Any other name may be typed.
const COMMON = {
  en: ['Arabic', 'Azerbaijani', 'Chinese', 'Dutch', 'French', 'German', 'Greek', 'Hindi', 'Indonesian', 'Italian', 'Japanese', 'Korean', 'Kurdish', 'Persian', 'Polish', 'Portuguese', 'Russian', 'Spanish', 'Swedish', 'Ukrainian', 'Urdu', 'Vietnamese'],
  tr: ['Almanca', 'Arapça', 'Azerice', 'Çince', 'Endonezce', 'Farsça', 'Fransızca', 'Hintçe', 'Hollandaca', 'İspanyolca', 'İsveççe', 'İtalyanca', 'Japonca', 'Korece', 'Kürtçe', 'Lehçe', 'Portekizce', 'Rusça', 'Ukraynaca', 'Urduca', 'Vietnamca', 'Yunanca'],
};
export const ENDPOINT = '/lab-api/lang-request';
const CSS = `
.kit-lang-ask { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; margin: 0; padding: 0 6px; border: 0; background: none; color: inherit; font: inherit; font-weight: 600; font-size: 18px; line-height: 1; opacity: .8; cursor: pointer; touch-action: manipulation; vertical-align: middle; }
.kit-lang-ask:hover, .kit-lang-ask:focus-visible { opacity: 1; }
.kit-lang-dialog { max-width: min(340px, calc(100vw - 32px)); box-sizing: border-box; padding: 18px 18px 14px; border: 1px solid #ffffff33; border-radius: 14px; background: #1d1a24; color: #f4efe6; font: 16px/1.4 system-ui, sans-serif; text-align: left; }
.kit-lang-dialog::backdrop { background: #0008; }
.kit-lang-dialog h2 { margin: 0 0 10px; font: 600 18px/1.3 system-ui, sans-serif; letter-spacing: normal; text-transform: none; color: inherit; }
.kit-lang-dialog label { display: block; margin-bottom: 4px; font-size: 14px; opacity: .85; }
.kit-lang-dialog input { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid #ffffff55; border-radius: 10px; background: #0003; color: inherit; font: inherit; }
.kit-lang-dialog p { margin: 8px 0 0; font-size: 13px; opacity: .75; }
.kit-lang-dialog .row { display: flex; gap: 8px; justify-content: flex-end; margin-top: 14px; }
.kit-lang-dialog button { min-height: 44px; min-width: 44px; padding: 0 16px; border: 1px solid #ffffff44; border-radius: 10px; background: #ffffff14; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
.kit-lang-dialog button[type=submit] { background: #f2c66d; border-color: #f2c66d; color: #241a0c; }
.kit-lang-dialog .discord a { color: #f2c66d; font-weight: 600; }
.kit-lang-dialog [role=status] { min-height: 1.4em; font-size: 15px; opacity: 1; }
`;
let styled = false;
function style() {
  if (styled) return; styled = true;
  const el = document.createElement('style'); el.textContent = CSS; document.head.append(el);
}
const pageOf = () => { try { return (location.pathname.split('/').filter(Boolean)[0] || '').toLowerCase(); } catch { return ''; } };

export function langAsk(button, { lang = () => document.documentElement.lang, send = (...a) => fetch(...a) } = {}) {
  style();
  const say = () => WORDS[String(lang() || '').slice(0, 2) === 'tr' ? 'tr' : 'en'];
  const ask = document.createElement('button');
  ask.type = 'button'; ask.className = 'kit-lang-ask'; ask.textContent = '+';
  const relabel = () => { const w = say(); ask.setAttribute('aria-label', `+ ${w.ask}`); ask.title = w.ask; };
  relabel();
  button.after(ask);
  let dialog = null;
  ask.addEventListener('click', () => {
    const w = say(), cur = String(lang() || '').slice(0, 2) === 'tr' ? 'tr' : 'en';
    dialog?.remove();
    dialog = document.createElement('dialog'); dialog.className = 'kit-lang-dialog'; dialog.setAttribute('aria-labelledby', 'kit-lang-title');
    const list = `kit-lang-list-${cur}`;
    dialog.innerHTML = `<form novalidate><h2 id="kit-lang-title"></h2><label for="kit-lang-name"></label><input id="kit-lang-name" name="lang" maxlength="40" autocomplete="off" autocapitalize="words" spellcheck="false" required list="${list}"><datalist id="${list}"></datalist><p class="hint"></p><p class="discord" hidden><a target="_blank" rel="noopener noreferrer"></a></p><p role="status" aria-live="polite"></p><div class="row"><button type="button" class="close"></button><button type="submit"></button></div></form>`;
    const $ = s => dialog.querySelector(s);
    $('h2').textContent = w.title; $('label').textContent = w.field; $('.hint').textContent = w.hint;
    if (/^https:\/\//.test(LANG_DISCORD)) { const a = $('.discord a'); a.href = LANG_DISCORD; a.textContent = w.discord; $('.discord').hidden = false; }
    $('.close').textContent = w.cancel; $('[type=submit]').textContent = w.send;
    for (const name of COMMON[cur]) { const o = document.createElement('option'); o.value = name; $('datalist').append(o); }
    const status = $('[role=status]'), input = $('input'), submit = $('[type=submit]');
    // A browser without <dialog> (Safari before 15.4) gets an open element; Close then removes it.
    const shut = () => { if (typeof dialog.close === 'function') dialog.close(); else { dialog.remove(); dialog = null; ask.focus(); } };
    $('.close').addEventListener('click', shut);
    dialog.addEventListener('close', () => { ask.focus(); dialog?.remove(); dialog = null; });
    $('form').addEventListener('submit', async e => {
      e.preventDefault();
      const name = input.value.trim().slice(0, 40);
      if (!name) { input.focus(); return; }
      submit.disabled = true; status.textContent = '';
      let ok = false, known = true;
      try {
        const res = await send(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang: name, page: pageOf(), cur }) });
        ok = res.ok;
        if (ok) known = (await res.json().catch(() => null))?.known !== false;
      } catch { /* shown below */ }
      if (!dialog) return;
      if (ok && !known) { status.textContent = w.unknown; submit.disabled = false; input.focus(); input.select(); }
      else if (ok) { status.textContent = w.thanks; input.value = ''; input.disabled = true; submit.hidden = true; $('.close').focus(); }
      else { status.textContent = w.fail; submit.disabled = false; }
    });
    document.body.append(dialog);
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    input.focus();
  });
  return { button: ask, relabel };
}
