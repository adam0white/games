// Pictures for /today/ and the root page's Today row: each daily's and each table's game drawn small, and the drawing
// for "Light the long river". Pictures only: every one is aria-hidden and none adds words to a link.
// The drawings are /small/art.js's (one per game, in its own colours, about 25 KB gzipped, shared with /small/ and the
// root's mosaic), imported when the page first asks for one, so the first paint never waits for them. Lantern has no
// drawing there; it uses its 320 px still (/all/previews/lantern-m.webp, 7 KB) as a background.
const LANTERN_STILL = '/all/previews/lantern-m.webp';
let art = null;
const load = () => (art ??= import('../small/art.js').catch(() => null));

// The game a daily or a table belongs to: 'lantern-daily' and 'sling-daily' are Lantern's and Sling's.
export const gameOf = slug => String(slug).replace(/-daily$/, '');

// An empty frame now, the picture when the drawings arrive. size: a class for the frame ('dthumb', 'chip-art', 'head-art').
export function artFrame(doc, slug, cls = 'dthumb') {
  const box = doc.createElement('span'); box.className = 'art-frame ' + cls; box.setAttribute('aria-hidden', 'true');
  const game = gameOf(slug); box.dataset.art = game;
  // Lantern's still as a background, not an <img>: the tables hold no element a name could be mistaken for (pages.mjs).
  if (game === 'lantern') { box.style.backgroundImage = `url(${LANTERN_STILL})`; box.dataset.filled = '1'; }
  return box;
}
// Fill every empty frame under root. Without the drawings (offline, a failed import) the frames keep their plain ground.
export async function fillArt(root) {
  const empty = [...root.querySelectorAll('.art-frame:not([data-filled])')]; if (!empty.length) return;
  const m = await load(); if (!m) return;
  for (const box of empty) {
    if (box.dataset.filled) continue;
    const svg = m.svgOf(box.dataset.art);
    // Drawn as an image (a data: URL), not put into the page as markup: a still picture, no script, no words.
    if (svg) box.style.background = `${m.groundOf(box.dataset.art)} center / cover no-repeat url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice">${svg}</svg>`)}")`;
    box.dataset.filled = '1';
  }
}

// "Light the long river", drawn: a river winding across the card at night, a lantern lit for each tenth of the week's
// goal reached and a small boat as far along as the river has come. Nothing is drawn unlit: a new week opens on a dark
// river and a boat at the start, never on a row of dark lamps. Gentle motion (the water, the flames) stops under
// prefers-reduced-motion (today.css). lit: how many of `of` lanterns burn; frac: 0..1 of the goal.
// w: the drawing's width in the same units as its 96 high, so it fills its frame whatever the card's shape (the caller
// passes the frame's width / height * 96); the river bends a little more on a wider card.
const H = 96;
export function riverScene(doc, { lit = 0, of = 10, frac = 0, done = false, w = 320 } = {}) {
  const W = Math.max(240, Math.min(1200, Math.round(w)));
  const riverY = x => 52 + 16 * Math.sin((x / W) * Math.PI * (W / 150) + 0.6);
  const pathD = () => { let d = ''; for (let x = -10; x <= W + 10; x += 8) d += (d ? 'L' : 'M') + x + ' ' + riverY(x).toFixed(1); return d; };
  const NS = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(NS, 'svg');
  const add = (parent, tag, attrs) => { const e = doc.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); parent.append(e); return e; };
  for (const [k, v] of Object.entries({ viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMid meet', class: 'river-scene' + (done ? ' done' : ''), 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v);
  const defs = add(svg, 'defs', {}), g = add(defs, 'radialGradient', { id: 'rs-glow' });
  add(g, 'stop', { offset: '0', 'stop-color': '#ffd9a0', 'stop-opacity': '.95' }); add(g, 'stop', { offset: '.35', 'stop-color': '#ffb347', 'stop-opacity': '.45' }); add(g, 'stop', { offset: '1', 'stop-color': '#ffb347', 'stop-opacity': '0' });
  add(svg, 'rect', { width: W, height: H, fill: '#121628' });
  const stars = add(svg, 'g', { class: 'rs-stars', fill: '#efe8da' });
  for (let x = 14, k = 0; x < W; x += 31 + (k * 17) % 23, k++) add(stars, 'circle', { cx: x, cy: 6 + (k * 13) % 26, r: 0.6 + (k % 3) * 0.25 });
  // Banks, the water, the light on it.
  const d = pathD();
  add(svg, 'path', { d: `M0 ${H}V70Q${W / 4} 60 ${W / 2} 74T${W} 68V${H}z`, fill: '#0d1a14' });
  add(svg, 'path', { d, fill: 'none', stroke: '#1d3550', 'stroke-width': 18, 'stroke-linecap': 'round' });
  add(svg, 'path', { d, fill: 'none', stroke: '#2b4c6e', 'stroke-width': 8, 'stroke-linecap': 'round' });
  add(svg, 'path', { d, fill: 'none', stroke: '#9fc3e6', 'stroke-width': 1.2, 'stroke-dasharray': '3 14', opacity: '.55', class: 'rs-water' });
  // Reeds along the near bank.
  const reeds = add(svg, 'g', { stroke: '#4c5a2e', 'stroke-width': 1.4, 'stroke-linecap': 'round', fill: 'none' });
  for (let x = 8, k = 0; x < W; x += k % 2 ? 40 + (k * 7) % 13 : 6, k++) { const y = Math.min(H - 2, riverY(x) + 16); add(reeds, 'path', { d: `M${x} ${H}Q${x - 1} ${(H + y) / 2} ${x + 2} ${y}` }); }
  // The lanterns that burn, evenly along the river, each on its own small post on the bank.
  const lamps = add(svg, 'g', { class: 'rs-lamps' });
  for (let i = 0; i < Math.min(lit, of); i++) {
    const x = 20 + i * ((W - 40) / (of - 1)), y = riverY(x) - 13;
    const one = add(lamps, 'g', { class: 'rs-lamp', style: `animation-delay:${(-i * 0.37).toFixed(2)}s` });
    add(one, 'circle', { cx: x, cy: y, r: 11, fill: 'url(#rs-glow)' });
    add(one, 'path', { d: `M${x} ${y + 3}V${y + 9}`, stroke: '#6b5a40', 'stroke-width': 1.2 });
    add(one, 'rect', { x: x - 2.4, y: y - 3, width: 4.8, height: 6, rx: 1.4, fill: '#ffcf7a' });
  }
  // The boat, as far along as the week's river has come.
  const bx = 14 + Math.max(0, Math.min(1, frac)) * (W - 28), by = riverY(bx);
  const boat = add(svg, 'g', { class: 'rs-boat', transform: `translate(${bx.toFixed(1)} ${by.toFixed(1)})` });
  add(boat, 'circle', { cx: 0, cy: -6, r: 8, fill: 'url(#rs-glow)' });
  add(boat, 'path', { d: 'M-7 0h14l-3 3h-8z', fill: '#c9a46a' });
  add(boat, 'rect', { x: -1.5, y: -8, width: 3, height: 6, rx: 1, fill: '#ffd9a0' });
  return svg;
}
