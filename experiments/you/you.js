// /you/: the optional account page (games bead lab-72tc; owner, 2026-12-09: "Entirely optional and not pushed"). Reached
// from every room. A guest's visit makes no request to the account server: everything that talks
// to it starts after a button press, or from hub:acct, which only a sign-up or sign-in writes.
import { words } from '/kit/i18n.js';
import { HOST, passkeysWork, signedIn, createAccount, signIn, addPasskey, removePasskey, signOut, deleteAccount, syncAccount, settleConflict, EmptyCopy, keptGroups } from '/kit/account.js';
import { RECORD, readRecord, hashGroup } from '/kit/account-sync.js';
import { WATCH_SCENE_GROUP } from '/kit/move.js';
import { offlineLine } from '/you/offline.js';
import { SMALL } from '/small/catalog.js';
import { MAIN } from '/experiments/catalog.js';
import { gameNames, rowsOf, labelsOf, shortWhen, OTHER } from '/you/rows.js';
import { topBar } from '/all/top.js';
import { privacyHref, siteName } from '/all/site.js';
import { withLang } from '/today/dailies.js';
import { saveControls, saveGameHref } from '/you/save-controls.js';
import { SAVE_WORDS } from '/you/words.js';

// The Turkish has not been read by a native speaker. The site's name stays as it is in both languages.
const W = words({
  en: {
    guestHead: 'Play on another device', check: 'Check again', blocked: 'This browser blocks site storage. Allow storage to manage saves or sign in.',
    addCancelled: 'No passkey added. If this device already has a passkey for this account, try another device or passkey manager.',
    title: 'Your account', back: '← All games', privacy: 'Privacy',
    elsewhere: 'Accounts live on pocketpicnic.party. Your games here work the same without one.',
    noKeys: 'This browser can’t use passkeys. You can still back up and restore saves with a file.',
    guest1: 'Every game works without an account. Your saves stay in this browser.',
    guest2: 'A passkey lets you sync supported saves and settings across devices. No email or password.',
    create: 'Create a passkey account', signin: 'Sign in with a passkey',
    storedHead: 'What an account keeps',
    stored1: 'An account keeps supported game saves, settings, games you opened, Pocket results and club memberships, including club codes and member keys.',
    stored2: 'Your device or passkey manager holds your passkey. Your account stores its public key.',
    stored3: 'We don’t ask for an email or a name. Saves and settings can include a name you entered.',
    stored4: 'The account excludes play records and this browser’s recording ID.',
    ladders: 'Haul\'s and Crumbwar\'s ladders are separate and not part of an account.',
    lost: 'Signing out or losing your passkey leaves saves here. An account save replaces local progress only when you choose.',
    waiting: 'Your account has newer saves for {names}.', restorable: 'You can restore your account saves for {names}.', closeTabs: 'Close any other tabs of these games first, or they may save over what you bring in.', bring: 'Use account saves here',
    brought: 'Your account\'s saves are on this browser now.', available: 'Account saves are ready to bring in.',
    full: 'Not kept in your account (no room left in it): {names}.',
    exileEarlier: 'Exile · Early saves and settings',
    unityNote: 'Exile saves Alder Valley households automatically in this browser. Choose Households → Account copy to back up one household or update its copy. Saves marked “Early edition” can sync automatically. Your field album, private party access and original Unity campaign saves stay in this browser.', householdCopy: 'Manage an Exile household copy',
    choices: 'Different on this device and in your account: {names}. Pick which to keep below.',
    openFirst: 'Open these games here once, then bring them in: {names}.', differs: 'Not brought in (this browser\'s saved data has another shape): {names}.',
    again: 'Confirmed. Press again to finish.', signedOutKey: 'Passkey removed. It was the one this browser signed in with, so this browser is signed out. Its saves are still here.',
    dailyLimit: 'This network has made three accounts today. Try again tomorrow.', siteFull: 'New accounts are paused for now. Your saves here are safe.',
    redrawn: 'Your account changed on another device. Look again and pick.',
    keysHead: 'Your passkeys', keyMade: 'Passkey added {when}', remove: 'Remove', removed: 'Passkey removed.', lastKey: 'This is the account\'s only passkey, so it stays.',
    gamesHead: 'Kept in your account', add: 'Add another passkey', signout: 'Sign out', delete: 'Delete my account',
    signoutNote: 'Signing out or deleting the account leaves this device\'s saves as they are.',
    confirmText: 'Delete the account and every save it keeps? This cannot be undone. This device\'s saves stay.',
    confirmYes: 'Yes, delete it', confirmNo: 'Keep my account',
    summary: 'Signed in', passkeys: '{n} passkeys', 'passkeys.one': '1 passkey',
    synced: 'Synced {when}', notYet: 'Not synced yet', other: 'Other saved data', otherRow: 'Settings and other saved data',
    otherWhat: 'What is in "Settings and other saved data"?', otherIn: '{n} groups: the site\'s settings (language, music, clubs), saves of pages that are gone, and saved data this page has no game name for. Each is kept and synced like a game.', 'otherIn.one': '1 group: the site\'s settings (language, music, clubs), or saved data this page has no game name for. It is kept and synced like a game.',
    big: 'Not kept in your account (too large): {names}.',
    conflictHead: '{name}: different on this device and in your account',
    here: 'This device: {what}', there: 'Your account: {what}',
    keepHere: 'Keep this device\'s', useThere: 'Use my account\'s',
    noAccountSave: 'no save', accountRefreshFailed: 'Could not refresh your account.',
    clubsHead: 'Friends\' clubs: different on this device and in your account', noClubs: 'no clubs',
    empty: 'Your account\'s copy of this game has no save in it, so it was not used. This device\'s save is unchanged.',
    tooBig: 'Your account has no room for this save. Nothing was changed.',
    items: '{n} saved items', 'items.one': '1 saved item',
    night: 'night {n}', day: 'day {n}', level: 'level {n}', turn: 'turn {n}', round: 'round {n}', floor: 'floor {n}', lesson: 'lesson {n}',
    working: 'Working…', syncing: 'Syncing…', done: 'Up to date.', created: 'Account created.',
    welcome: 'Signed in.', added: 'Passkey added.',
    out: 'Signed out. This browser\'s saves are still here.', deleted: 'Account deleted. This browser\'s saves are still here.',
    ended: 'You were signed out. This browser\'s saves are still here.',
    cancelled: 'Nothing was changed.', busy: 'Too many tries from this network. Wait a minute and try again.',
    unknown: 'This passkey does not open an account here.', already: 'This device or passkey manager already has a passkey for this account.', failed: 'Couldn’t confirm the change. Check your account and try again.', otherTab: 'Another tab was using your account and went first. Try again.',
    someFailed: 'Some games did not sync: {names}. They will be tried again.',
    ...SAVE_WORDS.en,
  },
  tr: {
    guestHead: 'Başka bir cihazda oyna', check: 'Yeniden denetle', blocked: 'Bu tarayıcı site depolamasını engelliyor. Kayıtları yönetmek veya giriş yapmak için depolamaya izin ver.',
    addCancelled: 'Geçiş anahtarı eklenmedi. Bu cihazda zaten bir geçiş anahtarın varsa başka bir cihaz veya anahtar yöneticisi dene.',
    title: 'Hesabın', back: '← Bütün oyunlar', privacy: 'Gizlilik',
    elsewhere: 'Hesaplar pocketpicnic.party adresinde. Buradaki oyunların hesap olmadan da aynı çalışır.',
    noKeys: 'Bu tarayıcı geçiş anahtarı kullanamıyor. Kayıtlarını dosyaya yedekleyip dosyadan geri yükleyebilirsin.',
    guest1: 'Her oyun hesapsız da çalışır. Kayıtların bu tarayıcıda kalır.',
    guest2: 'Geçiş anahtarıyla desteklenen kayıtları ve ayarları cihazların arasında eşitle. E-posta veya şifre gerekmez.',
    create: 'Geçiş anahtarıyla hesap oluştur', signin: 'Geçiş anahtarıyla gir',
    storedHead: 'Hesap neleri tutar',
    stored1: 'Hesap, desteklenen oyun kayıtlarını, ayarlarını, açtığın oyunları, Cep sonuçlarını ve kulüp üyeliklerini kodları ve üye anahtarlarıyla birlikte saklar.',
    stored2: 'Geçiş anahtarın cihazında veya anahtar yöneticinde kalır. Hesabın açık anahtarı tutar.',
    stored3: 'E-posta veya ad istemeyiz. Yazdığın bir ad kayıtlarda veya ayarlarda yer alabilir.',
    stored4: 'Oyun günlükleri ve bu tarayıcının kayıt kimliği hesaba aktarılmaz.',
    ladders: 'Haul ve Crumbwar sıralamaları ayrıdır, hesaba dahil değildir.',
    lost: 'Çıkış yaptığında veya geçiş anahtarını kaybettiğinde kayıtların burada kalır. Hesap kaydı ancak sen seçtiğinde buradaki ilerlemenin yerini alır.',
    waiting: 'Hesabında daha yeni kayıtlar var: {names}.', restorable: 'Hesabındaki kayıtları geri yükleyebilirsin: {names}.', closeTabs: 'Önce bu oyunların açık başka sekmelerini kapat; yoksa getirdiklerinin üzerine kaydedebilirler.', bring: 'Hesap kayıtlarını burada kullan',
    brought: 'Hesabındaki kayıtlar artık bu tarayıcıda.', available: 'Hesabındaki kayıtları getirebilirsin.',
    full: 'Hesabında tutulmuyor (hesapta yer kalmadı): {names}.',
    exileEarlier: 'Exile · Eski kayıtlar ve ayarlar',
    unityNote: 'Exile, Alder Valley hanelerini bu tarayıcıya otomatik kaydeder. Bir haneyi hesabına yedeklemek veya yedeği güncellemek için Households → Account copy seçeneğini kullan. “Early edition” etiketli kayıtlar otomatik eşitlenebilir. Fotoğraf albümün, özel gruplara erişimin ve ilk Unity sürümünün kayıtları bu tarayıcıda kalır.', householdCopy: 'Exile hane kopyasını yönet',
    choices: 'Bu cihazda ve hesabında farklı: {names}. Aşağıda hangisinin kalacağını seç.',
    openFirst: 'Bu oyunları burada bir kez aç, sonra getir: {names}.', differs: 'Getirilmedi (bu tarayıcıdaki kayıtlı verinin yapısı farklı): {names}.',
    again: 'Onaylandı. Bitirmek için yeniden bas.', signedOutKey: 'Geçiş anahtarı kaldırıldı. Bu tarayıcı onunla giriş yapmıştı, bu yüzden çıkış yapıldı. Kayıtları hâlâ burada.',
    dailyLimit: 'Bu ağ bugün üç hesap oluşturdu. Yarın yeniden dene.', siteFull: 'Yeni hesaplar şimdilik durduruldu. Buradaki kayıtların güvende.',
    redrawn: 'Hesabın başka bir cihazda değişti. Yeniden bak ve seç.',
    keysHead: 'Geçiş anahtarların', keyMade: 'Geçiş anahtarı eklendi: {when}', remove: 'Kaldır', removed: 'Geçiş anahtarı kaldırıldı.', lastKey: 'Bu, hesabın tek geçiş anahtarı; o yüzden kalıyor.',
    gamesHead: 'Hesabında tutulanlar', add: 'Başka bir geçiş anahtarı ekle', signout: 'Çıkış yap', delete: 'Hesabımı sil',
    signoutNote: 'Çıkış yapmak ya da hesabı silmek bu cihazdaki kayıtları olduğu gibi bırakır.',
    confirmText: 'Hesap ve tuttuğu bütün kayıtlar silinsin mi? Bu geri alınamaz. Bu cihazdaki kayıtlar kalır.',
    confirmYes: 'Evet, sil', confirmNo: 'Hesabım kalsın',
    summary: 'Giriş yaptın', passkeys: '{n} geçiş anahtarı',
    synced: 'Eşitlendi: {when}', notYet: 'Henüz eşitlenmedi', other: 'Diğer kayıtlı veriler', otherRow: 'Ayarlar ve diğer kayıtlı veriler',
    // 2026-12-10: this Turkish has not been read by a native speaker.
    otherWhat: '"Ayarlar ve diğer kayıtlı veriler" satırında ne var?', otherIn: '{n} grup: sitenin ayarları (dil, müzik, kulüpler), artık olmayan sayfaların kayıtları ve bu sayfanın oyun adını bilmediği kayıtlı veriler. Her biri bir oyun gibi tutulur ve eşitlenir.',
    big: 'Hesabında tutulmuyor (çok büyük): {names}.',
    conflictHead: '{name}: bu cihazda ve hesabında farklı',
    here: 'Bu cihaz: {what}', there: 'Hesabın: {what}',
    keepHere: 'Bu cihazdakini tut', useThere: 'Hesabımdakini kullan',
    noAccountSave: 'kayıt yok', accountRefreshFailed: 'Hesabın yenilenemedi.',
    clubsHead: 'Arkadaş kulüpleri: bu cihazda ve hesabında farklı', noClubs: 'kulüp yok',
    empty: 'Hesabındaki kopyada bu oyunun kaydı yok, bu yüzden kullanılmadı. Bu cihazdaki kayıt değişmedi.',
    tooBig: 'Hesabında bu kayıt için yer yok. Hiçbir şey değişmedi.',
    items: '{n} kayıtlı öğe',
    night: '{n}. gece', day: '{n}. gün', level: '{n}. seviye', turn: '{n}. tur', round: '{n}. raunt', floor: '{n}. kat', lesson: '{n}. ders',
    working: 'Çalışıyor…', syncing: 'Eşitleniyor…', done: 'Güncel.', created: 'Hesap oluşturuldu.',
    welcome: 'Giriş yaptın.', added: 'Geçiş anahtarı eklendi.',
    out: 'Çıkış yaptın. Bu tarayıcının kayıtları hâlâ burada.', deleted: 'Hesap silindi. Bu tarayıcının kayıtları hâlâ burada.',
    ended: 'Oturumun kapandı. Bu tarayıcının kayıtları hâlâ burada.',
    cancelled: 'Hiçbir şey değişmedi.', busy: 'Bu ağdan çok fazla deneme yapıldı. Bir dakika bekleyip yeniden dene.',
    unknown: 'Bu geçiş anahtarı burada bir hesap açmıyor.', already: 'Bu cihazda ya da anahtar yöneticisinde bu hesap için zaten bir geçiş anahtarı var.', failed: 'Değişiklik doğrulanamadı. Hesabını kontrol edip yeniden dene.', otherTab: 'Başka bir sekme hesabını kullanıyordu ve öne geçti. Yeniden dene.',
    someFailed: 'Bazı oyunlar eşitlenmedi: {names}. Yeniden denenecekler.',
    ...SAVE_WORDS.tr,
  },
});
const { t, lang, setLang, apply } = W;
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// Accounts live on one host (a passkey belongs to it). localhost and 127.0.0.1 are the checks' own servers.
const HOME = location.hostname === HOST || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
// Game names: the small games' and the main games' lists (with their Turkish titles), then kit/games.json when it loads.
// A group with no name here (the site's settings, saves of retired pages, a database) is "Other saved data" (rows.js).
let gamesJson = [];
const names = () => ({ ...gameNames({ games: gamesJson, small: SMALL, main: MAIN }, lang()),
  exile: t('exileEarlier'), 'exile-households': t('localAlder') });
