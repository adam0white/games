// Tonight's three small games (small/marks.js draws them: the same three for everyone on a UTC day), shown on /today/
// under the dailies so every game of the day is on one page. The small games' home stays their own page; a press here counts as a stop opened there (openStop), so
// its marks agree. Read-only otherwise.
import { today, dayAsked, tonightFor, keepTonight, openStop, status, SIGN, signs, KINDS } from '../small/marks.js';
import { WORDS } from '../small/words.js';
import { TABLES } from './words.js';
import { artFrame, fillArt } from './art.js';
import { iconUrl } from '../all/icons.js';

const two = lang => (String(lang || '').slice(0, 2) === 'tr' ? 'tr' : 'en');
export const threeWord = (lang, key) => WORDS[two(lang)][key] ?? WORDS.en[key];
// { set, marks: '★○·', done: how many of the three were opened }
// marks.js fixes its day when it loads. A page kept open past UTC midnight would show and record yesterday's three, so it
// reloads instead (small/main.js does the same). ?day= pins the day for checks.
export const stale = () => !dayAsked && new Date().toISOString().slice(0, 10) !== today;
export function threeNow() { const set = tonightFor(today); return { set, marks: signs(set), done: set.filter(g => status(g.slug)).length }; }
const STOP = { quick: 'warm', think: 'think', calm: 'calm' };

export function drawThree(box, lang = document.documentElement.lang) {
  if (!box) return;
  const l = two(lang), { set } = threeNow(), q = l === 'tr' ? '&lang=tr' : '';
  const wide = matchMedia('(min-width: 700px)').matches;
  const h = document.createElement('h2'); h.id = 'h-three'; h.textContent = threeWord(l, 'tonight');
  const list = document.createElement('ol'); list.className = 'three';
  set.forEach((game, i) => {
    const li = document.createElement('li'), a = document.createElement('a'); a.className = 'three-game'; a.dataset.slug = game.slug; a.href = `${game.href}?from=small${q}`;
    const st = status(game.slug), sign = document.createElement('span'); sign.className = 'three-sign' + (st ? ' on' : ''); sign.textContent = SIGN[st] ?? String(i + 1); sign.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span'); text.className = 'three-text';
    const name = document.createElement('b'); name.textContent = (l === 'tr' && game.name?.tr) || game.name?.en || game.slug;
    const kind = document.createElement('small'); kind.textContent = threeWord(l, STOP[KINDS[i]]) + (st ? ' · ' + threeWord(l, st) : '');
    const url = wide && iconUrl(game.slug);
    const art = url ? document.createElement('span') : artFrame(document, game.slug, 'three-art');
    if (url) { art.className = 'three-art'; art.style.backgroundImage = `url(${url})`; art.setAttribute('aria-hidden', 'true'); }
    text.append(name, kind); a.append(art, text, sign);
    a.addEventListener('click', e => { if (stale()) { e.preventDefault(); location.reload(); return; } try { keepTonight(today, set); openStop(game.slug); } catch { /* storage blocked: the game still opens */ } });
    li.append(a); list.append(li);
  });
  const all = document.createElement('a'); all.className = 'three-all'; all.href = '/small/' + (l === 'tr' ? '?lang=tr' : '') + '#tonight'; all.textContent = TABLES[l]['howIt'] + ' ›';
  const head = document.createElement('div'); head.className = 'three-head'; head.append(h, all);
  box.replaceChildren(head, list); box.hidden = false; fillArt(box);
}

const box = typeof document === 'undefined' ? null : document.getElementById('three');
if (box) {
  const draw = () => { if (stale()) { location.reload(); return; } drawThree(box); };
  draw();
  matchMedia('(min-width: 700px)').addEventListener('change', draw);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  addEventListener('pageshow', e => { if (e.persisted) draw(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });
}
