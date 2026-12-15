/** What Halil's month and the phone call share on the page: how a line is printed, and reading to its end. */
import { type Line, lines } from '../campaign/halil/lines.ts';

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const name = (who: string) =>
  who.replace(/^[^,]+/, (w) => (w === 'RIZA' ? 'Rıza' : w.charAt(0) + w.slice(1).toLocaleLowerCase('en')));
function lineHtml(l: Line): string {
  if (l.kind === 'speech')
    return `<p class="hl-speech"><span class="hl-who">${esc(name(l.who))}</span> ${esc(l.text)}</p>`;
  if (l.kind === 'pencil') return pencilHtml(l.text);
  if (l.kind === 'hers') return `<p class="hl-hers">“${esc(l.text)}”</p>`;
  return `<p>${esc(l.text)}</p>`;
}
export const pencilHtml = (text: string) =>
  `<p class="hl-pencil"><span class="sr-only">The other voice: </span>${esc(text)}</p>`;
export const html = (raw: Parameters<typeof lines>[0]) => lines(raw).map(lineHtml).join('');

export const go = (label: string, id = 'hl-go') =>
  `<button class="primary" id="${id}" data-onward="${label}">${label}</button>`;
export const reading = (inner: string) =>
  `<div class="hl-read"><div class="hl-text" id="hl-text" role="region" aria-label="What happens" tabindex="0">${inner}</div></div>`;
/** Above a choice, for words that do not fit. A page with only one way on uses that button instead. */
export const more = '<button class="hl-more" id="hl-more" hidden>More</button>';

/** The way on waits until the last line has been on the screen. `read` runs after each screenful. */
export function reader(page: HTMLElement, read: () => void) {
  /** The end of this page's words has been on the screen. */
  let reachedEnd = false;
  const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => fade());

  function fade() {
    const text = page.querySelector<HTMLElement>('#hl-text');
    if (!text) return;
    // Measured at the last line, not at the blank space under it.
    const last = [...text.children].reverse().find((el) => !(el as HTMLElement).hidden);
    const rest =
      !!last &&
      last.getBoundingClientRect().bottom > text.getBoundingClientRect().top + text.clientHeight + 2;
    if (!rest && text.scrollTop > 0) reachedEnd = true;
    text.classList.toggle('has-more', rest);
    text.classList.toggle('has-above', text.scrollTop > 4);
    const held = rest && !reachedEnd;
    const aside = page.querySelector<HTMLElement>('#hl-more');
    if (aside) {
      if (!held && document.activeElement === aside) text.focus({ preventScroll: true });
      aside.hidden = !held;
    }
    const onward = page.querySelector<HTMLElement>('[data-onward]');
    if (onward) {
      const label = held ? 'More' : (onward.dataset.onward ?? '');
      if (onward.textContent !== label) onward.textContent = label;
      onward.toggleAttribute('data-held', held);
    }
  }
  /** The next screenful, starting at the first line that was not wholly visible. */
  function readOn() {
    const text = page.querySelector<HTMLElement>('#hl-text');
    if (!text) return;
    const top = text.getBoundingClientRect().top;
    const cut = [...text.children].find(
      (el) => el.getBoundingClientRect().bottom > top + text.clientHeight - 24,
    );
    const by = cut ? cut.getBoundingClientRect().top - top - 12 : 0;
    text.scrollBy({ top: by > 24 ? by : Math.max(40, text.clientHeight - 32) });
    fade();
    read();
  }
  /** Binds the page just written: its scrolling, its More button, and how much of it is left to read. */
  function watch() {
    reachedEnd = false;
    const text = page.querySelector<HTMLElement>('#hl-text');
    text?.addEventListener('scroll', fade, { passive: true });
    page.querySelector('#hl-more')?.addEventListener('click', readOn);
    if (text) resized?.observe(text);
    fade();
    void document.fonts?.ready.then(fade);
  }
  const onward = (act: () => void) => (e: Event) => {
    if ((e.currentTarget as HTMLElement).hasAttribute('data-held')) readOn();
    else act();
  };
  return { fade, watch, onward, stop: () => resized?.disconnect() };
}
