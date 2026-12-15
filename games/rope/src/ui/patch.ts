/**
 * Brings what is on the page to a new drawing without replacing it. A control the player is pressing, or has moved
 * the focus to, stays the same element while the words around it change. Until 2026-12-15 the sheet was built again
 * on every change, also while time stood still, and a press in that moment was lost.
 */

/** Two elements are the same control when their tag, first class and purpose agree. A button without a key is its words. */
function purpose(node: Node): string {
  if (!(node instanceof Element)) return String(node.nodeType);
  const key = node.getAttribute('data-key') ?? (node.tagName === 'BUTTON' ? node.textContent : '');
  return `${node.tagName} ${node.classList[0] ?? ''} ${key} ${node.getAttribute('data-input') ?? ''}`;
}

function attributes(old: Element, fresh: Element): void {
  // Whether a note is folded out is the player's choice.
  for (const { name, value } of [...fresh.attributes])
    if (name !== 'open' && old.getAttribute(name) !== value) old.setAttribute(name, value);
  for (const { name } of [...old.attributes])
    if (name !== 'open' && !fresh.hasAttribute(name)) old.removeAttribute(name);
  // The sheet gives its controls their work as `onclick`. The new drawing knows the present people and requests.
  if (old instanceof HTMLElement && fresh instanceof HTMLElement && old.onclick !== fresh.onclick)
    old.onclick = fresh.onclick;
}

/** `fresh` gives up its children to `old` where `old` has none like them. */
export function patchChildren(old: Node, fresh: Node): void {
  let at = old.firstChild;
  for (const want of [...fresh.childNodes]) {
    const same = purpose(want);
    let found = at;
    while (found && purpose(found) !== same) found = found.nextSibling;
    if (!found) {
      old.insertBefore(want, at);
      continue;
    }
    while (at && at !== found) {
      const next: ChildNode | null = at.nextSibling;
      at.remove();
      at = next;
    }
    at = found.nextSibling;
    if (found instanceof Element && want instanceof Element) {
      attributes(found, want);
      patchChildren(found, want);
    } else if (found.textContent !== want.textContent) found.textContent = want.textContent;
  }
  while (at) {
    const next: ChildNode | null = at.nextSibling;
    at.remove();
    at = next;
  }
}
