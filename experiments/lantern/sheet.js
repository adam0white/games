// Lantern's Modifiers sheet (round twenty; owner, 2026-12-04: "reduce prose on modifiers menu, add icons or whatever to increase
// understanding ... Make some of them sliders ... Don't make the page jump as I make changes ... just show a color coded multiplication
// result that gets dangerous and unstable at high ... Reset the weird stuff ... Maybe make it a single icon"). The parts that need no page:
// each knob's icon, the total's heat (its colour class) and its place on the gauge, and the saved setups (presets). index.html draws the
// sheet from these; scripts/lantern-round20.test.mjs checks them. Nothing here reads or writes the river or a price.

// The total's heat, from the burn range to unstable. EASE is where an easy stack runs into ease debt (mods/index.js); under it the sheet
// marks the burn range. A class name each, set on the bar (index.html modBar): burn, cool, even, warm, hot, danger, wild.
export function heat(x, ease = 0.2) {
  if (!Number.isFinite(x)) return 'wild';
  if (x < ease) return 'burn';
  if (x < 1) return 'cool';
  if (x === 1) return 'even';
  if (x < 2) return 'warm';
  if (x < 5) return 'hot';
  if (x < 10) return 'danger';
  return 'wild';
}
// Where a total sits on the gauge, 0 (the floor) to 1 (the ceiling and past it): the burn range (floor to EASE) takes the first 12%, EASE
// to ×1 runs to 40% and ×1 to the ceiling the rest, both on a log scale, so ×2, ×5 and ×10 are each a visible move.
export function gaugeAt(x, { floor = -0.1, ease = 0.2, cap = 25 } = {}) {
  if (!Number.isFinite(x)) return 1;
  if (x <= floor) return 0;
  if (x < ease) return 0.12 * (x - floor) / (ease - floor);
  if (x < 1) return 0.12 + 0.28 * Math.log(x / ease) / Math.log(1 / ease);
  if (x >= cap) return 1;
  return 0.4 + 0.6 * Math.log(x) / Math.log(cap);
}

// Saved setups: lantern-presets (new key, round twenty), JSON of PRESETS slots, each null or { k, x }: k a ?knobs= string (mods/index.js
// knobs(), so it never holds a look or a theme), x the total when saved (shown on the slot; the price is read again on load).
export const PRESETS = 4;
const KNOBS = /^([0-9a-z]{2}){1,24}$/;
export function presetsOf(raw) {
  let v = raw;
  if (typeof raw === 'string') { try { v = JSON.parse(raw); } catch { v = null; } }
  const out = Array.from({ length: PRESETS }, () => null);
  if (!Array.isArray(v)) return out;
  for (let i = 0; i < PRESETS; i++) {
    const e = v[i];
    if (e && typeof e === 'object' && typeof e.k === 'string' && KNOBS.test(e.k)) out[i] = { k: e.k, x: Number.isFinite(Number(e.x)) ? Math.round(100 * Number(e.x)) / 100 : 1 };
  }
  return out;
}
export function presetPut(raw, slot, k, x) {
  const out = presetsOf(raw);
  if (!Number.isInteger(slot) || slot < 0 || slot >= PRESETS) return out;
  out[slot] = typeof k === 'string' && KNOBS.test(k) ? { k, x: Math.round(100 * Number(x)) / 100 || 0 } : null;
  return out;
}

// Surprise me (round seventeen) rolls into a band; round twenty rolls near the total already set, so a player who likes ×3 gets another
// ×3. A total inside the old band (×0.7 to ×2.5), nothing set, or a total under ×0.3: the old band.
export const rollBand = x => (Number.isFinite(x) && x >= 0.3 && (x < 0.7 || x > 2.5) ? [Math.round(100 * x / 1.35) / 100, Math.round(100 * x * 1.35) / 100] : [0.7, 2.5]);

// A step's name on the sheet, the night card and the chips (M: mods/index.js; t: words.js t in lang). A half step (Finer steps) is named
// by the two it sits between; else the module's label, a switch's on or off, ×n for an x code. Round twenty-two (owner: "Grip's Sure shows
// \"Sure x ...\" which is useless"): a name is never followed by a multiplier; a step Knob stretch adds past a named end is named with
// pluses (Sure+, Tame++).
// Turkish writes the percent sign first and a decimal comma: 40% is %40.
export const sayPct = (text, lang) => (lang === 'tr' ? String(text).replace(/(\d+(?:[.,]\d+)?)%/g, '%$1') : String(text));
export function stepName(M, id, code, lang, t) {
  const fmt = v => (lang === 'tr' ? sayPct(String(v).replace('.', ','), lang) : String(v));
  const h = M.halfOf(id, code); if (h) return t('halfStep', { a: stepName(M, id, h[0], lang, t), b: stepName(M, id, h[1], lang, t) });
  const m = M.byId[id], l = m.label?.(code);
  if (l) return typeof l === 'string' ? fmt(l) : l[lang] ?? l.en;
  if (M.SWITCH.includes(id)) return t(code === m.def ? 'optOff' : 'optOn');
  if (code === 'off') return t('optOff');
  return /^x[0-9.]+$/.test(code) ? `×${fmt(code.slice(1))}` : fmt(code);
}

