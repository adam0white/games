// Box arithmetic from the stylesheet, not a browser or a font measurement.
// The coordinator can check rendered bounds with layout.js in the page.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8');
const number = regex => {
  const match = css.match(regex);
  assert.ok(match, String(regex));
  return Number(match[1]);
};
const cap = number(/--cap: calc\(var\(--top\) \+ (\d+)px/);
const rail = number(/#rail \{[^}]*height: (\d+)px/);
const link = number(/#links \{ height: (\d+)px/);
const reset = number(/#resetInfo \{[^}]*height: (\d+)px/);
const slot = number(/repeat\(9, minmax\((\d+)px/);
const inset = number(/--left: max\((\d+)px/);
const floor = number(/#rail \{[^}]*min-width: (\d+)px/);
const ceiling = number(/#rail \{[^}]*max-width: (\d+)px/);
const capButton = number(/#progress \{[^}]*grid-template-columns: clamp\((\d+)px/);
const body = number(/#inspection \{[^}]*min-height: (\d+)px/);
const hint = number(/#payoff, #inheritance \{[^}]*height: (\d+)px/);
const close = number(/#returnControls button \{ min-height: (\d+)px/);

export function firstLayout(w, h) {
  const outer = w - inset * 2, width = Math.min(ceiling, Math.max(floor, outer));
  const thumb = width / 9;
  assert.equal(rail + link, number(/--strip: (\d+)px/));
  assert.equal(rail + link + reset, number(/#resetInfo:not[^}]*--strip: (\d+)px/));
  assert.match(css, /#scroll \{[^}]*overflow-x: auto/);
  assert.match(css, /button \{[^}]*min-width: 44px;[^}]*min-height: 44px/);
  assert.ok(slot >= 44 && thumb >= slot && rail >= 44 && link >= 44 && capButton >= 44 && close >= 44);
  if (w === 414) assert.equal(outer, width);
  // Pan the short strip to each stage. No page scroll is needed.
  for (let i = 0; i < 9; i++) {
    const pan = Math.min(Math.max(0, width - outer), thumb * i);
    assert.ok(i * thumb >= pan && (i + 1) * thumb <= outer + pan + 0.01);
  }
  for (const [top, bottom] of [[8, 8], ...(h > 650 ? [[47, 34]] : [])]) {
    const stage = h - top - bottom - cap;
    const room = stage - rail - link - reset;
    const clip = Math.min(w * 0.9, h * (h <= 650 ? 0.37 : 0.43), 440) * 5 / 9;
    assert.ok(stage - hint >= 390 && hint >= 44);
    assert.ok(room - 34 >= body, 'room for the return summary and inspector');
    assert.ok(room - 34 >= clip + 4 * 20 + close + 6 * Math.min(14, h * 0.0135), 'source and controls');
    const rows = [Math.min(0.58 * room, room - 192), Math.min(0.68 * room, room - 145),
      Math.min(0.785 * room, room - 98), room - 35];
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i] - rows[i-1] >= (i === 3 ? 57 : 44));
  }
  console.log('PASS CSS budget', w + '×' + h, thumb.toFixed(1) + '×' + rail, 'nine targets, pan', Math.max(0, width - outer));
}
