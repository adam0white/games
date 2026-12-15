/**
 * Brings the page to new markup without replacing what is already there. A control the player is pressing, or has
 * moved the focus to, stays the same element while the words inside it change.
 */

/** What the page itself adds to an element after drawing it. New markup never takes these away. */
const KEPT_CLASSES = ['tutorial-target', 'holding', 'nudge'];
const CUE = 'tutorial-cue';

/** Two elements are the same control when their tag and their purpose agree. */
function purpose(node: Node): string {
  if (!(node instanceof Element)) return String(node.nodeType);
  const data = [...node.attributes]
    .filter(
      (a) =>
        a.name === 'id' ||
        /^data-(g|k|t|job|talk|outcome|private|corner|viewing|inn|watch-arrangements)$/.test(a.name),
    )
    .map((a) => `${a.name}=${a.value}`);
  return `${node.tagName} ${data.join(' ')}`;
}

function attributes(old: Element, fresh: Element): void {
  const kept = KEPT_CLASSES.filter((name) => old.classList.contains(name));
  if (kept.length) fresh.classList.add(...kept);
  if (old.getAttribute('aria-describedby') === CUE) fresh.setAttribute('aria-describedby', CUE);
  // Whether a note is folded out is the player's choice.
  for (const { name, value } of [...fresh.attributes])
    if (name !== 'open' && old.getAttribute(name) !== value) old.setAttribute(name, value);
  for (const { name } of [...old.attributes])
    if (name !== 'open' && !fresh.hasAttribute(name)) old.removeAttribute(name);
}

function children(old: Node, fresh: Node): void {
  let at = old.firstChild;
  for (const want of [...fresh.childNodes]) {
    const same = purpose(want);
    let found = at;
    while (found && purpose(found) !== same) found = found.nextSibling;
    if (!found) {
      old.insertBefore(want, at);
      continue;
    }
    while (at !== found) {
      const next: ChildNode | null = (at as ChildNode).nextSibling;
      (at as ChildNode).remove();
      at = next;
    }
    at = found.nextSibling;
    if (found instanceof Element && want instanceof Element) {
      attributes(found, want);
      children(found, want);
    } else if (found.textContent !== want.textContent) found.textContent = want.textContent;
  }
  while (at) {
    const next: ChildNode | null = at.nextSibling;
    at.remove();
    at = next;
  }
}

/** `prepare` may finish the new markup (a spoken name, for example) before it is compared. */
export function patch(el: Element, html: string, prepare?: (fresh: Element) => void): void {
  const fresh = document.createElement('div');
  fresh.innerHTML = html;
  prepare?.(fresh);
  children(el, fresh);
}

/** Sets the words of an element only when they differ. */
export function words(el: Element | null, text: string): void {
  if (el && el.textContent !== text) el.textContent = text;
}
