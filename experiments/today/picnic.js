// The Daily page's picnic (owner, 2026-12-16: "Gamify and make it more fun"): each daily played today brings its own food to
// one blanket, and once there is food a small visitor comes, a different one each day and the same for everyone. Nothing is
// counted past today and nothing is lost: a new day lays a clean blanket. With every daily played the picnic can be shared
// as three lines of text.
// What it remembers: the foods already on the blanket in this tab (sessionStorage, so a food drops in once, on the way back
// from its game). The results are the games' own saves, read by dailies.js.
import { shareText } from '../kit/share.js';
import { withSrc } from '../kit/friend.js';
import { el } from './pulse.js';

// A drawing as a background picture (as today/art.js does): no markup is written into the page.
const drawOn = (node, art) => { node.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">${art}</svg>`)}")`; };
// One food for each daily, by its game's slug: the drawing, the emoji a shared line uses, and its name.
export const FOODS = {
  lantern: { emoji: '🥧', en: 'a warm pie', tr: 'sıcak turta', art: '<path d="M4 18h24l-3 8H7z" fill="#b5713a"/><path d="M3 18c1-7 7-10 13-10s12 3 13 10z" fill="#f0b45f"/><path d="M12 11l2 4M18 10l1 5M8 14l2 3M23 13l-1 4" stroke="#a8622c" stroke-width="1.6" stroke-linecap="round"/><path d="M3 18h26" stroke="#8d4f22" stroke-width="2" stroke-linecap="round"/>' },
  grapevine: { emoji: '🍇', en: 'grapes', tr: 'üzüm', art: '<path d="M16 9c0-3 2-5 5-6" stroke="#6a4a2a" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M17 8c3-3 7-2 9 0-3 3-6 3-9 0z" fill="#6fa04c"/><g fill="#7c4fa3"><circle cx="10" cy="13" r="4"/><circle cx="17" cy="13" r="4"/><circle cx="23" cy="14" r="3.6"/><circle cx="13" cy="19" r="4"/><circle cx="20" cy="19.500" r="4"/><circle cx="16.500" cy="25" r="4"/></g><g fill="#b28ad1"><circle cx="9" cy="12" r="1.200"/><circle cx="16" cy="12" r="1.200"/><circle cx="12" cy="18" r="1.200"/></g>' },
  harvest: { emoji: '🍞', en: 'bread', tr: 'ekmek', art: '<path d="M3 20c0-7 6-10 13-10s13 3 13 10c0 4-3 5-13 5S3 24 3 20z" fill="#d9974a"/><path d="M5 18c2-5 7-6 11-6s9 1 11 6" stroke="#f3c583" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M10 13l2 5M16 12l1 6M22 13v5" stroke="#9c5f25" stroke-width="1.800" stroke-linecap="round"/>' },
  flock: { emoji: '🧀', en: 'cheese', tr: 'peynir', art: '<path d="M3 19L22 8c4 1 7 5 7 11z" fill="#ffe08a"/><path d="M3 19h26v7H3z" fill="#f4bd48"/><circle cx="10" cy="23" r="2" fill="#d89a2b"/><circle cx="20" cy="22.500" r="1.700" fill="#d89a2b"/><circle cx="20" cy="15" r="1.900" fill="#e8b23f"/>' },
  vine: { emoji: '🍅', en: 'a tomato', tr: 'domates', art: '<circle cx="16" cy="18" r="10.500" fill="#dd4b39"/><path d="M16 9l-6-2 3 4-3 2 6-1 6 1-3-2 3-4z" fill="#5f9440"/><path d="M9 16c1-3 3-4 5-4" stroke="#f59a8b" stroke-width="2" fill="none" stroke-linecap="round"/>' },
  sling: { emoji: '🍓', en: 'a strawberry', tr: 'çilek', art: '<path d="M6 13c0-4 5-5 10-5s10 1 10 5c0 7-6 14-10 16C12 27 6 20 6 13z" fill="#e2383f"/><path d="M16 10L8 6l3 5 5 1 5-1 3-5z" fill="#5f9440"/><g fill="#ffd9a0"><circle cx="12" cy="16" r="1"/><circle cx="17" cy="15" r="1"/><circle cx="21" cy="17" r="1"/><circle cx="14" cy="21" r="1"/><circle cx="18.500" cy="21" r="1"/></g>' },
  'night-bells': { emoji: '🍐', en: 'a pear', tr: 'armut', art: '<path d="M16 8c-4 0-4 4-5 7-1 2-4 4-4 8 0 4 4 6 9 6s9-2 9-6c0-4-3-6-4-8-1-3-1-7-5-7z" fill="#b9c654"/><path d="M16 8c0-2 1-4 3-5" stroke="#6a4a2a" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M11 20c-1 2-1 4 1 5" stroke="#e3ec97" stroke-width="2" fill="none" stroke-linecap="round"/>' },
  'wild2-face-shift': { emoji: '🍪', en: 'a cookie', tr: 'kurabiye', art: '<circle cx="16" cy="17" r="11.500" fill="#cf9350"/><circle cx="12" cy="14" r="1.900" fill="#4b2c17"/><circle cx="20" cy="14" r="1.900" fill="#4b2c17"/><path d="M10.500 20c3 4 8 4 11 0" stroke="#4b2c17" stroke-width="2" fill="none" stroke-linecap="round"/>' },
  'wild-pour': { emoji: '🧃', en: 'a cold drink', tr: 'soğuk içecek', art: '<path d="M8 10h16l-2 18H10z" fill="#ffffffd0"/><path d="M9 15h14l-1.500 12h-11z" fill="#f08a2c"/><path d="M17 15l3-12" stroke="#d9473d" stroke-width="2" stroke-linecap="round"/><circle cx="22" cy="10" r="4" fill="#ffcf4d"/>' },
};
// Who comes by once there is food: one visitor a day, with two things to say.
export const VISITORS = [
  { id: 'ant', en: ['One crumb. I will carry it.', 'My sisters are on their way.'], tr: ['Bir kırıntı. Ben taşırım.', 'Kardeşlerim de yolda.'], art: '<g fill="#3b2420"><circle cx="8" cy="20" r="5"/><circle cx="16" cy="19" r="3.600"/><circle cx="23.500" cy="17" r="4.500"/></g><path d="M25 13l2-5M22 13l0-5M15 22l-2 6M18 22l2 6M16 22v6" stroke="#3b2420" stroke-width="1.600" stroke-linecap="round"/><circle cx="25" cy="16.500" r="1" fill="#fff"/>' },
  { id: 'duck', en: ['Is this seat taken?', 'Quack. That means thank you.'], tr: ['Burası boş mu?', 'Vak. Teşekkür ederim demek.'], art: '<path d="M4 20c5 1 6-3 11-3h6c5 0 7 3 6 6-1 4-6 5-12 5S5 26 4 20z" fill="#ffd45c"/><circle cx="21" cy="12" r="6" fill="#ffd45c"/><path d="M26 12l5 1.500-5 2z" fill="#ef7f2d"/><circle cx="22.500" cy="10.500" r="1.100" fill="#2a1a10"/><path d="M9 22c3 2 7 2 10-1" stroke="#e0a92f" stroke-width="1.800" fill="none" stroke-linecap="round"/>' },
  { id: 'hedgehog', en: ['I brought nothing but spikes.', 'Softly, I am small.'], tr: ['Dikenlerimden başka bir şey getirmedim.', 'Yavaşça, ben küçüğüm.'], art: '<path d="M3 24c-1-9 5-14 11-14 5 0 9 4 10 9l5 3c0 2-2 3-5 3H4z" fill="#8a6246"/><path d="M4 22l-2-3 3-1-1-4 4 0 0-4 4 2 2-4 3 3 3-2 1 4 3 1-1 4" fill="#5b3d2a"/><circle cx="24" cy="20" r="1.100" fill="#1c110b"/><circle cx="29" cy="22" r="1.300" fill="#1c110b"/>' },
  { id: 'firefly', en: ['I brought the light.', 'Blink twice if you like pie.'], tr: ['Işığı ben getirdim.', 'Turtayı seviyorsan iki kez göz kırp.'], art: '<circle cx="10" cy="21" r="8" fill="#ffd45c" opacity=".450"/><ellipse cx="10" cy="21" rx="5" ry="4" fill="#ffe98f"/><ellipse cx="17" cy="17" rx="5" ry="4" fill="#4a3b52"/><circle cx="22.500" cy="14" r="3.400" fill="#362a3d"/><path d="M15 14c-3-6-1-9 1-9s3 4 1 9zM19 14c0-5 3-8 5-7s0 5-5 7z" fill="#e9e1ff" opacity=".850"/><circle cx="23.500" cy="13.500" r="1" fill="#fff"/>' },
  { id: 'magpie', en: ['Ooh, is that spoon shiny?', 'I am only looking.'], tr: ['Aa, o kaşık parlak mı?', 'Sadece bakıyorum.'], art: '<path d="M2 25l12-8 4 5z" fill="#22344a"/><path d="M10 19c1-7 6-11 12-10 3 1 5 3 5 6 0 6-5 10-11 10-4 0-6-2-6-6z" fill="#1c2430"/><path d="M14 22c2 3 8 3 10-2-2-2-8-2-10 2z" fill="#f5f1e6"/><path d="M27 13l5 1-5 2z" fill="#3d3d3d"/><circle cx="23.500" cy="12.500" r="1.200" fill="#fff"/><path d="M15 25v4M19 25v4" stroke="#3d3d3d" stroke-width="1.500" stroke-linecap="round"/>' },
];
export const foodOn = (node, slug) => { if (FOODS[slug]) drawOn(node, FOODS[slug].art); };
const two = lang => (String(lang || '').slice(0, 2) === 'tr' ? 'tr' : 'en');
export const visitorFor = day => VISITORS[Math.floor(Date.parse(day + 'T00:00:00Z') / 864e5) % VISITORS.length];
// "🧺 Pocket Picnic Party · Dec 16 / 🥧🍞🧀 3/8 / link": the foods in the page's order, no scores.
export function picnicText({ site, date, done, of, link }) {
  return `🧺 ${site} · ${date}\n${done.map(slug => FOODS[slug]?.emoji ?? '').join('')} ${done.length}/${of}\n${link}`;
}

const KEY = 'daily:picnic';
const recall = day => { try { const o = JSON.parse(sessionStorage.getItem(KEY)); return o?.day === day && Array.isArray(o.slugs) ? o.slugs : null; } catch { return null; } };
const keep = (day, slugs) => { try { sessionStorage.setItem(KEY, JSON.stringify({ day, slugs })); } catch { /* the foods are still drawn, without the drop */ } };

// The featured blanket. A dish keeps its place as it goes from a link to the daily to a food brought back from it.
export function picnic({ t, lang, num, gameName, siteName, hrefOf, highlightDaily, dateText }) {
  const panel = el(document, 'div', 'picnic'); let drawn = '', said = -1, quiet = 0, caption = '';
  const cloth = el(document, 'div', 'cloth'), foods = el(document, 'div', 'foods'), line = el(document, 'p', 'picnic-line');
  const head = el(document, 'div', 'picnic-head'), title = el(document, 'h3'), count = el(document, 'span');
  count.id = 'dayDone';
  head.append(title, count);
  line.setAttribute('role', 'status');
  const guest = el(document, 'button', 'visitor'); guest.type = 'button';
  const share = el(document, 'button', 'picnic-share'); share.type = 'button';
  const footer = el(document, 'div', 'picnic-footer');
  footer.append(guest, line, share); cloth.append(head, foods, footer); panel.append(cloth);
  let now = { day: '', done: [], of: 0 };
  const again = (node, cls) => { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); };
  const say = words => {
    line.textContent = words; clearTimeout(quiet);
    quiet = setTimeout(() => { line.textContent = caption; }, 2600);
  };
  guest.addEventListener('click', () => { const v = visitorFor(now.day), says = v[two(lang())]; said = (said + 1) % says.length; say(says[said]); again(guest, 'hop'); });
  // The earned food points to its daily and says which game brought it.
  const from = slug => { const said = t('picnicFrom', { food: FOODS[slug][two(lang())], game: gameName(slug, lang()) }); return said[0].toLocaleUpperCase(lang()) + said.slice(1); };
  foods.addEventListener('click', e => {
    const food = e.target.closest?.('button.food');
    if (!food) return;
    highlightDaily(food.dataset.slug); again(food, 'hop'); say(from(food.dataset.slug));
  });
  share.addEventListener('click', async () => {
    const link = withSrc(new URL('/today/', location.origin).href);
    const how = await shareText(picnicText({ site: siteName(lang()), date: dateText(), done: now.done, of: now.of, link }));
    if (how !== 'copied' && how !== 'failed') return;
    say(t(how === 'copied' ? 'picnicCopied' : 'picnicFailed'));
  });
  return { panel, draw(day, state, yesterday = 0) {
    const open = state.filter(d => !d.locked), done = open.filter(d => d.done).map(d => d.slug), key = [day, lang(), done, open.map(d => d.slug), yesterday].join('|');
    if (key === drawn) return; drawn = key; said = -1;
    const before = recall(day), fresh = before ? done.filter(s => !before.includes(s)) : [], whole = done.length > 0 && done.length === open.length;
    keep(day, done); now = { day, done, of: open.length };
    const focused = foods.contains(document.activeElement) && document.activeElement.dataset.slug;
    foods.replaceChildren(...open.filter(d => FOODS[d.slug]).map(d => {
      const { slug } = d, f = el(document, d.done ? 'button' : 'a', d.done ? 'food' : 'dish');
      f.dataset.slug = slug;
      if (d.done) {
        f.type = 'button'; foodOn(f, slug); f.setAttribute('aria-label', from(slug));
        f.classList.toggle('drop', fresh.includes(slug));
      } else {
        f.href = hrefOf(d); f.setAttribute('aria-label', t('picnicVisit', { daily: t('d_' + slug) }));
        const ghost = el(document, 'span', 'dish-art'); ghost.setAttribute('aria-hidden', 'true'); foodOn(ghost, slug); f.append(ghost);
      }
      return f;
    }));
    if (focused) foods.querySelector(`[data-slug="${focused}"]`)?.focus({ preventScroll: true });
    const last = fresh.at(-1);
    title.textContent = t('picnicTitle'); count.textContent = t('dayDone', { n: num(done.length), of: num(open.length) });
    caption = whole ? t('picnicReady') : last ? t('picnicBrought', { game: gameName(last, lang()), food: FOODS[last]?.[two(lang())] ?? '' }) : done.length ? t('picnicSome') : [yesterday ? t('picnicBefore', { n: num(yesterday) }) : '', t('picnicNone')].filter(Boolean).join(' ');
    clearTimeout(quiet); line.textContent = caption;
    const v = visitorFor(day); guest.hidden = !done.length; drawOn(guest, v.art); guest.dataset.who = v.id; guest.setAttribute('aria-label', t('visitor_' + v.id));
    share.hidden = !whole; share.textContent = t('picnicShare');
    for (const old of cloth.querySelectorAll('.petal')) old.remove();
    // Every daily played, seen for the first time in this tab: petals fall once.
    if (whole && fresh.length) for (let i = 0; i < 16; i++) { const p = el(document, 'i', 'petal'); p.setAttribute('aria-hidden', 'true'); p.style.cssText = `--x:${(i * 61) % 100}%;--d:${(i % 5) * 90}ms;--c:${['#ffd45c', '#e2383f', '#9ad1c4', '#ffb347'][i % 4]}`; cloth.append(p); }
  } };
}
