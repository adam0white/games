// The anonymous visit count (launch-scale, 2026-11-30). experiments/kit/visit.js sends one beacon per page load to /r;
// this writes one Analytics Engine data point (dataset play_visits, worker-settings.mjs) and answers 204. A point holds
// five short labels and nothing else: the page's first path segment, the referring site's hostname, a campaign token
// from a fixed list, the country Cloudflare derives, and a coarse device class. No id, no cookie, no address, no full
// URL, no user agent. scripts/referrals.mjs reads the counts.

// Campaign tokens a shared link may carry as ?src=. Anything else is counted as "other" (coordinator, 2026-11-30).
// Added at the end 2026-12-07: one per stranger-playtest channel (docs/playtest/lantern-links.md): fw forward chain, itch the
// itch.io page, itb its playtesting board, pmg r/playmygame, wg r/WebGames, dmg r/DestroyMyGame, cg the Crazy Games portal, jam a jam swap.
// Added at the end 2026-12-08: home, a launch from the home screen (a game's web app manifest start_url); not a channel.
export const SOURCES = ['hn', 'gt', 'li', 'friend', 'x', 'rd', 'dc', 'wa', 'fw', 'itch', 'itb', 'pmg', 'wg', 'dmg', 'cg', 'jam', 'home'];
const DEVICES = ['phone', 'tablet', 'desktop'];
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|python|curl|wget|httpclient|go-http/i;

// The first path segment of a page, or "/" for the site root. topLevel (the site's top-level names, src/probe.mjs) and
// the other Workers' pages bound it to names the site has; null (tests, Wrangler) checks the shape only.
export function pageOf(value, topLevel = null) {
  const first = String(value ?? '').split(/[?#]/)[0].split('/').filter(Boolean)[0] ?? '';
  if (!first) return '/';
  const name = first.toLowerCase();
  if (!/^[a-z0-9-]{1,40}$/.test(name)) return 'other';
  if (topLevel && !topLevel.includes(name) && !['haul', 'crumbwar'].includes(name)) return 'other';
  return name;
}

// A hostname only: "news.ycombinator.com" from "news.ycombinator.com" or "https://news.ycombinator.com/item?id=1".
export function hostOf(value) {
  let host = String(value ?? '').trim().toLowerCase();
  if (!host) return '';
  try { if (/^[a-z][a-z0-9+.-]*:/.test(host)) host = new URL(host).hostname; } catch { return 'other'; }
  host = host.replace(/^www\./, '');
  // An address is not a site name (sweep 2026-12-02): a dotted IPv4 literal, or any host whose last label is a number,
  // would store the referring machine's address. IPv6 literals already fail the character test.
  if (/(^|\.)\d+\.?$/.test(host)) return 'other';
  return /^[a-z0-9.-]{1,100}$/.test(host) && host.includes('.') ? host : 'other';
}

export const sourceOf = value => { const s = String(value ?? '').toLowerCase(); return SOURCES.includes(s) ? s : (s ? 'other' : ''); };
export const deviceOf = value => DEVICES.includes(value) ? value : 'unknown';

const MAX_BODY = 1024;
// At most max bytes of the body as text, or null when it is longer.
async function readCapped(request, max) {
  if (!request.body) return '';
  const reader = request.body.getReader(), parts = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) { reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(total);
  let at = 0;
  for (const part of parts) { all.set(part, at); at += part.byteLength; }
  return new TextDecoder().decode(all);
}

export async function visit(request, env, topLevel = null) {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (request.method !== 'POST' && request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, POST' } });
  // Browser privacy signals: nothing is written. The page already skips the beacon then; this covers other callers.
  if (request.headers.get('Sec-GPC') === '1' || request.headers.get('DNT') === '1') return new Response(null, { status: 204, headers });
  // Crawlers and scripts that say what they are are not visitors.
  if (BOT.test(request.headers.get('User-Agent') ?? '')) return new Response(null, { status: 204, headers });
  // Only this site's own pages count (launch abuse scan, 2026-11-30). Another site's page could otherwise spend its own
  // visitors on this count with an <img>, a form or a beacon. A browser names where a request comes from in
  // Sec-Fetch-Site, which decides when present. Origin is compared only without it (an older browser): a page with
  // Referrer-Policy: no-referrer (Haul, Crumbwar) sends Origin: null on its own beacon. A browser that sends neither is counted.
  const url = new URL(request.url), site = request.headers.get('Sec-Fetch-Site'), origin = request.headers.get('Origin');
  if (site ? site !== 'same-origin' && site !== 'none' : origin && origin !== 'null' && origin !== url.origin) return new Response(null, { status: 204, headers });
  let fields = url.searchParams;
  if (request.method === 'POST') {
    // The page's beacon is a few hundred bytes. A longer body is refused before it is read in full.
    if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) return new Response(null, { status: 204, headers });
    let text;
    try { text = await readCapped(request, MAX_BODY); } catch { text = ''; /* an unreadable body counts with what the address carries */ }
    if (text === null) return new Response(null, { status: 204, headers });
    if (text) fields = new URLSearchParams(text);
  }
  // A script that loops on /r from one address is counted at most VISIT_LIMIT's rate (wrangler.jsonc) per Cloudflare
  // location. The address is the limiter's key only; it is not written anywhere. If the limiter fails, the visit counts.
  try { if (env.VISIT_LIMIT && !(await env.VISIT_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || 'local' })).success) return new Response(null, { status: 204, headers }); } catch { /* count it */ }
  // Only count a single known link. This stream has no referrer, device,
  // country, query fields or player identity. It never increments page visits.
  if (fields.has('interest')) {
    const label = fields.get('interest');
    if (request.method === 'POST' && fields.size === 1 &&
        ['party-notes', 'settings-notes', 'tester-notes'].includes(label)) {
      try { env.VISITS?.writeDataPoint({ indexes: ['interest'], blobs: [label], doubles: [1] }); }
      catch (error) { console.error(error); }
    }
    return new Response(null, { status: 204, headers });
  }
  // The referring site: what the page sent (document.referrer's host, empty for a typed or bookmarked address). Only a
  // caller that sends no ref field falls back to the Referer header; a beacon's own Referer is the page itself.
  const ref = hostOf(fields.has('ref') ? fields.get('ref') : request.headers.get('Referer') ?? '');
  const point = {
    blobs: [pageOf(fields.get('p'), topLevel), ref || 'none', sourceOf(fields.get('src')) || 'none', String(request.cf?.country ?? 'XX').slice(0, 2), deviceOf(fields.get('d'))],
    doubles: [1],
    indexes: ['visit'],
  };
  try { env.VISITS?.writeDataPoint(point); } catch (error) { console.error(error); }
  return new Response(null, { status: 204, headers });
}
