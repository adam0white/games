// /today/: the "Light the long river" card (Lantern's weekly co-op total, kit/river.js). Self-contained: it fills
// <section id="river"> and leaves the rest of the page alone. With no answer from the server the section stays hidden.
import { read } from '../kit/save.js';
import { fetchRiver, riverModel, riverText, riverBar, riverStyle, riverT, RIVER_WORDS, LANTERNS } from '../kit/river.js';
import { riverScene } from './art.js';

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
  box.hidden = !m; if (!m) return;
  const l = lang(), h = document.createElement('h2'), card = document.createElement('div'), line = document.createElement('p'), what = document.createElement('p'), how = document.createElement('p'), go = document.createElement('a');
  h.id = 'h-river'; h.textContent = m.theme === 'solstice' ? `${riverT(l, 'title')}: ${riverT(l, 'solstice')}` : riverT(l, 'title');
  card.className = 'river-card';
  line.className = 'river-line';
  if (m.total > 0) line.append(riverBar(document, m, l), ' ', riverText(m, l).replace(/ km\b/g, '\u00a0km'));
  what.className = 'quiet'; what.textContent = riverT(l, m.theme === 'solstice' ? 'solsticeWhat' : 'what');
  how.className = 'river-how'; how.textContent = HOW[l] ?? HOW.en;
  go.className = 'river-go'; go.href = l === 'tr' ? '/lantern/?lang=tr' : '/lantern/'; go.textContent = riverT(l, 'play');
  // The week drawn above the words: a lantern for each tenth lit, the boat as far as the river has come (today/art.js).
  // Drawn to the card's shape: its width over the drawing's height (today.css), in the drawing's 96 units.
  const wide = matchMedia('(min-width: 640px)').matches, across = box.clientWidth || 360;
  const scene = riverScene(document, { lit: Math.floor(m.frac * LANTERNS + 1e-9), of: LANTERNS, frac: m.frac, done: m.done, w: across * 96 / (wide ? 118 : 96) });
  shapedFor = across;
  card.append(scene, ...(m.total > 0 ? [line] : []), what, how, go);
  box.setAttribute('aria-labelledby', 'h-river'); box.classList.toggle('lit', m.done);
  box.replaceChildren(h, card);
}

if (box) {
  riverStyle(document);
  document.addEventListener('top:lang', () => setTimeout(draw)); // after today.js has switched (all/top.js)
  fetchRiver().then(a => { m = riverModel(a); draw(); });
  // A phone turned or a window resized: the drawing is made again for the card's new shape.
  let wait = 0; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (m && Math.abs((box.clientWidth || 0) - shapedFor) > 8) draw(); }, 200); });
}
window.todayRiver = () => m; // for checks
