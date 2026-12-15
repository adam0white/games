// @vitest-environment happy-dom
// @vitest-environment-options {"width":390,"height":844}
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { required } from '../src/ui/dom.ts';

it('renders kept and missed Saturday promises at 17px or larger on a 390×844 phone', () => {
  const css = document.createElement('style');
  css.textContent = readFileSync('src/ui/style.css', 'utf8');
  document.head.append(css);
  const page = document.createElement('div');
  page.className = 'page';
  page.innerHTML = `<div class="sday"><details class="recap-check kept"><summary>Call Mum</summary></details><span class="missed"><s>Get up</s></span></div>`;
  document.body.append(page);
  try {
    expect(matchMedia('(max-width: 699px)').matches).toBe(true);
    for (const selector of ['.kept summary', '.missed s']) {
      const fontSize = getComputedStyle(required(page.querySelector(selector))).fontSize;
      const pixels = Number.parseFloat(fontSize) * (fontSize.endsWith('rem') ? 16 : 1);
      expect(pixels, selector).toBeGreaterThanOrEqual(17);
    }
  } finally {
    page.remove();
    css.remove();
  }
});
