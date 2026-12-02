// Keyboard play on a canvas board: a focusable board outlined while it has keyboard focus, a ring the game draws on the item or cell in reach, and the keys
// written where the player sees them while the board has keyboard focus.
//   const tip = keyBoard(canvas, () => word('keys'));   // tabindex 0; a line at the foot of the screen while it has keyboard focus
//   tip.update()            // after a language change
//   keyFocus(canvas)        // true while the board has focus from the keyboard (not from a click or a tap), so touch play looks as before
//   arrow(e)                // [dx, dy] for an arrow key, else null
//   nearest(points, from, [dx, dy])   // the index of the point nearest `from` in that direction (a cone of 60 degrees each side), or -1
//   ring(ctx, x, y, r)      // the focus ring: white over a dark edge, readable on light and dark boards
// A game's key handler still returns early on onControl(e) (pause.js) and never takes Tab.
const CSS = `.kit-keys { position: fixed; left: 50%; bottom: calc(10px + env(safe-area-inset-bottom)); transform: translateX(-50%); max-width: min(92vw, 520px);
  padding: 6px 12px; border-radius: 10px; background: #000c; color: #fff; font: 600 14px/1.35 system-ui, sans-serif; text-align: center;
  pointer-events: none; z-index: 50; display: none; }
.kit-keys.on { display: block; }
.kit-key-board:focus-visible { outline: 3px solid #fff; outline-offset: -3px; box-shadow: inset 0 0 0 6px #0a0806cc; }`;
let styled = false;

export const keyFocus = el => document.activeElement === el && el.matches(':focus-visible');

export function keyBoard(el, text) {
  if (!styled) { const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); styled = true; }
  el.tabIndex = 0; el.classList.add('kit-key-board');
  const tip = document.createElement('p'); tip.className = 'kit-keys'; tip.setAttribute('aria-hidden', 'true'); document.body.append(tip);
  const update = () => { tip.textContent = text(); el.setAttribute('aria-description', tip.textContent); };
  const show = () => tip.classList.toggle('on', keyFocus(el));
  el.addEventListener('focus', () => requestAnimationFrame(show));
  el.addEventListener('blur', show);
  update();
  return { update, el: tip };
}

export const arrow = e => ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] })[e.key] ?? null;

export function nearest(points, from, [dx, dy]) {
  const o = points[from]; let best = -1, bd = Infinity;
  if (!o) return points.length ? 0 : -1;
  points.forEach((p, i) => {
    if (i === from || !p) return;
    const vx = p.x - o.x, vy = p.y - o.y, along = vx * dx + vy * dy, d = Math.hypot(vx, vy);
    if (along <= 0 || along < d * 0.5) return;
    const score = d + 2 * Math.abs(vx * dy - vy * dx);
    if (score < bd) { bd = score; best = i; }
  });
  return best;
}

export function ring(ctx, x, y, r) {
  ctx.save();
  for (const [col, w] of [['rgba(10, 8, 6, 0.9)', 6], ['#fff', 3]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
}
