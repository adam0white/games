// Know Each Other: the screen rule (owner, 2026-12-03: "less cognitive load ... clear what's next"). One rule, read two
// ways: check.mjs reads index.html with it (staticViews), and the browser checks read the live page (audit), where the
// buttons made at run time (saved pairs, other games, the club) are counted too.
//
// A VIEW is one screen in one state: a <section class="screen">, and inside it at most one [data-step] group showing
// (main.js `steps()` shows exactly one). In every view:
//   1. at most ONE main action (`.main`),
//   2. at most THREE actions in all (main and plain buttons, `a.button` links, and the Nudge button where the bar shows),
//   3. at most THREE quiet controls (`.quiet` buttons and `.link` text buttons; "Stop early" is one of them),
//   4. at most FIVE list rows (`.hubRow`, round 6: the end screen is a hub, a tidy list of places to visit and come
//      back from). A row is not an action: it is counted on its own, so the list cannot grow without limit. The one
//      row the page marks as next (`.hubRow.main`) is that view's ONE main action.
// Not counted, because they are not ways forward:
//   - anything inside a `.more` area (the menu's "Names, colours, settings", folded until asked for, and "Saved partners"),
//   - picks: answer cards (.choice), chips (.chip), colour swatches (.swatch), the argue buttons (.push, .give),
//   - toggles that stay on the screen: language (.language), sound (.toggle), a settings row (.opts), the emoji bar (.emoji),
//   - controls of one row in a list (.rowCtl: forget a saved pair, delete a note, another idea),
//   - the pause button, the line over the screen (#notice), plain text links (the lab notice, other games' names).
export const LIMITS = { main: 1, actions: 3, quiet: 3, rows: 5 };
const PICKS = ['choice', 'chip', 'swatch', 'push', 'give', 'language', 'toggle', 'emoji', 'rowCtl'];
const has = (el, c) => el.cls.includes(c);

// What one control counts as: 'main', 'plain', 'quiet', or null (not counted). `up`: its ancestors, nearest first.
export function kindOf(el, up = []) {
  if (!(el.tag === 'button' || (el.tag === 'a' && has(el, 'button')))) return null;
  if (el.id === 'pause' || PICKS.some(c => has(el, c))) return null;
  if (up.some(x => has(x, 'more') || has(x, 'opts') || x.id === 'notice')) return null;
  if (has(el, 'hubRow')) return has(el, 'main') ? 'main' : 'row';
  if (has(el, 'link') || has(el, 'quiet')) return 'quiet';
  return has(el, 'main') ? 'main' : 'plain';
}
// items: [{ el, up }] of one view. Returns the counts and what breaks the rule ('' when nothing does).
export function judge(items) {
  const n = { main: 0, plain: 0, quiet: 0, row: 0 }, ids = { main: [], plain: [], quiet: [], row: [] };
  let rows = 0;
  for (const { el, up } of items) { const k = kindOf(el, up); if (k) { n[k]++; ids[k].push(el.id || el.cls.join('.') || el.tag); if (has(el, 'hubRow')) rows++; } }
  const why = [];
  if (n.main > LIMITS.main) why.push(`${n.main} main actions (${ids.main.join(', ')})`);
  if (n.main + n.plain > LIMITS.actions) why.push(`${n.main + n.plain} actions (${[...ids.main, ...ids.plain].join(', ')})`);
  if (n.quiet > LIMITS.quiet) why.push(`${n.quiet} quiet controls (${ids.quiet.join(', ')})`);
  if (rows > LIMITS.rows) why.push(`${rows} list rows (${[...ids.row, ...ids.main].join(', ')})`);
  return { main: n.main, actions: n.main + n.plain, quiet: n.quiet, rows, why: why.join('; ') };
}

// ---------------------------------------------------------------- the live page (runs in the browser)
// The screen showing now, the bars over it, and what is visible. Also: no more than one [data-step] group shows.
export function audit(doc = globalThis.document) {
  const seen = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const desc = el => ({ tag: el.localName, id: el.id, cls: [...el.classList] });
  const ups = el => { const out = []; for (let p = el.parentElement; p; p = p.parentElement) out.push(desc(p)); return out; };
  const on = doc.querySelector('.screen.on');
  const els = [...(on ? on.querySelectorAll('button, a') : []), ...doc.querySelectorAll('#pokes button')].filter(seen);
  const steps = on ? [...on.querySelectorAll('[data-step]')].filter(seen).map(x => x.dataset.step) : [];
  const out = judge(els.map(el => ({ el: desc(el), up: ups(el) })));
  if (steps.length > 1) out.why = [out.why, `${steps.length} steps showing (${steps.join(', ')})`].filter(Boolean).join('; ');
  return { screen: on?.id ?? '', step: steps[0] ?? '', ...out };
}

// ---------------------------------------------------------------- index.html (runs in Node)
// Every view the markup can show: each screen, once per [data-step] group (controls outside any group are in every view).
// `hidden` is ignored: a control that can show counts. A screen with `data-pokes` shows the nudge and emoji bar on two
// phones, so its views count the Nudge button.
const VOID = new Set(['meta', 'link', 'input', 'br', 'img', 'hr']);
export function parse(html) {
  const root = { tag: '#root', id: '', cls: [], attrs: {}, kids: [], up: null }, re = /<(\/)?([a-zA-Z0-9]+)((?:\s+[^\s=>\/]+(?:="[^"]*")?)*)\s*\/?>/g;
  let at = root;
  for (const m of html.replace(/<!--[\s\S]*?-->/g, '').matchAll(re)) {
    const tag = m[2].toLowerCase();
    if (m[1]) { let p = at; while (p !== root && p.tag !== tag) p = p.up; if (p !== root) at = p.up; continue; }
    const attrs = {}; for (const a of m[3].matchAll(/([^\s=>\/]+)(?:="([^"]*)")?/g)) attrs[a[1]] = a[2] ?? '';
    const el = { tag, id: attrs.id ?? '', cls: (attrs.class ?? '').split(/\s+/).filter(Boolean), attrs, kids: [], up: at };
    at.kids.push(el); if (!VOID.has(tag) && tag !== 'script') at = el;
    if (tag === 'script' && !/\/>$/.test(m[0])) at = el;
  }
  return root;
}
const walk = (el, f) => { for (const k of el.kids) { f(k); walk(k, f); } };
export function staticViews(html) {
  const root = parse(html), screens = [], out = [];
  let nudge = null;
  walk(root, el => { if (el.tag === 'section' && has(el, 'screen')) screens.push(el); if (el.id === 'nudgeGo') nudge = el; });
  const ups = el => { const o = []; for (let p = el.up; p && p.tag !== '#root'; p = p.up) o.push(p); return o; };
  for (const s of screens) {
    const all = []; walk(s, el => { if (el.tag === 'button' || el.tag === 'a') all.push({ el, up: ups(el) }); });
    const stepOf = x => x.up.find(p => 'data-step' in p.attrs)?.attrs['data-step'] ?? '';
    const steps = [...new Set(all.map(stepOf).filter(Boolean))];
    for (const step of steps.length ? steps : ['']) {
      const items = all.filter(x => !stepOf(x) || stepOf(x) === step);
      if ('data-pokes' in s.attrs && nudge) items.push({ el: nudge, up: [] });
      out.push({ screen: s.id, step, ...judge(items) });
    }
  }
  return out;
}
