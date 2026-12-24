import { pitchman, TALL } from './coach-figures.js';

// The pitch for a browser without WebGL 2: seen from above, drawn as SVG. It takes the same calls, the same view and the same film as
// stage() in v3-stage.js, where both are described, so touch.js does not need to know which one it has. No bench: it stands below the pitch.
const COLS = 4, ROWS = 5, TOP = 54, LOW = 17, SIDE = 8;
const US = '#ffd23f', THEM = '#ff4356', FREE = '#ffffff', WILL = '#b58cff', INK = '#0b2a1c';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), part = (u, a, b) => clamp((u - a) / (b - a), 0, 1), n1 = x => x.toFixed(1);
const ARROW = { theirs1:[THEM, 9, 1], theirs2:['#c93b52', 5, 0], theirs3:['#9c3a50', 5, 0], theirshot:['#ff8a1f', 10, 1], theirshot2:['#d9771f', 5, 0], run:['#ff9aa5', 5, 0], order:[US, 8, 0], refused:['#cfd6e6', 5, 0], will:[WILL, 8, 0], pass:[FREE, 6, 1], shot:[FREE, 9, 1] };      // colour, width, moving dashes. theirshot: a shot of theirs; theirshot2: one that follows the arrow he does not take now
const TOGETHER = new Set(['move','stuck','shake','tackle','stolen']), names = s => [s.id, s.on, s.by, s.off, s.from].filter(x => x !== undefined);

