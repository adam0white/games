// /party/: the "Light the long river" card (Lantern's weekly co-op total, kit/river.js). Self-contained: it fills
// <section id="river"> and leaves the rest of the page alone. The card and Play link are available without the weekly total.
import { read } from '../kit/save.js';
import { fetchRiver, riverModel, riverText, riverBar, riverStyle, riverT, RIVER_WORDS, LANTERNS } from '../kit/river.js';
import { riverScene } from './art.js';
import { withLang } from './dailies.js';
import { PEOPLE_MIN } from './pulse.js';

// The rule in a few words, for a phone (the whole of it, riverT 'what', shows from 700 px).
const HOW = { en: 'Share a Lantern run and it adds its distance.', tr: 'Paylaştığın her Fener turu yolunu ekler.' };
const box = document.getElementById('river');
let m = null, shapedFor = 0;
// The page's language is the one kit/i18n.js keeps under kit:lang; /today/'s language menu writes it there before it redraws.
const lang = () => { const asked = new URLSearchParams(location.search).get('lang'), saved = read('kit:lang'); return [asked, saved, document.documentElement.lang].find(l => l && Object.hasOwn(RIVER_WORDS, l)) ?? 'en'; };

// A card like the page's others: the line with its lanterns, what the river is, and Play Lantern as a button. A week with
// no metres yet shows no line at all ("0 of 100 km" reads as a dead room): only what the river is and Play. A number and
// its "km" never break apart.
function draw() {
  if (!box) return;
  const l = lang(), h = box.querySelector('h2'), copy = h.parentElement, card = copy.parentElement, go = card.querySelector('.river-go');
  const line = document.createElement('p'), what = document.createElement('p'), how = document.createElement('p');
  h.textContent = m?.theme === 'solstice' ? `${riverT(l, 'title')}: ${riverT(l, 'solstice')}` : riverT(l, 'title');
  line.className = 'river-line';
  if (m?.total > 0) {
    const visible = m.people < PEOPLE_MIN ? { ...m, people: 0 } : m;
    line.append(riverBar(document, m, l), ' ', riverText(visible, l).replace(/ km\b/g, '\u00a0km'));
  }
  what.className = 'quiet'; what.textContent = riverT(l, m?.theme === 'solstice' ? 'solsticeWhat' : 'what');
  how.className = 'river-how'; how.textContent = HOW[l] ?? HOW.en;
  go.href = withLang('/lantern/', l); go.textContent = riverT(l, 'play');
  copy.replaceChildren(h, ...(m?.total > 0 ? [line] : []), what, how);
  // The week drawn above the words: a lantern for each tenth lit, the boat as far as the river has come (today/art.js).
  // Drawn to the card's shape: its width over the drawing's height (today.css), in the drawing's 96 units.
  const across = box.clientWidth || 360;
  const scene = riverScene(document, { lit: Math.floor((m?.frac ?? 0) * LANTERNS + 1e-9), of: LANTERNS, frac: m?.frac, done: m?.done, w: across * 96 / (box.clientHeight || 96) });
  shapedFor = across;
  const oldScene = card.querySelector('.river-scene');
  if (oldScene) oldScene.replaceWith(scene); else card.prepend(scene);
  box.classList.toggle('lit', !!m?.done);
}

if (box) {
  riverStyle(document);
  document.addEventListener('top:lang', () => setTimeout(draw)); // after today.js has switched (all/top.js)
  const refresh = () => fetchRiver().then(a => { m = riverModel(a); draw(); });
  draw();
  refresh();
  addEventListener('pageshow', e => { if (e.persisted) refresh(); });
  // A phone turned or a window resized: the drawing is made again for the card's new shape.
  let wait = 0; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (Math.abs((box.clientWidth || 0) - shapedFor) > 8) draw(); }, 200); });
}
window.todayRiver = () => m; // for checks
