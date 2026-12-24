// "Request another language": GET and POST /lab-api/lang-request. A player names a language the site is not in yet, from the
// language button's menu (experiments/kit/lang.js). The name is matched to a known language here and only its code is kept:
// a count per (language code, page, language in use). A name that matches nothing counts as 'other'. The typed text is never
// stored, logged or shown, so nothing a player writes reaches another player or a lab thread (coordinator, 2026-12-01).
// Stored: the counts, and for the current UTC day only, a keyed hash of (day, address) with how many requests it sent
// (core.mjs keyedTag), so one address adds at most LANGREQ.perAddress a day. One instance of an existing Durable Object class holds
// it (DailyCounter, named 'lang-requests'), so no migration is needed.
import { originAllowed, readCapped, clientKey, addressTag, utcDay } from './core.mjs';
import catalog from '../../../experiments/kit/games.json' with { type: 'json' };

// The pages a request may come from: the site's own top-level pages and every experiment on the notes page's list
// (experiments/kit/games.json; a small game counts as 'small'). Anything else is counted as 'other', so no caller-chosen
// text is stored (review, 2026-12-01).
export const PAGES = new Set(['/', 'small', 'experiments', 'today', 'about', ...catalog.games.map(g => String(g.slug))]);

// body: the most bytes a post may carry. name: the longest name accepted. perAddress: requests one address adds in a UTC
// day. daily: requests the site takes in a UTC day, worldwide. Past either, the answer is still 200 (the player sees
// "Thanks"), but nothing is counted.
export const LANGREQ = { body: 256, name: 40, perAddress: 5, daily: 500, cacheSeconds: 60, cacheVersion: 1 };
// The languages the site already has. A request for one of them counts like any other, under its code.
export const HAVE = ['en', 'tr'];
// Known languages: ISO 639-1 code (or 639-3 where there is none), then the names a player may type: English, Turkish and
// the language's own. Matching ignores case, accents and punctuation.
export const LANGUAGES = {
  ar: ['arabic', 'arapça', 'العربية', 'عربي'], az: ['azerbaijani', 'azerice', 'azərbaycan', 'azərbaycanca', 'azeri'],
  bg: ['bulgarian', 'bulgarca', 'български'], bn: ['bengali', 'bangla', 'bengalce', 'বাংলা'],
  bs: ['bosnian', 'boşnakça', 'bosanski'], ca: ['catalan', 'katalanca', 'català'], cs: ['czech', 'çekçe', 'čeština'],
  da: ['danish', 'danca', 'dansk'], de: ['german', 'almanca', 'deutsch'], el: ['greek', 'yunanca', 'ελληνικά'],
  en: ['english', 'ingilizce', 'İngilizce'], es: ['spanish', 'ispanyolca', 'İspanyolca', 'español', 'castellano'],
  fa: ['persian', 'farsi', 'farsça', 'fârsça', 'فارسی'], fi: ['finnish', 'fince', 'suomi'],
  fr: ['french', 'fransızca', 'français'], he: ['hebrew', 'ibranice', 'İbranice', 'עברית'], hi: ['hindi', 'hintçe', 'हिन्दी'],
  hr: ['croatian', 'hırvatça', 'hrvatski'], hu: ['hungarian', 'macarca', 'magyar'], hy: ['armenian', 'ermenice', 'հայերեն'],
  id: ['indonesian', 'endonezce', 'bahasa indonesia'], it: ['italian', 'italyanca', 'İtalyanca', 'italiano'],
  ja: ['japanese', 'japonca', '日本語'], ka: ['georgian', 'gürcüce', 'ქართული'], kk: ['kazakh', 'kazakça', 'қазақша', 'қазақ тілі'],
  ko: ['korean', 'korece', '한국어'], ku: ['kurdish', 'kürtçe', 'kurdî', 'kurmanci', 'kurmancî', 'sorani'],
  ky: ['kyrgyz', 'kırgızca', 'кыргызча'], ms: ['malay', 'malayca', 'bahasa melayu'], nl: ['dutch', 'flemish', 'felemenkçe', 'hollandaca', 'nederlands'],
  no: ['norwegian', 'norveççe', 'norsk', 'bokmål'], pl: ['polish', 'lehçe', 'polski'], pt: ['portuguese', 'portekizce', 'português', 'brazilian portuguese'],
  ro: ['romanian', 'rumence', 'română'], ru: ['russian', 'rusça', 'русский'], sq: ['albanian', 'arnavutça', 'shqip'],
  sr: ['serbian', 'sırpça', 'српски', 'srpski'], sv: ['swedish', 'isveççe', 'İsveççe', 'svenska'], sw: ['swahili', 'svahili', 'kiswahili'],
  th: ['thai', 'tayca', 'ไทย'], tk: ['turkmen', 'türkmence', 'türkmençe'], tl: ['tagalog', 'filipino', 'tagalogca'],
  tr: ['turkish', 'türkçe'], uk: ['ukrainian', 'ukraynaca', 'українська'], ur: ['urdu', 'urduca', 'اردو'],
  uz: ['uzbek', 'özbekçe', 'oʻzbekcha', 'ozbekcha'], vi: ['vietnamese', 'vietnamca', 'tiếng việt'],
  gu: ['gujarati', 'guceratça', 'ગુજરાતી'], kn: ['kannada', 'kannadaca', 'ಕನ್ನಡ'], ml: ['malayalam', 'malayalamca', 'മലയാളം'],
  mr: ['marathi', 'marathice', 'मराठी'], ne: ['nepali', 'nepalce', 'नेपाली'], pa: ['punjabi', 'panjabi', 'pencapça', 'ਪੰਜਾਬੀ', 'پنجابی'],
  si: ['sinhala', 'sinhalese', 'seylanca', 'සිංහල'], ta: ['tamil', 'tamilce', 'தமிழ்'], te: ['telugu', 'teluguca', 'తెలుగు'],
  ps: ['pashto', 'peştuca', 'پښتو'], so: ['somali', 'somalice', 'soomaali'], am: ['amharic', 'amharca', 'አማርኛ'],
  sk: ['slovak', 'slovakça', 'slovenčina'], sl: ['slovenian', 'slovene', 'slovence', 'slovenščina'], mk: ['macedonian', 'makedonca', 'македонски'],
  lt: ['lithuanian', 'litvanca', 'lietuvių'], lv: ['latvian', 'letonca', 'latviešu'], et: ['estonian', 'estonca', 'eesti'], is: ['icelandic', 'izlandaca', 'İzlandaca', 'íslenska'],
  zh: ['chinese', 'mandarin', 'çince', 'Çince', '中文', '汉语', '漢語', '普通话'],
};
const fold = s => String(s).normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase('en').replace(/ı/g, 'i').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const NAMES = new Map();
for (const [code, names] of Object.entries(LANGUAGES)) for (const n of names) NAMES.set(fold(n), code);
// The code for a typed name, or 'other'. "Español", "spanish" and "İspanyolca" all give 'es'. A bare code ("es") is
// not matched: "no" and "it" are words too.
export const langCode = name => NAMES.get(fold(name)) ?? 'other';

