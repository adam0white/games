// Clubs moved to the Party room (2026-12-16); links already sent (/today/?club=CODE) still open their Join card.
// A file and not an inline script: this page's Content-Security-Policy (_headers) allows none. It runs before the page is drawn.
{ const q = new URLSearchParams(location.search); if (q.get('club')) location.replace('/party/' + location.search + '#clubs'); }
