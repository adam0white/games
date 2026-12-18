export const PAGE_GUARD_MS = 350;

/** A pointer must start on the control that will receive its click. */
export function pageControls() {
  const openedAt = performance.now();
  const ready = () => performance.now() - openedAt >= PAGE_GUARD_MS;

  function bind(button: HTMLButtonElement | null, act: () => void, available = () => true) {
    if (!button) return;
    let press: number | undefined;
    const enabled = () => button.isConnected && ready() && available();
    button.addEventListener('pointerdown', (event) => {
      press = event.button === 0 && event.isPrimary && enabled() ? event.pointerId : undefined;
    });
    button.addEventListener('pointercancel', () => {
      press = undefined;
    });
    button.addEventListener('click', (event) => {
      const ownPress = press !== undefined && (!('pointerId' in event) || event.pointerId === press);
      press = undefined;
      if (enabled() && (event.detail === 0 || ownPress)) act();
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