export function flatStage(svg, { still = false, cue = () => {} } = {}) {
  svg.innerHTML = '<g class="ft-ground"></g><g class="ft-marks"></g><g class="ft-ghosts"></g><g class="ft-men"></g><g class="ft-arrows"></g><g class="ft-ball"><ellipse cx="0" cy="5" rx="6" ry="2.500" fill="#0005"/><g class="b"><circle cx="0" cy="0" r="7" fill="#fff" stroke="#14203f" stroke-width="1.500"/><path d="M0-3l3 2-1 3.500h-4L-3-1z" fill="#14203f"/></g></g><g class="ft-fx"></g>';
  const L = Object.fromEntries(['ground','marks','ghosts','men','arrows','ball','fx'].map((k, i) => [k, svg.children[i]])), men = new Map(), ball = { owner:null, free:false, x:0, y:0, up:0 };
  let w = 0, h = 0, cw = 1, ch = 1, size = 1, view = {}, team = 0, cut = null, id = 0, prev = 0, mute = false, dead = false, halted = false, trail = [];
  const tell = (what, side) => { if (!mute) cue(what, side); };
  const at = (c, r) => [SIDE + (c + .5) * cw, TOP + (ROWS - r - .5) * ch], centre = q => at(q % COLS, Math.floor(q / COLS)), stand = q => { const [x, y] = centre(q); return [x, y + ch * .22]; };
  const goalAt = s => [at(+s.split(':')[1], 0)[0], s[0] === 't' ? 26 : h - 8];
  // A place: a square, somebody's id, a goal or a point of the 3D pitch. Feet for people, the middle for squares.
  const where = p => typeof p === 'number' ? centre(p) : Array.isArray(p) ? at(p[0] / 2 + 1.5, 2 - p[1] / 2.35) : p.includes('goal') ? goalAt(p) : men.get(p)?.sq != null ? stand(men.get(p).sq) : [w / 2, h];

  function ground() {
    const x = SIDE, y = TOP, W = cw * COLS, H = ch * ROWS, line = `fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2"`, net = (a, b, up) => `<path d="M${n1(a)} ${up ? y : y + H}V${up ? y - 32 : h}M${n1(b)} ${up ? y : y + H}V${up ? y - 32 : h}${up ? `M${n1(a)} ${y - 32}H${n1(b)}` : ''}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`;
    const a = x + W * .1, b = x + W * .9, mesh = (y0, y1) => { let d = ''; for (let k = a; k < b; k += 11) d += `M${n1(k)} ${n1(y0)}V${n1(y1)}`; for (let k = y0; k < y1; k += 9) d += `M${n1(a)} ${n1(k)}H${n1(b)}`; return `<path d="${d}" stroke="#fff" stroke-opacity=".28" fill="none"/>`; };
    let g = `<rect x="0" y="0" width="${w}" height="${h}" fill="#0c1430"/>`;
    for (let k = 0; k * 13 < w; k++) for (const r of [0, 1, 2]) g += `<circle cx="${k * 13 + r % 2 * 6}" cy="${8 + r * 12}" r="4.500" fill="${['#33427c','#24305c','#4a3f7d','#2b4a72'][(k * 3 + r * 5) % 4]}"/>`;
    g += `<rect x="${n1(a)}" y="${y - 32}" width="${n1(b - a)}" height="32" fill="#0c1430" fill-opacity=".72"/>${mesh(y - 32, y)}<rect x="0" y="${y - 2}" width="${w}" height="${h - y + 2}" fill="#23713c"/>`;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) g += `<rect x="${n1(x + c * cw)}" y="${n1(y + r * ch)}" width="${n1(cw)}" height="${n1(ch)}" fill="${(r + c) % 2 ? '#2f8f4a' : '#379a53'}"/>`;
    L.ground.innerHTML = g + `<rect x="${x}" y="${y}" width="${n1(W)}" height="${n1(H)}" ${line}/><path d="M${x} ${n1(y + H / 2)}H${n1(x + W)}M${n1(x + W * .2)} ${y}v${n1(ch * .55)}h${n1(W * .6)}v${n1(-ch * .55)}M${n1(x + W * .2)} ${n1(y + H)}v${n1(-ch * .55)}h${n1(W * .6)}v${n1(ch * .55)}" ${line}/><circle cx="${n1(x + W / 2)}" cy="${n1(y + H / 2)}" r="${n1(Math.min(cw, ch) * .62)}" ${line}/>${net(a, b, true)}${mesh(y + H, h)}${net(a, b, false)}`;
  }
  function resize(a = svg.clientWidth, b = svg.clientHeight) {
    if (!a || !b) return; finish(); w = a; h = b; cw = (w - 2 * SIDE) / COLS; ch = (h - TOP - LOW) / ROWS; size = Math.min(ch * .8, cw * 1.05) / TALL; svg.setAttribute('viewBox', `0 0 ${w} ${h}`); ground();
    for (const m of men.values()) if (m.sq != null) [m.x, m.y] = stand(m.sq); if (view.figures) show(view);
  }

  // ----- a position -----
  const tile = (q, c, a, edge = 0, ea = 1) => { const [x, y] = centre(q), i = edge / 2 + 2; return `<rect x="${n1(x - cw / 2 + i)}" y="${n1(y - ch / 2 + i)}" width="${n1(cw - 2 * i)}" height="${n1(ch - 2 * i)}" rx="8" fill="${c}" fill-opacity="${a}"${edge ? ` stroke="${c}" stroke-width="${edge}" stroke-opacity="${ea}"` : ''}/>`; };
  const hatch = (q, c, a) => { const [x, y] = centre(q), X = cw / 2 - 7, Y = ch / 2 - 7; let d = ''; for (let k = -X - Y + 10; k < X + Y; k += 15) { const u = Math.max(-X, k - Y), v = Math.min(X, k + Y); if (v > u) d += `M${n1(x + u)} ${n1(y + k - u)}L${n1(x + v)} ${n1(y + k - v)}`; } return `<path d="${d}" stroke="${c}" stroke-opacity="${a}" stroke-width="4" fill="none"/>`; };
  const cross = (x, y, r, c, t) => `<path d="M${n1(x - r)} ${n1(y - r)}l${2 * r} ${2 * r}M${n1(x + r)} ${n1(y - r)}l${-2 * r} ${2 * r}" stroke="${c}" stroke-width="${t}" stroke-linecap="round" fill="none"/>`;
  function mark({ square, kind:k, hot }) {
    const q = men.get(square)?.sq ?? square, g = inside => `<g data-mark="${k}" data-at="${square}">${inside}</g>`;
    if (typeof q !== 'number') { const [x, y] = where(q), c = k === 'will' ? WILL : k === 'danger' ? '#ff2f49' : k === 'no' ? '#9aa5bd' : FREE; return g(`<circle cx="${n1(x)}" cy="${n1(y)}" r="16" fill="${c}" fill-opacity="${hot ? .75 : .2}" stroke="${c}" stroke-width="3"/>`); }
    const [x, y] = centre(q);
    if (k === 'danger') return g(tile(q, '#ff1f3a', .3, 5) + hatch(q, '#ff2f49', .5)); if (k === 'aim') return g(tile(q, '#ff4b5c', .16, 4)); if (k === 'near') return g(tile(q, '#5ff0c0', .2, 2, .8)); if (k === 'safe') return g(tile(q, '#5ff0c0', .22, 4));
    if (k === 'lane') return g(tile(q, FREE, .38)); if (k === 'theirlane') return g(tile(q, '#ff4058', .5)); if (k === 'covered') return g(tile(q, '#1c2b45', .3) + hatch(q, '#aab6cc', .45));
    if (k === 'take') return g(tile(q, US, hot ? .55 : .25, hot ? 6 : 4) + `<ellipse cx="${n1(x)}" cy="${n1(y + ch * .22)}" rx="${n1(cw * .36)}" ry="${n1(ch * .15)}" fill="none" stroke="${US}" stroke-width="4"/>`);
    if (k === 'no') return g(tile(q, '#7f8aa3', hot ? .55 : .35, 2, .8) + cross(x, y, 9, '#dfe5f2', 4));
    const c = k === 'will' ? WILL : FREE; return g(tile(q, c, hot ? .55 : .22, hot ? 6 : 3) + (hot ? '' : `<circle cx="${n1(x)}" cy="${n1(y)}" r="4.500" fill="${c}"/>`));
  }
  // Where an arrow leaves or meets somebody on the side of (dx, dy): over the head, under the feet or beside the body, so that nobody is crossed out.
  const edge = ([x, y], dx, dy) => Math.abs(dy) > Math.abs(dx) * .8 ? [x + dx * .15, dy < 0 ? y - TALL * size + 8 : y + 3] : [x + Math.sign(dx) * cw * .24, y - TALL * size * .3];
  function arrow({ from, to, style, dash, bend, via, shut }) {
    let [c, t, flow] = ARROW[style] || ARROW.order; if (shut) [c, t, flow] = ['#b9c3d6', 5, 0]; const square = p => men.get(p)?.sq ?? p, someone = q => typeof q === 'number' && [...men.values()].some(m => m.sq === q), A0 = square(from), B0 = square(to), pass = style === 'pass' || dash && style.startsWith('theirs');
    let a = where(A0), b = where(B0); const vx = b[0] - a[0], vy = b[1] - a[1]; if (someone(A0)) a = edge(stand(A0), vx, vy); if (someone(B0)) b = edge(stand(B0), -vx, -vy);
    let dx = b[0] - a[0], dy = b[1] - a[1], D = Math.hypot(dx, dy) || 1; if (D < 26 || dx * vx + dy * vy < 0) { const V = Math.hypot(vx, vy) || 1; a = [b[0] - vx / V * 26, b[1] - vy / V * 26]; [dx, dy, D] = [vx / V * 26, vy / V * 26, 26]; }      // neighbours in one column stand close
    const ux = dx / D, uy = dy / D, v = via === undefined ? null : centre(via), k = v ? 1.5 * ((v[0] - (a[0] + b[0]) / 2) * -uy + (v[1] - (a[1] + b[1]) / 2) * ux) / D : bend ?? (pass ? .16 : 0), m = [(a[0] + b[0]) / 2 - uy * D * k, (a[1] + b[1]) / 2 + ux * D * k], A = Math.atan2(b[1] - m[1], b[0] - m[0]), hd = t + 8, p = s => `${n1(b[0] - hd * Math.cos(A + s))} ${n1(b[1] - hd * Math.sin(A + s))}`, e = [b[0] - hd * .7 * Math.cos(A), b[1] - hd * .7 * Math.sin(A)];
    const line = `M${n1(a[0])} ${n1(a[1])}Q${n1(m[0])} ${n1(m[1])} ${n1(e[0])} ${n1(e[1])}`, head = `M${n1(b[0])} ${n1(b[1])}L${p(.52)}L${p(-.52)}z`, broken = pass || dash || style === 'refused';
    return `<g data-arrow="${style}"${shut ? ' data-shut="1"' : ''}><path d="${line}" fill="none" stroke="${INK}" stroke-opacity=".65" stroke-width="${t + 3}" stroke-linecap="round"/><path d="${head}" fill="${INK}" fill-opacity=".65" stroke="${INK}" stroke-opacity=".65" stroke-width="3" stroke-linejoin="round"/><path d="${line}" fill="none" stroke="${c}" stroke-width="${t}"${broken ? ` stroke-dasharray="9 6"${flow ? ' class="flow"' : ''}` : ' stroke-linecap="round"'}/>${flow && !broken ? `<path d="${line}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.500" stroke-dasharray="5 10" class="flow"/>` : ''}<path d="${head}" fill="${c}"/>${shut ? cross((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 7, '#fff', 4) : ''}</g>`;
  }
  const ring = (x, y, c, t, pulse, tag = '') => `<ellipse${tag}${pulse ? ' class="pulse"' : ''} cx="${n1(x)}" cy="${n1(y)}" rx="${n1(cw * .34)}" ry="${n1(ch * .14)}" fill="none" stroke="${c}" stroke-width="${t}"/>`;
  function marks() {
    const f = view.figures || []; L.fx.innerHTML = '';
    L.marks.innerHTML = (view.marks || []).map(mark).join('') + f.filter(s => s.ball && s.square != null).map(s => ring(...stand(s.square), FREE, 3, false, ' data-holder="1"')).join('') + (view.rings || []).filter(r => men.get(r.at)?.sq != null).map(r => ring(...where(r.at), r.color || US, 5, r.pulse !== false, ` data-ring="${r.at}"`)).join('');
    L.ghosts.innerHTML = (view.ghosts || []).filter(g => men.has(g.id)).map(g => { const [x, y] = stand(g.square), c = g.tone === 'will' ? WILL : g.tone === 'them' ? THEM : US; return `<g data-ghost="${g.id}" data-at="${g.square}" transform="translate(${n1(x)} ${n1(y)})"><ellipse cx="0" cy="0" rx="${n1(cw * .3)}" ry="${n1(ch * .12)}" fill="${c}" fill-opacity=".35" stroke="${c}" stroke-width="3" stroke-dasharray="6 4"/><g opacity=".55" transform="scale(${size.toFixed(3)})">${pitchman(men.get(g.id).who)}</g></g>`; }).join('');
    L.arrows.innerHTML = (view.arrows || []).map(arrow).join('') + (view.numbers || []).map(n => { let [x, y] = where(n.at); if (typeof n.at === 'number') { x += cw / 2 - 15; y -= ch / 2 - 15; } return `<g data-number="${n.n}"${n.shut ? ' data-shut="1"' : ''}><circle cx="${n1(x)}" cy="${n1(y)}" r="11" fill="${n.shut ? '#5b6780' : n.on ? '#ff2f49' : '#8c2437'}" stroke="#fff" stroke-width="2"/><text x="${n1(x)}" y="${n1(y + 5)}" text-anchor="middle" font-size="14" font-weight="900" fill="#fff">${'ABC'[n.n - 1]}</text>${n.shut ? cross(x, y, 8, '#fff', 2.5) : ''}</g>`; }).join('');
  }
  const bare = () => { L.marks.innerHTML = L.ghosts.innerHTML = L.arrows.innerHTML = ''; };
  function show(next) {
    finish(); view = next; const seen = new Set(), t = next.team ?? team; let fresh = false; if (halted) return;
    for (const s of next.figures || []) {
      const who = { us:s.side === 'us', look:s.look, job:s.job, team:t }, key = JSON.stringify(who); let m = men.get(s.id); seen.add(s.id);
      if (!m) { men.set(s.id, m = { id:s.id, side:s.side, x:0, y:0, up:0, tilt:0, mood:'', new:true }); fresh = true; } if (m.key !== key) { m.key = key; m.who = who; m.mood = ''; }
      const off = s.square == null, was = m.sq; m.sq = off ? null : s.square; m.rest = s.tired || s.hearts === 0 ? 'low' : 'calm'; m.up = m.tilt = 0; if (s.ball) ball.owner = s.id; m.go = null;
      if (!off) { const [x, y] = stand(s.square), d = Math.hypot(m.x - x, m.y - y); if (m.new || still || was == null || d < 2) { m.x = x; m.y = y; } else m.go = { x, y, x0:m.x, y0:m.y, t:0, d:clamp(d / (next.restart ? 200 : 360), .2, next.restart ? 1 : .6) }; m.new = false; }
    }
    for (const k of men.keys()) if (!seen.has(k)) { men.delete(k); fresh = true; } if (!(next.figures || []).some(f => f.ball)) ball.owner = null; ball.free = false; team = t;
    if (fresh) { L.men.innerHTML = [...men.values()].map(m => `<g data-man="${m.id}"><ellipse cx="0" cy="0" rx="17" ry="5" fill="#0006"/><g><g class="br"></g></g></g>`).join(''); [...men.values()].forEach((m, k) => { m.el = L.men.children[k]; m.body = m.el.children[1]; m.mood = ''; }); }
    marks(); draw(); wake();
  }
  function draw() {
    let last = -1, turned = false; const list = [...men.values()];
    for (const m of list) {
      const mood = m.act || m.rest || 'calm', shown = m.sq != null || m.door; m.el.setAttribute('visibility', shown ? 'visible' : 'hidden'); if (!shown) continue;
      if (m.mood !== mood) { m.mood = mood; m.body.children[0].innerHTML = pitchman(m.who, mood); }
      m.el.setAttribute('transform', `translate(${n1(m.x)} ${n1(m.y)})`); m.body.setAttribute('transform', `translate(0 ${n1(-m.up)}) rotate(${n1(m.tilt)}) scale(${size.toFixed(3)})`);
    }
    list.sort((a, b) => a.y - b.y); for (const m of list) { const k = [...L.men.children].indexOf(m.el); if (k < last) turned = true; last = k; } if (turned) for (const m of list) L.men.append(m.el);      // whoever stands nearer is drawn in front
    const o = men.get(ball.owner); if (o && !ball.free) { [ball.x, ball.y] = feet(o); ball.up = 0; } L.ball.setAttribute('visibility', o || ball.free ? 'visible' : 'hidden'); L.ball.setAttribute('transform', `translate(${n1(ball.x)} ${n1(ball.y)})`); L.ball.children[1].setAttribute('transform', `translate(0 ${n1(-ball.up)})`);
  }
  const feet = m => [m.x + cw * .2, m.y - 1];

  // ----- a film: each step is a function of its own progress 0..1 -----
  const put = (m, a, b, u, run = true) => { const e = ease(u), s = Math.sin(e * Math.hypot(b[0] - a[0], b[1] - a[1]) / 7); m.x = mix(a[0], b[0], e); m.y = mix(a[1], b[1], e); m.up = run && u < 1 ? Math.abs(s) * 4 : 0; m.tilt = run && u < 1 ? s * 7 : 0; };
  const fly = (a, b, u, high) => { ball.free = true; ball.x = mix(a[0], b[0], u); ball.y = mix(a[1], b[1], u); ball.up = 4 * high * u * (1 - u); trail.push([ball.x, ball.y - ball.up]); }, own = k => { ball.owner = k; ball.free = false; };
  const calmDown = m => { m.up = m.tilt = 0; m.act = null; }, far = (a, b) => Math.hypot((a[0] - b[0]) / cw, (a[1] - b[1]) / ch) * 2.1, burst = ([x, y], c = '#fff') => { if (!still) L.fx.innerHTML += `<circle class="burst" cx="${n1(x)}" cy="${n1(y)}" r="16" fill="none" stroke="${c}" stroke-width="4"/>`; };
  const party = (side, u, sad) => { for (const m of men.values()) if (m.sq != null) if (m.side === side) { m.act = 'glad'; m.up = Math.abs(Math.sin(u * 12 + m.x)) * 9; } else if (sad) m.act = 'low'; }, quiet = () => { for (const m of men.values()) calmDown(m); };
  const CLIP = {
    move(s) { const m = men.get(s.id), a = stand(m.sq), b = stand(m.sq = s.to), v = s.via === undefined ? null : stand(s.via); return { d:v ? .76 : .56, start() { tell('run', m.side); }, tick(u) { v && u < .5 ? put(m, a, v, u * 2) : v ? put(m, v, b, u * 2 - 1) : put(m, a, b, u); }, end() { calmDown(m); } }; },
    stuck(s) { const m = men.get(s.id), a = stand(m.sq), b = stand(s.to), c = [mix(a[0], b[0], .3), mix(a[1], b[1], .3)]; return { d:.5, tick(u) { u < .5 ? put(m, a, c, u * 2) : put(m, c, a, u * 2 - 1); }, end() { [m.x, m.y] = a; calmDown(m); } }; },
    tackle(s) {
      const f = men.get(s.id), g = men.get(s.on), a = stand(f.sq), b = stand(g.sq), q = f.sq; let hit = false; const take = () => { if (hit) return; hit = true; tell('tackle', f.side); burst([(f.x + g.x) / 2, (f.y + g.y) / 2], f.side === 'us' ? US : '#fff'); own(s.id); };
      if (s.stay) return { d:.8, start() { ball.owner = s.on; }, tick(u) { const k = u < .45 ? .5 * ease(u / .45) : .5 * (1 - ease(part(u, .45, 1))); g.x = mix(b[0], a[0], k); g.y = mix(b[1], a[1], k); g.tilt = u > .45 && u < .9 ? 22 : 0; if (u > .45) take(); }, end() { calmDown(f); calmDown(g); own(s.id); } };
      const c = s.back === undefined ? a : stand(s.back); f.sq = g.sq; g.sq = s.back ?? q; const side = a[0] === b[0] ? 1 : 0;
      return { d:.85, start() { ball.owner = s.on; }, tick(u) { const p = part(u, 0, .6), r = part(u, .42, 1), bow = 16 * Math.sin(p * Math.PI), back = 16 * Math.sin(r * Math.PI); put(f, a, b, p); f.x += side * bow; f.y += (1 - side) * bow; f.tilt = u > .25 && u < .6 ? -24 : 0; put(g, b, c, r); g.x -= side * back; g.y -= (1 - side) * back; g.tilt = u > .42 && u < .8 ? 24 : 0; if (u > .44) take(); }, end() { [f.x, f.y] = b; [g.x, g.y] = c; calmDown(f); calmDown(g); own(s.id); } };
    },
    pass(s) { const f = men.get(s.id), g = men.get(s.to), a = feet({ x:stand(f.sq)[0], y:stand(f.sq)[1] }), b = feet({ x:stand(g.sq)[0], y:stand(g.sq)[1] }), d = far(a, b); let hit = false; return { d:.42 + d * .045, tick(u) { f.tilt = u < .3 ? -10 : u < .6 ? 10 : 0; if (u > .25) { if (!hit) { hit = true; tell('pass', f.side); } fly(a, b, part(u, .25, .95), s.over ? 40 : 12); } }, end() { calmDown(f); own(s.to); } }; },
    cut(s) {
      const f = men.get(s.id), g = men.get(s.by), a = feet({ x:stand(f.sq)[0], y:stand(f.sq)[1] }), b0 = stand(g.sq), b = stand(g.sq = s.at ?? g.sq), e = feet({ x:b[0], y:b[1] }); let hit = false, kick = false;
      return { d:.62 + far(a, e) * .03, tick(u) { f.tilt = u < .25 ? -10 : u < .5 ? 10 : 0; put(g, b0, b, part(u, .05, .6)); if (u > .25) { if (!kick) { kick = true; tell('pass', f.side); } if (u < .62) fly(a, e, part(u, .25, .62), 10); } if (u >= .62 && !hit) { hit = true; tell('cut', g.side); burst(e, g.side === 'us' ? US : '#fff'); own(s.by); } if (u > .62) g.tilt = 14 * (1 - part(u, .62, 1)); }, end() { [g.x, g.y] = b; calmDown(f); calmDown(g); own(s.by); } };
    },
    shot(s, i, list) {
      const f = men.get(s.id), us = f.side === 'us', by = men.get(list[i + 1]?.by), a = feet({ x:stand(f.sq)[0], y:stand(f.sq)[1] }), e = s.end = by ? feet({ x:stand(by.sq = list[i + 1].at ?? by.sq)[0], y:stand(by.sq)[1] }) : [clamp(stand(f.sq)[0], w * .2, w * .8), us ? 26 : h - 6], b0 = by && [by.x, by.y]; let hit = false;
      return { d:.42 + far(a, e) * .04, tick(u) { f.tilt = u < .3 ? -14 : 14 * (1 - part(u, .3, .8)); if (u > .3) { if (!hit) { hit = true; tell('shot', f.side); burst(a); } fly(a, e, part(u, .3, 1), 8); } if (by) put(by, b0, stand(by.sq), part(u, .1, .8)); }, end() { calmDown(f); } };
    },
    goal(s, i, list) {
      const f = men.get(s.id), side = s.side ?? f.side, us = side === 'us', e = list[i - 1]?.end ?? [w / 2, us ? 26 : h - 6];
      return { d:1.9, start() { own(null); ball.free = true; [ball.x, ball.y] = e; ball.up = 0; tell('net', side); if (still) return; burst(e, us ? US : THEM); if (us) L.fx.innerHTML += Array.from({ length:26 }, (_, k) => `<rect class="bit" x="${n1((k * 61.8) % 100 / 100 * w)}" y="30" width="6" height="9" rx="1.500" fill="${[US, FREE, WILL, '#5ff0c0', THEM][k % 5]}" style="--x:${(k * 37) % 60 - 30}px;--d:${(k * 53) % 45 / 100}s"/>`).join(''); }, tick(u) { party(side, u, true); }, end:quiet };
    },
    fresh(s) { const m = men.get(s.id); return { d:.62, start() { own(s.id); tell('fresh', m.side); burst(feet(m), US); }, tick(u) { m.act = 'glad'; m.up = Math.abs(Math.sin(u * Math.PI * 2)) * 10; }, end() { calmDown(m); } }; },
    block(s) { const m = men.get(s.by); return { d:.4, start() { tell('save', m.side); burst(feet(m)); own(s.by); }, tick(u) { m.up = Math.sin(u * Math.PI) * 10; }, end() { calmDown(m); } }; },
    shake(s) { const m = men.get(s.id), [x] = stand(m.sq); return { d:.7, start() { tell('no', m.side); }, tick(u) { m.x = x + Math.sin(u * Math.PI * 6) * 5 * (1 - u); }, end() { m.x = x; calmDown(m); } }; },
    shield(s) { const f = men.get(s.id), g = men.get(s.from), a = stand(f.sq), b = g ? stand(g.sq) : a; let hit = false; return { d:.72, tick(u) { const k = u < .4 ? .55 * ease(u / .4) : .55 * (1 - ease(part(u, .4, .95))); if (g) { g.x = mix(b[0], a[0], k); g.y = mix(b[1], a[1], k); g.tilt = u > .4 && u < .85 ? 20 : 0; } f.tilt = u > .3 && u < .8 ? -8 : 0; if (u > .4 && !hit) { hit = true; tell('shield', f.side); burst([mix(b[0], a[0], .6), mix(b[1], a[1], .6)], US); } }, end() { calmDown(f); if (g) { [g.x, g.y] = b; calmDown(g); } } }; },
    change(s) {      // from the bench below the pitch and back to it
      const f = men.get(s.off), g = men.get(s.on), a = stand(f.sq), door = [cw * .4, h + TALL * size], had = ball.owner === s.off; g.sq = f.sq; f.sq = null;
      return { d:.9, start() { f.door = true; }, tick(u) { put(f, a, door, part(u, 0, .8)); put(g, door, a, part(u, .2, 1)); if (had) { ball.free = true; [ball.x, ball.y] = feet({ x:a[0], y:a[1] }); ball.up = 0; } }, end() { f.door = false; [g.x, g.y] = a; calmDown(f); calmDown(g); if (had) own(s.on); } };
    },
    cheer(s) { return { d:1, tick(u) { party(s.side || 'us', u); }, end:quiet }; },
  };
  CLIP.stolen = CLIP.tackle; CLIP.save = CLIP.block;
  const run = (c, u) => { if (c.over) return; if (!c.on) { c.on = true; c.start?.(); } c.tick(u); if (u >= 1) { c.over = true; c.end(); } };
  // Steps follow one another; neighbours of one side that share nobody run together, as in v3-stage.js.
  function play(list, pace = 1) {
    finish(); if (!list.length || halted || dead) return Promise.resolve(); bare(); L.fx.innerHTML = ''; for (const m of men.values()) if (m.go) { m.x = m.go.x; m.y = m.go.y; m.go = null; }
    let t = 0, from = 0, group = [], last = null; const clips = [], steps = list.map(s => ({ ...s }));
    for (const [i, s] of steps.entries()) {
      if (!CLIP[s.do]) throw Error('No such step: ' + s.do); const side = men.get(s.id ?? s.by ?? s.off)?.side, joined = s.with ?? (last && TOGETHER.has(s.do) && TOGETHER.has(last.do) && last.side === side && !names(s).some(n => group.includes(n)));
      if (!joined) { from = t; group = []; } const c = CLIP[s.do](s, i, steps); clips.push(Object.assign(c, { at:from })); t = Math.max(t, from + c.d); group.push(...names(s)); last = { do:s.do, side };
    }
    const cap = (steps.some(s => s.do === 'goal') ? 3.2 : 1.6) + (steps.some(s => s.do === 'fresh' || s.quick) ? .6 : 0) + (steps.some(s => s.do === 'change') ? .8 : 0); let done; const promise = new Promise(r => done = r); cut = { clips, t:0, rate:Math.max(1, t / cap) * pace, done };
    if (still) { const c = cut; for (const x of clips) run(x, 1); draw(); setTimeout(() => { if (cut === c) finish(); }, 300); } else wake();
    return promise;
  }
  function finish() { if (!cut) return; const c = cut; mute = true; for (const x of c.clips) run(x, 1); mute = false; cut = null; trail = []; quiet(); draw(); c.done(); }
  const wake = () => { if (!id && !dead && !halted && (cut && !still || [...men.values()].some(m => m.go))) { prev = performance.now(); id = requestAnimationFrame(tick); } };
  function tick() {
    id = 0; if (dead || halted) return; const now = performance.now(), dt = clamp((now - prev) / 1000, 0, .05); prev = now;
    if (cut) {
      const c = cut; c.t += dt * c.rate; for (const x of c.clips) if (c.t >= x.at) run(x, Math.min(1, (c.t - x.at) / x.d)); trail = ball.free ? trail.slice(-9) : [];
      const p = L.fx.children[0]?.getAttribute('class') === 'trail' ? L.fx.children[0] : null; if (p) p.setAttribute('d', trail.length > 1 ? 'M' + trail.map(q => q.map(n1).join(' ')).join('L') : 'M0 0'); else if (trail.length > 1) L.fx.innerHTML = '<path class="trail" d="M0 0" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' + L.fx.innerHTML;
      draw(); if (c.clips.every(x => x.over)) { cut = null; trail = []; c.done(); }
    } else { for (const m of men.values()) if (m.go) { const g = m.go; g.t += dt; put(m, [g.x0, g.y0], [g.x, g.y], Math.min(1, g.t / g.d)); if (g.t >= g.d) { m.go = null; calmDown(m); } } draw(); }
    wake();
  }

  // ----- the page's questions -----
  const project = (what, up = 0) => { const [x, y] = where(what); return [x, y - (up === 'head' ? TALL * size : 0)]; };
  // The one whose drawn head or body lies at a point, the nearest first: a head reaches into the square above. The sizes are those of pitchman() (coach-figures.js), the feet at 0,0.
  const touched = (x, y) => [...men.values()].filter(m => m.sq != null).sort((a, b) => where(b.id)[1] - where(a.id)[1]).find(m => {
    const [ax, ay] = where(m.id), dx = Math.abs(x - ax) / size, dy = (y - ay) / size, wide = m.who.us && [1, 3, 4].includes(m.who.look) ? 32 : 25;
    return (dx / wide) ** 2 + ((dy + 88) / 32) ** 2 < 1 || dx < 19 && dy > -60 && dy < 4;
  });
  function pick(x, y) {
    const c = Math.floor((x - SIDE) / cw), r = ROWS - 1 - Math.floor((y - TOP) / ch), q = c >= 0 && c < COLS && r >= 0 && r < ROWS ? r * COLS + c : null, on = touched(x, y), m = on ?? (q === null ? null : [...men.values()].find(m => m.sq === q)), g = q === null || m ? null : (view.ghosts || []).find(g => g.square === q && men.get(g.id)?.side === 'us');
    return { square:on ? on.sq : q, ground:q, sure:Boolean(on), person:m?.id ?? null, side:m?.side ?? null, ghost:g?.id ?? null, goal:on || q !== null ? null : y < TOP ? 'theirgoal' : y > h - LOW ? 'ourgoal' : null };
  }
  // For checks: read from what is drawn, not from the plan.
  const seen = () => Object.fromEntries([...men.values()].filter(m => m.sq != null).map(m => { const [, x, y] = /translate\((\S+) (\S+)\)/.exec(m.el.getAttribute('transform')) ?? [0, NaN, NaN], k = +(/scale\((\S+)\)/.exec(m.body.getAttribute('transform'))?.[1] ?? 0); return [m.id, { sq:m.sq, shown:m.el.getAttribute('visibility') === 'visible' && m.body.children[0].children.length > 0 && [...L.men.children].includes(m.el), foot:[+x, +y], head:[+x, +y - TALL * k], scale:k / size }]; }));
  return { stop() { if (halted) return; finish(); halted = true; if (id) cancelAnimationFrame(id); id = 0; for (const m of men.values()) if (m.go) { m.x = m.go.x; m.y = m.go.y; m.go = null; calmDown(m); } }, go() { halted = false; }, resize, show, play, finish, calm(on) { if (on && !still) { still = on; finish(); draw(); } still = on; }, project, pick, seen,
    busy:() => Boolean(cut), stats:() => ({ flat:true }), where:() => Object.fromEntries([['ball', ball.owner], ...[...men.values()].map(m => { const [x, y] = m.sq == null ? [m.x, m.y] : stand(m.sq); return [m.id, { sq:m.sq, off:Math.hypot(m.x - x, m.y - y) / 40 }]; })]),
    dispose() { finish(); dead = true; if (id) cancelAnimationFrame(id); id = 0; svg.innerHTML = ''; } };
}
