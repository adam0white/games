// One question, asked once, to a browser that is new to a game, after its first session ends (stranger playtests,
// docs/playtest/README.md, 2026-12-07). Never during play: the game calls maybe() only from a screen between runs.
//
//   import { askOnce } from '../kit/ask.js';
//   const ask = askOnce('lantern', { rec, fresh: noSaveAtLoad, lang });
//   ask.maybe('dawn')     on the card after a win, on the menu after leaving a run, ...: shows the question if it is due
//
// fresh: true when this page load found no save of the game (a new browser). The tab then remembers it in sessionStorage
// (ASK_FIRST + game), so a reload inside the first session still counts; a later visit in a new tab is not a first session.
// The question shows at most once per browser and game: localStorage ASK_DONE + game is written the moment it shows,
// so ignoring it, skipping it and answering it all end it. It shows only while the lab records this page (rec.on): an
// answer that could not be stored is never asked for. A portal copy has no recording, so it never asks. In an automated
// browser (kit/lab.js agentRun) it stays away unless localStorage ASK_AGENT is '1', so browser checks opt in.
//
// What is stored: one lab event, sent at once as its own record between runs (kit/lab.js), type 'ask' with
// { q: 'almostStop', a: <the typed text, trimmed, at most MAX characters> or null, skipped: true|false, after, lang }.
// The typed text is the only free text the kit sends; the card says it goes with the play record. Nothing else changes.
import { agentRun } from './lab.js';

export const ASK_FIRST = 'kit:ask:first:', ASK_DONE = 'kit:ask:done:', ASK_AGENT = 'kit:ask:agent', MAX = 280;
export const ASK_WORDS = {
  en: { q: 'What almost made you stop?', note: 'Optional. Your answer goes to the game lab with this play’s record.', send: 'Send', skip: 'Skip', thanks: 'Thank you.', label: 'Your answer' },
  // Not yet read by a native Turkish speaker.
  tr: { q: 'Neredeyse bırakmana ne sebep oldu?', note: 'İsteğe bağlı. Yanıtın bu oyunun kaydıyla oyun laboratuvarına gider.', send: 'Gönder', skip: 'Geç', thanks: 'Teşekkürler.', label: 'Yanıtın' },
};

const get = (area, k) => { try { return globalThis[area].getItem(k); } catch { return null; } };
const put = (area, k, v) => { try { globalThis[area].setItem(k, v); } catch { /* storage blocked: the question then never shows */ } };

export function askOnce(game, { rec, fresh = false, lang = () => 'en' } = {}) {
  if (fresh && get('localStorage', ASK_DONE + game) === null) put('sessionStorage', ASK_FIRST + game, '1');
  let box = null;
  const say = key => (ASK_WORDS[String(lang() || 'en').slice(0, 2)] ?? ASK_WORDS.en)[key];
  const due = () => {
    try {
      if (typeof globalThis.PORTAL === 'string' && globalThis.PORTAL) return false;
      if (agentRun() && get('localStorage', ASK_AGENT) !== '1') return false;
      return Boolean(rec?.on) && get('sessionStorage', ASK_FIRST + game) === '1' && get('localStorage', ASK_DONE + game) === null;
    } catch { return false; }
  };
  function close(answer, after, skipped) {
    try { rec.event('ask', { q: 'almostStop', a: answer, skipped, after: String(after).slice(0, 20), lang: String(lang() || 'en').slice(0, 2) }); } catch { /* a recorder never breaks the page */ }
    const b = box; box = null;
    if (!b) return;
    if (skipped) { b.remove(); return; }
    b.querySelector('form').replaceChildren(Object.assign(document.createElement('p'), { textContent: say('thanks'), className: 'kit-ask-thanks' }));
    setTimeout(() => b.remove(), 1200);
  }
  function draw(after) {
    const back = document.createElement('div'), form = document.createElement('form'), h = document.createElement('h2'), note = document.createElement('p'),
      text = document.createElement('textarea'), row = document.createElement('p'), send = document.createElement('button'), skip = document.createElement('button');
    back.className = 'kit-ask'; back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true');
    h.id = 'kitAskQ'; h.tabIndex = -1; back.setAttribute('aria-labelledby', h.id);
    Object.assign(back.style, { position: 'fixed', inset: '0', zIndex: '2147482000', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,.55)', padding: '12px', boxSizing: 'border-box' });
    Object.assign(form.style, { width: 'min(420px, 100%)', boxSizing: 'border-box', background: '#16161c', color: '#f3efe6', borderRadius: '14px', padding: '16px', fontSize: '16px', lineHeight: '1.35', letterSpacing: 'normal', textAlign: 'left', boxShadow: '0 6px 24px rgba(0,0,0,.5)' });
    h.textContent = say('q'); Object.assign(h.style, { font: 'inherit', fontSize: '21px', fontWeight: '600', letterSpacing: 'normal', textTransform: 'none', margin: '0 0 6px', outline: 'none' });
    note.textContent = say('note'); Object.assign(note.style, { fontSize: '13px', opacity: '.8', margin: '0 0 10px' });
    text.maxLength = MAX; text.rows = 3; text.setAttribute('aria-label', say('label')); text.className = 'kit-ask-text';
    Object.assign(text.style, { width: '100%', boxSizing: 'border-box', font: 'inherit', fontSize: '16px', padding: '8px', borderRadius: '8px', border: '1px solid #777', background: '#0d0d12', color: 'inherit', resize: 'vertical' });
    for (const [b, k, main] of [[send, 'send', true], [skip, 'skip', false]]) {
      b.textContent = say(k); b.className = `kit-ask-${k}`; b.type = k === 'send' ? 'submit' : 'button';
      Object.assign(b.style, { font: 'inherit', minHeight: '44px', minWidth: '96px', padding: '8px 16px', borderRadius: '10px', border: main ? '0' : '1px solid #888', background: main ? '#f0b44c' : 'transparent', color: main ? '#1a1206' : 'inherit', cursor: 'pointer' });
    }
    Object.assign(row.style, { display: 'flex', gap: '10px', justifyContent: 'flex-end', flexWrap: 'wrap', margin: '12px 0 0' });
    row.append(skip, send); form.append(h, note, text, row); back.append(form);
    form.addEventListener('submit', e => { e.preventDefault(); const a = text.value.trim().slice(0, MAX); close(a || null, after, !a); });
    skip.addEventListener('click', () => close(null, after, true));
    back.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(null, after, true); } });
    // Keys and taps stay in the question: the game under it must not act on them.
    for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'click', 'touchstart', 'touchend']) back.addEventListener(type, e => e.stopPropagation());
    document.body.append(back);
    try { h.focus({ preventScroll: true }); } catch { /* old browsers */ }
    return back;
  }
  return {
    get due() { return due(); },
    get open() { return Boolean(box); },
    maybe(after = 'end') {
      if (box || !due()) return false;
      put('localStorage', ASK_DONE + game, String(Date.now()));
      if (get('localStorage', ASK_DONE + game) === null) return false; // no way to remember it: never risk asking twice
      try { box = draw(after); } catch { box = null; return false; }
      return true;
    },
  };
}
