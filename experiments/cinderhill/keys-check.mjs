// Cinderhill by keys only: the tutorial from start to end, then the first mission to its result card.
//   node experiments/kit/check/phone.mjs 'cinderhill keys' chromium
// Only key presses play. window.game reads the state and runs the clock ahead between presses; it gives no order.
import assert from 'node:assert/strict';
import { keyShown, tabTo } from '../kit/check/keys.mjs';

// Counts real pointer events, and notes when each canvas last drew the white of the keys' ring.
export const watch = () => {
  window.pointed = 0; window.ringAt = {};
  for (const type of ['pointerdown', 'mousedown', 'touchstart']) addEventListener(type, e => { if (e.isTrusted) window.pointed++; }, true);
  // The 3D picture is not drawn. Nothing here reads it (the rings are on 2D canvases, and the other Cinderhill checks draw it), and each
  // of the 430 key presses waits for its frames: on CI's software 3D the check passed 400 s (2026-12-25).
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {};
  const proto = CanvasRenderingContext2D.prototype;
  for (const [name, width] of [['stroke', 3], ['strokeRect', 2.5]]) {
    const draw = proto[name];
    proto[name] = function (...args) { if (this.strokeStyle === '#ffffff' && this.lineWidth === width) window.ringAt[this.canvas.id] = performance.now(); return draw.apply(this, args); };
  }
};

