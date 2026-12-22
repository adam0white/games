// @vitest-environment happy-dom
import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { MIDDLING } from '../src/campaign/call/rules.ts';
import { hasPlayedCall } from '../src/campaign/call/save.ts';
import { openCall } from '../src/ui/call.ts';

vi.mock('../src/ui/scene/scene.ts', () => ({
  mountScene: () => ({ show() {}, voice() {}, destroy() {} }),
}));

// 0.15.0 seed 1007 and Halil's month, both played quietly.
const before = {
  owned: false,
  blamed: true,
  calls: 1,
  spokeUp: false,
  table: false,
  plain: false,
  call: false,
  door: false,
};
const taps = ['go', 'say', 'go', 'quiet', 'go', 'quiet', 'go', 'quiet', 'go'];

// SHA-256 of the ten rendered pages in order, from origin/main e5953aab.
it.each([
  ['delivery', '09fe285430969c554e251282e95c701e0db03bbed10ce5e167f5d7dc8b90e389'],
  ['collection', '2b1ce31ac2453b0acacba116d0eafbbd6ea596ce7c5a10aee2950fccfaa565d5'],
] as const)('renders the original %s words when resumed at every step', (variant, expected) => {
  const pages = [];
  for (let n = 0; n <= taps.length; n++) {
    localStorage.clear();
    const record = { format: 'murmur-call/2', variant, before, taps: taps.slice(0, n), savedAt: 1 };
    localStorage.setItem(`murmur-call-${variant}-v2`, JSON.stringify(record));
    expect(hasPlayedCall(localStorage)).toBe(true);
    const app = document.createElement('div');
    openCall(app, {
      keep: localStorage,
      before: MIDDLING,
      look: 'off',
      sound: false,
      leave() {},
      screen() {},
    });
    pages.push(app.textContent);
    app.querySelector<HTMLButtonElement>('#call-leave')?.click();
  }
  expect(createHash('sha256').update(JSON.stringify(pages)).digest('hex')).toBe(expected);
  if (variant === 'delivery') {
    expect(pages[2]).toContain('Ring him before the van goes.');
    expect(pages.at(-1)).toContain('Her own correction is still unsigned.');
  }
  localStorage.clear();
});
