// The daily share card (experiments/kit/daycard.js) and its share path (shareText, dayShare in kit/share.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dayCard, dayLabel, starMarks, CARD_GAMES, MARKS, UNITS, MAX_MARKS, MAX_CARD, SITE, cardWords, siteOf } from '../experiments/kit/daycard.js';
import { shareText, dayShare } from '../experiments/kit/share.js';

const GAMES = Object.keys(CARD_GAMES);
const UNIT_KEYS = Object.keys(UNITS.en);
const EMOJI = Object.values(MARKS);

test('the card from the brief: name and day, the marks and the tally, the link', () => {
  assert.equal(dayCard({ game: 'wild-pour', day: '2026-12-01', marks: ['hit', 'hit', 'near', 'miss'], score: { n: 3, of: 4 } }),
    '🥛 Pour · Daily pour · Dec 1\n🟦🟦🟨⬜ 3/4\nhttps://play.adamwhite.work/today/?src=friend');
  assert.equal(dayCard({ game: 'flock', day: '2026-11-30', marks: starMarks(0), score: { lost: true, of: 3 } }),
    '🐑 Night Flock · Daily evening · Nov 30\n☆☆☆ X/3\nhttps://play.adamwhite.work/today/?src=friend');
  assert.equal(dayCard({ game: 'night-bells', day: '2026-11-24', marks: ['hit'], parts: [{ n: 12, unit: 'rings' }, { n: 4, unit: 'together' }] }),
    '🔔 Night Bells · Daily peal · Nov 24\n🟦 · 12 rings · 4 together\nhttps://play.adamwhite.work/today/?src=friend');
});

test('a card made on the second host links to the second host; any other origin gets the first host', () => {
  assert.equal(siteOf('https://pocketpicnic.party'), 'https://pocketpicnic.party');
  assert.equal(siteOf('https://play.adamwhite.work'), SITE);
  for (const other of [undefined, 'null', 'http://pocketpicnic.party', 'https://pocketpicnic.party.evil.com', 'https://evil-pocketpicnic.party', 'https://www.pocketpicnic.party', 'https://html-classic.itch.zone', 'http://localhost:8080'])
    assert.equal(siteOf(other), SITE, String(other));
  const had = Object.getOwnPropertyDescriptor(globalThis, 'location');
  try {
    Object.defineProperty(globalThis, 'location', { value: { origin: 'https://pocketpicnic.party' }, configurable: true, writable: true });
    assert.equal(dayCard({ game: 'wild-pour', day: '2026-12-01', marks: ['hit'], score: { n: 1, of: 4 } }), '🥛 Pour · Daily pour · Dec 1\n🟦 1/4\nhttps://pocketpicnic.party/today/?src=friend');
  } finally {
    if (had) Object.defineProperty(globalThis, 'location', had); else delete globalThis.location;
  }
});

test('Turkish: the title, the day and the units', () => {
  const card = dayCard({ game: 'harvest', day: '2026-12-01', lang: 'tr', marks: starMarks(2), score: { n: 2, of: 3 }, parts: [{ n: 41, unit: 'wheat' }] });
  assert.equal(card, '🌾 Hasat Sabahı · Bugünün tarlası · 1 Ara\n⭐⭐☆ 2/3 · 41 buğday\nhttps://play.adamwhite.work/today/?src=friend');
  assert.equal(dayLabel('2026-02-09', 'tr'), '9 Şub');
  assert.equal(cardWords('tr').share, 'Bugünü paylaş');
  assert.equal(cardWords('de').share, 'Share today', 'a language with no table gets English');
  for (const game of GAMES) assert.ok(CARD_GAMES[game].tr && CARD_GAMES[game].en, `${game} has both titles`);
  for (const lang of ['en', 'tr']) assert.deepEqual(Object.keys(UNITS[lang]).sort(), [...UNIT_KEYS].sort());
});

