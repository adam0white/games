// Keyboard play on a canvas board: a focusable board outlined while it has keyboard focus, a ring the game draws on the item or cell in reach, and the keys
// written where the player sees them while the board has keyboard focus.
//   const tip = keyBoard(canvas, () => word('keys'));   // tabindex 0; a line at the foot of the screen while it has keyboard focus
//   tip.update()            // after a language change
//   keyFocus(canvas)        // true while the board has focus from the keyboard (not from a click or a tap), so touch play looks as before
//   arrow(e)                // [dx, dy] for an arrow key, else null
//   nearest(points, from, [dx, dy])   // the index of the point nearest `from` in that direction (a cone of 60 degrees each side; if it is empty, anything on that side), or -1
//   ring(ctx, x, y, r)      // the focus ring: white over a dark edge, readable on light and dark boards
// A game's key handler still returns early on onControl(e) (pause.js) and never takes Tab.
// When a button pressed from the keyboard (Enter or Space on Play, Resume, Again) hides itself and the board is on top, the board
// takes focus, without scrolling. Before, focus fell to the page, and the next Tab could leave the page, which pauses the game.
// A tap or a click never moves focus, and neither does a button that keeps its focus, an open dialog or a text field.
const CSS = `.kit-keys { position: fixed; left: 50%; bottom: calc(10px + env(safe-area-inset-bottom)); transform: translateX(-50%); max-width: min(92vw, 520px);
  padding: 6px 12px; border-radius: 10px; background: #000c; color: #fff; font: 600 14px/1.35 system-ui, sans-serif; text-align: center;
  pointer-events: none; z-index: 50; display: none; }
.kit-keys.on { display: block; }
/* Two lines at once (the game's and a focused board's, as in Borrowed Time's gallery): the board's, which comes later, shows. */
.kit-keys.assist.on:has(~ .kit-keys.assist.on) { display: none; }
/* With ?keys=1 the line is on for long stretches: it sits at the top, smaller and see-through, clear of Next, Again and Menu. */
.kit-keys.assist { bottom: auto; top: calc(4px + env(safe-area-inset-top)); left: 0; right: 0; width: fit-content; margin: 0 auto; transform: none; font-size: 12px; padding: 3px 10px; background: #000a; }
/* It covers readouts at the top (titles, counts, bars: 2026-12-15 playtest), so it goes after 7 seconds (15 until later that day). The ? key brings it back. */
.kit-keys.assist.on { animation: kit-keys-rest .6s 7s forwards; }
@keyframes kit-keys-rest { to { opacity: 0; visibility: hidden; } }
.kit-key-board:focus-visible { outline: 3px solid #fff; outline-offset: -3px; box-shadow: inset 0 0 0 6px #0a0806cc; }`;
let styled = false;
const boards = [];

// ?keys=1 on any page (docs/agent-play.md): for a player or an agent that drives the game by keys but focuses with a click.
// The board counts as keyboard-focused whenever it has focus, so the ring and the key line show; and a board on top takes
// focus when nothing else has it, after any click and at load. Off by default: touch and mouse play look as before.
let assist = false;
try { assist = new URLSearchParams(location.search).get('keys') === '1'; } catch { /* no location: a test or a worker */ }
export const keyAssist = () => assist;

// With ?keys=1 the ? key shows every key line again for another 7 seconds (the line's rest animation starts over).
if (assist && typeof addEventListener === 'function') addEventListener('keydown', e => {
  if (e.key !== '?' || (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
  for (const tip of document.querySelectorAll('.kit-keys.assist.on')) { tip.style.animation = 'none'; void tip.offsetWidth; tip.style.animation = ''; }
});

// With ?keys=1 a held arrow repeats by itself, about 16 times a second after a quarter second. A real keyboard repeats
// through the system; a driven browser sends one keydown for a held key, so a held arrow moved one step and stopped
// (2026-12-15 playtest: Night Flock, Night Vine, Carbon Cabinet). The system's own repeats are dropped, so nothing doubles.
if (assist && typeof addEventListener === 'function') {
  const held = new Map();
  const stop = key => { const h = held.get(key); if (h) { clearTimeout(h.wait); clearInterval(h.tick); held.delete(key); } };
  const typing = el => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  addEventListener('keydown', e => {
    if (!e.key.startsWith('Arrow') || typing(e.target)) return;
    if (!e.isTrusted) return;
    if (e.repeat) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    stop(e.key);
    const { key, code, shiftKey, target } = e, h = {};
    const again = () => { if (target.isConnected) target.dispatchEvent(new KeyboardEvent('keydown', { key, code, shiftKey, repeat: true, bubbles: true, cancelable: true })); else stop(key); };
    h.wait = setTimeout(() => { h.tick = setInterval(again, 60); }, 250);
    held.set(key, h);
  }, true);
  addEventListener('keyup', e => stop(e.key), true);
  addEventListener('blur', () => { for (const key of [...held.keys()]) stop(key); });
}

// With ?keys=1 Enter presses the main button on screen (Play, Resume, Next, Again, Rematch) when no control has focus and the
// game did not use the press. After a mouse click focus is on the page, so Enter did nothing on most menus and cards
// (2026-12-15 playtest). The button must be in view both before the press and after the game has seen it.
const MAIN = '#resume, #play, #next, #again, #rematch, button.main, button.primary, button[data-main]'; // data-main: a game's own mark
export const mainButton = () => [...document.querySelectorAll(MAIN)].find(b => !b.disabled && onTop(b)) ?? null;
if (assist && typeof addEventListener === 'function') addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.repeat || e.target?.closest?.('button, a, input, select, textarea, summary')) return;
  const b = mainButton();
  if (b) setTimeout(() => { if (!e.defaultPrevented && mainButton() === b) b.click(); });
});

