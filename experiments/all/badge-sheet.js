import { badges, storyEnd } from './badges.js';
import { AWARD, SEEN, observedBadges, rememberBadges } from './badge-store.js';
import { badgeArt } from './badge-art.js';
import { visitRead, visitWrite } from './site.js';
import { storyProgress } from './played.js';
import { batch, mark } from '../small/marks.js';
import { SMALL, LEFT } from '../small/catalog.js';
import { readStorySaves, shownStickers } from '../party/stickers.js';
import { el } from '../today/pulse.js';

// A newer playthrough can sit next to an older ending. Keep looking after the first move.
export async function storyEvidence(previous) {
  const played = new Set(), endings = new Set();
  const checks = {
    watch: pages => { if (pages.some(storyEnd.watch)) endings.add('watch'); },
    failed(slug) {
      // A failed enumeration affects every story. A failed read affects just that game.
      for (const id of previous?.played ?? []) if (!slug || slug === id) played.add(id);
      for (const id of previous?.endings ?? []) if (!slug || slug === id) endings.add(id);
    },
  };
  for (const [slug, started] of Object.entries(storyProgress)) {
    checks[slug] = save => {
      if (started(save)) played.add(slug);
      if (storyEnd[slug](save)) endings.add(slug);
      return played.has(slug) && endings.has(slug);
    };
  }
  for (const slug of await readStorySaves(checks, 2000)) played.add(slug);
  return { played: [...played].sort(), endings: [...endings].sort() };
}

// As in pocketProgress() (with the games that left Pocket), with a separate guard for a damaged result in each game.
function pocketMarks() {
  return batch(() => [...SMALL, ...LEFT].flatMap(({ slug }) => {
    try { return ['played', 'finished'].includes(mark(slug).cls) ? [slug] : []; }
    catch { return []; }
  }));
}

export function badgeSheet({ store, lang, t, score }) {
  const $ = id => document.getElementById(id);
  const chip = $('badgeChip'), sheet = $('badgeSheet'), body = $('badgeBody'), list = $('badgeList');
  const lookKey = 'hub:picnic:badge-look';
  const asked = new URLSearchParams(location.search).get('badges');
  const look = asked ?? visitRead(lookKey);
  sheet.dataset.look = ['1', '2', '3'].includes(look) ? look : '1';
  if (asked) visitWrite(lookKey, sheet.dataset.look);

  // An offscreen award stays fresh across closes, including when motion is disabled.
  const press = new IntersectionObserver(entries => {
    if (!sheet.open || document.hidden) return;
    const shown = [];
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      if (!isIntersecting || intersectionRatio < .5 || !target.isConnected) continue;
      press.unobserve(target);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) target.classList.add('press-badge');
      shown.push(target.dataset.badge);
    }
    if (shown.length) rememberBadges(shown, true);
  }, { root: body, threshold: .5 });
  let stories, scanning = false, trailing = false, frame, language;
  let local, progress;
  function draw() {
    language = lang();
    const items = badges(local, Date.now(), { progress: [...progress, ...(stories?.played ?? [])], endings: stories?.endings,
      lang: language, ...observedBadges() });
    const got = items.filter(b => b.earned).map(b => b.id);
    if (got.length || stories) score(got.length);
    $('badgeTotal').textContent = $('badgeCount').textContent;
    rememberBadges(got);
    if (!sheet.open) return;
    press.disconnect();
    list.replaceChildren(...items.map(b => {
      const li = el(document, 'li', b.earned ? 'earned' : '');
      const icon = el(document, 'span', 'badge-art');
      icon.innerHTML = badgeArt(b.hidden ? '?' : b.id, sheet.dataset.look);
      const copy = el(document, 'div', 'badge-copy');
      copy.append(el(document, 'strong', '', b.name), el(document, 'span', '', b.how));
      li.append(icon, copy);
      if (b.earned) {
        const tick = el(document, 'span', 'badge-tick', '✓');
        tick.append(el(document, 'span', 'rsr', t('earned')));
        li.append(tick);
        if (b.fresh) { icon.dataset.badge = b.id; press.observe(icon); }
      } else if (!b.hidden && b.goal > 1) {
        copy.append(el(document, 'small', '', t('progress', b)));
      }
      return li;
    }));
  }

  // Take one local snapshot per frame. The later database result and language changes reuse it.
  function readLocal() {
    frame = null;
    const once = read => {
      const values = new Map();
      return key => {
        if (!values.has(key)) values.set(key, read(key));
        return values.get(key);
      };
    };
    local = { ...store, json: once(store.json), text: once(store.text) };
    progress = [...shownStickers(), ...pocketMarks()];
    draw();
  }
  async function refresh() {
    frame ??= requestAnimationFrame(readLocal);
    if (scanning) { trailing = true; return; }
    scanning = true;
    try {
      do {
        trailing = false;
        const next = await storyEvidence(stories);
        if (stories?.played.join() === next.played.join() && stories.endings.join() === next.endings.join()) continue;
        stories = next;
        document.dispatchEvent(new CustomEvent('hub:stories', { detail: next.played })); // hub.js marks them as played
        if (local && !frame) draw();
      } while (trailing);
    } finally { scanning = false; }
  }
  addEventListener('storage', ({ key }) => {
    if (key?.startsWith(AWARD) || key?.startsWith(SEEN)) {
      if (local && !frame) draw();
      return;
    }
    if (key && /^(?:hf-lab|all:|kit:(?!clubs$)|hub:(?!opened$|results$|streak$))/.test(key)) return;
    frame ??= requestAnimationFrame(readLocal);
  });
  // Settings and the language request own their own lifetimes. Yield to either, even on a late open.
  const otherDialog = () => document.querySelector('dialog[open]:not(#badgeSheet)');
  const dialogs = new MutationObserver(() => {
    if (sheet.open && otherDialog()) sheet.close();
  });
  $('badgeClose').addEventListener('click', () => sheet.close());
  sheet.addEventListener('click', e => {
    if (e.target !== sheet) return;
    const r = sheet.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) sheet.close();
  });
  sheet.addEventListener('close', () => {
    if (sheet.open) return;
    dialogs.disconnect();
    press.disconnect();
    if (location.hash === '#badges' && !otherDialog()) {
      if (history.state?.badgeSheet) history.back();
      else history.replaceState(history.state, '', location.pathname + location.search);
      chip.focus({ preventScroll: true });
    }
  });
  document.addEventListener('hub:played', () => refresh());
  return {
    refresh,
    draw() { if (local && language !== lang()) draw(); },
    open() {
      if (sheet.open || otherDialog()) return;
      dialogs.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
      sheet.showModal();
      body.scrollTop = 0;
      refresh();
    },
  };
}
