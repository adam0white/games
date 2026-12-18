/** The line forms and scrollable text shared by Halil's month and the phone call. */
import { type Line, lines } from '../campaign/halil/lines.ts';
import { readingEnd } from './page-controls.ts';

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

export const go = (label: string, id = 'hl-go') => `<button class="primary" id="${id}">${label}</button>`;
export const reading = (inner: string) =>
  `<div class="hl-read"><div class="hl-text" id="hl-text" role="region" aria-label="What happens" tabindex="0"><div class="hl-copy">${inner}</div></div></div>`;

export function wordCounter(el: HTMLElement, count: number, label: string) {
  el.innerHTML = `<span class="sr-only">${esc(label)}</span><span class="hl-strokes" aria-hidden="true">${'<i></i>'.repeat(count)}</span>`;
  el.title = label;
}

export function describeChoices(page: HTMLElement) {
  for (const button of page.querySelectorAll('.hl-act > button')) {
    const note = button.getAttribute('aria-describedby');
    button.setAttribute('aria-describedby', note ? `hl-counter ${note}` : 'hl-counter');
  }
}

export function reader(page: HTMLElement) {
  const picture = page.parentElement?.querySelector<HTMLElement>('.hl-scene');
  let text: HTMLElement | null = null;
  let copy: HTMLElement | null = null;
  let end: ReturnType<typeof readingEnd> | null = null;
  let frame = 0;
  const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);

  function schedule() {
    if (!text) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fit);
  }

  function fit() {
    if (picture?.offsetHeight && text && copy) {
      // The picture and text share this height. Give the text what it needs first.
      const room = picture.offsetHeight + text.clientHeight - copy.offsetHeight;
      picture.style.setProperty('--hl-scene-room', `${room}px`);
    }
    fade();
  }

  function fade() {
    if (!text) return;
    text.classList.toggle('has-more', text.scrollHeight - text.scrollTop - text.clientHeight > 2);
    text.classList.toggle('has-above', text.scrollTop > 4);
  }

  function stop() {
    cancelAnimationFrame(frame);
    resized?.disconnect();
    text?.removeEventListener('scroll', fade);
    end?.stop();
    end = null;
    text = null;
    copy = null;
  }

  function watch() {
    stop();
    text = page.querySelector<HTMLElement>('#hl-text');
    copy = text?.querySelector<HTMLElement>('.hl-copy') ?? null;
    if (!text || !copy) return;
    end = readingEnd(text);
    text.addEventListener('scroll', fade, { passive: true });
    resized?.observe(text);
    resized?.observe(copy);
    fit();
    void document.fonts?.ready.then(schedule);
  }

  return { fade, watch, stop, revealMore: () => end?.revealMore() ?? false };
}