// Keys on a result card, one rule for every game. `main` gives the card's main button while the card is up, else null.
//   const card = cardKeys(() => screen === 'end' ? $('next') : null);   card.shown() when the card opens
// For `quiet` ms after it opens, Enter and Space do nothing: a press meant for the board used to skip the card (2026-12-15
// playtest, Night Sand); a Space tapped again in that time starts it over, up to three times as long, because Space is a play
// key and a player still tapping has not seen the card. After that Enter presses the main button when focus is on no control; Space is left to the game.
export function cardKeys(main, { quiet = 700 } = {}) {
  let at = -Infinity, opened = at, eaten = false;
  const stop = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const b = main(); if (!b) return;
    if (Date.now() - at < quiet || (e.repeat && eaten)) {
      if (e.key === ' ' && !e.repeat) at = Math.max(at, Math.min(Date.now(), opened + quiet * 2));
      eaten = true; stop(e); return;
    }
    eaten = false;
    if (e.key === 'Enter' && !e.repeat && !e.target.closest?.('button, a, input, select, textarea, summary')) { stop(e); b.click(); }
  }, true);
  addEventListener('keyup', e => { if (eaten && (e.key === 'Enter' || e.key === ' ')) { eaten = false; if (main()) stop(e); } }, true); // play has the key back once the card is gone
  return { shown() { at = opened = Date.now(); } };
}

// A game's result card (won, lost, over) for keyboard and screen-reader players; a game opts in, card by card:
//   const result = resultCard('end', () => screen === 'end' ? $('next') : null, { title: ['endTitle'], text: ['endLine'] });
//   result.shown()          // when play ends, not when the player comes back to the card from the album or a picture
// The keys follow cardKeys. When its quiet time is over the main button takes focus, without scrolling, unless the player is
// already on a control, the card is gone or a dialog is over it. The card is named by its title and described by the lines
// that are shown, so a screen reader has the result to read before the button. A key still held from play never presses it.
const CONTROL = 'button, a, input, select, textarea, summary, [contenteditable]';
const visible = el => el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : el.getClientRects().length > 0;
const noRepeat = e => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); }; // a held Tab or arrow still moves
export function resultCard(id, main, { title = [], text = [], quiet = 700 } = {}) {
  const button = () => {
    const b = main();
    if (!b || b.hidden || b.disabled || !visible(b)) return null;
    return [...document.querySelectorAll('dialog[open], [aria-modal="true"]')].some(d => visible(d) && !d.contains(b)) ? null : b;
  };
  let keys = null, timer = 0, named = false;
  return { shown() {
    // It listens from the first card on, behind the lab recorder, so the presses it keeps from the game are still recorded.
    keys ??= cardKeys(button, { quiet });
    keys.shown();
    const card = document.getElementById(id);
    if (!button()) { // no main button on this one (a won Sling daily): no focus, and not the last card's words either
      if (named) for (const name of ['aria-labelledby', 'aria-describedby']) card.removeAttribute(name);
      return;
    }
    named = true;
    if (!card.hasAttribute('role')) card.setAttribute('role', 'dialog');
    for (const [name, ids] of [['aria-labelledby', title], ['aria-describedby', text]]) {
      const said = ids.filter(i => { const el = document.getElementById(i); return visible(el) && (el.textContent.trim() || el.hasAttribute('aria-label')); });
      if (said.length) card.setAttribute(name, said.join(' ')); else card.removeAttribute(name);
    }
    clearTimeout(timer);
    timer = setTimeout(() => {
      const b = button();
      if (!b || !(lost() || !document.activeElement.closest(CONTROL))) return;
      b.addEventListener('keydown', noRepeat); // the same function each time, so it is added once
      b.focus({ preventScroll: true });
    }, quiet);
  } };
}

