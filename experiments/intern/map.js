// The map that fills: the street of sixty places, then the town's eight districts. Drawn from the state alone, as
// one SVG string; the page swaps it in when the string changes. Colours come from the page's theme variables.
import { SITES, TOWN, trait, isOpen, complete } from './sim.js';

const W = 460, H = 200;

// What is still open at a site, by wrinkle: flagged and waiting, or in somebody's hands right now.
function pending(s, site) {
  const flag = [0, ...s.sites[site].flag.slice(1)], hands = [0, 0, 0];
  for (const c of s.crews) {
    if (c.site !== site) continue;
    for (const w of c.w) if (w.task) hands[w.trait]++;
  }
  const b = s.bench;
  if (b.site === site && (b.phase === 'open' || b.phase === 'hold')) hands[b.trait]++;
  return { flag, hands };
}

// One state per place of a site: 'lit', 'work', 'flag' or 'dark'.
export function places(s, site) {
  const n = SITES[site].n, next = s.sites[site].next, { flag, hands } = pending(s, site);
  const out = new Array(n).fill('dark');
  const left = [hands[0], hands[1], hands[2]], flags = [0, flag[1], flag[2]];
  for (let i = next - 1; i >= 0; i--) {
    const tr = trait(s.seed, site, i);
    if (left[tr] > 0) { left[tr]--; out[i] = 'work'; }
    else if (flags[tr] > 0) { flags[tr]--; out[i] = 'flag'; }
    else out[i] = 'lit';
  }
  return out;
}

function house(x, y, w, h, state, theme, extra = '') {
  const roof = h * .38, body = `M${x} ${y + roof}L${x + w / 2} ${y}L${x + w} ${y + roof}V${y + h}H${x}Z`;
  const lit = state === 'lit';
  let inside;
  if (theme === 'garden') {
    // A plot: soil, and a sprout once it is green.
    return `<g class="h ${state}${extra}"><rect x="${x}" y="${y + h * .3}" width="${w}" height="${h * .7}" rx="2" class="soil"/>` +
      (lit ? `<path d="M${x + w / 2} ${y + h * .85}V${y + h * .3}m0 ${h * .2}q${-w * .35} ${-h * .1} ${-w * .3} ${-h * .32}m${w * .3} ${h * .22}q${w * .35} ${-h * .1} ${w * .3} ${-h * .32}" class="sprout"/>` : '') +
      (state === 'flag' ? flagMark(x + w / 2, y + h * .1, h) : '') + (state === 'work' ? `<circle cx="${x + w / 2}" cy="${y + h * .62}" r="${w * .16}" class="busy"/>` : '') + '</g>';
  }
  if (theme === 'kitchen') {
    // A table: a round top, and a steaming bowl once it is fed.
    const cx = x + w / 2, cy = y + h * .62;
    return `<g class="h ${state}${extra}"><ellipse cx="${cx}" cy="${cy}" rx="${w * .46}" ry="${h * .28}" class="body"/>` +
      (lit ? `<ellipse cx="${cx}" cy="${cy}" rx="${w * .22}" ry="${h * .12}" class="win"/><path d="M${cx - 2} ${cy - h * .22}q-3 -4 0 -8m5 8q-3 -4 0 -8" class="steam"/>` : '') +
      (state === 'flag' ? flagMark(cx, y, h) : '') + (state === 'work' ? `<circle cx="${cx}" cy="${cy}" r="${w * .14}" class="busy"/>` : '') + '</g>';
  }
  inside = `<rect x="${x + w * .3}" y="${y + roof + (h - roof) * .22}" width="${w * .4}" height="${(h - roof) * .46}" class="win"/>`;
  return `<g class="h ${state}${extra}"><path d="${body}" class="body"/>${inside}` +
    (state === 'flag' ? flagMark(x + w / 2, y - 2, h) : '') + (state === 'work' ? `<circle cx="${x + w / 2}" cy="${y + roof + (h - roof) * .45}" r="${w * .16}" class="busy"/>` : '') + '</g>';
}
const flagMark = (x, y, h) => `<path d="M${x} ${y + h * .34}V${y}l${h * .22} ${h * .08}l${-h * .22} ${h * .08}" class="flagMark"/>`;

function street(s, theme, fresh) {
  const state = places(s, 0), cols = 15, w = 24, h = 34, gx = 30, gy = 47;
  let out = '';
  for (let i = 0; i < state.length; i++) {
    const row = Math.floor(i / cols), col = row % 2 ? cols - 1 - i % cols : i % cols;
    out += house(8 + col * gx, 9 + row * gy, w, h, state[i], theme, fresh?.has(i) ? ' new' : '');
  }
  // The road the work walks along, behind the rows.
  let road = '';
  for (let row = 0; row < 4; row++) road += `<path d="M4 ${9 + row * gy + h + 5}H${W - 4}" class="road"/>`;
  return road + out;
}

