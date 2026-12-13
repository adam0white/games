// The phone harness supplies a local origin and intercepts all game lab traffic. This check plays one whole run in
// the real page: the scripted sensible player (bots.mjs) decides, and every decision is made by tapping the page's
// own controls, with the gauge set by a touch on its track. Time passes on the page's clock, two seconds an input.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { view, network, BUILD, HOLD, LOCK, SHOP_PRACTICE, SUGGEST_PRACTICE, SEND_PRACTICE } from './sim.js';
import * as old from './sim-v1.js';
import { choose } from './bots.mjs';
import * as company from './company.js';
import { GROWTH } from './growth.js';
import { THEME_IDS, THEMES } from './themes.js';

const SAVE = 'intern:run:v3', OLD = 'intern:run:v1';
const text = (page, selector) => page.locator(selector).innerText();
// The page drops a tap on a button that moved under the finger less than 300 ms ago (at a point it did not cover
// before). On this script's stopped clock those 300 ms never pass by themselves: like a person, tap again a moment later.
// The same goes for a button first drawn where another stood until a moment ago (`fresh`): a quick second tap in one
// place does not press the button that replaced the first. Those are counted apart: the scripted player taps the
// instant a button appears, which a person cannot.
let retaps = 0, freshTaps = 0;
const slipCount = page => page.evaluate(() => { const g = window.internState?.(); return g ? [g.slips, g.fresh] : [0, 0]; }).catch(() => [0, 0]);
const tap = async (page, selector) => {
  const before = await slipCount(page);
  await page.locator(selector).tap();
  const after = await slipCount(page);
  if (after[0] === before[0] && after[1] === before[1]) return;
  if (after[0] > before[0]) { retaps += 1; console.log(`     retap: ${selector} at ${JSON.stringify(page.viewportSize())}, ${await page.evaluate(() => { const g = window.internState(); return [g.state.stage, g.tab, g.state.t].join(' '); })}`); } else freshTaps += 1;
  await page.clock.runFor(320);
  await page.locator(selector).tap();
  assert.deepEqual(await slipCount(page), after, `${selector}: a second tap 320 ms later was dropped as well`);
};
const snapshot = page => page.evaluate(() => window.internState());
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE);
const nap = ms => new Promise(resolve => setTimeout(resolve, ms));
// Every input and every tick commits inside one origin-wide lock; asking for the lock waits for what is queued.
const settle = page => page.evaluate(key => (navigator.locks?.request ? navigator.locks.request(key, () => {}) : new Promise(done => setTimeout(done, 60))), SAVE);

// Spare height wanted under the last control on the smallest phone: CI's fonts set wider and taller than this Mac's.
const SPARE = 24;
async function layout(page, where, controls = [], { still = false, spare = 0, picture = true, card = false } = {}) {
  const size = page.viewportSize();
  const fit = await page.evaluate(({ selectors, card }) => {
    const paper = document.querySelector(card ? '#cardImage svg' : '#picture svg');
    const image = paper?.getBoundingClientRect();
    const controls = selectors.map(selector => {
      const r = document.querySelector(selector)?.getBoundingClientRect();
      return { selector, fits: r && r.width > 0 && r.height > 0 && r.left >= -1 && r.top >= -1 &&
        r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 };
    });
    return { picture: Boolean(image?.width && image.height && paper.querySelector('path, ellipse, rect')), controls,
      width: document.documentElement.clientWidth, scrollWidth: document.scrollingElement.scrollWidth,
      tall: document.scrollingElement.scrollHeight - innerHeight,
      // On the Company's screens no row, door-check button, bar or card ends in "…": a number cut short is a number not shown.
      cut: document.body.dataset.co === 'true' ? [...document.querySelectorAll('.shopKeys .cell b, .shopKeys .cell small, .shopHead small, .shopRow .now, .bar small, #suggest small, #suggest b')]
        .filter(el => el.getClientRects().length && el.scrollWidth > el.clientWidth + 1).map(el => el.textContent) : [],
      clip: (voice => (!voice.hidden && getComputedStyle(voice).display !== 'none' && getComputedStyle(voice).whiteSpace !== 'nowrap' ? voice.scrollHeight - voice.clientHeight : 0))(document.getElementById('voice')),
      clipped: [...document.querySelectorAll(card ? '#storyDialog, #cardTitle, #cardStory, #cardDetail' : '#goal, #goal > div')]
        .filter(el => el.getClientRects().length && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)).map(el => el.id || el.textContent),
      // In chapters 1 to 3 the controls sit at the bottom and a spring above them holds the slack: its height is the room.
      // Elsewhere, room under the lowest thing drawn in the play column: what a wider or taller font may use before a control leaves the screen.
      room: document.body.dataset.fill === 'true' ? document.getElementById('spring').getBoundingClientRect().height : innerHeight - Math.max(0, ...[...document.querySelectorAll('#entry *')].map(el => el.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0).map(r => r.bottom)) };
  }, { selectors: controls, card });
  if (picture) assert.equal(fit.picture, true, `${where}: missing illustration`);
  assert.deepEqual(fit.cut, [], `${where}: words cut short with an ellipsis`);
  assert.deepEqual(fit.clipped, [], `${where}: the goal or chapter card clips text`);
  assert.equal(fit.width, size.width, `${where}: the layout widened the viewport`);
  assert.ok(fit.scrollWidth <= size.width + 1, `${where}: sideways scroll at ${fit.scrollWidth}px`);
  if (process.env.INTERN_SHOT && fit.controls.some(c => !c.fits)) { await page.screenshot({ path: process.env.INTERN_SHOT }); console.log(await page.evaluate(() => JSON.stringify([window.internState?.().tab, document.body.dataset.tab, [...document.querySelectorAll('#entry button')].map(b => b.id)]))); }
  assert.deepEqual(fit.controls.filter(control => !control.fits).map(control => control.selector), [],
    `${where}: controls do not fit on the screen${fit.controls.some(c => !c.fits) ? ' ' + JSON.stringify(fit.controls) + ' ' + await page.evaluate(() => JSON.stringify([innerHeight, document.body.dataset.mode, ...[...document.querySelectorAll('main *')].filter(e => e.offsetParent && e.id).map(e => { const r = e.getBoundingClientRect(); return [e.id, Math.round(r.top), Math.round(r.height)]; })])) : ''}`);
  if (still && process.env.INTERN_SHOT && fit.tall > 1) await page.screenshot({ path: process.env.INTERN_SHOT, fullPage: true });
  if (still) assert.ok(fit.tall <= 1, `${where}: the page scrolls ${fit.tall}px during play`);
  assert.ok(fit.clip <= 1, `${where}: the words of whoever is speaking are cut off by ${fit.clip}px`);
  if (spare && process.env.INTERN_SPARE) console.log(`spare ${Math.round(fit.room)} px: ${where}`);
  if (spare && process.env.INTERN_SHOT && fit.room < spare) await page.screenshot({ path: process.env.INTERN_SHOT });
  if (spare) assert.ok(fit.room >= spare, `${where}: only ${Math.round(fit.room)}px spare under the last control (${spare} wanted, so another font still fits)`);
}

// A thumb on the gauge's track, then single steps for the last few units.
async function setGauge(page, want) {
  const gauge = page.locator('#gauge');
  // The Company's bench has its own unit on the same gauge.
  const read = async () => { const s = (await snapshot(page)).state; return s.co && !s.late ? s.co.at.gauge : s.bench.gauge; };
  for (let tries = 0; tries < 3 && Math.abs(await read() - want) > 3; tries++) {
    const box = await gauge.boundingBox();
    await page.touchscreen.tap(box.x + 11 + (box.width - 22) * want / 100, box.y + box.height / 2);
    await settle(page);
  }
  for (let now = await read(), guard = 0; now !== want && guard < 110; guard++) {
    await gauge.press(want > now ? 'ArrowRight' : 'ArrowLeft');
    await settle(page);
    const next = await read();
    assert.equal(Math.abs(next - now), 1, 'the gauge responds to one keyboard step');
    now = next;
  }
  assert.equal(await read(), want, 'the gauge could not be set');
}

const SHAPES = {
  prestige: { stage: [1, 2, 3, 4, 5, 6] },
  miss: { blind: [true, false], src: ['lesson', 'guide', 'street', 'pile', 'rush', 'back'], trait: [0, 1, 2] },
  repair: { cause: [0, 1, 2, 3], crew: 'n', quality: 'n', src: ['lesson', 'guide', 'street', 'pile', 'rush', 'back'], stage: 'n', trait: [0, 1, 2] },
  skip: { unit: [0, 1, 2] },
  coach: { moved: [true, false], unit: [0, 1] },
  buy: { crew: 'n', level: 'n', what: ['hands', 'crew', 'jig', 'gauge'] },
  method: { to: ['a', 'b'] },
  policy: { to: ['a', 'b'] },
  send: { asked: [0, 1], crew: 'n', site: 'n' },
  stay: { crew: 'n' },
  order: { choice: ['a', 'b'], stage: 'n' },
  tab: { to: ['work', 'bench', 'shop', 'people'] },
  away: { lit: 'n', seconds: 'n', waiting: 'n' },
  // The Company. 'z': a small whole number of gauge units, either side of nothing.
  sample: { shop: [1, 2, 3] },
  read: { shop: [1, 2, 3], off: 'z', old: [0, 1] },
  putback: { shop: [1, 2, 3], old: [0, 1] },
  standard: { shop: [1, 2, 3], band: [0, 4, 8, 12, 16], shift: 'z', sign: [0, 1, 2, 3], n: 'n' },
  slip: { fresh: [0, 1, 2] },
  lack: { card: [0, 1] },
  // Chapter 5, the network.
  trip: { crates: 'n', roads: 'n', seconds: 'n' },
  rules5: { to: ['roads', 'round1'] },
};
// Leaving chapter 5 also says which rules it was played on.
const PRESTIGE5 = { stage: [5], rules5: ['roads', 'round1'] };
const COMPANY_HANDOFF = { stage: [3, 4], comebackTiming: ['immediate', 'nextBatch'] };
const SETTINGS = { look: ['print', 'blueprint'], sound: ['on', 'off'], chime: ['on', 'off'], chart: ['on', 'off'], theme: THEME_IDS,
  suggestion: ['on', 'off'], autoBuy: ['on', 'off'], dispatcher: ['on', 'off'], foreman: ['on', 'off'], masteryTour: ['on', 'off'], chapter5: ['roads', 'round1'],
  comebackTiming: ['immediate', 'nextBatch'] };

function checkLab(records, { redirected }) {
  const events = [], starts = [];
  for (const record of records) {
    assert.equal(record.runSource, 'agent');
    if (record.kind !== 'run') continue;
    const { data } = record;
    for (const part of [data, data.sofar].filter(Boolean)) {
      if (part.start) {
        starts.push(part.start);
        assert.deepEqual(Object.keys(part.start).sort(), [...Object.keys(SETTINGS), 'build', 'lang', 'stage'].sort());
        assert.equal(part.start.build, BUILD, 'the start record names the build');
        assert.ok(THEME_IDS.includes(part.start.theme));
        assert.ok(['en', 'tr'].includes(part.start.lang));
        for (const name of Object.keys(SETTINGS)) assert.ok(SETTINGS[name].includes(part.start[name]));
        assert.ok(Number.isInteger(part.start.stage) && part.start.stage >= 0 && part.start.stage <= 6);
      }
      for (const event of part.events) {
        events.push(event);
        assert.deepEqual(Object.keys(event).sort(), ['data', 't', 'type']);
        assert.ok(Number.isFinite(event.t));
        if (event.type === 'setting') {
          assert.deepEqual(Object.keys(event.data).sort(), ['def', 'from', 'name', 'to']);
          const allowed = SETTINGS[event.data.name];
          assert.ok(allowed, 'an unspecified setting was uploaded');
          for (const key of ['def', 'from', 'to']) assert.ok(allowed.includes(event.data[key]));
          continue;
        }
        const shape = event.type === 'prestige' && 'comebackTiming' in event.data ? COMPANY_HANDOFF :
          event.type === 'prestige' && 'rules5' in event.data ? PRESTIGE5 : SHAPES[event.type];
        assert.ok(shape, `an unspecified event was uploaded: ${event.type}`);
        assert.deepEqual(Object.keys(event.data).sort(), Object.keys(shape).sort(), `${event.type} carries other fields`);
        for (const [key, allowed] of Object.entries(shape)) {
          const value = event.data[key];
          if (allowed === 'z') assert.ok(Number.isInteger(value) && Math.abs(value) <= 100, `${event.type}.${key} is not a small signed number`);
          else if (allowed === 'n') assert.ok(Number.isInteger(value) && value >= 0 && value < 1e7, `${event.type}.${key} is not a small number`);
          else assert.ok(allowed.includes(value), `${event.type}.${key} is ${value}`);
        }
      }
    }
    if (data.summary !== null) {
      assert.deepEqual(Object.keys(data.summary).sort(), ['hand', 'lit', 'misses', 'worlds']);
      assert.deepEqual([data.summary.worlds, data.summary.lit], [3, 1500]);
    }
  }
  const has = (type, test = () => true) => events.some(e => e.type === type && test(e.data));
  for (const [name, to] of [['look', 'blueprint'], ['sound', 'off'], ['chime', 'off'], ['theme', 'garden'], ['masteryTour', 'on']]) {
    assert.ok(has('setting', d => d.name === name && d.to === to), `no record of ${name} set to ${to}`);
  }
  assert.deepEqual([...new Set(events.filter(e => e.type === 'prestige').map(e => e.data.stage))].sort(), [1, 2, 3, 4, 5, 6]);
  assert.ok(has('setting', d => d.name === 'comebackTiming' && d.from === 'immediate' && d.to === 'nextBatch'));
  assert.ok(starts.some(s => s.stage === 3 && s.comebackTiming === 'immediate'), 'resuming records the running Company’s timing');
  for (const stage of [3, 4]) assert.ok(has('prestige', d => d.stage === stage && d.comebackTiming === 'immediate'), 'the handoff records the timing actually played');
  assert.ok(has('miss', d => d.blind && d.src === 'lesson'), 'the blind test was not recorded as a miss');
  assert.ok(has('repair', d => d.src === 'lesson') && has('repair', d => d.src === 'pile'), 'lessons and flagged repairs are recorded');
  assert.ok(has('coach', d => d.unit === 0) && has('coach', d => d.unit === 1), 'both coaching answers are recorded');
  for (const what of ['hands', 'crew', 'jig']) assert.ok(has('buy', d => d.what === what), `no record of buying ${what}`);
  assert.ok(has('repair', d => d.src === 'back' && d.crew >= 1 && d.cause === 1), 'no returned unit was put right at the bench');
  assert.ok(has('skip', d => d.unit === 1), 'the second watch was not skipped');
  for (const type of ['method', 'policy', 'order', 'tab', 'away']) assert.ok(has(type), `no ${type} record`);
  assert.ok(has('lack', d => d.card === 1), 'a tap on a greyed card was not recorded');
  // The Company's decisions: a sample pulled, a reading taken, a workshop's centre or door check set.
  assert.ok(has('sample', d => d.shop >= 1 && d.shop <= 3) && has('read', d => Math.abs(d.off) <= 50) && has('standard', d => d.shift !== 0) && has('standard', d => d.shift === 0),
    'the Company\'s samples, readings and standards are not all recorded');
  assert.ok(has('send', d => d.asked === 1) || has('stay'), 'the routing question was never answered');
  if (redirected) assert.ok(has('send', d => d.asked === 0), 'no record of the player redirecting a crew');
  assert.ok(starts.some(s => s.stage === 0) && starts.every(s => s.build === BUILD));
  const wins = records.filter(r => r.kind === 'run' && r.data.final && r.data.outcome === 'won');
  assert.equal(wins.length, 1, 'the browser sent one finish');
  assert.equal(records.filter(r => r.kind === 'events' && r.runId === wins[0].runId).length, 1,
    'the finished run has one dashboard record');
}

