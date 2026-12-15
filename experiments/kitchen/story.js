// The story: beats shown at the start of a day, missions they open, and one daily special.
// Rules only, no DOM, so bots.mjs can check them. Data is in story/beats.json and story/specials.json.
// Save shape (added to kitchen-save, never renamed): save.story = { seen: [beatId], open: [mission], done: [missionId], choice: {beatId: optionId}, special: {day, id, text, goal, n, pay, got, paid} }

export const DAY_INCOME = [28, 55, 100, 180, 300, 450, 620, 800, 1000, 1250, 1500];
// Goal types the game can count today. A mission of another type (the action wheel) waits until the game can count it.
export const COUNTABLE = new Set(['serve', 'clean_catch', 'perfect_cook', 'coins', 'tips', 'no_extra_day', 'dish', 'quick_serve', 'wheel_use']);

export function state(save) {
  save.story ??= { seen: [], open: [], done: [], choice: {} };
  const s = save.story; s.seen ??= []; s.open ??= []; s.done ??= []; s.choice ??= {};
  return s;
}

// The beats to show before today's first guest, in order. A beat is due on its rank's day (days counted from 1 at each
// rank), or any time later. Missed plot beats ("spine") still show after a quick rank-up; missed side beats are skipped.
export function due(save, beats) {
  const s = state(save), today = (save.dayAtTier ?? 0) + 1;
  const out = [];
  for (const b of beats) {
    if (b.choice ? b.choice.some(c => c.id === s.choice[b.id]) : s.seen.includes(b.id)) continue;
    const reached = save.tier > b.rank || (save.tier === b.rank && today >= b.day);
    if (!reached) continue;
    if (b.rank < save.tier && !b.spine) { s.seen.push(b.id); continue; }
    out.push(b);
  }
  // Older first; cap a day at three cards so the kitchen opens quickly. The rest wait for tomorrow.
  out.sort((a, b) => a.rank - b.rank || a.day - b.day);
  const cards = out.filter(b => b.kind !== 'toast').slice(0, 3), toasts = out.filter(b => b.kind === 'toast').slice(0, 2);
  return { cards, toasts };
}

// Mark a beat as seen and open its mission (if the game can count it and the mission is new).
export function see(save, b) {
  const s = state(save);
  if (!s.seen.includes(b.id)) s.seen.push(b.id);
  const m = b.mission;
  if (!m || s.done.includes(m.id) || s.open.some(o => o.id === m.id)) return null;
  if (!COUNTABLE.has(m.goal.type)) return null;
  const o = { id: m.id, text: m.text, goal: { ...m.goal }, reward: b.reward ?? 0, got: 0, ...(m.needsMood ? { needsMood: m.needsMood } : {}) };
  s.open.push(o);
  return o;
}

// Missions of beats already seen that were skipped because the game could not count them yet (wheel missions before
// the wheel existed): open them now. Missions already done are left alone. An open mission saved under an older
// definition takes the current goal and mood, and keeps its progress.
export function reopen(save, beats) {
  const s = state(save), out = [];
  for (const o of s.open) { const m = beats.find(b => b.mission?.id === o.id)?.mission; if (!m || !COUNTABLE.has(m.goal.type)) continue; o.goal = { ...m.goal }; if (m.needsMood) o.needsMood = m.needsMood; else delete o.needsMood; }
  for (const b of beats) if (s.seen.includes(b.id) && b.mission && COUNTABLE.has(b.mission.goal.type)) {
    const o = see(save, b); if (o) out.push(o);
  }
  return out;
}
// The missions today's cards will open (cards: story.due's cards), so the day plan can serve them too.
const opening = (save, cards) => { const s = state(save); return cards.map(b => b.mission).filter(m => m && COUNTABLE.has(m.goal?.type) && !s.done.includes(m.id) && !s.open.some(o => o.id === m.id)); };
// Moods the open missions, and the ones today's cards open, need on today's guests.
export const wantedMoods = (save, cards = []) => [...state(save).open, ...opening(save, cards)].filter(o => o.needsMood).map(o => o.needsMood);

// Dishes the open missions and today's special ask for: the day plan serves each at least once if it is on the menu.
export function wantedDishes(save, cards = []) {
  const s = state(save), out = [];
  for (const o of [...s.open, ...opening(save, cards)]) if (o.goal.type === 'dish') out.push(o.goal.dish);
  if (s.special?.day === save.day && s.special.goal.type === 'dish') for (let i = 0; i < s.special.n; i++) out.push(s.special.goal.dish);
  return out;
}
export function forceDishes(plan, dishes, menu) {
  const out = plan.map(p => ({ ...p }));
  const missing = new Map(), slots = [];
  for (const d of dishes) if (menu.includes(d)) missing.set(d, (missing.get(d) ?? 0) + 1);
  for (const [i, { recipe }] of out.entries()) {
    const count = missing.get(recipe) ?? 0;
    if (count > 0) missing.set(recipe, count - 1);
    else slots.push(i);
  }
  // Spread new orders through odd slots first, then fill the gaps, leaving the first guest until last.
  slots.sort((a, b) => b % 2 - a % 2 || (a || out.length) - (b || out.length));
  let slot = 0;
  for (const [d, count] of missing) for (let n = 0; n < count && slot < slots.length; n++) out[slots[slot++]].recipe = d;
  return out;
}

