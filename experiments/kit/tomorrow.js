// One quiet line on a daily's result card: when the next daily arrives, and a link to /today/ (every daily). Owner rule,
// 2026-11-30: social play yes, compulsion loops no. So: no streak, no counter, no notification, no ticking countdown,
// no animation. The time left is worked out once, when the card is drawn, and written coarsely. In a game:
//   tomorrow('#end .card', { on: isDaily, zone: 'utc', day: runDay, lang });
// on every end card, with the same test as the card's Share today button.
// - on: false takes the link off (a card shared by daily and normal runs); true adds it, or rewrites it with a fresh time.
// - zone: the game's own zone in DAILIES (today/dailies.js): 'utc' counts to 00:00 UTC, 'local' to the phone's midnight.
// - day: optional, the day the run was for (YYYY-MM-DD in that zone). When it is not the current day (a daily begun
//   before midnight and won after it, or a ?day= link), a new daily is already out and the line says so.
// - lang: optional, the page's own language function (`lang` from kit/i18n.js words()); the line follows a switch of
//   <html lang>, as kit/home.js does. Without it: ?lang=, then the saved kit:lang, then the browser.
// The href keeps ?lang=tr on a Turkish page (withLang in today/dailies.js). Never throws, writes nothing, needs no stylesheet.
//
// Why not "tomorrow": the UTC dailies change at 00:00 UTC, which is the afternoon or evening in the Americas, so
// "tomorrow" is false there. The line says the time left instead.
// Rounding: under 60 minutes, "within the hour"; else the nearest whole hour, written "about", so it is off by at
// most 30 minutes and never says a number of minutes that would invite watching it.

// "Today's dailies" is the /today/ page's own heading (today/words.js `dailies`); scripts/tomorrow.test.mjs keeps them equal.
// The Turkish has not been read by a native speaker.
export const TOMORROW_WORDS = {
  en: { hours: 'New daily in about {h} h', hour: 'New daily within the hour', out: 'A new daily is out', dailies: "Today's dailies" },
  tr: { hours: 'Yeni günlük yaklaşık {h} sa sonra', hour: 'Yeni günlük bir saat içinde', out: 'Yeni günlük çıktı', dailies: 'Bugünün oyunları' },
};

const pad = n => String(n).padStart(2, '0');
// The current day in a zone, as the games key it (today/dailies.js utcDay, localDay).
export function dayIn(zone, now = new Date()) {
  const d = new Date(now);
  return zone === 'local' ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : d.toISOString().slice(0, 10);
}
// Whole minutes until the next daily: to 00:00 UTC, or to the phone's next midnight (by the calendar, so a day with a
// clock change is 23 or 25 hours long).
function msLeft(zone, now) {
  const d = new Date(now);
  const next = zone === 'local' ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) : Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  return +next - +d;
}
export const minutesLeft = (zone, now = new Date()) => Math.max(1, Math.ceil(msLeft(zone, now) / 60000));
// The line's text, pure: tomorrowText({ zone, lang, day }, now).
export function tomorrowText({ zone = 'utc', lang = 'en', day = '' } = {}, now = new Date()) {
  const w = TOMORROW_WORDS[lang === 'tr' ? 'tr' : 'en'];
  let when;
  if (day && day !== dayIn(zone, now)) when = w.out;
  else { const ms = msLeft(zone, now); when = ms < 36e5 ? w.hour : w.hours.replace('{h}', String(Math.round(ms / 36e5))); }
  return `${when} · ${w.dailies} →`;
}

const TODAY = '/today/';
let pageLang = null, watching = false;
function langNow() {
  try { if (pageLang) return String(pageLang() || '').slice(0, 2).toLowerCase() === 'tr' ? 'tr' : 'en'; } catch {}
  try { const q = new URLSearchParams(location.search).get('lang'); if (q) return q.slice(0, 2).toLowerCase() === 'tr' ? 'tr' : 'en'; } catch {}
  try { const s = localStorage.getItem('kit:lang'); if (s) return s === 'tr' ? 'tr' : 'en'; } catch {}
  try { return (navigator.languages?.[0] || navigator.language || '').toLowerCase().startsWith('tr') ? 'tr' : 'en'; } catch { return 'en'; }
}
// The words follow the page's language; the time stays the one worked out when the line was drawn (data-at).
function label(a) {
  const lang = langNow();
  a.textContent = tomorrowText({ zone: a.dataset.zone, lang, day: a.dataset.day }, new Date(Number(a.dataset.at)));
  a.href = lang === 'tr' ? TODAY + '?lang=tr' : TODAY;
}
function relabel() { try { for (const a of document.querySelectorAll('a.kit-tomorrow')) label(a); } catch {} }
function follow(given) {
  if (typeof given === 'function') pageLang = given;
  if (watching) return;
  try { new MutationObserver(relabel).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] }); watching = true; } catch {}
}

export function tomorrow(where, { on = true, zone = 'utc', day = '', lang = null } = {}) {
  try {
    const parent = typeof where === 'string' ? document.querySelector(where) : where;
    if (!parent) return null;
    let a = parent.querySelector(':scope > a.kit-tomorrow');
    if (!on) { a?.remove(); return null; }
    follow(lang);
    if (!a) {
      a = document.createElement('a');
      a.className = 'kit-tomorrow';
      // Its own line, centred, wrapping on a narrow phone; 44 px tall to tap; plain text, no motion.
      Object.assign(a.style, { display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', width: 'fit-content', maxWidth: '100%', boxSizing: 'border-box', minHeight: '44px', margin: '0 auto', padding: '0 .4em', color: 'inherit', opacity: '.85', fontSize: '15px', lineHeight: '1.3', pointerEvents: 'auto', textUnderlineOffset: '3px' });
      // Back to /today/ when the player came from there, so it keeps its scroll (as kit/home.js does).
      a.addEventListener('click', e => {
        try {
          const ref = document.referrer ? new URL(document.referrer) : null;
          if (ref && ref.origin === location.origin && ref.pathname === TODAY && history.length > 1) { e.preventDefault(); history.back(); }
        } catch {}
      });
      parent.append(a);
    }
    a.dataset.zone = zone === 'local' ? 'local' : 'utc';
    a.dataset.day = typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '';
    a.dataset.at = String(Date.now());
    label(a);
    return a;
  } catch { return null; }
}
