// Looking back and the long garden (2026-12-22): rules with no page in them, so bots.mjs can run them in Node.
// Everything here is worked out from the saved days. Nothing is stored and nothing leaves the device.
import { ROWS, ALIAS, TRAY, validDay, localDay } from './sim.js';

const at = day => new Date(`${day}T12:00:00`);
export const shift = (day, n) => { const d = at(day); d.setDate(d.getDate() + n); return localDay(d); };

// The days that have thanks, grouped by month, newest month first and newest day first inside a month.
// A day without thanks is simply not there: the diary never shows a gap.
export function months(days) {
  const out = new Map();
  for (const day of Object.keys(days).filter(d => validDay(d) && days[d]?.length).sort().reverse()) {
    const ym = day.slice(0, 7); if (!out.has(ym)) out.set(ym, { ym, days: [], thanks: 0 });
    const m = out.get(ym); m.days.push(day); m.thanks += days[day].length;
  }
  return [...out.values()];
}
// What a month was made of: each kind with its count, most first (ties in the tray's order).
export function made(days, list) {
  const n = new Map();
  for (const day of list) for (const item of days[day] || []) { const k = ALIAS[item.k] || item.k; n.set(k, (n.get(k) || 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1] || TRAY.indexOf(a[0]) - TRAY.indexOf(b[0])).map(([k, count]) => ({ k, count }));
}
// One earlier day to remember when the player comes back: a year ago, a month ago, a week ago, yesterday, else an
// earlier day picked by today's date (the same all day). It names how long ago the day was, never how long the
// player was away.
export function memory(days, today) {
  const has = d => validDay(d) && d < today && days[d]?.length;
  const y = `${+today.slice(0, 4) - 1}${today.slice(4)}`, m = (() => { const d = at(today); d.setMonth(d.getMonth() - 1); return localDay(d); })();
  if (has(y)) return { day: y, why: 'year' };
  if (m.slice(8) === today.slice(8) && has(m)) return { day: m, why: 'month' };
  if (has(shift(today, -7))) return { day: shift(today, -7), why: 'week' };
  if (has(shift(today, -1))) return { day: shift(today, -1), why: 'yesterday' };
  const past = Object.keys(days).filter(has).sort(); if (!past.length) return null;
  let h = 2166136261; for (const c of today) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return { day: past[(h >>> 0) % past.length], why: 'earlier' };
}
// Which places can be on the screen: [from, to) in the list of days. A place's centre is at
// anchor + (x - lastCol - 0.5) * col + offset with x within 0.225 of its column's middle; the page draws a day whose
// centre is within `edge` px of the screen. Days outside the range are never worked out, so a garden of years costs
// a frame what a garden of weeks does.
export function visible(n, lastCol, anchor, col, offset, w, edge = 60) {
  const lo = (-edge - anchor - offset) / col + lastCol - 0.225, hi = (w + edge - anchor - offset) / col + lastCol + 0.225;
  return [Math.max(0, Math.ceil(lo) * ROWS), Math.min(n, (Math.floor(hi) + 1) * ROWS)];
}
// A tree on the far hill for every thirty days with thanks, up to twelve: the garden's slow growth after the first week.
export const grove = n => Math.max(0, Math.min(12, Math.floor(n / 30)));
// The moon on a date: 0 new, 0.5 full, from the mean length of a lunation counted from the new moon of 2000-01-06.
export function moon(day) { const d = (Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), 12) - Date.UTC(2000, 0, 6, 18, 14)) / 864e5; return ((d / 29.530588853) % 1 + 1) % 1; }
// The light at an hour of the phone's clock (0 to 24): how much day there is (0 night, 1 day) and how much glow of
// dawn or dusk (0 to 1), each easing over an hour and a half.
export function light(hour) {
  const ramp = (a, b) => Math.max(0, Math.min(1, (hour - a) / (b - a))), day = Math.min(ramp(5.5, 7), 1 - ramp(18, 19.5));
  const glow = Math.max(0, 1 - Math.abs(hour - 6.25) / 1.25, 1 - Math.abs(hour - 18.75) / 1.25);
  // The sun's way across the sky is the sky's own day: 0 where the night begins to lift (05:30), 1 where it has closed (19:30).
  return { day, glow, sun: (hour - 5.5) / 14 };
}
// Where tree i stands across a screen w wide when the far hill has moved by `shift` (pan times the hill's parallax):
// it moves with its hill, the way every other layer does, and comes round again after a screen and a half.
export function treeX(i, w, shift) { const span = w * 1.5; return ((((i * 0.6180339 + 0.11) % 1) * span + shift) % span + span) % span - w * 0.25; }
// The widest a flower's note may be and still stand beside its flower: the wider side of the screen, less 8 px at
// the edge and 8 px clear of the flower. The page narrows a wider note to this (its words wrap) before placing it.
export const noteRoom = (p, W) => Math.max(p.x, W - p.x) - 16;
// Where a flower's note goes: {left (its centre), top}. p: the flower, W: screen width, lw/lh: the note's size,
// lineTop: where the words below the garden begin. A note no wider than noteRoom stands beside its flower, 8 px
// clear, on the wider side. A wider one (the page never asks) goes above or below. Never over the flower.
export function notePlace(p, W, lw, lh, lineTop) {
  const left = p.x > W / 2 ? Math.max(8 + lw / 2, Math.min(W * 0.27, p.x - 8 - lw / 2)) : Math.min(W - 8 - lw / 2, Math.max(W * 0.73, p.x + 8 + lw / 2));
  if (Math.abs(p.x - left) >= lw / 2 + 8 - 1e-6) return { left, top: Math.max(60, Math.min(p.y - lh / 2, lineTop - 8 - lh)) };
  // Too wide to stand beside: above the flower under the buttons, else below it above the words, else above it
  // over the buttons (the note leaves at a touch), else below.
  const mid = Math.max(8 + lw / 2, Math.min(W - 8 - lw / 2, W / 2)), up = p.y - lh - 30, down = p.y + 30;
  return { left: mid, top: up >= 56 ? up : down + lh <= lineTop - 8 ? down : up >= 8 ? up : down };
}
// The month signs over a long garden: one for each column in which a month begins, naming every month that begins
// there (a sparse diary can begin two in one column), with the year wherever it differs from the month named before.
export function signs(all, rows = ROWS) {
  const out = []; let year = all[0]?.slice(0, 4);
  for (let i = 1; i < all.length; i++) if (all[i].slice(0, 7) !== all[i - 1].slice(0, 7)) {
    const col = Math.floor(i / rows), part = { ym: all[i].slice(0, 7), year: all[i].slice(0, 4) !== year }; year = all[i].slice(0, 4);
    const last = out[out.length - 1]; if (last && last.col === col) last.parts.push(part); else out.push({ col, parts: [part] });
  }
  return out;
}
// A month's flowers laid in a wreath: places for n heads round a ring, in units of the ring's radius.
export function wreath(n) {
  const rings = n > 60 ? 3 : n > 24 ? 2 : 1, out = [];
  for (let i = 0; i < n; i++) { const ring = i % rings, per = Math.ceil(n / rings), a = (Math.floor(i / rings) + ring / rings) / per * Math.PI * 2 - Math.PI / 2; const r = 1 - ring * 0.2; out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, a, size: Math.max(0.11, Math.min(0.3, 4.4 / per)) * (1 - ring * 0.08) }); }
  return out;
}
