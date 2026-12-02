// When the page loses the screen: another app, a phone call, a locked phone, another tab or window.
// A game calls its own pause from here; pausing an already paused game must be harmless.
export function onLeave(pause) {
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('blur', () => pause());
  addEventListener('pagehide', () => pause());
}
// P or Escape toggles pause. Returns true when the key was a pause key, so the game can skip it.
export const isPauseKey = event => event.key === 'p' || event.key === 'P' || event.key === 'Escape';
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