const local = saveControls({ t, lang, names, signedIn, onChange: refreshAfterLocalChange });
const displaySlug = slug => slug === WATCH_SCENE_GROUP ? 'watch' : slug;
const nameOf = slug => names()[displaySlug(slug)] ?? t('other');
const namesOf = slugs => labelsOf(slugs.map(displaySlug), names(), t('other')).join(', ');
const emptyHash = await hashGroup('site', {});
const what = p => (p?.at ? t(p.at[0], { n: p.at[1] }) : t.count('items', p?.items ?? 0));
const when = ms => new Intl.DateTimeFormat(lang(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ms));
let view = 'none', last = null, busy = false;

function show(which) {
  if (view !== which) $('confirm').hidden = true;
  view = which;
  for (const id of ['blocked', 'elsewhere', 'nokeys', 'guest', 'account']) $(id).hidden = id !== which;
}
const say = text => { $('status').textContent = text; };
function sayError(error, cancelled = 'cancelled') {
  if (error?.confirmed) say(t('again'));
  else if (error?.superseded) say(t('otherTab'));
  else if (error?.name === 'NotAllowedError' || error?.name === 'AbortError') say(t(cancelled));
  else if (error?.name === 'InvalidStateError') say(t('already'));
  else if (error?.status === 429 && error?.body?.error === 'daily limit') say(t('dailyLimit'));
  else if (error?.status === 503 && error?.body?.error === 'site full') say(t('siteFull'));
  else if (error?.status === 429) say(t('busy'));
  else if (error?.status === 401 && view === 'guest') say(t('unknown'));
  else if (error?.status === 409 && error?.body?.error === 'last passkey') say(t('lastKey'));
  else if (error instanceof EmptyCopy) say(t('empty'));
  // A Keep the account cannot hold: the save is over the body cap, or the account or site is full (413).
  else if (error?.status === 413) say(t('tooBig'));
  else if (globalThis.navigator?.onLine === false) say(offlineLine());
  else say(t('failed'));
}

