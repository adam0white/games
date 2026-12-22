// When the page loses the screen: another app, a phone call, a locked phone, another tab or window.
// A game calls its own pause from here; pausing an already paused game must be harmless.
// Tab is not leaving: Tab past the last control (or before the first) moves focus to the browser's own bar, and the
// window fires blur with the page still in view. That blur does not pause (2026-12-14 playtests: Tab opened Pause in
// Grapevine and Alibi, so a keyboard player could not reach the board). A real leave after a Tab still pauses, through
// visibilitychange or pagehide, or through the next blur.
const TAB_BLUR_MS = 250;
let tabAt = -Infinity;
if (typeof addEventListener === 'function') addEventListener('keydown', event => { if (event.key === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey) tabAt = performance.now(); }, true);
export const blurFromTab = (now = performance.now()) => now - tabAt < TAB_BLUR_MS && !document.hidden;
// ?labNoAutoPause=1 (docs/agent-play.md): the game does not pause when the window loses focus or the tab is hidden, for
// playtests that share one browser between pages. Leaving the page (pagehide) still pauses. A hidden tab's frames are
// throttled by the browser all the same.
let autoPause = true;
try { autoPause = new URLSearchParams(location.search).get('labNoAutoPause') !== '1'; } catch { /* no location: a test */ }
export const autoPauses = () => autoPause;
// ?labPace=0.5&labRunSource=agent (docs/agent-play.md): the game's clock runs at that share of real time (0.1 to 1), for a
// tester that needs 10 to 50 seconds a move (2026-12-15 playtests: timed games could not be judged at all). A game opts in
// with slowPace(rec) after it makes its recorder; none with a shared score board does. It slows performance.now() and the
// time a frame is given, and every run's start record says labPace. Sound, setTimeout and the wall clock keep real time.
export function slowPace(rec) {
  let pace = 1;
  try { const q = new URLSearchParams(location.search); if (q.get('labRunSource') === 'agent') pace = Number(q.get('labPace')) || 1; } catch { /* no location: a test */ }
  if (!(pace >= 0.1 && pace < 1)) return 1;
  const now = performance.now.bind(performance), t0 = now(), at = t => t0 + (t - t0) * pace;
  performance.now = () => at(now());
  const raf = requestAnimationFrame.bind(globalThis);
  globalThis.requestAnimationFrame = fn => raf(t => fn(at(t)));
  const start = rec?.start;
  if (start) rec.start = info => start.call(rec, { ...info, labPace: pace });
  return pace;
}
export function onLeave(pause) {
  document.addEventListener('visibilitychange', () => { if (document.hidden && autoPause) pause(); });
  addEventListener('blur', () => { if (autoPause && !blurFromTab()) pause(); });
  addEventListener('pagehide', () => pause());
}
// P or Escape toggles pause. Returns true when the key was a pause key, so the game can skip it.
export const isPauseKey = event => !event.repeat && (event.key === 'p' || event.key === 'P' || event.key === 'Escape');
// True when the key belongs to the focused control, not to the game: Enter or Space on a button, link or summary (its own
// activation), and any key but Escape in a field (typing). A game's window key handler returns early on it, before its shortcuts
// and before preventDefault, so Enter on Pause pauses instead of acting on the board underneath, and P in a room-code field types P.
// Arrows and number keys on a focused button still reach the game: after a click on Resume, focus stays on a button.
export const onControl = event => {
  const el = event.target;
  if (!el?.closest || event.key === 'Escape') return false;
  if (el.closest('input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable]:not([contenteditable=false])')) return true;
  return (event.key === 'Enter' || event.key === ' ') && !!el.closest('button, a[href], summary, input, [role=button], [role=link]');
};
