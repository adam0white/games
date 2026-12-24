// Play recording for the game lab. A small hand-written client for the lab's linked endpoint
// (POST https://human.adamwhite.work/lab/api/linked, gzip JSON envelope v2), the same wire format that
// @adam0white/lab-client 0.5.19 sends. Why not the lab client itself: see README.md.
//
//   const rec = lab('lantern');
//   rec.notice(menuCard);          the recording notice; nothing is recorded or sent before it has been shown (lab-7rr)
//   rec.toggle(pauseCard);         the "Record this play" switch the notice points to
//   lab('lantern', { lang })       optional: the page's own language, e.g. `lang` from kit/i18n.js words(); the notice,
//                                  the Privacy link and the switch then follow it (English and Turkish, from WORDS below)
//                                  and change when the page switches language. Without it they are in English.
//   rec.start({ night: 3 });       a run begins
//   rec.event('buy', { pack });    a choice, a purchase; outside a run it is sent at once as its own record
//   rec.end('dawn', { embers });   the run ends with an outcome and a small summary; this sends it
//
// Besides the game's own events, a page that shows the notice records how it is played, for every game with no work
// in the game: an input trace (pointer down, move and up as fractions of the viewport, moves at most 20 a second while
// pressed and 5 while hovering; keys by their key code, and only "a key was pressed" inside a text field; taps on
// buttons by their label), page hide, show, focus and resize, frame times every 10 s during a run, page errors and
// unhandled rejections (the error's kind, such as TypeError, and up to four stack frames with addresses cut to their path;
// never the message, which can quote what a player typed), and a coarse device class and the viewport size. All of it goes in the run's `trace`. Input made outside a run (a menu, the end card) is kept, bounded,
// and goes with the next run, never alone. A long run is sent in numbered parts (`part`, the same runId, the last one
// has `final: true` and `parts`), so nothing is cut off; a part is sent when its buffer passes PART_BYTES of JSON
// (never on a timer), when the page is hidden, and when the run ends. A short run is still one run record.
//
// Every call returns at once and never throws. A record the lab refuses (any answer but 200), or that cannot be sent,
// goes into a small queue in localStorage (QUEUE_MAX records, QUEUE_BYTES of JSON, QUEUE_DAYS old at most) and a small
// line on the page says "Lab not recording: <reason>". The queue is sent again on page open, on going online and after the next
// record the lab accepts, so play is kept if the lab is fixed later. Switching recording off empties the queue.
// Storage keys are the lab client's own on this origin, so the off switch is the same switch other lab
// games on play.adamwhite.work use, and the player id is the one they use.
export const ENDPOINT = 'https://human.adamwhite.work/lab/api/linked';
// The channel tags of the link a page was opened with: { src, via } from ?src= and ?via=, each 1-10 letters or ''. The first
// channel a browser arrives from is kept once in localStorage kit:src (friend.js CHANNEL; first touch, never overwritten): an
// invite's own tag, or for a friend's link (src=friend) the via it carries. friend.js withSrc adds it to links this browser
// shares as via=. Here and not in friend.js because this file is loaded alone (scripts/lab-client.test.mjs) and imports nothing.
// HOME_SRC ('home', 2026-12-08) is the start_url tag of a game's web app manifest: a launch from the home screen. It is recorded in env.src
// like any tag, but it is not a channel, so it is never kept as the browser's first channel and never travels as via=.
export const HOME_SRC = 'home';
export function noteArrival(href = globalThis.location?.href, store = globalThis.localStorage) {
  const tag = v => { const t = String(v ?? '').toLowerCase(); return /^[a-z]{1,10}$/.test(t) ? t : ''; };
  let tags = { src: '', via: '' };
  try { const q = new URL(href).searchParams; tags = { src: tag(q.get('src')), via: tag(q.get('via')) }; } catch { return tags; }
  const channel = tags.src === 'friend' ? tags.via : tags.src;
  try { if (channel && channel !== 'friend' && channel !== HOME_SRC && !store.getItem('kit:src')) store.setItem('kit:src', channel); } catch { /* storage blocked */ }
  return tags;
}
// The notice names the switch itself rather than where it is: pages put the switch on a pause card, a settings card
// or beside the notice, so "in the pause menu" was not true on every page. Every page that shows the notice also
// calls rec.toggle(). The Turkish has not been read by a native speaker.
export const PRIVACY = '/about/#privacy';
export const PRIVACY_TR = '/about/#gizlilik';
export const WORDS = {
  en: { notice: 'The game lab records play, links it to other lab play on this device, and keeps it for 180 days. To stop it, untick “Record this play for the game lab”.', privacy: 'Privacy', href: PRIVACY, toggle: 'Record this play for the game lab', noTracking: 'Your browser asks sites not to track, so play is not recorded here.', stuck: 'Play is not being recorded right now. It stays on this device, to be sent later.', stuckShort: 'not recording right now' },
  tr: { notice: 'Oyun laboratuvarı oyunu kaydeder, bu cihazdaki diğer laboratuvar oyunlarıyla ilişkilendirir ve 180 gün saklar. Durdurmak için “Bu oyunu oyun laboratuvarı için kaydet” işaretini kaldır.', privacy: 'Gizlilik', href: PRIVACY_TR, toggle: 'Bu oyunu oyun laboratuvarı için kaydet', noTracking: 'Tarayıcın sitelerden seni takip etmemelerini istiyor, bu yüzden burada oyun kaydedilmiyor.', stuck: 'Oyun şu anda kaydedilmiyor. Daha sonra gönderilmek üzere bu cihazda tutuluyor.', stuckShort: 'şu anda kaydedilmiyor' },
};
// Notice styles for an owner pick before the public launch (2026-11-30; draft, not chosen). '' is the notice above,
// unchanged and the default. A page opts in with lab(slug, { notice: 'a' }); `?notice=a|b|c` on any page overrides it
// for a preview, and `?notice=0` forces the default. Each style says what is recorded, that it is linked across lab
// games on this device and kept 180 days, links the privacy page, and turns recording off in one tap on the notice
// itself (the same switch as rec.toggle()). The privacy-signal line is unchanged in every style.
//   a  shorter words, then "Privacy · Turn off" as inline links
//   b  a one-line chip: "Play is recorded for the game lab ▸ · Turn off"; a tap on the words opens the rest
//   c  the notice leads with the switch itself: "[x] Recording: the game lab records ..."
export const NOTICE_STYLES = ['a', 'b', 'c'];
// Owner pick 2026-12-01: style b, and a styled notice goes quiet once this device has seen one QUIET_AFTER times
// (counted once a page load in localStorage NOTICE_SEEN, shared by every kit page; agent and automated runs do not
// count). Quiet is one short dim line, "Play is recorded ▸"; a tap opens the full words, Privacy and Turn off.
// `?notice=quiet` previews it on any page. Pages opt in one at a time with { notice: 'b' }, after a look at the page:
// several games style or rewrite the default notice themselves (Lantern has its own one-line notice for a returning
// player), so the default stays as it is for them.
export const NOTICE_SEEN = 'hf-lab-notice-seen', QUIET_AFTER = 3;
export const STYLE_WORDS = {
  en: {
    short: 'The game lab records your play, such as taps, keys and scores, links it to your other lab play on this device, and keeps it 180 days.',
    chip: 'Play is recorded for the game lab',
    more: 'The game lab records your taps, keys, scores, screen size and page errors, links them to your other lab play on this device, and keeps them 180 days.',
    lead: 'Recording',
    switched: 'the game lab records your taps, keys and scores, links them to your other lab play on this device, and keeps them 180 days.',
    off: 'Turn off', on: 'Turn on', isOff: 'Recording is off.', mini: 'Play is recorded',
  },
  tr: {
    short: 'Oyun laboratuvarı dokunuşlar, tuşlar ve skorlar gibi oyun verilerini kaydeder, bu cihazdaki diğer laboratuvar oyunlarınla ilişkilendirir ve 180 gün saklar.',
    chip: 'Oyun laboratuvarı için oyun kaydediliyor',
    more: 'Oyun laboratuvarı dokunuşlarını, tuşlarını, skorlarını, ekran boyutunu ve sayfa hatalarını kaydeder, bu cihazdaki diğer laboratuvar oyunlarınla ilişkilendirir ve 180 gün saklar.',
    lead: 'Kayıt',
    switched: 'oyun laboratuvarı dokunuşlarını, tuşlarını ve skorlarını kaydeder, bu cihazdaki diğer laboratuvar oyunlarınla ilişkilendirir ve 180 gün saklar.',
    off: 'Kapat', on: 'Aç', isOff: 'Kayıt kapalı.', mini: 'Oyun kaydediliyor',
  },
};
export const NOTICE = WORDS.en.notice;
const PLAYER = 'hf-lab-player', OFF = 'hf-lab-recording-off', QUEUE = 'hf-lab-kit-queue';
// Switching recording off deletes the player id, and switching it back on makes a new one (the privacy page says so). The new
// id carries idFrom: 'switch' in its env, without the old id, so the miner does not count it as a new browser (lab-43n).
const FROM = 'hf-lab-player-from';
// One tick for every lab game on this device (owner, 2026-11-29: "I like consistency on privacy tick across games"). Under a
// browser privacy signal the switch used to be per game (hf-lab-privacy-override:<game>, still honoured for the game it was
// made in); a tick made now sets this key, and every kit page reads it. Unticking clears it and switches every game off.
const OVERRIDE_ALL = 'hf-lab-privacy-override';
// A run's game events stay together in its last record while they are within MAX_EVENTS and MAX_BYTES (a game such as
// Cinderhill keeps its own records under these and reads them back whole). A run that goes past them carries its game
// events in its parts from then on, so none is lost. The trace goes in a part once what is waiting passes PART_BYTES of
// JSON; a run sends at most MAX_PARTS parts (about 7 MB), then keeps only its game events. PRE_ITEMS bounds input kept
// from outside a run. FINAL_BYTES keeps the last part well under the lab's 512 KB inflated limit.
export const MAX_EVENTS = 300, MAX_BYTES = 96 * 1024;
// Records between runs (a shop, a setting) a page load sends, at most. Since 2026-12-05 the cap counts afresh in each gap between runs
// (a run's start resets it), so a long session of tuning before one run cannot silence the gaps after it. Each is one small record (about 0.3-0.5 KB gzipped), so
// 500 is at most about 250 KB a page load; it was 100 until 2026-12-04, when a player tuning Lantern's Modifiers sheet passed 100 in
// under three minutes and every later setting change was dropped without a trace. Past the cap the events are counted, and the
// count goes out as one more record (type 'between-dropped', data { n }, the total so far) when the next run starts and when the
// page is hidden, only when it has grown; the last such record of a session holds the total.
export const BETWEEN_MAX = 500;
export const PART_BYTES = 64 * 1024, MAX_PARTS = 120, PRE_ITEMS = 600, MAX_GAME_EVENTS = 20000, FINAL_BYTES = 384 * 1024;
export const QUEUE_MAX = 60, QUEUE_BYTES = 1024 * 1024, QUEUE_DAYS = 30, QUEUE_TRIES = 20, DRAIN_NOS = 5;

