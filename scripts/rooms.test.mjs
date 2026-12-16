// The four rooms (2026-12-16): Games (/), Small games (/small/), Today (/today/) and Party (/party/) share one top bar and one
// tab bar, written in each page's own HTML so they hold their size before a script runs. These checks keep the four copies
// the same, and the Party room's parts honest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PARTY, tablesWords } from '../experiments/party/words.js';
import { model } from '../experiments/today/pulse.js';
import { NEWS } from '../experiments/today/news.js';
import { MAIN } from '../experiments/experiments/catalog.js';
import { SMALL } from '../experiments/small/catalog.js';

// rooms.js imports the site's absolute addresses, so its list is read, not imported.
const ROOMS = Object.fromEntries([...readFileSync(new URL('../experiments/all/rooms.js', import.meta.url), 'utf8').match(/export const ROOMS = \{([^}]+)\}/)[1].matchAll(/(\w+): '([^']+)'/g)].map(m => [m[1], m[2]]));
const FILE = { games: 'all', small: 'small', today: 'today', party: 'party' };
const page = room => readFileSync(new URL(`../experiments/${FILE[room]}/index.html`, import.meta.url), 'utf8');
const bars = html => html.slice(html.indexOf('<header class="top rtop">'), html.indexOf('</nav>') + 6);

test('every room has the same top bar and tab bar, with its own tab marked', () => {
  const want = bars(page('games')).replace(' aria-current="page"', '');
  for (const room of Object.keys(ROOMS)) {
    const html = page(room), mine = bars(html);
    assert.equal(mine.replace(' aria-current="page"', ''), want, `${room}: copy the bars from experiments/all/index.html`);
    assert.match(mine, new RegExp(`data-room="${room}" aria-current="page"`), `${room}: its own tab is the current one`);
    assert.deepEqual([...mine.matchAll(/<a href="([^"]+)" data-room="(\w+)"/g)].map(m => [m[2], m[1]]), Object.entries(ROOMS), room);
    assert.match(html, /href="\/all\/rooms\.css"/, room); assert.match(html, /<body class="room [\w-]+">/, room);
    assert.equal([...html.matchAll(/<h1[ >]/g)].length, 1, `${room}: one h1`);
  }
});

test('no room locks the page\'s scroll: a short phone, the List look and a page without a script still scroll', () => {
  for (const file of ['all/rooms.css', 'all/hub.css', 'small/style.css', 'today/today.css', 'party/party.css'])
    assert.doesNotMatch(readFileSync(new URL('../experiments/' + file, import.meta.url), 'utf8'), /(?:^|[\s,}])(?:html|body(?:\.[\w-]+)?)\s*\{[^}]*overflow(?:-y)?:\s*(?:hidden|clip)/, file);
});

test('a club link already sent still opens its Join card: /today/?club= goes on to the Party room', () => {
  assert.match(page('today'), /<head>[^]*<script src="\/today\/club\.js"><\/script>[^]*<link rel="stylesheet"/, 'before the page is drawn; a file, because the page\'s security policy allows no inline script');
  const script = readFileSync(new URL('../experiments/today/club.js', import.meta.url), 'utf8');
  const go = search => { let to = null; new Function('location', script)({ search, replace: url => { to = url; } }); return to; };
  assert.equal(go('?club=ABCDEFGH&src=friend'), '/party/?club=ABCDEFGH&src=friend#clubs');
  assert.equal(go('?src=friend'), null); assert.equal(go(''), null);
});

test('the Tables tile gives a score and never a name', () => {
  const t = lang => (key, vars = {}) => PARTY[lang][key].replace(/\{(\w+)\}/g, (_, k) => vars[k]), num = n => new Intl.NumberFormat('en').format(n);
  const pulse = JSON.parse(readFileSync(new URL('../experiments/kit/check/pulse.json', import.meta.url), 'utf8')), m = model(pulse);
  const names = [...pulse.boards.flatMap(b => (b && Array.isArray(b.rows) ? b.rows : [])), ...pulse.feed].map(r => r?.n).filter(n => typeof n === 'string' && n);
  for (const lang of ['en', 'tr']) { const line = tablesWords(m, 'on', t(lang), num); assert.ok(line); for (const n of names) assert.ok(!line.includes(n), `"${line}" names ${n}`); }
  const bot = model({ boards: [{ game: 'lantern-daily', daily: true, today: 0, rows: [{ n: 'Greedy bot', s: 738, b: 1 }] }] });
  assert.equal(tablesWords(bot, 'on', t('en'), num), "Beat the bot's 738 on today's river");
  assert.equal(tablesWords(model({ boards: [{ game: 'lantern', rows: [{ n: 'Rio', s: 5 }] }] }), 'on', t('en'), num), PARTY.en.tablesQuiet, 'the endless board is never quoted as today’s river');
  assert.equal(tablesWords(null, 'off', t('en'), num), PARTY.en.tablesOff); assert.equal(tablesWords(null, 'waiting', t('en'), num), '');
});

test('a news entry\'s picture is a game on the site', () => {
  const slugs = new Set([...MAIN.map(([href]) => href.split('/')[1]), ...SMALL.map(g => g.slug)]);
  for (const n of NEWS) if (n.pic) assert.ok(slugs.has(n.pic), `${n.id}: pic '${n.pic}'`);
});
