// The paper pictures of the flat room (flat.js): the child, Shade, furniture, doors and small things, each cut from coloured sheets.
// Everything is drawn on a 2D canvas. One unit is the width of a square, and 0,0 is where a thing touches the floor.
import { PIECE } from './looks.js';

export const css = (hex, a = 1) => `rgba(${hex >> 16 & 255},${hex >> 8 & 255},${hex & 255},${a})`;
export const mix = (a, b, k) => [16, 8, 0].reduce((n, s) => n | Math.round((a >> s & 255) * (1 - k) + (b >> s & 255) * k) << s, 0);
export const dark = (hex, k) => mix(hex, 0x0a0620, k), pale = (hex, k) => mix(hex, 0xfff8ea, k);
export const TAU = Math.PI * 2;

// ---- outlines: each only traces, the caller fills or strokes ----
export const box = (x, y, w, h, r = .04) => c => { r = Math.min(r, w / 2, h / 2); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
export const oval = (x, y, a, b = a, turn = 0) => c => { c.moveTo(x + a * Math.cos(turn), y + a * Math.sin(turn)); c.ellipse(x, y, a, b, turn, 0, TAU); };
export const poly = (...p) => c => { p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
export const arch = (w, h) => c => { const r = w / 2; c.moveTo(-r, 0); c.lineTo(-r, r - h); c.arc(0, r - h, r, Math.PI, 0); c.lineTo(r, 0); c.closePath(); };
export const both = (...list) => c => list.forEach(f => f(c));
export const starAt = (x, y, r, n = 5, turn = -Math.PI / 2) => c => { for (let i = 0; i < n * 2; i++) { const a = turn + i * Math.PI / n, q = i % 2 ? r * .45 : r; c[i ? 'lineTo' : 'moveTo'](x + q * Math.cos(a), y + q * Math.sin(a)); } c.closePath(); };

export function fill(c, trace, color) { c.beginPath(); trace(c); c.fillStyle = typeof color === 'number' ? css(color) : color; c.fill(); }
export function line(c, trace, color, width) { c.beginPath(); trace(c); c.strokeStyle = typeof color === 'number' ? css(color) : color; c.lineWidth = width; c.stroke(); }
// One sheet of paper: its shadow on what lies below, the sheet, and the light on its cut edge.
export function sheet(c, trace, hex, lift = .03) {
  if (lift) { c.save(); c.translate(lift * .6, lift); fill(c, trace, 'rgba(10,4,30,.34)'); c.restore(); }
  fill(c, trace, hex); line(c, trace, css(pale(hex, .45), .55), .014);
}

// ---- furniture: what stands on a blocked square. w: 1 or 2 squares wide, d: 1 or 2 squares deep. The front is .9 of a square less a little air ----
const HIGH = .4;      // how much of a thing is its front; the rest is its top, seen from above
function crate(c, w, d, hex, high = HIGH, top = pale(hex, .22)) { const x = -w / 2, deep = d; sheet(c, box(x, -high - deep, w, deep + .06, .05), top, .035); sheet(c, box(x, -high, w, high, .04), dark(hex, .16), .02); return -high - deep; }
const knob = (c, x, y, hex = 0xffe2a0) => fill(c, oval(x, y, .025), hex);
const leaf = (x, y, len, turn, fat = .3) => c => { const a = Math.sin(turn), b = -Math.cos(turn), n = [-b * len * fat, a * len * fat]; c.moveTo(x, y); c.quadraticCurveTo(x + a * len * .5 + n[0], y + b * len * .5 + n[1], x + a * len, y + b * len); c.quadraticCurveTo(x + a * len * .5 - n[0], y + b * len * .5 - n[1], x, y); };
const F = {
  drawers(c, w, d, p, n) {
    const y = crate(c, w, d, p.a); for (const a of w > 1 ? [-w / 4, w / 4] : [0]) for (const b of [-.37, -.19]) { sheet(c, box(a - w / (w > 1 ? 4.6 : 2.5), b, w / (w > 1 ? 2.3 : 1.25), .15, .03), p.b, .012); knob(c, a, b + .075); }
    sheet(c, box(-w / 2 + .1, y + .1, w - .2, d - .22, .04), p.t3, .012);      // a runner, and something on it
    if (n % 2) { sheet(c, box(-.1, y + .02, .2, .2, .03), p.t2, .02); fill(c, oval(0, y + .12, .055), p.t1); } else { sheet(c, box(-.17, y + .14, .3, .09, .02), p.t1, .02); sheet(c, box(-.13, y + .06, .26, .08, .02), p.t2, .02); }
  },
  toys(c, w, d, p, n) {
    crate(c, w, d, p.a, .34, dark(p.a, .5)); sheet(c, oval(-.18, -.56, .15), p.t1); fill(c, both(oval(-.23, -.6, .035)), css(0xffffff, .55)); sheet(c, box(.02, -.62, .22, .22, .03), p.t2); fill(c, starAt(.13, -.51, .07), p.a);
    sheet(c, both(oval(-.02, -.76, .045), oval(.14, -.76, .045)), 0xb98458, .01); sheet(c, oval(.06, -.68, .105), 0xc9966a); fill(c, both(oval(.03, -.7, .014), oval(.09, -.7, .014), oval(.06, -.66, .02, .014)), 0x2a1650);
    sheet(c, box(-w / 2, -.36, w, .36, .05), p.b); fill(c, starAt(0, -.18, .1), p.t3);
  },
  pouf(c, w, d, p) { sheet(c, box(-w * .46, -.42, w * .92, .4, .18), dark(p.a, .16)); sheet(c, oval(0, -.46, w * .46, .3), p.a); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + .3; line(c, q => { q.moveTo(0, -.47); q.quadraticCurveTo(Math.cos(a) * .2, -.47 + Math.sin(a) * .17, Math.cos(a) * w * .43, -.46 + Math.sin(a) * .27); }, css(dark(p.a, .3), .5), .014); } sheet(c, oval(0, -.47, .06, .045), p.t2, .012); },
  bed(c, w, d, p) {
    const long = d > 1, y = -.26 - d; crate(c, w, d, p.a, .26, p.t3);
    if (long) { sheet(c, box(-w / 2, y - .06, w, .26, .1), p.b); sheet(c, box(-w / 2 + .12, y + .2, w - .24, .28, .1), 0xfffaf0, .02); sheet(c, box(-w / 2 - .01, y + .5, w + .02, d - .32, .08), p.t1); sheet(c, box(-w / 2 - .01, y + .46, w + .02, .14, .05), pale(p.t1, .5), .015); for (let i = 0; i < 6; i++) fill(c, starAt(-.24 + (i % 2) * .46 + (i >> 1) * .02, y + .8 + (i >> 1) * .26, .06), css(p.t2, .85)); }
    else { sheet(c, box(-w / 2 - .02, y - .06, .24, d + .28, .1), p.b); sheet(c, box(-w / 2 + .22, y + .1, .34, d - .22, .12), 0xfffaf0, .02); sheet(c, box(-w / 2 + .62, y - .01, w - .6, d + .1, .08), p.t1); sheet(c, box(-w / 2 + .56, y - .01, .16, d + .1, .05), pale(p.t1, .5), .015); for (let i = 0; i < 6; i++) fill(c, starAt(-w / 2 + .92 + (i % 3) * .32, y + .15 + (i / 3 | 0) * .2, .05), css(p.t2, .85)); }
  },
  umbrellas(c, w, d, p) { for (const [x, hex, t] of [[-.14, p.t1, -.16], [.14, p.t2, .14], [0, p.a, 0]]) { c.save(); c.translate(x, -.3); c.rotate(t); line(c, q => { q.moveTo(0, -.3); q.lineTo(0, -.52); q.arc(.05, -.52, .05, Math.PI, TAU); }, 0x7a4a2a, .035); sheet(c, poly([-.1, -.36], [.1, -.36], [.03, .2], [-.03, .2]), hex); c.restore(); } sheet(c, poly([-.3, -.44], [.3, -.44], [.24, -.02], [-.24, -.02]), dark(p.b, .12)); sheet(c, box(-.33, -.48, .66, .1, .04), p.b, .015); fill(c, both(oval(-.12, -.22, .03), oval(0, -.22, .03), oval(.12, -.22, .03)), p.t3); },
  plant(c, w, d, p) { [-1.05, .95, -.62, .6, -.25, .22].forEach((t, i) => sheet(c, leaf(0, -.36, .44 + (i > 3 ? .08 : 0), t), i % 2 ? pale(p.leaf, .18) : p.leaf, .018)); sheet(c, poly([-.25, -.38], [.25, -.38], [.18, -.02], [-.18, -.02]), p.t1); sheet(c, box(-.29, -.44, .58, .12, .04), pale(p.t1, .2), .015); },
  bench(c, w, d, p) { for (const x of [-1, 1]) sheet(c, box(x * (w / 2 - .12) - .06, -.32, .12, .3, .02), dark(p.b, .35), .015); if (d > 1) for (const x of [-1, 1]) sheet(c, box(x * (w / 2 - .12) - .06, -1, .12, .3, .02), dark(p.b, .35), 0); const y = crate(c, w, d - .12, p.b, .2); c.save(); c.translate(0, -.14); sheet(c, box(-w / 2 + .08, y + .08, w - .16, d - .3, .12), p.t1, .02); line(c, box(-w / 2 + .15, y + .15, w - .3, d - .44, .08), css(pale(p.t1, .5), .7), .016); c.restore(); },
  post(c, w, d, p) { sheet(c, box(-.4, -.7, .8, .68, .06), dark(p.a, .12)); sheet(c, box(-.32, -.74, .64, .5, .05), p.a, .02); sheet(c, box(-.13, -.72, .26, .46, .05), p.t1); sheet(c, oval(0, -.74, .17, .15), pale(p.t1, .15)); fill(c, oval(-.05, -.79, .045, .03), css(0xffffff, .5)); line(c, q => { q.moveTo(-.36, -.12); q.lineTo(.36, -.12); }, css(dark(p.a, .4), .5), .014); },
  trunk(c, w, d, p) { const y = crate(c, w, d, p.t1, .4); for (const x of w > 1 ? [-.6, 0, .6] : [-.27, .27]) { sheet(c, box(x - .05, y - .005, .1, d + .4, .02), p.t2, .01); } sheet(c, box(-.09, -.42, .18, .17, .03), pale(p.t2, .3), .015); fill(c, both(oval(0, -.36, .025), box(-.01, -.36, .02, .06, .005)), 0x3a1b2a); line(c, q => { q.moveTo(-w / 2, -.29); q.lineTo(w / 2, -.29); }, css(dark(p.t1, .5), .6), .016); },
  table(c, w, d, p) { for (const x of [-1, 1]) sheet(c, box(x * (w / 2 - .13) - .05, -.34, .1, .32, .02), dark(p.b, .4), .012); const y = -.34 - d + .1; sheet(c, box(-w / 2, y, w, d, .09), p.b, .04); sheet(c, w > 1 ? box(-.5, y - .005, 1, d + .06, .02) : poly([0, y + .02], [w / 2 - .02, y + d / 2], [0, y + d + .04], [-w / 2 + .02, y + d / 2]), p.t3, .012); sheet(c, oval(0, y + d * .5, .17, .13), 0xffffff, .02); sheet(c, both(oval(-.05, y + d * .46, .07), oval(.06, y + d * .48, .065)), p.t2, .012); fill(c, leaf(.06, y + d * .4, .09, .7), p.leaf); },
  sofa(c, w, d, p) { sheet(c, box(-w / 2, -.93, w, .57, .16), p.t1, .04); const n = w > 1 ? 2 : 1, s = (w - .28) / n; for (let i = 0; i < n; i++) sheet(c, box(-w / 2 + .14 + i * s + .01, -.62, s - .02, .34, .08), pale(p.t1, .22), .02); sheet(c, box(-w / 2 + .06, -.32, w - .12, .3, .05), dark(p.t1, .2), .015); for (const x of [-1, 1]) sheet(c, box(x > 0 ? w / 2 - .2 : -w / 2, -.68, .2, .66, .09), pale(p.t1, .1), .02); c.save(); c.translate(-w / 2 + .34, -.66); c.rotate(-.18); sheet(c, box(-.12, -.12, .24, .24, .05), p.t2, .02); fill(c, starAt(0, 0, .06), p.t3); c.restore(); },
  stove(c, w, d, p) { const y = crate(c, w, d, 0x5a6470, .42, 0x39424e); for (const [a, b] of [[-.2, .2], [.2, .2], [-.2, .56], [.2, .56]]) { line(c, oval(a, y + b, .13, .1), 0x8f9caa, .025); fill(c, oval(a, y + b, .06, .045), p.t1); } sheet(c, oval(-.2, y + .14, .17, .13), p.t2, .03); fill(c, oval(-.2, y + .12, .12, .08), dark(p.t1, .1)); sheet(c, box(-.3, -.32, .6, .24, .05), 0x2a2f38, .012); fill(c, box(-.24, -.28, .48, .16, .04), 0xff9a4d); fill(c, box(-.24, -.2, .48, .08, .03), 0xffcf6b); for (const x of [-.24, -.08, .08, .24]) knob(c, x, -.37, p.t3); },
  counter(c, w, d, p) { const y = crate(c, w, d, p.a, .42, p.t3); for (const a of w > 1 ? [-w / 4, w / 4] : [0]) { sheet(c, box(a - w / (w > 1 ? 4.6 : 2.5), -.35, w / (w > 1 ? 2.3 : 1.25), .28, .04), p.b, .012); knob(c, a, -.22); } sheet(c, box(-.26, y + .14, .2, .26, .05), p.t1, .02); sheet(c, box(-.28, y + .1, .24, .08, .03), p.t2, .01); sheet(c, oval(.16, y + .38, .16, .12), 0xffffff, .02); sheet(c, both(oval(.12, y + .34, .06), oval(.2, y + .35, .055)), p.t1, .01); },
  crate(c, w, d, p) { const y = crate(c, w, d, p.b, .42, p.a); for (let i = 1; i < 4; i++) line(c, q => { q.moveTo(-w / 2, y + i * d / 4); q.lineTo(w / 2, y + i * d / 4); }, css(dark(p.b, .45), .6), .02); for (const b of [-.4, -.21]) sheet(c, box(-w / 2 + .03, b, w - .06, .16, .02), pale(p.b, .12), .012); for (const x of [-1, 1]) for (const b of [-.32, -.13]) fill(c, oval(x * (w / 2 - .09), b, .018), dark(p.b, .6)); },
  barrel(c, w, d, p) { sheet(c, q => { q.moveTo(-.32, -.66); q.quadraticCurveTo(-.46, -.34, -.32, -.02); q.lineTo(.32, -.02); q.quadraticCurveTo(.46, -.34, .32, -.66); q.closePath(); }, p.b); for (const [b, k] of [[-.52, .372], [-.16, .372]]) sheet(c, box(-k, b, k * 2, .07, .02), p.t2, .012); sheet(c, oval(0, -.67, .33, .2), p.a, .015); line(c, oval(0, -.67, .24, .14), css(dark(p.a, .35), .6), .018); },
  vase(c, w, d, p, n) { sheet(c, box(-.3, -.3, .6, .28, .05), p.b); sheet(c, box(-.34, -.44, .68, .2, .05), pale(p.b, .2), .02); for (const [x, y, hex] of [[-.17, -.82, p.t2], [.16, -.84, p.t1], [0, -.94, p.t3]]) { line(c, q => { q.moveTo(0, -.6); q.quadraticCurveTo(x * .3, y + .16, x, y); }, 0x4f9a6a, .025); sheet(c, starAt(x, y, .1, 6, n), hex, .015); fill(c, oval(x, y, .034), 0xffc04d); } sheet(c, q => { q.moveTo(-.07, -.66); q.bezierCurveTo(-.05, -.56, -.2, -.54, -.12, -.34); q.lineTo(.12, -.34); q.bezierCurveTo(.2, -.54, .05, -.56, .07, -.66); q.closePath(); }, p.t1); },
  boxes(c, w, d, p, n) { crate(c, w, d, p.b, .42, p.a); line(c, q => { q.moveTo(0, -.42 - d); q.lineTo(0, -.42); }, css(p.t3, .8), .06); fill(c, box(-.03, -.42, .06, .16, .005), css(p.t3, .8)); c.save(); c.translate(n % 2 ? .08 : -.08, -.52); c.rotate(n % 2 ? .06 : -.05); sheet(c, box(-.24, -.42, .48, .24, .03), pale(p.b, .3), .02); sheet(c, box(-.24, -.2, .48, .24, .03), p.a, .03); fill(c, box(-.03, -.42, .06, .4, .005), css(p.t2, .9)); c.restore(); },
  books(c, w, d, p, n) { let y = -.02; [[.78, p.t1], [.7, p.t2], [.74, p.a], [.6, p.t3]].forEach(([k, hex], i) => { const x = ((i + n) % 3 - 1) * .04; sheet(c, box(x - k / 2, y - .15, k, .15, .03), hex, .02); fill(c, box(x + k / 2 - .13, y - .12, .1, .09, .01), 0xfffaf0); fill(c, box(x - k / 2 + .08, y - .15, .035, .15, .005), css(dark(hex, .3), .7)); y -= .155; }); sheet(c, poly([-.26, y - .02], [0, y - .1], [.26, y - .02], [.26, y - .2], [0, y - .27], [-.26, y - .2]), 0xfffaf0, .02); line(c, q => { q.moveTo(0, y - .1); q.lineTo(0, y - .27); }, css(p.b, .8), .016); },
  roll(c, w, d, p) { sheet(c, box(-w / 2, -.78, w, .76, .2), p.t1, .035); for (const x of [-w / 2 + .16, w / 2 - .22]) fill(c, box(x, -.78, .06, .76, .01), css(p.t2, .85)); sheet(c, oval(-w / 2 + .12, -.4, .14, .36), pale(p.t1, .3), .01); line(c, q => { for (let a = 0; a < 15; a += .3) q[a ? 'lineTo' : 'moveTo'](-w / 2 + .12 + Math.cos(a) * a * .0075, -.4 + Math.sin(a) * a * .02); }, css(dark(p.t1, .4), .8), .02); },
};
const SETS = [
  { one: ['drawers', 'toys', 'pouf'], wide: ['bed'], deep: ['bed'] }, { one: ['umbrellas', 'plant', 'drawers'], wide: ['bench', 'drawers'], deep: ['bench'] },
  { one: ['post', 'trunk'], wide: ['trunk'], deep: [] }, { one: ['table', 'plant', 'pouf'], wide: ['sofa', 'table'], deep: [] }, { one: ['stove', 'counter', 'crate'], wide: ['counter'], deep: [] },
  { one: ['barrel', 'plant', 'crate'], wide: ['bench'], deep: ['bench'] }, { one: ['vase', 'pouf'], wide: ['sofa', 'bench'], deep: ['bench'] }, { one: ['boxes', 'books', 'trunk', 'roll'], wide: ['roll', 'trunk'], deep: [] },
];
export const palette = look => { const [a, b, w3] = look.wall, [t1, t2, t3] = look.trim; return { a, b, c: w3, t1, t2, t3, leaf: look.leaf || 0x4fa07a }; };
// Which piece stands where: two blocked squares side by side share one piece. { name, i, w, d, n }, i is the front left square.
export function layout(room, look) {
  const set = SETS[look], used = new Set(), wall = (i, ok = true) => ok && room.g[i] === '#' && !used.has(i), out = [];
  for (let i = 0; i < room.g.length; i++) {
    if (!wall(i)) continue;
    const x = i % room.w, y = i / room.w | 0, n = (i * 7 + room.w * 3 + room.kid) % 97, take = (kind, w, d, front) => { out.push({ name: set[kind][n % set[kind].length], i: front, w, d, n }); };
    used.add(i);
    if (wall(i + 1, x + 1 < room.w)) { used.add(i + 1); take('wide', 2, 1, i); }
    else if (set.deep.length && wall(i + room.w, y + 1 < room.h) && !wall(i + room.w + 1, x + 1 < room.w)) { used.add(i + room.w); take('deep', 1, 2, i + room.w); }
    else take('one', 1, 1, i);
  }
  return out;
}
export function furniture(c, { name, w, d, n, bare = false }, p, K) {      // from the middle of its front edge
  if (bare) fill(c, oval(0, -.03, w * .47, .07), 'rgba(8,3,28,.4)'); else fill(c, box(-w / 2 + .03, -d * K + .05, w - .02, d * K - .02, .1), 'rgba(8,3,28,.4)');
  F[name](c, w - .12, d === 1 ? .46 : .46 + K, p, n);
}

// ---- the two of them. h is .88 of a square: a taller one would hide the square behind ----
const HAIR = c => { c.moveTo(-.2, -.56); c.bezierCurveTo(-.27, -.76, -.14, -.86, -.03, -.84); c.lineTo(-.01, -.9); c.lineTo(.05, -.845); c.lineTo(.12, -.875); c.lineTo(.12, -.82); c.bezierCurveTo(.24, -.76, .24, -.64, .2, -.56); c.closePath(); };
const HEAD = oval(0, -.61, .195, .185), ROBE = (s = 0) => c => { c.moveTo(-.09, -.46); c.bezierCurveTo(-.15, -.36, -.2, -.2, -.2, -.07); c.quadraticCurveTo(-.1, -.03 + s, 0, -.07); c.quadraticCurveTo(.1, -.1 - s, .2, -.07); c.bezierCurveTo(.2, -.2, .15, -.36, .09, -.46); c.closePath(); };
const arm = (x, a, len = .24) => c => { c.moveTo(x * .1, -.4); c.quadraticCurveTo(x * (.1 + Math.sin(a) * len * .7), -.4 + Math.cos(a) * len * .4, x * (.1 + Math.sin(a) * len), -.4 + Math.cos(a) * len); };
// pose: { step -1 to 1 while walking, look [x,y], arms [left, right] from hanging 0 to up 3, sad, happy, back }
export function child(c, { step = 0, look = [0, 0], arms = [.35, .35], sad = 0, happy = 0, blink = 0 } = {}) {
  c.lineCap = c.lineJoin = 'round';
  for (const s of [-1, 1]) sheet(c, oval(s * .085 + step * s * .03, -.03 - Math.max(0, step * s) * .06, .075, .045), 0xff8f6b, .012);      // slippers
  for (const [i, s] of [-1, 1].entries()) { line(c, arm(s, arms[i]), dark(PIECE.kid, .22), .085); const a = arms[i]; fill(c, oval(s * (.1 + Math.sin(a) * .25), -.4 + Math.cos(a) * .25, .042), 0xffcfa8); }
  sheet(c, ROBE(step * .02), PIECE.kid, .025);
  c.save(); c.beginPath(); ROBE(step * .02)(c); c.clip(); for (const y of [-.33, -.22, -.11]) line(c, q => { q.moveTo(-.25, y); q.quadraticCurveTo(0, y + .05, .25, y); }, css(0xffffff, .4), .03); c.restore();
  fill(c, both(oval(0, -.37, .016), oval(0, -.27, .016), oval(0, -.17, .016)), 0xffd466);
  sheet(c, HAIR, 0x6b3521, .02); sheet(c, both(oval(-.195, -.58, .035), oval(.195, -.58, .035)), 0xf5bd92, 0); sheet(c, oval(0, -.58, .175, .15), 0xffcfa8, 0);
  fill(c, q => { q.moveTo(-.185, -.6); q.quadraticCurveTo(-.19, -.76, 0, -.765); q.quadraticCurveTo(.19, -.76, .185, -.6); q.quadraticCurveTo(.13, -.68, .06, -.7); q.quadraticCurveTo(.02, -.655, -.05, -.69); q.quadraticCurveTo(-.13, -.68, -.185, -.6); }, 0x6b3521);
  const [x, y] = [look[0] * .022, look[1] * .016];
  for (const s of [-1, 1]) if (blink || happy > .6) line(c, q => { q.moveTo(s * .07 - .025 + x, -.575); q.quadraticCurveTo(s * .07 + x, happy > .6 ? -.605 : -.56, s * .07 + .025 + x, -.575); }, 0x2a1650, .016); else { fill(c, oval(s * .07 + x, -.575 + y, .024, .03), 0x2a1650); fill(c, oval(s * .07 + x + .008, -.586 + y, .008), 0xffffff); }
  fill(c, both(oval(-.115 + x, -.52, .03, .02), oval(.115 + x, -.52, .03, .02)), css(0xff7a7a, .45));
  line(c, q => { q.moveTo(-.035 + x, -.51 + sad * .02); q.quadraticCurveTo(x, -.49 - sad * .035 + happy * .02, .035 + x, -.51 + sad * .02); }, 0x9a3a3a, .014);
}
export const MOODS = [
  { lid: .55, brow: .5, arms: [.1, .1], tall: .84, lean: .1, sway: .4 }, { lid: .34, brow: .16, arms: [-.5, -.5], tall: .94, lean: .04, sway: .7 },
  { lid: .1, brow: -.05, arms: [.35, .35], tall: 1, lean: 0, sway: 1 }, { lid: 0, brow: -.1, arms: [1.05, 1.05], tall: 1.04, lean: -.02, sway: 1.7 },
];
// pose: { arms, look, lid 0 open to 1 shut, brow, mouth 0 to 3 as her trust, cheeks, step }
export function shadow(c, { arms = [.35, .35], look = [0, 0], lid = 0, brow = 0, mouth = 2, cheeks = 0, step = 0 } = {}, hat = 'none') {
  c.lineCap = c.lineJoin = 'round';
  const robe = q => { q.moveTo(-.09, -.46); q.bezierCurveTo(-.15, -.34, -.2, -.18, -.235, -.01); q.quadraticCurveTo(-.17, -.055 + step * .03, -.12, 0); q.quadraticCurveTo(-.06, -.06 - step * .03, 0, 0); q.quadraticCurveTo(.06, -.06 + step * .03, .12, 0); q.quadraticCurveTo(.17, -.055 - step * .03, .235, -.01); q.bezierCurveTo(.2, -.18, .15, -.34, .09, -.46); q.closePath(); };
  for (const [hex, grow] of [[PIECE.rim, .05], [PIECE.shade, 0]]) {      // the rim first, then the ink on top
    for (const [i, s] of [-1, 1].entries()) line(c, arm(s, arms[i]), hex, .075 + grow);
    for (const part of [robe, HAIR, HEAD]) { if (grow) line(c, part, hex, grow); fill(c, part, hex); }
  }
  fill(c, q => { q.moveTo(-.16, -.7); q.quadraticCurveTo(-.1, -.79, .02, -.79); q.quadraticCurveTo(-.08, -.76, -.16, -.7); }, css(0x5a4aa0, .7));      // a little light on her hair
  const [x, y] = [look[0] * .024, look[1] * .022];
  for (const s of [-1, 1]) {
    const cx = s * .078;
    if (lid > .9) { line(c, q => { q.moveTo(cx - .045, -.6); q.quadraticCurveTo(cx, -.575, cx + .045, -.6); }, 0xffffff, .02); continue; }
    fill(c, oval(cx, -.605, .056, .066), 0xffffff); fill(c, oval(cx + x, -.6 + y, .03, .036), 0x3b1a6b); fill(c, oval(cx + x + .01, -.613 + y, .01), 0xffffff);
    if (lid > .02) { c.save(); c.beginPath(); oval(cx, -.605, .062, .072)(c); c.clip(); c.translate(cx, -.677 + lid * .13); c.rotate(s * brow * .6); fill(c, box(-.12, -.16, .24, .16, 0), PIECE.shade); c.restore(); }
  }
  if (cheeks) fill(c, both(oval(-.13, -.53, .034, .022), oval(.13, -.53, .034, .022)), css(0xff7ab8, .8 * cheeks));
  if (mouth > 2) fill(c, q => { q.moveTo(-.05, -.53); q.quadraticCurveTo(0, -.45, .05, -.53); q.closePath(); }, 0xffb3dc);
  else line(c, q => { const k = [-.025, 0, .025][mouth | 0]; q.moveTo(-.036, -.51); q.quadraticCurveTo(0, -.51 + k * 1.6, .036, -.51); }, 0xffb3dc, .017);
  if (hat === 'cap') { sheet(c, q => { q.moveTo(-.19, -.72); q.quadraticCurveTo(-.17, -.92, 0, -.92); q.quadraticCurveTo(.17, -.92, .19, -.72); q.closePath(); }, 0xff6b6b, .01); sheet(c, box(-.06, -.755, .36, .055, .025), 0xe04f5c, .01); fill(c, oval(0, -.92, .026), 0xffe2a0); }
  if (hat === 'crown') { sheet(c, poly([-.16, -.77], [-.2, -.95], [-.09, -.86], [0, -.98], [.09, -.86], [.2, -.95], [.16, -.77]), 0xffd447, .012); fill(c, both(oval(-.09, -.81, .018), oval(.09, -.81, .018)), 0x5fe3d0); fill(c, oval(0, -.82, .024), 0xff6b9a); }
  if (hat === 'bow') { sheet(c, both(poly([.09, -.8], [-.05, -.9], [-.05, -.7]), poly([.09, -.8], [.23, -.9], [.23, -.7])), 0xff7ad9, .012); fill(c, oval(.09, -.8, .034), 0xffb3ea); }
  if (hat === 'star') { sheet(c, starAt(.1, -.85, .1), 0x9ff7ff, .012); }
}

// ---- small things ----
export function moth(c, flap) {      // flap: 0 wings open, 1 folded
  const k = 1 - flap * .55; c.lineCap = 'round';
  for (const s of [-1, 1]) { c.save(); c.scale(s * k, 1); sheet(c, q => { q.moveTo(.02, .02); q.bezierCurveTo(.05, -.2, .27, -.27, .29, -.12); q.bezierCurveTo(.3, 0, .16, .05, .02, .04); q.closePath(); }, PIECE.moth, .012); sheet(c, q => { q.moveTo(.02, .02); q.bezierCurveTo(.16, .02, .22, .1, .17, .17); q.bezierCurveTo(.12, .22, .03, .16, .02, .04); q.closePath(); }, mix(PIECE.moth, 0xffa95c, .45), .012); fill(c, oval(.19, -.1, .042), 0xff9f5c); fill(c, oval(.19, -.1, .018), 0x7a5528); c.restore(); }
  fill(c, oval(0, .02, .028, .1), 0x7a5528); for (const s of [-1, 1]) line(c, q => { q.moveTo(0, -.06); q.quadraticCurveTo(s * .02, -.13, s * .06, -.15); }, 0x7a5528, .014);
}
export function stone(c) {
  const p = [[0, -.23], [.17, -.09], [.12, .13], [0, .21], [-.12, .13], [-.17, -.09]]; sheet(c, poly(...p), 0x4fc4ee, .02);
  fill(c, poly(p[0], p[1], [0, -.04]), 0xc9fbff); fill(c, poly(p[0], p[5], [0, -.04]), 0x9ff7ff); fill(c, poly(p[5], p[4], [0, -.04]), 0x5fd6f5); fill(c, poly(p[1], p[2], [0, -.04]), 0x3bb0e0); fill(c, poly(p[4], p[3], [0, -.04]), 0x2f98cf); fill(c, poly(p[2], p[3], [0, -.04]), 0x247fb8); fill(c, starAt(-.07, -.12, .045, 4), 0xffffff);
}
export function page(c) { c.save(); c.rotate(-.14); sheet(c, poly([-.19, -.24], [.12, -.24], [.19, -.17], [.19, .24], [-.19, .24]), PIECE.paper, .035); fill(c, poly([.12, -.24], [.19, -.17], [.12, -.17]), 0xd9cfa8); for (const [i, w] of [.26, .26, .26, .15].entries()) fill(c, box(-.13, -.12 + i * .085, w, .022, .01), css(0x8a7fb8)); fill(c, oval(.08, .15, .04, .035), PIECE.shade); c.restore(); }
// open: 0 shut to 1 wide open. ready: the right one stands on it. hers: the dark door.
export function door(c, hers, open, ready, time) {
  const rim = hers ? PIECE.ring : PIECE.kid, W = .74, H = .76;      // it stays on its own square, so it never hides the one behind
  if (ready || open) { const g = c.createRadialGradient(0, -.4, .1, 0, -.4, .75); g.addColorStop(0, css(hers ? 0xd9a6ff : 0xd8fff6, .7)); g.addColorStop(1, css(rim, 0)); fill(c, oval(0, -.4, .75), g); }
  sheet(c, arch(W + .1, H + .04), ready ? 0xffffff : rim, .035); fill(c, arch(W - .06, H - .05), hers ? 0x05030f : 0xfff3c0);
  c.save(); c.beginPath(); arch(W - .06, H - .05)(c); c.clip();
  if (hers) { for (const [x, y, r] of [[-.2, -.5, .03], [.16, -.62, .038], [.05, -.3, .024], [-.1, -.7, .02], [.22, -.36, .02]]) fill(c, starAt(x, y, r * (1 + .25 * Math.sin(time * 2 + x * 30)), 4), css(PIECE.rim, .95)); }
  else { const g = c.createRadialGradient(0, -.3, .02, 0, -.3, .6); g.addColorStop(0, '#ffffff'); g.addColorStop(1, css(0xffd466)); fill(c, box(-.5, -1, 1, 1, 0), g); }
  if (open < 1) {      // the leaf turns on its left side
    c.translate(-(W - .06) / 2, 0); c.scale(1 - open, 1); c.translate((W - .06) / 2, 0); const hex = hers ? 0x2a1650 : 0x9fe8dc;
    fill(c, arch(W - .06, H - .05), hex); c.save(); c.scale(.72, .8); c.translate(0, -.1); line(c, arch(W - .06, H - .05), css(hers ? PIECE.rim : 0xffffff, .55), .03); c.restore();
    // The one who has to stand here: the child's shape, or Shade with her white eyes.
    c.save(); c.translate(0, .03); c.scale(.72, .72); if (hers) line(c, both(HEAD, HAIR, ROBE()), PIECE.rim, .05); fill(c, HEAD, hers ? PIECE.shade : 0x147f78); fill(c, HAIR, hers ? PIECE.shade : 0x147f78); fill(c, ROBE(), hers ? PIECE.shade : 0x147f78); if (hers) fill(c, both(oval(-.075, -.6, .045, .055), oval(.075, -.6, .045, .055)), 0xffffff); c.restore();
    fill(c, oval(.25, -.26, .03), hers ? PIECE.rim : 0xffc04d);
  }
  c.restore();
}
export function gate(c, down) { const h = .72 * (1 - down * .84); for (const x of [-.3, -.1, .1, .3]) { sheet(c, box(x - .04, -h - .06, .08, h + .04, .035), PIECE.gate, .02); if (h > .3) fill(c, box(x - .02, -h, .02, h - .06, .01), css(0xffffff, .5)); } if (down < .6) for (const y of [.75, .3]) sheet(c, box(-.4, -h * y - .03, .8, .07, .03), pale(PIECE.gate, .25), .012); }
export function lamp(c, on, two) {      // a small lamp in the corner of a square: one ring or two, as on its button
  sheet(c, box(-.09, -.06, .18, .06, .02), 0x8a5524, .015); sheet(c, box(-.02, -.16, .04, .12, .01), 0x8a5524, 0); sheet(c, oval(0, -.24, .1, .12), on ? 0xfff7d6 : 0x3a2a4a, .012);
  for (let i = 0; i <= two; i++) line(c, q => { q.moveTo(-.085, -.2 - i * .06); q.quadraticCurveTo(0, -.17 - i * .06, .085, -.2 - i * .06); }, on ? 0xe08a2a : 0x8a7fb8, .018); if (!on) fill(c, oval(-.03, -.28, .02, .03), css(0xffffff, .35));
}
export function button(c, on, two) { sheet(c, oval(0, .06, .31, .23), 0x5a2a3a, .025); sheet(c, oval(0, .03, .27, .19), 0xffe2c4, .01); const y = on ? -.09 : -.01, hex = on ? PIECE.button : 0xa03a28; fill(c, both(oval(0, .04, .2, .14), box(-.2, y, .4, .04 - y, 0)), dark(hex, .35)); sheet(c, oval(0, y, .2, .14), hex, 0); fill(c, oval(-.06, y - .05, .06, .03), css(0xffffff, on ? .5 : .2)); for (const x of two ? [-.05, .05] : [0]) fill(c, oval(x, y + .025, .028, .02), css(0xffffff, .9)); }
export function plate(c, open) { sheet(c, box(-.36, -.28, .72, .56, .12), dark(PIECE.plate, .35), .03); c.save(); c.translate(0, open ? .015 : -.03); sheet(c, box(-.33, -.27, .66, .5, .1), PIECE.plate, .015); for (const s of [-1, 1]) { fill(c, oval(s * .12, -.03, .085, open ? .1 : .1), 0xffffff); fill(c, oval(s * .12, -.02, .045, .055), 0x3b1a6b); } c.restore(); }
export function mirror(c, time) {
  sheet(c, oval(0, -.02, .36, .34), 0xf5c96a, .035); fill(c, oval(0, -.02, .3, .28), PIECE.mirror); c.save(); c.beginPath(); oval(0, -.02, .3, .28)(c); c.clip(); const x = Math.sin(time * .6) * .06; fill(c, both(poly([-.3 + x, .3], [-.12 + x, .3], [.12 + x, -.34], [-.06 + x, -.34]), poly([-.05 + x, .3], [0 + x, .3], [.24 + x, -.34], [.19 + x, -.34])), css(0xffffff, .75)); c.restore();
  for (const s of [-1, 1]) fill(c, poly([s * .23, -.02], [s * .11, -.11], [s * .11, .07]), 0x5a3aa8); line(c, q => { q.moveTo(0, -.2); q.lineTo(0, .16); }, css(0x5a3aa8, .6), .02);
}
export const glowAt = (c, x, y, r, hex, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, css(hex, a)); g.addColorStop(.45, css(hex, a * .4)); g.addColorStop(1, css(hex, 0)); fill(c, oval(x, y, r), g); };
