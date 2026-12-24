// Puts experiments/kit/fresh.js in front of a page's scripts, with the commit the page was built from.
export const FRESH = '/kit/fresh.js';
export function addFresh(html, commit) {
  if (!/<script\b[^>]*\btype=["']?module\b/i.test(html) || html.includes(FRESH)) return html;
  const at = html.search(/<script\b|<link\b[^>]*\brel=["']?modulepreload\b/i);
  return `${html.slice(0, at)}<script src="${FRESH}" data-commit="${commit.slice(0, 8)}"></script>${html.slice(at)}`;
}
