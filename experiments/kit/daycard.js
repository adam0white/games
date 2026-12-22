// A Wordle-style card for a daily: three short lines of text a player pastes into a chat, with nothing in them that
// gives the day away (no positions, no moves, no answers), the day, and a link to /today/.
//
//   import { dayCard } from '../kit/daycard.js';
//   dayCard({ game: 'wild-pour', day: '2026-12-01', lang: 'en', marks: ['hit'], score: { n: 2, of: 3 } })
//   → '🥛 Pour · Daily pour · Dec 1\n🟦 2/3\nhttps://play.adamwhite.work/today/?src=friend'
//
// No spoilers by construction: the card is made only from this file's own words and from a closed set of inputs.
//   game   a key of CARD_GAMES (its title and icon live here, in English and Turkish, copied from the game's words)
//   day    the game's own day, 'YYYY-MM-DD' (UTC or the phone's date, as the game keys its daily); written 'Dec 1'
//   marks  at most MAX_MARKS of MARKS' keys, in the order the game played them (sitters, glasses, stars); others dropped
//   score  { n, of } (whole numbers, 'n/of'), or { lost: true, of } ('X/of', as Wordle writes a missed day), or null
//   parts  at most two { n, unit } with a whole number and a unit from UNITS ('12 rings')
//   link   a path on the site; '/today/' unless the game has a deep link to its daily (none of the seven has one yet)
// A string from the game never reaches the card, so a game cannot put a position or an answer in it by mistake.
// The card is at most 280 UTF-16 units (one post); scripts/daycard.test.mjs checks the worst case of every game.
// Pure: no window, no document. The page side (share sheet, else clipboard, the button) is dayShare in share.js.
import { withSrc } from './friend.js';
// The card's link names the host the player is on: play.adamwhite.work, or pocketpicnic.party, the same site on a second
// host (docs/infrastructure.md, "Second host"). Only those two exact origins; anything else (a portal, a local copy,
// Node) gets the first host.
export const SITES = ['https://play.adamwhite.work', 'https://pocketpicnic.party'];
export const siteOf = (origin = globalThis.location?.origin) => SITES.includes(origin) ? origin : SITES[0];
export const SITE = SITES[0];
export const MAX_MARKS = 16, MAX_CARD = 280;
// Blue and yellow, as Wordle's high-contrast colours, so the marks read without red against green.
export const MARKS = { hit: '🟦', near: '🟨', miss: '⬜', star: '⭐', nostar: '☆' };
export const UNITS = {
  en: { points: 'points', wheat: 'wheat', rings: 'rings', together: 'together', photos: 'photos' },
  tr: { points: 'puan', wheat: 'buğday', rings: 'vuruş', together: 'birlikte', photos: 'fotoğraf' },
};
// Each daily's name on a card. Titles name the game, so a friend knows which of the dailies it was.
export const CARD_GAMES = {
  grapevine: { icon: '🍇', en: 'Grapevine · Daily village', tr: 'Kulaktan Kulağa · Günün köyü' },
  harvest: { icon: '🌾', en: 'Harvest Morning · Today’s field', tr: 'Hasat Sabahı · Bugünün tarlası' },
  flock: { icon: '🐑', en: 'Night Flock · Daily evening', tr: 'Gece Sürüsü · Günün akşamı' },
  vine: { icon: '🌿', en: 'Night Vine · Tonight’s glasshouse', tr: 'Gece Asması · Bu gecenin serası' },
  'night-bells': { icon: '🔔', en: 'Night Bells · Daily peal', tr: 'Gece Çanları · Günün çanları' },
  'wild2-face-shift': { icon: '🎭', en: 'Face Shift · Daily face', tr: 'Face Shift · Günün yüzü' },
  'wild-pour': { icon: '🥛', en: 'Pour · Daily pour', tr: 'Pour · Günün dökümü' },
  sling: { icon: '🌱', en: 'Seed Sling · Today’s garden', tr: 'Tohum Sapanı · Bugünün bahçesi' },
};
// The words of the button that shares the card (dayShare in share.js). The Turkish has not been read by a native speaker.
export const CARD_WORDS = {
  en: { share: 'Share today', copied: 'Copied', failed: 'Could not share' },
  tr: { share: 'Bugünü paylaş', copied: 'Kopyalandı', failed: 'Paylaşılamadı' },
};
const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  tr: ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'],
};
const tongue = lang => (lang === 'tr' ? 'tr' : 'en');
const whole = (v, top = 1e9) => Number.isInteger(v) && v >= 0 && v < top;
export const cardWords = lang => CARD_WORDS[tongue(lang)];

// 'Dec 1' or '1 Ara', read from the date's own digits: never through a Date, which would move it to the phone's zone.
export function dayLabel(day, lang = 'en') {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day ?? ''));
  if (!m) return '';
  const year = +m[1], leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (!(+m[3] >= 1 && +m[3] <= days[+m[2]])) return '';
  const month = MONTHS[tongue(lang)][+m[2] - 1], date = String(+m[3]);
  return tongue(lang) === 'tr' ? `${date} ${month}` : `${month} ${date}`;
}

// The marks for a count of stars: ⭐⭐☆ for 2 of 3.
export const starMarks = (n, of = 3) => whole(of, 9) ? Array.from({ length: of }, (_, i) => (i < n ? 'star' : 'nostar')) : [];

export function dayCard({ game, day, lang = 'en', marks = [], score = null, parts = [], link = '/today/' } = {}) {
  const g = CARD_GAMES[game], when = dayLabel(day, lang);
  if (!g || !when) return '';
  const words = UNITS[tongue(lang)];
  const row = (Array.isArray(marks) ? marks : []).filter(k => Object.hasOwn(MARKS, k)).slice(0, MAX_MARKS).map(k => MARKS[k]).join('');
  let tally = '';
  if (score && whole(score.of, 100) && score.of > 0) {
    if (score.lost === true) tally = `X/${score.of}`;
    else if (whole(score.n, 100) && score.n <= score.of) tally = `${score.n}/${score.of}`;
  }
  const extra = (Array.isArray(parts) ? parts : []).filter(p => whole(p?.n) && Object.hasOwn(words, p.unit)).slice(0, 2).map(p => `${p.n} ${words[p.unit]}`);
  const second = [[row, tally].filter(Boolean).join(' '), ...extra].filter(Boolean).join(' · ');
  const path = /^\/[a-z0-9/-]{0,60}$/.test(String(link)) && !String(link).includes('//') ? link : '/today/';
  // The link ends in ?src=friend (friend.js): the visit count tells a shared card's readers from other visitors.
  return [`${g.icon} ${g[tongue(lang)]} · ${when}`, second, withSrc(siteOf() + path)].filter(Boolean).join('\n');
}
