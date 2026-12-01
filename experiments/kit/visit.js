// The anonymous visit count (launch-scale, 2026-11-30). One beacon per page load to /r on this site:
//
//   <script type="module" src="/kit/visit.js"></script>
//
// It sends the page's path (the Worker keeps its first segment only), the referring site's hostname (never the full
// address), a campaign token from the page address (?src=hn, li, x, gt, rd, dc, wa or friend; the Worker counts anything
// else as "other") and a coarse device class from the viewport width. No id, no cookie, no storage. Nothing is sent under
// Do Not Track or Global Privacy Control, in a copy on another site (window.PORTAL), on a local development host, or
// in an automated browser. src/visit.mjs writes the count; scripts/referrals.mjs reads it.
const send = () => {
  try {
    if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1') return;
    if (typeof window.PORTAL === 'string' && window.PORTAL) return;
    if (navigator.webdriver) return;
    const host = location.hostname;
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host) || host.endsWith('.localhost')) return;
    if (typeof navigator.sendBeacon !== 'function') return;
    let ref = '';
    try { if (document.referrer) ref = new URL(document.referrer).hostname; } catch {}
    const w = innerWidth, d = w < 600 ? 'phone' : w < 1024 ? 'tablet' : 'desktop';
    const src = new URLSearchParams(location.search).get('src') ?? '';
    // A form body is a simple request: no preflight, and the Worker reads it as URLSearchParams.
    navigator.sendBeacon('/r', new URLSearchParams({ p: location.pathname, ref, src: src.slice(0, 20), d }));
  } catch {}
};
// Once per page load, also when the module is imported twice.
if (!window.__visitSent) { window.__visitSent = true; send(); }
