// Which embers a view draws, and how brightly (round twenty-two; the owner: "Towards the visible upper edge of the map, I see embers
// appear and disappear, fix that."). No DOM: view3d.js and the flat page (index.html draw) each keep one tracker, and
// scripts/lantern-embers-edge.test.mjs drives one beside the sim.
//
// Why embers vanished: the sim lays a row while s.next < s.y + 2.4, and laying it takes out the earlier embers its rocks would cover
// (sim.js cover); Swinging rocks and Boulders take out the embers a new rock now sweeps or covers (mods/restless.js, mods/boulders.js
// after). Measured over 8 seeds and 60 s a night with the competent bot, every such removal came on the tick a new row was laid, from an
// ember at most 0.32 river units before that row (Embers ×4 copies); a fresh row lies 2.26 or more ahead of the boat, so the embers lost
// were 2.06 to 2.66 ahead: at the top of the flat view and in the 3D view's middle distance, which draws to 4.3.
//
// The fix: an ember is shown only once it lies SAFE or more before s.next. Every later row is laid at s.next or beyond, so no later row
// reaches an ember shown, and s.next only grows, so an ember once shown stays shown. SAFE is 0.45: the 0.32 measured plus a margin for
// Boulders ×3 (the knob's ceiling: a 0.075 rock grows to 0.225, and takes out embers within 0.255); at 0.3 the test fails (Embers ×4,
// night 5). Embers now show from 1.9 to 2.8 ahead (median 2.15 on night 50), where before they showed as they were laid, 1.9 to 3.7 ahead.
// A shown ember fades in over FADE_IN seconds (0.4 river units at night 50's pace), so the jump of s.next when a row is laid (1.32 to
// 1.89) does not pop a row of embers in at once. Anything else that takes out
// an ember while it is drawn (one case measured: Boulders checks every rock where it is now, so a swinging or drifting rock can take an
// ember near the boat when a new rock grows, about once a minute at Boulders ×2) leaves a ghost that fades out over FADE_OUT seconds
// where the ember was, instead of a blink. A river with no s.next (the shop's scenes set it to Infinity) shows every ember.
export const SAFE = 0.45, FADE_IN = 0.2, FADE_OUT = 0.25;

// The line before which an ember is safe: river y.
export const safeLine = s => (Number.isFinite(s.next) ? s.next - SAFE : Infinity);

// seenTracker() -> seen(s, t): t is a clock in seconds (wall time in the views, s.t in the test). Returns [{ e, a, ghost }] for every
// ember to draw: e the ember (a ghost's is the ember as it was last drawn, no longer in s.embers), a its alpha in (0, 1]. Embers that
// are got are left out, as the views leave them out.
export function seenTracker() {
  let run = null, last = 0;
  // ember -> { a: its alpha, ghost: true once it has left s.embers without being got }
  const shown = new Map();
  return function seen(s, t) {
    const dt = Math.max(0, t - last); last = t;
    const fresh = run !== s; if (fresh) { run = s; shown.clear(); }
    const line = safeLine(s), out = [], here = new Set();
    for (const e of s.embers) {
      if (e.got) continue;
      here.add(e);
      let m = shown.get(e);
      if (!m) {
        if (e.y >= line) continue;
        m = { a: fresh ? 1 : 0, ghost: false }; shown.set(e, m);
      }
      m.a = Math.min(1, m.a + dt / FADE_IN);
      if (m.a > 0) out.push({ e, a: m.a, ghost: false });
    }
    for (const [e, m] of shown) {
      if (here.has(e)) continue;
      // taken, or passed: nothing to fade
      if (e.got || (!m.ghost && e.y < s.y)) { shown.delete(e); continue; }
      m.ghost = true;
      m.a = Math.max(0, m.a - dt / FADE_OUT);
      if (m.a > 0) out.push({ e, a: m.a, ghost: true }); else shown.delete(e);
    }
    return out;
  };
}
