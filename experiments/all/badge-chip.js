import { IDS, observedBadges, rememberBadges } from './badge-store.js';
import { openedAt } from './played.js';

// A gap can erase the only evidence of an earlier run before the sheet module arrives.
export function visitRun(raw) {
  return typeof raw?.last === 'string' && openedAt(raw.last) !== null && Number.isSafeInteger(raw.run) && raw.run > 0 ? raw.run : 0;
}
export function rememberVisits(before, run) {
  const best = Math.max(visitRun(before), run);
  rememberBadges([3, 7, 30].filter(n => best >= n).map(n => 'visit-' + n));
}

export function badgeChip({ store, lang, t }) {
  const chip = document.getElementById('badgeChip'), count = document.getElementById('badgeCount');
  const sheet = document.getElementById('badgeSheet');
  function score(got) {
    count.textContent = (got ?? '–') + ' / ' + IDS.length;
    chip.setAttribute('aria-label', t('badges') + (got == null ? '' : ' ' + count.textContent));
    chip.title = t('badges');
    chip.hidden = false;
  }
  score(observedBadges().earned.size || null);

  let book, loading, styles;
  function load() {
    return loading ??= import('./badge-sheet.js').then(({ badgeSheet }) => {
      book = badgeSheet({ store, lang, t, score });
      book.refresh();
      return book;
    }).catch(() => { loading = null; });
  }
  function style() {
    return styles ??= new Promise(resolve => {
      const css = document.createElement('link');
      function finish(ok) {
        clearTimeout(timer);
        css.onload = css.onerror = null;
        if (!ok) { css.remove(); styles = null; }
        resolve();
      }
      const timer = setTimeout(() => finish(false), 1500);
      css.rel = 'stylesheet'; css.href = '/all/badges.css';
      css.onload = () => finish(true);
      css.onerror = () => finish(false);
      document.head.append(css);
    });
  }
  async function open() {
    const hash = location.hash;
    if (document.querySelector('dialog[open]')) return;
    const [reader] = await Promise.all([load(), style()]);
    if (!reader || location.hash !== hash || document.querySelector('dialog[open]')) return;
    if (hash !== '#badges') history.pushState({ ...history.state, badgeSheet: true }, '', '#badges');
    reader.open();
  }
  chip.addEventListener('click', open);
  addEventListener('hashchange', () => {
    if (location.hash === '#badges') open();
    else if (sheet.open) sheet.close();
  });
  if (location.hash === '#badges') open();
  // After the first paint. A page without animation frames (the hub's VM tests) still loads the reader.
  const later = globalThis.requestAnimationFrame ?? (fn => setTimeout(fn, 0));
  later(() => later(load));
  return {
    refresh() { book?.refresh(); },
    draw() { book?.draw(); },
  };
}
