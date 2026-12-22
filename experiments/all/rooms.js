// The four rooms (owner, 2026-12-16: "Top bar should say our brand, and then it still has a place for account and setting
// cog"). The tabs read as the site's name (owner, 2026-12-16: "Pocket Picnic (dot) Party [...] pocket being the small games and
// picnic the default tab"): Pocket (/small/), Picnic (/), the dot, which is Daily (/today/) and holds its number, and Party (/party/). Each page writes the top bar and the tab
// bar in its own HTML, so they hold their size and work without a script; this names them in the page's language, keeps
// ?lang= on the tabs, opens the Settings sheet from the cog or from #settings, and puts two quiet marks on the tabs: how
// many of today's dailies are left (or, with none left, how long until the new ones), and a dot on Party when something is new since this browser last looked there.
//   const room = rooms({ room: 'today', lang, pick: code => { setLang(code); redraw(); }, closed: () => redraw() });
//   room.draw()             after the page's language changes
//   room.account(state)     the Account entry's dot (all/top.js)
//   motion: { on(), toggle() }   the Games page passes its own Motion switch; elsewhere the stored choice is used
import { topBar } from './top.js';
import { siteName } from './site.js';
import { read, readJson, write } from '../kit/save.js';
import { today } from '../today/dailies.js';
import { NEWS } from '../today/news.js';
import { newsSince, SEEN } from './played.js';