// { lang, page, cur }: lang the typed name (1 to LANGREQ.name characters), page the first path segment of the page it was
// sent from ('' for the site root), cur the language the page was in. Returns { code, page, cur } or null.
export function validateLangRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (keys.length !== 3 || !keys.every(k => ['lang', 'page', 'cur'].includes(k))) return null;
  const { lang, page, cur } = body;
  if (typeof lang !== 'string' || !lang.trim() || [...lang].length > LANGREQ.name) return null;
  if (typeof page !== 'string' || !/^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/.test(page) || page.length > 40) return null;
  if (!HAVE.includes(cur)) return null;
  return { code: langCode(lang), page: PAGES.has(page || '/') ? page || '/' : 'other', cur };
}

function tables(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS lang_counts (code TEXT NOT NULL, page TEXT NOT NULL, cur TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (code, page, cur))');
  sql.exec('CREATE TABLE IF NOT EXISTS lang_day (who TEXT PRIMARY KEY, day TEXT NOT NULL, n INTEGER NOT NULL)');
}
// The storage, run inside the Durable Object against its SQLite. who: the address hash for the day; '' counts it.
export function langAdd(sql, q, day, who) {
  tables(sql);
  // The day only moves forward (review 2026-12-07): a request stamped before midnight UTC that arrives after the new day's
  // first one is not counted (the player still sees "Thanks"), and never deletes the new day's limits.
  const latest = sql.exec('SELECT MAX(day) AS d FROM lang_day').toArray()[0]?.d;
  if (latest && latest > day) return { ok: true, counted: false };
  sql.exec('DELETE FROM lang_day WHERE day < ?', day);
  const all = sql.exec("SELECT n FROM lang_day WHERE who = '*'").toArray()[0]?.n ?? 0;
  const mine = sql.exec('SELECT n FROM lang_day WHERE who = ?', who).toArray()[0]?.n ?? 0;
  if (all >= LANGREQ.daily || mine >= LANGREQ.perAddress) return { ok: true, counted: false };
  for (const k of ['*', who]) sql.exec('INSERT INTO lang_day (who, day, n) VALUES (?, ?, 1) ON CONFLICT(who) DO UPDATE SET n = n + 1', k, day);
  sql.exec('INSERT INTO lang_counts (code, page, cur, n) VALUES (?, ?, ?, 1) ON CONFLICT(code, page, cur) DO UPDATE SET n = n + 1', q.code, q.page, q.cur);
  return { ok: true, counted: true };
}
// { total, langs: { code: n }, rows: [{ code, page, cur, n }] }, most requested first. Codes and counts only.
export function langRead(sql) {
  tables(sql);
  const rows = sql.exec('SELECT code, page, cur, n FROM lang_counts ORDER BY n DESC, code, page, cur').toArray().map(r => ({ code: r.code, page: r.page, cur: r.cur, n: Number(r.n) }));
  const langs = {};
  for (const r of rows) langs[r.code] = (langs[r.code] ?? 0) + r.n;
  const sorted = Object.fromEntries(Object.entries(langs).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
  return { total: rows.reduce((s, r) => s + r.n, 0), langs: sorted, rows };
}

const json = (status, body, origin) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(originAllowed(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}) },
});
const cacheKey = () => new Request(`https://games-lab-ai.cache/lang-request/v${LANGREQ.cacheVersion}`);

