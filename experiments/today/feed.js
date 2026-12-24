// The Atom feed (RFC 4287) of news.js, served at /feed.xml by src/worker.mjs. Pure: no page, no network.
export const FEED_TYPE = 'application/atom+xml; charset=utf-8';
// The entry ids below keep the old name: a reader knows an entry by its id, and a new one would show them all again.
const SITE = 'https://pocketpicnic.party';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export function atom(news, { site = SITE } = {}) {
  const items = [...news].sort((a, z) => z.at.localeCompare(a.at));
  const updated = items[0]?.at ?? '2026-11-30T00:00:00Z';
  const entry = n => `  <entry>
    <id>tag:play.adamwhite.work,2026:news/${esc(n.id)}</id>
    <title>${esc(n.title.en)}</title>
    <updated>${esc(n.at)}</updated>
    <link rel="alternate" type="text/html" href="${esc(site + n.href)}"/>
    <summary>${esc(n.text.en)}</summary>
  </entry>`;
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en">
  <id>${site}/feed.xml</id>
  <title>New at Pocket Picnic Party</title>
  <subtitle>New games and changes to the browser games.</subtitle>
  <link rel="self" type="application/atom+xml" href="${site}/feed.xml"/>
  <link rel="alternate" type="text/html" href="${site}/party/#news"/>
  <author><name>Pocket Picnic Party</name></author>
  <updated>${esc(updated)}</updated>
${items.map(entry).join('\n')}
</feed>
`;
}
