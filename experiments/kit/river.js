// "Light the long river": Lantern's weekly co-op total (workers/lab-ai/src/river.mjs, GET /lab-api/river), read and drawn
// the same way on Lantern's menu and on /today/. Everyone's finished runs fill one river a week; nobody is ranked.
//   import { RIVER_URL, fetchRiver, riverModel, riverWords, riverBar } from '../kit/river.js';
//   const m = riverModel(await fetchRiver());   // null when the server is away or the answer is bad
//   el.replaceChildren(riverBar(document, m, lang)); // a line of text with a bar of lanterns; lit when the week's goal is reached
// The answer: { week: '2026-W49', total, goal, people, done, theme? } (metres; people counts players). Text only: nothing here sets innerHTML.
export const RIVER_URL = '/lab-api/river';
export const LANTERNS = 10; // the bar is drawn as this many lanterns, lit in turn
export const RIVER_PER_RUN = 30_000; // metres one run may add (RIVER.perRun on the server); a longer run counts this much

export const RIVER_WORDS = {
  en: {
    title: 'Light the long river', solstice: 'The longest night',
    line: "This week's river: {km} of {goal} km", lit: "The river is lit! {km} km this week", people: '{n} players', peopleOne: '1 player',
    what: 'Every finished Lantern run from players who share on the leaderboard adds its distance. It starts again on Monday.',
    solsticeWhat: 'The longest night of the year. Light the river together before dawn comes back. It starts again on Monday.',
    play: 'Play Lantern', label: 'River lit: {pct}%', join: 'share on the leaderboard to add your runs',
  },
  tr: {
    title: 'Uzun nehri aydınlat', solstice: 'En uzun gece',
    line: 'Bu haftanın nehri: {km} / {goal} km', lit: 'Nehir aydınlandı! Bu hafta {km} km', people: '{n} oyuncu', peopleOne: '1 oyuncu',
    what: 'Skor tablosunda paylaşan oyuncuların biten her Lantern koşusu, mesafesini ekler. Pazartesi yeniden başlar.',
    solsticeWhat: 'Yılın en uzun gecesi. Şafak dönmeden nehri birlikte aydınlatın. Pazartesi yeniden başlar.',
    play: "Lantern'i oyna", label: 'Nehir aydınlandı: %{pct}', join: 'koşularını eklemek için skor tablosunda paylaş',
  },
};
export const riverT = (lang, key, vars) => {
  const s = RIVER_WORDS[lang]?.[key] ?? RIVER_WORDS.en[key] ?? key;
  return vars ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s;
};

const whole = v => (Number.isInteger(v) && v >= 0 ? v : null);
// Never throws on a bad shape. Returns null unless the answer is usable.
export function riverModel(a) {
  if (!a || typeof a !== 'object' || typeof a.week !== 'string' || !/^\d{4}-W\d{2}$/.test(a.week)) return null;
  const total = whole(a.total), goal = whole(a.goal), people = whole(a.people);
  if (total === null || !goal || people === null) return null;
  const frac = Math.min(1, total / goal);
  return { week: a.week, total, goal, people, done: a.done === true || total >= goal, frac, theme: a.theme === 'solstice' ? 'solstice' : null };
}

export async function fetchRiver(fetcher = globalThis.fetch, ms = 4000) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try { const res = await fetcher(RIVER_URL, { signal: stop.signal, headers: { accept: 'application/json' } }); return res.ok ? await res.json() : null; }
  catch { return null; } finally { clearTimeout(timer); }
}

// Kilometres, rounded down: one decimal under 10 km, whole above, so the line never claims more than the river has.
const km = (m, lang) => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(m < 10_000 ? Math.floor(m / 100) / 10 : Math.floor(m / 1000));
// One line of text: "This week's river: 12.4 of 100 km · 9 players", or the lit line when done.
export function riverText(m, lang) {
  if (!m) return '';
  const who = m.people === 1 ? riverT(lang, 'peopleOne') : riverT(lang, 'people', { n: new Intl.NumberFormat(lang).format(m.people) });
  return (m.done ? riverT(lang, 'lit', { km: km(m.total, lang) }) : riverT(lang, 'line', { km: km(m.total, lang), goal: km(m.goal, lang) })) + (m.people ? ' · ' + who : '');
}
// The bar: LANTERNS small lamps, each lit as the river passes its share of the goal. The page styles .river-bar and .lamp.on.
export function riverBar(doc, m, lang) {
  const bar = doc.createElement('span'); bar.className = 'river-bar' + (m?.done ? ' lit' : '');
  const lit = m ? Math.floor(m.frac * LANTERNS + 1e-9) : 0;
  bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', riverT(lang, 'label', { pct: m ? Math.floor(m.frac * 100) : 0 }));
  for (let i = 0; i < LANTERNS; i++) { const lamp = doc.createElement('span'); lamp.className = 'lamp' + (i < lit ? ' on' : ''); bar.append(lamp); }
  return bar;
}
// The few CSS rules both pages use for the bar; a page adds them once with riverStyle(document).
export const RIVER_CSS = '.river-bar{display:inline-flex;gap:4px;vertical-align:middle}.river-bar .lamp{width:9px;height:9px;border-radius:50%;background:#ffffff22;border:1px solid #ffd9a055}'
  + '.river-bar .lamp.on{background:#ffb347;border-color:#ffd9a0;box-shadow:0 0 6px #ffb347aa}.river-bar.lit .lamp{animation:river-glow 2.4s ease-in-out infinite alternate}'
  + '.river-bar.lit .lamp:nth-child(2n){animation-delay:.6s}.river-bar.lit .lamp:nth-child(3n){animation-delay:1.2s}'
  + '@keyframes river-glow{from{box-shadow:0 0 4px #ffb34788}to{box-shadow:0 0 12px #ffd9a0}}@media (prefers-reduced-motion:reduce){.river-bar.lit .lamp{animation:none}}';
export function riverStyle(doc) {
  if (doc.getElementById('river-css')) return;
  const style = doc.createElement('style'); style.id = 'river-css'; style.textContent = RIVER_CSS; doc.head.append(style);
}
