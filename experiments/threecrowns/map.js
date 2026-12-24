// A paper map of the same state as the three-dimensional table.
import { W, H, N, WELL, joined, near, saved } from './sim.js';
import { flags } from './words.js';

const ink = '#49382d';

export function tableMap(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  const geometry = () => {
    const w = canvas.clientWidth || 360, h = canvas.clientHeight || 420;
    const pad = Math.max(3, Math.min(w, h) * .018);
    return { w, h, x: pad, y: pad, cw: (w - 2 * pad) / W, ch: (h - 2 * pad) / H };
  };
  const centre = (g, c) => ({ x: g.x + (c % W + .5) * g.cw, y: g.y + (Math.floor(c / W) + .5) * g.ch });
  const screenOf = c => centre(geometry(), c);
  const cellAt = (clientX, clientY) => {
    const r = canvas.getBoundingClientRect(), g = geometry();
    if (!r.width || !r.height) return -1;
    const x = (clientX - r.left) * g.w / r.width - g.x, y = (clientY - r.top) * g.h / r.height - g.y;
    if (x < 0 || y < 0 || x >= g.cw * W || y >= g.ch * H) return -1;
    return Math.floor(y / g.ch) * W + Math.floor(x / g.cw);
  };
  function draw(s, { look = 'dusk', cloth = 'check', line = [], reach = null, friend = -1, pick = null, preview = null, show = null, ask = null, supper = null, last = 99, lamps = [0, 0], late = [0, 0], toast = false } = {}) {
    const g = geometry(), dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    if (canvas.width !== Math.floor(g.w * dpr) || canvas.height !== Math.floor(g.h * dpr)) { canvas.width = Math.floor(g.w * dpr); canvas.height = Math.floor(g.h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, g.w, g.h);
    const pos = c => centre(g, c), sx = g.cw, sy = g.ch, u = Math.min(sx, sy), table = new Set(s.table), live = joined(s);
    const fill = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
    const stroke = (color, width = 1) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); };
    const path = (points, color, width = 1, close = false, fillColor = null) => { ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); if (close) ctx.closePath(); if (fillColor) { ctx.fillStyle = fillColor; ctx.fill(); } if (color) stroke(color, width); };
    const circle = (x, y, r, color, edge = null, width = 1) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); if (edge) stroke(edge, width); };
    const text = (v, x, y, size, color = ink, weight = 'bold') => { ctx.fillStyle = color; ctx.font = `${weight} ${Math.max(14, size)}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(v), x, y); };
    const badge = (n, x, y, back, edge, color) => { circle(x, y, Math.max(8.5, u * .19), back, edge, 1); text(n, x, y + .5, u * .27, color); };
    const ring = (c, color, inset = .1, dash = []) => { const { x, y } = pos(c); ctx.save(); ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, u * .055); ctx.strokeRect(x - sx * (.5 - inset), y - sy * (.5 - inset), sx * (1 - 2 * inset), sy * (1 - 2 * inset)); ctx.restore(); };
    // An irregular printed field and legible, permanent ground costs.
    fill(look === 'noon' ? '#e8d9ae' : '#d9caa4', 0, 0, g.w, g.h);
    for (let c = 0; c < N; c++) {
      const { x, y } = pos(c), n = s.t[c], odd = ((c * 17 + Math.floor(c / W) * 7) % 5);
      const colors = n === 0 ? ['#e9ddbc', '#e2d3ad'] : n === 2 ? ['#b6d6d0', '#a9ccc7'] : n === 3 ? ['#bcb8a7', '#c9c3b1'] : ['#c9d2ad', '#d4d8b7'];
      fill(colors[odd % 2], x - sx / 2 + .5, y - sy / 2 + .5, sx - 1, sy - 1);
      if (look === 'dusk') fill('rgba(83,69,115,.13)', x - sx / 2 + .5, y - sy / 2 + .5, sx - 1, sy - 1);
      ctx.strokeStyle = 'rgba(83,72,48,.13)'; ctx.lineWidth = .7; ctx.strokeRect(x - sx / 2, y - sy / 2, sx, sy);
      if (n === 2) for (let k = -1; k <= 1; k++) path([[x - sx * .28, y + k * sy * .16], [x - sx * .06, y + k * sy * .16 - u * .04], [x + sx * .2, y + k * sy * .16]], 'rgba(65,125,131,.35)', 1);
      if (n === 3) path([[x - sx * .22, y + sy * .13], [x - sx * .08, y - sy * .16], [x + sx * .1, y - sy * .19], [x + sx * .26, y + sy * .13]], '#88877d', 1, true, '#a8a79a');
      if (n !== 1 && !table.has(c) && !s.gone.includes(c) && !s.hs.some(h => h.keep === c && !h.seat && !h.left)) { badge(n, x + sx * .32, y - sy * .22, '#fff5d8', '#806b49', ink); }
    }
    for (const c of s.gone) { const { x, y } = pos(c); ctx.beginPath(); ctx.ellipse(x, y, sx * .3, sy * .22, 0, 0, Math.PI * 2); ctx.fillStyle = '#66564a'; ctx.fill(); }
    if (reach) for (const c of reach) ring(c, '#e9a332', .08, [3, 2]);
    if (show) for (const c of show) ring(c, '#fff9d4', .16, [3, 2]);
    const board = (c, tentative = false, ghost = false) => { const { x, y } = pos(c), w = sx * .68, h = sy * .61;
      fill(tentative ? '#e8b15e' : ghost ? '#aed9d8' : '#9a6641', x - w / 2, y - h / 2, w, h);
      fill(tentative ? '#f9dda2' : ghost ? '#d5eeee' : cloth === 'stripe' ? '#f5e7cc' : '#f7edda', x - w * .45, y - h * .4, w * .9, h * .8);
      ctx.save(); ctx.beginPath(); ctx.rect(x - w * .45, y - h * .4, w * .9, h * .8); ctx.clip();
      ctx.strokeStyle = tentative ? '#bf8b4f' : '#c68275'; ctx.lineWidth = Math.max(.7, u * .025);
      if (tentative || ghost || cloth === 'stripe' || cloth === 'check') for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(x - w * .4, y + k * h * .16); ctx.lineTo(x + w * .4, y + k * h * .16); ctx.stroke(); }
      if (!tentative && !ghost && cloth === 'check') for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(x + k * w * .16, y - h * .4); ctx.lineTo(x + k * w * .16, y + h * .4); ctx.stroke(); }
      if (!tentative && !ghost && (cloth === 'stars' || cloth === 'flowers')) for (const dx of [-.24, 0, .24]) for (const dy of [-.2, .2]) { const px = x + dx * w, py = y + dy * h, r = Math.max(1, u * .035); if (cloth === 'stars') { path([[px-r,py], [px+r,py]], '#b17a61', .8); path([[px,py-r], [px,py+r]], '#b17a61', .8); } else { circle(px, py, r, '#c87579'); circle(px-r, py, r*.55, '#e9b2a4'); circle(px+r, py, r*.55, '#e9b2a4'); } }
      ctx.restore();
      if (!tentative && !ghost && live[c] < 0) { ctx.save(); ctx.globalAlpha = .35; fill('#777', x - w / 2, y - h / 2, w, h); ctx.restore(); }
    };
    // Connect adjacent tabletop cells before stamping the patterned centres.
    const join = (a, b, color) => { const p = pos(a), q = pos(b); ctx.strokeStyle = color; ctx.lineWidth = Math.min(sx, sy) * .36; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); };
    for (const c of s.table) for (const n of near[c]) if (n > c && table.has(n)) join(c, n, '#e9dbc0');
    for (const c of s.table) if (c !== WELL) board(c);
    for (let i = 0; i < line.length; i++) { const c = line[i]; if (i && near[c].includes(line[i - 1])) join(line[i - 1], c, '#f1cc8e'); else if (!i) for (const n of near[c]) if (table.has(n)) join(n, c, '#f1cc8e'); }
    for (const c of line) if (!table.has(c)) board(c, true);
    if (preview) { for (const c of preview.open || []) ring(c, '#efb52d', .16, [2, 2]); for (const c of preview.cells || []) board(c, false, true); if (preview.to >= 0) ring(preview.to, '#edac32', .12, [3, 2]); if (preview.curtain >= 0) ring(preview.curtain, '#edac32', .12, [3, 2]); }
    // Threads and ribbons run beneath people, so their endpoints remain visible.
    const thread = (a, b, color, wide, dashed = false, offset = 0) => { const p = pos(a), q = pos(b); ctx.save(); ctx.setLineDash(dashed ? [3, 3] : []); path([[p.x, p.y + offset], [(p.x + q.x) / 2, (p.y + q.y) / 2 + u * .14 + offset], [q.x, q.y + offset]], color, wide); ctx.restore(); };
    if (supper == null) s.hs.forEach((h, i) => { if (h.foe > i && !h.left && !s.hs[h.foe].left && !(h.seat && s.hs[h.foe].seat)) { thread(h.c, s.hs[h.foe].c, '#8b4944', Math.max(1, u * .04), true); if (h.feud) thread(h.c, s.hs[h.foe].c, '#8b4944', Math.max(1, u * .035), true, u * .09); } });
    const due = [];
    s.hs.forEach(h => { if (h.due && !h.left && s.hs[h.friend]) { thread(h.c, s.hs[h.friend].c, '#d55282', Math.max(2, u * .08)); const p = pos(s.hs[h.friend].c); due.push([Math.min(h.due, last), p.x + sx * .3, p.y - sy * .22]); } });
    // The well remains the centre even when the table grows over its cell.
    { const { x, y } = pos(WELL); circle(x, y, u * .27, '#f3e7c6', ink, 1.4); circle(x, y, u * .16, '#70a9aa', '#43767a', 1); path([[x - u * .1, y], [x + u * .04, y - u * .03]], '#d4efdf', 1); }
    for (const c of s.curt) { const { x, y } = pos(c); path([[x - sx * .3, y], [x + sx * .3, y]], '#704b6a', Math.max(3, u * .14)); path([[x - sx * .3, y - u * .1], [x - sx * .3, y + u * .1]], '#5d4058', 1.5); path([[x + sx * .3, y - u * .1], [x + sx * .3, y + u * .1]], '#5d4058', 1.5); }
    const ovens = [], person = (h, hall, i) => {
      if (h.left) return;
      const { x, y } = pos(h.c), color = flags[h.p], off = h.seat && live[h.c] < 0;
      ctx.save(); if (off) ctx.globalAlpha = .52;
      if (h.seat) {
        circle(x, y, u * .22, '#fff4d9', ink, 1); circle(x, y - u * .045, u * .095, color, ink, .7);
        path([[x - u * .12, y + u * .12], [x, y + u * .015], [x + u * .12, y + u * .12]], ink, 1.4);
      } else {
        const hw = Math.min(sx * .27, u * (hall ? .44 : .38)), hh = u * (hall ? .38 : .34);
        fill('#f7e9c8', x - hw, y - hh * .1, hw * 2, hh * 1.12);
        const roof = h.p === 0 ? [[x - hw * 1.15, y - hh * .1], [x, y - hh * 1.05], [x + hw * 1.15, y - hh * .1]] : h.p === 1 ? [[x - hw * 1.15, y - hh * .1], [x - hw * .65, y - hh * .8], [x + hw * .65, y - hh * .8], [x + hw * 1.15, y - hh * .1]] : [[x - hw * 1.15, y - hh * .1], [x - hw * .65, y - hh * .6], [x, y - hh * 1.15], [x + hw * .65, y - hh * .6], [x + hw * 1.15, y - hh * .1]];
        path(roof, ink, 1.1, true, color);
        ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.strokeRect(x - hw, y - hh * .1, hw * 2, hh * 1.12);
        fill('#7d604e', x - u * .045, y + hh * .35, u * .09, hh * .67);
        // Chair and roof are distinct marks even without colour.
        if (h.want === 'chair') { const k = Math.max(4.5, u * .13), a = x - hw - k * .9, b = y + hh * .5; for (const [c, w] of [['#fff9e8', 4.5], ['#8a3b22', 2]]) { path([[a - k * .5, b - k * 1.2], [a - k * .5, b + k]], c, w); path([[a - k * .5, b], [a + k * .6, b], [a + k * .6, b + k]], c, w); } } // a chair stands beside the house
        else { const k = Math.max(3.4, u * .11), b = y - hh * .42; path([[x - k * 1.3, b], [x - k * .3, b - k], [x + k * 1.2, b - k * .4], [x + k * .8, b + k * .9], [x - k * .5, b + k * .7]], '#fff4d5', 1.2, true, '#241519'); } // a dark hole in the roof
        if (!hall && h.busy > s.turn && !saved(s, i)) { ovens.push([h.busy, x - sx * .32, y - sy * .2]); }
      }
      // The flag keeps the colour visible after the guest sits.
      path([[x + u * .25, y + u * .12], [x + u * .25, y - u * .34]], ink, 1);
      path([[x + u * .25, y - u * .34], [x + u * .44, y - u * .28], [x + u * .25, y - u * .19]], ink, .6, true, color);
      if (hall) { path([[x - u * .15, y - u * .32], [x - u * .12, y - u * .46], [x - u * .04, y - u * .38], [x, y - u * .48], [x + u * .05, y - u * .38], [x + u * .13, y - u * .46], [x + u * .15, y - u * .32]], '#88601d', 1, true, '#f6cd5e'); }
      if (off) text('?', x, y + u * .32, u * .23, ink);
      ctx.restore();
    };
    s.hs.forEach((h, i) => { if (h.keep >= 0 && !h.seat && !h.left) { const { x, y } = pos(h.keep); circle(x, y, Math.max(9, u * .26), '#f7e5b7', ink, 1); text(['H', 'B', '✿'][h.p], x, y + .5, u * .3, ink); } });
    s.hs.forEach((h, i) => person(h, false, i)); s.halls.forEach((h, i) => person(h, true, i));
    for (const [n, x, y] of ovens) badge(n, x, y, '#ffcf85', '#a3561d', '#78370d');
    for (const [n, x, y] of due) badge(n, x, y, '#f7d2dc', '#b7486e', '#8e3053');
    if (friend >= 0 && s.hs[friend]) ring(s.hs[friend].c, '#d55282', .05);
    if (pick) { const h = (pick.kind === 'hall' ? s.halls : s.hs)[pick.i]; if (h) ring(h.c, '#fff9df', .06); }
    if (ask?.w) { const h = (ask.w.kind === 'hall' ? s.halls : s.hs)[ask.w.i]; if (h) ring(ask.w.kind === 'keep' ? h.keep : h.c, '#e48d3e', .04); }
    if (s.L.rain >= s.turn && !s.out) for (const c of [...s.table, ...line, ...(preview?.cells || [])]) if (s.t[c] === 2 && !near[c].some(n => s.hs.some(h => h.c === n && h.seat))) { const { x, y } = pos(c); text('☂', x - sx * .34, y - sy * .32, u * .28, '#326b83'); }
    if (toast) for (const h of [...s.hs, ...s.halls]) if (h.seat && live[h.c] >= 0) ring(h.c, '#efb52d', .02);
    // A string of lamps round the sheet: each crown lights its share. The sheet darkens over the last turns.
    const dark = late[1]; if (dark > 0) { const v = ctx.createRadialGradient(g.w / 2, g.h / 2, Math.min(g.w, g.h) * .3, g.w / 2, g.h / 2, Math.max(g.w, g.h) * .72); v.addColorStop(0, 'rgba(24,20,60,0)'); v.addColorStop(1, `rgba(24,20,60,${(supper == null ? .62 : .3) * dark})`); ctx.fillStyle = v; ctx.fillRect(0, 0, g.w, g.h); }
    const across = 10, down = 8, bulbs = []; for (let i = 0; i <= across; i++) bulbs.push([i / across, 0]); for (let i = 1; i <= down; i++) bulbs.push([1, i / down]); for (let i = across - 1; i >= 0; i--) bulbs.push([i / across, 1]); for (let i = down - 1; i > 0; i--) bulbs.push([0, i / down]);
    if (s.L.goal && (lamps[1] > 0 || dark > 0 || supper != null)) { const r = 2.6, on = Math.round(bulbs.length * lamps[1]); ctx.strokeStyle = '#4a3a30'; ctx.lineWidth = 1; ctx.strokeRect(r + 1, r + 1, g.w - 2 * r - 2, g.h - 2 * r - 2);
      bulbs.forEach(([a, b], i) => { const x = r + 1 + a * (g.w - 2 * r - 2), y = r + 1 + b * (g.h - 2 * r - 2); if (i < on) circle(x, y, r * 2.4, 'rgba(255,205,90,.4)'); circle(x, y, r, i < on ? ['#ffd457', '#ff9cba', '#8fdcff', '#bdec84'][i % 4] : '#6b5d57', '#4a3a30', .8); }); }
  }
  return { draw, screenOf, cellAt };
}
