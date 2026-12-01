// The anonymous visit count (launch-scale, 2026-11-30). experiments/kit/visit.js sends one beacon per page load to /r;
// this writes one Analytics Engine data point (dataset play_visits, worker-settings.mjs) and answers 204. A point holds
// five short labels and nothing else: the page's first path segment, the referring site's hostname, a campaign token
// from a fixed list, the country Cloudflare derives, and a coarse device class. No id, no cookie, no address, no full
// URL, no user agent. scripts/referrals.mjs reads the counts.

// Campaign tokens a shared link may carry as ?src=. Anything else is counted as "other" (coordinator, 2026-11-30).
export const SOURCES = ['hn', 'gt', 'li', 'friend', 'x', 'rd', 'dc', 'wa'];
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
  return /^[a-z0-9.-]{1,100}$/.test(host) && host.includes('.') ? host : 'other';
}

export const sourceOf = value => { const s = String(value ?? '').toLowerCase(); return SOURCES.includes(s) ? s : (s ? 'other' : ''); };
export const deviceOf = value => DEVICES.includes(value) ? value : 'unknown';

export async function visit(request, env, topLevel = null) {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (request.method !== 'POST' && request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, POST' } });
  // Browser privacy signals: nothing is written. The page already skips the beacon then; this covers other callers.
  if (request.headers.get('Sec-GPC') === '1' || request.headers.get('DNT') === '1') return new Response(null, { status: 204, headers });
  // Crawlers and scripts that say what they are are not visitors.
  if (BOT.test(request.headers.get('User-Agent') ?? '')) return new Response(null, { status: 204, headers });
  let fields = new URL(request.url).searchParams;
  if (request.method === 'POST') {
    try {
      const text = (await request.text()).slice(0, 1024);
      if (text) fields = new URLSearchParams(text);
    } catch { /* an unreadable body counts with what the address carries */ }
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