test('the day is read from its digits, never moved by a time zone, and a bad day gives no card', () => {
  assert.equal(dayLabel('2026-01-01'), 'Jan 1');
  assert.equal(dayLabel('2026-12-31'), 'Dec 31');
  assert.equal(dayLabel('2000-02-29'), 'Feb 29');
  assert.equal(dayLabel('2024-02-29', 'tr'), '29 Şub');
  for (const bad of ['', '2026-02-30', '2026-02-29', '1900-02-29', '2026-04-31', '2026-13-01', '2026-12-00', '2026-1-1', 'Dec 1', null, 20261201]) {
    assert.equal(dayLabel(bad), '');
    assert.equal(dayCard({ game: 'vine', day: bad }), '', `no card for day ${bad}`);
  }
  assert.equal(dayCard({ game: 'lantern', day: '2026-12-01' }), '', 'a game with no title here gives no card');
});

test('every card fits one post at its worst, in both languages', () => {
  const worst = { marks: Array(40).fill('hit'), score: { n: 99, of: 99 }, parts: [{ n: 999999999, unit: 'together' }, { n: 999999999, unit: 'photos' }], link: '/' + 'a'.repeat(60) };
  for (const game of GAMES) for (const lang of ['en', 'tr']) {
    const card = dayCard({ game, day: '2026-09-30', lang, ...worst });
    assert.ok(card.length <= MAX_CARD, `${game} ${lang}: ${card.length} UTF-16 units`);
    assert.equal(card.split('\n')[1].split(MARKS.hit).length - 1, MAX_MARKS, 'marks are cut at MAX_MARKS');
  }
});

// No spoilers by construction: whatever a game hands over, the card holds only its own words, the closed marks, whole
// numbers and the site's link. A string from the game (a position, a move, an answer) never reaches it.
test('nothing a game passes in reaches the card except marks, whole numbers and a plain path', () => {
  const leak = 'CRANE e4 B7 route:3>5>2';
  const bad = dayCard({
    game: 'grapevine', day: '2026-12-01',
    marks: ['hit', leak, 'e4', 'toString', '__proto__', 7, null, { hit: 1 }, 'miss'],
    score: { n: leak, of: 3 }, parts: [{ n: 12, unit: leak }, { n: '12', unit: 'rings' }, { n: 2.5, unit: 'points' }, { n: -1, unit: 'points' }, { n: 5, unit: 'rings', extra: leak }],
    link: `https://evil.example/${leak}`,
  });
  assert.equal(bad, '🍇 Grapevine · Daily village · Dec 1\n🟦⬜ · 5 rings\nhttps://play.adamwhite.work/today/?src=friend');
  assert.equal(dayCard({ game: 'vine', day: '2026-12-01', score: { n: 4, of: 3 } }).split('\n').length, 2, 'more stars than there are gives no tally');
  for (const link of ['//evil.example/x', '/today/?answer=crane', '/a//b', 'today', '/TODAY/']) {
    assert.ok(dayCard({ game: 'vine', day: '2026-12-01', marks: ['hit'], link }).endsWith(`${SITE}/today/?src=friend`), `link ${link} falls back to /today/`);
  }
  assert.ok(dayCard({ game: 'vine', day: '2026-12-01', marks: ['hit'], link: '/vine/' }).endsWith(`${SITE}/vine/?src=friend`), 'a plain path is kept');

  // Random inputs: the second line is only marks, digits, X, / and · and the units' own words.
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const any = () => [() => Math.floor(rnd() * 200) - 20, () => rnd() * 50, () => leak, () => String(Math.floor(rnd() * 9)), () => null, () => Object.keys(MARKS)[Math.floor(rnd() * 5)], () => UNIT_KEYS[Math.floor(rnd() * UNIT_KEYS.length)]][Math.floor(rnd() * 7)]();
  const allowed = lang => new RegExp(`^(?:${[...[...EMOJI, ...Object.values(UNITS[lang]), 'X', '/', ' ', '·'].map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), '[0-9]'].join('|')})*$`, 'u');
  for (let i = 0; i < 3000; i++) {
    const lang = rnd() < 0.5 ? 'en' : 'tr', game = GAMES[i % GAMES.length];
    const card = dayCard({ game, day: '2026-12-01', lang, marks: Array.from({ length: Math.floor(rnd() * 30) }, any), score: rnd() < 0.3 ? { lost: rnd() < 0.5 || any(), n: any(), of: any() } : { n: any(), of: any() }, parts: Array.from({ length: Math.floor(rnd() * 4) }, () => ({ n: any(), unit: any() })), link: any() });
    const lines = card.split('\n');
    assert.equal(lines[0], `${CARD_GAMES[game].icon} ${CARD_GAMES[game][lang]} · ${dayLabel('2026-12-01', lang)}`);
    assert.equal(lines.at(-1), `${SITE}/today/?src=friend`);
    assert.ok(lines.length === 2 || allowed(lang).test(lines[1]), `card ${i}: ${JSON.stringify(lines[1])}`);
    assert.ok(!card.includes('CRANE') && !card.includes('e4') && card.length <= MAX_CARD);
  }
});