// `ok` can be replaced to list every fault in one run instead of stopping at the first.
export async function playByKeys(page, ok = assert.ok) {
  const until = (fn, what, arg) => page.waitForFunction(fn, arg, { timeout: 30000 }).catch(() => { throw new Error(`waited for ${what}`); });
  const press = key => page.keyboard.press(key);
  const go = async (selector, options) => { await tabTo(page, selector, options); };
  const use = async (selector, options) => { await go(selector, options); await press('Enter'); };
  const keys = () => page.evaluate(() => window.game.keys());
  const said = () => page.textContent('#keySay');
  const step = () => page.evaluate(() => window.game.tutorial().step);
  const run = n => page.evaluate(ticks => { for (let i = 0; i < ticks; i += 20) window.game.run(20); }, n);
  const logged = () => page.evaluate(() => window.game.log().filter(o => o.team === 0).length); // the rival's orders are in the same log
  async function move(part, x, y) {
    const at = (await keys())[part];
    for (const [from, to, less, more] of [[at.x, x, 'ArrowLeft', 'ArrowRight'], [at.y, y, 'ArrowUp', 'ArrowDown']]) {
      let left = Math.abs(to - from);
      for (; left >= 4; left -= 4) await press(`Shift+${to < from ? less : more}`);
      for (; left > 0; left--) await press(to < from ? less : more);
    }
    const now = (await keys())[part];
    assert.deepEqual([now.x, now.y], [x, y], `the ${part} ring`);
  }
  const drawn = id => page.evaluate(async c => { const from = performance.now(); for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); return (window.ringAt[c] ?? -1) > from; }, id);
  async function order(x, y) {
    const before = await logged();
    await press('Enter');
    await until(n => window.game.log().filter(o => o.team === 0).length > n, `the order at ${x},${y}`, before);
    const o = await page.evaluate(() => window.game.log().filter(o => o.team === 0).at(-1));
    assert.deepEqual(o.points, [x, y], 'the order goes to the cell under the ring');
  }
  const atDoor = async what => {
    const { map } = await keys(), door = await page.evaluate(() => window.game.door(0));
    ok(map.x === Math.floor(door.x) && map.y === Math.floor(door.y), `${what}: the ring starts at your door, not ${map.x},${map.y}`);
    ok(await said() === '', `${what}: nothing is said about the last run: "${await said()}"`);
  };

  await until(() => !!window.game?.tutorial, 'the page');
  await use('#learn');
  await until(() => window.game.state().screen === 'play', 'the tutorial');
  await until(() => document.activeElement?.id === 'c', 'the map takes the focus');
  await keyShown(page, '#c');
  await atDoor('tutorial');
  ok(await drawn('c'), 'the map ring shows while the map has focus');
  await press('Tab'); ok(!await drawn('c'), 'the map ring goes when a button has the focus'); await press('Shift+Tab');

  // Food. The guide asks for seeds, then for red meat, so the line tells one from the other.
  await move('map', 27, 49); ok(/^seeds, \d+ left/.test(await said()), `seeds: "${await said()}"`);
  await order(27, 49); await until(() => window.game.tutorial().step === 1, 'the meat step');
  await move('map', 45, 66); ok(/^meat, \d+ left/.test(await said()), `meat: "${await said()}"`);
  await order(45, 66);
  await run(600); await until(() => window.game.tutorial().step === 2, 'meat brought home');
  ok(await page.evaluate(() => window.game.state().loads > 0), 'food comes in');

  // The nest. The ring stays in sight all the way down, and a dropped stroke gives no order.
  await use('#nestBtn'); await until(() => window.game.tutorial().step === 3, 'the nest opens');
  await use('#diet .tabs [data-tab="dig"]'); await use('[data-room="rest"]');
  await go('#nest', { back: true }); await keyShown(page, '#nest');
  ok(await drawn('nest'), 'the nest ring shows while the nest has focus');
  await press('Tab'); ok(!await drawn('nest'), 'the nest ring goes when a button has the focus'); await press('Shift+Tab');
  const hidden = [];
  for (let i = 0; i < 61; i++) {
    await press('ArrowDown');
    const v = await page.evaluate(() => { const { nest } = window.game.keys(), z = window.game.nestCam().z; return { row: nest.y, y: window.game.nestXY(nest.x, nest.y)[1] + z / 2, top: document.getElementById('diet').getBoundingClientRect().top }; });
    if (v.y > v.top) hidden.push(v.row);
  }
  ok(!hidden.length, `the nest ring goes behind the room sheet at rows ${hidden}`);
  const [x, y] = await page.evaluate(() => {
    const g = window.game, dug = (a, b) => g.bare(a, b) || g.roomAt(a, b);
    for (let b = 4; b < 40; b++) for (let a = 20; a < 60; a++) if (dug(a - 1, b) && [0, 1, 2].every(d => g.canPaint(a + d, b))) return [a, b];
  });
  await move('nest', x, y); ok(/^earth, can be dug$/.test(await said()), `earth: "${await said()}"`);
  const sent = await logged();
  await press('Enter'); await press('ArrowRight'); ok(/2 cells marked/.test(await said()), `a stroke: "${await said()}"`);
  await press('Escape');
  ok(!/cells marked/.test(await said()), `Escape drops the stroke, and the line says so: "${await said()}"`);
  assert.equal(await page.evaluate(() => window.game.state().screen), 'play', 'Escape with a stroke does not pause');
  await press('Enter'); await press('ArrowRight'); ok(/2 cells marked/.test(await said()), `a second stroke: "${await said()}"`);
  await press('p'); await until(() => window.game.state().screen === 'paused', 'P pauses');
  await press('p'); await until(() => window.game.state().screen === 'play' && document.activeElement?.id === 'nest', 'P goes back to the nest');
  ok(!/cells marked/.test(await said()), `P drops the stroke, and the line says so: "${await said()}"`);
  await run(20); assert.equal(await logged(), sent, 'a dropped stroke gives no order');
  await move('nest', x, y);
  await press('Enter'); await press('ArrowRight'); await press('ArrowRight'); await press('Enter');
  await until(() => window.game.tutorial().step === 4, 'the Quarters are marked');
  await press('ArrowLeft'); ok(/Quarters/.test(await said()) && /to dig/.test(await said()), `a marked cell: "${await said()}"`);
  await page.evaluate(([a, b]) => { for (let i = 0; i < 400 && [0, 1, 2].some(d => !window.game.dug(a + d, b)); i++) window.game.run(20); }, [x, y]);
  assert.deepEqual(await page.evaluate(([a, b]) => [0, 1, 2].map(d => [window.game.dug(a + d, b), window.game.roomAt(a + d, b)]), [x, y]), [[true, 3], [true, 3], [true, 3]], 'the ants dig the Quarters');
  await press('ArrowLeft'); ok(await said() === 'Quarters', `a dug room: "${await said()}"`);

  // A soldier, then the raid at the north ford.
  await use('#diet .tabs [data-tab="young"]'); await use('[data-diet="1"]');
  await use('#nestBtn'); await go('#c', { back: true });
  await move('map', 30, 84); await order(30, 84);
  await page.evaluate(() => { for (let i = 0; i < 900 && !window.game.state().majors; i++) window.game.run(20); });
  await until(() => window.game.tutorial().step === 5, 'a soldier hatches');
  await use('[data-tool="raid"]'); await go('#c', { back: true });
  await move('map', 79, 28); await order(79, 28);
  await until(() => !window.game.tutorial().teaching || window.game.tutorial().step > 5 || window.game.tutorial().step < 0, 'the tutorial ends');

  // The first mission, from the menu to its result. Every setting on the pause card is a Tab stop before Menu.
  await press('Escape'); await until(() => window.game.state().screen === 'paused', 'Escape pauses');
  await use('#toMenu', { max: 150 }); await until(() => window.game.state().screen === 'menu', 'the menu');
  if (!await page.evaluate(() => document.getElementById('more').open)) await use('#more > summary');
  await use('#path .step'); await use('#play');
  await until(() => window.game.state().screen === 'play' && document.activeElement?.id === 'c', 'the first mission');
  await atDoor('the first mission');
  await move('map', 27, 49); await order(27, 49);
  await move('map', 45, 66); await order(45, 66);
  await run(400); ok(await page.evaluate(() => window.game.state().loads > 0), 'food comes in on the first mission');
  // Leave the nest view far from the door, for the next run.
  await use('#nestBtn'); await go('#nest', { back: true });
  for (let i = 0; i < 10; i++) { await press('Shift+ArrowDown'); await press('Shift+ArrowRight'); }
  const far = await page.evaluate(() => window.game.nestCam()); assert.ok(far.y > 5, `the nest view went down: ${JSON.stringify(far)}`);
  await use('#nestBtn');
  await page.evaluate(() => { for (let i = 0; i < 3000 && !window.game.state().result; i++) window.game.run(20); });
  await until(() => window.game.state().screen === 'over', 'the result');
  await use('#again'); await until(() => window.game.state().screen === 'play' && document.activeElement?.id === 'c', 'the mission again');
  await atDoor('again');
  await use('#nestBtn'); await go('#nest', { back: true });
  // The nest view slides open for about 0.2 s: look once it has been still for ten frames.
  await page.evaluate(async () => { let was, still = 0; while (still < 10) { const { nest } = window.game.keys(), y = window.game.nestXY(nest.x, nest.y)[1]; still = y === was ? still + 1 : 0; was = y; await new Promise(requestAnimationFrame); } });
  const ringIn = await page.evaluate(() => { const { nest } = window.game.keys(), [x, y] = window.game.nestXY(nest.x, nest.y), r = document.getElementById('nest').getBoundingClientRect(); return { x, y, in: x > r.left && x < r.right && y > r.top && y < document.getElementById('diet').getBoundingClientRect().top }; });
  ok(ringIn.in, `again: the nest ring is in view before the first arrow: ${JSON.stringify(ringIn)}`);
  assert.equal(await page.evaluate(() => window.pointed), 0, 'no pointer was used');
}