function town(s, v, theme, names, selected, lock) {
  let out = '';
  TOWN.forEach((site, k) => {
    const x = 6 + (k % 4) * 113, y = 6 + Math.floor(k / 4) * 97, w = 108, h = 91;
    const def = SITES[site], st = s.sites[site], open = isOpen(s, site), done = complete(s, site);
    const crews = v.crewsAt[site - 1], flags = st.flag[1] + st.flag[2];
    const cls = done ? 'done' : open ? 'open' : 'shut';
    // A district the player has taught in carries a small mark; for a while after a lesson its tile glows.
    const taught = !done && s.lesson.site === site && s.lesson.crew >= 0 && s.t - s.lesson.at < 20000;
    out += `<g class="d ${cls}${selected === site ? ' sel' : ''}${taught ? ' taught' : ''}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" class="tile"/>`;
    out += `<text x="${x + 6}" y="${y + 15}" class="dn">${names[k]}</text>`;
    // Twelve small places per tile; they fill as the district does.
    const shown = Math.floor(12 * st.done / def.n);
    for (let i = 0; i < 12; i++) {
      const hx = x + 7 + (i % 6) * 16, hy = y + 23 + Math.floor(i / 6) * 22;
      out += house(hx, hy, 12, 17, i < shown ? 'lit' : 'dark', theme);
    }
    out += `<rect x="${x + 6}" y="${y + h - 19}" width="${w - 12}" height="4" class="track"/><rect x="${x + 6}" y="${y + h - 19}" width="${(w - 12) * st.done / def.n}" height="4" class="fill"/>`;
    const label = !open ? lock(def.trust) : `${st.done}/${def.n}`;
    out += `<text x="${x + 6}" y="${y + h - 5}" class="dc">${label}</text>`;
    // A finished district shows no crew: whoever stands there has nothing left to do in it.
    for (let c = 0; c < (done ? 0 : crews); c++) out += `<circle cx="${x + w - 10 - c * 11}" cy="${y + h - 8}" r="4" class="crewDot"/>`;
    if (st.hand > 0) out += `<path d="M${x + w - 42} ${y + h - 13}l4 5 7 -9" class="handMark" fill="none"/>`;
    if (flags) out += flagMark(x + w - 24, y + 4, 30) + `<text x="${x + w - 5}" y="${y + 15}" class="df" text-anchor="end">${flags}</text>`;
    out += '</g>';
  });
  return out;
}

export function renderMap(s, v, { theme = 'lamp', names = [], selected = 0, label = '', lock = n => String(n), fresh = null } = {}) {
  const body = s.stage === 1 ? street(s, theme, fresh) : town(s, v, theme, names, selected, lock);
  return `<svg class="map" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
}

// Chapter 5: the depot where the roads meet, each road's branches at their distance, the crates each waits for, and
// the truck. Drawn from the network's view alone. The theme gives the branch (house, table, plot) and the truck's
// shape (a van, or a cart in the garden).
const ROAD_Y = [44, 104, 164], DEPOT = 40, PER = 37;
function vehicle(x, y, theme, picked) {
  const cls = picked ? 'truck go' : 'truck';
  if (theme === 'garden') return `<g class="${cls}"><path d="M${x - 13} ${y - 9}h20l4 9h-24z" class="tbody"/><circle cx="${x - 7}" cy="${y + 2}" r="4" class="wheel"/><path d="M${x + 11} ${y - 2}l8 -6" class="tbar"/></g>`;
  return `<g class="${cls}"><rect x="${x - 14}" y="${y - 12}" width="18" height="12" rx="2" class="tbody"/><path d="M${x + 4} ${y - 9}h6l4 5v4h-10z" class="tcab"/><circle cx="${x - 8}" cy="${y + 1}" r="3.2" class="wheel"/><circle cx="${x + 8}" cy="${y + 1}" r="3.2" class="wheel"/></g>`;
}
export function renderRoads(v, { theme = 'lamp', label = '', names = [] } = {}) {
  let out = '';
  const far = [9, 8, 10];
  [0, 1, 2].forEach(r => {
    const y = ROAD_Y[r], open = v.branches.some(b => b.road === r && b.open);
    out += `<path d="M${DEPOT} 104 L${DEPOT + 20} ${y} H${DEPOT + 30 + far[r] * PER}" class="lane${open ? '' : ' shut'}"/>`;
    out += `<text x="${DEPOT + 26}" y="${y + 15}" class="rn">${names[r] ?? r + 1}</text>`;
  });
  out += `<rect x="${DEPOT - 30}" y="86" width="40" height="36" rx="4" class="depot"/><path d="M${DEPOT - 26} 104h32M${DEPOT - 26} 112h32" class="depotLine"/>`;
  v.branches.forEach((b, i) => {
    const x = DEPOT + 30 + b.at * PER, y = ROAD_Y[b.road];
    out += house(x - 11, y - 30, 22, 26, b.open ? (b.wait ? 'dark' : 'lit') : 'dark', theme, (b.picked ? ' picked' : '') + (b.full ? ' full' : '') + (b.open ? '' : ' shut'));
    for (let k = 0; k < b.wait; k++) out += `<rect x="${x - 11 + (k % 3) * 8}" y="${y + 3 + Math.floor(k / 3) * 7}" width="6" height="5" class="crate${b.picked ? ' on' : ''}"/>`;
  });
  // The truck: at the depot when home; else on the road it is serving, by the time left to its next stop or home.
  let tx = DEPOT + 4, ty = 104;
  if (!v.home) {
    const next = v.drops[0];
    if (next) { const b = v.branches[next.branch]; ty = ROAD_Y[b.road]; tx = DEPOT + 30 + Math.max(0, b.at - next.in) * PER; }
    else { ty = ROAD_Y[v.road]; tx = DEPOT + 30 + Math.max(0, v.out) * PER; }
  }
  out += vehicle(tx, ty + 2, theme, v.trip.crates > 0);
  return `<svg class="map roads" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}" preserveAspectRatio="xMidYMid meet">${out}</svg>`;
}
