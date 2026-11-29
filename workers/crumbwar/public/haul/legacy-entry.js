// During deployment an old HTML document can still request its entry module.
// An already-running ranked lobby also imports the old play module to start a
// match. Only this second case needs the game exports in its existing document.
const lobby = new URL(import.meta.url).searchParams.get('entry') === 'lobby';
const oldPlayPage = /^\/crumbwar\/haul(?:\/|$)/.test(location.pathname);
let game;
if (lobby || oldPlayPage) {
  const queuedFrame = !lobby && window !== window.top && new URLSearchParams(location.search).has('queued');
  location.replace((queuedFrame ? '/haul/play/' : '/haul/') + location.search + location.hash);
} else {
  game = await import('./play/haul.js');
}
export const start = game?.start, finishDuel = game?.finishDuel, haulReady = game?.haulReady;
