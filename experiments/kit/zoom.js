// No zoom on a game page (tester t1, note #74). Kept for a page already open (kit rule 4); since 2026-12-02 every game page outside Exile calls
// playZoom() below instead, and scripts/zoom.test.mjs fails on a noZoom() call or a viewport cap.
// A phone zooms in on a double tap or a pinch. iOS Safari ignores user-scalable=no,
// and a page whose body has touch-action: none then cannot be pinched back out: the only way out was to close the tab.
//   noZoom()   call once, from a page
// It does four things. The viewport meta gets minimum-scale=1 and maximum-scale=1. Every element without its own touch-action
// gets manipulation, which turns off double-tap zoom (a zero-specificity rule, so a game's own touch-action wins; canvas keeps none).
// A pinch (iOS gesture events), a double tap on anything that is not a control, and dblclick have their default cancelled.
// And if the page is zoomed anyway, setting the viewport again asks the browser to return to scale 1.
// Not verified on a real phone: emulated browsers do not zoom on a double tap.
export function noZoom() {
  if (window.__noZoom) return; window.__noZoom = true;
  let meta = document.querySelector('meta[name="viewport"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'viewport'; document.head.append(meta); }
  const keep = (meta.content || 'width=device-width, initial-scale=1').split(',').map(p => p.trim()).filter(p => p && !/^(minimum|maximum)-scale=/.test(p));
  const fixed = [...keep, 'minimum-scale=1', 'maximum-scale=1'].join(', ');
  meta.content = fixed;
  const style = document.createElement('style');
  style.textContent = ':where(*:not(canvas)) { touch-action: manipulation; } :where(canvas) { touch-action: none; }';
  document.head.prepend(style); // first, so the page's own rules come after it
  const stop = e => e.preventDefault();
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, stop, { passive: false });
  document.addEventListener('dblclick', stop, { passive: false });
  let lastEnd = 0;
  document.addEventListener('touchend', e => {
    const now = e.timeStamp, control = e.target.closest?.('button, a, input, select, textarea, label, summary');
    if (now - lastEnd < 350 && !control && e.cancelable) e.preventDefault(); // the second tap of a double tap
    lastEnd = now;
  }, { passive: false });
  const vv = window.visualViewport;
  if (vv) vv.addEventListener('resize', () => { if (vv.scale > 1.01) { meta.content = fixed + ' '; meta.content = fixed; } });
}

// Zoom for menus and text, none on the play surface (WCAG 1.4.4, 2026-11-30). Replaces noZoom() on pages that call this instead.
//   playZoom({ surface })   call once, from a page; surface: a selector for the play surface (default 'canvas'), or null for a
//                           page with no play surface (a page of words, or a game played by taps on buttons): all of it zooms
// The viewport meta loses maximum-scale and user-scalable=no, so a pinch on a menu, a card or text zooms the page.
// Every element without its own touch-action gets manipulation (pinch and pan, no double-tap zoom); the play surface gets none, so a
// pinch or a double tap there steers the game and never zooms. The page itself must not set touch-action: none on html or body:
// a pinch needs every ancestor to allow it. A pinch that starts on the play surface (iOS gesture events) has its default cancelled,
// and so does dblclick and the second tap of a double tap on anything that is not a control.
// Note #74 (a zoomed page with a full-screen play surface cannot be pinched back out): the first touch on the play surface while the
// page is zoomed caps the viewport at scale 1 for a moment, which returns the page to scale 1, then lifts the cap again.
// Not verified on a real phone: emulated WebKit does not zoom; emulated Chromium does (CDP pinch).
// tapControls can name a menu widget, such as a map with clickable places.
// Keep its first tap when it follows the button that just opened the menu.
export function playZoom({ surface = 'canvas', tapControls = '' } = {}) {
  if (window.__playZoom) return; window.__playZoom = true;
  let meta = document.querySelector('meta[name="viewport"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'viewport'; document.head.append(meta); }
  const open = (meta.content || 'width=device-width, initial-scale=1').split(',').map(p => p.trim())
    .filter(p => p && !/^(maximum-scale|user-scalable)=/.test(p)).join(', ');
  meta.content = open;
  const style = document.createElement('style');
  style.textContent = `:where(*) { touch-action: manipulation; }` + (surface ? ` :where(${surface}) { touch-action: none; }` : '');
  document.head.prepend(style); // first, so the page's own rules come after it
  const onSurface = e => !!(surface && e.target?.closest?.(surface));
  const stop = e => { if (onSurface(e)) e.preventDefault(); };
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, stop, { passive: false });
  document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
  const controls = 'button, a, input, select, textarea, label, summary' + (tapControls ? ', ' + tapControls : '');
  let lastEnd = 0;
  document.addEventListener('touchend', e => {
    const now = e.timeStamp, control = e.target.closest?.(controls);
    if (now - lastEnd < 350 && !control && e.cancelable) e.preventDefault(); // the second tap of a double tap
    lastEnd = now;
  }, { passive: false });
  const vv = window.visualViewport;
  let capped = 0;
  const lift = () => { if (!capped) return; clearTimeout(capped); capped = 0; meta.content = open; };
  vv?.addEventListener('resize', () => { if (vv.scale <= 1.01) lift(); }); // lifted once the page is back at scale 1, a slow frame or not
  document.addEventListener('pointerdown', e => {
    if (!vv || vv.scale <= 1.01 || capped || !onSurface(e)) return;
    meta.content = open + ', maximum-scale=1';
    // Chromium applies a changed cap at the next layout; a page that only paints a canvas may not lay out again, so ask for one.
    const b = document.body.style, was = b.paddingTop; b.paddingTop = '1px'; void document.body.offsetHeight;
    requestAnimationFrame(() => { b.paddingTop = was; });
    capped = setTimeout(lift, 3000); // and in any case after 3 s, so a browser that ignores the cap is not left capped
  }, { capture: true });
}
