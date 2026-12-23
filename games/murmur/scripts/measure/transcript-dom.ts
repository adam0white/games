/** Run the actual page handlers offline. Only the frame clock, browser storage and lab transport are local. */
import assert from 'node:assert/strict';
import { createRequire, registerHooks } from 'node:module';

// The full pnpm workspace already pins both test doubles together. Murmur has no direct DOM test dependency.
const workspace = createRequire(new URL('../../../glance/package.json', import.meta.url));
const { Window } = workspace('happy-dom');
const { indexedDB } = workspace('fake-indexeddb');
const win = new Window({ url: 'http://localhost/murmur/', settings: { disableErrorCapturing: true } });
const require = createRequire(import.meta.url);
let now = 1000;
let serial = 0;
const frames = new Map<number, FrameRequestCallback>();
Object.defineProperty(performance, 'now', { value: () => now });
for (const key of [
  'window',
  'location',
  'document',
  'localStorage',
  'HTMLElement',
  'MouseEvent',
  'Event',
  'MutationObserver',
  'IntersectionObserver',
])
  Object.defineProperty(globalThis, key, { value: win[key], configurable: true });
Object.assign(globalThis, {
  indexedDB,
  __HUMAN_FRAMEWORK_VERSION__: require('@adam0white/human-framework/package.json').version,
  __MURMUR_BUILD__: 'transcript',
  matchMedia: win.matchMedia.bind(win),
  requestAnimationFrame(callback: FrameRequestCallback) {
    frames.set(++serial, callback);
    return serial;
  },
  cancelAnimationFrame(id: number) {
    frames.delete(id);
  },
});
win.requestAnimationFrame = requestAnimationFrame;
win.cancelAnimationFrame = cancelAnimationFrame;
registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === './lab' ? './lab.ts' : specifier, context);
  },
  load(url, context, next) {
    // No Web Audio or drawing. Scene data still runs, including place lookup.
    if (url.endsWith('/scene/scene.ts'))
      return {
        format: 'module',
        shortCircuit: true,
        source: `export { actForAnswer, sceneForMoment } from './data.ts';
        export const mountScene = () => ({ show() {}, act() {}, voice() {}, destroy() {}, setReducedMotion() {} });`,
      };
    if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true };
    return next(url, context);
  },
});
document.body.innerHTML = '<div id="app"></div>';
const { lab } = await import('../../src/ui/lab.ts');
const noop = () => {};
Object.assign(lab, {
  telemetryOn: true,
  setPersonaRecording: noop,
  allowPersonaRecording: noop,
  trackRun: noop,
  captureSave: noop,
  screen: noop,
  milestone: noop,
});

export function frame(ms = 400) {
  now += ms;
  for (const [id, callback] of [...frames]) if (frames.delete(id)) callback(now);
}

export function get(selector: string) {
  const el = document.querySelector<HTMLElement>(selector);
  assert(el, `Missing ${selector}: ${document.body.textContent?.slice(-350)}`);
  return el;
}

// One paragraph or control per line. Render the desktop weekday and the text alternatives for
// pencil, tick and strike-through marks. Never read hidden confirmations or the duplicate live region.
function words(node: Node, skip?: Set<Node>): string {
  if (skip?.has(node)) return '';
  if (node.nodeType === 3) return node.textContent ?? '';
  if (!(node instanceof HTMLElement)) return '';
  if (node.matches('[hidden], .short, .scn, #journal-live, .hl-mark .sr-only, style, script')) return '';
  if (node.matches('input,textarea')) {
    const field = node as HTMLInputElement;
    return field.type === 'checkbox' ? '' : field.value || field.placeholder || '';
  }
  if (node.matches('details:not([open])')) return words(node.querySelector('summary') as HTMLElement);
  const body = [...node.childNodes].map((child) => words(child, skip)).join('');
  if (node.matches('.lean, .hl-how, .phrase, .sday > span, .hl-counter')) return `\n${body}\n`;
  if (node.matches('.hl-mark')) return ` ${body}`;
  if (node.matches('span, b, time, s, i, p a')) return body;
  return `\n${body}\n`;
}
const clean = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim().replace(/\s+/gu, ' '))
    .filter(Boolean)
    .join('\n');

export class Transcript {
  pages: string[] = [];
  private seen = new Map<string, string>();
  private titles = new Set<string>();

  // A desktop reader can hover over an option or a pencil tally. Record each distinct hint once.
  tooltips() {
    for (const el of document.querySelectorAll<HTMLElement>('.card [title]')) {
      if (this.titles.has(el.title)) continue;
      this.titles.add(el.title);
      this.pages.push(el.title);
    }
  }

  read(selector = '#app') {
    const el = get(selector);
    // The journal scrolls. Earlier paragraphs stay mounted through the day. Only transcribe arrivals.
    const unchanged = new Set<Node>();
    for (const item of el.querySelectorAll<HTMLElement>('.journal-entry:not([hidden])')) {
      const key = item.dataset.key;
      assert(key);
      const text = clean(words(item));
      // A card's scene and pencil line reappear in the journal with the next card.
      // They were read on the card itself. Autonomous narrator entries are always new.
      if (this.seen.get(key) === text || item.querySelector('.jscene, [data-voice="other"]'))
        unchanged.add(item);
      this.seen.set(key, text);
    }
    const text = clean(words(el, unchanged));
    assert(text, selector);
    this.pages.push(text);
  }

  tap(selector: string | HTMLElement, hold = false) {
    const el = typeof selector === 'string' ? get(selector) : selector;
    const label = clean(words(el.querySelector('.ink,.whisper-words') ?? el)).replaceAll('\n', ' ');
    assert(label && el.isConnected && !el.closest('[hidden],:disabled'), `Unavailable: ${label}`);
    this.pages.push(`> tapped: ${label}${hold ? ' (held)' : ''}`);
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: hold }));
  }

  expand(selector: string | HTMLElement) {
    const details = typeof selector === 'string' ? get(selector) : selector;
    const summary = details.querySelector('summary');
    assert(summary);
    this.tap(summary);
    // happy-dom doesn't implement summary's default action on all versions.
    details.setAttribute('open', '');
    const text = clean(
      [...details.children]
        .slice(1)
        .map((child) => words(child))
        .join(''),
    );
    assert(text);
    this.pages.push(text);
  }
}