// Round twenty-two (owner: "the list of modifiers (end screen or elsewhere) is just a text blurb, change that"): a pick as chips. items:
// [{ id, code, f }] (f the step's factor in the pick). The most extreme max steps show, furthest from ×1 first; the rest wait behind +N.
// pin: ids that always show (a nudged roll's moved knobs), ahead of the rest.
export function chipsPlan(items, max = 4, pin = []) {
  const far = (a, b) => Math.abs(Math.log(b.f)) - Math.abs(Math.log(a.f));
  const by = [...items].sort((a, b) => Number(pin.includes(b.id)) - Number(pin.includes(a.id)) || far(a, b));
  const cut = Math.max(max, by.filter(i => pin.includes(i.id)).length);
  return by.length <= cut + 1 ? { shown: by, rest: [] } : { shown: by.slice(0, cut), rest: by.slice(cut) };
}
// A step's short name for a chip: a half step as its two ends with one dash (×5.7–5.4, Sure–Sure+), not the row's "{a} to {b}".
export function chipName(M, id, code, lang, t) {
  const h = M.halfOf(id, code);
  if (!h) return stepName(M, id, code, lang, t);
  const a = stepName(M, id, h[0], lang, t), b = stepName(M, id, h[1], lang, t);
  return `${a}–${a.startsWith('×') ? b.replace(/^×/, '') : b}`;
}
export const chipTone = f => (f < 1 ? 'easy' : f > 1 ? 'hard' : 'even');
// The honest mark of a roll (finding C: every random roll at high nights totalled under ×0, and all 14 rolls at ×5 or more sank in
// seconds): burns (a total under ×0), long shot (the bot's check lasted under roll.js LONG_S), else pays. null when nothing is known.
export const rollMark = (x, lasted, longS = 8) => (!Number.isFinite(x) ? null : x < 0 ? 'burns' : Number.isFinite(lasted) && lasted < longS ? 'long' : 'pays');

// Round twenty-one: a roll's name from its total (words.js roll_<name>): under EASE it burns, then easy water, a coin flip, cursed, doomed.
export const rollName = (x, ease = 0.2) => (!Number.isFinite(x) ? 'doomed' : x < ease ? 'free' : x < 0.8 ? 'gentle' : x < 1.6 ? 'flip' : x < 5 ? 'cursed' : 'doomed');

