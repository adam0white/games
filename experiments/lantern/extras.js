// Lantern's extras (round eighteen-B). Owner, 2026-12-04: "Fill the rest of the nights with other things to unlock ... skip boring ideas"
// and "Beating the last night should unlock truly game breaking stuff; ... knobs for knobs and menus and graphics and even useless ones or
// without a gameplay effect". Two lists of page knobs, each a setting (kit/settings.js, lantern:set:look_<id>), so a change is a
// 'setting' event and the lab can count who changed what:
//   LOOKS   looks, sounds and toys that open at dawns 10 to 49 (unlocks.js cosmetic rows). None of them reads or writes the river.
//   BEYOND  the page knobs that open when night 50 is beaten (unlocks.js beyond rows): More nights, the knobs for knobs, the graphics and
//           menu knobs, and the useless ones. Only More nights and the knobs for knobs change a run, and they do it through
//           mods/index.js (setMeta) and the page's night arrows; the rest change what is drawn and heard.
// Each entry: def (the step that changes nothing), steps (in the stepper's order). This file draws; it never imports sim.js.

export const LOOKS = {
  trail: { def: 'off', steps: ['off', 'sparks', 'ribbon', 'paint'] },
  palette: { def: 'x1', steps: ['x1', 'dusk', 'moss', 'neon', 'ink'] },
  chime: { def: 'x1', steps: ['x1', 'bell', 'pluck'] },
  shape: { def: 'x1', steps: ['x1', 'star', 'moon', 'pumpkin', 'cube'] },
  duck: { def: 'off', steps: ['off', 'on'] },
  flies: { def: 'off', steps: ['off', 'on'] },
  echo: { def: 'off', steps: ['off', 'on'] },
  ember: { def: 'x1', steps: ['x1', 'star', 'heart', 'moth'] },
  tint: { def: 'x1', steps: ['x1', 'dawn', 'sea'] },
  voice: { def: 'off', steps: ['off', 'on'] },
  confetti: { def: 'off', steps: ['off', 'on'] },
  whale: { def: 'off', steps: ['off', 'on'] },
};
// kind: 'run' changes a run (priced through mods/index.js), 'look' only what is drawn, 'menu' the menus, 'none' nothing at all (the
// useless knobs, played straight: each says what it does, and its reward is ×1).
// Round nineteen: Knob stretch goes under ×1 (owner: "Make it go the other way, too"), squeezing every knob towards its default. Reward
// ceiling and floor moved with the wider totals (mods/index.js FLOOR, CAP): their old steps keep their meaning (a ceiling of 5, a floor
// of 0.2 to 0.01 that holds the total there), and the new defaults sit among them, with a lower ceiling or a floor under the debt's.
export const BEYOND = {
  more: { kind: 'run', def: 'off', steps: ['off', '1', '2', '5', '10', '25'] },
  stretch: { kind: 'run', def: 'x1', steps: ['x0.25', 'x0.5', 'x0.75', 'x1', 'x1.5', 'x2', 'x3'] },
  fine: { kind: 'run', def: 'off', steps: ['off', 'on'] },
  cap: { kind: 'run', def: '25', steps: ['5', '10', '25', '100', '1000'] },
  floor: { kind: 'run', def: '-0.1', steps: ['0.2', '0.1', '0.05', '0.01', '-0.1', '-0.25', '-0.5', '-1'] },
  random: { kind: 'run', def: 'off', steps: ['off', 'on'] },
  // Round twenty-one: how far Random every night goes (mods/index.js rollPick). Mild rolls about a third of the knobs, each within the inner
  // half of its steps; Wild every knob at any open step (round eighteen-B's roll); Unhinged every knob away from its default, Bare night too.
  wild: { kind: 'run', def: 'wild', steps: ['mild', 'wild', 'unhinged'] },
  colour: { kind: 'look', def: 'x1', steps: ['x1', 'invert', 'hue90', 'hue180', 'hue270'] },
  wire: { kind: 'look', def: 'off', steps: ['off', 'on'] },
  pixel: { kind: 'look', def: 'x1', steps: ['x1', 'x4', 'x8', 'x16'] },
  flip: { kind: 'look', def: 'x1', steps: ['x1', 'mirror', 'upside', 'turned'] },
  giant: { kind: 'look', def: 'x1', steps: ['x0.4', 'x0.7', 'x1', 'x2', 'x4'] },
  tiles: { kind: 'menu', def: 'x1', steps: ['x0.7', 'x1', 'x1.3'] },
  menuflip: { kind: 'menu', def: 'off', steps: ['off', 'on'] },
  font: { kind: 'menu', def: 'x1', steps: ['x1', 'serif', 'mono', 'hand'] },
  boatname: { kind: 'none', def: 'none', steps: ['none', 'wren', 'otter', 'moth', 'ferry'] },
  stars: { kind: 'none', def: '0', steps: ['0', '7', '42', '300', '2000'] },
  polite: { kind: 'none', def: 'x1', steps: ['curt', 'x1', 'kind', 'grand'] },
  title: { kind: 'none', def: 'x1', steps: ['x1', 'glow', 'lower', 'backwards'] },
};
// Round twenty (owner: "Add themes or something that are somehow knobs, too"): the Theme knob. Each step dresses the river and the menus
// as a whole from the looks above (palette, trail, chime, shapes, toys) and two of the beyond knobs (Big pixels, Font), plus the menus'
// accent and backdrop (index.html body[data-theme]). Free: ×1 on every step. It opens step by step at dawns (unlocks.js theme rows), each
// at or after the dawn of every look it uses. A theme never writes a look's setting: themed() reads the player's own step first, so a look
// set by hand wins over the theme, and the theme fills only the looks left at their default.
export const THEMES = { theme: { def: 'plain', steps: ['plain', 'hearth', 'grove', 'neon', 'ink', 'deep', 'arcade'] } };
export const THEME = {
  plain: { looks: {}, accent: null, veil: null },
  hearth: { looks: { palette: 'dusk', trail: 'sparks', chime: 'bell' }, accent: '#ffb08a', veil: '#2a120ce0', swatch: ['#ff9a5a', '#4a1a0c'] },
  grove: { looks: { palette: 'moss', trail: 'ribbon', chime: 'pluck', duck: 'on' }, accent: '#c4e89a', veil: '#0b1a10e0', swatch: ['#9fd86a', '#10301a'] },
  neon: { looks: { palette: 'neon', trail: 'ribbon', chime: 'pluck', shape: 'star', ember: 'star' }, accent: '#ff8af0', veil: '#140a28e0', swatch: ['#ff5ae6', '#2a0a50'] },
  ink: { looks: { palette: 'ink', trail: 'paint', chime: 'bell', shape: 'moon' }, accent: '#ece6d8', veil: '#111111e8', swatch: ['#f0ece2', '#1a1a1a'] },
  deep: { looks: { tint: 'sea', whale: 'on', flies: 'on', chime: 'bell', ember: 'heart' }, accent: '#8adcff', veil: null, swatch: ['#5ac8ff', '#04262c'] },
  arcade: { looks: { palette: 'neon', pixel: 'x4', font: 'mono', trail: 'sparks', shape: 'cube', confetti: 'on' }, accent: '#8aff7a', veil: '#020c04e8', swatch: ['#6aff5a', '#062a08'] },
};
export const ALL = { ...LOOKS, ...BEYOND, ...THEMES };
// The step a look plays at: the player's own when it is off its default, else the theme's, else the default.
export const themed = (id, own, theme) => (own !== ALL[id]?.def ? own : THEME[theme]?.looks[id] ?? own);
// Round nineteen (a code review: after a rebirth, More nights reached night 51 and past from night 1): the highest night the menu's
// arrows reach. Past LAST only while this life has opened night LAST (opened: lantern-night); beyond is lantern-beyond, the highest night
// past LAST opened, kept across a rebirth; more: More nights is on. bootNight: the night the menu starts on.
export const LAST = 50;
export const topNight = (opened, beyond, more) => (more && opened >= LAST ? Math.max(LAST + 1, beyond) : opened);
export const bootNight = (stage, opened, beyond, more) => (more && opened >= LAST && beyond > LAST ? beyond : stage);
// Round nineteen (a code review: each night past 50 wrote its own lantern-best-<n>, without end): the bests of nights past LAST live in
// one key, lantern-best-beyond, JSON [[night, percent], ...], the BEST_KEEP highest nights. Nights 1 to LAST keep lantern-best-<n>. A best a
// save wrote before this round under lantern-best-<n> (old) is still read, and never removed.
export const BEST_KEEP = 20;
const pct = v => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(100, Math.floor(Number(v)))) : 0);
export function bestList(raw) {
  if (!Array.isArray(raw)) return [];
  const m = new Map();
  for (const e of raw) if (Array.isArray(e) && Number.isSafeInteger(e[0]) && e[0] > LAST) m.set(e[0], Math.max(m.get(e[0]) ?? 0, pct(e[1])));
  return [...m].sort((a, b) => b[0] - a[0]).slice(0, BEST_KEEP);
}
export const bestGet = (raw, night, old = 0) => Math.max(pct(old), bestList(raw).find(e => e[0] === night)?.[1] ?? 0);
export function bestPut(raw, night, v) {
  const list = bestList(raw), at = list.findIndex(e => e[0] === night);
  if (at >= 0) list[at] = [night, Math.max(list[at][1], pct(v))]; else list.push([night, pct(v)]);
  return bestList(list);
}
// The knobs the reset control puts back: every one that can make the game hard to read or to steer.
export const WEIRD = ['colour', 'wire', 'pixel', 'flip', 'giant', 'tiles', 'menuflip', 'font', 'title', 'palette'];
// Round twenty-one (owner: "make knob-knobs make that page slightly unstable"): the knobs for knobs, and how far they are pushed. Each
// counts its distance from its default over the furthest it can go on that side (a switch on counts 1); the sum gives a level, 0 at all
// defaults, 1 up to one whole knob, 2 up to two and a half, 3 past that. index.html sets it on the sheet (data-unstable).
export const KNOB_KNOBS = ['more', 'stretch', 'fine', 'cap', 'floor', 'random'];
export function unstable(get) {
  let sum = 0;
  for (const id of KNOB_KNOBS) {
    const k = BEYOND[id], i = k.steps.indexOf(get(id)), d = k.steps.indexOf(k.def);
    if (i < 0 || i === d) continue;
    sum += Math.abs(i - d) / (i > d ? k.steps.length - 1 - d : d);
  }
  return sum <= 0 ? 0 : sum <= 1 ? 1 : sum <= 2.5 ? 2 : 3;
}
export const num = code => Number(String(code).replace(/^x/, ''));

