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
export function openGamePanel(root: HTMLElement, className: string, markup: string, onClose?: () => void) {
  const previous = document.activeElement as HTMLElement | null;
  const el = document.createElement('div');
  el.className = className;
  el.innerHTML = markup;
  root.inert = true;
  root.after(el);
  const close = () => {
    if (!el.isConnected) return;
    el.remove();
    root.inert = false;
    onClose?.();
    previous?.focus({ preventScroll: true });
  };
  el.addEventListener('click', (event) => {
    if (event.target === el) close();
  });
  el.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
    }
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