// Icons: 24x24 line drawings in the text colour (stroke currentColor), drawn by the page; no font or emoji, so every platform shows the
// same mark. Each knob has its own; a knob without one gets the dial.
const P = {
  dial: '<circle cx="12" cy="12" r="8"/><path d="M12 12l4-4"/>',
  tide: '<path d="M2 9c3-3 5 3 8 0s5 3 8 0 3 0 4 1M2 15c3-3 5 3 8 0s5 3 8 0 3 0 4 1"/>',
  spark: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/>',
  duet: '<path d="M3 15l3 4h3l2-4zM13 15l2 4h3l3-4zM7 13q5 4 10 0"/>',
  gale: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h7"/>',
  moonless: '<path d="M15 4a8 8 0 1 0 5 13A7 7 0 0 1 15 4z"/>',
  drought: '<path d="M12 3l5 9-5 9-5-9z"/><path d="M4 20L20 4"/>',
  oneheart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  restless: '<circle cx="12" cy="13" r="5"/><path d="M3 9q-1 4 0 8M21 9q1 4 0 8M6 6q-2 1-2 3M18 6q2 1 2 3"/>',
  ice: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  skittish: '<path d="M12 8l3 4-3 4-3-4z"/><path d="M3 12h3M18 12h3M5 10l-2 2 2 2M19 10l2 2-2 2"/>',
  pace: '<path d="M4 6l6 6-6 6M12 6l6 6-6 6"/>',
  flame: '<path d="M12 21c-4 0-6-3-6-6 0-4 4-6 4-11 3 2 4 5 4 7 1-1 2-2 2-4 2 2 2 5 2 8 0 3-2 6-6 6z"/>',
  bare: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/><path d="M4 20L20 4"/>',
  field: '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/>',
  reach: '<path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4z"/>',
  hull: '<path d="M3 14h18l-3 5H6zM12 4v10M12 5l6 7h-6"/>',
  boulders: '<circle cx="8" cy="15" r="5"/><circle cx="17" cy="9" r="3"/><circle cx="18" cy="18" r="2"/>',
  trail: '<path d="M4 20c2-4 3-8 8-9s6-5 8-8" stroke-dasharray="2 3"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-2 0-3 3 0 4-1 3-3 3-5c0-4-4-7-9-7z"/><circle cx="8" cy="10" r="1"/><circle cx="12" cy="7" r="1"/><circle cx="16" cy="10" r="1"/>',
  chime: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/>',
  shape: '<path d="M9 4h6M10 4v2M14 4v2M7 6h10l-1 13H8z"/><path d="M12 10c-1 1.5-1.5 2.5 0 4 1.5-1.5 1-2.5 0-4z"/>',
  duck: '<path d="M4 15c0 3 3 5 8 5s8-2 8-5c-2 1-4 1-6 0 2-1 3-3 3-5a4 4 0 0 0-8 0c0 1 0 2 1 3-3 0-4 1-6 2z"/><path d="M7 9h-3"/>',
  flies: '<circle cx="6" cy="8" r="1.5"/><circle cx="16" cy="6" r="1.5"/><circle cx="11" cy="14" r="1.5"/><circle cx="19" cy="16" r="1.5"/><circle cx="5" cy="18" r="1.5"/>',
  echo: '<circle cx="6" cy="12" r="2"/><path d="M10 8a6 6 0 0 1 0 8M14 5a10 10 0 0 1 0 14M18 3a13 13 0 0 1 0 18"/>',
  ember: '<path d="M12 3l5 9-5 9-5-9z"/>',
  tint: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 20L20 4v16z" fill="currentColor" stroke="none" opacity=".45"/>',
  voice: '<path d="M2 12h2l2-5 3 10 3-14 3 14 3-10 2 5h2"/>',
  confetti: '<path d="M4 20l5-14 9 9z"/><path d="M14 4l1 2M19 6l-2 1M20 11h-2M15 9l3-3"/>',
  whale: '<path d="M3 13c0 4 4 6 9 6 6 0 9-3 9-7l-3-1c0 3-2 4-4 4-3 0-4-3-7-3-2 0-4 0-4 1z"/><path d="M18 11l2-4M18 11l3-2"/>',
  more: '<path d="M15 4a8 8 0 1 0 5 13A7 7 0 0 1 15 4z"/><path d="M18 2v6M15 5h6"/>',
  stretch: '<path d="M3 12h18M6 8l-4 4 4 4M18 8l4 4-4 4"/>',
  fine: '<path d="M3 17h18M5 17v-6M9 17v-3M13 17v-6M17 17v-3M21 17v-6"/>',
  cap: '<path d="M4 4h16M12 20V8M7 13l5-5 5 5"/>',
  floor: '<path d="M4 20h16M12 4v12M7 11l5 5 5-5"/>',
  wild: '<rect x="3" y="7" width="11" height="11" rx="2" transform="rotate(-12 8.5 12.5)"/><rect x="11" y="4" width="10" height="10" rx="2" transform="rotate(14 16 9)"/><circle cx="16" cy="9" r="1.1" fill="currentColor"/><circle cx="8.5" cy="12.5" r="1.1" fill="currentColor"/>',
  random: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/>',
  colour: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>',
  wire: '<path d="M4 4h16v16H4zM4 12h16M12 4v16M4 4l16 16"/>',
  pixel: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
  flip: '<path d="M12 3v18"/><path d="M9 7L4 12l5 5zM15 7l5 5-5 5z"/>',
  giant: '<path d="M4 10V4h6M20 14v6h-6M4 4l7 7M20 20l-7-7"/>',
  tiles: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  menuflip: '<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v4h-4"/>',
  font: '<path d="M5 20l7-16 7 16M8 14h8"/>',
  boatname: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8" r="1.5"/>',
  stars: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
  polite: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h8"/>',
  title: '<path d="M4 6V4h16v2M12 4v16M9 20h6"/>',
  theme: '<path d="M12 3a9 9 0 1 0 0 18V3z" fill="currentColor" stroke="none" opacity=".45"/><circle cx="12" cy="12" r="9"/>',
};
// The sheet's own buttons.
const B = {
  dice: '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.3" fill="currentColor"/>',
  save: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  list: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  tiles: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  clear: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v5h5"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.5"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  weird: '<path d="M4 20L15 9"/><path d="M15 3v3M18.5 4.5l-2 2M21 9h-3M18.5 13.5l-2-2M12 4.5l2 2"/><path d="M20 20h-6"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  burns: '<path d="M12 21c-4 0-6-3-6-6 0-4 4-6 4-11 3 2 4 5 4 7 1-1 2-2 2-4 2 2 2 5 2 8 0 3-2 6-6 6z"/><path d="M4 20L20 4"/>',
  pays: '<path d="M12 3l5 9-5 9-5-9z"/><path d="M17 5h4M19 3v4"/>',
  long: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
  dawn: '<path d="M3 18h18M7 18a5 5 0 0 1 10 0"/><path d="M12 6v3M5.6 10.6l2 2M18.4 10.6l-2 2"/>',
  sink: '<path d="M3 15c3 2 6 2 9 0s6-2 9 0"/><path d="M12 3v8M8 8l4 4 4-4"/>',
};
const svg = d => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
export const icon = id => svg(P[id] ?? P.dial);
export const button = id => svg(B[id]);
export const hasIcon = id => Object.hasOwn(P, id);
