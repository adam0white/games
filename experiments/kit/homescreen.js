// "Add to home screen": one quiet offer, at most once per device and game, on a screen between runs (2026-12-08). Only where
// the browser itself offers an install (the beforeinstallprompt event: Chrome, Edge and Samsung Internet on Android). Nothing
// on iOS: a home-screen app there starts with its own empty storage, so a player would lose their save (docs/playtest/
// lantern-freeze.md, known limits). The game needs a manifest of its own (Lantern: experiments/lantern/manifest.webmanifest).
//
//   import { homeOffer } from '../kit/homescreen.js';
//   const offer = homeOffer('lantern', { rec, lang, name: () => t('title') });   at load, so the browser's event is caught; name: the
//                                                          game's name in the page's language (a string or a function)
//   offer.maybe(parentElement)                             on a card after a finished run: shows the line if it is due
//   offer.drop()                                            when that card goes: the line goes with it, for good
//
// Due when: the browser offered an install, the page is not already running from the home screen, no portal copy, not an
// automated browser (unless localStorage HOME_AGENT is '1', for checks), and localStorage HOME_DONE + game is unset. The key is
// written the moment the line shows, so it never shows twice. Recorded: one lab event 'home' with { a: 'shown' | 'accepted' |
// 'dismissed' | 'closed' }. Nothing else is stored or sent.
import { agentRun } from './lab.js';

export const HOME_DONE = 'kit:home:done:', HOME_AGENT = 'kit:home:agent';
// Not yet read by a native Turkish speaker.
export const HOME_WORDS = {
  en: { line: 'Keep {game} on your home screen.', add: 'Add', close: 'Not now' },
  tr: { line: '{game} ana ekranında dursun.', add: 'Ekle', close: 'Şimdi değil' },
};

const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: the line then never shows */ } };
const standalone = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch { return false; } };

export function homeOffer(game, { rec = null, lang = () => 'en', name = game } = {}) {
  let ask = null, box = null;
  const say = key => (HOME_WORDS[String(lang() || 'en').slice(0, 2)] ?? HOME_WORDS.en)[key].replace('{game}', typeof name === 'function' ? name() : name);
  const note = a => { try { rec?.event('home', { a }); } catch { /* a recorder never breaks the page */ } };
  try { addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; }); } catch { /* no window */ }
  try { addEventListener('appinstalled', () => { ask = null; box?.remove(); box = null; }); } catch {}
  const due = () => {
    try {
      if (!ask || standalone() || box) return false;
      if (typeof globalThis.PORTAL === 'string' && globalThis.PORTAL) return false;
      if (agentRun() && get(HOME_AGENT) !== '1') return false;
      return get(HOME_DONE + game) === null;
    } catch { return false; }
  };
  function close(a) { note(a); box?.remove(); box = null; }
  return {
    get due() { return due(); },
    get open() { return Boolean(box); },
    // The card it sits on is going away (the next run, the menu): the line goes too, unanswered. It does not come back.
    drop() { box?.remove(); box = null; },
    maybe(parent) {
      if (!parent || !due()) return false;
      put(HOME_DONE + game, String(Date.now()));
      if (get(HOME_DONE + game) === null) return false; // no way to remember it: never risk asking twice
      const p = document.createElement('p'), text = document.createElement('span'), add = document.createElement('button'), no = document.createElement('button');
      p.className = 'kit-homescreen'; p.setAttribute('role', 'status');
      text.textContent = say('line'); add.textContent = say('add'); no.textContent = say('close');
      add.type = no.type = 'button'; add.className = 'kit-homescreen-add'; no.className = 'kit-homescreen-close';
      Object.assign(p.style, { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '.2em .5em', margin: '.2em 0', fontSize: '14px', opacity: '.9', pointerEvents: 'auto' });
      for (const b of [add, no]) Object.assign(b.style, { minHeight: '44px', minWidth: '0', padding: '0 .7em', fontSize: '14px' });
      add.addEventListener('click', async () => {
        const e = ask; ask = null; box?.remove(); box = null;
        try { await e.prompt(); const c = await e.userChoice; note(c?.outcome === 'accepted' ? 'accepted' : 'dismissed'); } catch { note('dismissed'); }
      });
      no.addEventListener('click', () => close('closed'));
      p.append(text, add, no); parent.append(p); box = p; note('shown');
      return true;
    },
  };
}
