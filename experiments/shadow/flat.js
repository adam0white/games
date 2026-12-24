// The room as a paper-cut picture on a 2D canvas, for a browser that cannot draw view.js (no WebGL) and for ?flat=1.
// stage(canvas) has the same members as stage() in view.js, and the same timing, so main.js does not know which one it has.
// What stands still is drawn once into a picture (base). Every frame draws that picture and then what moves, from the back row to the front.
// parts.seen lists what the last frame drew, so check.mjs can ask without looking at the picture.
import { lit } from './sim.js';
import { LOOKS, PIECE } from './looks.js';
import { css, mix, dark, pale, TAU, box, oval, poly, both, starAt, fill, line, sheet, palette, layout, furniture, child, shadow, MOODS, moth, stone, page as paper, door, gate, lamp, button, plate, mirror, glowAt } from './cut.js';

const K = .86;                              // a square is this much less high than wide: the room is seen from above
const TOP = .8, LOW = .34, SIDE = .8;       // room for the wall, the front edge and the frame, in squares
const NO = 0xff5c7a, MARK = 0xff4df0, STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const LAST = { refuse: .85, joy: .9, sulk: 1.2, own: .5, wave: 1.4, look: 1 };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = t => { t = clamp(t); return t * t * (3 - 2 * t); }, hump = t => Math.sin(clamp(t) * Math.PI);
const rnd = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function stage(canvas, ctx = canvas.getContext('2d')) {
  if (!ctx) throw new Error('no 2D canvas');
  let W = 360, H = 360, R = 1, U = 40, ox = 0, oy = 0, room = null, look = 0, state = null, base = null, glow = null, glowKey = '', lights = [], stale = true, titles = false, titleHat = 'none', titleTime = 0;
  let time = 0, still = false, hat = 'none', page = -1, held = false, marks = [], warns = [], act = { name: '', t: 0, dir: [0, 0] }, oops = 0, opened = 0, spent = 0, bump = 0, bumpDir = [0, 0], bits = [], solid = [];
  const kid = { x: 0, y: 0, from: [0, 0], to: [0, 0], t: 1, wait: 0, ms: .19 }, she = { ...kid, ms: .27 };
  const parts = { seen: [], stay: false, dots: {}, tie: null, shade: null, child: null, opened: 0 };

  const cx = i => i % room.w + .5, cy = i => (i / room.w | 0) + .5, of = c => [...room.g].flatMap((x, i) => (x === c ? [i] : []));
  const at = (c, x, y, draw, k = 1) => { c.save(); c.translate(ox + x * U, oy + y * U * K); c.scale(U * k, U * k); draw(c); c.restore(); };      // x, y in squares
  const paperCanvas = () => { const make = canvas.ownerDocument?.createElement ? () => canvas.ownerDocument.createElement('canvas') : globalThis.document?.createElement ? () => document.createElement('canvas') : null, c = make?.(); if (c) { c.width = canvas.width; c.height = canvas.height; } return c?.getContext?.('2d') ? c : null; };

  function fit() {
    W = canvas.clientWidth || 360; H = canvas.clientHeight || 360; R = Math.min(2, globalThis.devicePixelRatio || 1);
    const w = Math.round(W * R), h = Math.round(H * R); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    stale = true; if (!room) return;
    U = Math.min(W / (room.w + SIDE), H / (room.h * K + TOP + LOW)); ox = (W - room.w * U) / 2; const spare = H - (room.h * K + TOP + LOW) * U; oy = TOP * U + spare * .55;
  }

  // ---- what stands still ----
  // Sheets of paper with a hole, the nearest with the widest hole, frame the scene like a paper theatre. hole: [x, y, w, h] in pixels.
  function theatre(c, hole, colours, unit, seed) {
    colours.forEach((hex, n) => {
      const far = (n * 1.15 + 1) * unit, [x, y, w, h] = [hole[0] - far, hole[1] - far, hole[2] + far * 2, hole[3] + far * 2], waves = 5 + n;
      c.save(); c.shadowColor = 'rgba(4,2,20,.55)'; c.shadowBlur = unit * .5 * R; c.shadowOffsetY = unit * .12 * R;
      c.beginPath(); c.rect(-60, -60, W + 120, H + 120);
      const m = 96; for (let i = 0; i <= m; i++) { const t = i / m * TAU, q = 6, cs = Math.cos(t), sn = Math.sin(t), a = Math.sign(cs) * Math.abs(cs) ** (2 / q), b = Math.sign(sn) * Math.abs(sn) ** (2 / q), k = Math.sin(t * waves + seed + n * 1.7) * unit * .2; c[i ? 'lineTo' : 'moveTo'](x + w / 2 + a * (w / 2 + k), y + h / 2 + b * (h / 2 + k)); }
      c.closePath(); c.fillStyle = css(hex); c.fill('evenodd'); c.restore();
      // Small holes let the light behind the paper through.
      for (let i = 0; i < 26; i++) { const sx = rnd(i * 3 + n * 71 + seed) * W, sy = rnd(i * 5 + n * 37 + seed) * H, pad = unit * .45; if (sx > x - pad && sx < x + w + pad && sy > y - pad && sy < y + h + pad) continue; fill(c, starAt(sx, sy, 2 + rnd(i + seed) * 3.4, i % 3 ? 4 : 5), css(0xffe9a8, .35 + .4 * rnd(i * 9))); }
    });
  }
  function windowAt(c, x, y, s, kind, set, p) {      // the middle of it, s: how big
    c.save(); c.translate(x, y); c.scale(s, s);
    const shape = kind === 'round' ? oval(0, 0, .42) : kind === 'arch' ? q => { q.moveTo(-.36, .4); q.lineTo(-.36, -.08); q.arc(0, -.08, .36, Math.PI, 0); q.lineTo(.36, .4); q.closePath(); } : kind === 'sky' ? box(-.48, -.36, .96, .72, .06) : box(-.42, -.4, .84, .8, .05);
    c.save(); c.lineJoin = 'round'; line(c, shape, css(dark(p.t3, .15)), .13); line(c, shape, css(p.t3), .085); c.restore();
    c.save(); c.beginPath(); shape(c); c.clip(); const g = c.createLinearGradient(0, -.45, 0, .45); g.addColorStop(0, '#0d1240'); g.addColorStop(1, '#4a56b8'); fill(c, box(-1, -.6, 2, 1.2, 0), g);
    glowAt(c, .16, -.14, .42, 0xfff3c0, .5); fill(c, oval(.16, -.14, .13), 0xfff3c0); fill(c, oval(.21, -.17, .11), css(0x2a3080, .9));
    for (let i = 0; i < 9; i++) fill(c, starAt(rnd(i + 5) * 1.4 - .7, rnd(i + 50) * .55 - .4, .02 + rnd(i) * .018, 4), css(0xffffff, .85));
    fill(c, q => { q.moveTo(-1, .5); q.lineTo(-1, .24); q.quadraticCurveTo(-.5, .06, -.1, .26); q.quadraticCurveTo(.3, .1, 1, .3); q.lineTo(1, .5); q.closePath(); }, 0x1a1f5c); if (kind === 'sky') { fill(c, box(-1, .16, 2, .4, 0), 0x16306a); for (const [a, b] of [[-.4, .22], [.1, .27], [.4, .21], [-.1, .32]]) fill(c, box(a, b, .22, .018, .009), css(0x9fd0ff, .6)); }
    c.restore();
    if (kind === 'pane' || kind === 'curtain') line(c, q => { q.moveTo(0, -.4); q.lineTo(0, .4); q.moveTo(-.42, 0); q.lineTo(.42, 0); }, css(p.t3), .035); if (kind === 'round') line(c, q => { q.moveTo(0, -.42); q.lineTo(0, .42); q.moveTo(-.42, 0); q.lineTo(.42, 0); }, css(p.t3), .035);
    if (kind === 'curtain') { for (const s2 of [-1, 1]) sheet(c, q => { q.moveTo(s2 * .62, -.5); q.lineTo(s2 * .08, -.5); q.quadraticCurveTo(s2 * .16, -.1, s2 * .4, .02); q.quadraticCurveTo(s2 * .34, .3, s2 * .44, .5); q.lineTo(s2 * .62, .5); q.closePath(); }, p.t1, .03); sheet(c, box(-.68, -.56, 1.36, .09, .04), p.t2, .02); }
    else if (kind !== 'round' && kind !== 'sky') sheet(c, box(-.5, .4, 1, .09, .03), p.t3, .02);
    c.restore();
  }
  function drawBase(c) {
    const set = LOOKS[look], p = palette(set), { w, h } = room, sky = set.sky.map(x => parseInt(x.slice(1), 16)), wall = Math.min(1.35, oy / U - .12), px = (x, y) => [ox + x * U, oy + y * U * K];
    c.save(); c.scale(R, R); c.clearRect(0, 0, W, H);
    const g = c.createRadialGradient(W / 2, H * .45, 10, W / 2, H * .45, Math.max(W, H) * .75); g.addColorStop(0, css(pale(sky[0], .12))); g.addColorStop(1, css(sky[1])); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // The wall behind the room.
    const [wx, wy] = px(-.22, 0), ww = (w + .44) * U, wh = wall * U;
    c.save(); c.shadowColor = 'rgba(4,2,20,.6)'; c.shadowBlur = U * .4 * R; c.beginPath(); box(wx, wy - wh, ww, wh + h * K * U + .16 * U, U * .14)(c); c.fillStyle = css(dark(set.far, .3)); c.fill(); c.restore();
    c.save(); c.beginPath(); box(wx, wy - wh, ww, wh + 2, U * .14)(c); c.clip(); c.fillStyle = css(set.far); c.fillRect(wx, wy - wh, ww, wh + 2);
    at(c, 0, 0, q => {
      for (let i = -1; i < w + 1; i++) { fill(q, box(i + .25, -wall, .5, wall, 0), css(pale(set.far, .12), .55)); for (let j = 0; j < 3; j++) fill(q, set.tile === 'stone' ? box(i + (j % 2) * .5, -.3 - j * .3, .46, .02, .01) : starAt(i + (j % 2 ? 0 : .5), -.34 - j * .36, .05, look % 2 ? 4 : 5), css(pale(set.far, .4), .45)); }
      const s = clamp((wall - .22) / 1.02, .3, 1), wide = 1.25, n = Math.max(1, Math.min(3, Math.floor((w - .4) / (wide * s + .9))));
      for (let i = 0; i < n; i++) { const x = w * (i + .5) / n; glowAt(q, x, -wall * .5 - .04, 1.1, 0x9fb0ff, .28); windowAt(q, x, -wall * .5 - .05, s, set.night, set, p); }
      fill(q, box(-.3, -.13, w + .6, .13, 0), css(p.t3)); fill(q, box(-.3, -.155, w + .6, .035, 0), css(dark(p.t3, .2)));
    }); c.restore();
    // The floor: one sheet with a thick front edge, and a tile for every square.
    at(c, 0, h, q => { fill(q, box(-.13, -.06, w + .26, .3, .08), 'rgba(4,2,20,.5)'); fill(q, box(-.12, -.1, w + .24, .28, .07), css(dark(set.wall[2], .45))); fill(q, box(-.12, -.1, w + .24, .2, .06), css(set.wall[2])); });
    at(c, 0, 0, q => { fill(q, box(-.12, 0, w + .24, h * K + .05, .05), css(dark(set.floor[0], .42))); });
    for (let i = 0; i < room.g.length; i++) {
      const x = i % w, y = i / w | 0, tint = mix(set.floor[1], set.far, .3), hex = (x + y) % 2 ? pale(tint, .13) : dark(mix(tint, set.floor[0], .5), .04);
      at(c, x, y, q => {
        const T = box(.025, .02, .95, K - .04, .06); fill(q, T, hex); q.save(); q.beginPath(); T(q); q.clip();
        glowAt(q, .3, .2, .8, 0xffffff, .13);      // one plain sheet a square: a pattern would look like a border (NOTES.md, The picture)
        q.restore(); line(q, T, css(pale(hex, .5), .4), .014);
      });
    }
    // Soft dark along the wall, and to the right of what stands.
    at(c, 0, 0, q => { const s = q.createLinearGradient(0, 0, 0, .55); s.addColorStop(0, 'rgba(6,2,24,.5)'); s.addColorStop(1, 'rgba(6,2,24,0)'); fill(q, box(-.12, 0, w + .24, .55, 0), s); });
    pool(c, of('*'), PIECE.glow, 1);
    for (const i of of('p')) at(c, cx(i), cy(i), q => plate(q, false));
    // Warm light in the middle of the room, as from a lamp over it.
    c.save(); c.beginPath(); box(ox - .1 * U, oy, (w + .2) * U, h * K * U, U * .05)(c); c.clip(); at(c, w / 2, h / 2, q => glowAt(q, 0, 0, Math.max(w, h) * .72, 0xffc98a, .3)); c.restore();
    for (const i of [room.door, room.sdoor]) at(c, cx(i), cy(i), q => glowAt(q, 0, 0, .62, i === room.door ? PIECE.kid : PIECE.ring, .5));
    // The paper frame lies over the edge of the scene.
    const edge = [wx - U * .06, wy - wh - U * .06, ww + U * .12, wh + (h * K + .22) * U + U * .06]; if (W - ww > U * .5 || H > edge[3] + U * .5) theatre(c, edge, [mix(sky[0], set.far, .45), mix(sky[0], set.far, .1), mix(sky[0], sky[1], .5), mix(sky[0], sky[1], .85)], U * .42, look * 2.3 + 1);
    c.restore();
  }
  // The light of one lamp lies on its squares as one sheet with round corners, so it never looks like single tiles.
  function pool(c, cells, hex, power) {
    if (!cells.length || power <= 0) return;
    const has = new Set(cells), w = room.w; c.save(); c.globalAlpha *= power;
    for (const i of cells) at(c, cx(i), cy(i), q => glowAt(q, 0, 0, 1.05, hex, .34));
    c.beginPath();
    for (const i of cells) { const x = i % w, y = i / w | 0, l = has.has(i - 1) && x > 0 ? 0 : .05, r = has.has(i + 1) && x < w - 1 ? 0 : .05, u = has.has(i - w) ? 0 : .045, d = has.has(i + w) ? 0 : .045; box(ox + (x + l) * U, oy + (y * K + u) * U, (1 - l - r) * U + .6, (K - u - d) * U + .6, l && r && u && d ? U * .16 : U * .04)(c); }
    c.fillStyle = css(mix(hex, 0xffe9a0, .35), .8); c.fill();
    for (const i of cells) at(c, cx(i), cy(i), q => { glowAt(q, 0, -.02, .5, 0xffffff, .62); q.save(); q.globalAlpha *= .5; for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + .2, l = k % 2 ? .3 : .38; fill(q, poly([Math.cos(a - .08) * .17, Math.sin(a - .08) * .15], [Math.cos(a) * l, Math.sin(a) * l * K], [Math.cos(a + .08) * .17, Math.sin(a + .08) * .15]), 0xffffff); } q.restore(); fill(q, oval(0, 0, .11, .1), css(0xffffff, .85)); line(q, box(-.47, -.4, .94, .8, .06), css(0xc98a1e, .5), .02); });
    c.restore();
  }

  // ---- what moves ----
  const place = (f, i, dy) => { f.from = f.to = [cx(i), cy(i) + dy]; [f.x, f.y] = f.to; f.t = 1; f.wait = 0; };
  const go = (f, i, dy, wait) => { f.from = [f.x, f.y]; f.to = [cx(i), cy(i) + dy]; f.t = f.from[0] === f.to[0] && f.from[1] === f.to[1] ? 1 : 0; f.wait = wait; };
  const FEET = .3 / K, SHE = .37 / K;      // where the two stand in a square: near its front, she a little nearer
  function react(name, dir = [0, 0]) { if (name === 'oops') { oops = still ? 0 : .7; return; } act = { name, t: 0, dir }; }
  function load(next, { look: n = 0, page: lies = -1 } = {}) {
    room = next; look = LOOKS[n] ? n : 0; page = lies; held = false; titles = false; state = null; marks = []; warns = []; bits = []; opened = spent = bump = oops = 0; act = { name: '', t: 0, dir: [0, 0] };
    solid = layout(room, look); place(kid, room.kid, FEET); place(she, room.shade, SHE); fit();
  }
  function show(st, snap, has = false) {
    const was = state, fresh = !!was && st !== was && !snap, l = st.last; state = st; held = has;
    if (still || snap || !was) act = { name: '', t: 0, dir: [0, 0] };
    if (!fresh || still) { place(kid, st.k, FEET); place(she, st.s, SHE); bits = []; } else { go(kid, st.k, FEET, 0); go(she, st.s, SHE, l?.kidMoved ? .09 : 0); }
    if (st.out !== 'won') opened = 0; if (st.out !== 'lost') spent = 0;
    if (still || snap) { opened = +(st.out === 'won'); spent = +(st.out === 'lost'); }
    if (!fresh || !l) return;
    const dir = l.act < 4 ? STEP[l.act] : [0, 0], hers = [(st.mir || was.mir) ? -dir[0] : dir[0], dir[1]];
    if (l.act < 4 && !l.kidMoved) { bump = still ? 0 : .3; bumpDir = dir; }
    if (l.pushed || l.verdict === 'refused') { react('refuse', hers); react('oops'); } else if (l.verdict === 'modified') react('refuse', hers); else if (l.action === 'wish') react('own');
    if (l.got >= 0) { react('joy'); if (!still) for (let n = 0; n < 16; n++) { const a = n / 16 * TAU + rnd(n) * .5, v = .9 + rnd(n + 9) * 1.1; bits.push({ x: cx(st.s), y: cy(st.s), vx: Math.cos(a) * v, vy: Math.sin(a) * v - .8, t: 0, hex: room.g[st.s] === 'v' ? PIECE.gem : PIECE.moth }); } }
    if (st.out === 'won') react('joy');
  }
  const run = (f, dt) => { if (f.wait > 0) { f.wait -= dt; return; } if (f.t < 1) f.t = Math.min(1, f.t + dt / f.ms); const k = ease(f.t); f.x = f.from[0] + (f.to[0] - f.from[0]) * k; f.y = f.from[1] + (f.to[1] - f.from[1]) * k; };

  // How she stands: her trust, then what she does just now.
  function pose() {
    const m = MOODS[state.bond], k = act.name && (still ? .6 : hump(act.t / LAST[act.name])), plans = room.wishes.filter((_, n) => !(state.done >> n & 1)), want = act.name === 'own' || state.pat < 2 ? plans.sort((a, b) => Math.hypot(cx(a) - she.x, cy(a) - she.y) - Math.hypot(cx(b) - she.x, cy(b) - she.y))[0] : undefined;
    const to = want === undefined ? [kid.x, kid.y] : [cx(want), cy(want)], d = Math.hypot(to[0] - she.x, to[1] - she.y) || 1, away = state.bond ? 1 : -1;
    const p = { arms: [...m.arms], look: [(to[0] - she.x) / d * away, (to[1] - she.y) / d * away], lid: m.lid, brow: m.brow, mouth: state.bond, cheeks: +(state.bond > 2), step: 0, x: 0, y: 0, sx: 1, sy: m.tall, lean: m.lean + (still ? 0 : Math.sin(time * 1.7) * .035 * m.sway) };
    if (!still && time % 3.7 < .13) p.lid = 1;
    if (act.name === 'refuse') { p.mouth = 0; p.brow = .5; p.lid = Math.max(p.lid, .2); p.x = -act.dir[0] * .12 * k + (still ? 0 : Math.sin(act.t * 34) * .05 * k); p.y = -act.dir[1] * .06 * k; p.lean -= act.dir[0] * .16 * k; p.arms = [-.55 * k + .2, -.55 * k + .2]; p.look = act.dir; }
    if (act.name === 'joy') { p.mouth = 3; p.cheeks = 1; p.lid = 0; p.y = still ? -.06 : -Math.abs(Math.sin(act.t * 9)) * .2 * k; p.arms = [2.5 * k + .3, 2.5 * k + .3]; p.sy *= 1 + .05 * k; }
    if (act.name === 'sulk') { p.mouth = 0; p.lid = .6; p.brow = .5; p.sy *= 1 - .16 * k; p.lean += .1 * k; p.look = [-p.look[0], .6]; }
    if (act.name === 'own') { p.lean += p.look[0] * .16 * k; p.arms[p.look[0] < 0 ? 0 : 1] = 1.5; }
    if (act.name === 'wave') p.arms[1] = 2.4 + (still ? 0 : Math.sin(act.t * 14) * .35);
    if (act.name === 'look') p.look = [act.dir[0] || 1, act.dir[1]];
    if (she.t < 1 && she.wait <= 0) { const dx = she.to[0] - she.from[0], dy = she.to[1] - she.from[1], q = hump(she.t); p.sx = 1 + Math.abs(dx) * .55 * q; p.sy *= 1 - (Math.abs(dx) * .42 - Math.abs(dy) * .2) * q; p.lean = dx * .25 * q; p.step = Math.sin(she.t * 12); p.look = [Math.sign(dx), Math.sign(dy)]; }
    if (spent) { p.sy *= 1 - .3 * spent; p.sx *= 1 + .12 * spent; p.lean = .2 * spent; p.lid = 1; p.mouth = 0; p.arms = [.05, .05]; p.y = 0; p.x = 0; }
    return p;
  }
  // Light that goes on and off changes only with a move, so it is painted once for each state of the lamps and the beam.
  function drawLights(c) {
    c.save(); c.scale(R, R);
    // Light that goes on and off, and the dot of a beam: white where it comes next, dark where it goes out.
    const st = state; parts.dots = {}; lights = of('*').map(i => ({ kind: 'light', i, on: true }));
    for (const [ch, hex] of [['a', PIECE.lamp], ['b', PIECE.lamp], ['1', PIECE.beam], ['2', PIECE.beam], ['3', PIECE.beam]]) {
      const cells = of(ch); if (!cells.length) continue; const on = lit(room, cells[0], st.lamps, st.t), beam = ch < 'a', soon = beam && lit(room, cells[0], st.lamps, st.t + 1);
      pool(c, cells, hex, on ? 1 : soon ? .2 : 0);
      for (const i of cells) {
        lights.push({ kind: 'light', i, on });
        if (!on) at(c, cx(i), cy(i), q => { q.setLineDash?.([.09, .07]); line(q, box(-.42, -.35, .84, .7, .1), css(hex, .5), .024); q.setLineDash?.([]); });
        if (!beam) at(c, cx(i) - .33, cy(i) - .02 / K, q => lamp(q, on, +(ch === 'b')));
        else if (on !== soon) { parts.dots[i] = on ? 'dark' : 'white'; at(c, cx(i) + .32, cy(i) - .25, q => { fill(q, oval(0, 0, .095), on ? 0xfff0c0 : 0x2a1650); fill(q, oval(0, 0, .07), on ? 0x2a1650 : 0xffffff); }); }
      }
    }
    c.restore();
  }
  function draw() {
    const c = ctx, seen = [], st = state, w = room.w, drawn = (kind, i, more = {}) => seen.push({ kind, i, ...more });
    if (stale) { base ??= paperCanvas(); if (base) { base.width = canvas.width; base.height = canvas.height; drawBase(base.getContext('2d')); } stale = false; glowKey = ''; }
    const reset = q => { q.setTransform(1, 0, 0, 1, 0, 0); q.globalAlpha = 1; }; reset(c);
    if (!st) { if (base) c.drawImage(base, 0, 0); else drawBase(c); parts.seen = seen; return; }
    const key = `${st.lamps} ${st.t % 3}`; if (base) glow ??= paperCanvas();
    if (!glow) { if (base) c.drawImage(base, 0, 0); else drawBase(c); drawLights(c); }
    else { if (key !== glowKey) { const q = glow.getContext('2d'); glow.width = canvas.width; glow.height = canvas.height; reset(q); q.drawImage(base, 0, 0); drawLights(q); glowKey = key; } c.drawImage(glow, 0, 0); }
    seen.push(...lights); c.save(); c.scale(R, R);
    for (const i of of('p')) if (st.gate) { at(c, cx(i), cy(i), q => plate(q, true)); } for (const i of of('p')) drawn('plate', i, { open: !!st.gate });
    for (const [ch, bit] of [['A', 1], ['B', 2]]) for (const i of of(ch)) { const on = !!(st.lamps & bit); drawn('button', i, { on }); at(c, cx(i), cy(i), q => button(q, on, bit === 2)); }
    for (const i of of('m')) { drawn('mirror', i); at(c, cx(i), cy(i), q => mirror(q, still ? 0 : time)); }
    // Signs on the floor: what Hint points at, and the square she will refuse.
    const beat = still ? .5 : .5 + .5 * Math.sin(time * 5);
    for (const i of marks) { drawn('mark', i); at(c, cx(i), cy(i), q => { fill(q, box(-.47, -.4, .94, .8, .1), css(MARK, .16 + .16 * beat)); line(q, box(-.45, -.38, .9, .76, .1), css(0x2a0630, .6), .09); line(q, box(-.45, -.38, .9, .76, .1), css(MARK), .055 + .02 * beat); }); }

    // The two of them, and the thread between their feet.
    const p = pose(), share = st.k === st.s && opened < .3 && kid.t >= 1 && she.t >= 1, b = bump > 0 ? hump(bump / .3) * .12 : 0, kx = kid.x + bumpDir[0] * b - (share ? .2 : 0), ky = kid.y + bumpDir[1] * b, sx = she.x + p.x + (share ? .22 : 0), sy = she.y, gone = opened;
    const apart = Math.hypot(kx - sx, ky - sy), tie = apart > .35 && opened < .4 && !spent;
    const [slack, wide, seenAs] = [[.34, .22, .12, .05][st.bond], [.05, .07, .09, .115][st.bond], [.5, .65, .8, .9][st.bond]];
    parts.tie = tie ? { slack, wide } : null;
    if (tie) { c.save(); c.lineCap = 'round'; const [ax, ay, bx, by] = [ox + kx * U, oy + ky * K * U, ox + sx * U, oy + sy * K * U], trace = q => { q.moveTo(ax, ay); q.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + slack * U, bx, by); }; line(c, trace, css(PIECE.rim, seenAs * .75), (wide + .035) * U); line(c, trace, css(PIECE.shade, seenAs), wide * U); c.restore(); }
    if (opened < .3) at(c, kx, ky, q => { fill(q, oval(0, -.02, .27, .15), css(0x05030f, .35)); line(q, oval(0, -.02, .29, .165), css(bump > 0 ? NO : 0xffffff, .95), .035); });
    const going = she.t < 1; parts.stay = !going && !st.out && (st.bond === 0 || act.name === 'refuse' || !!st.last && st.last.act !== 5 && st.s === st.last.from && (st.last.act === 4 || st.last.verdict === 'refused'));
    parts.room = room; parts.state = st; parts.opened = opened; parts.shade = p; parts.child = { x: kx, y: ky };

    // From the back row to the front.
    const list = [], put = (y, f, order = 0) => list.push([y + order * 1e-3, f]);
    for (const f of solid) { drawn('furniture', f.i, { name: f.name, w: f.w, d: f.d }); const x = f.i % w + f.w / 2, y = (f.i / w | 0) + .96; put(y - .3, () => at(c, x, y, q => furniture(q, f, palette(LOOKS[look]), K))); }
    for (const hers of [false, true]) { const i = hers ? room.sdoor : room.door, ready = (hers ? st.s : st.k) === i; drawn('door', i, { hers, ready, open: opened }); put(cy(i) - .1, () => at(c, cx(i), cy(i) + .4 / K, q => door(q, hers, ease(opened * 1.6), ready, still ? 0 : time))); }
    for (const i of of('g')) { drawn('gate', i, { open: !!st.gate }); put(cy(i) + .1, () => at(c, cx(i), cy(i) + .34 / K, q => gate(q, st.gate ? 1 : 0))); }
    room.wishes.forEach((i, n) => {
      if (st.done >> n & 1) return; const aside = st.k === i, kind = room.g[i] === 'v' ? 'stone' : 'moth', y = still ? 0 : Math.sin(time * 2.2 + n * 2) * .035; drawn(kind, i, { aside });
      put(cy(i) + (aside ? .5 : .05), () => at(c, cx(i) + (aside ? .3 : 0), cy(i) + (aside ? .1 : 0), q => { fill(q, oval(0, .24, .15, .06), css(0x05030f, .35)); glowAt(q, 0, -.03 + y, .55, kind === 'moth' ? PIECE.moth : PIECE.gem, .6); q.translate(0, -.05 + y); (kind === 'moth' ? moth(q, still ? .15 : .5 + .5 * Math.sin(time * 9 + n)) : stone(q)); }, aside ? .8 : 1));
    });
    if (page >= 0 && !held) { const aside = st.k === page; drawn('paper', page, { aside }); put(cy(page) + (aside ? .5 : 0), () => at(c, cx(page) + (aside ? .32 : 0), cy(page), q => { fill(q, oval(0, .27, .17, .05), css(0x05030f, .3)); glowAt(q, 0, 0, .45, PIECE.paper, .35); q.translate(0, still ? 0 : Math.sin(time * 1.6) * .02); paper(q); })); }
    // Leaving: each goes into the own door and gets small.
    const leave = clamp((gone - .35) / .62), size = 1 - leave * .75;
    if (gone < .97) {
      drawn('child', st.k); drawn('shade', st.s);
      put(ky, () => at(c, kx, ky - leave * .12, q => { const walking = kid.t < 1; q.globalAlpha = 1 - leave * .9; if (oops > 0) q.rotate(Math.sin(oops * 30) * .05); q.translate(0, -(walking ? hump(kid.t) * .07 : act.name === 'joy' && st.out === 'won' && !still ? Math.abs(Math.sin(act.t * 9)) * .12 : 0)); const dx = kid.to[0] - kid.from[0]; child(q, { step: walking ? Math.sin(kid.t * 9) : 0, look: walking ? [Math.sign(dx), Math.sign(kid.to[1] - kid.from[1])] : [Math.sign(Math.round(sx - kx)), Math.sign(Math.round(sy - ky))], arms: st.out === 'won' ? [2.3, 2.3] : oops > 0 ? [1.4, 1.4] : walking ? [.35 + Math.sin(kid.t * 9) * .4, .35 - Math.sin(kid.t * 9) * .4] : [.35, .35], sad: st.out === 'lost' || oops > 0 ? 1 : 0, happy: st.out === 'won' ? 1 : 0, blink: !still && (time + 1.3) % 4.1 < .12 }); }, size));
      put(sy + .02, () => at(c, sx, sy - leave * .12, q => { q.globalAlpha = 1 - leave * .9; fill(q, oval(0, 0, .27 * p.sx, .11), css(0x05030f, .5)); q.translate(0, p.y); q.transform(1, 0, -p.lean, 1, 0, 0); q.scale(p.sx, p.sy); shadow(q, p, hat); }, size));
    }
    list.sort((a, b2) => a[0] - b2[0]).forEach(([, f]) => f());
    // Over everything: what she will refuse, that she stays, and the sparks of a moth.
    for (const i of warns) { drawn('warn', i); at(c, cx(i), cy(i), q => { line(q, box(-.45, -.38, .9, .76, .1), css(NO), .05); sheet(q, oval(0, 0, .19 + .015 * beat), NO, .03); q.lineCap = 'round'; line(q, r => { r.moveTo(-.075, -.075); r.lineTo(.075, .075); r.moveTo(.075, -.075); r.lineTo(-.075, .075); }, 0xffffff, .05); }); }
    if (parts.stay) at(c, sx + .3, sy, q => { sheet(q, oval(0, -.06, .115), 0xffffff, .02); for (const s of [-1, 1]) fill(q, box(s * .035 - .018, -.115, .036, .11, .01), 0x3b1a6b); });
    for (const s of bits) at(c, s.x + s.vx * s.t, s.y - .3 + s.vy * s.t + s.t * s.t * 1.6, q => fill(q, starAt(0, 0, .09 * (1 - s.t / .9), 4, s.t * 6), css(s.hex, 1 - s.t)));
    c.restore(); parts.seen = seen;
  }

  // ---- the menu: a night lamp throws the child's shadow on the wall, and the shadow has ideas of its own ----
  function titleBase(c) {
    const set = LOOKS[0], p = palette(set), X = u => W / 2 + u * H, line0 = H * .74; c.save(); c.scale(R, R);
    fill(c, box(0, 0, W, H, 0), css(set.far)); for (let i = -14; i < 15; i++) { fill(c, box(X(i * .16 - .035), 0, H * .07, line0, 0), css(pale(set.far, .1), .6)); for (let j = 0; j < 4; j++) fill(c, starAt(X(i * .16 + .08), H * (.1 + j * .18 + (i & 1) * .09), H * .013), css(pale(set.far, .5), .4)); }
    const pool = [X(-.12), H * .44]; for (const [r, a] of [[.72, .18], [.56, .24], [.42, .34]]) { fill(c, oval(pool[0], pool[1], r * H, r * H * .86), css(0xffd98a, a)); line(c, oval(pool[0], pool[1], r * H, r * H * .86), css(0xfff0c0, .35), 1.5); }
    if (W > H * 1.15) { const s = H * .36, x = Math.max(s * .72, X(-.86)); glowAt(c, x, H * .3, s, 0x9fb0ff, .35); windowAt(c, x, H * .32, s, 'curtain', set, p); }
    c.fillStyle = css(p.t3); c.fillRect(0, line0 - H * .035, W, H * .035); c.fillStyle = css(dark(p.t3, .25)); c.fillRect(0, line0 - H * .042, W, H * .01);
    c.fillStyle = css(set.floor[0]); c.fillRect(0, line0, W, H - line0); for (let j = 0; j < 4; j++) { const y = line0 + (H - line0) * (j / 4) ** 1.2; c.fillStyle = css(dark(set.floor[0], .4), .6); c.fillRect(0, y, W, 1.6); c.fillStyle = css(pale(set.floor[1], .2), .25); c.fillRect(0, y + 1.6, W, 2); }
    const g = c.createLinearGradient(0, line0, 0, line0 + H * .12); g.addColorStop(0, 'rgba(8,3,28,.45)'); g.addColorStop(1, 'rgba(8,3,28,0)'); c.fillStyle = g; c.fillRect(0, line0, W, H * .12);
    sheet(c, oval(X(.02), H * .915, H * .6, H * .085), p.t1, H * .008); line(c, oval(X(.02), H * .915, H * .53, H * .068), css(p.t3, .8), H * .012); fill(c, oval(X(.02), H * .915, H * .44, H * .05), css(pale(p.t1, .35), .6));
    // The table with the lamp, and what else is in the room.
    const thing = (u, y, k, draw) => { c.save(); c.translate(X(u), y); c.scale(k, k); draw(c); c.restore(); };
    if (W > H * 1.3) { thing(.98, H * .9, H * .42, q => furniture(q, { name: 'toys', w: 1, d: 1, n: 1, bare: true }, p, K)); thing(-.96, H * .97, H * .44, q => furniture(q, { name: 'bed', w: 2, d: 1, n: 1, bare: true }, p, K)); }
    thing(.6, H * .92, H * .34, q => { furniture(q, { name: 'drawers', w: 1, d: 1, n: 1, bare: true }, { ...p, t3: 0xffe9c0 }, K); });
    thing(.6, H * .72, H * .3, q => { glowAt(q, 0, -.32, 1.25, 0xffe27a, .75); sheet(q, box(-.13, -.07, .26, .08, .03), 0x8a5524, .015); sheet(q, box(-.025, -.2, .05, .15, .01), 0x8a5524, 0); sheet(q, poly([-.14, -.52], [.14, -.52], [.26, -.18], [-.26, -.18]), 0xfff0c0, .02); fill(q, starAt(0, -.33, .07), 0xffb347); });
    const v = c.createRadialGradient(W / 2, H * .5, H * .45, W / 2, H * .5, Math.max(W, H) * .72); v.addColorStop(0, 'rgba(8,3,28,0)'); v.addColorStop(1, 'rgba(8,3,28,.62)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
    c.restore();
  }
  function drawTitle() {
    if (stale) { base ??= paperCanvas(); if (base) { base.width = canvas.width; base.height = canvas.height; titleBase(base.getContext('2d')); } stale = false; }
    const c = ctx, s = titleTime, turn = still ? 9 : s % 9, looks = turn > 7.4 && turn < 8.8, dance = looks || still ? 0 : 1, X = u => W / 2 + u * H; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; if (base) c.drawImage(base, 0, 0); else titleBase(c);
    c.save(); c.scale(R, R); parts.seen = [{ kind: 'title', looks, hat: titleHat }];
    const feet = [X(.2), H * .93], wallAt = [X(-.12), H * .76];
    // From the child's feet over the floor to the wall, where she stands up.
    fill(c, q => { q.moveTo(feet[0] - H * .06, feet[1]); q.quadraticCurveTo(X(.06), H * .84, wallAt[0] - H * .15, wallAt[1]); q.lineTo(wallAt[0] + H * .15, wallAt[1]); q.quadraticCurveTo(X(.16), H * .84, feet[0] + H * .07, feet[1]); q.closePath(); }, css(PIECE.shade, .82));
    const wave = Math.sin(s * 7) * .3, hop = Math.max(0, Math.sin(s * 2.4)) * .03 * dance, sway = Math.sin(s * 2.4 / 2) * .1 * dance; c.save(); c.translate(wallAt[0], wallAt[1] + H * .012 - hop * H); c.transform(1, 0, -sway, 1, 0, 0); c.scale(H * .72, H * .72); shadow(c, { arms: looks ? [.35, .35] : still ? [.5, 2.4] : [.6 + Math.sin(s * 2.4) * .5, 2.4 + wave], look: looks ? [.9, .5] : [.7, .6], lid: !still && s % 3.7 < .13 ? 1 : 0, mouth: looks ? 2 : 3, cheeks: looks ? 0 : 1, step: Math.sin(s * 2.4) * dance }, titleHat); c.restore();
    c.save(); c.translate(feet[0], feet[1]); fill(c, oval(0, 0, H * .1, H * .022), css(0x05030f, .45)); c.scale(H * .44, H * .44); child(c, { look: looks ? [-1, -.6] : [.6, 0], arms: [.3, looks ? .3 : .3], happy: .2, blink: !still && (s + 1.7) % 4.3 < .12 }); c.restore();
    c.save(); const a = still ? .6 : s * 1.3; c.translate(X(.6 + Math.cos(a) * .17), H * (.5 + Math.sin(a * 1.7) * .07)); c.scale(H * .22, H * .22); glowAt(c, 0, 0, .6, PIECE.moth, .5); c.rotate(Math.sin(a) * .3); moth(c, still ? .2 : .5 + .5 * Math.sin(s * 13)); c.restore();
    c.restore();
  }

  function frame(dt) {
    if (titles) { if (!still) titleTime += dt; drawTitle(); return; }
    if (!room) return;
    if (!still) { time += dt; run(kid, dt); run(she, dt); }
    if (act.name && !still) { act.t += dt; if (act.t > LAST[act.name]) act = { name: '', t: 0, dir: [0, 0] }; }
    oops = Math.max(0, oops - dt); bump = Math.max(0, bump - dt); bits = bits.filter(b => (b.t += dt) < .9);
    if (state?.out === 'won' && opened < 1 && kid.t >= 1 && she.t >= 1) opened = still ? 1 : Math.min(1, opened + dt / .95);
    if (state?.out === 'lost' && spent < 1) spent = still ? 1 : Math.min(1, spent + dt / .6);
    draw();
  }
  return {
    parts, load, show, react, frame, fit,
    mark(cells) { marks = [...cells]; }, warn(cells = []) { warns = [...cells]; },
    title({ hat: h = 'none' } = {}) { titles = true; titleHat = h; fit(); },
    place(host) { if (canvas.parentNode !== host) host.prepend(canvas); fit(); },
    spot: i => [ox + cx(i) * U, oy + (cy(i) + SHE) * U * K - U * .88],
    cellAt(x, y) { const a = Math.floor((x - ox) / U), b = Math.floor((y - oy) / U / K); return a < 0 || b < 0 || a >= room.w || b >= room.h ? -1 : b * room.w + a; },
    set still(v) { still = v; if (v && state) { place(kid, state.k, FEET); place(she, state.s, SHE); bits = []; } }, get still() { return still; },
    set hat(v) { hat = v; },
  };
}
