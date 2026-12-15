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
/* With ?keys=1 the line is on for long stretches: it sits at the top, smaller and see-through, clear of Next, Again and Menu. */
.kit-keys.assist { bottom: auto; top: calc(4px + env(safe-area-inset-top)); font-size: 12px; padding: 3px 10px; background: #000a; }
.kit-key-board:focus-visible { outline: 3px solid #fff; outline-offset: -3px; box-shadow: inset 0 0 0 6px #0a0806cc; }`;
let styled = false;
const boards = [];

// ?keys=1 on any page (docs/agent-play.md): for a player or an agent that drives the game by keys but focuses with a click.
// The board counts as keyboard-focused whenever it has focus, so the ring and the key line show; and a board on top takes
// focus when nothing else has it, after any click and at load. Off by default: touch and mouse play look as before.
let assist = false;
try { assist = new URLSearchParams(location.search).get('keys') === '1'; } catch { /* no location: a test or a worker */ }
export const keyAssist = () => assist;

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