// Each daily that shows the button passes its own game key and the game's own day, and builds the card inside the tap.
test('the dailies call the card with their own key', () => {
  const uses = {
    grapevine: 'experiments/grapevine/index.html', harvest: 'experiments/harvest/main.js', flock: 'experiments/flock/main.js', vine: 'experiments/vine/main.js',
    'night-bells': 'experiments/small/night-bells/main.js', 'wild2-face-shift': 'experiments/small/wild2-face-shift/main.js', 'wild-pour': 'experiments/small/wild-pour/main.js',
    sling: 'experiments/sling/main.js',
  };
  assert.deepEqual(Object.keys(uses).sort(), [...GAMES].sort());
  for (const [game, file] of Object.entries(uses)) {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.match(src, new RegExp(`dayCard\\(\\{ ?game: ?'${game}'`), `${file} builds the ${game} card`);
    assert.doesNotMatch(src.match(/dayCard\(\{[^\n]*/)[0], /fetch\(|sendBeacon/, `${file}: no network call in the card`);
  }
});

test('shareText: the share sheet with the card alone, else the clipboard; never throws', async () => {
  const card = dayCard({ game: 'vine', day: '2026-12-01', marks: starMarks(3), score: { n: 3, of: 3 } });
  const nav = value => Object.defineProperty(globalThis, 'navigator', { value, configurable: true, writable: true });
  const before = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    let sent = null; nav({ share: async data => { sent = data; } });
    assert.equal(await shareText(card), 'shared'); assert.deepEqual(sent, { text: card }, 'the text alone, its link inside it');
    nav({ share: async () => { throw Object.assign(new Error('closed'), { name: 'AbortError' }); } });
    assert.equal(await shareText(card), 'cancelled');
    let copied = ''; nav({ clipboard: { writeText: async t => { copied = t; } } });
    assert.equal(await shareText(card), 'copied'); assert.equal(copied, card, 'the whole card is copied, not only its link');
    nav({ share: async () => { throw new Error('not allowed'); }, clipboard: { writeText: async t => { copied = `fallback ${t}`; } } });
    assert.equal(await shareText(card), 'copied', 'a refused share sheet falls back to the clipboard'); assert.equal(copied, `fallback ${card}`);
    nav({ clipboard: { writeText: async () => { throw new Error('denied'); } } });
    assert.equal(await shareText(card), 'failed');
    nav({});
    assert.equal(await shareText(card), 'failed');

    // dayShare: the button's words, hidden off a daily, the card made inside the tap, "Copied" after a copy.
    const button = { hidden: false, style: {}, dataset: {}, textContent: '', listeners: [], addEventListener(type, fn) { this.listeners.push(fn); } };
    let made = 0, told = null; nav({ clipboard: { writeText: async t => { copied = t; } } });
    const day = dayShare(button, () => { made++; return card; }, { lang: () => 'tr', done: how => { told = how; } });
    day.show(false); assert.equal(button.hidden, true); assert.equal(button.style.display, 'none'); assert.equal(made, 0, 'nothing is made until a tap');
    day.show(true); assert.equal(button.hidden, false); assert.equal(button.style.display, ''); assert.equal(button.textContent, 'Bugünü paylaş');
    await button.listeners[0]();
    assert.equal(made, 1); assert.equal(copied, card); assert.equal(told, 'copied'); assert.equal(button.textContent, 'Kopyalandı'); assert.equal(button.dataset.shared, 'copied');
    day.show(true); assert.equal(button.textContent, 'Bugünü paylaş', 'the next end card has the button\'s own words');
    const empty = dayShare(button, () => '', {}); told = null; await button.listeners[1](); assert.equal(told, null, 'no card, no share');
    void empty;
  } finally {
    if (before) Object.defineProperty(globalThis, 'navigator', before); else delete globalThis.navigator;
  }
});