function render() {
  if (view === 'elsewhere' || view === 'nokeys' || view === 'blocked') return;
  let record;
  try { record = readRecord(localStorage.getItem(RECORD)); }
  catch { show('blocked'); $('local-saves').hidden = true; return; }
  if (!record) { show('guest'); return; }
  show('account');
  $('summary').textContent = `${t('summary')}${last?.passkeys ? ' · ' + t.count('passkeys', last.passkeys) : ''}`;
  // One line per game, by name; everything without a game name is one row (rows.js). The time is short; the full one is
  // the tooltip.
  const list = $('games'); list.replaceChildren();
  const { rows, other } = rowsOf(keptGroups(record, emptyHash), names(), lang());
  const row = (slug, name, t0) => {
    const li = el('li'); li.dataset.slug = slug;
    const href = saveGameHref(slug, lang());
    const n = el(href ? 'a' : 'span', 'name', name); n.title = name;
    if (href) n.href = href;
    const w = el('span', 'when', t0 ? shortWhen(t0, lang()) : t('notYet')); if (t0) w.title = t('synced', { when: when(t0) });
    li.append(n, w); list.append(li);
  };
  for (const r of rows) row(r.slug, r.name, r.t);
  if (other) { row(OTHER, t('otherRow'), other.t); list.lastChild.classList.add('other'); }
  $('otherMore').hidden = !other;
  $('otherCount').textContent = other ? t.count('otherIn', other.slugs.length) : '';
  const big = last?.big ?? [], full = last?.full ?? [], waiting = last?.waiting ?? [];
  const line = (id, key, list) => { $(id).hidden = !list.length; $(id).textContent = list.length ? t(key, { names: namesOf(list) }) : ''; };
  line('big', 'big', big); line('full', 'full', full);
  line('choices', 'choices', last?.choices ?? []); line('openFirst', 'openFirst', last?.openFirst ?? []); line('differs', 'differs', last?.differs ?? []);
  $('unity').hidden = !last?.unity && !rows.some(r => r.slug === 'exile');
  const restorable = last?.restorable ?? [], newer = waiting.filter(slug => !restorable.includes(slug));
  $('waiting').hidden = !waiting.length;
  $('waitingNames').textContent = [
    newer.length && t('waiting', { names: namesOf(newer) }),
    restorable.length && t('restorable', { names: namesOf(restorable) }),
  ].filter(Boolean).join(' ');
  // Passkeys: when each was added; Remove while there are two or more. No ids are shown.
  const keys = $('keys'); keys.replaceChildren();
  for (const k of last?.keys ?? []) {
    const li = el('li'); li.dataset.ref = k.ref;
    li.append(el('span', 'name', t('keyMade', { when: when(k.createdAt) })));
    if ((last.keys.length ?? 0) > 1) {
      const b = el('button', 'remove', t('remove')); b.type = 'button';
      b.addEventListener('click', () => run(async () => {
        if ((await removePasskey(k.ref)).signedOut) { last = null; return { signedIn: false, removedOwn: true }; }
        return syncAccount({ sendOnly: true, settings: true, cards: true });
      }, r => (r?.removedOwn ? t('signedOutKey') : afterSync(r, t('removed')))));
      li.append(b);
    }
    keys.append(li);
  }
  const box = $('conflicts'); box.replaceChildren();
  for (const c of last?.conflicts ?? []) {
    const card = el('div', 'conflict'); card.dataset.slug = c.slug;
    const keep = el('button', 'keep', t('keepHere'));
    keep.type = 'button';
    keep.addEventListener('click', () => settle(c, 'keep'));
    const actions = el('div', 'actions'); actions.append(keep);
    if (!c.accountEmpty) {
      const use = el('button', 'use', t('useThere')); use.type = 'button';
      use.addEventListener('click', () => settle(c, 'use'));
      actions.append(use);
    }
    // The friends' clubs card (account-sync.js clubsNeedChoice) lists each side's clubs by name.
    const side = list => (c.kind === 'clubs' ? (list.length ? list.join(', ') : t('noClubs')) : what(list));
    card.append(el('h3', null, c.kind === 'clubs' ? t('clubsHead') : t('conflictHead', { name: nameOf(c.slug) })), el('p', 'here', t('here', { what: side(c.here) })), el('p', 'there', t('there', { what: c.accountEmpty ? t('noAccountSave') : side(c.account) })), actions);
    box.append(card);
  }
}