const WORDS = {
  en: { games: 'picnic', small: 'pocket', today: 'daily', party: 'party', rooms: 'Rooms', left: '{n} left to play', allDone: 'all played, new games in {in}', inH: '{n}h', inM: '{n}m', fresh: 'something new',
    settings: 'Settings', close: 'Close', setLang: 'Language', setMotion: 'Moving previews', setMotionNote: 'The short loops on the Picnic page.',
    setMusic: 'Music', setMusicNote: 'In most games with music. Lantern keeps its own switch.', setSound: 'Pocket page sounds', setSoundNote: 'Each game has its own Sound switch.',
    install: 'Install app', ios: 'In Safari, tap Share, then Add to Home Screen. The app starts with its own empty storage.',
    carry: 'Back up all in Safari, then restore from a file in the app. You can also use an account for supported saves.', saves: 'Saves and account',
    setOffline: 'Offline', setOfflineNote: 'Keep copies as you play. Turning this off removes the copies. Game saves stay.',
    onlineOnly: 'Crumbwar, Haul (including ranked play), Cinderhill rooms, clubs and scoreboards need a connection. Lantern and story games aren’t included here.',
    stored: '{size} MB on this device', savedGames: 'Games on this device', noCopies: 'No games copied yet.', choose: 'Choose solo games',
    keep: 'Keep this game for offline play', checking: 'Checking copies…', copying: 'Copying…', refresh: 'Refresh copy',
    noSpace: 'Not enough space to keep this game offline.', cleanupFailed: 'Couldn’t remove offline copies. Try again.',
    copyFailed: 'Couldn’t finish copying. Check your connection and free space, then try again.', unavailable: 'Can’t check copies right now. Try again when connected.', retry: 'Try again', about: 'About', privacy: 'Privacy', follow: 'Follow (feed)' },
  // The rooms' names and "Party" (2026-12-16): this Turkish has not been read by a native speaker.
  tr: { games: 'piknik', small: 'cep', today: 'günlük', party: 'parti', rooms: 'Odalar', left: '{n} oyun kaldı', allDone: 'hepsi oynandı, yeni oyunlara {in}', inH: '{n}sa', inM: '{n}dk', fresh: 'yeni bir şey var',
    settings: 'Ayarlar', close: 'Kapat', setLang: 'Dil', setMotion: 'Hareketli önizlemeler', setMotionNote: 'Piknik sayfasındaki kısa döngüler.',
    setMusic: 'Müzik', setMusicNote: 'Müziği olan çoğu oyunda. Fener kendi anahtarını kullanır.', setSound: 'Cep sayfasının sesleri', setSoundNote: 'Her oyunun kendi Ses anahtarı vardır.',
    install: 'Uygulamayı yükle', ios: 'Safari’de Paylaş’a, ardından Ana Ekrana Ekle’ye dokun. Uygulama kendi boş depolama alanıyla açılır.',
    carry: 'Safari’de Tümünü yedekle’yi, ardından uygulamada Dosyadan geri yükle’yi seç. Desteklenen kayıtlar için hesap da kullanabilirsin.', saves: 'Kayıtlar ve hesap',
    setOffline: 'Çevrimdışı', setOfflineNote: 'Oynarken kopya tut. Kapatınca kopyalar silinir. Oyun kayıtların kalır.',
    onlineOnly: 'Crumbwar, Haul (dereceli oyun dahil), Cinderhill odaları, kulüpler ve puan tabloları internet bağlantısı gerektirir. Fener ve hikâye oyunları bu listeye dahil değil.',
    stored: 'Bu cihazda {size} MB', savedGames: 'Bu cihazdaki oyunlar', noCopies: 'Henüz oyun kopyalanmadı.', choose: 'Tek kişilik oyunları seç',
    keep: 'Bu oyunu çevrimdışı oynamak için sakla', checking: 'Kopyalar kontrol ediliyor…', copying: 'Kopyalanıyor…', refresh: 'Kopyayı yenile',
    noSpace: 'Bu oyunu çevrimdışı saklamak için yeterli alan yok.', cleanupFailed: 'Çevrimdışı kopyalar silinemedi. Tekrar dene.',
    copyFailed: 'Kopyalama tamamlanamadı. Bağlantını ve boş alanı kontrol edip tekrar dene.', unavailable: 'Kopyalar şu anda kontrol edilemiyor. Bağlandığında tekrar dene.', retry: 'Tekrar dene', about: 'Hakkında', privacy: 'Gizlilik', follow: 'Takip et (akış)' },
};
export const ROOMS = { small: '/small/', games: '/', today: '/today/', party: '/party/' };
// When this browser last opened Party: a time in ms. Nothing else about the visit is kept.
export const PARTY_SEEN = 'hub:party';
// A cog: eight square teeth round a hub.
const GEAR = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><circle cx="12" cy="12" r="3.1"/><path d="M10.2 4.7L10.6 1.9L13.4 1.9L13.8 4.7L15.9 5.6L18.1 3.9L20.1 5.9L18.4 8.1L19.3 10.2L22.1 10.6L22.1 13.4L19.3 13.8L18.4 15.9L20.1 18.1L18.1 20.1L15.9 18.4L13.8 19.3L13.4 22.1L10.6 22.1L10.2 19.3L8.1 18.4L5.9 20.1L3.9 18.1L5.6 15.9L4.7 13.8L1.9 13.4L1.9 10.6L4.7 10.2L5.6 8.1L3.9 5.9L5.9 3.9L8.1 5.6z"/></svg>';