// The river's CSS filter: a palette look, then the colour knob. A CSS filter runs on the compositor; perf.mjs reports the frame time.
const PALETTE = { dusk: 'sepia(.35) hue-rotate(-25deg) saturate(1.4)', moss: 'hue-rotate(70deg) saturate(1.2)', neon: 'saturate(2.6) contrast(1.25) brightness(1.1)', ink: 'grayscale(1) contrast(1.5)' };
const COLOUR = { invert: 'invert(1) hue-rotate(180deg)', hue90: 'hue-rotate(90deg)', hue180: 'hue-rotate(180deg)', hue270: 'hue-rotate(270deg)' };
export const filterOf = (palette, colour) => [PALETTE[palette], COLOUR[colour]].filter(Boolean).join(' ') || '';
// The river's CSS transform: mirrored (left and right swap), upside down, or turned (both). flipX says whether steering must swap too.
export const transformOf = flip => ({ mirror: 'scaleX(-1)', upside: 'scaleY(-1)', turned: 'rotate(180deg)' })[flip] ?? '';
export const flipX = flip => flip === 'mirror' || flip === 'turned';

// Wireframe: the 2D river drawn as outlines. fill() strokes its path in the fill's colour, fillRect() strokes its rectangle; text is left
// as it is. A rectangle as wide as the canvas is filled as before: the banks, the dark around the light, fog and the dawn are such
// rectangles, so the wireframe never shows more of the river than the light does. wire(g, on) swaps the methods in and out, once a frame.
const OWN = new WeakMap();
export function wire(g, on, dpr = 1) {
  if (!OWN.has(g)) OWN.set(g, { fill: g.fill, fillRect: g.fillRect });
  const own = OWN.get(g);
  if (!on) { if (g.fill !== own.fill) { g.fill = own.fill; g.fillRect = own.fillRect; } return; }
  g.fill = function (...a) { const was = this.strokeStyle, w = this.lineWidth; this.strokeStyle = this.fillStyle; this.lineWidth = Math.max(1, dpr); this.stroke(...a.filter(v => typeof v !== 'string')); this.strokeStyle = was; this.lineWidth = w; };
  g.fillRect = function (x, y, w, h) { if (w > this.canvas.width * 0.9) return own.fillRect.call(this, x, y, w, h); const was = this.strokeStyle, lw = this.lineWidth; this.strokeStyle = this.fillStyle; this.lineWidth = Math.max(1, dpr); this.strokeRect(x, y, w, h); this.strokeStyle = was; this.lineWidth = lw; };
}

