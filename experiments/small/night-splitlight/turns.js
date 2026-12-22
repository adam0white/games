// How a pointer drag is counted as a turn. Runs in Node (logic.test.mjs) and in the page.
// One drag is pending at a time, tied to its pointer and to the part it moves. With `release` (Turn counts: On release)
// its turn waits: settle() counts it when the part stands on another tick than where the drag began, and otherwise
// puts the part back exactly and counts nothing. The page settles before anything else can change the bench (another
// pointer, a key, choosing a part, the pause card, a lost pointer, the plate being exposed), so a refund is only ever
// given while the pending part is the one thing that moved.
//   get(control), put(control, value): read a part's value; put it back exactly
//   add(): count one turn      won(): the plate is exposed (the drag that did it always counts)
export function turnCounter({ get, put, add, won = () => false, tick = v => Math.round(v * 1000) }) {
  let g = null; // { id, release, counted, wait, control, from, before }
  function settle() {
    if (!g?.wait) return false;
    g.wait = false; g.counted = false; // what the same pointer moves next is a new drag
    if (!won() && tick(get(g.control)) === tick(g.from)) put(g.control, g.from); else add();
    return true;
  }
  return {
    settle,
    // A press: `release` is the rule for this drag, read by the page when the drag starts.
    open(id, release) { settle(); g = { id, release: !!release, counted: false, wait: false }; },
    // A part moved from `from`. True when the move belongs to the open drag of this pointer; false when the page
    // should count it by its own rule (keys, a pointer with no drag).
    moved(id, control, from, before = null) {
      if (!g || g.id !== id) { settle(); return false; }
      if (g.wait && g.control !== control) settle();
      if (!g.counted) {
        g.counted = true;
        if (g.release) Object.assign(g, { wait: true, control, from, before }); else add();
      }
      return true;
    },
    close(id) { if (g && g.id === id) { settle(); g = null; } },
    drop() { settle(); g = null; },
    pending: () => !!g?.wait,
    before: () => (g?.wait ? g.before : null),
  };
}
// The keys that move a range input. Only these make the dial's next change a key's; Shift, Tab and every other key
// leave a drag in progress alone.
export const DIAL_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);