const hex = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return [...b].map(x => x.toString(16).padStart(2, '0')).join(''); };
const isHex = v => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v);
const local = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.hostname.endsWith('.localhost');
const signal = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
export const freshQueuedRecord = (item, now = Date.now()) => item?.r && Number.isFinite(item.r.at) &&
  now - item.r.at < QUEUE_DAYS * 86400000 && (item.n ?? 0) < QUEUE_TRIES;

// Keep the newest suffix within both queue limits. Used by the recorder and the origin move.
export function trimQueue(records) {
  const parts = [];
  let size = 2;
  for (let i = records.length - 1; i >= 0 && parts.length < QUEUE_MAX; i--) {
    const text = JSON.stringify(records[i]), next = size + text.length + (parts.length ? 1 : 0);
    if (next > QUEUE_BYTES) break;
    parts.push(text); size = next;
  }
  return { text: parts.length ? `[${parts.reverse().join(',')}]` : null, kept: records.slice(records.length - parts.length) };
}

export function recordingAllowed(get, game, privacySignal) {
  return typeof game === 'string' && /^[a-z0-9-]{1,40}$/.test(game) && get(OFF) !== '1' &&
    get(`hf-lab-events-off:${game}`) !== '1' &&
    (!privacySignal || get(OVERRIDE_ALL) === '1' || get(`hf-lab-privacy-override:${game}`) === '1');
}

// At most SENDS posts at once per page, shared by every lab() on it, drain included (2026-11-29: one phone sent ~13
// records within 3 s; the lab's counters commit about one write per round trip, so four got 503). A send waits for a
// place, first come first served, and its LATE_MS timer starts only once it has one. still() is checked once it has its
// place: false gives the place back unsent (GONE). A send that hangs gives its place up after LATE_MS, once, so the
// parts and records behind it still go. The caller gets LATE and late() gets the answer if one comes.
const SENDS = 2, LATE_MS = 30000, GONE = Symbol('gone'), LATE = Symbol('late');
let sending = 0; const waiting = [];
const place = () => sending < SENDS ? (sending++, Promise.resolve()) : new Promise(go => waiting.push(go));
const free = () => { const go = waiting.shift(); if (go) go(); else sending--; };
// Page-wide, for every lab() on the page: ids being sent now and ids held while the page was put away (the queue holds
// both, and drain leaves them alone), and how many times recording was switched off.
const inFlight = new Set(), helds = new Set();
const isHeld = id => [...helds].some(list => list().some(h => h.id === id));
let offs = 0, optedOutHere = false;
async function limited(send, still, late) {
  await place();
  let go = false; try { go = still(); } catch {}
  if (!go) { free(); return GONE; }
  let timer, freed = false;
  const release = () => { if (!freed) { freed = true; free(); } };
  const sent = Promise.resolve().then(send);
  const gaveUp = new Promise(done => { timer = setTimeout(() => { release(); done(LATE); }, LATE_MS); timer?.unref?.(); });
  try {
    const first = await Promise.race([sent, gaveUp]);
    if (first !== LATE) return first;
    sent.then(late, () => late('network')).catch(() => {});
    return LATE;
  } finally { clearTimeout(timer); release(); }
}

// An agent run: the page was opened with ?labRunSource=agent, or by a browser driven by automation (navigator.webdriver:
// Playwright, WebDriver) (lab-vy3). Its records are marked runSource 'agent'. Pages expose their console hooks (live sim
// state the checks change, such as window.fixitSim) only in an agent run, so a player who opens the hooks to win also
// marks the run as not a person's (lab-ny6, 2026-12-01).
export function agentRun() {
  try { return new URLSearchParams(location.search).get('labRunSource') === 'agent' || globalThis.navigator?.webdriver === true; } catch { return false; }
}