// A fixed hash, 0 to 1 (the same stars and flies on every frame).
const hash = v => { const f = Math.sin(v) * 43758.5453; return f - Math.floor(f); };

// The page's state for the toys: the trail's points, the duck, confetti.
export function toys() { return { trail: [], paint: [], duck: null, confetti: [], lastY: -1 }; }
export function resetToys(T) { T.trail.length = 0; T.paint.length = 0; T.duck = null; T.confetti.length = 0; T.lastY = -1; }

// Under the boat: whale (under the water), stars and flies on the banks, the trail. v: { look: id -> step }, c: the frame's numbers
// { g, W, H, unit, dpr, sx, sy, y (the boat's river y), x, now (ms), centre(y), half(y), top, bot (river y on screen), playing }.
export function under(T, v, c) {
  const { g, unit, dpr, sx, sy, now } = c;
  if (v.whale === 'on') {
    // a whale passes every 46 units of river, for about 9 of them
    const lap = 46, k = ((c.y % lap) + lap) % lap;
    if (k < 9) {
      const wy = c.y + 2.5 - k * 0.15, side = hash(Math.floor(c.y / lap)) < 0.5 ? -1 : 1, wx = c.centre(wy) + side * (0.5 - k / 9) * c.half(wy) * 1.6;
      g.save(); g.globalAlpha = 0.22 * Math.sin(Math.PI * k / 9); g.fillStyle = '#020608'; g.translate(sx(wx), sy(wy)); g.rotate(side * 0.25);
      g.beginPath(); g.ellipse(0, 0, 0.09 * unit, 0.26 * unit, 0, 0, 7); g.fill();
      g.beginPath(); g.moveTo(0, 0.24 * unit); g.lineTo(-0.07 * unit, 0.34 * unit); g.lineTo(0.07 * unit, 0.34 * unit); g.closePath(); g.fill(); g.restore();
    }
  }
  const stars = Number(v.stars) || 0;
  if (stars > 0) { // stars on the banks, spread over the river in view; four twinkle phases, one path each (2000 stars cost four fills)
    g.fillStyle = '#e8ecff';
    const span = (c.top - c.bot), each = span / Math.max(1, stars);
    for (let p = 0; p < 4; p++) {
      g.globalAlpha = 0.35 + 0.6 * (0.5 + 0.5 * Math.sin(now / 400 + p * 1.6)); g.beginPath();
      for (let i = p; i < stars; i += 4) {
        const y = c.bot + ((i + 0.5) * each), side = hash(i * 7.1) < 0.5 ? -1 : 1, off = 0.03 + hash(i * 3.3) * 0.5, x = c.centre(y) + side * (c.half(y) + off), r = (0.8 + 1.2 * hash(i * 1.7)) * dpr;
        g.rect(sx(x) - r / 2, sy(y) - r / 2, r, r);
      }
      g.fill();
    }
    g.globalAlpha = 1;
  }
  if (v.flies === 'on') {
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const y0 = Math.floor(c.bot) + (i * 0.41) % (c.top - c.bot + 1), side = i % 2 ? 1 : -1, t = now / 1000 + i * 1.7;
      const y = y0 + 0.05 * Math.sin(t * 0.7), x = c.centre(y) + side * (c.half(y) + 0.06 + 0.08 * (0.5 + 0.5 * Math.sin(t * 0.9 + i)));
      const a = Math.max(0, Math.sin(t * 1.3 + i * 2)) ** 2, r = 0.02 * unit;
      const f = g.createRadialGradient(sx(x), sy(y), 0, sx(x), sy(y), r); f.addColorStop(0, `rgba(220,255,140,${0.9 * a})`); f.addColorStop(1, 'rgba(160,255,80,0)');
      g.fillStyle = f; g.fillRect(sx(x) - r, sy(y) - r, 2 * r, 2 * r);
    }
    g.restore();
  }
  if (v.trail !== 'off' && v.trail) {
    if (c.playing && Math.abs(c.y - T.lastY) > 0.01) { T.trail.push([c.x, c.y, now]); T.lastY = c.y; if (v.trail === 'paint' && (T.paint.length === 0 || c.y - T.paint.at(-1)[1] > 0.04)) { T.paint.push([c.x, c.y]); if (T.paint.length > 3000) T.paint.shift(); } }
    while (T.trail.length && (now - T.trail[0][2] > 1400 || T.trail.length > 120)) T.trail.shift();
    if (v.trail === 'paint' && T.paint.length > 1) { // the river keeps your wake as paint, the whole night
      g.lineCap = 'round'; g.lineWidth = 0.03 * unit;
      for (let i = 1; i < T.paint.length; i++) { const [x0, y0] = T.paint[i - 1], [x1, y1] = T.paint[i]; if (y1 < c.bot - 1 || y0 > c.top + 1) continue; g.strokeStyle = `hsla(${(y1 * 40) % 360},85%,60%,.55)`; g.beginPath(); g.moveTo(sx(x0), sy(y0)); g.lineTo(sx(x1), sy(y1)); g.stroke(); }
      g.lineCap = 'butt';
    } else if (v.trail === 'ribbon' && T.trail.length > 1) {
      g.lineCap = 'round';
      for (let i = 1; i < T.trail.length; i++) { const [x0, y0] = T.trail[i - 1], [x1, y1, t1] = T.trail[i], a = Math.max(0, 1 - (now - t1) / 1400); g.strokeStyle = `rgba(140,200,255,${0.6 * a})`; g.lineWidth = (2 + 10 * a) * dpr; g.beginPath(); g.moveTo(sx(x0), sy(y0)); g.lineTo(sx(x1), sy(y1)); g.stroke(); }
      g.lineCap = 'butt';
    } else if (v.trail === 'sparks') {
      for (const [x, y, t] of T.trail) { const a = Math.max(0, 1 - (now - t) / 1400), j = hash(t) - 0.5; g.fillStyle = `rgba(255,${170 + 60 * a | 0},90,${a})`; const r = (1.5 + 3 * a) * dpr; g.fillRect(sx(x + j * 0.03) - r / 2, sy(y) - r / 2, r, r); }
    }
  }
  if (v.duck === 'on') { // a rubber duck on a string, a little behind the boat
    const want = [c.x - 0.03, c.y - 0.09];
    T.duck ??= want.slice();
    T.duck[0] += (want[0] - T.duck[0]) * 0.08; T.duck[1] += (want[1] - T.duck[1]) * 0.2;
    const dx = sx(T.duck[0]), dy = sy(T.duck[1]) + Math.sin(now / 260) * 1.5 * dpr, u = 0.014 * unit;
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = dpr; g.beginPath(); g.moveTo(sx(c.x), sy(c.y)); g.lineTo(dx, dy); g.stroke();
    g.fillStyle = '#ffd23a'; g.beginPath(); g.ellipse(dx, dy, u * 1.3, u, 0, 0, 7); g.fill(); g.beginPath(); g.arc(dx + u * 0.7, dy - u * 0.8, u * 0.6, 0, 7); g.fill();
    g.fillStyle = '#ff8a1e'; g.beginPath(); g.moveTo(dx + u * 1.2, dy - u * 0.8); g.lineTo(dx + u * 1.8, dy - u * 0.65); g.lineTo(dx + u * 1.2, dy - u * 0.5); g.fill();
    g.fillStyle = '#111'; g.fillRect(dx + u * 0.8, dy - u * 1.05, u * 0.25, u * 0.25);
  }
}