export async function handleLangRequest(request, env, ctx = { waitUntil() {} }, deps = {}) {
  const url = new URL(request.url), origin = request.headers.get('Origin');
  if (url.pathname !== '/lab-api/lang-request') return json(404, { error: 'not found' }, origin);
  // As a board: a page on the site sends no Origin with a GET, so only a foreign Origin is refused; a POST must carry this site's.
  if (origin ? !originAllowed(origin) : request.method !== 'GET') return json(403, { error: 'origin' }, null);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600', Vary: 'Origin' } });
  }
  const store = () => env.DAILY.get(env.DAILY.idFromName('lang-requests')), cache = deps.cache;
  if (request.method === 'GET') {
    if (cache) { const hit = await cache.match(cacheKey()); if (hit) return json(200, await hit.json(), origin); }
    // A read that misses the cache wakes the object, so it is limited per address too.
    try { if (!(await env.PER_IP.limit({ key: `langread:${clientKey(request)}` })).success) return json(429, { error: 'busy' }, origin); } catch (error) { console.error('limiter', error); return json(429, { error: 'busy' }, origin); }
    let state;
    try { state = await store().langRead(); } catch (error) { console.error(error); return json(503, { error: 'store' }, origin); }
    if (cache) ctx.waitUntil(cache.put(cacheKey(), new Response(JSON.stringify(state), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${LANGREQ.cacheSeconds}` } })));
    return json(200, state, origin);
  }
  if (request.method !== 'POST') return json(405, { error: 'method' }, origin);
  if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) return json(400, { error: 'type' }, origin);
  if (Number(request.headers.get('Content-Length') || 0) > LANGREQ.body) return json(413, { error: 'size' }, origin);
  let text;
  try { text = await readCapped(request, LANGREQ.body); } catch { return json(400, { error: 'body' }, origin); }
  if (text === null) return json(413, { error: 'size' }, origin);
  let body;
  try { body = JSON.parse(text); } catch { return json(400, { error: 'json' }, origin); }
  const q = validateLangRequest(body);
  if (!q) return json(400, { error: 'fields' }, origin);
  // The shared per-address limiter, under a key of its own. The address is the limiter's key only; it is not stored.
  try { if (!(await env.PER_IP.limit({ key: `lang:${clientKey(request)}` })).success) return json(429, { error: 'busy' }, origin); } catch (error) { console.error('limiter', error); return json(429, { error: 'busy' }, origin); }
  const now = deps.now ? deps.now() : Date.now(), day = utcDay(now);
  let out;
  try { out = await store().langAdd(q, day, await addressTag('lang', day, request)); } catch (error) { console.error(error); return json(503, { error: 'store' }, origin); }
  if (out.counted && cache) ctx.waitUntil(cache.delete(cacheKey()));
  // known: false lets the form ask for another spelling instead of thanking for a name nobody can read back.
  return json(200, { ok: true, known: q.code !== 'other' }, origin);
}
