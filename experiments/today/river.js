// /today/: the "Light the long river" card (Lantern's weekly co-op total, kit/river.js). Self-contained: it fills
// <section id="river"> and leaves the rest of the page alone. With no answer from the server the section stays hidden.
import { read } from '../kit/save.js';
import { fetchRiver, riverModel, riverText, riverBar, riverStyle, riverT, RIVER_WORDS } from '../kit/river.js';

const box = document.getElementById('river');
let m = null;
// The page's language is the one kit/i18n.js keeps under kit:lang; /today/'s button writes it there before it redraws.
const lang = () => { const asked = new URLSearchParams(location.search).get('lang'), saved = read('kit:lang'); return [asked, saved, document.documentElement.lang].find(l => l && Object.hasOwn(RIVER_WORDS, l)) ?? 'en'; };

// A card like the page's others: the line with its lanterns, what the river is, and Play Lantern as a button. A week with
// no metres yet shows no line at all ("0 of 100 km" reads as a dead room): only what the river is and Play. A number and
// its "km" never break apart.
function draw() {
  if (!box) return;
  box.hidden = !m; if (!m) return;
  const l = lang(), h = document.createElement('h2'), card = document.createElement('div'), line = document.createElement('p'), what = document.createElement('p'), go = document.createElement('a');
  h.id = 'h-river'; h.textContent = m.theme === 'solstice' ? `${riverT(l, 'title')}: ${riverT(l, 'solstice')}` : riverT(l, 'title');
  card.className = 'river-card';
  line.className = 'river-line';
  if (m.total > 0) line.append(riverBar(document, m, l), ' ', riverText(m, l).replace(/ km\b/g, '\u00a0km'));
  what.className = 'quiet'; what.textContent = riverT(l, m.theme === 'solstice' ? 'solsticeWhat' : 'what');
  go.className = 'river-go'; go.href = l === 'tr' ? '/lantern/?lang=tr' : '/lantern/'; go.textContent = riverT(l, 'play');
  card.append(...(m.total > 0 ? [line] : []), what, go);
  box.setAttribute('aria-labelledby', 'h-river'); box.classList.toggle('lit', m.done);
  box.replaceChildren(h, card);
}

if (box) {
  riverStyle(document);
  document.getElementById('lang')?.addEventListener('click', () => setTimeout(draw)); // after today.js has switched
  fetchRiver().then(a => { m = riverModel(a); draw(); });
}
window.todayRiver = () => m; // for checks
