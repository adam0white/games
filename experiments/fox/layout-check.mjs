// Box arithmetic from the stylesheet, not a browser or a font measurement.
// The coordinator can check rendered bounds with layout.js in the page.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { words as W } from './text.js';
const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8');
const number = regex => {
  const match = css.match(regex);
  assert.ok(match, String(regex));
  return Number(match[1]);
};
// The active page uses a vertical part chooser and a full-height input
// stage. Keep the horizontal strip checks for the older stylesheet.
import {pictureHeight} from './hands.js';
const host=readFileSync(new URL('./main.js',import.meta.url),'utf8');
const horizontal=/#rail\s*\{/.test(css);
function frame(w,h) {
  assert.match(host,/show\('thread',false\)/);
  assert.match(css,/#middle,#contents,#rigs\{overflow:auto/);
  assert.match(css,/\.partChoice\{display:flex/);
  assert.match(css,/#rigs button\.choice\{flex:1/);
  const open=number(/\.partChoice>button:not\(\.choice\)\{flex:none;width:(\d+)px/);
  assert.ok(open>=44 && w-8-open-4>=220,'part and Opening night both fit');
  assert.match(css,/\.frame button\{[^}]*min-width:44px!important;min-height:44px!important/);
  assert.deepEqual(W.stageNames,['Moon','Bird','Bite','Lamp','Call','Street','Answer','Towns','Night']);
  assert.match(css,/main#theatre #stage\[data-scene=play\]\s*\{[^}]*width:100%;height:100%;touch-action:none/);
  assert.match(css,/\[data-mode=production\] canvas \{pointer-events:auto\}/);
  const buttons=css.match(/main#theatre #pauseTake,[^{]+\{([^}]+)\}/)[1];
  const [,width,height]=buttons.match(/width:(\d+)px;height:(\d+)px/).map(Number);
  assert.ok(width>=44 && height>=44 && width<=w);
  const moon=number(/\[data-mode=production\]\[data-job=moon\] canvas \{\s*top:calc\(var\(--top\) \+ (\d+)px/);
  const guest=css.slice(css.lastIndexOf('main#theatre #stage[data-scene=play][data-guest=yes] canvas'));
  const [,offset,space,px,pct]=guest.match(/top:calc\(var\(--top\) \+ (\d+)px\);height:min\(var\(--picture\),calc\(100dvh - var\(--top\) - (\d+)px - min\((\d+)px,(\d+)dvh\)\)\)/).map(Number);
  for(const top of h>650?[8,47]:[8]){
    for(let n=1;n<=W.stageNames.length;n++){
      const y=top+(n===1?moon:offset);
      const size=n===1?h-y:Math.min(pictureHeight(n)*h,h-top-space-Math.min(px,h*pct/100));
      assert.ok(y>=top+height && size>=240 && y+size<=h,'picture '+n);
      if(n===6)assert.ok(y<=h*.48 && y+size>h*.48,'Street lamp at 48% height');
    }
  }
  console.log('PASS CSS bounds',w,h,'chooser, pause, nine pictures and Street drag height');
}
export function firstLayout(w,h) {
  if(!horizontal)return frame(w,h);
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
  const outer = w - inset * 2, width = Math.min(ceiling, Math.max(floor, outer));
  const thumb = width / 9;
  assert.equal(rail + link, number(/--strip: (\d+)px/));
  assert.equal(rail + link + reset, number(/#resetInfo:not[^}]*--strip: (\d+)px/));
  assert.match(css, /#scroll \{[^}]*overflow-x: auto/);
  assert.match(css, /button \{[^}]*min-width: 44px;[^}]*min-height: 44px/);
  assert.ok(slot >= 44 && thumb >= slot && rail >= 44 && link >= 44 && capButton >= 44 && close >= 44);
  if (w === 414) assert.equal(outer, width);
  // Use the actual end spacing. Merely clamping to rail width - viewport
  // leaves the first and last stages at the extreme edges.
  const narrow = w <= number(/@media \(max-width: (\d+)px\) \{\s*#scroll/);
  const pad = narrow ? outer / 2 - number(/#scroll::before[^}]*calc\(50% - (\d+)px/) : 0;
  const range = Math.max(0, width + 2 * pad - outer);
  for (let i = 0; i < 9; i++) {
    const mid = pad + (i + 0.5) * thumb;
    const pan = Math.min(range, Math.max(0, mid - outer / 2));
    if (narrow) assert.ok(Math.abs(mid - pan - outer / 2) < 0.01);
    assert.ok(mid - thumb / 2 >= pan && mid + thumb / 2 <= outer + pan + 0.01);
  }
  const size = (v, min, max) => Math.max(min, Math.min(max, w * v / 100));
  const goal = w <= 540 ? 13 : size(3.3, 13, 17), meter = w <= 540 ? 13 : size(2.9, 13, 17);
  const available = outer - size(18, 65, 116) - 48 - 4;
  const height = goal * 1.12 * (w <= 540 ? 2 : 1) + meter * 1.24;
  assert.ok(height <= cap - 1 && available >= 190, 'fixed goal row');
  // Unkerned Arial advances from this Mac's TTF, including CSS tracking.
  // The browser assertion also checks rendered labels on the actual phone.
  if (w === 320 || w === 414) {
    assert.deepEqual(W.stageNames, ['Moon','Bird','Bite','Lamp','Call','Street','Answer','Towns','Night']);
    const labels = [32.57,23.92,22.48,32.59,21.76,33.73,42.67,38.56,30.61];
    assert.match(css, /bold 13px\/1.1 Arial/);
    assert.match(css, /answer'\] span:first-child \{ letter-spacing: -.055em/);
    assert.match(css, /#rail button span:first-child \{ margin-inline: -2px;/);
    assert.ok(Math.max(...labels) + 1 < thumb, 'widest stage label');
    assert.ok((narrow ? 59.83 : 63.44) + 2 <= size(18, 65, 116), 'current stage in header');
  }
  assert.ok(6 * 48 + 5 * 2 <= w * .96, 'six school rigs');
  assert.ok(5 * 44 + 4 * 3 <= (w < 360 ? w - 88 : w * .67), 'five pupils');

  for (const [top, bottom] of [[8, 8], ...(h > 650 ? [[47, 34]] : [])]) {
    const stage = h - top - bottom - cap;
    const room = stage - rail - link - reset;
    const clip = Math.min(w * .34, h * .27, 275) * 5 / 9;
    const detail = Math.max(140, Math.min(165, h * .15), clip + 10);
    const scroller = stage - rail - 52 - close - detail - 10;
    assert.ok(stage - hint >= 390 && hint >= 44);
    assert.match(css, /#map \{[^}]*overflow-y: auto/);
    assert.ok(scroller >= 4 * 44 && body === 0, 'summary, source, at least four map rows and fixed Close');
    assert.ok(top >= 8 && stage + top + cap === h - bottom);
    assert.doesNotMatch(css, /font(?:-size)?:[^;{}]*?\b1[012](?:\.5)?px/);
    const rows = [Math.min(0.58 * room, room - 192), Math.min(0.68 * room, room - 145),
      Math.min(0.785 * room, room - 98), room - 35];
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i] - rows[i-1] >= (i === 3 ? 57 : 44));
  }
  console.log('PASS CSS budget', w + '×' + h, thumb.toFixed(1) + '×' + rail, 'nine targets, pan', range, 'goal width', Math.floor(available));
}

for(const [w,h] of [[320,568],[390,844],[414,725],[414,774],[1222,883],[1280,720]])firstLayout(w,h);
