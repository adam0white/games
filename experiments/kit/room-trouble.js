// Why a room or a table cannot be reached, in one sentence, the same in every game. A page cannot see the reason a
// WebSocket failed, so it asks for one small file: when that arrives, the site is fine and only the live connection is not.
const WORDS = {
  en: { blocked: 'The page loads, but the live connection does not. This network or browser may be blocking it.', offline: 'There is no connection right now.' },
  tr: { blocked: 'Sayfa açılıyor ama canlı bağlantı kurulamıyor. Bu ağ veya tarayıcı engelliyor olabilir.', offline: 'Şu an bağlantı yok.' },
};
export async function roomTrouble(lang = 'en', fetcher = globalThis.fetch, ms = 5000) {
  let up = false;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms); // AbortSignal.timeout is newer than some phones
  try { up = (await fetcher('/kit/build.json', { cache: 'no-store', credentials: 'omit', signal: stop.signal })).ok; } catch { /* offline */ } finally { clearTimeout(timer); }
  return (WORDS[lang] ?? WORDS.en)[up ? 'blocked' : 'offline'];
}
