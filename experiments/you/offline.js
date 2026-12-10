// The line /you/ shows without a connection (bead lab-wece). Its own file with no imports: offline, /you/you.js cannot
// load at all (it imports kit/move.js, which the site's service worker never answers), so this file says it alone.
// The language follows the page's own choice the way kit/i18n.js picks it: ?lang=, then kit:lang, then the browser.
export const OFFLINE = {
  en: 'No connection. Your saves on this device are safe; the account needs the internet.',
  tr: 'Bağlantı yok. Bu cihazdaki kayıtlı oyunların güvende; hesap için internet gerekir.',
};
const short = code => String(code || '').toLowerCase().split('-')[0];
export function offlineLine() {
  let asked = '', saved = '';
  try { asked = short(new URLSearchParams(location.search).get('lang')); } catch {}
  try { saved = short(localStorage.getItem('kit:lang')); } catch {}
  const lang = [asked, saved, short(document.documentElement.lang), short(navigator.language)].find(l => l === 'tr' || l === 'en');
  return OFFLINE[lang === 'tr' ? 'tr' : 'en'];
}
const status = () => document.getElementById('status');
function show() { if (navigator.onLine === false && status()) status().textContent = offlineLine(); }
show();
addEventListener('offline', show);
addEventListener('online', () => { if (status()?.textContent === offlineLine()) status().textContent = ''; });
