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
import { iconUrl } from '../experiments/all/icons.js';
import { picnicSelection, privacyHref } from '../experiments/all/site.js';

// rooms.js imports the site's absolute addresses, so its list is read, not imported.
const ROOMS = Object.fromEntries([...readFileSync(new URL('../experiments/all/rooms.js', import.meta.url), 'utf8').match(/export const ROOMS = \{([^}]+)\}/)[1].matchAll(/(\w+): '([^']+)'/g)].map(m => [m[1], m[2]]));
const FILE = { games: 'all', small: 'small', today: 'today', party: 'party' };
const page = room => readFileSync(new URL(`../experiments/${FILE[room]}/index.html`, import.meta.url), 'utf8');
const bars = html => html.slice(html.indexOf('<header class="top rtop">'), html.indexOf('</nav>') + 6);
const source = path => readFileSync(new URL('../experiments/' + path, import.meta.url), 'utf8');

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

test('room scripts are external and the same Party popper is present before script runs', () => {
  for (const room of Object.keys(ROOMS)) {
    const html = page(room);
    assert.ok([...html.matchAll(/<script\b([^>]*)>/g)].every(([, attrs]) => /\bsrc="/.test(attrs)), room);
    const icon = bars(html).match(/data-room="party"[^>]*>(<svg.*?<\/svg>)/)?.[1];
    assert.match(icon, /viewBox="0 0 24 24"[^>]*aria-hidden="true".*m3 21 4-12 8 8/);
  }
  assert.match(page('games'), /<script type="module" src="\/all\/site\.js" data-preload-game>/);
  assert.match(source('all/site.js'), /const p = '\/all\/previews\/lantern'/);
  assert.doesNotMatch(source('all/rooms.css'), /\.rbrand::after\s*\{/);
  assert.match(source('all/mark.svg'), /#9ad1c4/i, 'the app mark keeps its teal rule');
});

test('Picnic owns the badge dialog and reserves its count width before the sheet loads', () => {
  assert.match(page('games'), /id="badgeChip"[^>]+aria-controls="badgeSheet"/);
  assert.match(page('games'), /<dialog [^>]*id="badgeSheet"/);
  assert.match(source('all/hub.css'), /#badgeCount\s*\{[^}]*min-width: 7ch/);
  for (const file of ['all/rooms.js', 'all/extras.js']) {
    assert.doesNotMatch(source(file), /badgeSheet|badgeChip|openBadges|#badges/);
  }
});

test('Settings keeps the privacy link available in its footer even if the recording controls fail', () => {
  const settings = source('all/extras.js');
  assert.doesNotMatch(settings, /rec\.append\(link\)|t\('privacy'\)/);
  assert.match(settings, /\['privacy', '\/about\/' \+ \(tr \? '#gizlilik' : '#privacy'\)\]/);
});

test('the room language form invites discussion in English and Turkish', () => {
  const top = source('all/top.js');
  assert.match(top, /discuss: 'Tell us more about the language on Discord'/);
  assert.match(top, /discuss: "Discord'da bu dil hakkında daha çok şey anlat"/);
  assert.match(top, /discord\.textContent = say\(\)\.discuss/);
});

test('Party has a river card and Play link before the network answers', () => {
  assert.match(page('party'), /<section id="river" class="river" aria-labelledby="h-river">\s*<div class="river-card"><div class="river-copy"><h2 id="h-river">[^<]+<\/h2><\/div><a class="river-go" href="\/lantern\/">/);
  assert.doesNotMatch(source('today/river.js'), /box\.hidden\s*=/);
  assert.doesNotMatch(page('party'), /What is on right now/);
  assert.equal(privacyHref('tr'), '/about/#gizlilik');
  assert.equal(privacyHref('en'), '/about/#privacy');
});

test('Picnic reads tab state and lets the explicit URL override it', () => {
  const state = { 'hub:picnic:who': 'online', 'hub:picnic:game': 'haul', 'hub:picnic:look': 'list' };
  const read = key => state[key];
  assert.deepEqual(picnicSelection('', null, read), { who: 'online', slug: 'haul', look: 'list', explicitGame: false, explicitWho: false });
  assert.equal(picnicSelection('', 'kitchen', read).who, 'all', 'an entry of the whole list is not opened in a later filter');
  assert.deepEqual(picnicSelection('?who=all&g=kitchen', 'exile', read), { who: 'all', slug: 'kitchen', look: 'list', explicitGame: true, explicitWho: true });
});

test('the header keeps the site’s full accessible name and puts the English ember before party', () => {
  assert.match(bars(page('games')), /aria-label="Pocket Picnic Party"><span id="brand">Pocket Picnic <span class="brand-dot" aria-hidden="true"><\/span><span class="brand-tail">Party<\/span>/);
  assert.deepEqual([...bars(page('games')).matchAll(/class="rname">([^<]+)/g)].map(m => m[1]), ['pocket', 'picnic', 'daily', 'party']);
});

test('each game on the strips and in the sticker book has a shared icon', () => {
  for (const slug of [...MAIN.map(([href]) => href.split('/')[1]), ...SMALL.map(g => g.slug)]) {
    assert.match(iconUrl(slug), /^data:image\/svg\+xml;base64,/, slug);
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
  assert.equal(tablesWords(bot, 'on', t('en'), num), "The bot's 738 on today's river");
  assert.equal(tablesWords(model({ boards: [{ game: 'lantern', rows: [{ n: 'Rio', s: 5 }] }] }), 'on', t('en'), num), PARTY.en.tablesQuiet, 'the endless board is never quoted as today’s river');
  assert.equal(tablesWords(null, 'off', t('en'), num), PARTY.en.tablesOff); assert.equal(tablesWords(null, 'waiting', t('en'), num), '');
});

test('a news entry\'s picture is a game on the site', () => {
  const slugs = new Set([...MAIN.map(([href]) => href.split('/')[1]), ...SMALL.map(g => g.slug)]);
  for (const n of NEWS) if (n.pic) assert.ok(slugs.has(n.pic), `${n.id}: pic '${n.pic}'`);
});
