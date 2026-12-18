/** The shared menu order. Each story supplies its own controls and binds its own events. */
export function gameMenuSections({
  pictures,
  sound,
  guide,
  pace,
  feedback,
  title,
  games,
  tools,
}: {
  pictures: string;
  sound: string;
  guide: string;
  pace?: string;
  feedback: string;
  title?: string;
  games: string;
  tools: string;
}): string {
  return `<div class="game-menu-sections">
    <section><h3>Pictures</h3>${pictures}</section>
    <section><h3>Sound</h3>${sound}</section>
    <section><h3>Guide (hints)</h3>${guide}</section>
    ${pace ? `<section><h3>Pace and timer</h3>${pace}</section>` : ''}
    <section><h3>${feedback}</h3></section>
    ${title ? `<section><h3>${title}</h3></section>` : ''}
    <section><h3>${games}</h3></section>
    <details class="more-tools"><summary>More tools</summary>${tools}</details>
  </div>`;
}

/** A story panel that keeps keyboard focus and leaves the page underneath in place. */
export function openGamePanel(
  root: HTMLElement,
  opener: HTMLElement,
  className: string,
  markup: string,
  onClose?: () => void,
) {
  const el = document.createElement('div');
  el.className = className;
  el.innerHTML = markup;
  root.inert = true;
  root.after(el);
  const close = () => {
    if (!el.isConnected) return;
    document.removeEventListener('keydown', dismissOnEscape);
    el.remove();
    root.inert = false;
    onClose?.();
    opener.focus({ preventScroll: true });
  };
  el.addEventListener('click', (event) => {
    if (event.target === el) close();
  });
  // A pointer click on a menu button can leave keyboard focus outside the panel.
  const dismissOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    close();
  };
  document.addEventListener('keydown', dismissOnEscape);
  el.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const controls = [
      ...el.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input, summary'),
    ].filter((node) => node.getClientRects().length);
    const first = controls[0];
    const last = controls.at(-1);
    if (document.activeElement !== (event.shiftKey ? first : last)) return;
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  });
  el.querySelector<HTMLElement>('[data-close]')?.addEventListener('click', close);
  el.querySelector<HTMLElement>('[data-close]')?.focus();
  return { el, close };
}