// An ember's shape, drawn over its glow.
export function emberMark(g, look, x, y, r) {
  if (look === 'x1' || !look) return;
  g.save(); g.fillStyle = 'rgba(255,240,200,.95)'; g.strokeStyle = 'rgba(255,200,120,.9)'; g.lineWidth = Math.max(1, r * 0.12);
  g.beginPath();
  if (look === 'star') for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.25 : r * 0.6; g.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); }
  else if (look === 'heart') { const q = r * 0.4; g.moveTo(x, y + q); g.bezierCurveTo(x - q * 1.6, y - q * 0.2, x - q * 0.6, y - q * 1.4, x, y - q * 0.5); g.bezierCurveTo(x + q * 0.6, y - q * 1.4, x + q * 1.6, y - q * 0.2, x, y + q); }
  else if (look === 'moth') { const q = r * 0.45, f = Math.sin(performance.now() / 90) * 0.4 + 0.8; g.ellipse(x - q * 0.6 * f, y, q * 0.6 * f, q * 0.4, 0.4, 0, 7); g.ellipse(x + q * 0.6 * f, y, q * 0.6 * f, q * 0.4, -0.4, 0, 7); }
  g.closePath(); g.fill(); g.restore();
}

// Over the boat: the lantern's shape, the boat's name, confetti.
export function over(T, v, c) {
  const { g, unit, dpr, now, bx, by } = c;
  if (v.shape && v.shape !== 'x1') {
    const q = 0.03 * unit * c.size, w = 0.6 + 0.4 * Math.sin(now / 300);
    g.save(); g.translate(bx, by); g.strokeStyle = `rgba(255,220,150,${0.6 + 0.3 * w})`; g.fillStyle = 'rgba(255,170,60,.25)'; g.lineWidth = 2 * dpr; g.beginPath();
    if (v.shape === 'star') for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5 + now / 2000, r = i % 2 ? q * 0.45 : q; g.lineTo(r * Math.cos(a), r * Math.sin(a)); }
    else if (v.shape === 'moon') { g.arc(0, 0, q, 0.6, Math.PI * 2 - 0.6); g.arc(q * 0.45, 0, q * 0.75, Math.PI * 2 - 0.9, 0.9, true); }
    else if (v.shape === 'pumpkin') { g.fillStyle = 'rgba(255,130,30,.55)'; g.ellipse(0, 0, q * 1.1, q * 0.85, 0, 0, 7); g.moveTo(-q * 0.4, -q * 0.1); g.lineTo(-q * 0.15, -q * 0.35); g.lineTo(-q * 0.05, -q * 0.1); g.moveTo(q * 0.4, -q * 0.1); g.lineTo(q * 0.15, -q * 0.35); g.lineTo(q * 0.05, -q * 0.1); }
    else if (v.shape === 'cube') { const a = now / 1500, p = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => [q * 0.7 * (x * Math.cos(a) - y * Math.sin(a)), q * 0.35 * (x * Math.sin(a) + y * Math.cos(a))]); for (const [x, y] of p) g.lineTo(x, y - q * 0.45); g.closePath(); for (const [x, y] of p) { g.moveTo(x, y - q * 0.45); g.lineTo(x, y + q * 0.45); } g.moveTo(...p[0].map((n, i) => i ? n + q * 0.45 : n)); for (const [x, y] of p.slice(1)) g.lineTo(x, y + q * 0.45); g.closePath(); }
    g.closePath(); g.fill(); g.stroke(); g.restore();
  }
  if (c.name) { g.save(); g.font = `${Math.max(9 * dpr, 0.028 * unit)}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = 'rgba(255,230,190,.75)'; g.fillText(c.name, bx, by + 0.045 * unit * c.size); g.restore(); }
  if (v.confetti === 'on' && c.dawn && !T.confetti.length && !T.burst) { T.burst = true; for (let i = 0; i < 140; i++) T.confetti.push({ x: c.W * hash(i * 1.3), y: -c.H * 0.2 * hash(i * 2.9), vx: (hash(i * 5.1) - 0.5) * 120 * dpr, vy: (80 + 160 * hash(i * 4.7)) * dpr, h: (i * 47) % 360, r: hash(i * 9.1) * 6 }); }
  if (!c.dawn) T.burst = false;
  if (T.confetti.length) {
    const dt = 1 / 60;
    for (const p of T.confetti) { p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 6; g.fillStyle = `hsl(${p.h},90%,60%)`; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillRect(-3 * dpr, -1.5 * dpr, 6 * dpr, 3 * dpr); g.restore(); }
    T.confetti = T.confetti.filter(p => p.y < c.H + 20);
  }
}

// Sounds. chime: the ember's own blip in another voice; echo: an ember's note again, three times, softer each time; voice: a low hum
// that follows the river's speed while a run is on (voiceSet each frame).
export function chime(tone, look, n) {
  if (look === 'bell') { tone(1320, 0.35, 0.07, 'sine'); tone(1980, 0.25, 0.03, 'sine'); return true; }
  if (look === 'pluck') { tone(660 + 40 * Math.min(n, 8), 0.18, 0.09, 'triangle', -300); return true; }
  return false;
}
export function echo(tone, freq) { for (let i = 1; i <= 3; i++) setTimeout(() => tone(freq, 0.3, 0.05 / i, 'sine'), 180 * i); }
let hum = null;
export function voiceSet(ctx, out, on, speed) {
  if (!ctx) return;
  if (!hum && on) { const o = ctx.createOscillator(), gn = ctx.createGain(); o.type = 'sine'; gn.gain.value = 0; o.connect(gn).connect(out); o.start(); hum = { o, gn }; }
  if (!hum) return;
  hum.o.frequency.setTargetAtTime(70 + 60 * Math.min(4, speed), ctx.currentTime, 0.2);
  hum.gn.gain.setTargetAtTime(on ? 0.04 : 0, ctx.currentTime, 0.2);
}
