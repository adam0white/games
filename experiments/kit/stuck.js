// Help for a player who has been on one level a long time: first a hint, then a way past (beads lab-f5ta; a blind
// playtest of Splitlight on 2026-12-14 spent 5 minutes on one plate and found no hint or skip anywhere).
//
//   import { stuck } from '../kit/stuck.js';
//   const aid = stuck(el('aid'), {
//     hintAfter: 60, skipAfter: 120,                 seconds of play on this level before each is offered on the page
//     words: () => ({ hint: 'Hint', skip: 'Skip plate', hintOn: 'Hint shown' }),   asked at each draw, so a language switch follows
//     canHint: () => mode === 'plates',              false: no hint is offered (a daily)
//     canSkip: () => mode === 'plates' && !last,     false: no skip is offered (a daily, the last level)
//     onHint() { ... }, onSkip() { ... },            the game shows its hint, or opens the next level
//     rec,                                           the game's lab(slug) recorder: each use is one event (below)
//     info: () => ({ level }),                       what to put on that event
//   });
//   aid.level(id)        a new level is on screen: the clock restarts, the hint is put away. The same id again (a restart of
//                        the level) keeps the clock and the hint: a restart is not a way to lose help already earned.
//   aid.tick(seconds)    seconds of play just spent on this level; the game calls it only while the level is in play
//   aid.buttons(el)      a second pair of buttons, always offered (a pause card). Returns its redraw function.
//   aid.draw()           redraw every pair (after a language switch or a change to what canHint / canSkip answer)
//   aid.hinted           true once the hint was used on this level
//   aid.seconds          play time on this level so far
//
// What the player sees: nothing until `hintAfter`; then a Hint button in `el`; then, at `skipAfter`, a Skip button
// beside it. Pressing Hint calls onHint once and the button reads `hintOn` (disabled) until the level changes. The
// buttons are plain <button class="kit-aid">; the game styles them. Nothing is saved: the clock is for this page only.
// What is recorded: rec.event('hint', { ...info(), seconds, from }) and rec.event('skip', { ...info(), seconds, from,
// hinted }), where `from` is 'offer' (the button that appeared) or 'menu' (the pause card).
// Pure timing lives in `stuckClock` so a Node check can run it without a page.
export function stuckClock({ hintAfter = 60, skipAfter = 120 } = {}) {
  let id, seconds = 0, hinted = false;
  return {
    level(next) { if (next === id) return false; id = next; seconds = 0; hinted = false; return true; },
    tick(dt) { if (dt > 0 && Number.isFinite(dt)) seconds += dt; },
    hint() { if (hinted) return false; hinted = true; return true; },
    get seconds() { return seconds; },
    get hinted() { return hinted; },
    // 0: nothing offered yet, 1: the hint, 2: the hint and the skip
    get stage() { return seconds >= skipAfter ? 2 : seconds >= hintAfter ? 1 : 0; },
  };
}

export function stuck(el, { hintAfter = 60, skipAfter = 120, words, canHint = () => true, canSkip = () => true, onHint, onSkip, rec = null, info = () => ({}) } = {}) {
  const clock = stuckClock({ hintAfter, skipAfter });
  const pairs = [];
  let shown = -1;
  const round = () => Math.round(clock.seconds);
  function pair(box, from, always) {
    const make = name => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'kit-aid'; b.dataset.aid = name; b.hidden = true;
      box.append(b);
      return b;
    };
    const hint = make('hint'), skip = make('skip');
    hint.onclick = () => {
      if (!canHint() || !clock.hint()) return;
      try { rec?.event('hint', { ...info(), seconds: round(), from }); } catch { /* the hint matters more than its record */ }
      onHint?.();
      draw();
    };
    skip.onclick = () => {
      if (!canSkip()) return;
      try { rec?.event('skip', { ...info(), seconds: round(), from, hinted: clock.hinted }); } catch { /* as above */ }
      onSkip?.();
      draw();
    };
    const redraw = () => {
      const w = words(), stage = always ? 2 : clock.stage;
      hint.hidden = !(canHint() && stage >= 1);
      skip.hidden = !(canSkip() && stage >= 2);
      hint.disabled = clock.hinted;
      hint.textContent = clock.hinted ? (w.hintOn || w.hint) : w.hint;
      skip.textContent = w.skip;
    };
    pairs.push(redraw);
    redraw();
    return redraw;
  }
  function draw() { shown = clock.stage; for (const redraw of pairs) redraw(); }
  if (el) pair(el, 'offer', false);
  return {
    level(id) { if (clock.level(id)) draw(); },
    tick(dt) { clock.tick(dt); if (clock.stage !== shown) draw(); },
    buttons: box => pair(box, 'menu', true),
    draw,
    get hinted() { return clock.hinted; },
    get seconds() { return clock.seconds; },
    get stage() { return clock.stage; },
  };
}