async function run(work, ok, cancelled) {
  if (busy || local.busy) return;
  busy = true; $('local-saves').inert = true;
  for (const b of document.querySelectorAll('.profile button')) b.disabled = true;
  say(t('working'));
  try { const result = await work(); if (result && typeof result === 'object' && 'signedIn' in result) last = result; say(ok(result)); }
  catch (error) { sayError(error, cancelled); }
  finally {
    busy = false; $('local-saves').inert = false;
    for (const b of document.querySelectorAll('.profile button')) b.disabled = false;
    render(); local.refresh();
  }
}
const afterSync = (result, fine) => {
  if (result?.ended) return t('ended');
  if (result?.failed?.length) return t('someFailed', { names: namesOf(result.failed) });
  if (result?.choices?.length) return t('choices', { names: namesOf(result.choices) });
  if (result?.openFirst?.length) return t('openFirst', { names: namesOf(result.openFirst) });
  if (result?.differs?.length) return t('differs', { names: namesOf(result.differs) });
  if (result?.big?.length) return t('big', { names: namesOf(result.big) });
  if (result?.full?.length) return t('full', { names: namesOf(result.full) });
  return fine;
};
// A pick settles that game over the version its card showed, then a pass that only sends. If the account changed on
// another device since the card was drawn, nothing is written and the cards are drawn again.
// "Use my account's" for a game whose database this browser lacks, or has in another shape, writes nothing: the page
// says to open the game here first (or that it differs).
const settle = (c, pick) => run(async () => {
  try { return await settleConflict(c.slug, pick, c.v, { choice: c }); } catch (error) {
    if (error?.status === 409) { note = t('redrawn'); return passOnLoad(); }
    if (error instanceof EmptyCopy) { note = t('empty'); return passOnLoad(); }
    if (error?.reason) { note = t(error.reason === 'missing' ? 'openFirst' : 'differs', { names: nameOf(c.slug) }); return passOnLoad(); }
    throw error;
  }
}, r => (note ? ((r = note), (note = ''), r) : afterSync(r, t('done'))));
let note = '';
// A pass on this page only sends and draws the cards; the account's copy is written here only when the player presses
// Bring them in or picks on a card.
const passOnLoad = () => syncAccount({ sendOnly: true, settings: true, cards: true });
const look = () => run(passOnLoad, r => afterSync(r, r?.waiting?.length ? t('available') : t('done')));