// Today's special: one a day, picked by the day's seed from the specials allowed at this rank.
export function pickSpecial(save, specials, menu, seed) {
  const s = state(save);
  if (s.special?.day === save.day) return s.special;
  const ok = specials.filter(x => (x.minRank ?? 0) <= save.tier && (x.maxRank ?? 99) >= save.tier && COUNTABLE.has(x.goal.type));
  if (!ok.length) return (s.special = null);
  const x = ok[seed % ok.length];
  const nArr = x.nPerRank ?? [x.goal.n];
  const n = typeof x.goal.n === 'number' ? x.goal.n : Math.round(nArr[Math.min(save.tier, nArr.length - 1)]);
  const dish = x.goal.type === 'dish' ? menu[(seed >>> 3) % menu.length] : null;
  const pay = Math.max(5, Math.round((x.pay ?? 0.5) * DAY_INCOME[Math.min(save.tier, DAY_INCOME.length - 1)]));
  s.special = { day: save.day, id: x.id, textTpl: x.text, goal: { ...x.goal, n, dish }, n, pay, got: 0, paid: false };
  return s.special;
}

// Count one game event toward the open missions and today's special. Returns the missions finished by it.
// Events: { type: 'serve', recipe, stars, tip, coins, quick, who } | { type: 'catch', clean } | { type: 'dayEnd', extras, served } | { type: 'wheel', action, mood, who }
// A goal with then: 'serve' ("Fridge, then feed") pays when the guest the action was used on is served: the action only arms it.
export function count(save, ev) {
  const s = state(save), done = [];
  const add = (goal, got) => {
    switch (goal.type) {
      case 'serve': return ev.type === 'serve' ? got + 1 : got;
      case 'dish': return ev.type === 'serve' && ev.recipe === goal.dish ? got + 1 : got;
      case 'perfect_cook': return ev.type === 'serve' && ev.stars >= 3 ? got + 1 : got;
      case 'quick_serve': return ev.type === 'serve' && ev.quick ? got + 1 : got;
      case 'tips': return ev.type === 'serve' ? got + (ev.tip ?? 0) : got;
      case 'coins': return ev.type === 'serve' ? got + (ev.coins ?? 0) : got;
      case 'clean_catch': return ev.type === 'catch' && ev.clean ? got + 1 : got;
      case 'no_extra_day': return ev.type === 'dayEnd' && ev.extras === 0 && (ev.served ?? 1) > 0 ? got + 1 : got;   // a day that fed nobody is not a tidy day
      case 'wheel_use': return ev.type === 'wheel' && (!goal.action || ev.action === goal.action) ? got + 1 : got;
      default: return got;
    }
  };
  for (const o of s.open) {
    if (o.goal.then === 'serve') {
      if (ev.type === 'wheel' && ev.who != null && add(o.goal, 0) > 0 && (!o.needsMood || ev.mood === o.needsMood)) o.armed = ev.who;
      else if (ev.type === 'serve' && ev.who != null && o.armed === ev.who) { o.got++; delete o.armed; }
      if (o.got >= (o.goal.n ?? 1)) done.push(o);
      continue;
    }
    if (o.needsMood && ev.type === 'wheel' && ev.mood !== o.needsMood) continue;   // a Wheel mission for a moody guest counts only on one
    o.got = add(o.goal, o.got);
    if (o.got >= (o.goal.n ?? 1)) done.push(o);
  }
  for (const o of done) { s.open = s.open.filter(x => x !== o); s.done.push(o.id); save.coins += o.reward; }
  const sp = s.special;
  if (sp && sp.day === save.day && !sp.paid) {
    sp.got = add(sp.goal, sp.got);
    if (sp.got >= sp.n) { sp.paid = true; save.coins += sp.pay; done.push({ id: 'special:' + sp.id, text: specialText(sp), reward: sp.pay, special: true }); }
  }
  return done;
}
// A new run (a day begun) starts with no "then feed" mission armed: the guest it was armed on is gone.
export function disarm(save) { for (const o of state(save).open) delete o.armed; }
export const specialText = (sp, dishName = d => d) => sp.textTpl.replace('{n}', sp.n).replace('{dish}', sp.goal.dish ? dishName(sp.goal.dish) : '');
// Keep only well-formed parts of a stored story (it lives in localStorage, so it can be edited or broken).
const num = v => typeof v === 'number' && Number.isFinite(v);
const goalOk = g => g && typeof g === 'object' && COUNTABLE.has(g.type) && (g.n === undefined || num(g.n)) && (g.dish == null || typeof g.dish === 'string') && (g.action == null || typeof g.action === 'string') && (g.then == null || g.then === 'serve');
export function clean(st) {
  if (!st || typeof st !== 'object' || !Array.isArray(st.seen)) return null;
  const strs = a => Array.isArray(a) ? a.filter(x => typeof x === 'string') : [];
  const choice = {}; if (st.choice && typeof st.choice === 'object') for (const [k, v] of Object.entries(st.choice)) if (typeof v === 'string') choice[k] = v;
  const open = (Array.isArray(st.open) ? st.open : []).filter(o => o && typeof o === 'object' && typeof o.id === 'string' && typeof o.text === 'string' && num(o.got) && num(o.reward) && goalOk(o.goal) && (o.needsMood == null || typeof o.needsMood === 'string')).map(({ armed, ...o }) => o);   // an armed guest belonged to a run that is over
  const sp = st.special; const spOk = sp && typeof sp === 'object' && num(sp.day) && typeof sp.id === 'string' && typeof sp.textTpl === 'string' && goalOk(sp.goal) && num(sp.n) && num(sp.pay) && num(sp.got) && typeof sp.paid === 'boolean';
  return { ...st, seen: strs(st.seen), done: strs(st.done), open, choice, special: spOk ? sp : null };
}
export const progress = o => `${Math.min(o.got, o.goal.n ?? 1)}/${o.goal.n ?? 1}`;