export const keyFocus = el => document.activeElement === el && (assist || el.matches(':focus-visible'));

// The board the player now sees: shown, and the top element at its centre (no menu or card over it).
function onTop(el) {
  if (!el.isConnected || !(el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : el.getClientRects().length)) return false;
  const r = el.getBoundingClientRect(), at = (fx, fy) => { const hit = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy); return !!hit && (hit === el || el.contains(hit)); };
  // With ?keys=1 a card over the middle of the board (Night Flock's "New tonight") does not hide it: three of the four
  // quarter points are enough. A menu or a pause card covers them all.
  return at(.5, .5) || (assist && [[.25, .25], [.75, .25], [.25, .75], [.75, .75]].filter(q => at(...q)).length >= 3);
}
const lost = () => { const a = document.activeElement; return !a || a === document.body || a === document.documentElement || !a.isConnected || !(a.checkVisibility ? a.checkVisibility({ visibilityProperty: true }) : a.getClientRects().length); };
function afterKeyPress(e) {
  if (!assist && (e.detail !== 0 || !e.target?.closest?.('button, [role=button], input[type=button], input[type=submit]'))) return; // a tap or a click: detail 1
  let tries = 0;
  const look = () => {
    if (!lost() || document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])')) return;
    const board = boards.find(onTop);
    if (board) board.focus({ preventScroll: true });
    else if (++tries < (assist ? 300 : 12)) requestAnimationFrame(look); // a screen that closes on the next frames (with ?keys=1: an intro that covers the board for seconds, as Night Flock's does)
  };
  requestAnimationFrame(() => requestAnimationFrame(look));
}

export function keyBoard(el, text) {
  if (!styled) { const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); styled = true; document.addEventListener('click', afterKeyPress, true); }
  boards.push(el);
  el.tabIndex = 0; el.classList.add('kit-key-board');
  const tip = document.createElement('p'); tip.className = assist ? 'kit-keys assist' : 'kit-keys'; tip.setAttribute('aria-hidden', 'true'); document.body.append(tip);
  const update = () => { tip.textContent = text(); el.setAttribute('aria-description', tip.textContent); };
  const show = () => tip.classList.toggle('on', keyFocus(el));
  el.addEventListener('focus', () => requestAnimationFrame(show));
  el.addEventListener('blur', show);
  update();
  if (assist) { let tries = 0; const first = () => { if (onTop(el) && lost()) el.focus({ preventScroll: true }); else if (++tries < 120) requestAnimationFrame(first); }; requestAnimationFrame(first); }
  return { update, el: tip };
}

// For a game with its own key handling (no keyBoard): with ?keys=1 its key line shows at the foot of the screen all the
// time, so a keyboard player or an agent can read the keys without a screen reader. Without the switch it does nothing.
//   const line = keyLine(() => t('keys'));   line.update() after a language change
export function keyLine(text) {
  if (!assist) return { update() {} };
  if (!styled) { const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); styled = true; document.addEventListener('click', afterKeyPress, true); }
  const tip = document.createElement('p'); tip.className = 'kit-keys assist on'; tip.setAttribute('aria-hidden', 'true'); document.body.append(tip);
  const update = () => { tip.textContent = text(); };
  update();
  return { update, el: tip };
}

export const arrow = e => ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] })[e.key] ?? null;

export function nearest(points, from, [dx, dy]) {
  const o = points[from]; let best = -1, bd = Infinity;
  if (!o) return points.length ? 0 : -1;
  // First the cone; if no point lies in it, any point at all on that side (2026-12-15 playtest: in Grapevine, villagers on
  // steep diagonals could not be reached by Left and Right, and the village could not be finished by keys).
  for (const cone of [0.5, 0.05]) {
    points.forEach((p, i) => {
      if (i === from || !p) return;
      const vx = p.x - o.x, vy = p.y - o.y, along = vx * dx + vy * dy, d = Math.hypot(vx, vy);
      if (along <= 0 || along < d * cone) return;
      const score = d + 2 * Math.abs(vx * dy - vy * dx);
      if (score < bd) { bd = score; best = i; }
    });
    if (best >= 0) break;
  }
  return best;
}

export function ring(ctx, x, y, r) {
  ctx.save();
  for (const [col, w] of [['rgba(10, 8, 6, 0.9)', 6], ['#fff', 3]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
}
