export const PAGE_GUARD_MS = 350;

/** A tap must start and end on the same control. */
export function pageControls() {
  const openedAt = performance.now();
  const ready = () => performance.now() - openedAt >= PAGE_GUARD_MS;

  function bind(button: HTMLButtonElement | null, act: () => void, available = () => true) {
    if (!button) return;
    let press: { id: number; x: number; y: number } | undefined;
    const enabled = () => button.isConnected && ready() && available();
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !event.isPrimary) return;
      press = enabled() ? { id: event.pointerId, x: event.clientX, y: event.clientY } : undefined;
    });
    for (const type of ['pointercancel', 'pointerleave'] as const)
      button.addEventListener(type, (event) => {
        if (event.pointerId === press?.id) press = undefined;
      });
    button.addEventListener('pointerup', (event) => {
      if (!press || event.pointerId !== press.id) return;
      const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10;
      press = undefined;
      if (event.button === 0 && !moved && enabled()) act();
    });
    // Keyboard and assistive activation arrive without a pointer sequence.
    button.addEventListener('click', (event) => {
      if (event.detail === 0 && enabled()) act();
    });
  }

  return { ready, bind };
}

/** Once the last line has been in view, going back to reread stays optional. */
export function readingEnd(region: HTMLElement) {
  let seen = false;
  const atEnd = () =>
    region.clientHeight === 0 || region.scrollHeight - region.scrollTop - region.clientHeight <= 2;
  const remember = () => {
    seen ||= atEnd();
  };
  region.addEventListener('scroll', remember, { passive: true });
  return {
    unread: () => !seen && !atEnd(),
    revealMore() {
      remember();
      if (seen) return false;
      region.scrollTop += Math.max(1, region.clientHeight - 24);
      remember();
      return true;
    },
    stop: () => region.removeEventListener('scroll', remember),
  };
}