// options: { version, endpoint, fetch, trace } — fetch and endpoint are for tests; version goes in build.a; trace: false keeps
// no input in the trace (no taps, keys, buttons, resizes or focus), only page errors, page hide and show, and frame times.
// also: a function giving one more sentence for the default notice in the page's language, for what a player may ask about this
// game alone (Thankful Garden: the words you type are not recorded). The styled notices do not show it.
export function lab(game, options = {}) {
  const none = { notice() {}, toggle() {}, retext() {}, start() {}, event() {}, end() {}, get on() { return false; }, sent: 0 };
  try { if (!/^[a-z0-9-]{1,40}$/.test(game) || !globalThis.crypto?.getRandomValues) return none; } catch { return none; }
  if (typeof globalThis.PORTAL === 'string' && globalThis.PORTAL) return none; // a copy on another site (scripts/portal-zip.mjs): nothing is recorded, so there is no notice
  const send = options.fetch ?? ((...a) => fetch(...a));
  const storage = options.storage ?? globalThis;
  const get = (area, k) => { try { return storage[area].getItem(k); } catch { return null; } };
  const set = (area, k, v) => { try { v === null ? storage[area].removeItem(k) : storage[area].setItem(k, v); } catch {} };
  const endpoint = options.endpoint ?? ENDPOINT;
  const build = /^[0-9A-Za-z.+-]{1,20}$/.test(options.version ?? '') ? { a: options.version } : {};
  // A browser driven by automation (navigator.webdriver: Playwright, WebDriver) is an agent run even without the query (lab-vy3).
  let agent = false, driven = false; try { agent = new URLSearchParams(location.search).get('labRunSource') === 'agent'; driven = globalThis.navigator?.webdriver === true; } catch {}
  const eventsOff = `hf-lab-events-off:${game}`, overrideKey = `hf-lab-privacy-override:${game}`;
  let noticed = false, shown = false, run = null, between = 0, betweenDropped = 0, droppedSent = 0;
  // The channel tags of the link this page was opened with (friend.js: ?src= and ?via=, letters only), in every record's env
  // (stranger playtests, 2026-12-07: the gate counts new browsers by the channel that brought them). Nothing else of the address.
  let tags = { src: '', via: '' }; try { tags = noteArrival(globalThis.location?.href, storage.localStorage); } catch {}
  const self = { sent: 0 };
  // Words: the page's language when it passed one (only 'en' and 'tr' have tables), English otherwise.
  // A styled notice (below) without options.lang follows the page's <html lang>, so a page that translates itself still gets its words.
  const say = (key, follow = key === 'noTracking' || key.startsWith('stuck')) => { let l = 'en'; try { if (typeof options.lang === 'function') l = String(options.lang() || '').slice(0, 2).toLowerCase(); else if (style || quiet || follow) l = String(document.documentElement.lang || 'en').slice(0, 2).toLowerCase(); } catch {} return (WORDS[l] ?? WORDS.en)[key] ?? (STYLE_WORDS[l] ?? STYLE_WORDS.en)[key]; };
  const made = { notices: [], toggles: [], styled: [] };
  // The notice has been shown: one of this page's notices was laid out and not hidden (display: none on it or a card
  // around it, visibility: hidden) at some moment since notice(). On the page is not enough (lab-7rr, 2026-12-02: a daily
  // link started play and hid the menu, then the notice went onto the hidden menu and the run was recorded with no notice
  // in sight). Once true it stays true for the page load, so a menu hidden for play keeps recording on. Layout is read
  // only until then. A notice that was laid out and hidden again in the same task (never painted) still counts: a page
  // that starts play from a link for a returning player does that (Sling, Flock), and its first visit stops on the menu.
  // A room of the site (Pocket) passes { afterNotice: true } and shows no notice of its own (Adam, 2026-12-16): it records only
  // in a browser that already holds a player id, which a game writes after showing its notice. A new visitor's room visit,
  // and one with recording off (the id is removed), is not recorded.
  if (options.afterNotice === true && isHex(get('localStorage', PLAYER))) noticed = shown = true;
  const visible = p => { try {
    if (!p?.isConnected) return false;
    if (typeof p.checkVisibility === 'function') return p.checkVisibility({ visibilityProperty: true });
    if (typeof p.getClientRects === 'function') return p.getClientRects().length > 0 && globalThis.getComputedStyle?.(p).visibility !== 'hidden';
    const r = p.getBoundingClientRect?.(); return !!r && (r.width > 0 || r.height > 0); // a page without client rects (a test's page)
  } catch { return false; } };
  const seen = () => noticed && (shown || (shown = made.notices.some(visible)));
  // Looked at once a frame until it is true, so a notice in sight when a Start button hides it has already counted.
  let looking = false;
  const look = () => { try {
    if (seen() || looking || typeof requestAnimationFrame !== 'function') return; looking = true;
    const again = () => { try { if (seen()) { looking = false; drain().catch(() => {}); return; } if (!made.notices.some(n => n.isConnected)) { looking = false; return; } requestAnimationFrame(again); } catch { looking = false; } };
    requestAnimationFrame(again);
  } catch {} };
  let style = NOTICE_STYLES.includes(options.notice) ? options.notice : '';
  let quiet = false, counted = false;
  try { const q = new URLSearchParams(location.search).get('notice'); if (q === '0') { style = ''; counted = true; } else if (q === 'quiet') { quiet = counted = true; } else if (NOTICE_STYLES.includes(q)) { style = q; counted = true; } } catch {}

  // Recording is on when the notice has been shown on the page (seen(), below), nobody switched it off, the browser sends no
  // Do Not Track or Global Privacy Control signal (unless the player switched recording on here),
  // and the page is not a local development copy (a check can allow that with hf-lab-send-localhost).
  const override = () => get('localStorage', OVERRIDE_ALL) === '1' || get('localStorage', overrideKey) === '1';
  const on = () => { try {
    return seen() && allowed() &&
      (!local() || options.fetch !== undefined || get('localStorage', 'hf-lab-send-localhost') === '1');
  } catch { return false; } };
  const player = () => { const old = get('localStorage', PLAYER); if (isHex(old)) return old; const id = hex(); set('localStorage', PLAYER, id); return isHex(get('localStorage', PLAYER)) ? id : null; };
  const sessionKey = `hf-lab-session:${game}`;
  const session = () => {
    const [sid, at] = (get('sessionStorage', sessionKey) ?? '').split(':');
    if (isHex(sid) && Number.isFinite(Number(at))) return { sid, started: Number(at) };
    const fresh = { sid: hex(), started: Date.now() }; set('sessionStorage', sessionKey, `${fresh.sid}:${fresh.started}`); return fresh;
  };
  const viewport = () => { const w = innerWidth; return w < 600 ? 'phone' : w < 1024 ? 'tablet' : 'desktop'; };

  // Games whose records the lab turns down at the moment, and the answers that mean so: a 4xx other than "busy". On
  // 2026-12-23 a new game's page went live before the lab knew its name: every record got "bad game" while the menu still
  // said play is recorded, and that one game's queued record held back the others and put the warning on their pages. So:
  // while this game is in the list its notice and switch say play is not being recorded, its queue waits without losing
  // tries, and other games' records go past it. The next stored record takes it off the list.
  const refused = new Set(), refusals = new Set(), sentBack = new Set(); // sentBack: queued records refused for themselves on this page, and their runs; not sent again before the next page
  let charged = false; // one such refusal a page costs a try: the oldest record's, as when each round ended at the first refusal
  const stuck = () => refused.has(game) && allowed();
  const told = (g, answer) => {
    const was = refused.has(g);
    if (answer === 'ok') refused.delete(g); else if (refusals.has(answer)) refused.add(g);
    if (g === game && was !== refused.has(g)) resync();
  };

  // Answers: 'ok' (stored), 'skip' (never retried: too large, or the lab dropped it for a privacy signal), or a reason code.
  async function post(record, still) {
    if (typeof CompressionStream !== 'function') return 'skip';
    // Bytes go straight into the compressor. A Blob's stream is read through a blob address, and WebKit raises
    // a page error ("Cannot load blob ... due to access control checks") when the page leaves mid-read.
    const gz = new CompressionStream('gzip'), w = gz.writable.getWriter();
    w.write(new TextEncoder().encode(JSON.stringify(record))).catch(() => {}); w.close().catch(() => {});
    const body = await new Response(gz.readable).arrayBuffer();
    if (!still()) return GONE;
    if (body.byteLength > 250 * 1024) return 'skip';
    let res;
    try { res = await send(endpoint, { method: 'POST', body, headers: { 'Content-Type': 'application/gzip' }, credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors', keepalive: body.byteLength < 60000 }); }
    catch { return 'network'; }
    if (res && res.status === 200) { self.sent++; return 'ok'; }
    if (res && res.status === 204) { warn('privacy-signal', true); return 'skip'; }
    let code = '';
    try { const j = await res.json(); if (typeof j?.error === 'string') code = j.error; } catch {}
    code = (code || `http ${res?.status ?? 'none'}`).replace(/[^\w .:-]/g, '').slice(0, 40);
    if (res?.status >= 400 && res.status < 500 && ![408, 425, 429].includes(res.status)) refusals.add(code);
    return code;
  }

  // The queue: records the lab did not store, oldest first, shared by every kit page on this origin.
  // Keep the newest suffix that fits. Count JSON brackets and commas, and serialize each candidate only once.
  function saveQueue(kept) {
    const trimmed = trimQueue(kept);
    set('localStorage', QUEUE, trimmed.text);
    return trimmed.kept;
  }
  // Reads also enforce the size and count limits: a queue imported from another origin can exceed both.
  const fresh = x => freshQueuedRecord(x);
  const readQueue = () => { try {
    const text = get('localStorage', QUEUE) ?? '[]';
    const q = JSON.parse(text);
    if (!Array.isArray(q)) return [];
    const kept = q.filter(fresh);
    if (kept.length !== q.length || kept.length > QUEUE_MAX || text.length > QUEUE_BYTES) return saveQueue(kept);
    return kept;
  } catch { return []; } };
  // A queued record may come from another game. It is sent only while recording is on for that game now:
  // not switched off, its events not switched off, and under a privacy signal only with the device's tick (or that game's own older one).
  const allowedFor = g => !optedOutHere && recordingAllowed(key => get('localStorage', key), g, signal());
  const current = r => isHex(r.player) && r.player === get('localStorage', PLAYER) && allowedFor(r.game);
  const writeQueue = q => saveQueue(q.filter(x => fresh(x) && allowedFor(x.r.game)));
  const enqueue = r => { if (JSON.stringify(r).length > QUEUE_BYTES / 4) return; const q = readQueue(); if (!q.some(x => x.r?.id === r.id)) q.push({ r, n: 0 }); writeQueue(q); };
  let draining = false, resumeDrain = false, onlineWait = null;
  async function retryOnline() {
    // A drain skips in-flight ids. Wait only for sends already outstanding at reconnect.
    const uploads = Promise.all(chains.values());
    onlineWait = uploads;
    await uploads;
    if (onlineWait !== uploads) return; // a newer online event covers these sends too
    onlineWait = null;
    if (draining) resumeDrain = true;
    else await drain();
  }
  async function drain() {
    if (draining || onlineWait || !on()) return; draining = true;
    const deferred = new Set(); let no = 0;
    try {
      for (const item of readQueue()) {
        if (!on()) break;
        if (inFlight.has(item.r?.id) || isHeld(item.r?.id)) continue; // held: posted when the page is back
        if (!fresh(item) || !current(item.r)) { dequeue(item.r.id); continue; }
        // The list was read before the wait for a place: by then a send of this page may have taken the record, or
        // recording may be off for this game or that one.
        const { id, kind, runId } = item.r, key = `${kind}:${runId}`;
        if (deferred.has(key) || refused.has(item.r.game) || sentBack.has(id) || sentBack.has(key)) continue; // keep parts of one run in order
        const still = () => on() && current(item.r) && !inFlight.has(id) && readQueue().some(x => x.r?.id === id);
        // The privacy flag says what holds when it is sent, not what held when the record was made.
        const out = () => { const o = { ...item.r }; delete o.privacyOverride; if (signal()) o.privacyOverride = true; return o; };
        // Only "bad game" speaks for the whole game; another refusal can be about this one old record.
        const heard = a => { if (a === 'ok' || a === 'bad game') told(item.r.game, a); };
        const answer = await limited(() => post(out(), still), still, a => {
          heard(a);
          if (a !== GONE && settle(id, a) && (a === 'ok' || a === 'skip')) {
            // Pick up any deferred parts in order, even if another post is under way.
            if (draining) resumeDrain = true;
            else drain().catch(() => {});
          }
        });
        // Timeout is not a refusal. Keep this id for the next drain and let other runs through.
        if (answer === LATE) { if (runId) deferred.add(key); continue; }
        if (answer === GONE || !settle(id, answer, !charged)) continue;
        heard(answer);
        if (answer === 'ok' || answer === 'skip') continue;
        // The warning is about this page's play: another game's refused record only goes to the console.
        if (item.r.game === game) warn(answer); else try { console.warn(`Lab not recording ${item.r.game}: ${answer}`); } catch {}
        if (!refusals.has(answer)) break; // no connection, or a busy lab: the rest would fail too
        if (answer === 'bad game') continue; // the game's other records are skipped above
        charged = true; sentBack.add(id); if (runId) sentBack.add(key); // later parts of a run wait behind an earlier one
        if (++no >= DRAIN_NOS) break;
      }
    } finally {
      draining = false;
      if (resumeDrain) { resumeDrain = false; drain().catch(() => {}); }
    }
  }
  // A drained record's answer: stored or never retried leaves the queue, anything else counts one try. False when the
  // record has left the queue meanwhile. "bad game" costs no try: the record is sound and the lab has yet to learn the
  // game, so it waits (at most QUEUE_DAYS) rather than being dropped after 20 page opens.
  const settle = (id, answer, counts = true) => {
    const q = readQueue(), i = q.findIndex(x => x.r?.id === id);
    if (i < 0) return false;
    if (answer === 'ok' || answer === 'skip') q.splice(i, 1); else if (counts && answer !== 'bad game') q[i].n = (q[i].n ?? 0) + 1;
    writeQueue(q); return true;
  };
  const dequeue = id => { const q = readQueue(), i = q.findIndex(x => x.r?.id === id); if (i >= 0) { q.splice(i, 1); writeQueue(q); } };
  // Queued before sending, so a page closed before the answer arrives still has it. The parts of one run are sent one
  // at a time, in order; other records go at once (at most SENDS at a time), as before parts, so a record is not left waiting behind another when
  // the player leaves the page. A record made while holding (the page is being put away) is only queued; the page's show
  // posts it, in order, once the page is back. If the page never comes back, the next kit page's drain sends it.
  const chains = new Map(); let holding = false, held = []; helds.add(() => held);
  function deliver(r, again = false) {
    if (!again && on()) enqueue(r);
    // A later part of a run whose earlier part is held waits with it, so parts still arrive in order.
    if (holding || (!again && held.some(h => h.kind === r.kind && h.runId === r.runId))) { held.push(r); return Promise.resolve(); }
    if (again && !readQueue().some(x => x.r?.id === r.id)) return Promise.resolve(); // a drain sent it meanwhile, or it was dropped
    inFlight.add(r.id);
    const key = `${r.kind}:${r.runId}`, was = offs;
    const next = (chains.get(key) ?? Promise.resolve()).then(async () => {
      let answer;
      // Not sent if recording was switched off while it waited for a place (even if switched on again since), or is now
      // off for this game. on() is not asked again: a page that swaps its notice for a detached one as a run ends (Haul)
      // leaves noticed false, and the final record, accepted while the notice showed, still goes (before the cap it was
      // posted in the same tick).
      const still = () => offs === was && current(r);
      try { answer = await limited(() => post(r, still), still, a => { told(r.game, a); if (a === 'ok' || a === 'skip') dequeue(r.id); }); } catch { answer = 'network'; } finally { inFlight.delete(r.id); }
      if (answer === GONE) return;
      if (answer === 'ok' || answer === 'skip') dequeue(r.id);
      if (!still()) return;
      told(r.game, answer);
      if (answer === 'ok') { clearWarn(); drain().catch(() => {}); return; }
      if (answer !== 'skip') warn(answer === LATE ? 'timeout' : answer);
    }).catch(() => {});
    chains.set(key, next);
    next.then(() => { if (chains.get(key) === next) chains.delete(key); });
    return next;
  }
  // A browser privacy signal stops recording on this page until the player ticks its switch; say so rather than
  // record nothing silently. Not shown when the player switched recording off.
  const signalOnly = () => { try {
    if (!optedOutHere && noticed && signal() && !override() && get('localStorage', OFF) !== '1' && get('localStorage', eventsOff) !== '1') warn('privacy-signal (tick the switch once to record in every lab game on this device)', true);
  } catch {} };

  // One small line at the bottom of the page while the lab is not storing this page's play. A privacy-signal line is a
  // notice to the player and always shows. A send failure (the lab's error code, http <status>, network, timeout) shows
  // only to someone checking: ?labdebug=1, localStorage hf-lab-debug = '1', an agent run (labRunSource=agent) or a local
  // copy; for everyone else it goes to the console (launch-scale, 2026-11-30: a busy lab during a traffic spike answers
  // 503, and the line read as a broken game to new players). The record is queued either way.
  let line = null, plainWarning = false;
  const debug = () => { try { return agent || local() || get('localStorage', 'hf-lab-debug') === '1' || /[?&]labdebug=1(&|$)/.test(location.search); } catch { return false; } };
  function warn(code, notice = false) { try {
    if (!notice && !debug()) { console.warn(`Lab not recording: ${code}`); return; }
    if (!line) {
      line = document.createElement('div'); line.className = 'lab-warning'; line.setAttribute('role', 'status');
      Object.assign(line.style, { position: 'fixed', left: '6px', bottom: 'calc(6px + var(--r-bar, 0px))', zIndex: '2147483647', font: '11px/1.3 system-ui, sans-serif', padding: '2px 6px', borderRadius: '4px', background: 'rgba(0,0,0,.55)', color: '#fff', opacity: '.75', pointerEvents: 'none', maxWidth: '70vw' });
      document.body.append(line);
    }
    plainWarning = notice && code.startsWith('privacy-signal') && !debug();
    line.textContent = plainWarning ? say('noTracking') : `Lab not recording: ${code}`;
    // Long enough to read, then out of the way of a game's own buttons (Sky Kitchen's start card, Exile's bottom row).
    if (plainWarning) { const shown = line; setTimeout(() => { if (line === shown && plainWarning) clearWarn(); }, 8000)?.unref?.(); }
  } catch {} }
  function clearWarn() { try { line?.remove(); line = null; } catch {} }
  function record(kind, runId, data) {
    const id = isHex(seenPlayer) ? seenPlayer : player(); if (!id) return;
    seenPlayer = id;
    const { sid } = session();
    const r = { v: 2, id: hex(), player: id, session: sid, runId, game, kind, at: Date.now(), build, data };
    if (agent || driven) r.runSource = 'agent';
    if (signal() && override()) r.privacyOverride = true;
    deliver(r);
  }
  const size = v => { try { return JSON.stringify(v).length + 1; } catch { return 64; } };
  // One part of the open run: the trace since the last part, and the game events once the run has gone past MAX_EVENTS or
  // MAX_BYTES. Only the last part names the run's start, so a reader that takes each record with a start as a whole run
  // still finds one per run. Times in the trace are ms from the run's start (negative for input made before it).
  function part(final) {
    if (!run || !on() || run.dark) return;
    if (!final && run.part >= MAX_PARTS - 1) { run.capped = true; run.dropped.trace += run.trace.length; run.trace = []; run.traceBytes = 0; return; }
    const ended = Date.now(), at = run.started;
    let trace = run.trace.map(x => [x[0] - at, ...x.slice(1)]);
    let data = { format: 'kit-lab/1', part: run.part, started: at, ended, outcome: final ? run.outcome : null, summary: final ? run.summary : null,
      start: final ? run.info : null, events: final || run.spill ? run.events : [], trace, env: env() };
    if (final) { data.final = true; data.parts = run.part + 1; }
    // A part sent because the page was hidden also carries the run so far (lab-5w7.83): its start and the game events
    // not yet sent. A phone run that is never shown again then still has its start and orders. They stay in the run and
    // go again in the final part, so a reader uses `sofar` only when no final part arrived (scripts/lab-join.mjs).
    else if (holding) data.sofar = { start: run.info, events: run.spill ? [] : run.events.slice() };
    if (run.capped || run.dropped.events || run.dropped.trace) data.truncated = true;
    if (run.dropped.events || run.dropped.trace) data.dropped = { ...run.dropped };
    try {
      if (data.sofar && size(data) > FINAL_BYTES) { data = { ...data, sofar: { start: data.sofar.start, events: [] } }; }
      if (size(data) > FINAL_BYTES) { data = { ...data, trace: [], truncated: true }; }
      if (size(data) > FINAL_BYTES) { data = { ...data, events: [], truncated: true }; }
    } catch { return; }
    record('run', run.id, data);
    run.part++; run.trace = []; run.traceBytes = 0;
    if (final || run.spill) { run.events = []; run.eventBytes = 0; }
    if (final) {
      const t = Math.max(0, ended - at), e = [['start', 0], ['ms', 0, 'run started']];
      if (run.outcome !== 'left') e.push(['ms', t, 'ending reached']);
      e.push(['end', t]);
      record('events', run.id, { vp: viewport(), started: at, e });
    }
  }
  const open = () => run && run.outcome === null;
  // Adds to the open run, or to the bounded buffer of input made outside a run. A full part is sent at once.
  function add(item, isEvent) {
    if (open()) {
      if (run.dark) return;
      if (isEvent) {
        if (run.eventCount >= MAX_GAME_EVENTS) { run.dropped.events++; return; }
        run.eventCount++; run.events.push(item); run.eventBytes += size(item);
        if (run.eventCount > MAX_EVENTS || run.eventBytes > MAX_BYTES) run.spill = true;
      } else if (run.capped) { run.dropped.trace++; return; } else { run.trace.push(item); run.traceBytes += size(item); }
      const waiting = run.traceBytes + (run.spill ? run.eventBytes : 0);
      if (waiting > PART_BYTES && !run.capped) part(false);
      else if (run.capped && run.spill && run.eventBytes > PART_BYTES * 4) { run.dropped.events += run.events.length; run.events = []; run.eventBytes = 0; }
      return;
    }
    if (isEvent) return;
    pre.push(item); if (pre.length > PRE_ITEMS) { pre.shift(); preDropped++; }
  }
  let pre = [], preDropped = 0;
  const forget = () => {
    pre = []; preDropped = 0;
    if (run) { run.dark = true; run.info = null; run.events = []; run.trace = []; run.eventBytes = 0; run.traceBytes = 0; }
    set('sessionStorage', sessionKey, null);
  };

  // The trace. Listeners go on when the notice is on the page; nothing is kept while recording is off.
  const X = v => Math.round(Math.min(1, Math.max(0, v / Math.max(1, innerWidth))) * 1000);
  const Y = v => Math.round(Math.min(1, Math.max(0, v / Math.max(1, innerHeight))) * 1000);
  const NOT_TEXT = /^(button|checkbox|radio|range|submit|reset|color|file|image|hidden)$/;
  const isField = el => { try {
    if (!el || el.nodeType !== 1) return false;
    if (el.isContentEditable) return true;
    const tag = String(el.tagName).toUpperCase();
    return tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && !NOT_TEXT.test(String(el.type || 'text').toLowerCase()));
  } catch { return true; } };
  const BUTTON = 'button,[role=button],a[href],summary,label,input[type=button],input[type=submit],input[type=checkbox],input[type=radio],[role=tab],[role=menuitem],[role=switch],[role=checkbox]';
  const near = (el, sel) => { try { return el && el.closest ? el.closest(sel) : null; } catch { return null; } };
  const kindOf = el => near(el, BUTTON) ? 'b' : isField(el) ? 'f' : String(el?.tagName ?? '').toUpperCase() === 'CANVAS' ? 'c' : '';
  // A button's words: its aria-label, else its text, never a field's value; any text a player typed in a field on this
  // page is cut out of it.
  const label = el => { try {
    let s = (el.getAttribute?.('aria-label') || el.textContent || el.getAttribute?.('title') || '').replace(/\s+/g, ' ').trim();
    for (const f of document.querySelectorAll?.('input,textarea,[contenteditable]') ?? []) {
      if (!isField(f)) continue;
      const v = String(f.isContentEditable ? f.textContent : f.value ?? '').trim();
      if (v.length >= 2) s = s.split(v).join('…');
    }
    return s.slice(0, 40);
  } catch { return ''; } };
  // Error text without addresses: origin, query and fragment are cut, the path stays.
  const scrub = (v, n) => String(v ?? '').replace(/(?:blob:)?(?:https?|wss?|file):\/\/[^/\s)'"]*/g, '').replace(/[?#][^\s:)'"]*/g, '').slice(0, n);
  const env = () => { try {
    const w = innerWidth, h = innerHeight, coarse = !!globalThis.matchMedia?.('(pointer: coarse)').matches, short = Math.min(w, h);
    return { device: coarse ? (short < 600 ? 'phone' : 'tablet') : 'desktop', vp: viewport(), w, h, dpr: Math.round((globalThis.devicePixelRatio || 1) * 4) / 4, touch: (navigator.maxTouchPoints ?? 0) > 0, coarse, ...(get('localStorage', FROM) === 'switch' ? { idFrom: 'switch' } : {}), ...(tags.src ? { src: tags.src } : {}), ...(tags.via ? { via: tags.via } : {}),
      // This browser has signed in to the private notes page (the owner or a tester), so it is not a new visitor. A bare
      // yes, never who: the value of notes.k is not sent.
      ...(get('localStorage', 'notes.k') ? { known: true } : {}) };
  } catch { return null; } };
  let tracing = false, looping = false, frames = () => {}, errors = 0;
  const lastMove = new Map();
  function trace() { try {
    if (tracing) return; tracing = true;
    const opt = { capture: true, passive: true };
    // Every listener is wrapped: nothing here may throw into the page. With trace: false the input listeners (pointer, key,
    // button, resize, focus) are not added; page errors, page hide and show, and frame times still are.
    const input = new Set(['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'keydown', 'keyup', 'click', 'resize', 'blur', 'focus']);
    const addEventListener = (type, f, o) => { if (options.trace === false && input.has(type)) return; globalThis.addEventListener(type, e => { try { f(e); } catch {} }, o); };
    const live = () => { try { return on(); } catch { return false; } };
    const put = (...item) => { if (live()) add([Date.now(), ...item]); };
    const pid = e => e.isPrimary === false ? [e.pointerId] : [];
    const pt = e => ({ mouse: 'm', touch: 't', pen: 'p' })[e.pointerType] ?? '';
    addEventListener('pointerdown', e => {
      lastMove.set(e.pointerId, Date.now()); put('d', X(e.clientX), Y(e.clientY), pt(e), kindOf(e.target), ...pid(e));
      // The button's words at the press as well: a disabled button, or one that acts on pointerdown, sends no click (lab-fsf).
      const b = near(e.target, BUTTON); if (b) put('p', label(b), ...(b.id ? [String(b.id).slice(0, 40)] : []));
    }, opt);
    addEventListener('pointermove', e => {
      const now = Date.now(), held = lastMove.has(e.pointerId), was = held ? lastMove.get(e.pointerId) : hover;
      if (now - was < (held ? 50 : 200)) return;
      if (held) lastMove.set(e.pointerId, now); else hover = now;
      put('m', X(e.clientX), Y(e.clientY), ...(held ? [] : ['h']), ...pid(e));
    }, opt);
    const up = type => e => { lastMove.delete(e.pointerId); put(type, X(e.clientX), Y(e.clientY), ...pid(e)); };
    addEventListener('pointerup', up('u'), opt); addEventListener('pointercancel', up('x'), opt);
    addEventListener('keydown', e => {
      if (e.repeat) return;
      if (isField(e.target) || isField(document.activeElement)) return put('kf');
      const mods = (e.ctrlKey ? 'c' : '') + (e.altKey ? 'a' : '') + (e.metaKey ? 'm' : '') + (e.shiftKey ? 's' : '');
      put('k', String(e.code || 'key').slice(0, 24), ...(mods ? [mods] : []));
    }, opt);
    addEventListener('keyup', e => { if (!isField(e.target) && !isField(document.activeElement)) put('K', String(e.code || 'key').slice(0, 24)); }, opt);
    addEventListener('click', e => { const b = near(e.target, BUTTON); if (b) put('b', label(b), ...(b.id ? [String(b.id).slice(0, 40)] : [])); }, opt);
    let sized = 0;
    addEventListener('resize', () => { const now = Date.now(); if (now - sized < 500) return; sized = now; put('resize', innerWidth, innerHeight); }, opt);
    addEventListener('blur', e => { if (e.target === globalThis || e.target === undefined) put('blur'); }, opt);
    addEventListener('focus', e => { if (e.target === globalThis || e.target === undefined) put('focus'); }, opt);
    // An error by its kind and where it happened, never its message: a message can quote what a player typed (a name in a
    // rejected promise). Only lines shaped like a stack frame are kept: "at f (path:3:9)" (Chromium) or "f@path:3:9"
    // (WebKit, Firefox; "@path:3:9" and "module code@path:3:9" at the top); a message line, also one of a message that runs
    // over several lines, is not. With no frame left, the file and line of the error event.
    const kind = v => { try { const n = v == null ? 'Error' : String(v.name ?? v.constructor?.name ?? typeof v); return /^[A-Za-z]{1,40}$/.test(n) ? n : 'Error'; } catch { return 'Error'; } };
    const FRAME = /^(at\s.*|(?:global code|module code|eval code|[^\s@]*)@.*):\d+(:\d+)?\)?$/;
    const framesOf = stack => String(stack ?? '').split('\n').map(l => l.trim()).filter(l => FRAME.test(l)).slice(0, 4).join(' | ');
    const oops = (where, name, stack) => { if (errors++ >= 30) return; put('err', where, name, scrub(stack, 400)); };
    addEventListener('error', e => { if (e && e.message !== undefined) oops('error', kind(e.error), framesOf(e.error?.stack) || `${scrub(e.filename, 80)}:${e.lineno}`); }, opt);
    addEventListener('unhandledrejection', e => { const r = e?.reason; oops('rejection', kind(r), framesOf(r?.stack)); }, opt);
    document.addEventListener?.('visibilitychange', () => { try {
      const hidden = document.visibilityState === 'hidden';
      if (hidden) dropNote();
      put(hidden ? 'hide' : 'show');
      // A run still open when the page is put away keeps what it has so far as a part in the queue. It is posted when the
      // page is shown again, or by the next kit page: a post made as the page goes away is cancelled when it unloads.
      if (hidden && open() && (run.trace.length || (run.spill && run.events.length))) { holding = true; try { part(false); } finally { holding = false; } }
      if (!hidden) { const back = held; held = []; back.forEach(r => deliver(r, true)); }
    } catch {} });
    // Frame times while a run is open and the page is visible: every 10 s, the median, the 95th percentile and the worst.
    // The frame loop runs only while a run is open (frames() starts it from start()), so a menu gets no extra frames.
    frames = () => { try {
      if (looping || typeof requestAnimationFrame !== 'function') return; looping = true;
      let times = [], last = 0, from = 0;
      const tick = now => { try {
        if (!open()) { looping = false; return; }
        if (document.visibilityState !== 'hidden' && live()) {
          if (last && now - last < 5000) times.push(now - last);
          last = now; if (!from) from = now;
          if (now - from >= 10000) {
            if (times.length >= 10) { const f = times.sort((a, b) => a - b), q = p => Math.round(f[Math.min(f.length - 1, Math.floor(p * f.length))] * 10) / 10; put('fps', q(0.5), q(0.95), Math.round(f.at(-1) * 10) / 10, f.length); }
            times = []; from = now;
          }
        } else { last = 0; from = 0; times = []; }
        requestAnimationFrame(tick);
      } catch { looping = false; } };
      requestAnimationFrame(tick);
    } catch {} };
    if (open()) frames();
  } catch {} }
  let hover = 0;
  const clean = v => { try { const s = JSON.stringify(v ?? null); return s.length <= 4096 ? JSON.parse(s) : { tooLarge: true }; } catch { return null; } };

  // The switch's state and its two actions, shared by rec.toggle() and the notice styles' own off control. Every switch
  // and styled notice on the page redraws after a change here (the storage event only reaches other tabs).
  let seenOffs = offs, seenPlayer = get('localStorage', PLAYER);
  const allowed = () => {
    const id = get('localStorage', PLAYER);
    if (seenOffs !== offs || (isHex(seenPlayer) && seenPlayer !== id)) forget();
    seenOffs = offs; seenPlayer = id;
    return allowedFor(game);
  };
  const syncs = new Set(); const resync = () => syncs.forEach(f => { try { f(); } catch {} });
  const turn = want => {
    if (want) { if ((optedOutHere || get('localStorage', OFF) === '1') && !isHex(get('localStorage', PLAYER))) set('localStorage', FROM, 'switch'); optedOutHere = false; set('localStorage', OFF, null); set('localStorage', eventsOff, null); if (signal()) { set('localStorage', OVERRIDE_ALL, '1'); set('localStorage', overrideKey, '1'); } clearWarn(); drain().catch(() => {}); }
    else {
      offs++; optedOutHere = true; if (run) run.dark = true; forget();
      set('localStorage', OFF, '1');
      for (const key of [PLAYER, FROM, OVERRIDE_ALL, overrideKey, QUEUE]) set('localStorage', key, null);
      if (get('localStorage', OFF) !== '1') set('localStorage', OFF, '1');
      optedOutHere = get('localStorage', OFF) !== '1';
      clearWarn();
      if (optedOutHere) warn('recording preference could not be saved for future visits', true);
    }
    resync();
  };
  const privacyLink = () => { const a = document.createElement('a'); a.href = say('href'); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = say('privacy'); a.style.color = 'inherit'; return a; };
  // A text-sized control with a finger-sized hit area that does not change the line height.
  const linkButton = () => { const b = document.createElement('button'); b.type = 'button'; b.className = 'lab-notice-turn';
    Object.assign(b.style, { font: 'inherit', color: 'inherit', background: 'none', border: '0', minWidth: '0', minHeight: '0', width: 'auto', height: 'auto', display: 'inline', lineHeight: 'inherit', borderRadius: '0', boxShadow: 'none', verticalAlign: 'baseline', transform: 'none', padding: '.8em .35em', margin: '-.8em 0', textDecoration: 'underline', cursor: 'pointer', pointerEvents: 'auto' }); return b; };
  // Draws a styled notice into p from the current words and switch state; called again on a language or switch change.
  // The control that had keyboard focus gets it back after the redraw, which replaces it.
  function drawStyled(p) {
    let had = '';
    try { const a = document.activeElement; if (a && p.contains?.(a)) had = ['lab-notice-more', 'lab-notice-switch', 'lab-notice-turn'].find(c => a.classList?.contains(c)) ?? ''; } catch {}
    draw(p);
    if (had) try { p.querySelector('.' + had)?.focus(); } catch {}
  }
  function draw(p) {
    const on = allowed(), off = stuck(), dot = ' · ';
    if (style === 'a' && !quiet) {
      const b = linkButton(); b.textContent = say(on ? 'off' : 'on'); b.onclick = () => turn(!allowed());
      p.replaceChildren(...(on ? [say(off ? 'stuck' : 'short') + ' '] : [say('short') + ' ', say('isOff') + ' ']), privacyLink(), dot, b);
    } else if (style === 'b' || quiet) {
      // Not <details>: WebKit draws a closed <details> as a block, which broke the one line.
      const open = p.dataset.open === '1', s = linkButton(), more = document.createElement('span');
      s.className = 'lab-notice-more'; s.style.textDecoration = 'none'; s.setAttribute('aria-expanded', String(open));
      s.textContent = say(off ? 'stuck' : on ? (quiet ? 'mini' : 'chip') : 'isOff') + (open ? ' ▾' : ' ▸');
      s.onclick = () => { p.dataset.open = open ? '0' : '1'; drawStyled(p); };
      // The page's own sentence (Thankful Garden: typed words are not recorded) belongs to the full words in every style.
      const also = typeof options.also === 'function' ? options.also() + ' ' : '';
      more.textContent = (off ? ' ' : ' ' + say('more') + ' ') + also; more.hidden = !open;
      const b = linkButton(); b.textContent = say(on ? 'off' : 'on'); b.onclick = () => turn(!allowed());
      if (quiet) p.style.opacity = open ? (style === 'b' ? '1' : '.8') : '.6';
      p.replaceChildren(s, more, ...(open ? [privacyLink(), dot, b] : quiet ? [] : [dot, b]));
    } else if (style === 'c' && !quiet) {
      const label = document.createElement('label'), input = document.createElement('input'), lead = document.createElement('b');
      input.type = 'checkbox'; input.setAttribute('role', 'switch'); input.checked = on; input.className = 'lab-notice-switch';
      Object.assign(input.style, { width: '20px', height: '20px', margin: '0 .35em 0 0', verticalAlign: 'middle' });
      Object.assign(label.style, { pointerEvents: 'auto', cursor: 'pointer', padding: '.6em 0', margin: '-.6em 0' });
      input.addEventListener('click', () => turn(input.checked)); // click, not change: the switch is redrawn, and change never fires on a detached copy (Haul's notice starts detached)
      lead.textContent = say('lead') + ':'; label.append(input, lead);
      p.replaceChildren(label, ' ' + say(off ? 'stuck' : 'switched') + ' ', privacyLink());
    }
  }
  // While records are turned down: the unstyled notice is covered, and the switch says so after its words. Pages rewrite
  // both in their own words and language at any moment, and keep or replace the nodes (Lantern, Vine, Fix-It Stall), so
  // nothing in them is touched: the cover is a shadow root, which hides what is in the notice and goes where it goes, and
  // the switch's line is drawn by CSS from an attribute.
  function drawPlain(p) { try {
    const off = stuck(); if (!off && !p.shadowRoot) return;
    const root = p.shadowRoot ?? p.attachShadow({ mode: 'open' });
    if (!off) { root.replaceChildren(document.createElement('slot')); return; }
    const line = document.createElement('span'), link = privacyLink(); line.className = 'lab-stuck';
    line.textContent = say('stuck') + ' ' + (typeof options.also === 'function' ? options.also() + ' ' : ''); link.textContent = say('privacy', true); link.href = say('href', true);
    Object.assign(link.style, { display: 'inline-block', padding: '14px 4px', margin: '-14px -4px' }); // the page's rules for a finger-sized link do not reach in here
    root.replaceChildren(line, link);
  } catch {} }
  let stuckStyle = false;
  function drawToggle(l) { try {
    if (!stuck()) { l.removeAttribute('data-stuck'); return; }
    if (!stuckStyle) {
      stuckStyle = true; const css = '.lab-toggle[data-stuck]::after { content: attr(data-stuck); font-size: .85em; }';
      // A constructed sheet where the browser has them: a page whose policy is style-src 'self' (workers/crumbwar) refuses a <style>.
      try { const sheet = new CSSStyleSheet(); sheet.replaceSync(css); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; }
      catch { const st = document.createElement('style'); st.textContent = css; document.head.append(st); }
    }
    l.setAttribute('data-stuck', `(${say('stuckShort')})`);
  } catch {} }
  self.notice = parent => { try {
    const p = document.createElement('p'); p.className = 'lab-notice'; Object.assign(p.style, { fontSize: '12px', lineHeight: '1.3', margin: '.5em 0 0', opacity: '.8', pointerEvents: 'auto' });
    // Once a page load: has this device seen the notice often enough to get the quiet line?
    if (!counted) { counted = true; if (style && (options.countNotice === true || (!agent && !driven))) { const n = Number(get('localStorage', NOTICE_SEEN)) || 0; if (n >= QUIET_AFTER) quiet = true; else set('localStorage', NOTICE_SEEN, String(n + 1)); } }
    if (style || quiet) {
      p.classList.add('lab-notice-' + (style || 'quiet')); p.dataset.style = style || 'quiet'; if (quiet) p.dataset.quiet = '1'; drawStyled(p);
      // b: a chip pinned to the bottom of the screen while its card shows, so it is on the first screen of every page.
      if (style === 'b') Object.assign(p.style, { position: 'fixed', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)',
        width: 'max-content', maxWidth: 'min(560px, calc(100vw - 16px))', boxSizing: 'border-box', margin: '0', padding: '6px 12px', borderRadius: '14px',
        background: 'rgba(16,16,16,.86)', color: '#fff', opacity: '1', zIndex: '2147483000', textAlign: 'left', boxShadow: '0 2px 10px rgba(0,0,0,.35)' });
      made.styled.push(p); syncs.add(() => drawStyled(p));
    } else { p.append(say('notice') + ' '); if (typeof options.also === 'function') { const s = document.createElement('span'); s.className = 'lab-notice-also'; s.textContent = options.also() + ' '; p.append(s); } p.append(privacyLink()); drawPlain(p); syncs.add(() => drawPlain(p)); }
    parent.append(p); made.notices.push(p); noticed = p.isConnected;
    // A run the page started before its first notice (a game that starts play at load) keeps recording only if the
    // notice is in sight now; one started behind a hidden notice stays dark to its end.
    if (open() && run.unseen) { run.unseen = false; if (!seen()) { run.dark = true; run.info = null; run.events = []; run.trace = []; run.eventBytes = 0; run.traceBytes = 0; } }
    look(); watch(); if (noticed) trace(); signalOnly(); drain().catch(() => {}); return p;
  } catch { return null; } };
  self.toggle = parent => { try {
    const label = document.createElement('label'), input = document.createElement('input');
    label.className = 'lab-toggle'; input.type = 'checkbox';
    // A card may switch off taps on everything but its buttons; the switch must still take a finger.
    Object.assign(label.style, { pointerEvents: 'auto', display: 'inline-flex', alignItems: 'center', gap: '.5em', minHeight: '44px', cursor: 'pointer' });
    Object.assign(input.style, { width: '22px', height: '22px', margin: '0' });
    const sync = () => { input.checked = allowed(); drawToggle(label); };
    input.addEventListener('change', () => turn(input.checked));
    label.append(input, ' ' + say('toggle'));
    syncs.add(sync); sync(); parent.append(label); made.toggles.push(label); watch(); return label;
  } catch { return null; } };
  // Puts the kit's words in the page's language again (after the page switched language). Called by itself when the
  // page's <html lang> changes, which kit/i18n.js does on setLang. A page that rewrote the notice with its own words
  // (Vine, Borrowed) keeps them: only text still equal to one of the kit's own is replaced.
  const kit = key => Object.values(WORDS).map(w => w[key]);
  self.retext = () => { try {
    if (line && plainWarning) line.textContent = say('noTracking');
    for (const p of made.styled) drawStyled(p);
    for (const p of made.notices) {
      if (made.styled.includes(p)) continue;
      drawPlain(p);
      if (p.firstChild?.nodeType === 3 && kit('notice').includes(p.firstChild.data.trim())) p.firstChild.data = say('notice') + ' ';
      const s = p.querySelector('.lab-notice-also'); if (s) s.textContent = options.also() + ' ';
      const a = p.querySelector('a'); if (a && kit('privacy').includes(a.textContent)) a.textContent = say('privacy');
      if (a && kit('href').includes(a.getAttribute('href'))) a.href = say('href');
    }
    for (const l of made.toggles) { drawToggle(l); const n = l.lastChild; if (n?.nodeType === 3 && kit('toggle').includes(n.data.trim())) n.data = ' ' + say('toggle'); }
  } catch {} };
  let watching = false;
  function watch() { try {
    if (watching || typeof MutationObserver !== 'function') return; watching = true;
    new MutationObserver(() => self.retext()).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  } catch {} }
  self.start = (info) => { try {
    dropNote(); between = 0;
    if (plainWarning) clearWarn(); // the do-not-track line is for the menu; during play it would cover the game (playtest 2026-12-16)
    if (open()) { run.outcome = 'left'; part(true); }
    // A run that starts while the player has recording off (or under a privacy signal with no tick) stays dark: nothing of
    // it is kept or sent, even if recording comes back on before it ends. Switching off marks the open run dark too. The
    // next start() records again.
    // A run that starts while the page has a notice the player has not been shown is dark too (lab-7rr); one that starts
    // before any notice() is decided when the first notice is put on the page.
    const unseen = !made.notices.length, dark = !allowed() || (!unseen && !seen());
    run = { id: hex(), dark, unseen, started: Date.now(), info: dark ? null : clean(info), events: [], trace: pre, eventBytes: 0, traceBytes: size(pre), spill: false, part: 0, eventCount: 0, outcome: null, summary: null, capped: false, dropped: { events: 0, trace: preDropped } };
    pre = []; preDropped = 0;
    if (dark) { run.trace = []; run.traceBytes = 0; }
    if (run.traceBytes > PART_BYTES) part(false);
    frames();
  } catch {} };
  self.event = (type, data) => { try {
    if (!noticed) return;
    if (open()) { if (on()) add({ t: Date.now() - run.started, type: String(type).slice(0, 40), ...(data === undefined ? {} : { data: clean(data) }) }, true); return; }
    // Between runs (a shop, a skin): sent at once as its own small record, so a reload cannot lose it.
    const e = { t: 0, type: String(type).slice(0, 40), ...(data === undefined ? {} : { data: clean(data) }) };
    if (!on()) return;
    if (between < BETWEEN_MAX) { between++; betweenRecord([e]); } else betweenDropped++;
  } catch {} };
  const betweenRecord = events => record('run', hex(), { format: 'kit-lab/1', started: Date.now(), ended: Date.now(), outcome: 'between-runs', summary: null, start: null, events });
  // The count of events dropped past BETWEEN_MAX, sent when it has grown (not counted against the cap).
  const dropNote = () => { try { if (betweenDropped > droppedSent && on()) { droppedSent = betweenDropped; betweenRecord([{ t: 0, type: 'between-dropped', data: { n: betweenDropped } }]); } } catch {} };
  self.end = (outcome, summary) => { try {
    if (!open()) return;
    run.outcome = String(outcome ?? 'end').slice(0, 40); run.summary = clean(summary); part(true);
  } catch {} };
  if (!options.storage) {
    globalThis.addEventListener?.('storage', e => {
      if (e.key !== null && ![PLAYER, OFF, OVERRIDE_ALL, eventsOff, overrideKey, 'kit:lang'].includes(e.key)) return;
      allowed(); resync();
    });
    globalThis.addEventListener?.('online', () => { retryOnline().catch(() => {}); });
  }
  Object.defineProperty(self, 'on', { get: on });
  Object.defineProperty(self, 'recordingId', { get: () => on() && isHex(seenPlayer) ? seenPlayer : null });
  return self;
}
