// kit/lab.js when the lab refuses or cannot be reached: the page says so, the record is kept in a bounded queue and
// sent again later, and switching recording off empties the queue. Runs lab.js in Node with a minimal page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

function page() {
  const store = (m = new Map()) => ({ getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m });
  const el = () => {
    // checkVisibility: shown unless it or a card around it has hidden set (kit/lab.js records only once a notice was shown).
    const e = { style: {}, children: [], attrs: {}, isConnected: true, textContent: '', listeners: {}, hidden: false, parent: null,
      checkVisibility() { for (let x = e; x; x = x.parent) if (x.hidden) return false; return e.isConnected; },
      append(...c) { for (const x of c) if (x && typeof x === 'object') x.parent = e; e.children.push(...c); }, remove() { e.removed = true; }, setAttribute(k, v) { e.attrs[k] = v; },
      addEventListener(t, f) { e.listeners[t] = f; }, querySelector: () => null };
    return e;
  };
  const body = el();
  const globals = {
    localStorage: store(), sessionStorage: store(),
    // ?labdebug=1: a send failure shows its line (without it, only in the console; see the quiet test below).
    location: { hostname: 'play.adamwhite.work', search: '?labdebug=1' },
    navigator: { doNotTrack: null, globalPrivacyControl: false },
    document: { ...el(), createElement: el, body, documentElement: el(), visibilityState: 'visible' },
    addEventListener() {}, innerWidth: 400,
  };
  // Node has its own navigator and localStorage getters; replace them for this test file only.
  for (const [k, value] of Object.entries(globals)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  return body;
}
// Sends are asynchronous (gzip, then the fake fetch); wait until the expected state, up to 5 s on a busy machine.
const settle = async (ready = () => true) => { for (let t = 0; t < 5000; t += 10) { await new Promise(done => setTimeout(done, 10)); if (ready()) { await new Promise(done => setTimeout(done, 30)); return; } } };
const warnings = body => body.children.filter(c => c.className === 'lab-warning' && !c.removed).map(c => c.textContent);

async function server(answers) {
  const seen = [];
  const fetch = async (_url, init) => {
    const record = JSON.parse(gunzipSync(Buffer.from(init.body)).toString());
    seen.push(record);
    const [status, error] = answers(record, seen.length);
    if (status === 'throw') throw new TypeError('Failed to fetch');
    return { status, json: async () => (error ? { error } : null) };
  };
  return { seen, fetch };
}

test('a refused record shows its reason, is queued, and is sent again once the lab accepts it', async () => {
  const body = page();
  const { lab, QUEUE_MAX } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  let fixed = false;
  const lab1 = await server(() => (fixed ? [200] : [400, 'bad game']));
  const rec = lab('cinderhill', { fetch: lab1.fetch });
  rec.notice(document.createElement('div'));
  rec.start({ ants: 1 }); rec.end('left', {});
  await settle(() => JSON.parse(localStorage.getItem('hf-lab-kit-queue') ?? '[]').length === 2);
  assert.deepEqual(warnings(body), ['Lab not recording: bad game']);
  const queued = JSON.parse(localStorage.getItem('hf-lab-kit-queue'));
  assert.deepEqual(queued.map(x => x.r.kind).sort(), ['events', 'run']);
  assert.equal(rec.sent, 0);

  // Later the lab knows the slug: the next page sends the queue when its notice is shown.
  fixed = true;
  const rec2 = lab('cinderhill', { fetch: lab1.fetch });
  rec2.notice(document.createElement('div'));
  await settle(() => rec2.sent === 2);
  assert.equal(localStorage.getItem('hf-lab-kit-queue'), null, 'queue emptied');
  assert.equal(rec2.sent, 2);
  const ids = lab1.seen.map(r => r.id);
  assert.deepEqual(new Set(ids.slice(2)), new Set(ids.slice(0, 2)), 'the same records, same ids');
  assert.ok(QUEUE_MAX >= 20);
});

test('a network failure queues too; the queue stays bounded; switching off empties it', async () => {
  const body = page();
  const { lab, QUEUE_MAX } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  const lab1 = await server(() => ['throw']);
  const rec = lab('lantern', { fetch: lab1.fetch });
  rec.notice(document.createElement('div'));
  const pause = document.createElement('div');
  rec.toggle(pause);
  for (let i = 0; i < QUEUE_MAX + 10; i++) rec.event('buy', { i });
  await settle(() => lab1.seen.length === QUEUE_MAX + 10);
  assert.deepEqual(warnings(body), ['Lab not recording: network']);
  assert.equal(body.children.find(el => el.className === 'lab-warning').style.bottom, 'calc(6px + var(--r-bar, 0px))');
  assert.equal(JSON.parse(localStorage.getItem('hf-lab-kit-queue')).length, QUEUE_MAX);

  const input = pause.children[0].children[0];
  input.checked = false; input.listeners.change();
  assert.equal(localStorage.getItem('hf-lab-kit-queue'), null);
  assert.deepEqual(warnings(body), []);
});

test('going online retries queued play on the same page only with browser storage', async () => {
  page();
  const { lab } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  const online = [];
  globalThis.addEventListener = (type, fn) => { if (type === 'online') online.push(fn); };
  let connected = false;
  const up = await server(() => connected ? [200] : ['throw']);
  lab('kit-selftest', { fetch: up.fetch, storage: { localStorage, sessionStorage } });
  assert.equal(online.length, 0);
  const rec = lab('lantern', { fetch: up.fetch });
  rec.notice(document.createElement('div'));
  rec.event('buy', { n: 1 });
  await settle(() => up.seen.length === 1);
  const key = 'hf-lab-kit-queue';
  assert.equal(JSON.parse(localStorage.getItem(key))[0].r.id, up.seen[0].id);
  connected = true;
  assert.equal(online.length, 1);
  online[0]();
  await settle(() => localStorage.getItem(key) === null);
  assert.equal(localStorage.getItem(key), null);
  assert.deepEqual(up.seen.map(r => r.id), [up.seen[0].id, up.seen[0].id]);
});

test('an inherited queue is capped before the first send, keeping the newest eligible records in order', async () => {
  for (const [count, text, keep] of [[65, '', 60], [60, 'ç'.repeat(200000), 5]]) {
    page();
    const { lab, QUEUE_BYTES } = await import(`../experiments/kit/lab.js?${Math.random()}`);
    const key = 'hf-lab-kit-queue', player = 'b'.repeat(32);
    const inherited = Array.from({ length: count }, (_, i) => ({
      r: { id: i.toString(16).padStart(32, '0'), player, game: 'lantern', at: Date.now(), data: { text } }, n: 0,
    }));
    localStorage.setItem('hf-lab-player', player);
    localStorage.setItem(key, JSON.stringify(inherited));
    const sent = [];
    const rec = lab('lantern', { fetch: async (_, init) => {
      sent.push(JSON.parse(gunzipSync(init.body)).id);
      return { status: 503, json: async () => ({ error: 'test' }) }; // a busy lab ends the round after one send
    } });
    rec.notice(document.createElement('div'));
    const kept = localStorage.getItem(key);
    assert.ok(kept.length <= QUEUE_BYTES);
    assert.deepEqual(JSON.parse(kept).map(x => x.r.id), inherited.slice(-keep).map(x => x.r.id));
    await settle(() => sent.length > 0);
    assert.deepEqual(sent, [inherited.at(-keep).r.id]);
  }
});

// 2026-12-23: Three Crowns went live before the lab knew its name. Its one queued record held back every other game's queue,
// put the warning on their pages and lost a try at each page open, while the menus still said play is recorded.
const queued = (game, i, player) => ({ r: { v: 2, id: String(i).padStart(32, '0'), player, session: 'c'.repeat(32), runId: String(i).padStart(32, 'd'), game, kind: 'run', at: Date.now(), data: {} }, n: 0 });
test('a game the lab does not know keeps its records without losing tries and does not hold back or mark another game', async () => {
  const body = page(), player = 'b'.repeat(32), key = 'hf-lab-kit-queue';
  const { lab } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  localStorage.setItem('hf-lab-player', player);
  localStorage.setItem(key, JSON.stringify([queued('newgame', 1, player), queued('newgame', 2, player), queued('lantern', 3, player)]));
  const sent = [], quiet = console.warn; console.warn = () => {};
  let known = false;
  const fetch = async (_, init) => { const r = JSON.parse(gunzipSync(init.body)); sent.push(`${r.game}:${Number(r.id)}`); return r.game === 'newgame' && !known ? { status: 400, json: async () => ({ error: 'bad game' }) } : { status: 200, json: async () => null }; };
  try {
    const rec = lab('lantern', { fetch });
    rec.notice(document.createElement('div'));
    await settle(() => rec.sent === 1);
    assert.deepEqual(sent, ['newgame:1', 'lantern:3'], 'one refusal, then the other game goes through');
    assert.deepEqual(warnings(body), [], 'no warning on a page whose own play is stored');
    assert.deepEqual(JSON.parse(localStorage.getItem(key)).map(x => [x.r.game, x.n]), [['newgame', 0], ['newgame', 0]]);
    known = true; // the lab learns the name: the next page sends both
    lab('lantern', { fetch }).notice(document.createElement('div'));
    await settle(() => localStorage.getItem(key) === null);
    assert.deepEqual(sent.slice(2), ['newgame:1', 'newgame:2']);
  } finally { console.warn = quiet; }
});

test('records refused for themselves let the rest of the queue past, and lose tries no faster than one a page', async () => {
  page();
  const player = 'b'.repeat(32), key = 'hf-lab-kit-queue', sent = [], quiet = console.warn; console.warn = () => {};
  const { lab } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  localStorage.setItem('hf-lab-player', player);
  // Six games the lab does not know, two records it does not like, then a good one.
  const q = [...[1, 2, 3, 4, 5, 6].map(i => queued(`new-${i}`, i, player)), queued('vine', 7, player), queued('vine', 8, player), queued('alibi', 9, player)];
  localStorage.setItem(key, JSON.stringify(q));
  const fetch = async (_, init) => { const r = JSON.parse(gunzipSync(init.body)); sent.push(r.game); const no = r.game.startsWith('new-') ? 'bad game' : r.game === 'vine' ? 'bad kind' : ''; return no ? { status: 400, json: async () => ({ error: no }) } : { status: 200, json: async () => null }; };
  try {
    const rec = lab('lantern', { fetch }); rec.notice(document.createElement('div'));
    await settle(() => sent.includes('alibi'));
    for (let i = 0; i < 5; i++) { rec.event('buy', { i }); await settle(() => rec.sent === i + 2); }
    assert.equal(sent.filter(g => g === 'vine').length, 2, 'each refused record is sent once a page');
    assert.equal(sent.filter(g => g.startsWith('new-')).length, 6);
    assert.deepEqual(JSON.parse(localStorage.getItem(key)).map(x => x.n), [0, 0, 0, 0, 0, 0, 1, 0]);
  } finally { console.warn = quiet; }
});

test('however many rounds a page makes, one refusal costs one try, the oldest record pays it, and a run stays in order', async () => {
  page();
  const player = 'b'.repeat(32), key = 'hf-lab-kit-queue', sent = [], quiet = console.warn; console.warn = () => {};
  const { lab } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  localStorage.setItem('hf-lab-player', player);
  const q = Array.from({ length: 12 }, (_, i) => queued('vine', i + 1, player));
  q[1].r.runId = q[0].r.runId; // two parts of one run: the second would be stored, but must not pass the first
  localStorage.setItem(key, JSON.stringify(q));
  const fetch = async (_, init) => { const r = JSON.parse(gunzipSync(init.body)); if (r.game === 'vine') sent.push(Number(r.id)); return r.game === 'vine' && Number(r.id) !== 2 ? { status: 400, json: async () => ({ error: 'bad kind' }) } : { status: 200, json: async () => null }; };
  try {
    const rec = lab('lantern', { fetch }); rec.notice(document.createElement('div'));
    for (let i = 0; i < 6; i++) { rec.event('buy', { i }); await settle(() => rec.sent === i + 1); }
    await settle(() => sent.length === 11);
    assert.deepEqual(sent, [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    assert.deepEqual(JSON.parse(localStorage.getItem(key)).map(x => x.n), [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  } finally { console.warn = quiet; }
});

test('the one-line notice, once opened, carries the page\'s own sentence after the lab\'s', async () => {
  page();
  const make = document.createElement;
  document.createElement = tag => { const e = make(tag); e.classList = { add() {}, contains: () => false }; e.dataset = {}; e.setAttribute ??= () => {}; e.replaceChildren = (...c) => { e.children = c; }; return e; };
  const { lab } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  const p = lab('thankful', { notice: 'b', also: () => 'Typed words are not recorded.' }).notice(document.createElement('div'));
  assert.equal(p.children[1].hidden, true, 'one line until it is opened');
  p.children[0].onclick();
  assert.equal(p.children[1].hidden, false); assert.match(p.children[1].textContent, /180 days\. Typed words are not recorded\. $/);
});

test('an unstyled notice is covered while the lab refuses the page, whatever the page wrote in it, and shown again after', async () => {
  page();
  const make = document.createElement;
  document.createElement = tag => { const e = make(tag); e.classList = { add() {}, contains: () => false }; e.dataset = {}; e.removeAttribute = k => { delete e.attrs[k]; }; e.replaceChildren = (...c) => { e.children = c; };
    e.attachShadow = () => (e.shadowRoot = { children: [], replaceChildren(...c) { this.children = c; } }); e.tag = tag; return e; };
  document.head = make('head');
  const { lab } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  let known = false; const quiet = console.warn; console.warn = () => {};
  const fetch = async () => (known ? { status: 200, json: async () => null } : { status: 400, json: async () => ({ error: 'bad game' }) });
  try {
    const rec = lab('lantern', { fetch, also: () => 'Typed words are not recorded.' }), p = rec.notice(document.createElement('div'));
    p.children = ['The page says it records.'];
    assert.equal(p.shadowRoot, undefined, 'nothing is covered before a refusal');
    rec.event('buy', {}); await settle(() => p.shadowRoot);
    assert.match(p.shadowRoot.children[0].textContent, /^Play is not being recorded right now\..*Typed words are not recorded\. $/);
    assert.deepEqual(p.children, ['The page says it records.'], 'the page\'s own words are not touched');
    const late = rec.notice(document.createElement('div')), toggle = rec.toggle(document.createElement('div'));
    assert.match(late.shadowRoot.children[0].textContent, /not being recorded/, 'one made after the refusal too');
    assert.equal(toggle.attrs['data-stuck'], '(not recording right now)');
    known = true; rec.event('buy', {}); await settle(() => rec.sent > 0);
    assert.deepEqual([p, late].map(n => n.shadowRoot.children.map(c => c.tag)), [['slot'], ['slot']]);
    assert.equal(toggle.attrs['data-stuck'], undefined);
  } finally { console.warn = quiet; }
});

for (const [lang, no, yes, off, on] of [
  ['en', 'Play is not being recorded right now.', 'The game lab records your play', 'not recording right now', 'Record this play for the game lab'],
  ['tr', 'Oyun şu anda kaydedilmiyor.', 'Oyun laboratuvarı dokunuşlar', 'şu anda kaydedilmiyor', 'Bu oyunu oyun laboratuvarı için kaydet'],
]) test(`the notice and the switch stop saying play is recorded while the lab refuses it, and say so again after (${lang})`, async () => {
  page();
  const make = document.createElement;
  document.createElement = tag => { const e = make(tag); e.classList = { add() {}, contains: () => false }; e.dataset = {}; e.removeAttribute = k => { delete e.attrs[k]; }; e.replaceChildren = (...c) => { e.children = c; }; return e; };
  document.getElementById = () => null; document.head = document.createElement('head');
  const { lab } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  const text = e => typeof e === 'string' ? e : e.data ?? (e.textContent || (e.children ?? []).map(text).join(''));
  let answer = [400, 'bad game'];
  const up = await server(() => answer), rec = lab('newgame', { fetch: up.fetch, notice: 'a', lang: () => lang });
  const card = document.createElement('div'), pause = document.createElement('div');
  rec.notice(card); rec.toggle(pause);
  const label = pause.children[0];
  assert.ok(text(card).includes(yes));
  rec.event('buy', {});
  await settle(() => text(card).includes(no));
  assert.ok(text(card).includes(no) && !text(card).includes(yes), text(card));
  assert.equal(label.attrs['data-stuck'], `(${off})`);
  assert.ok(label.children.includes(` ${on}`));
  answer = [503, 'busy']; rec.event('buy', {});
  await settle(() => up.seen.length === 2);
  assert.ok(text(card).includes(no), 'a busy lab says nothing about the game');
  answer = [200]; rec.event('buy', {});
  await settle(() => text(card).includes(yes));
  assert.ok(text(card).includes(yes) && !text(card).includes(no));
  assert.equal(label.attrs['data-stuck'], undefined);
  await settle(() => localStorage.getItem('hf-lab-kit-queue') === null);
  assert.equal(localStorage.getItem('hf-lab-kit-queue'), null, 'what was refused has been sent');
});

test('unrelated storage changes cost no reads and the lab switch still follows other tabs', async () => {
  page();
  const { lab } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  const listeners = [];
  globalThis.addEventListener = (type, fn) => { if (type === 'storage') listeners.push(fn); };
  const rec = lab('lantern'), host = document.createElement('div');
  rec.toggle(host);
  const control = host.children[0].children[0];
  const update = key => listeners.forEach(fn => fn({ key }));
  let reads = 0;
  const getItem = localStorage.getItem;
  localStorage.getItem = k => { reads++; return getItem(k); };
  for (let i = 0; i < 1200; i++) update(i % 2 ? 'hf-lab-kit-queue' : 'lantern-bank');
  assert.equal(reads, 0);
  localStorage.setItem('hf-lab-recording-off', '1');
  update('hf-lab-recording-off');
  assert.equal(control.checked, false);
  localStorage.removeItem('hf-lab-recording-off');
  update(null);
  assert.equal(control.checked, true);
});

test('a record the lab drops for a privacy signal is not queued but is shown', async () => {
  const body = page();
  const { lab } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  const lab1 = await server(() => [204]);
  const rec = lab('lantern', { fetch: lab1.fetch });
  rec.notice(document.createElement('div'));
  rec.start({}); rec.end('dawn', {});
  await settle(() => lab1.seen.length === 2);
  assert.deepEqual(warnings(body), ['Lab not recording: privacy-signal']);
  assert.equal(localStorage.getItem('hf-lab-kit-queue'), null);
});

test('a privacy signal without the tick says so instead of recording nothing silently; the tick clears it', async () => {
  const body = page();
  navigator.globalPrivacyControl = true;
  const { lab } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  const lab1 = await server(() => [200]);
  const rec = lab('cinderhill-battle', { fetch: lab1.fetch });
  rec.notice(document.createElement('div'));
  const pause = document.createElement('div');
  rec.toggle(pause);
  rec.start({}); rec.end('quit', {});
  await settle();
  assert.equal(lab1.seen.length, 0, 'nothing sent without the tick');
  assert.deepEqual(warnings(body), ['Lab not recording: privacy-signal (tick the switch once to record in every lab game on this device)']);
  const input = pause.children[0].children[0];
  input.checked = true; input.listeners.change();
  assert.deepEqual(warnings(body), []);
  rec.start({}); rec.end('quit', {});
  await settle(() => rec.sent === 2);
  assert.equal(rec.sent, 2);
  assert.equal(lab1.seen.length, 2, 'each record sent once');
  assert.ok(lab1.seen.every(r => r.privacyOverride === true));
  // One tick for the device (owner, 2026-11-29): another game records at once, with no tick of its own and no warning.
  const lab2 = await server(() => [200]);
  const other = lab('game-z', { fetch: lab2.fetch });
  other.notice(document.createElement('div'));
  const card = document.createElement('div'); other.toggle(card);
  assert.equal(other.on, true, 'the second game is on without its own tick');
  assert.equal(card.children[0].children[0].checked, true, 'and its switch shows ticked');
  assert.deepEqual(warnings(body), []);
  other.start({}); other.end('quit', {});
  await settle(() => other.sent === 2);
  assert.equal(lab2.seen.length, 2); assert.ok(lab2.seen.every(r => r.game === 'game-z' && r.privacyOverride === true));
  // Unticking in the second game switches the first off too, and a new page of the first stays off.
  const off = card.children[0].children[0]; off.checked = false; off.listeners.change();
  assert.equal(localStorage.getItem('hf-lab-privacy-override'), null);
  assert.equal(rec.on, false, 'the first game is off'); assert.equal(other.on, false);
  rec.start({}); rec.end('quit', {}); await settle();
  assert.equal(lab1.seen.length, 2, 'nothing more sent by the first game');
});

test('an older per-game tick still covers only its own game', async () => {
  page();
  navigator.globalPrivacyControl = true;
  localStorage.setItem('hf-lab-privacy-override:game-b', '1');
  const { lab } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  const up = await server(() => [200]);
  const b = lab('game-b', { fetch: up.fetch }), a = lab('game-a', { fetch: up.fetch });
  b.notice(document.createElement('div')); a.notice(document.createElement('div'));
  assert.equal(b.on, true); assert.equal(a.on, false, 'a game ticked before the device-wide tick does not switch the others on');
});

test('a record is queued before it is sent, so a page closed before the answer keeps it', async () => {
  page();
  const { lab } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  const rec = lab('lantern', { fetch: () => new Promise(() => {}) });
  rec.notice(document.createElement('div'));
  rec.start({}); rec.end('dawn', {});
  await settle(() => JSON.parse(localStorage.getItem('hf-lab-kit-queue') ?? '[]').length === 2);
  assert.equal(JSON.parse(localStorage.getItem('hf-lab-kit-queue')).length, 2);
});

test('a queued record from another game is not sent once recording is off for that game', async () => {
  page();
  const { lab } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  const down = await server(() => ['throw']);
  const a = lab('game-a', { fetch: down.fetch });
  a.notice(document.createElement('div')); a.start({}); a.end('left', {});
  await settle(() => JSON.parse(localStorage.getItem('hf-lab-kit-queue') ?? '[]').length === 2);
  // The player now sends a privacy signal and has not ticked game-a; game-b is ticked.
  navigator.globalPrivacyControl = true;
  localStorage.setItem('hf-lab-privacy-override:game-b', '1');
  const up = await server(() => [200]);
  const b = lab('game-b', { fetch: up.fetch });
  b.notice(document.createElement('div'));
  await settle(() => localStorage.getItem('hf-lab-kit-queue') === null);
  assert.equal(up.seen.filter(r => r.game === 'game-a').length, 0, 'game-a records never sent');
  assert.equal(localStorage.getItem('hf-lab-kit-queue'), null, 'and dropped from the queue');

  // Same for a game whose events were switched off.
  navigator.globalPrivacyControl = false;
  const c = lab('game-c', { fetch: down.fetch });
  c.notice(document.createElement('div')); c.start({}); c.end('left', {});
  await settle(() => JSON.parse(localStorage.getItem('hf-lab-kit-queue') ?? '[]').length === 2);
  localStorage.setItem('hf-lab-events-off:game-c', '1');
  const b2 = lab('game-b', { fetch: up.fetch });
  b2.notice(document.createElement('div'));
  await settle(() => localStorage.getItem('hf-lab-kit-queue') === null);
  assert.equal(up.seen.filter(r => r.game === 'game-c').length, 0, 'game-c records never sent');
});

test('an expired queued record is removed without being sent', async () => {
  page();
  const { lab, QUEUE_DAYS } = await import(`../experiments/kit/lab.js?${Math.random()}`);
  const old = { r: { v: 2, id: 'a'.repeat(32), player: 'b'.repeat(32), session: 'c'.repeat(32), runId: 'd'.repeat(32), game: 'game-a', kind: 'run', at: Date.now() - (QUEUE_DAYS + 1) * 86400000, data: {} }, n: 0 };
  const worn = { r: { ...old.r, id: 'e'.repeat(32), at: Date.now() }, n: 99 };
  localStorage.setItem('hf-lab-kit-queue', JSON.stringify([old, worn]));
  const up = await server(() => [200]);
  const a = lab('game-a', { fetch: up.fetch });
  a.notice(document.createElement('div'));
  await settle(() => localStorage.getItem('hf-lab-kit-queue') === null);
  await settle();
  assert.equal(up.seen.length, 0, 'nothing expired or worn out was sent');
  assert.equal(localStorage.getItem('hf-lab-kit-queue'), null, 'expired records are removed from storage');
});

// At most two sends at once per page (2026-11-29: one phone sent ~13 records within 3 s and the lab's counters answered
// four of them 503). Loaded from source so the hung-send test can shorten the 30 s timeout.
const SOURCE = readFileSync(new URL('../experiments/kit/lab.js', import.meta.url), 'utf8');
const load = (source = SOURCE) => import(`data:text/javascript;base64,${Buffer.from(source + `\n//${Math.random()}`).toString('base64')}`);
function slowLab(ms, hang = () => false) {
  const seen = [];
  let now = 0, most = 0;
  const fetch = async (_url, init) => {
    const record = JSON.parse(gunzipSync(Buffer.from(init.body)).toString());
    seen.push(record); now++; most = Math.max(most, now);
    if (hang(record, seen.length)) return new Promise(() => {});
    await new Promise(done => setTimeout(done, ms));
    now--;
    return { status: 200, json: async () => null };
  };
  return { seen, fetch, most: () => most };
}

test('twelve records made at once are sent at most two at a time, all of them, each run in order', async () => {
  page();
  const { lab } = await load();
  const up = slowLab(40);
  const rec = lab('lantern', { fetch: up.fetch });
  rec.notice(document.createElement('div'));
  // A run in several parts (game events past MAX_BYTES spill into parts) and records between runs: 12 at once.
  const big = 'x'.repeat(4000);
  rec.start({});
  for (let i = 0; i < 60; i++) rec.event('big', { i, big });
  rec.end('dawn', {});
  const ofRun = JSON.parse(localStorage.getItem('hf-lab-kit-queue')).length;
  for (let i = 0; i < 12 - ofRun; i++) rec.event('buy', { i });
  const made = JSON.parse(localStorage.getItem('hf-lab-kit-queue')).length;
  assert.equal(made, 12, 'twelve records made');
  await settle(() => rec.sent === 12);
  assert.equal(rec.sent, 12, 'all twelve delivered');
  assert.equal(new Set(up.seen.map(r => r.id)).size, 12, 'each once');
  assert.equal(localStorage.getItem('hf-lab-kit-queue'), null, 'queue emptied');
  assert.ok(up.most() <= 2, `at most two sends at once, saw ${up.most()}`);
  assert.equal(up.most(), 2, 'and two do go together');
  const parts = up.seen.filter(r => r.kind === 'run' && r.data.outcome !== 'between-runs').map(r => r.data.part);
  assert.ok(parts.length >= 2, 'the run has several parts');
  assert.deepEqual(parts, parts.map((_, i) => i), 'parts arrive in order');
});

test('a hung send gives its place up after the timeout, and the records behind it still go', async () => {
  page();
  assert.equal(SOURCE.split('30000').length, 2, 'the 30 s send timeout is still the one 30000 in lab.js');
  const source = SOURCE.replace('30000', '300');
  const { lab } = await load(source);
  const up = slowLab(10, (_r, n) => n <= 2); // the first two sends never answer
  const rec = lab('lantern', { fetch: up.fetch });
  rec.notice(document.createElement('div'));
  for (let i = 0; i < 4; i++) rec.event('buy', { i });
  await settle(() => up.seen.length >= 2);
  await new Promise(done => setTimeout(done, 100));
  assert.equal(up.seen.length, 2, 'the others wait while both places are taken');
  assert.equal(JSON.parse(localStorage.getItem('hf-lab-kit-queue')).length, 4, 'all four are queued meanwhile');
  await settle(() => rec.sent >= 2);
  assert.deepEqual(up.seen.slice(2, 4).map(r => r.data.events[0].data.i).sort(), [2, 3], 'the two behind the hung sends go after the timeout');
  await settle(() => localStorage.getItem('hf-lab-kit-queue') === null);
  // The lab answering again sends the queue: the two hung records once more, and nothing twice.
  assert.deepEqual(up.seen.map(r => r.data.events[0].data.i).sort(), [0, 0, 1, 1, 2, 3], 'each record posted once after the timeout');
  assert.equal(rec.sent, 4);
});

// Held answers: a fake lab whose every answer the test gives by hand.
function handLab() {
  const calls = [];
  const fetch = (_url, init) => new Promise(answer => calls.push({ r: JSON.parse(gunzipSync(Buffer.from(init.body)).toString()), answer }));
  return { calls, fetch };
}
const until = async (ready, ms = 3000) => { for (let t = 0; t < ms && !ready(); t += 5) await new Promise(done => setTimeout(done, 5)); assert.ok(ready()); };

for (const phase of ['upload', 'drain']) test(`online during a failing ${phase} retries once after it settles`, async () => {
  page();
  const { lab } = await load(), up = handLab(), key = 'hf-lab-kit-queue';
  let online;
  globalThis.addEventListener = (type, fn) => { if (type === 'online') online = fn; };
  const rec = lab('lantern', { fetch: up.fetch });
  rec.notice(document.createElement('div'));
  rec.event('buy');
  await until(() => up.calls.length === 1);
  if (phase === 'drain') {
    up.calls[0].answer({ status: 503 });
    await until(() => warnings(document.body).length);
    online();
    await until(() => up.calls.length === 2);
  }
  const count = up.calls.length;
  online(); online();
  rec.event('later'); // a new upload after going online must not hold the retry back
  await until(() => up.calls.length === count + 1);
  assert.notEqual(up.calls[count].r.id, up.calls[0].r.id);
  up.calls[count - 1].answer({ status: 503 });
  await until(() => up.calls.length === count + 2);
  assert.equal(up.calls.at(-1).r.id, up.calls[0].r.id);
  up.calls.at(-1).answer({ status: 503 });
  up.calls[count].answer({ status: 503 });
  await until(() => JSON.parse(localStorage.getItem(key))[0].n === count);
  await settle();
  assert.equal(up.calls.length, count + 2, 'a failed retry waits for another trigger');
});

test('two recorders on one page share the two places', async () => {
  page();
  const { lab } = await load();
  const up = handLab();
  const a = lab('game-a', { fetch: up.fetch }), b = lab('game-b', { fetch: up.fetch });
  a.notice(document.createElement('div')); b.notice(document.createElement('div'));
  a.event('x'); a.event('y'); b.event('x'); b.event('y');
  await until(() => up.calls.length === 2);
  await new Promise(done => setTimeout(done, 50));
  assert.equal(up.calls.length, 2, 'two posts at once for the whole page');
  up.calls[0].answer({ status: 200 });
  await until(() => up.calls.length === 3);
});

test('a record waiting for a place is not sent once recording is switched off, even if switched on again', async () => {
  page();
  const { lab } = await load();
  const up = handLab();
  const rec = lab('lantern', { fetch: up.fetch });
  rec.notice(document.createElement('div'));
  const card = document.createElement('div'); rec.toggle(card);
  rec.event('a'); rec.event('b'); rec.event('c');
  await until(() => up.calls.length === 2);
  // Off, then on again before a place opens: c was made before the switch-off and stays unsent.
  const input = card.children[0].children[0]; input.checked = false; input.listeners.change();
  input.checked = true; input.listeners.change();
  assert.equal(rec.on, true);
  up.calls[0].answer({ status: 200 }); up.calls[1].answer({ status: 200 });
  await new Promise(done => setTimeout(done, 80));
  assert.deepEqual(up.calls.map(c => c.r.data.events[0].type).sort(), ['a', 'b'], 'c is never posted');
});

test('recording opt-out survives quota errors', async () => {
  for (const permanent of [false, true]) {
    page();
    const { lab } = await load(), up = await server(() => [200]);
    const rec = lab('game-a', { fetch: up.fetch }), card = document.createElement('div');
    rec.notice(card); rec.toggle(card);
    localStorage.setItem('hf-lab-player', 'a'.repeat(32));
    const write = localStorage.setItem;
    localStorage.setItem = (key, value) => {
      if (key === 'hf-lab-recording-off' && (permanent || localStorage.getItem('hf-lab-player'))) throw new DOMException('full', 'QuotaExceededError');
      write(key, value);
    };
    const input = card.children[1].children[0]; input.checked = false; input.listeners.change();
    assert.equal(rec.on, false);
    assert.equal(input.checked, false);
    assert.equal(localStorage.getItem('hf-lab-recording-off'), permanent ? null : '1');
    rec.start(); rec.end('dawn');
    await settle();
    assert.equal(up.seen.length, 0);
  }
});

test('another tab cannot send or continue a run revoked by the recording switch', async () => {
  page();
  const { lab } = await load(), other = await load(), up = handLab();
  const a = lab('game-a', { fetch: up.fetch }), b = other.lab('game-b', { fetch: up.fetch });
  const card = document.createElement('div'); a.notice(card); b.notice(card); b.toggle(card);
  a.event('first'); a.event('second'); a.event('revoked'); a.start({ revoked: true });
  await until(() => up.calls.length === 2);
  const input = card.children[2].children[0]; input.checked = false; input.listeners.change();
  input.checked = true; input.listeners.change();
  up.calls.forEach(c => c.answer({ status: 200 }));
  a.end('revoked');
  a.start({ fresh: true }); a.end('fresh');
  await until(() => up.calls.length >= 4);
  assert.deepEqual(up.calls.slice(2).map(c => c.r.data.outcome ?? 'events').sort(), ['events', 'fresh']);
  assert.notEqual(up.calls[0].r.player, up.calls[2].r.player);
});

test('switching off retires the open run and starts a new recording session', async () => {
  page();
  const { lab } = await load(), up = await server(() => [200]);
  const rec = lab('game-a', { fetch: up.fetch }), card = document.createElement('div');
  rec.notice(card); rec.toggle(card);
  rec.start(); rec.end('complete');
  await until(() => rec.sent === 2);
  const complete = up.seen.find(r => r.data.outcome === 'complete');
  rec.start({ old: true });
  document.visibilityState = 'hidden'; document.listeners.visibilitychange();
  document.visibilityState = 'visible'; document.listeners.visibilitychange();
  await until(() => rec.sent === 3);
  assert.deepEqual(up.seen[2].data.sofar.start, { old: true });
  const input = card.children[1].children[0]; input.checked = false; input.listeners.change();
  input.checked = true; input.listeners.change();
  rec.end('revoked');
  rec.start({ fresh: true }); rec.end('fresh');
  await until(() => rec.sent === 5);
  assert.ok(!up.seen.some(r => r.data.outcome === 'revoked'));
  const fresh = up.seen.find(r => r.data.outcome === 'fresh');
  for (const key of ['player', 'session', 'runId']) assert.notEqual(fresh[key], complete[key], key);
  assert.deepEqual(fresh.data.start, { fresh: true });
});

test('a record accepted while the notice showed still goes when the page swaps in a detached notice', async () => {
  page();
  const { lab } = await load();
  const up = handLab();
  const rec = lab('lantern', { fetch: up.fetch });
  rec.notice(document.createElement('div'));
  rec.event('a'); rec.event('b'); rec.event('c');
  // Like Haul at a run's end: the notice is replaced by one built detached, so the recorder is no longer noticed.
  const detached = document.createElement('div'); detached.append = (...c) => c.forEach(x => { x.isConnected = false; });
  rec.notice(detached);
  assert.equal(rec.on, false);
  await until(() => up.calls.length === 2);
  up.calls[0].answer({ status: 200 }); up.calls[1].answer({ status: 200 });
  await until(() => up.calls.length === 3);
  assert.deepEqual(up.calls.map(c => c.r.data.events[0].type).sort(), ['a', 'b', 'c'], 'c, made before the swap, is posted');
});

test('a drained record that answers after the timeout is settled by that answer; a lab reason named "gone" still counts a try', async () => {
  page();
  const source = SOURCE.replace('30000', '100');
  const { lab } = await load(source);
  const old = { r: { v: 2, id: 'a'.repeat(32), player: 'b'.repeat(32), session: 'c'.repeat(32), runId: 'd'.repeat(32), game: 'game-a', kind: 'run', at: Date.now(), data: { events: [{ type: 'q' }] } }, n: 0 };
  const next = { r: { ...old.r, id: 'f'.repeat(32) }, n: 0 };
  localStorage.setItem('hf-lab-player', old.r.player);
  localStorage.setItem('hf-lab-kit-queue', JSON.stringify([old, next]));
  const up = handLab();
  const rec = lab('game-a', { fetch: up.fetch });
  rec.notice(document.createElement('div'));
  await until(() => up.calls.length === 1);
  await new Promise(done => setTimeout(done, 200)); // past the timeout
  assert.equal(JSON.parse(localStorage.getItem('hf-lab-kit-queue'))[0].n, 0, 'giving up waiting is not a failed try');
  assert.equal(up.calls.length, 1, 'the drain still sends one at a time');
  up.calls[0].answer({ status: 200 });
  await until(() => up.calls.length === 2); // the late 200 lets the drain go on to the next record
  assert.equal(up.calls[1].r.id, next.r.id);
  up.calls[1].answer({ status: 200 });
  await until(() => localStorage.getItem('hf-lab-kit-queue') === null);

  localStorage.setItem('hf-lab-kit-queue', JSON.stringify([old]));
  const rec2 = lab('game-a', { fetch: up.fetch });
  rec2.notice(document.createElement('div'));
  await until(() => up.calls.length === 3);
  up.calls[2].answer({ status: 503, json: async () => ({ error: 'gone' }) });
  await until(() => JSON.parse(localStorage.getItem('hf-lab-kit-queue'))[0].n === 1);
  // Nothing was released twice (the late answer came after the place was given up): three new records start two posts.
  rec2.event('x'); rec2.event('y'); rec2.event('z');
  await until(() => up.calls.length === 5);
  await new Promise(done => setTimeout(done, 50));
  assert.equal(up.calls.length, 5, 'still two at a time');
});

test('a stalled retry leaves its id queued, lets another run through and retries on the next success', async () => {
  page();
  const { lab } = await load(SOURCE.replace('30000', '150'));
  const player = 'b'.repeat(32), key = 'hf-lab-kit-queue';
  const [old, next] = ['a', 'c'].map(c => ({ r: { id: c.repeat(32), runId: c.repeat(32), player, game: 'game-a', kind: 'run', at: Date.now() }, n: 0 }));
  localStorage.setItem('hf-lab-player', player);
  localStorage.setItem(key, JSON.stringify([old, next]));
  const up = slowLab(1, (_, n) => n === 1);
  const rec = lab('game-a', { fetch: up.fetch });
  rec.notice(document.createElement('div'));
  await until(() => rec.sent === 1);
  assert.deepEqual(up.seen, [old.r, next.r]);
  assert.deepEqual(JSON.parse(localStorage.getItem(key)), [old]);
  rec.event('x');
  await until(() => localStorage.getItem(key) === null);
  assert.equal(up.seen.length, 4);
  assert.deepEqual(up.seen[3], old.r);
});

test('a drained record that hangs gives its place up after the timeout', async () => {
  page();
  const { lab } = await load(SOURCE.replace('30000', '1000'));
  const old = { r: { v: 2, id: 'a'.repeat(32), player: 'b'.repeat(32), session: 'c'.repeat(32), runId: 'd'.repeat(32), game: 'game-a', kind: 'run', at: Date.now(), data: { events: [{ type: 'q' }] } }, n: 0 };
  localStorage.setItem('hf-lab-player', old.r.player);
  localStorage.setItem('hf-lab-kit-queue', JSON.stringify([old]));
  const up = handLab();
  const rec = lab('game-a', { fetch: up.fetch });
  rec.notice(document.createElement('div'));
  await until(() => up.calls.length === 1);
  await new Promise(done => setTimeout(done, 1100)); // past the timeout
  rec.event('x'); rec.event('y'); rec.event('z');
  await until(() => up.calls.length === 3, 800); // well before x's own timeout could free a place
  await new Promise(done => setTimeout(done, 50));
  assert.equal(up.calls.length, 3, 'both places are free for new records, and only two go');
});

test('the kit self-test storage cannot consume genuine queued play', async () => {
  page();
  const storage = { localStorage, sessionStorage };
  page();
  const { lab } = await load(), down = await server(() => ['throw']), up = await server(() => [200]);
  const game = lab('game-a', { fetch: down.fetch }); game.notice(document.createElement('div')); game.event('genuine');
  await settle(() => down.seen.length === 1);
  const before = new Map(localStorage.m);
  const selftest = lab('kit-selftest', { fetch: up.fetch, storage }), card = document.createElement('div');
  selftest.notice(card); selftest.toggle(card); selftest.event('synthetic');
  await settle(() => selftest.sent > 0);
  const input = card.children[1].children[0]; input.checked = false; input.listeners.change();
  assert.deepEqual(up.seen.map(r => r.game), ['kit-selftest']);
  assert.deepEqual(localStorage.m, before);
});

test('switching off in one recorder stops the waiting sends of another on the page', async () => {
  page();
  const { lab } = await load();
  const up = handLab();
  const a = lab('game-a', { fetch: up.fetch }), b = lab('game-b', { fetch: up.fetch });
  a.notice(document.createElement('div')); b.notice(document.createElement('div'));
  const card = document.createElement('div'); a.toggle(card);
  a.event('a1'); a.event('a2'); b.event('b1');
  await until(() => up.calls.length === 2);
  const input = card.children[0].children[0]; input.checked = false; input.listeners.change(); input.checked = true; input.listeners.change();
  up.calls[0].answer({ status: 200 }); up.calls[1].answer({ status: 200 });
  await new Promise(done => setTimeout(done, 80));
  assert.deepEqual(up.calls.map(c => c.r.data.events[0].type).sort(), ['a1', 'a2'], 'b1 is never posted');
});

test('for a player without the debug flag a send failure is quiet and still queued; the privacy notice still shows', async () => {
  const body = page();
  location.search = '';
  const logged = [], warnBefore = console.warn;
  console.warn = (...a) => logged.push(a.join(' '));
  try {
    const { lab } = await import(`../experiments/kit/lab.js?${Math.random()}`);
    const lab1 = await server(() => [503, 'busy']);
    const rec = lab('lantern', { fetch: lab1.fetch });
    rec.notice(document.createElement('div'));
    rec.start({}); rec.end('dawn', {});
    await settle(() => JSON.parse(localStorage.getItem('hf-lab-kit-queue') ?? '[]').length === 2);
    assert.deepEqual(warnings(body), []);
    assert.ok(logged.some(l => l === 'Lab not recording: busy'), logged.join('|'));
    // A privacy signal is a notice to the player, not a failure.
    const body2 = page();
    location.search = '';
    navigator.globalPrivacyControl = true;
    const { lab: lab2 } = await import(`../experiments/kit/lab.js?${Math.random()}`);
    lab2('lantern', { fetch: lab1.fetch }).notice(document.createElement('div'));
    assert.deepEqual(warnings(body2), ['Your browser asks sites not to track, so play is not recorded here.']);
  } finally { console.warn = warnBefore; }
});

test('the recording notice links to this site’s privacy section and the browser warning follows language', async () => {
  const body = page();
  location.search = '';
  document.documentElement.lang = 'tr';
  navigator.doNotTrack = '1';
  const { lab, ENDPOINT } = await import('../experiments/kit/lab.js');
  const rec = lab('lantern', { lang: () => document.documentElement.lang });
  const notice = rec.notice(document.createElement('div'));
  assert.equal(notice.children[1].href, '/about/#gizlilik');
  assert.deepEqual(warnings(body), ['Tarayıcın sitelerden seni takip etmemelerini istiyor, bu yüzden burada oyun kaydedilmiyor.']);
  document.documentElement.lang = 'en';
  rec.retext();
  assert.deepEqual(warnings(body), ['Your browser asks sites not to track, so play is not recorded here.']);
  assert.equal(rec.notice(document.createElement('div')).children[1].href, '/about/#privacy');
  assert.equal(ENDPOINT, 'https://human.adamwhite.work/lab/api/linked');
});

test('story game menus and feedback previews link to this site’s privacy section', () => {
  for (const path of ['glance/src/ui/app.ts', 'murmur/src/ui/app.ts', 'murmur/src/ui/feedback.ts',
    'pass/src/ui/app.ts', 'pass/src/ui/feedback.ts', 'rope/src/ui/game.ts', 'stairwell/src/ui/lab.ts', 'watch/src/watch/ui/exporting.tsx']) {
    const page = readFileSync(new URL(`../games/${path}`, import.meta.url), 'utf8');
    assert.doesNotMatch(page, /human\.adamwhite\.work\/lab\/privacy|\bPRIVACY_URL\b/, path);
    assert.ok(page.includes('/about/#privacy'), path);
  }
});

test('the story game offer points to Pocket Picnic Party and its warning has no old-domain link', () => {
  const shelf = readFileSync(new URL('../games/watch/src/games.ts', import.meta.url), 'utf8');
  for (const slug of ['glance', 'murmur', 'pass', 'rope', 'stairwell', 'watch']) {
    assert.ok(shelf.includes(`href: 'https://pocketpicnic.party/${slug}/'`), slug);
  }
  const gate = readFileSync(new URL('../games/watch/src/shared/CastMenu.tsx', import.meta.url), 'utf8').split('function CastStartGate')[1];
  assert.doesNotMatch(gate, /human\.adamwhite\.work|play\.adamwhite\.work/);
});

test('a room without its own notice records only after a game has shown one on this device, never when off', async () => {
  const visit = async prepare => {
    page(); prepare?.();
    const { lab } = await load(), up = slowLab(1), rec = lab('small', { fetch: up.fetch, afterNotice: true, trace: false });
    rec.start({}); rec.end('night-done', {});
    await new Promise(done => setTimeout(done, 60));
    return up.seen.map(record => record.kind).sort();
  };
  const known = () => localStorage.setItem('hf-lab-player', 'a'.repeat(32));
  assert.deepEqual(await visit(), [], 'a new visitor');
  assert.deepEqual(await visit(known), ['events', 'run'], 'a player who saw a game\'s notice');
  assert.deepEqual(await visit(() => { known(); localStorage.setItem('hf-lab-recording-off', '1'); }), [], 'recording switched off');
  assert.deepEqual(await visit(() => { known(); navigator.globalPrivacyControl = true; }), [], 'a privacy signal');
  assert.equal(document.body.children.length, 0, 'no line over the tabs');
});

test('switching off during compression prevents both a direct POST and a queued retry', async t => {
  const Gzip = CompressionStream;
  for (const retry of [false, true]) {
    page();
    const { lab } = await load(), up = await server(() => [200]);
    const started = Promise.withResolvers(), release = Promise.withResolvers();
    t.mock.method(globalThis, 'CompressionStream', function (format) {
      const gzip = new Gzip(format);
      return { writable: gzip.writable, readable: gzip.readable.pipeThrough(new TransformStream({
        async transform(chunk, controller) { started.resolve(); await release.promise; controller.enqueue(chunk); },
      })) };
    });
    if (retry) {
      const player = 'a'.repeat(32);
      localStorage.setItem('hf-lab-player', player);
      localStorage.setItem('hf-lab-kit-queue', JSON.stringify([{ r: { id: 'queued', player, game: 'lantern', at: Date.now() }, n: 0 }]));
    }
    const rec = lab('lantern', { fetch: up.fetch });
    rec.notice(document.createElement('div'));
    const toggle = rec.toggle(document.createElement('div')).children[0];
    if (!retry) rec.event('buy', { n: 1 });
    await started.promise;
    toggle.checked = false;
    toggle.listeners.change();
    release.resolve();
    await settle();
    assert.equal(up.seen.length, 0, retry ? 'queued retry' : 'direct send');
    assert.equal(localStorage.getItem('hf-lab-kit-queue'), null);
    t.mock.restoreAll();
  }
});

test('Pocket keeps the open marker for the UI and records it only under the click-time recording identity', async () => {
  page();
  const code = readFileSync(new URL('../experiments/small/main.js', import.meta.url), 'utf8');
  const remember = code.split('// Recorded when the player comes back:')[1].split('\n}, true);')[0].split('\n').slice(1).join('\n');
  const consume = code.split('  let back = null;')[1].split('  // Back from a game')[0];
  const click = new Function('rec', 'slug', 'where', 'at', 'fresh', 'set', remember);
  const draw = new Function('rec', 'let back = null;' + consume + 'return back;');
  const up = await server(() => [200]);
  const { lab } = await load();
  const pocket = () => lab('small', { fetch: up.fetch, afterNotice: true, trace: false });
  const player = 'a'.repeat(32), enable = id => {
    localStorage.removeItem('hf-lab-recording-off');
    localStorage.setItem('hf-lab-player', id);
  };
  const open = () => click(pocket(), 'vine', 'deck', 1, true, []);
  localStorage.setItem('hf-lab-recording-off', '1');
  open();
  enable(player);
  assert.equal(draw(pocket()).slug, 'vine', 'the UI gets the return even while the click is ineligible');
  open();
  enable('b'.repeat(32));
  draw(pocket());
  open();
  assert.equal(draw(pocket()).slug, 'vine');
  assert.equal(draw(pocket()), null, 'consumed once');
  await settle(() => up.seen.length >= 1);
  assert.deepEqual(up.seen.map(r => r.data.events[0]), [
    { t: 0, type: 'open', data: { slug: 'vine', where: 'deck', i: 1, fresh: true } },
  ]);
  const about = readFileSync(new URL('../experiments/about/index.html', import.meta.url), 'utf8');
  assert.match(about, /game openings, shuffles, shares and completions/);
  assert.match(about, /oyun açma, karıştırma, paylaşma ve Bu Gecenin Üçlüsü’nü tamamlama/);
});

test('records between runs past BETWEEN_MAX are counted, and the count goes out once when it grows (2026-12-04)', async () => {
  page();
  assert.equal(SOURCE.split('BETWEEN_MAX = 500').length, 2, 'the cap is 500 in lab.js');
  const { lab } = await load(SOURCE.replace('BETWEEN_MAX = 500', 'BETWEEN_MAX = 3'));
  const up = slowLab(1);
  const rec = lab('lantern', { fetch: up.fetch });
  rec.notice(document.createElement('div'));
  for (let i = 0; i < 8; i++) rec.event('setting', { name: `k${i}`, from: '0', to: '1' });
  const between = () => up.seen.filter(r => r.data?.outcome === 'between-runs');
  await settle(() => between().length >= 3);
  assert.equal(between().length, 3, 'three sent, five dropped');
  rec.start({}); rec.end('left', {});
  await settle(() => between().length >= 4);
  const notes = between().filter(r => r.data.events[0].type === 'between-dropped');
  assert.equal(notes.length, 1, 'one record names the drop');
  assert.deepEqual(notes[0].data.events[0].data, { n: 5 });
  rec.start({}); rec.end('left', {});
  // Round twenty-two: the cap counts per gap between runs, so after a run the next three go out again and the fourth is dropped.
  const sent0 = between().filter(r => r.data.events[0].type === 'setting').length;
  for (let i = 9; i < 13; i++) rec.event('setting', { name: `k${i}`, from: '0', to: '1' });
  await settle(() => between().filter(r => r.data.events[0].type === 'setting').length >= sent0 + 3);
  assert.equal(between().filter(r => r.data.events[0].type === 'setting').length, sent0 + 3, 'a new gap between runs sends up to the cap again');
  rec.start({}); rec.end('left', {});
  await settle(() => between().filter(r => r.data.events[0].type === 'between-dropped').length >= 2);
  const again = between().filter(r => r.data.events[0].type === 'between-dropped');
  assert.equal(again.length, 2, 'a start with no new drop sends nothing; a new drop sends the new total');
  assert.deepEqual(again[1].data.events[0].data, { n: 6 });
});

// lab-7rr (2026-12-02): a daily link started play and hid the menu, then the notice went onto the hidden menu; the run
// was recorded with no notice in sight. Recording now waits until a notice has been shown (laid out and not hidden).
test('nothing is recorded while the notice has never been shown; a run begun behind it stays dark (lab-7rr)', async () => {
  page();
  const { lab } = await load();
  const up = await server(() => [200]);
  const queue = () => JSON.parse(localStorage.getItem('hf-lab-kit-queue') ?? '[]');
  // Night Bells before the fix: play starts at load, then the notice goes onto the menu card, which is hidden.
  const bells = lab('night-bells', { fetch: up.fetch }), menu = document.createElement('div');
  bells.start({ daily: 'd' }); menu.hidden = true; bells.notice(menu);
  bells.event('daily-finished', { score: 3 }); bells.end('lost', { score: 3 });
  assert.equal(bells.on, false, 'not on while the notice was never shown');
  // The player is back on the menu: the notice is shown now, but the run begun behind it is still not sent.
  menu.hidden = false; assert.equal(bells.on, true, 'on once the notice is shown');
  bells.start({ daily: 'd' }); bells.end('won', { score: 9 });
  await settle(() => up.seen.length >= 2);
  assert.deepEqual(up.seen.map(r => r.kind).sort(), ['events', 'run']);
  assert.equal(up.seen.find(r => r.kind === 'run').data.summary.score, 9, 'only the run started after the notice was shown');
  assert.equal(queue().length, 0);
  // Shown once, it stays shown for the page load: a run started from the menu, which hides it, records.
  menu.hidden = true; bells.start({}); bells.end('won', { score: 1 });
  await settle(() => up.seen.length >= 4);
  assert.equal(up.seen.filter(r => r.kind === 'run').length, 2);
});

test('a game that starts play before its notice records when the notice is in sight, not when it is hidden (lab-7rr)', async () => {
  page();
  const { lab } = await load();
  const up = await server(() => [200]);
  // Podwire and Splitlight start at load and put the notice in their footer, which is shown during play.
  const shown = lab('night-podwire', { fetch: up.fetch });
  shown.start({ plate: 1 }); shown.notice(document.createElement('div')); shown.end('won', {});
  await settle(() => up.seen.length >= 2);
  assert.deepEqual(up.seen.map(r => r.game + ':' + r.kind).sort(), ['night-podwire:events', 'night-podwire:run']);
  const hidden = lab('night-bells', { fetch: up.fetch }), card = document.createElement('div'); card.hidden = true;
  hidden.start({}); hidden.notice(card); card.hidden = false; hidden.end('won', {});
  await new Promise(done => setTimeout(done, 300));
  assert.equal(up.seen.filter(r => r.game === 'night-bells').length, 0, 'started behind a hidden notice: dark to its end');
});
