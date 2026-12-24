// The anonymous visit count (launch-scale, 2026-11-30). One beacon per page load to /r on this site:
//
//   <script type="module" src="/kit/visit.js"></script>
//
// It sends the first segment of the page's path ("/small/" for /small/night-sand/), the referring site's hostname (never
// the full address), a campaign token from the page address (?src=hn, li, x, gt, rd, dc, wa, friend, or a playtest channel tag (docs/playtest/lantern-links.md); anything else
// leaves the browser as "other") and a coarse device class from the viewport width. The Worker checks the same again. No id, no cookie, no storage. Nothing is sent under
// Do Not Track or Global Privacy Control, in a copy on another site (window.PORTAL), on a local development host, or
// in an automated browser or one opened with ?labRunSource=agent (docs/agent-play.md). src/visit.mjs writes the count; scripts/referrals.mjs reads it.
// The Worker's list (SOURCES in src/visit.mjs); scripts/visit-client.test.mjs keeps the two equal.
const SOURCES = ['hn', 'gt', 'li', 'friend', 'x', 'rd', 'dc', 'wa', 'fw', 'itch', 'itb', 'pmg', 'wg', 'dmg', 'cg', 'jam', 'home'];
const send = () => {
  try {
    if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1') return;
    if (typeof window.PORTAL === 'string' && window.PORTAL) return;
    if (navigator.webdriver || new URLSearchParams(location.search).get('labRunSource') === 'agent') return;
    const host = location.hostname;
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host) || host.endsWith('.localhost')) return;
    let ref = '';
    try { if (document.referrer) ref = new URL(document.referrer).hostname; } catch {}
    const w = innerWidth, d = w < 600 ? 'phone' : w < 1024 ? 'tablet' : 'desktop';
    const raw = (new URLSearchParams(location.search).get('src') ?? '').toLowerCase();
    const src = SOURCES.includes(raw) ? raw : raw ? 'other' : '';
    const first = location.pathname.split('/').filter(Boolean)[0];
    // A form body is a simple request: no preflight, and the Worker reads it as URLSearchParams.
    fetch('/r', {
      method: 'POST', body: new URLSearchParams({ p: first ? `/${first}/` : '/', ref, src, d }),
      keepalive: true, referrerPolicy: 'no-referrer', credentials: 'omit',
    }).catch(() => {});
  } catch {}
};
// Once per page load, also when the module is imported twice.
if (!window.__visitSent) { window.__visitSent = true; send(); }