export function rooms({ room, lang, pick, motion = null, closed = () => {} }) {
  const $ = id => document.getElementById(id), two = () => (String(lang() || '').slice(0, 2) === 'tr' ? 'tr' : 'en');
  const t = (key, vars = {}) => (WORDS[two()][key] ?? WORDS.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  const top = topBar({ lang, pick });
  const bar = $('rooms'), tabs = [...(bar?.querySelectorAll('a') ?? [])];
  const badges = Object.fromEntries(tabs.filter(a => a.querySelector('.rmark')).map(a => [a.dataset.room, a]));
  const gear = $('gear');
  if (gear) { gear.innerHTML = GEAR; gear.hidden = false; gear.setAttribute('aria-haspopup', 'dialog'); }
  function draw() {
    const language = two(), turkish = language === 'tr', name = $('brand'), home = $('home');
    const full = siteName(language), last = full.lastIndexOf(' '), q = turkish ? '?lang=tr' : '';
    if (name) {
      // The name is not translated (owner, 2026-12-22: "don't translate to other languages, use as is across").
      const dot = document.createElement('span'); dot.className = 'brand-dot'; dot.setAttribute('aria-hidden', 'true');
      const tail = document.createElement('span'); tail.className = 'brand-tail'; tail.textContent = full.slice(last + 1);
      name.replaceChildren(full.slice(0, last + 1), dot, tail);
    }
    if (home) { home.setAttribute('href', '/' + q); home.setAttribute('aria-label', full); }
    if (bar) {
      bar.setAttribute('aria-label', t('rooms'));
      for (const a of tabs) {
        const key = a.dataset.room; a.setAttribute('href', ROOMS[key] + q); a.querySelector('.rname').textContent = t(key);
      }
    }
    if (gear) { gear.setAttribute('aria-label', t('settings')); gear.title = t('settings'); }
    top.draw();
    drawMarks();
  }
  function mark(key, text, words) {
    const a = badges[key]; if (!a) return;
    const m = a.querySelector('.rmark'); m.hidden = !words;
    if (m.textContent !== text) m.textContent = text;
    const said = a.querySelector('.rsr'), label = words && ', ' + words;
    if (said.textContent !== label) said.textContent = label;
  }
  // Read both marks with the labels, and refresh them on return and at UTC midnight.
  function drawMarks() {
    const now = new Date(), left = today({ json: k => readJson(k, null) }, now).filter(d => !d.locked && !d.done).length;
    if (left) mark('today', String(left), t('left', { n: left }));
    else {
      const min = Math.ceil((864e5 - now.getTime() % 864e5) / 6e4);
      const wait = min >= 60 ? t('inH', { n: Math.floor(min / 60) }) : t('inM', { n: min });
      mark('today', wait, t('allDone', { in: wait }));
    }
    const badge = badges.today?.querySelector('.rmark'); badge?.classList.toggle('rest', !left);
    // Fewer left than when this tab last looked: the number hops once.
    try { const was = Number(sessionStorage.getItem('rooms:left') ?? NaN); if (left < was) { badge?.classList.remove('hop'); void badge?.offsetWidth; badge?.classList.add('hop'); } sessionStorage.setItem('rooms:left', String(left)); } catch { /* no hop */ }
    const seen = Number(read(PARTY_SEEN)) || readJson(SEEN, null)?.prev; // a browser that never opened Party: since its last visit
    mark('party', '', room !== 'party' && newsSince(NEWS, seen) ? t('fresh') : '');
  }
  // The moving previews' switch, for the pages that have no Motion button of their own (the key is the Games page's).
  const stored = () => read('all:set:previews'), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const moving = motion ?? { on: () => (stored() ? stored() !== 'still' : !calm()), toggle: () => write('all:set:previews', moving.on() ? 'still' : 'moving') };
  async function openSettings() {
    const { openSettings: open } = await import('/all/extras.js');
    return open({ lang, t, pickLang: code => { pick(code); document.dispatchEvent(new Event('top:lang')); }, ask: top.ask, askWord: top.askWord, motion: moving,
      closed: () => { if (location.hash === '#settings') { try { history.replaceState(history.state, '', location.pathname + location.search); } catch {} } closed(); } });
  }
  const asked = () => { if (location.hash === '#settings') openSettings().catch(() => {}); };
  gear?.addEventListener('click', () => { openSettings().catch(() => {}); });
  addEventListener('hashchange', asked);
  if (room === 'party') write(PARTY_SEEN, String(Date.now()));
  const again = () => { if (!document.hidden) drawMarks(); };
  // The crossfade is for the rooms. A press that leaves for a game ends it here: the browser would end it itself, as an unhandled error.
  addEventListener('pageswap', e => {
    const v = e.viewTransition; if (!v) return;
    for (const p of [v.ready, v.finished]) p?.catch(() => {});
    let to = ''; try { to = new URL(e.activation.entry.url).pathname; } catch {}
    if (!Object.values(ROOMS).includes(to)) v.skipTransition();
  });
  setTimeout(asked, 350);
  addEventListener('pageshow', e => {
    if (!e.persisted) return;
    const saved = read('kit:lang');
    if ((saved === 'en' || saved === 'tr') && saved !== two()) {
      pick(saved);
      document.dispatchEvent(new Event('top:lang'));
    } else again();
  });
  document.addEventListener('visibilitychange', again);
  setInterval(again, 60e3); // the time left, and a new day at midnight UTC
  return { draw, account: top.account, openSettings, menu: top };
}