async function refreshAfterLocalChange(slugs) {
  if (view !== 'account' || !signedIn()) return;
  const elsewhere = slug => !slugs.includes(displaySlug(slug));
  if (last) last = { ...last, conflicts: last.conflicts.filter(c => elsewhere(c.slug)),
    choices: last.choices.filter(elsewhere), waiting: last.waiting.filter(elsewhere), restorable: last.restorable.filter(elsewhere) };
  render();
  try {
    last = await passOnLoad();
    say(afterSync(last, last.waiting?.length ? t('available') : ''));
  } catch { say(t('accountRefreshFailed')); }
  render();
}

$('create').addEventListener('click', () => run(createAccount, r => afterSync(r, t('created'))));
$('signin').addEventListener('click', () => run(signIn, r => afterSync(r, r?.waiting?.length ? t('available') : t('welcome'))));
$('bring').addEventListener('click', () => run(() => syncAccount(), r => afterSync(r, r?.conflicts?.length ? t('done') : t('brought'))));
$('check').addEventListener('click', look);
$('add').addEventListener('click', () => run(async () => { await addPasskey(); return passOnLoad(); }, r => afterSync(r, t('added')), 'addCancelled'));
$('signout').addEventListener('click', () => run(async () => { await signOut(); last = null; }, () => t('out')));
$('delete').addEventListener('click', () => { $('confirm').hidden = false; $('confirmNo').focus(); });
$('confirmNo').addEventListener('click', () => { $('confirm').hidden = true; $('delete').focus(); });
$('confirmYes').addEventListener('click', () => run(async () => { await deleteAccount(); last = null; $('confirm').hidden = true; }, () => t('deleted')));

// Top right: Account (this page, so not a link) and the language menu (all/top.js).
function drawWords() {
  apply();
  document.title = `${t('title')} · ${siteName(lang())}`;
  $('privacy').href = privacyHref(lang());
  $('back').href = $('home').href = withLang('/', lang());
  header.draw();
}
const header = topBar({ lang, pick: code => { setLang(code); drawWords(); render(); local.draw(); } });

// For the page checks: which view is on and the last sync result.
window.youState = () => ({ view, last, busy });

drawWords();
let storageWorks = true;
try { localStorage.getItem(RECORD); } catch { storageWorks = false; }
if (!storageWorks) {
  $('local-saves').hidden = true;
  show('blocked');
} else if (!HOME) {
  show('elsewhere');
} else if (!passkeysWork()) {
  show('nokeys');
} else {
  render();
  if (signedIn()) look();
}
if (storageWorks) local.refresh();
fetch('/kit/games.json').then(r => r.json()).then(j => { gamesJson = Array.isArray(j?.games) ? j.games : []; render(); local.draw(); }).catch(() => {});
