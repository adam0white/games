// What the site answers for an address it does not have, and the two files search engines ask for. Built by the
// Worker (src/worker.mjs), not files in dist/: dist/ has nothing at its top level but folders.
//   notFound(request)  the "not here" page: the root page's look (/all/hub.css), English or Turkish, status 404, noindex
//   sitemap()          /sitemap.xml: the root, the homes, /today/, /party/, /about/, every main game, experiment and small game,
//                      read from the catalogs so a new or removed game changes it with no edit here; noindex pages left out
//   robots(site)       /robots.txt: everything may be crawled; names the sitemap (none on the unannounced second host)
import { SITE_NAME } from '../experiments/all/site.js';
import { ALL_HOME, EXPERIMENTS, MAIN, SMALL_HOME } from '../experiments/experiments/catalog.js';
import { SMALL } from '../experiments/small/catalog.js';

const PLAY = 'https://play.adamwhite.work';
const WORDS = {
  en: { title: 'Page not found', lead: 'This page isn’t here.', sub: 'The address may be old or mistyped. The games are still a tap away.', root: 'Pick a game', small: 'Small games' },
  tr: { title: 'Sayfa bulunamadı', lead: 'Bu sayfa burada yok.', sub: 'Adres eski ya da yanlış yazılmış olabilir. Oyunlar bir dokunuş uzakta.', root: 'Bir oyun seç', small: 'Küçük oyunlar' },
};

// ?lang=en or ?lang=tr wins; otherwise the browser's first language that is English or Turkish; otherwise English.
// The page has no script, so a language picked on the site (kit:lang in the browser's storage) is not seen here.
export function langOf(request) {
  const url = new URL(request.url), asked = url.searchParams.get('lang');
  if (asked === 'en' || asked === 'tr') return asked;
  // Highest weight first (a stable sort keeps the header's order among equals); q=0 means "not this one".
  const ranked = (request.headers.get('Accept-Language') || '').split(',').map(part => {
    const [tag, ...params] = part.trim().split(';'), q = params.map(x => /^\s*q=([\d.]+)\s*$/.exec(x)).find(Boolean);
    return { code: tag.trim().slice(0, 2).toLowerCase(), q: q ? Number(q[1]) : 1 };
  }).filter(entry => entry.q > 0).sort((a, b) => b.q - a.q);
  return ranked.find(entry => entry.code === 'tr' || entry.code === 'en')?.code ?? 'en';
}

// A request a person's browser makes for a page: GET or HEAD, asking for HTML, with no dotted or hidden part and no
// file extension other than .html. Anything else (a script, an image, a scanner's file probe) keeps the short answer.
export function wantsPage(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  if (!/\btext\/html\b/.test(request.headers.get('Accept') || '')) return false;
  const parts = new URL(request.url).pathname.split('/').filter(Boolean).map(part => { try { return decodeURIComponent(part); } catch { return '.'; } });
  if (parts.some(part => /^[.@]/.test(part))) return false;
  const last = parts.at(-1) || '';
  return !last.includes('.') || /\.html?$/i.test(last);
}

export function notFoundHtml(lang) {
  const w = WORDS[lang] ?? WORDS.en, name = SITE_NAME[lang] ?? SITE_NAME.en;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#0b0d14">
<title>${w.title} · ${name}</title>
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/all/mark.svg" type="image/svg+xml">
<link rel="stylesheet" href="/all/hub.css">
</head>
<body>
<header class="top">
  <div class="title">
    <p class="brand">${name}</p>
    <h1>${w.lead}</h1>
    <p>${w.sub}</p>
  </div>
</header>
<main class="lost">
  <nav aria-label="${w.title}">
    <a href="${ALL_HOME}">${w.root}</a>
    <a href="${SMALL_HOME}">${w.small}</a>
  </nav>
</main>
</body>
</html>
`;
}

export const NOT_FOUND_HEADERS = Object.freeze({
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex',
  'X-Content-Type-Options': 'nosniff',
  // No script, no frames; the stylesheet and icons come from this site.
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  Vary: 'Accept, Accept-Language',
});

export function notFound(request) {
  const lang = langOf(request);
  return new Response(request.method === 'HEAD' ? null : notFoundHtml(lang), { status: 404, headers: { ...NOT_FOUND_HEADERS, 'Content-Language': lang } });
}

// Listed pages whose own HTML asks search engines to stay away (<meta name="robots" content="noindex">); the sitemap
// leaves them out. scripts/notfound.test.mjs reads every listed page and fails when this list and the pages differ.
export const NOINDEX = Object.freeze(['/cinderhill/', '/exile/', '/crumbwar/']);

// Every page the site lists, root first. Small games are all listed: an archived game leaves the catalog (archive/).
export function listedPaths() {
  const paths = [ALL_HOME, SMALL_HOME, '/today/', '/party/', '/about/', ...MAIN.map(([href]) => href), ...EXPERIMENTS.map(([href]) => href), ...SMALL.map(game => game.href)];
  return [...new Set(paths.filter(path => /^\/(?:[a-z0-9-]+\/)*$/.test(path)))];
}
export function sitemapPaths() {
  return listedPaths().filter(path => !NOINDEX.includes(path));
}

export const SITEMAP_TYPE = 'application/xml; charset=utf-8';
export function sitemap() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapPaths().map(path => `  <url><loc>${PLAY}${path}</loc></url>`).join('\n')}
</urlset>
`;
}

// site: the origin whose sitemap to name, or null for none (the second host while it is unannounced: crawling stays
// allowed so a crawler can read its X-Robots-Tag: noindex, and nothing points it at a list of pages).
export function robots(site = PLAY) {
  return site ? `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n` : 'User-agent: *\nAllow: /\n';
}