// A round 1 save, made by playing the frozen round 1 rules: the workshop, an order running.
function oldSave() {
  let s = old.create(11);
  const act = (...a) => { s = old.act(old.advance(s, 2), ...a); };
  for (let i = 0; i < 2; i++) {
    if (s.bench.phase === 'lit') act('next');
    act('open'); act('adjust', s.bench.target); act('test');
  }
  act('handoff');
  s = old.advance(s, 60);
  assert.equal(s.stage, 1);
  act('a');
  return old.advance(s, 9);
}

export async function checkInternPhone(page, { base, shot, labSent, until }) {
  // INTERN_FACE=Verdana draws every word in that face, about as wide as the faces a Linux runner falls back to
  // (the page's first choices, Gill Sans and Iowan, are narrow and exist only on a Mac).
  if (process.env.INTERN_FACE) await page.addInitScript(face => addEventListener('DOMContentLoaded', () => { const el = document.createElement('style'); el.textContent = `:root{--sans:${face},sans-serif!important;--serif:Georgia,serif!important;--mono:"Courier New",monospace!important}`; document.head.append(el); }), process.env.INTERN_FACE);
  const phoneSize = page.viewportSize();
  const runRecords = () => labSent(page).filter(record => record.game === 'intern');
  const waitScreen = (screen, label = screen) => until(page, screen => window.internState?.().screen === screen, label, 8000, screen);
  const waitOptions = open => until(page, open => window.internState().paused === open, open ? 'options open' : 'options closed', 8000, open);
  const title = () => text(page, '#heading');
  const storyOpen = () => page.locator('#storyDialog[open]').count().then(Boolean);
  async function dismissStory(where, { pages, all = false } = {}) {
    let visited = 0;
    while (await storyOpen()) {
      if (++visited > 40) throw new Error(`${where}: chapter cards did not close`);
      await filled(where);
      await layout(page, where, ['#storyDialog', '#cardNext', '#cardSkip'], { still: true, card: true });
      assert.ok((await text(page, '#cardTitle')).trim() && (await text(page, '#cardStory')).trim(), `${where}: a story card is blank`);
      await tap(page, all ? '#cardNext' : '#cardSkip');
      await settle(page);
    }
    if (pages !== undefined) assert.equal(visited, pages, `${where}: unexpected number of story cards`);
    return visited;
  }
  async function playFromCover(where, story) {
    await tap(page, '#play');
    await settle(page);
    await dismissStory(where, story);
  }
  async function goal(where) {
    const shown = await page.evaluate(() => {
      const meter = document.getElementById('goalFill');
      return { text: ['goalNow', 'goalWhy', 'goalNext', 'goalCount'].map(id => document.getElementById(id).textContent.trim()),
        visible: !document.getElementById('goal').hidden, value: meter.value, max: meter.max };
    });
    assert.ok(shown.visible && shown.text.every(Boolean), `${where}: the goal is incomplete`);
    assert.ok(shown.value >= 0 && shown.value <= shown.max, `${where}: the goal has invalid progress`);
    return shown;
  }
  // Time on the page's clock. Jumps stay under the half minute that counts as having been away; in the Company a
  // jump over five seconds is time away (save.js), so its waits are taken two seconds at a time.
  async function skip(seconds, step = 20000) {
    for (let left = Math.ceil(seconds * 1000); left > 0; left -= step) {
      await page.clock.fastForward(Math.min(left, step));
      await settle(page);
    }
  }

  async function setDoor(shop, goal) {
    const order = [4, 8, 12, 16, 0];
    for (let n = 0; n < order.length; n++) {
      const row = (await snapshot(page)).view.co.shops[shop];
      if (row.band === goal) return;
      const direction = order.indexOf(goal) < order.indexOf(row.band) ? 0 : 1;
      const next = row.doors[direction];
      assert.ok(Number.isInteger(next), `Workshop ${shop + 1} has no door step toward ${goal}`);
      await tap(page, `#co-band-${shop}-${next}`); await settle(page);
    }
    assert.equal((await snapshot(page)).state.co.shops[shop].band, goal, `Workshop ${shop + 1} did not reach door ${goal}`);
  }

  // One decision of the scripted player, made with the page's own controls.
  async function press(g, action) {
    const [key, a, b] = action;
    const line = Boolean(g.state.co && !g.state.late);
    // The Company: a correction is offered on the bench right after a reading, and from the strip on the Line tab.
    const onTable = line && key === 'set' && g.shown === a && await page.locator('#coSet').count() > 0;
    const want = onTable || ['open', 'adjust', 'test', 'next', 'read'].includes(key) || (key === 'back' && line) || (key === 'take' && !line) ? 'bench' : ['buy', 'method', 'policy'].includes(key) ? 'shop' : 'work';
    if (g.state.stage > 0 && g.tab !== want) { await tap(page, '#tab-' + want); await settle(page); await unmoved('after a tab'); }
    if (key === 'adjust') return setGauge(page, a);
    if (line) {
      // The scripted player here does what the strip offers, so the strip's one button is what is pressed.
      const offered = () => page.locator('#suggest').getAttribute('data-co');
      if (key === 'take') { assert.equal(await offered(), `take-${a}-`, 'the strip does not offer the sample the scripted player takes'); await tap(page, '#suggest'); }
      else if (key === 'read') await tap(page, '#coRead');
      else if (key === 'back') await tap(page, a === -1 ? '#coBackAt' : '#co-back-' + a);
      else if (key === 'pull') { assert.equal(await offered(), `pull-${a}-`, 'the strip does not offer the workshop the scripted player samples'); await tap(page, '#suggest'); }
      else if (key === 'set') {
        if (!onTable) assert.equal(await page.locator('#suggest').getAttribute('data-co'), `set-${a}-`, 'the strip does not offer the correction the scripted player wants');
        await tap(page, onTable ? '#coSet' : '#suggest');
      } else if (key === 'band' && await offered() === `band-${a}-${b}`) {
        // The card itself offers this door check: its one button sets it.
        await tap(page, '#suggest');
      } else if (key === 'band') {
        await setDoor(a, b);
      } else if (key === 'handoff') {
        assert.equal(await page.locator('#suggest').getAttribute('data-co'), 'handoff', 'the strip does not offer the handoff');
        await tap(page, '#suggest');
      }
      await settle(page);
      return null;
    }
    if (key === 'open' || key === 'next') {
      // The page opens the waiting unit itself when the bench is entered or a fit settles; otherwise one button does it.
      const now = (await snapshot(page)).state.bench.phase;
      if (now === (key === 'open' ? 'closed' : 'lit')) await tap(page, (await page.locator('#' + key).count()) ? '#' + key : key === 'next' ? '#next, #toWork' : '#open');
    } else if (key === 'stay') {
      // The town runs on the page's own clock: between the snapshot the scripted player decided on and this tap, the
      // wrinkle can stop waiting anywhere (another crew met it), and the question leaves the screen. Then there is nothing to press.
      why.stay++;
      if (!(await snapshot(page)).view.route) { why.gone++; return null; }
      await askedFits();
      await tap(page, '#stay');
    } else if (key === 'send') {
      const then = view(g.state).route, live = (await snapshot(page)).view.route;
      const route = then && live && live.crew === then.crew && live.sites[0] === then.sites[0] ? then : null;
      if (then) why.send++;
      if (then && !route) why.gone++;
      if (route && route.crew === a && route.sites[0] === b) { await askedFits(); await tap(page, '#routeGo'); }
      else {
        await tap(page, '#crew-' + a);
        // The dispatcher may fill that district between the scripted player's decision and this tap.
        if (await page.locator('#site-' + b + ':not(:disabled)').tap({ timeout: 1500 }).then(() => true, () => false)) { /* sent */ }
        else { why.gone++; if (await page.locator('#cancelSend').count()) await tap(page, '#cancelSend'); return null; }
      }
    } else if (key === 'buy') {
      const id = a === 'hands' ? '#buy-hands-' + b : '#buy-' + a;
      if (!done.split) { done.split = true; await splitPress(id); }
      else if (!done.slip) { done.slip = true; await slipPress(id); }
      else if (!done.touch) { done.touch = true; await splitTouch(id); }
      else if (!done.twice && a === 'hands') { done.twice = true; await twice(id); }
      else await tap(page, id);
    }
    else if (key === 'road' || key === 'pick' || key === 'go') {
      // Chapter 5, the network: a road's row loads it, a branch cell picks it, the truck button sends.
      await tap(page, key === 'go' ? '#nwGo' : `#nw-${key === 'road' ? 'r' : 'b'}-${a}`);
    }
    else {
      // The street's handoff, offered: the goal gives its room to the button, so the helper under it stays on the screen.
      if (key === 'handoff' && g.state.stage === 1 && await page.locator('#suggest').isVisible()) { await layout(page, 'the street handoff, offered', ['#handoff', '#suggest'], { still: true, picture: false }); console.log('     the street handoff was measured with the helper on the screen'); }
      await tap(page, '#' + key);
    }
    await settle(page);
    // The Grow tab after the player's own purchase or switch: the card just pressed is rewritten, and on a small phone
    // its new words can wrap differently and move the cards under it by a line. That one case is not held here.
    if (['buy', 'method', 'policy'].includes(key)) seen = null;
  }
  // What the player owns that a purchase changes.
  const owned = s => JSON.stringify([s.crews.map(c => c.hands), s.jig, s.gauge]);
  const done = { split: false, slip: false, touch: false, twice: false, lack: false, asked: false };
  // Why the routing question went unmeasured, for the message when it does: times the player chose to stay or send
  // with a question up, and how each chance was lost (question gone by the tap, another tab, no button drawn).
  const why = { stay: 0, send: 0, gone: 0, tab: 0, button: 0 };
  const seenIn = { agree: 0, needy: 0, resets: 0, badge: 0, advice: 0, stand: 0 };
  // The routing question on the smallest phone, once: both answers and the suggestion under them are on the screen in
  // both languages and nothing scrolls (at 2.2.1 the question pushed the page ten pixels with no press).
  async function askedFits() {
    if (done.asked) return;
    if ((await snapshot(page)).tab !== 'work') { why.tab++; return; }
    if (!(await page.locator('#routeGo').count())) { why.button++; return; }
    done.asked = true;
    await page.setViewportSize({ width: 320, height: 568 });
    const wide = process.env.INTERN_WIDE ? await page.addStyleTag({ content: `*{letter-spacing:${Number(process.env.INTERN_WIDE)}em!important}` }) : null;
    for (const language of ['tr', 'en']) {
      await tap(page, '#language');
      assert.equal(await page.locator('html').getAttribute('lang'), language);
      await layout(page, `320px town, the routing question, ${language}`, ['#routeGo', '#stay', '#suggest', '#crew-0'], { still: true, picture: false, spare: SPARE });
    }
    if (wide) await wide.evaluate(el => el.remove());
    await page.setViewportSize(phoneSize);
    // The screen just changed size under the script, which no hand does between two taps: the bars the short phone
    // hides come back and the crews move. Give the browser a real moment to lay the new size out, then let the
    // page's 300 ms pass before the next tap (without this a tap on a crew was dropped as moved in 3 of 9 runs).
    await nap(150);
    await settle(page);
    // The first stretch lets the page draw at the new size (which is when it notes that the crews moved); the second
    // lets its 300 ms pass.
    await page.clock.runFor(320);
    await settle(page);
    await page.clock.runFor(320);
  }
  // A press that starts before the page is redrawn and ends after it still buys: the card under the finger is not
  // replaced while the finger is down (a redraw is forced here; in play a changed rate on any card causes one).
  async function splitPress(id) {
    const before = owned((await snapshot(page)).state), box = await page.locator(id).boundingBox();
    const node = await page.locator(id).elementHandle();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.clock.fastForward(500);
    await settle(page);
    assert.equal(await node.evaluate(el => el.isConnected), true, 'the card under a held finger was replaced by a redraw');
    await page.mouse.up();
    await settle(page);
    assert.notEqual(owned((await snapshot(page)).state), before, 'a press that began before a redraw and ended after it bought nothing');
    await page.clock.fastForward(300);
    await settle(page);
    assert.equal(await node.evaluate(el => el.isConnected), false, 'the redraw that waited for the finger never ran');
  }
  // The same on a touch screen, where the click comes a while after the finger lifts: the redraw that waited for the
  // finger also waits for that click. A press that makes no click (it became a scroll) lets the redraw run 350 ms on.
  async function splitTouch(id) {
    const before = owned((await snapshot(page)).state);
    const finger = async (type, node) => node.evaluate((el, type) => { const r = el.getBoundingClientRect(); el.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); }, type);
    const live = node => node.evaluate(el => el.isConnected);
    // No click: the fallback.
    let node = await page.locator(id).elementHandle();
    await finger('pointerdown', node);
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.clock.fastForward(500); await settle(page);
    assert.equal(await live(node), true, 'the card under a held finger (touch) was replaced by a redraw');
    await finger('pointerup', node);
    await page.clock.fastForward(200); await settle(page);
    assert.equal(await live(node), true, 'the redraw ran 200 ms after the finger lifted, before a click could arrive');
    await page.clock.fastForward(200); await settle(page);
    assert.equal(await live(node), false, 'with no click, the redraw that waited for the finger never ran');
    // With the click 150 ms after the lift.
    node = await page.locator(id).elementHandle();
    await finger('pointerdown', node);
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.clock.fastForward(500); await settle(page);
    await finger('pointerup', node);
    await page.clock.fastForward(150); await settle(page);
    assert.equal(await live(node), true, 'the redraw ran between the lift and the click');
    await node.evaluate(el => el.click());
    await settle(page);
    assert.notEqual(owned((await snapshot(page)).state), before, 'a touch press that began before a redraw bought nothing when its click arrived');
    await page.clock.fastForward(300); await settle(page);
    assert.equal(await live(node), false, 'the redraw that waited for the click never ran');
  }
  // Two taps a tenth of a second apart on the card that alternates hiring and training buy once, and the card said
  // beforehand what it would sell next and for how much.
  async function twice(id) {
    const before = (await snapshot(page)).state, was = view(before);
    const then = await page.locator(id + ' .then').innerText();
    assert.match(then, /\d/, 'the hands card does not show its next price before the tap');
    const box = await page.locator(id).boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    const price = was.offers.find(o => o.what === 'hands' && '#buy-hands-' + o.index === id).cost;
    await page.touchscreen.tap(x, y);
    await settle(page);
    await page.clock.fastForward(100);
    await page.touchscreen.tap(x, y);
    await settle(page);
    const after = (await snapshot(page)).state;
    assert.equal(after.crews.reduce((n, c) => n + c.hands, 0), before.crews.reduce((n, c) => n + c.hands, 0) + 1, 'two quick taps on the hands card bought twice');
    assert.ok(after.coins >= before.coins - price, `two quick taps spent ${before.coins - after.coins}; the card showed ${price}`);
    assert.ok(then.includes(String(view(after).offers.find(o => o.what === 'hands' && '#buy-hands-' + o.index === id)?.cost ?? '')), `the card said “${then}” before the tap; its next price is another`);
    await page.clock.fastForward(700); await settle(page);
  }
  // A tap on a greyed card says what is missing, on the card's own cost line, and moves nothing.
  async function greyed() {
    // Where the layout puts each control and how tall it is (the tapped card pulses for a moment: a scale, not a move).
    const tops = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#entry button[id]')].map(b => { let y = 0; for (let at = b; at; at = at.offsetParent) y += at.offsetTop; return [b.id, y + '+' + b.offsetHeight]; })));
    for (const [tabName, pick, line] of [['shop', '.shop .cell:disabled[data-lack]:not([data-lack=""])', 'i'], ['work', '#suggest:disabled[data-lack]:not([data-lack=""])', '#suggestNote']]) {
      await tap(page, '#tab-' + tabName); await settle(page);
      const card = page.locator(pick + ':visible').first();
      if (!(await card.count())) { assert.notEqual(tabName, 'shop', 'an offer the player cannot pay for is not greyed'); continue; }
      const words = () => card.locator(line).innerText();
      const before = await words(), where = await tops(), box = await card.boundingBox();
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await settle(page);
      const said = await words();
      assert.ok(said !== before && /\d/.test(said), `a tap on a greyed card (${tabName}) said nothing new: “${before}” then “${said}”`);
      assert.deepEqual(await tops(), where, `a tap on a greyed card (${tabName}) moved a control`);
      await page.clock.fastForward(2200); await settle(page);
      assert.notEqual(await words(), said, 'the card did not go back to its price');
    }
    return true;
  }
  // No text on the screen shows a placeholder or a value that was never filled in (every look in the Company, every
  // tab of every fixture in both languages, the note on return, the account).
  async function filled(where) {
    const seen = await page.evaluate(() => document.body.innerText);
    const bad = seen.match(/.{0,40}([{}]|undefined|NaN).{0,40}/);
    assert.ok(!bad, `${where}: the screen reads “${bad?.[0]}”`);
  }
  // The Company's voices in the page itself: the rows, the tabs' badges, the card and Jo, against the one list
  // (company.js `voices`) on the state the page reports. On the bench, the reset's words and its button.
  async function agree(g, where) {
    const dom = await page.evaluate(() => ({ g: window.internState(), need: [0, 1, 2].map(i => document.getElementById('shop-' + i)?.dataset.need ?? null), flag: [0, 1, 2].map(i => document.getElementById('co-flag-' + i)?.textContent ?? null),
      badge: ['work', 'bench'].map(name => (document.getElementById(name + 'Badge').hidden ? 0 : Number(document.getElementById(name + 'Badge').textContent))),
      why: document.getElementById('suggest').dataset.why, act: document.getElementById('suggest').dataset.co, optional: document.getElementById('suggest').dataset.optional, name: document.getElementById('suggestName').textContent, note: document.getElementById('suggestNote').textContent,
      jo: document.getElementById('voice').dataset.jo,
      said: document.getElementById('voice').textContent, set: document.getElementById('coSet') ? [document.getElementById('coSet').querySelector('b')?.textContent ?? document.getElementById('coSet').textContent, document.getElementById('coSet').disabled] : null, story: document.getElementById('story').textContent }));
    // The state and the screen are read in one look: a tick queued between two looks would make them differ.
    g = dom.g;
    if (!(g.screen === 'play' && g.state?.co && !g.state.late) || g.account) return;
    const v = company.view(g.state.co), four = company.voices(v, g.shown, g.state.t - g.state.said.at <= 15000 ? g.state.said : null), first = four.card;
    seenIn.agree++;
    if (four.rows.some(Boolean)) seenIn.needy++;
    if (first.optional) seenIn.optional = (seenIn.optional ?? 0) + 1;
    await filled(where);
    if (dom.need[0] !== null) four.rows.forEach((need, i) => assert.ok(dom.need[i] === (need ?? '') && Boolean(dom.flag[i]) === Boolean(need), `${where}: the row of workshop ${i + 1} shows “${dom.need[i]}” (${dom.flag[i]}); its need is ${need}`));
    // One badge is lit: on the tab where the first thing on the list is done.
    assert.deepEqual(dom.badge, [four.badge.tab === 'work' ? four.badge.n : 0, four.badge.tab === 'bench' ? four.badge.n : 0], `${where}: the badges read ${dom.badge}; the first thing on the list is ${first.what} (${four.badge.tab})`);
    assert.deepEqual([dom.why, dom.act, dom.optional], [first.why, first.what === 'handoff' ? 'handoff' : first.what === 'none' ? '' : [first.what, first.shop, first.band ?? ''].join('-'), String(Boolean(first.optional))], `${where}: the card is not the first thing on the list (${JSON.stringify(first)})`);
    assert.ok(v.todo.length > 0 && !/nothing needs you|sana gerek yok/i.test(dom.name + dom.said), `${where}: a voice says that nothing needs the player (“${dom.name}”, “${dom.said}”)`);
    if (first.shop >= 0) assert.ok((dom.name + ' ' + dom.note).includes(String(first.shop + 1)), `${where}: the card should name workshop ${first.shop + 1}: “${dom.name}”`);
    assert.equal(/optional|[İi]steğe bağlı/i.test(dom.name), Boolean(first.optional), `${where}: ${JSON.stringify(first)} reads “${dom.name}”`);
    assert.equal(dom.jo, four.jo.event ? four.jo.k : 'standing', `${where}: Jo's line is ${dom.jo}`);
    // Jo's standing line is the same first thing: the same workshop, and optional exactly when the card is.
    if (!four.jo.event && dom.said) {
      if (first.shop >= 0) assert.ok(dom.said.includes(String(first.shop + 1)), `${where}: Jo should speak of workshop ${first.shop + 1}: “${dom.said}”`);
      assert.equal(/optional|[İi]steğe bağlı/i.test(dom.said), Boolean(first.optional), `${where}: ${JSON.stringify(first)}, and Jo says “${dom.said}”`);
      seenIn.counts = (seenIn.counts ?? 0) + 1;
    }
    const p = !v.at && g.shown >= 0 ? v.shops[g.shown].proposal : null;
    if (p && dom.set && g.tab === 'bench') {
      seenIn.resets++;
      const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
      if (p.shift === 0) assert.ok(dom.set[1] && !/\d/.test(dom.set[0]), `${where}: a reset by 0 is offered (“${dom.set[0]}”)`);
      else {
        assert.ok(dom.set[0].includes(signed(-p.shift)), `${where}: the button says “${dom.set[0]}”; the reset is ${signed(-p.shift)}`);
        // The words give the centre and the reset, or (failing by count, held, a door, a lone far dot) no reset at all: never another number.
        const nums = dom.story.match(/[+−]\d+/g) ?? [], both = [signed(p.shift), signed(-p.shift)];
        assert.ok(nums.every(n => both.includes(n)) && (/reset by [+−]\d|[+−]\d+ ayar/i.test(dom.story) ? both.every(n => nums.includes(n)) : true), `${where}: the words (“${dom.story}”) and the button (“${dom.set[0]}”) differ`);
      }
    }
  }
  // The end of the Company: the account is on the table, with the run's own three lines and Jo's sentence, and no
  // marks. It cannot be dismissed, a tap in its first 600 ms hands nothing over, it is there again after a reload,
  // and its one button opens chapter 5.
  async function passAccount(g, where) {
    assert.ok(g.state.stage === 3 && g.state.co.closing && !g.state.late, `${where}: the account is shown outside the end of the Company`);
    const acc = company.account(company.view(g.state.co));
    const read = async () => page.evaluate(() => ({ lines: [...document.querySelectorAll('#accountBody p')].map(p => p.textContent), title: document.getElementById('accountTitle').textContent, open: document.getElementById('accountDialog').open }));
    const shown = await read();
    assert.ok(shown.open && shown.lines.length === 5 && shown.title, `${where}: the account shows ${shown.lines.length} lines`);
    assert.ok(shown.lines[0].includes(String(acc.back)) && shown.lines[0].includes(String(acc.made)) && shown.lines[1].includes(String(acc.sets)) && shown.lines[1].includes(String(acc.sets - acc.spare)) && shown.lines[2].includes(String(acc.reads)) && shown.lines[4].includes('Jo'), `${where}: the account does not give the run's numbers: ${JSON.stringify(shown.lines)} against ${JSON.stringify(acc)}`);
    assert.match(shown.lines[3], new RegExp(`Your line: about ${acc.per} in 100.*A careful line: about ${acc.careful} in 100`), `${where}: the account does not compare the run with a careful line`);
    assert.ok(!/[★☆⭐]|\bgrade\b|\bscore\b|perfect|excellent|well done|\bpuan\b|\bnot\b.*:|mükemmel|aferin/i.test(shown.lines.join(' ').replace(/\d+ not\./g, '')), `${where}: the account gives a mark: ${JSON.stringify(shown.lines)}`);
    await filled(where + ', the account');
    await layout(page, 'the account of the chapter', ['#accountOk'], { picture: false });
    await shot(page, 'intern-company-account');
    await page.keyboard.press('Escape'); await settle(page);
    assert.ok((await read()).open, `${where}: the account was dismissed without being passed`);
    // The line stands while it is read.
    await skip(20, 2000);
    assert.deepEqual((await snapshot(page)).state.co, g.state.co, `${where}: the line moved while the account was on the table`);
    // A reload while it shows: it is there again, the same, and a tap as it opens hands nothing over.
    await page.reload();
    await waitScreen('menu', 'cover over the account');
    await tap(page, '#play');
    await waitScreen('play', 'the account after a reload');
    await settle(page);
    const again = await read();
    assert.ok(again.open && JSON.stringify(again.lines) === JSON.stringify(shown.lines), `${where}: after a reload the account reads ${JSON.stringify(again.lines)}`);
    await tap(page, '#accountOk'); await settle(page);
    assert.ok((await read()).open && (await snapshot(page)).state.stage === 3, `${where}: a tap as the account opened handed the line over`);
    await page.clock.fastForward(700); await settle(page);
    for (const language of ['tr', 'en']) {
      await page.evaluate(() => document.getElementById('language').click()); await settle(page);
      await page.clock.fastForward(700); await settle(page);
      assert.equal(await page.locator('html').getAttribute('lang'), language);
      await filled(`${where}, the account, ${language}`);
      const translated = await read();
      assert.ok(translated.open, 'the account closed on a change of language');
      if (language === 'tr') assert.match(translated.lines[3], new RegExp(`100 işten yaklaşık ${acc.per}.*Özenli bir hatta yaklaşık ${acc.careful}`), `${where}: the Turkish account omits the careful-line comparison`);
      await layout(page, `the account of the chapter, ${language}`, ['#accountOk'], { picture: false });
    }
    await tap(page, '#accountOk'); await settle(page);
    const after = await snapshot(page);
    assert.ok(after.state.stage === 4 && after.state.late && !after.account, `${where}: the account's button did not open chapter 5`);
    assert.equal(await page.locator('#chipLit').isVisible(), false, 'chapter 5 opens with a frozen Lit counter');
    seenIn.account = (seenIn.account ?? 0) + 1;
  }
  // Chapters 2 and 3: the Bench badge counts every unit that waits there; the advice names no card that is greyed;
  // the slot where people speak is never blank while something waits for the player.
  async function early(g, where) {
    const dom = await page.evaluate(() => ({ g: window.internState(), badge: document.getElementById('benchBadge').hidden ? 0 : Number(document.getElementById('benchBadge').textContent), advice: document.getElementById('facts').dataset.advice ?? '',
      greyed: ['jig', 'gauge'].filter(what => document.getElementById('buy-' + what)?.disabled), quiet: document.getElementById('voice').dataset.quiet, lang: document.documentElement.lang, hands: document.querySelector('.handsLine')?.textContent ?? null }));
    g = dom.g;
    if (!(g.screen === 'play' && g.state && (g.state.stage === 1 || g.state.stage === 2) && !g.state.late && !g.paused && !g.away)) return;
    const v = view(g.state), waits = v.piled + (g.state.bench.phase === 'open' ? 1 : 0);
    assert.equal(dom.badge, waits, `${where}: the Bench badge reads ${dom.badge} with ${waits} waiting there (tab ${g.tab}, bench ${g.state.bench.phase}, flagged ${v.piled}, page view ${g.view.piled}, solo ${Boolean(g.state.solo)}, coach ${Boolean(g.state.coach)})`);
    if (waits) seenIn.badge++;
    if (g.tab === 'shop' && dom.advice) { seenIn.advice++; assert.ok(!dom.greyed.includes(dom.advice), `${where}: the advice praises the ${dom.advice}, which is greyed`); }
    if (g.state.stage === 1 && g.state.bench.phase === 'open' && g.tab === 'work' && dom.hands !== null) assert.ok(dom.hands.startsWith(GROWTH[dom.lang].onBench.split('{')[0]), `${where}: a unit is open on the bench and the Work strip says “${dom.hands}”`);
    const waiting = v.canHandoff || v.route || (waits > 0 && g.tab !== 'bench') || (v.suggest && g.tab !== 'shop');
    if (waiting && !g.state.solo && g.tab !== 'bench') { seenIn.stand++; assert.equal(dom.quiet, 'false', `${where}: something waits for the player and the slot where people speak is blank`); }
  }
  // A tap on a card that has just moved under the finger, at a point the card did not cover before, does nothing;
  // the same tap 400 ms later buys.
  async function slipPress(id) {
    const before = owned((await snapshot(page)).state);
    await page.evaluate(() => { document.getElementById('voice').style.marginTop = '40px'; });
    await page.clock.fastForward(250);
    await settle(page);
    const box = await page.locator(id).boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 4);
    await settle(page);
    assert.equal(owned((await snapshot(page)).state), before, 'a tap on a card that had just moved under the finger bought it');
    await page.clock.fastForward(500);
    await settle(page);
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 4);
    await settle(page);
    assert.notEqual(owned((await snapshot(page)).state), before, 'a tap on a card that has stood still for 400 ms did nothing');
    await page.evaluate(() => { document.getElementById('voice').style.marginTop = ''; });
    await page.clock.fastForward(500);
    await settle(page);
  }
  // Nothing moves under a finger (chapters 1 to 3): while the screen and the tab are the same, the top of every
  // tappable control stays where it was (but see the Grow tab in press). On a full phone, something to use or read is always in the lower third.
  let seen = null;
  async function unmoved(where) {
    const now = await page.evaluate(() => {
      const g = window.internState();
      if (g.screen !== 'play' || !g.state || (g.state.stage > 2 && !(g.state.co && !g.state.late)) || g.paused || g.away) return null;
      const tops = {};
      let low = 0;
      for (const el of document.querySelectorAll('#entry button, #entry input, #entry progress, #hud *, header button')) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
        // Where the layout puts it: a press animation scales a control for a moment without moving it.
        const place = el => { let y = 0; for (let at = el; at; at = at.offsetParent) y += at.offsetTop; return y; };
        if (el.id && el.matches('button, input')) tops[el.id] = place(el);
        if (el.closest('#entry')) low = Math.max(low, r.bottom);
      }
      const parts = ['lead', 'instrument', 'actions', 'strip', 'panel', 'facts', 'voice'].map(id => id + ' ' + Math.round(document.getElementById(id).getBoundingClientRect().height)).join(', ') + ' [strip: ' + [...document.getElementById('strip').querySelectorAll('*')].filter(el => el.getClientRects().length).map(el => (el.id || el.className) + ' ' + Math.round(el.getBoundingClientRect().height)).join(' ') + '] [above: ' + (g => { const out = []; for (let el = g; el && el.id !== 'workspace' && el !== document.body; el = el.parentElement) for (let b = el.previousElementSibling; b; b = b.previousElementSibling) if (b.getClientRects().length) out.push((b.id || b.className || b.tagName) + ' ' + Math.round(b.getBoundingClientRect().height * 10) / 10); return out.join(' '); })(document.getElementById('gauge') ?? document.getElementById('goBench')) + ' goal ' + [...document.getElementById('goal').children].map(c => Math.round(c.getBoundingClientRect().height * 10) / 10).join('/') + ']';
      // The words of the panel go into a failure message, so a card that rewrapped names itself.
      const words = document.getElementById('panel').innerText.replace(/\s*\n\s*/g, ' / ').slice(0, 700);
      // On the Company's screens no row, door-check button, bar or card ends in "…": a number cut short is a number not shown.
      const cut = g.state?.co && !g.state.late ? [...document.querySelectorAll('.shopKeys .cell b, .shopKeys .cell small, .shopHead small, .shopRow .now, .bar small, #suggest small, #suggest b')]
        .filter(el => el.getClientRects().length && el.scrollWidth > el.clientWidth + 1).map(el => el.textContent) : [];
      const voice = document.getElementById('voice'), heard = !voice.hidden && getComputedStyle(voice).display !== 'none' && getComputedStyle(voice).whiteSpace !== 'nowrap';
      return { cut, clip: heard ? voice.scrollHeight - voice.clientHeight : 0, said: voice.textContent, key: [g.key, document.documentElement.lang, innerWidth, innerHeight].join('|'), tops, low, height: innerHeight, parts: parts + '; panel: ' + words };
    });
    if (!now) { seen = null; return; }
    assert.deepEqual(now.cut, [], `${where}: words cut short with an ellipsis (${now.key})`);
    assert.ok(now.clip <= 1, `${where}: the words of whoever is speaking are cut off by ${now.clip}px (${now.key}: ${now.said})`);
    if (seen && seen.key === now.key) {
      for (const [id, top] of Object.entries(now.tops)) {
        if (id in seen.tops) assert.ok(Math.abs(seen.tops[id] - top) <= 1, `${where}: #${id} moved from ${seen.tops[id]} to ${top} on the same screen (${now.key}; heights were ${seen.parts}; now ${now.parts})`);
      }
    }
    if (now.height >= 800) assert.ok(now.low > now.height * 2 / 3 + 40, `${where}: the lower third of the phone is empty (${now.key}; lowest control ends at ${Math.round(now.low)})`);
    seen = now;
  }
  async function drive(stop, what) {
    for (let i = 0; i < 3000; i++) {
      if (await storyOpen()) {
        seen = null;
        const card = (await snapshot(page)).state.journey.card;
        if (card?.kind === 'handoff' || card?.kind === 'finish') {
          assert.match(await text(page, '#cardDetail'), /\d/, `${what}: chapter results are missing`);
          await dismissStory(what, { pages: 3, all: true });
        } else await dismissStory(what);
        continue;
      }
      if (!done.lack) { const at = await snapshot(page); if (at.screen === 'play' && at.state?.stage === 1 && at.state.bench.phase !== 'open' && !at.state.solo && !at.state.coach && at.view.offers.some(o => o.have < o.cost)) done.lack = await greyed(); }
      const g = await snapshot(page);
      await unmoved(what);
      if (g.screen === 'play' && g.state?.co && !g.state.late) await agree(g, what);
      else if (g.screen === 'play' && g.state && (g.state.stage === 1 || g.state.stage === 2) && !g.state.late) await early(g, what);
      assert.ok(!g.away && !g.paused, `${what}: a dialog opened by itself`);
      if (g.account) { await passAccount(g, what); continue; }
      if (stop(g.state, g)) return g.state;
      if (g.screen !== 'play') throw new Error(`${what}: the page left play for ${g.screen} (chapter ${g.state?.stage}, turn ${i})`);
      // In the Company the scripted player does what the strip offers, so every press there is the strip's own button or the bench's.
      const v = view(g.state), action = choose(g.state.co && !g.state.late ? 'line-cold' : 'sensible', g.state, v);
      if (!action) { await skip(v.nw ? (v.nw.home ? 6 : Math.min(20, v.nw.out + 0.3)) : g.state.late?.order ? Math.min(20, v.late.eta + 0.3) : 2); continue; }
      await press(g, action);
      await skip(2);
    }
    throw new Error(`timed out driving the page to: ${what}`);
  }
  // Every tab of a managing chapter, at the smallest phone, in both languages: nothing scrolls, the tabs stay in reach.
  async function compact(label, tabs, controls = {}) {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => window.scrollTo(0, 0));
    for (const language of ['tr', 'en']) {
      await tap(page, '#language');
      assert.equal(await page.locator('html').getAttribute('lang'), language);
      const tops = new Set();
      for (const name of tabs) {
        await tap(page, '#tab-' + name);
        tops.add(Math.round(await page.evaluate(() => document.getElementById('tabs').getBoundingClientRect().top)));
        assert.equal(tops.size, 1, `320px ${label} ${name}, ${language}: the tab row moved`);
        await layout(page, `320px ${label} ${name}, ${language}`, ['#language', '#pause', '#tab-work', '#tab-bench', '#tab-people', ...(controls[name] ?? [])],
          // On a short phone the offers and the people take the picture's place in chapters 2 and 3.
          { still: true, spare: SPARE, picture: !(await page.evaluate(() => document.body.dataset.fill === 'true')) || !(['shop', 'people'].includes(name) || label === 'company') });
        await goal(`${label} ${name}, ${language}`);
      }
    }
    await tap(page, '#tab-work');
    await page.setViewportSize(phoneSize);
    // The Company's Line tab is three rows of numbers on any phone: the picture is on its Bench and People tabs.
    await layout(page, `phone ${label}`, ['#tab-work'], { still: true, picture: label !== 'company' });
  }

  async function roundFivePhone(start) {
    async function open(state) {
      // Start on a paused clock, so the first state changes are the taps under test.
      await page.evaluate(([key, save]) => {
        localStorage.clear();
        localStorage.setItem(key, JSON.stringify({ ...save, at: Date.now() }));
      }, [SAVE, { ...start, state }]);
      await page.reload();
      await waitScreen('menu', 'cover over a round 5 Company fixture');
      await playFromCover('round 5 Company catch-up');
      await waitScreen('play', 'round 5 Company fixture in play');
    }
    const touch = async selector => { await tap(page, selector); await settle(page); };
    const badge = async () => await page.locator('#benchBadge').isVisible() ? Number(await text(page, '#benchBadge')) : 0;

    // A1, A2, A8. Give the first pull the fresh instruction that sends a cold player to the tray.
    const fresh = structuredClone(start.state);
    fresh.said = { k: 'coFirst', a: 2, at: fresh.t };
    fresh.co.told = true;
    await open(fresh);
    assert.match(await text(page, '#voice'), /pull/i, 'the fixture has no first-pull advice');
    assert.equal(await page.locator('#suggest').getAttribute('data-co'), 'pull-1-', 'the fixture has no first-pull card');
    await touch('#suggest');
    assert.match(await text(page, '#voice'), /tray/i, 'Jo after Pull one lamp still asks to pull it');
    await touch('#co-pull-1'); await touch('#co-pull-1');
    assert.equal(await badge(), 3, 'Bench badge did not show three waiting samples');
    await touch('#tab-bench');
    assert.equal(await badge(), 2, 'Bench badge counted the sample on the gauge as still on the tray');
    await setGauge(page, 50);
    await touch('#coRead');
    assert.equal(await badge(), 2, 'Bench badge did not fall to two after one reading');
    const waiting = (await snapshot(page)).state.co;
    const lay = () => page.evaluate(() => [...document.querySelectorAll('main *')].filter(e => e.offsetParent && e.id).map(e => { const r = e.getBoundingClientRect(); return [e.id, Math.round(r.top), Math.round(r.height)]; }));
    const layBefore = await lay();
    const moreAt = await page.locator('#coMore').boundingBox();
    await touch('#coMore');
    const taken = (await snapshot(page)).state.co;
    assert.deepEqual([taken.pulls, taken.at?.shop, taken.at?.off], [waiting.pulls, waiting.tray[0].shop, waiting.tray[0].off], 'Pull another bypassed a waiting sample of its workshop');
    const readAt = await page.locator('#coRead').boundingBox();
    assert.ok(moreAt && readAt && Math.abs(moreAt.x - readAt.x) <= 1 && Math.abs(moreAt.y - readAt.y) <= 1,
      `Gauge a sample moved the Read button under the finger: ${JSON.stringify(moreAt)} to ${JSON.stringify(readAt)}; changed ${JSON.stringify((await lay()).filter(([id, top, h]) => !layBefore.some(b => b[0] === id && b[1] === top && b[2] === h)))}; before ${JSON.stringify(layBefore)}`);
    await setGauge(page, 50);
    await touch('#coRead');
    assert.equal(await badge(), 1, 'Bench badge did not fall to one after two readings');

    // A7. Work with two different workshops on the tray, so a button cannot pass by moving a different sample to its ID.
    const tray = structuredClone(start.state);
    for (const shop of [0, 1, 2]) company.act(tray.co, 'pull', shop);
    company.act(tray.co, 'take', 0);
    const putBack = shop => page.locator('.trayRow').filter({ hasText: new RegExp(`Workshop ${shop}:`) }).locator('button', { hasText: 'Put back' });
    async function openTray() {
      await open(tray);
      await touch('#tab-bench');
      await touch('#coBackAt');
      await page.clock.runFor(320); await settle(page);
    }
    async function tapAt(box) {
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await settle(page);
    }
    async function stillAt(button, before, message) {
      const after = await button.boundingBox();
      assert.ok(after && Math.abs(after.x - before.x) <= 1 && Math.abs(after.y - before.y) <= 1, message);
    }
    await openTray();
    const thirdBefore = await putBack(3).boundingBox();
    await tapAt(await putBack(2).boundingBox());
    await stillAt(putBack(3), thirdBefore, 'Put back moved the next sample’s button');
    await tapAt(thirdBefore);
    assert.equal((await snapshot(page)).state.co.tray.length, 0, 'A second Put back tap at the original position missed');

    await openTray();
    const beforeRead = await putBack(3).boundingBox();
    await touch('.trayRow button:has-text("Workshop 2: gauge it")');
    await setGauge(page, 50);
    await touch('#coRead');
    await touch('#coLeave');
    await stillAt(putBack(3), beforeRead, 'Reading a sample moved the remaining sample’s Put back button');

    // A4, A9. The first on-mark dot does not overrule a failing count. One second finishes a batch with one more
    // comeback while the verdict, recommended action and estimate stay the same. The open table must redraw.
    const batch = structuredClone(start.state), shop = batch.co.shops[1];
    const [made, good, back] = company.second(shop);
    Object.assign(shop, { bm: company.BATCH - made, bg: 20_000 - good, bb: 11_000 - back, bs: 20, lg: 20_000, lb: 10_000, ls: 20 });
    batch.co.at = { shop: 1, epoch: shop.epoch, off: 0, gauge: 50, moved: true };
    batch.co.told = true;
    await open(batch);
    await touch('#tab-bench');
    await touch('#coRead');
    assert.match(await text(page, '#story'), /Customers sent back 10/, 'the bench fixture did not start at ten comebacks');
    assert.doesNotMatch(await text(page, '#voice'), /ordinary scatter/i, 'Jo called a failing count ordinary scatter');
    await skip(1, 1000);
    assert.equal(Math.round((await snapshot(page)).state.co.shops[1].lb / 1000), 11, 'the bench fixture did not finish an eleven-comeback batch');
    assert.match(await text(page, '#story'), /Customers sent back 11/, 'Bench table stayed one comeback behind');

    // A3. This batch once put ±12 on the card while the row offered only ±16. Any door the card recommends
    // in this position must also have an enabled control in the same workshop's row.
    const door = structuredClone(start.state);
    for (const workshop of door.co.shops) Object.assign(workshop, { centre: 0, lb: 0, lg: 40_000 });
    Object.assign(door.co.shops[0], { spread: 4500, centre: 5500, held: true, lg: 37_440, lb: 3150, ls: 30 });
    await open(door);
    const band = (await page.locator('#suggest').getAttribute('data-co')).match(/^band-(\d+)-(\d+)$/);
    assert.ok(band, 'the measured workshop did not produce a door card');
    assert.equal(await page.locator(`#shop-${band[1]} button#co-band-${band[1]}-${band[2]}:enabled`).count(), 1, `Door card offers ±${band[2]} without that control on the workshop row`);

    // The new notes must fit where the badge and hollow dots are visible, including under the wide-font setting.
    door.co.shops[2].reads = [2];
    door.co.shops[2].fresh = 0;
    door.co.shops[2].epoch = 1;
    door.co.shops[2].held = true;
    await open(door);
    await page.setViewportSize({ width: 320, height: 568 });
    const wide = process.env.INTERN_WIDE ? await page.addStyleTag({ content: `*{letter-spacing:${Number(process.env.INTERN_WIDE)}em!important}` }) : null;
    for (const language of ['en', 'tr']) {
      if (await page.locator('html').getAttribute('lang') !== language) await touch('#language');
      assert.match(await text(page, '#coLineNote'), language === 'en' ? /optional work/ : /isteğe bağlı/);
      assert.match(await text(page, '#panel .coNote'), language === 'en' ? /Hollow dots.*method change/ : /İçi boş.*yöntem değiş/);
      await layout(page, `320px Line with an optional badge and hollow dots, ${language}`, ['#suggest'], { still: true, picture: false });
    }
    if (wide) await wide.evaluate(el => el.remove());
    await page.setViewportSize(phoneSize);
  }

  async function roundSixPhone(street, town, line) {
    async function open(save, change, { story = 0, theme = 'garden' } = {}) {
      const state = structuredClone(save.state);
      change(state);
      await page.evaluate(([key, save, theme]) => {
        localStorage.clear();
        localStorage.setItem(key, JSON.stringify({ ...save, theme, at: Date.now() }));
      }, [SAVE, { ...save, state }, theme]);
      await page.reload();
      await waitScreen('menu');
      await playFromCover('round 6 fixture', { pages: story });
      await waitScreen('play');
      // WebKit can write the language back as the page unloads; these steps read English.
      if (await page.locator('html').getAttribute('lang') !== 'en') { await tap(page, '#language'); await settle(page); }
    }
    async function touch(id) { await tap(page, id); await settle(page); }
    async function toggleHelper(name, value, expected) {
      await touch('#pause');
      await waitOptions(true);
      if (await page.locator('#helperOptions').getAttribute('open') === null) await touch('#helperOptions summary');
      const choice = pick => page.locator(`[data-setting="${name}"] [data-value="${pick}"]`);
      assert.equal(await choice(expected).getAttribute('aria-pressed'), 'true', `${name}: expected setting ${expected}`);
      await touch(`[data-setting="${name}"] [data-value="${value}"]`);
      assert.equal(await choice(value).getAttribute('aria-pressed'), 'true', `${name}: tapping did not change the setting`);
      await touch('#resume');
      await waitOptions(false);
    }
    await page.setViewportSize({ width: 320, height: 568 });
    await open(street, state => { state.coins = 2200; state.salvage = 150; state.journey.card = { kind: 'handoff', stage: 1, page: 1 }; }, { story: 1 });
    assert.equal((await saved(page)).state.journey.card, null, 'skipping a partially read handoff did not save the dismissal');
    assert.equal(await page.locator('#suggest').isVisible(), false, 'the purchase helper is already on the street');
    await touch('#tab-shop');
    for (let n = 1; n <= SHOP_PRACTICE; n++) {
      await touch('#buy-hands-0');
      assert.equal((await snapshot(page)).state.helpers.manualBuys, n, 'Grow did not count the hand purchase');
      assert.equal(await storyOpen(), n === SHOP_PRACTICE, 'the purchase helper arrived at the wrong count');
      await page.clock.runFor(700); await settle(page);
    }
    assert.match(await text(page, '#cardStory'), /bought 3 upgrades|3 iyileştirme/);
    await shot(page, 'intern-buy-helper');
    await dismissStory('purchase helper earned', { pages: 1, all: true });
    await touch('#tab-work');
    assert.match(await text(page, '#suggestName'), /helper/i);
    for (let n = 1; n <= SUGGEST_PRACTICE; n++) {
      await touch('#suggest');
      assert.equal((await snapshot(page)).state.helpers.suggestedBuys, n, 'the purchase helper did not record a successful purchase');
      if (n < SUGGEST_PRACTICE) {
        assert.equal(await page.locator('#suggest').getAttribute('data-wait'), 'true', 'a just-used suggestion gives no wait feedback');
        await page.clock.runFor(700); await settle(page);
      }
    }
    await toggleHelper('suggestion', 'off', 'on');
    assert.equal(await page.locator('#suggest').isVisible(), false, 'a switched-off purchase helper is still present');

    // An ordinary fit at the Allotment still has an unambiguous next unit if tapped during its hold.
    await open(street, state => { state.crews[0].site = -1; state.crews[0].w.forEach(worker => { worker.task = 0; worker.end = 0; }); });
    await touch('#tab-bench');
    if ((await snapshot(page)).state.bench.phase === 'closed') await touch('#open');
    const beforeFit = (await snapshot(page)).state;
    await setGauge(page, beforeFit.bench.target + beforeFit.bench.spring);
    await touch('#test');
    assert.equal((await snapshot(page)).state.bench.phase, 'hold', 'a fit did not enter its hold');
    const held = await page.locator('#test').boundingBox();
    await touch('#test');
    const queued = await page.locator('#test').boundingBox();
    assert.ok(Math.abs(held.y - queued.y) <= 1, 'the waiting Test button moved after the second tap');
    assert.match(await text(page, '#test'), /queued/i, 'the second Test tap did not acknowledge its queue');
    await skip(HOLD / 1000 + 0.5);
    const afterFit = (await snapshot(page)).state;
    assert.equal(afterFit.bench.phase, 'open', 'the queued next unit never opened');
    assert.equal(afterFit.benchN, beforeFit.benchN + 1, 'the queued tap changed more than one unit');
    assert.match(await text(page, '#streakStamp'), /1 perfect in a row/, 'the exact fit has no visible streak');

    await page.setViewportSize({ width: 390, height: 844 });
    await open(town, state => {
      state.coins = 2400;
      Object.assign(state.helpers, { manualBuys: SHOP_PRACTICE, suggestedBuys: SUGGEST_PRACTICE, manualSends: 0, legacyDispatch: false });
      state.journey.notices.helperSuggest = true;
    }, { story: 1, theme: 'kitchen' });
    await touch('#crew-0');
    await touch('#site-1');
    assert.equal((await snapshot(page)).state.helpers.manualSends, 1, 'the first hand send was missed');
    assert.equal(await storyOpen(), false, 'a single hand send unlocked dispatch');
    await touch('#crew-0');
    await touch('#site-2');
    assert.equal((await snapshot(page)).state.helpers.manualSends, SEND_PRACTICE, 'the second hand send was missed');
    assert.match(await text(page, '#cardTitle'), /Jo.*Dispatcher/);
    await dismissStory('dispatcher earned', { pages: 1, all: true });
    await toggleHelper('dispatcher', 'off', 'on');
    const beforeAuto = owned((await snapshot(page)).state);
    await toggleHelper('autoBuy', 'on', 'off');
    await skip(0.8, 400);
    assert.notEqual(owned((await snapshot(page)).state), beforeAuto, 'Inez did not make an affordable purchase when switched on');
    await toggleHelper('autoBuy', 'off', 'on');

    // One last hand reading and a correct Leave teach a real workshop. When the line returns held at that
    // workshop, its needed dot comes from Ravi while the player's hand count holds.
    await open(line, state => {
      state.journey.card = null;
      const shop = state.co.shops[0];
      Object.assign(shop, { lg: 39_000, lb: 1000, ls: 24, held: true, foreman: { count: 2, pending: 0, rule: null, reads: 0, last: null } });
      state.co.at = { shop: 0, epoch: shop.epoch, off: 0, gauge: 0, moved: false };
    }, { story: 0 });
    await touch('#tab-bench');
    const readButton = page.locator('#coRead'), readAt = await readButton.boundingBox();
    const prior = (await snapshot(page)).state.co.readsN;
    await page.touchscreen.tap(readAt.x + readAt.width / 2, readAt.y + readAt.height / 2);
    await settle(page);
    assert.equal((await snapshot(page)).state.co.readsN, prior, 'an untouched Company sample was accepted');
    assert.equal(await readButton.getAttribute('aria-disabled'), 'true', 'Read gives no indication of its unmet gauge requirement');
    await setGauge(page, 50);
    assert.equal(await readButton.getAttribute('aria-disabled'), 'false', 'moving the gauge did not enable Read');
    assert.equal((await readButton.boundingBox()).y, readAt.y, 'the Read button moved when its gauge note changed');
    await touch('#coRead');
    await touch('#coLeave');
    assert.match(await text(page, '#cardTitle'), /Ravi.*Foreman/);
    assert.match(await text(page, '#cardDetail'), /steady garden/);
    await dismissStory('foreman earned', { pages: 1, all: true });
    await touch('#tab-work');
    assert.equal(await page.locator('#co-seal-0').isVisible(), true, 'a trained workshop has no seal');
    for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      for (const language of ['tr', 'en']) {
        await touch('#language');
        await layout(page, `foreman seal, ${size.width}px, ${language}`, ['#co-seal-0', '#co-pull-0', '#tab-bench'], { still: true, picture: false });
        await goal(`trained line, ${language}`);
      }
    }
    await shot(page, 'intern-foreman');
    const trained = await saved(page);
    await open(trained, state => { state.co.shops[0].away = true; });
    const handReads = (await snapshot(page)).state.journey.current.reads;
    await skip(4.5, 1000);
    const automated = (await snapshot(page)).state, delegated = automated.co;
    assert.ok(delegated.shops[0].foreman.reads >= 1, 'Ravi did not take the needed reading');
    assert.equal(automated.journey.current.reads, handReads, 'a foreman reading counted as a hand reading');
    await toggleHelper('foreman', 'off', 'on');
    await skip(4.5, 1000);
    assert.equal((await snapshot(page)).state.co.shops[0].foreman.reads, delegated.shops[0].foreman.reads, 'the switched-off foreman kept reading');

    // A confirmed sign is a player choice on a sealed workshop. Inspect both choices before touching either.
    await open(trained, state => {
      for (const [i, shop] of state.co.shops.entries()) {
        Object.assign(shop, { held: true, lg: 39_000, lb: 1000, ls: 24,
          foreman: { count: company.FOREMAN_READS, pending: 0, rule: i === 0 ? 'leave' : i === 1 ? 'out' : 'count', reads: 1, last: 'sample' } });
        state.journey.notices['helperForeman' + i] = true;
      }
      Object.assign(state.co.shops[0], { reads: [18, 14, 14], fresh: 3, seen: 3, centre: 14_000, lg: 32_000, lb: 8000 });
    });
    const beforeDecision = (await snapshot(page)).state.co;
    assert.equal(await page.locator('#suggest').getAttribute('data-co'), 'set-0-', 'the trained workshop has no confirmed reset choice');
    await touch('#suggest');
    assert.equal((await snapshot(page)).tab, 'bench', 'the sealed reset did not open the decision on the Bench');
    assert.equal((await snapshot(page)).state.co.sets, beforeDecision.sets, 'opening the sealed decision reset the tool');
    assert.ok(await page.locator('#coSet').isEnabled() && await page.locator('#coLeave').isEnabled(), 'the sealed decision does not offer both Reset and Leave');
    await layout(page, 'foreman asks Reset or Leave', ['#coSet', '#coLeave'], { still: true, picture: false });
    await shot(page, 'intern-foreman-decision');
    await touch('#coLeave');
    const left = (await snapshot(page)).state.co;
    assert.equal(left.sets, beforeDecision.sets, 'Leave reset a sealed workshop');
    assert.equal(left.shops[0].foreman.leaveSeen, beforeDecision.shops[0].seen, 'the foreman forgot the player’s Leave decision');
    await touch('#tab-people');
    for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      for (const language of ['tr', 'en']) {
        await touch('#language');
        const cast = await text(page, '#panel');
        for (const i of [1, 2, 3]) assert.ok(cast.includes((language === 'tr' ? 'Bahçe ' : 'Garden ') + i), 'People omits a delegated garden');
        await layout(page, `all three foremen in People, ${size.width}px, ${language}`, ['#tab-people', '#chain'], { still: true, picture: false });
      }
    }
    await page.setViewportSize(phoneSize);
  }

  await page.addInitScript(() => {
    if (location.pathname === '/intern/') localStorage.setItem('hf-lab-send-localhost', '1');
  });
  // Keep the original whole-run trace fully manual in the Company. The trained foreman gets its own fixture below.
  await page.goto(`${base}/notes/button.js`);
  await page.evaluate(() => localStorage.setItem('intern:set:foreman', 'off'));
  // One known run on a clock that moves only when this script moves it: the seed is pinned through the page's test
  // hook, and the clock is paused once the page has loaded. INTERN_SEED plays another run.
  const seed = Number(process.env.INTERN_SEED) || 1;
  const t0 = new Date('2026-03-02T10:00:00Z');
  await page.clock.install({ time: t0 });
  await page.goto(`${base}/intern/?lang=en&labRunSource=agent&seed=${seed}`);
  await page.clock.pauseAt(new Date(t0.getTime() + 5000));
  console.log(`     intern phone run: seed ${seed}`);
  await waitScreen('menu');
  assert.equal(await title(), 'Intern to CEO');
  assert.equal(await page.evaluate(() => window.audioLog?.made ?? 0), 0);
  assert.ok(await page.locator('#recording').isVisible());
  assert.ok(await page.locator('#recordCover input[type=checkbox]').isVisible(), 'the cover names a switch that is not on it');
  assert.ok((await text(page, '#buildFoot')).includes(BUILD), 'the cover shows the build');
  await layout(page, 'phone cover', ['#play', '#pause', '#language']);

  await page.setViewportSize({ width: 320, height: 568 });
  await layout(page, '320px cover', ['#play']);
  await tap(page, '#pause');
  await waitOptions(true);
  assert.equal(await text(page, '#optionsTitle'), 'Options');
  for (const [name, value] of [['look', 'print'], ['sound', 'on'], ['chime', 'on'], ['comebackTiming', 'immediate']]) {
    assert.equal(await page.locator(`[data-setting="${name}"] [data-value="${value}"]`).getAttribute('aria-pressed'), 'true', `${name} starts at ${value}`);
  }
  assert.ok((await text(page, '#buildLine')).includes(BUILD), 'Options shows the build');
  await layout(page, '320px options', ['#resume']);
  await tap(page, '#resume');
  await waitOptions(false);
  await tap(page, '#language');
  assert.equal(await title(), 'Stajyerden CEO’ya');
  await layout(page, '320px Turkish cover', ['#play']);
  await tap(page, '#language');

  // First visit: the theme picker sits under Play. A garden pick redraws the cover; the run below plays the lamp.
  assert.equal(await page.locator('.themes button').count(), THEME_IDS.length);
  assert.equal(await page.locator('#theme-lamp').getAttribute('aria-pressed'), 'true');
  await tap(page, '#theme-garden');
  await until(page, () => document.body.dataset.theme === 'garden', 'the garden theme is drawn');
  assert.equal(await text(page, '#story'), THEMES.garden.en.titleStory);
  await layout(page, '320px garden cover', ['#play', '#theme-garden']);
  await tap(page, '#theme-lamp');
  await until(page, () => document.body.dataset.theme === 'lamp', 'the lamp theme is drawn again');

  // Chapter 1. A test with nothing adjusted is a miss that earns nothing and locks the bench for two seconds.
  await tap(page, '#play');
  await waitScreen('play');
  await settle(page);
  assert.ok(await storyOpen(), 'a new run starts with its opening card');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await layout(page, '320px opening card, reduced motion', ['#cardNext', '#cardSkip'], { still: true, card: true });
  assert.equal(await page.locator('#storyDialog').evaluate(el => el.getAnimations({ subtree: true }).length), 0, 'the opening card animates with reduced motion');
  await shot(page, 'intern-opening-320');
  await page.setViewportSize({ width: 390, height: 844 });
  await layout(page, '390px opening card', ['#cardNext', '#cardSkip'], { still: true, card: true });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await tap(page, '#cardImage'); await settle(page);
  assert.equal(await storyOpen(), false, 'a tap on the opening card art did not advance it');
  const initialGoal = await goal('first unit');
  assert.deepEqual([initialGoal.value, initialGoal.max], [0, 7], 'opening progress starts before four fits, two coaching turns, and a solo');
  assert.equal(await page.locator('.themes').count(), 0, 'the theme picker stays on the cover');
  assert.equal(await page.locator('#tabs').isVisible(), false, 'the first chapter is the bench alone');
  await layout(page, '320px first unit', ['#open'], { still: true });
  await shot(page, 'intern-bench-320');
  await tap(page, '#open');
  await settle(page);
  const first = (await snapshot(page)).state.bench;
  assert.equal(first.phase, 'open');
  assert.notEqual((await goal('open unit')).text[0], initialGoal.text[0], 'the goal still says to open the unit');
  await layout(page, '320px open unit', ['#gauge', '#test'], { still: true, spare: SPARE });
  // A finger that starts on the gauge's label and drags up over the words selects nothing.
  const from = await page.locator('#gaugeValue').boundingBox(), to = await page.locator('#heading').boundingBox();
  await page.mouse.move(from.x + 4, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 });
  await page.mouse.up();
  assert.equal(await page.evaluate(() => String(getSelection())), '', 'dragging from the gauge selected text');
  await tap(page, '#test');
  await settle(page);
  let run = (await snapshot(page)).state;
  assert.deepEqual([run.bench.failed, run.hand.n, run.hand.misses, run.hand.blind], [true, 0, 1, 1], 'an untouched test is a miss');
  assert.equal(await page.locator('#test').isDisabled(), true, 'the bench pauses after a miss');
  assert.equal(await page.locator('#test').getAttribute('data-wait'), 'true', 'the stopped Test button does not show its wait fill');
  await layout(page, '320px missed fit', ['#gauge', '#test'], { still: true, spare: SPARE });
  await skip(LOCK / 1000 + 0.1);
  assert.equal(await page.locator('#test').isDisabled(), false, 'the pause ends');
  run = await drive(s => s.hand.n === 1 && s.bench.phase === 'lit', 'the first fit');
  assert.equal((await goal('first fit')).value, 1, 'a fit did not advance chapter progress');
  assert.equal(await page.locator('#handoff').count(), 0, 'one fit does not offer the handoff');
  run = await drive(s => Boolean(s.coach), 'coaching starts');
  assert.deepEqual([run.hand.n, run.stage], [4, 0], 'coaching starts after four shown fits');
  assert.equal(await page.locator('#handoff, #open, #test').count(), 0, 'nothing to press while Mina tries');
  run = await drive(s => s.coach && s.bench.phase === 'open', 'Mina asks');
  await layout(page, '320px coaching question', ['#gauge', '#test'], { still: true, spare: SPARE });
  await tap(page, '#language');
  await layout(page, '320px coaching question, Turkish', ['#gauge', '#test'], { still: true, spare: SPARE });
  await tap(page, '#language');
  run = await drive(s => Boolean(s.solo), 'the watched solo');
  assert.equal(run.coachDone, true);
  assert.equal(await page.locator('#actions button:not(#skip)').count(), 0, 'the solo is watched or skipped, nothing else');
  run = await drive(s => s.stage === 1, 'the first handoff');
  assert.ok(run.marks[1] >= 50000 && run.marks[1] <= 120000, `the first handoff came at ${run.marks[1] / 1000} s`);

  // Chapter 2: the street.
  const streetStart = await saved(page);
  assert.equal(await page.locator('#tabs').isVisible(), true);
  assert.equal(await page.locator('#suggest').isVisible(), false, 'the purchase helper appeared before three hand purchases');
  await compact('street', ['work', 'bench', 'shop', 'people'], { shop: ['#buy-hands-0', '#method'] });
  await shot(page, 'intern-street');
  run = await drive(s => s.crews[0].hands >= 1, 'a hired hand');
  assert.equal((await saved(page)).state.crews[0].hands, run.crews[0].hands, 'a purchase is saved at once');

  // The cover does not end the run; a reload continues it exactly.
  await tap(page, '#pause');
  await waitOptions(true);
  await tap(page, '#storyReplay');
  await settle(page);
  assert.ok(await storyOpen(), 'the story does not replay from Options');
  assert.equal(await text(page, '#cardTitle'), THEMES.lamp.en.stage0, 'the story replay did not start at the bench');
  await tap(page, '#cardNext'); await settle(page);
  assert.equal(await text(page, '#cardTitle'), 'Chapter 1 complete', 'story replay skipped the first handoff');
  await dismissStory('story replay with first handoff');
  if (!(await snapshot(page)).paused) await tap(page, '#pause');
  await waitOptions(true);
  await tap(page, '#toMenu');
  await waitScreen('menu');
  assert.equal(runRecords().filter(r => r.data?.final).length, 0, 'returning to the cover ended the run');
  const beforeReload = await saved(page);
  await page.reload();
  await waitScreen('menu', 'cover after a real reload');
  assert.deepEqual((await snapshot(page)).state, beforeReload.state);
  assert.deepEqual(await saved(page), beforeReload, 'loading wrote nothing');
  // The cover of a saved run on the smallest phone: Play and the recording switch are both whole and on the screen.
  await page.setViewportSize({ width: 320, height: 568 });
  // INTERN_WIDE=0.04 sets every letter that much wider (em), the way a runner's faces can: the cover must still fit.
  if (process.env.INTERN_WIDE) await page.addStyleTag({ content: `*{letter-spacing:${Number(process.env.INTERN_WIDE)}em!important}` });
  await layout(page, '320px cover with a save', ['#play', '#recordCover input[type=checkbox]', '#recordCover'], { still: true, spare: SPARE });
  await page.setViewportSize(phoneSize);

  // A second, older cover of the same save never overwrites newer work.
  const stale = await page.context().newPage();
  await stale.addInitScript(key => window.addEventListener('storage', event => {
    if (event.key === key) event.stopImmediatePropagation();
  }, true), SAVE);
  await stale.goto(page.url());
  await until(stale, () => window.internState?.().screen === 'menu', 'second loaded cover');
  await page.bringToFront();
  await playFromCover('saved street resumes');
  await waitScreen('play');
  await settle(page);
  const hands = run.crews[0].hands;
  run = await drive(s => s.crews[0].hands > hands, 'a second purchase');
  assert.equal((await snapshot(stale)).state.crews[0].hands, hands, 'the second cover still holds the earlier state');
  await stale.evaluate(() => dispatchEvent(new Event('pagehide')));
  await nap(250);
  assert.equal((await saved(page)).state.crews[0].hands, run.crews[0].hands, 'a stale cover overwrote a purchase');
  await stale.close();
  await page.bringToFront();
  if ((await snapshot(page)).paused) { await tap(page, '#resume'); await waitOptions(false); }

  run = await drive(s => s.stage === 2, 'the second handoff');
  const townStart = await saved(page);
  assert.ok(run.hand.piled > 0 && run.learn[1] === 6, 'the street was handed over with its flagged work done by hand');

  // Chapter 3: the town. Options change the look, the sound and the theme of a running game.
  await tap(page, '#pause');
  await waitOptions(true);
  await tap(page, '[data-setting="look"] [data-value="blueprint"]');
  await tap(page, '[data-setting="sound"] [data-value="off"]');
  await tap(page, '[data-setting="chime"] [data-value="off"]');
  await tap(page, '#helperOptions summary');
  await tap(page, '[data-setting="masteryTour"] [data-value="on"]');
  await tap(page, '#helperOptions summary');
  assert.equal(await page.locator('body').getAttribute('data-look'), 'blueprint');
  for (const id of ['garden', 'kitchen']) {
    await tap(page, `[data-setting="theme"] [data-value="${id}"]`);
    await until(page, id => document.body.dataset.theme === id, `the ${id} theme in Options`, 8000, id);
    await until(page, ([key, id]) => JSON.parse(localStorage.getItem(key)).theme === id, 'the save names the theme', 8000, [SAVE, id]);
  }
  await tap(page, '#resume');
  await waitOptions(false);
  await settle(page);
  assert.match(await text(page, '#capLit'), /fed/i, 'the header counts in the theme’s own noun');
  await compact('town in the kitchen theme', ['work', 'bench', 'shop', 'people'], { work: ['#crew-0', '#suggest'], shop: ['#buy-hands-0', '#policy'] });
  // Redirecting a crew on the smallest phone: the districts and the way back fit, in the same place in both languages.
  await page.setViewportSize({ width: 320, height: 568 });
  await tap(page, '#crew-0');
  await layout(page, '320px town, a crew picked', ['#site-1', '#site-8', '#cancelSend', '#crew-0'], { still: true, spare: SPARE, picture: false });
  await tap(page, '#cancelSend');
  await page.setViewportSize(phoneSize);
  await tap(page, '#pause');
  await waitOptions(true);
  await tap(page, '[data-setting="theme"] [data-value="lamp"]');
  await until(page, () => document.body.dataset.theme === 'lamp', 'the lamp theme in Options');
  await tap(page, '#resume');
  await waitOptions(false);
  await settle(page);
  run = await drive(s => s.stage === 2 && s.crews.length >= 2 && s.crews.some(c => c.w.some(w => w.task === 1)) && s.bench.phase !== 'hold', 'two crews at work');
  if ((await snapshot(page)).tab !== 'work') { await tap(page, '#tab-work'); await settle(page); }
  await shot(page, 'intern-town');
  // The player can still redirect a crew: pick it in the strip, then a district with room.
  const town = await snapshot(page), other = town.view.free.find(site => site !== town.state.crews[0].site);
  let redirected = false;
  if (other) {
    await tap(page, '#crew-0');
    await tap(page, '#site-' + other);
    await settle(page);
    redirected = (await snapshot(page)).state.crews[0].to === other || (await snapshot(page)).state.crews[0].site === other;
    assert.ok(redirected, 'a picked crew did not go where it was sent');
  }

  // Ninety-five seconds away: the work went on, nothing was decided, and a short note says what waits.
  await dismissStory('before the time away');
  await page.clock.fastForward(95000);
  await settle(page);
  await dismissStory('after the time away');   // a helper's card comes first; the note waits behind it
  await until(page, () => window.internState().away, 'the note for a returning player');
  const back = (await snapshot(page)).state;
  assert.ok(back.lit > run.lit && back.coins >= run.coins && back.trust >= run.trust, 'the crews stopped while the player was away');
  // Crews route themselves, away or not, so where they stand is not held here: nothing was bought, switched or handed on.
  assert.deepEqual([back.stage, back.method, back.policy, back.jig, back.gauge, back.crews.map(c => c.hands)],
    [run.stage, run.method, run.policy, run.jig, run.gauge, run.crews.map(c => c.hands)], 'something was decided while away');
  assert.equal(await page.locator('#awayBody p').count() >= 3, true, 'the note lists what happened');
  await layout(page, 'returning note', ['#awayOk']);
  await shot(page, 'intern-away');
  await tap(page, '#awayOk');
  await until(page, () => !window.internState().away, 'the note closes');
  await settle(page);

  run = await drive(s => s.stage === 3, 'the third handoff');
  const lineStart = await saved(page);
  assert.equal(run.lit, 1500, 'the whole town was done at the third handoff');
  assert.ok(run.marks[3] > run.marks[2] && run.marks[2] > run.marks[1]);

  // Chapter 4, the Company: three workshops on the Line tab, samples on the Bench, one suggestion in the strip.
  assert.ok(run.co && !run.late, 'the third handoff did not open the Company');
  assert.equal(await page.locator('#tab-shop').isVisible(), false, 'the Company has no shop');
  const rows = ['#co-pull-0', '#co-pull-1', '#co-pull-2', '#shop-2 .shopKeys button:first-child', '#suggest'];
  // The line runs by itself: with no press, the count climbs and Jo names the first decision inside a minute.
  await skip(22, 2000);
  run = (await snapshot(page)).state;
  assert.ok(run.co.count > 60_000 && run.co.pulls === 0, 'the line did not run by itself after the handoff');
  assert.equal(run.said.k, 'coFirst', 'Jo did not name the first decision');
  assert.match(await text(page, '#voice'), /Jo/);
  // Set the timing for the next Company run. The current run keeps its rules, including after a reload.
  await tap(page, '#pause'); await waitOptions(true);
  await tap(page, '[data-setting="comebackTiming"] [data-value="nextBatch"]');
  await tap(page, '#resume'); await waitOptions(false);
  assert.equal((await snapshot(page)).view.co.lateComebacks, false);
  // Seconds played at the page are saved as played: a reload with no press since the handoff loses none of them.
  await page.reload();
  await waitScreen('menu', 'cover inside the Company');
  await playFromCover('the Company after a reload');
  await waitScreen('play', 'the Company after a reload');
  const again = (await snapshot(page)).state;
  assert.equal((await snapshot(page)).view.co.lateComebacks, false);
  assert.ok(again.co.count >= run.co.count && again.co.told, `a reload took the line back from ${run.co.count} to ${again.co.count}`);
  run = again;
  // A workshop already needs the player here (Jo has named it): fifteen minutes away move nothing on the line.
  assert.ok(run.co.shops.some(shop => company.need(shop)), 'no workshop needs the player at the start of the Company');
  await skip(900, 20000);
  assert.deepEqual((await snapshot(page)).state.co, run.co, 'the line moved while the player was away and a workshop needed them');
  await skip(4, 2000);
  run = (await snapshot(page)).state;
  assert.ok(run.co.count > again.co.count, 'the line did not start again after the player came back');
  await shot(page, 'intern-company-line');
  // INTERN_WIDE=0.04 sets every letter that much wider (em): three workshops must still fit the smallest phone.
  const wide = process.env.INTERN_WIDE ? await page.addStyleTag({ content: `*{letter-spacing:${Number(process.env.INTERN_WIDE)}em!important}` }) : null;
  await compact('company', ['work', 'bench', 'people'], { work: rows });
  // Every line Jo can say on the line, with its numbers at their widest, in the slot of the smallest phone, in
  // both languages: none is cut off, and none is set smaller than 11 px to fit.
  await page.setViewportSize({ width: 320, height: 568 });
  for (const language of ['tr', 'en']) {
    await tap(page, '#language');
    const keys = Object.keys(GROWTH.en).filter(key => key.startsWith('say_co') || key.startsWith('jo_'));
    const fits = await page.evaluate(async keys => {
      const { t } = await import(new URL('./words.js', location.href).href), slot = document.getElementById('voice');
      const vars = { n: 3, crew: 3, back: 38, good: 38, made: 38, sets: 18, spare: 12, reads: 188, shift: '+18', now: 38, was: 38, tol: 9, a: 3009, m: 3, k: 3, give: 6 };
      const out = keys.map(key => {
        const text = t(key, vars), inner = document.createElement('span');
        inner.textContent = text; slot.replaceChildren(inner);
        let size = parseFloat(getComputedStyle(slot).fontSize);
        for (let i = 0; i < 6 && slot.scrollHeight > slot.clientHeight + 1; i++) { size -= 0.5; inner.style.fontSize = size + 'px'; }
        return { key, length: text.length, clip: slot.scrollHeight - slot.clientHeight, size, lines: Math.round(inner.getBoundingClientRect().height / parseFloat(getComputedStyle(inner).lineHeight)) };
      });
      slot.dataset.fit = '';
      return { out, shown: getComputedStyle(slot).display !== 'none' };
    }, keys);
    assert.ok(fits.shown, 'Jo has no slot on the smallest phone');
    const worst = fits.out.slice().sort((x, y) => x.size - y.size || y.length - x.length)[0];
    for (const one of fits.out) assert.ok(one.clip <= 1 && one.size >= 11, `320px, ${language}: Jo's line ${one.key} (${one.length} characters) ${one.clip > 1 ? 'is cut off by ' + one.clip + 'px' : 'is set at ' + one.size + 'px'}`);
    console.log(`     320px, ${language}: ${fits.out.length} lines of Jo's fit their slot; longest ${Math.max(...fits.out.map(o => o.length))} characters, most lines ${Math.max(...fits.out.map(o => o.lines))}, smallest set ${worst.size}px (${worst.key})`);
  }
  await page.setViewportSize(phoneSize);
  await page.clock.fastForward(300); await settle(page);
  // A sample on the bench: the gauge, the reading and what the readings say, on the smallest phone in both languages.
  await tap(page, '#co-pull-1');
  await settle(page);
  await tap(page, '#tab-bench');
  await settle(page);
  await page.setViewportSize({ width: 320, height: 568 });
  for (const language of ['tr', 'en']) {
    await tap(page, '#language');
    await layout(page, `320px company sample, ${language}`, ['#gauge', '#coRead', '#tab-work'], { still: true, spare: SPARE, picture: false });
  }
  await setGauge(page, 50 + (await snapshot(page)).state.co.at.off);
  await tap(page, '#coRead');
  await settle(page);
  for (const language of ['tr', 'en']) {
    await tap(page, '#language');
    await layout(page, `320px company readings, ${language}`, ['#coMore', '#coSet', '#coLeave', '#tab-work'], { still: true, spare: SPARE, picture: false });
  }
  if (wide) await wide.evaluate(el => el.remove());
  await page.setViewportSize(phoneSize);
  await shot(page, 'intern-company-bench');
  // Another sample from the workshop on the table is that workshop's, whatever else is on the tray.
  await tap(page, '#tab-work'); await settle(page);
  await tap(page, '#co-pull-2'); await settle(page);
  await tap(page, '#tab-bench'); await settle(page);
  run = (await snapshot(page)).state;
  await until(page, () => Boolean(window.internState().state.co.at), 'the bench puts the waiting sample on the gauge');
  run = (await snapshot(page)).state;
  assert.equal(run.co.at.shop, 2, 'the tray did not hand over the unit that was asked for');
  // A unit on the gauge can go back, at no cost; so can one on the tray. The bars and the count lose nothing.
  const count = run.co.count;
  await tap(page, '#coBackAt'); await settle(page);
  run = (await snapshot(page)).state;
  assert.ok(!run.co.at && run.co.tray.length === 0 && run.co.count >= count, 'putting a unit back did not clear the gauge, or cost something');
  await tap(page, '#tab-work'); await settle(page);
  for (const i of [1, 0, 2]) { await tap(page, '#co-pull-' + i); await settle(page); }
  run = (await snapshot(page)).state;
  assert.equal(run.co.tray.length, 3, 'three samples did not fit the tray');
  // With the tray full no more can be pulled, and the strip never names a pull: it offers a unit of the tray (or a reset
  // that earlier readings already support, which needs no room).
  assert.ok(await page.locator('#co-pull-0').isDisabled(), 'a fourth sample could be pulled onto a full tray');
  const offer = await page.locator('#suggest').getAttribute('data-co');
  assert.match(offer, /^(take|set)-/, `with a full tray the strip offers “${offer}”`);
  if (offer.startsWith('take-')) await tap(page, '#suggest');
  else { await tap(page, '#tab-bench'); await until(page, () => Boolean(window.internState().state.co.at), 'the bench puts a waiting sample on the gauge'); }
  await settle(page);
  run = (await snapshot(page));
  assert.ok(run.tab === 'bench' && run.state.co.at, 'the strip did not put a sample on the gauge');
  const asked = run.state.co.at.shop;
  { const off = run.state.co.at.off; await setGauge(page, Math.max(0, Math.min(100, 50 + off + (off >= 0 ? 9 : -9)))); }
  await tap(page, '#coRead'); await settle(page);
  await tap(page, '#coMore'); await settle(page);
  run = (await snapshot(page)).state;
  assert.equal(run.co.at?.shop, asked, `“another from workshop ${asked + 1}” put workshop ${(run.co.at?.shop ?? -2) + 1} on the gauge`);
  { const off = run.co.at.off; await setGauge(page, Math.max(0, Math.min(100, 50 + off + (off >= 0 ? 9 : -9)))); }
  await tap(page, '#coRead'); await settle(page);
  // A reset from the bench leaves the player at the bench, and the unit pulled before it is struck out on the tray.
  assert.equal(await page.locator('#coSet').isDisabled(), false, 'readings nine off the mark offered no reset');
  const sets = (await snapshot(page)).state.co.sets;
  await tap(page, '#coSet'); await settle(page);
  run = await snapshot(page);
  assert.ok(run.state.co.sets === sets + 1 && run.tab === 'bench', `a reset from the bench moved the player to the ${run.tab} tab`);
  const struck = run.view.co.tray.findIndex(unit => unit.shop === asked && unit.stale);
  if (struck >= 0) {
    const staleRow = page.locator('.trayRow').filter({ has: page.locator('button.struck', { hasText: new RegExp(`Workshop ${asked + 1}:`) }) }).first();
    assert.ok(await staleRow.count() && await staleRow.locator('button.struck').isDisabled(), 'a unit pulled before the reset is not struck out');
    const slot = await staleRow.locator('button[id^="co-back-"]').getAttribute('id');
    await tap(page, '#' + slot); await settle(page);
  }
  await tap(page, '#tab-work'); await settle(page);
  // A door check can be changed and restored on the Line, even when its first control skips a setting.
  { const door = (await snapshot(page)).state.co.shops[0].band;
    await setDoor(0, door === 4 ? 8 : 4);
    await setDoor(0, door); }
  run = await drive(s => s.stage === 4, 'the fourth handoff');
  assert.ok(run.late && run.co.count === company.GOAL, 'the Company was handed over before its goal');
  console.log(`     the Company in the page: rows, badge, card and Jo agreed with the one function at ${seenIn.agree} looks (${seenIn.needy} with a workshop in need); reset words and button agreed at ${seenIn.resets}`);
  assert.ok(seenIn.agree >= 100 && seenIn.needy >= 20 && seenIn.resets >= 3 && seenIn.optional >= 5 && seenIn.account === 1, `too few looks at the voices: ${JSON.stringify(seenIn)}`);
  // Chapter 5 is the network: roads, branches, one truck. The round 1 rules stay one setting away.
  await compact('network', ['work', 'bench', 'people'], { work: ['#nw-r-0', '#nwGo'] });
  // One tap loads a road, one sends the truck; its time out falls one second a second.
  { const before = (await snapshot(page)).state.nw;
    assert.ok(before.on, 'chapter 5 did not open on the roads');
    await tap(page, '#nw-r-0'); await settle(page);
    await tap(page, '#nwGo'); await settle(page);
    const first = (await snapshot(page)).view.nw;
    assert.ok(first.trips === before.trips + 1 && !first.home, `a road and the truck button did not send a trip (${JSON.stringify([before.trips, first.trips, first.home])})`);
    await skip(5, 1000);
    const then = (await snapshot(page)).view.nw;
    assert.ok(then.out >= first.out - 6 && then.out <= first.out - 4, `the truck read ${first.out} s out and ${then.out} s five seconds later`); }
  // The round 1 rules, chosen in Options mid-chapter: the old order runs on its timer, then the roads come back with their trips.
  { const trips = (await snapshot(page)).state.nw.trips;
    const rules = async value => { await tap(page, '#pause'); await waitOptions(true); await tap(page, `[data-setting="chapter5"] [data-value="${value}"]`); await tap(page, '#resume'); await waitOptions(false); await settle(page); };
    await rules('round1');
    assert.equal((await snapshot(page)).state.nw.on, false, 'the round 1 setting did not switch chapter 5');
    await layout(page, 'phone chapter 5, round 1', ['#a', '#b'], { still: true });
    await tap(page, '#a'); await settle(page);
    const left = async () => { const [m, sec] = (await text(page, '#statusNumber')).split(/[∶:]/).map(Number); return m * 60 + sec; };
    const first = await left(), eta = (await snapshot(page)).view.late.eta;
    await skip(5, 1000);
    const then = await left();
    assert.ok(Math.abs(first - Math.ceil(eta)) <= 1 && then >= first - 6 && then <= first - 4, `the timer of chapter 5 read ${first} s (the order: ${eta}) and ${then} s five seconds later`);
    const delivered = (await snapshot(page)).state.late.completed[4];
    await skip(then + 1);
    assert.equal((await snapshot(page)).state.late.completed[4], delivered + 1, 'the round 1 order of chapter 5 was not delivered');
    assert.equal(await page.locator('#chipLit').isVisible(), false, 'the Lit counter stayed visible after a chapter 5 delivery');
    await rules('roads');
    const back = (await snapshot(page)).state;
    assert.ok(back.nw.on && back.nw.trips === trips && back.late.completed[4] === delivered + 1, 'switching the rules lost progress on one side'); }
  // The busiest screens at 320 in both languages: every road open with the books full and the truck home, then the handoff.
  run = await drive(s => s.stage !== 4 || (s.nw.count >= 100 && s.nw.truck.out === 0), 'chapter 5 with every road open');
  assert.equal(run.stage, 4, 'chapter 5 ended before every road was open');
  await skip(60);
  assert.ok((await snapshot(page)).view.nw.fullBooks >= 3, 'the books did not fill while the truck stood');
  await compact('network, books full', ['work'], { work: ['#nw-r-2', '#nwGo'] });
  run = await drive(s => s.stage !== 4 || s.nw.count >= network.GOAL, 'chapter 5 at its goal');
  assert.equal(run.stage, 4, 'chapter 5 was handed over before the check of its handoff screen');
  await compact('network, handoff', ['work'], { work: ['#handoff'] });
  run = await drive(s => s.stage === 6, 'the last handoff');
  await layout(page, 'planets', ['#a', '#b'], { still: true });
  await goal('planets');
  await drive(s => s.done, 'the ending');
  await waitScreen('finish', 'the ending is shown');
  run = (await snapshot(page)).state;
  assert.deepEqual([run.late.worlds, run.lit, run.done], [3, 1500, true]);
  const ledgerHeads = await page.locator('#ledger > ol > li > b').allTextContents();
  for (const delegate of ['Mina', 'Jo', 'Inez', 'Ravi', 'Ada', 'Nico', THEMES.lamp.en.delegate6]) assert.ok(ledgerHeads.includes(delegate), `the ending omits ${delegate}`);
  assert.match(await page.locator('#milestones > summary').textContent(), /Firsts/, 'the ending does not show the earned firsts');
  assert.match(await text(page, '#ledger .readback'), new RegExp(`\\b${run.hand.n}\\b`), 'the read-back counts the hand repairs');
  await layout(page, 'ending', [], { still: true });
  await shot(page, 'intern-finish');

  const hasWin = () => runRecords().some(r => r.kind === 'run' && r.data.final && r.data.outcome === 'won');
  for (let attempt = 0; attempt < 60 && !hasWin(); attempt++) await nap(100);
  assert.ok(hasWin(), 'the finish reached the intercepted lab endpoint');
  const terminal = await saved(page);
  assert.equal(terminal.state.done, true);
  await page.reload();
  await waitScreen('menu', 'cover after finishing');
  await playFromCover('saved ending resumes');
  await waitScreen('finish', 'the saved ending opens again');
  await skip(30);
  assert.deepEqual(await saved(page), terminal);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('hub:results')).intern.wins), 1,
    'reopening the ledger did not count a second home win');

  // A round 1 save: read, continued under the new key, and never written.
  const before = oldSave();
  const oldText = await page.evaluate(([state, SAVE, OLD]) => {
    localStorage.removeItem(SAVE);
    const text = JSON.stringify({ state, at: Date.now(), revision: 4, theme: 'garden' });
    localStorage.setItem(OLD, text);
    localStorage.removeItem('intern:set:theme');
    return text;
  }, [before, SAVE, OLD]);
  await page.reload();
  await waitScreen('menu', 'cover over a round 1 save');
  assert.equal(await page.evaluate(() => document.body.dataset.theme), 'garden', 'the old save keeps its theme');
  assert.equal(await page.evaluate(key => localStorage.getItem(key), SAVE), null, 'loading wrote before the player pressed anything');
  await playFromCover('round 1 catch-up', { pages: 1, all: true });
  await waitScreen('play');
  await settle(page);
  run = (await snapshot(page)).state;
  assert.deepEqual([run.stage, run.hand.n, run.coachDone, run.seed], [1, before.manual, true, before.seed], 'the round 1 run did not continue where it was');
  run = await drive(s => s.crews[0].hands >= 1 && s.lit >= 10, 'the continued run plays on');
  assert.equal(await page.evaluate(key => localStorage.getItem(key), OLD), oldText, 'the round 1 save was changed');
  assert.equal((await saved(page)).state.crews[0].hands, run.crews[0].hands);
  await tap(page, '#tab-work');
  await layout(page, 'continued run', ['#tab-work'], { still: true });

  // The clock moves back an hour: the run does not freeze, the save follows the clock, and the hour is remembered.
  const ahead = await snapshot(page);
  await page.clock.setSystemTime(ahead.at - 3_600_000);
  await skip(1);      // the page's next tick sees the earlier time
  await skip(4);
  const rewound = await snapshot(page);
  assert.ok(rewound.state.t - ahead.state.t >= 3000 && rewound.state.t - ahead.state.t <= 6000, `the run froze or jumped after the clock moved back (${rewound.state.t - ahead.state.t} ms in 4 s)`);
  assert.ok(rewound.at < ahead.at && rewound.owed >= 3_590_000, 'the save did not follow the clock back');
  assert.ok((await saved(page)).owed >= 3_590_000, 'the rewound hour is not in the save');
  await page.reload();
  await waitScreen('menu', 'cover after the clock moved back');
  await page.clock.fastForward(1_800_000);
  await playFromCover('migrated run resumes', { pages: 0 });
  await waitScreen('play');
  await settle(page);
  const returned = await snapshot(page);
  assert.ok(returned.state.t - rewound.state.t < 10_000, `half an hour inside the rewound hour was credited (${returned.state.t - rewound.state.t} ms)`);
  // Only the half hour that was used comes off the debt.
  assert.ok(returned.owed >= 1_700_000 && returned.owed <= 1_810_000, `half an hour away left ${returned.owed} ms of the rewound hour owed`);

  // A v2 save this build cannot read, beside the good round 1 save: kept byte for byte, copied aside, never replaced.
  const unread = await page.evaluate(SAVE => {
    const text = JSON.stringify({ state: { v: 2, stage: 11, from: 'a later build' }, at: Date.now(), revision: 900 });
    localStorage.setItem(SAVE, text);
    return text;
  }, SAVE);
  await skip(2);
  await waitScreen('menu', 'the open tab stops at a save it cannot read');
  const raw = key => page.evaluate(key => localStorage.getItem(key), key);
  assert.equal(await raw(SAVE), unread, 'the open tab wrote over a save it could not read');
  await page.reload();
  await waitScreen('menu', 'cover over an unreadable save');
  assert.ok((await snapshot(page)).blocked, 'the unreadable save was not noticed on load');
  assert.ok((await text(page, '#story')).includes('copy is kept') && (await text(page, '#play')).includes('Start again'), 'the cover does not say the save was kept aside');
  await layout(page, 'phone cover, save kept aside', ['#play', '#pause', '#language']);
  await skip(6);
  assert.equal(await raw(SAVE), unread, 'the unreadable save was replaced');
  assert.equal(await raw('intern:run:v3:kept'), unread, 'the unreadable save was not copied aside');
  assert.equal(await raw(OLD), oldText, 'the round 1 save was changed');
  await playFromCover('clean start after unreadable save', { pages: 1, all: true });
  await waitScreen('play');
  await settle(page);
  assert.equal((await saved(page)).state.stage, 0, 'starting again did not begin a new run');
  assert.equal(await raw('intern:run:v3:kept'), unread);

  await nap(400);
  checkLab(runRecords(), { redirected });
  console.log(`     taps the page dropped because the button had just moved, tapped again 320 ms later: ${retaps}; because the button had just replaced another under the finger: ${freshTaps}`);
  assert.equal(retaps, 0, 'the page dropped a tap of the scripted player as a moved button');
  assert.ok(done.asked, `the routing question was never measured on the smallest phone (${JSON.stringify(why)})`);
  assert.ok(done.touch && done.twice && done.lack, `a press was never tried: touch split ${done.touch}, two quick taps ${done.twice}, greyed card ${done.lack}`);
  console.log(`     chapters 2 and 3: the Bench badge matched ${seenIn.badge} times with a unit waiting; advice checked against greyed cards ${seenIn.advice} times; the speaking slot was filled ${seenIn.stand} times while something waited`);
  assert.ok(seenIn.badge >= 5 && seenIn.stand >= 20, 'too few looks at the badge and the speaking slot');

  // Every 2.3.0 fixture opens in the page itself: the run it holds, on the screen of its chapter, with no script error,
  // and every tab of that chapter draws.
  const fixtures = { ...JSON.parse(await readFile(new URL('./saves-2.3.0.json', import.meta.url), 'utf8')).saves };
  // The first build of 2.3.0 wrote the same key in an earlier shape: those open too.
  for (const [name, save] of Object.entries(JSON.parse(await readFile(new URL('./saves-2.3.0-first.json', import.meta.url), 'utf8')).saves)) fixtures['first build: ' + name] = save;
  // So do the second fix round's (no co.closing): none of them is shown an account it did not earn.
  for (const [name, save] of Object.entries(JSON.parse(await readFile(new URL('./saves-2.3.0-second.json', import.meta.url), 'utf8')).saves)) if (save.state.co) fixtures['second round: ' + name] = save;
  // Two 2.4.0 saves in chapter 5: one just arrived plays the trucks, one already into the round 1 orders keeps them,
  // and Options shows the rules each is played on.
  const rules24 = { '2.4.0: chapter 5, just handed over': 'roads', '2.4.0: chapter 5, one order done, none running': 'round1' };
  const saves24 = JSON.parse(await readFile(new URL('./saves-2.4.0.json', import.meta.url), 'utf8')).saves;
  for (const name of Object.keys(rules24)) { assert.ok(saves24[name.slice(7)], `no 2.4.0 fixture ${name}`); fixtures[name] = saves24[name.slice(7)]; }
  // The scan for text that was never filled in can fail: a placeholder put on the screen by hand is found.
  await page.evaluate(() => { const p = document.createElement('p'); p.id = 'probe'; p.textContent = 'came back: {back}'; document.body.append(p); });
  await assert.rejects(filled('the probe'), /came back/);
  await page.evaluate(() => document.getElementById('probe').remove());
  await filled('after the probe');
  let heldSeen = 0, offered = 0, accounts = 0, scans = 0;
  const broke = [];
  const onError = error => broke.push(error.message);
  page.on('pageerror', onError);
  for (const [name, save] of Object.entries(fixtures)) {
    assert.ok(Number.isFinite(save.at), `fixture “${name}” has no time`);
    await page.evaluate(([SAVE, text]) => { localStorage.clear(); localStorage.setItem(SAVE, text); }, [SAVE, JSON.stringify(save)]);
    await page.reload();
    await waitScreen('menu', `cover over the fixture “${name}”`);
    assert.equal((await snapshot(page)).blocked, false, `fixture “${name}” was not read by the page`);
    await playFromCover(`fixture “${name}” catch-up`);
    await waitScreen('play', `fixture “${name}” in play`);
    await settle(page);
    // A Company fixture with a healthy line and the count not met was left in the past: the line ran untouched to
    // the first thing that asks for the player and held. The note says where, and the card offers that workshop first.
    const healthy = save.state.co && !save.state.late && save.state.co.count < company.GOAL && save.state.co.shops.every(shop => shop.away !== undefined && !company.need(shop));
    if (healthy) {
      const back = await snapshot(page), at = back.state.co.shops.findIndex(shop => company.need(shop));
      assert.ok(back.away, `fixture “${name}”: no note for the returning player`);
      assert.ok(back.state.co.count > save.state.co.count && back.state.co.count < company.GOAL, `fixture “${name}”: the absence took the count from ${save.state.co.count} to ${back.state.co.count}`);
      assert.ok(at >= 0, `fixture “${name}”: the line was not held at a workshop`);
      const noteText = await text(page, '#awayBody');
      await filled(`fixture “${name}”, the note on return`);
      assert.ok(!/\bsign\b|belirti/i.test(noteText), `fixture “${name}”: the note names a sign nobody measured: “${noteText}”`);
      assert.ok(noteText.includes('Jo') && noteText.includes(String(at + 1)), `fixture “${name}”: the note does not say where Jo held the line: “${noteText}”`);
      await layout(page, `returning note, fixture “${name}”`, ['#awayOk'], { picture: false });
      await tap(page, '#awayOk'); await settle(page);
      const card = await page.locator('#suggest').getAttribute('data-co');
      // (A sample already on the gauge or the tray when the player left is finished first.)
      if (!save.state.co.at && !save.state.co.tray.length) offered++;
      if (!save.state.co.at && !save.state.co.tray.length) assert.ok(card.endsWith(`-${at}-`), `fixture “${name}”: the first thing offered on return is ${card}, not workshop ${at + 1}`);
      const before = (await snapshot(page)).state.co;
      await page.clock.fastForward(3_600_000); await settle(page);
      assert.deepEqual((await snapshot(page)).state.co, before, `fixture “${name}”: a further hour away moved the line after Jo held it`);
      if ((await snapshot(page)).away) { await tap(page, '#awayOk'); await settle(page); }
      heldSeen++;
    }
    if ((await snapshot(page)).away) { await tap(page, '#awayOk'); await settle(page); }
    const got = await snapshot(page);
    assert.equal(got.state.stage, save.state.stage, `fixture “${name}” opened in another chapter`);
    assert.equal(Boolean(got.state.co), Boolean(save.state.co), `fixture “${name}” lost the Company`);
    if (got.state.co) assert.ok(got.state.co.count >= Math.min(company.GOAL, save.state.co.count) && got.state.co.readsN === save.state.co.readsN, `fixture “${name}” lost count or readings`);
    // The account is on the table exactly when the save was written with it there: never for a run that finished
    // the Company before this build, never mid-chapter.
    assert.equal(got.account, Boolean(save.state.co?.closing) && !save.state.late, `fixture “${name}”: the account is ${got.account ? 'shown' : 'not shown'}`);
    if (got.account) {
      accounts++;
      await filled(`fixture “${name}”, the account`);
      await page.clock.fastForward(700); await settle(page);
      await tap(page, '#accountOk'); await settle(page);
      assert.equal((await snapshot(page)).state.stage, 4, `fixture “${name}”: the account's button did not open chapter 5`);
      await dismissStory(`fixture “${name}” Company handoff`);
    }
    // Every tab, in both languages: it draws, and nothing on it is a placeholder.
    if (got.state.stage > 0) for (const language of ['tr', 'en']) {
      await tap(page, '#language'); await settle(page);
      for (const tab of ['bench', 'people', 'work']) { await tap(page, '#tab-' + tab); await settle(page); await page.clock.fastForward(600); await settle(page); await filled(`fixture “${name}”, ${tab}, ${language}`); scans++; }
    }
    // The ledger in Options too.
    await tap(page, '#pause'); await waitOptions(true); await filled(`fixture “${name}”, options`);
    if (rules24[name]) assert.equal(await page.locator(`[data-setting="chapter5"] [data-value="${rules24[name]}"]`).getAttribute('aria-pressed'), 'true', `fixture “${name}”: Options does not show the chapter 5 rules in play`);
    await tap(page, '#resume'); await waitOptions(false);
    assert.deepEqual(broke, [], `fixture “${name}” threw in the page`);
  }
  page.off('pageerror', onError);
  assert.ok(accounts >= 1 && scans >= 200, `too few accounts (${accounts}) or tabs scanned (${scans})`);
  assert.ok(heldSeen >= 1 && offered >= 1, `no fixture showed the line held at a first sign (${heldSeen}) with that workshop offered first (${offered})`);
  console.log(`     ${Object.keys(fixtures).length} fixtures of 2.3.0 opened in the page; ${heldSeen} with a healthy line came back held at a workshop; ${accounts} opened on the account; ${scans} tabs read in both languages with nothing unfilled`);
  await roundFivePhone(fixtures['company, just handed over']);
  await roundSixPhone(streetStart, townStart, lineStart);
}
