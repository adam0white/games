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
const send = interest => {
  try {
    if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1') return;
    if (typeof window.PORTAL === 'string' && window.PORTAL) return;
    if (navigator.webdriver || new URLSearchParams(location.search).get('labRunSource') === 'agent') return;
    const host = location.hostname;
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host) || host.endsWith('.localhost')) return;
    if (interest) {
      // Honor the site's recording switch, including a change on this page.
      // If browser storage is blocked, skip this optional count.
      if (localStorage.getItem('hf-lab-recording-off') === '1') return;
      fetch('/r', { method: 'POST', body: new URLSearchParams({ interest }),
        keepalive: true, referrerPolicy: 'no-referrer', credentials: 'omit' }).catch(() => {});
      return;
    }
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
// The public catalogue is under /party/. Don't turn opening a card index
// into a second Party visit. Count the deliberate click before Access instead.
// Nothing in this path reads the link address, tester marker or player id.
function linkClick(e) {
  if (!e.isTrusted || e.defaultPrevented || e.button !== (e.type === 'auxclick' ? 1 : 0)) return;
  const link = e.target.closest?.('a[data-interest]');
  if (link && ['party-notes', 'settings-notes', 'tester-notes'].includes(link.dataset.interest)) send(link.dataset.interest);
}

// Once per page load, also when the module is imported twice.
if (!window.__visitSent) {
  window.__visitSent = true;
  if (!location.pathname.startsWith('/party/notes/')) send();
  if (/^\/(?:party|today|small)?\/?(?:index\.html)?$/.test(location.pathname) || location.pathname.startsWith('/party/notes/')) {
    document.addEventListener?.('click', linkClick);
    document.addEventListener?.('auxclick', linkClick);
  }
}
