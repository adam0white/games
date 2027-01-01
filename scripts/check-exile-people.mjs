// Browser acceptance check for the local-only eight-resident trial.
// All tests run in disposable Playwright contexts on a random loopback port.
import assert from 'node:assert/strict';
import pw from '../workers/exile/browsers.mjs';
import { parseArgs } from 'node:util';
import { writeFile } from 'node:fs/promises';
import { serve } from './serve-exile-people.mjs';

const { values } = parseArgs({ options: {
  frames: { type: 'string' }, workshops: { type: 'boolean' }, webkit: { type: 'boolean' }, webgl: { type: 'boolean' },
} });
const engine = values.webkit ? 'webkit' : 'chromium';
const driver = pw[engine];
const { server, url, workerBytes } = await serve(0, !!values.workshops);
const report = row => console.log(JSON.stringify({ engine, ...row }));

// This uses the actual Worker protocol. The only synthetic fault is
// corrupting the most recent committed image in this test's own origin.
async function protocol(workshops) {
  const audit = [], now = () => performance.now();
  const check = (x, message) => { if (!x) throw Error(message); };
  const group = (type, n) => {
    const samples = audit.filter(x => x.type === type);
    check(samples.length === n, type + ' operations');
    const times = samples.map(x => x.wall).sort((a, b) => a - b);
    const sum = key => Math.round(samples.reduce((t, row) => t + row[key], 0) * 10) / 10;
    return { count: n, wall: sum('wall'), service: sum('service'), simulated: sum('simulation'),
      p95Wall: Math.round(times[Math.floor(.95 * times.length)] * 10) / 10 };
  };
  function client() {
    const thread = new Worker('/people/session.js', { type: 'module' });
    let progress = 0;
    return {
      close: () => thread.terminate(),
      progress: () => progress,
      send(message, type = message.op) {
        const t = now();
        return new Promise((resolve, reject) => {
          thread.onerror = () => reject(Error('Trial Worker stopped.'));
          thread.onmessage = ({ data }) => {
            if (data.progress) { progress = data.progress;return; }
            const wall = now() - t;
            if (data.error) return reject(Error(data.error));
            if (data.world && /requestHash|hf-run-copy|promptings|bladder|chronicleDays/.test(JSON.stringify(data))) {
              return reject(Error('Private state crossed the Worker protocol.'));
            }
            audit.push({ type, wall, service: data.cost?.totalMs ?? 0, simulation: data.cost?.simulatedMs ?? 0 });
            resolve(data);
          };
          thread.postMessage(message);
        });
      },
    };
  }
  const one = client(), stale = client(), two = client(), three = client(), four = client();
  const move = { op: 'tick', ticks: 1, input: {} };
  try {
    check(!(await one.send({ op: 'inspect' })).info, 'fresh database');
    if (workshops) {
      const start = await one.send({ op: 'new', branch: 'rested' });
      const tailor = data => data.world.carriers.find(c => c.trade === 'tailor');
      check(start.roads.length === 6 && Object.keys(start.world.postTraffic).length === 8, 'six workshops and eight posts');
      check(tailor(start).trip.forage.node === 317, 'posted field trip');
      for (let n = 0; n < 90; n++) await one.send(move, 'idle');
      const action = { kind: 'road', id: 'tailor', action: 'answer', reply: 'orders', day: 2 };
      check((await one.send({ op: 'act', action }, 'prompt')).answer.ok, 'tailor conversation');
      for (let n = 0; n < 50; n++) await one.send({ ...move, ticks: 5 }, 'travel');
      const harvest = await one.send({ op: 'wait', ticks: 680 });
      check(tailor(harvest).count === 2 && tailor(harvest).coin === 1, 'picking before sale');
      one.close();
      const current = await two.send({ op: 'inspect' });
      const resumed = await two.send({ op: 'resume' });
      check(current.info.digest === harvest.info.digest && JSON.stringify(resumed.world) === JSON.stringify(harvest.world),
        'restored with both herbs');
      const result = await two.send({ op: 'wait', ticks: 130 }, 'late');
      check(tailor(result).receipt.earned === 6 && tailor(result).coin === 7, 'sale at first settlement');
      const second = await two.send({ op: 'new', branch: 'tired' }, 'same-offers');
      check(tailor(second).trip === null && second.roads.find(r => r.role === 'Tailor').label === 'Sleeping', 'nap');
      check(second.world.sleeping.includes('tailor') && !(await two.send({op: 'act', action}, 'asleep')).answer.ok,
        'sleeping traveller unavailable');
      const missed = await two.send({ op: 'wait', ticks: 1150 }, 'missed');
      check(tailor(missed).coin === 1 && tailor(missed).receipt.day !== 2, 'no unearned crowns');
      const late = await two.send({ op: 'new', branch: 'rested' }, 'before-bed');
      const slept = await two.send({ op: 'act', action: { kind: 'rest' } }, 'sleep');
      check(!tailor(late).receipt.forage && slept.world.tick === 12000, 'early bedtime');
      check(!slept.world.carriers.some(c => c.trip) && slept.world.carriers.find(c => c.trade === 'bowyer').receipt.day === 2,
        'after-bedtime contract settled');
      two.close();
      check((await three.send({ op: 'inspect' })).info.digest === slept.info.digest, 'exact overnight recovery');
      return { mode: 'fourteen-worker', idle: group('idle', 90), travel: group('travel', 50), prompt: group('prompt', 1),
        wait: group('wait', 1), sleep: group('sleep', 1), sourceTicks: [start.world.tick, slept.world.tick],
        checkpoint: [start, harvest, result, slept].map(({ info }) => ({
          tick: info.tick, raw: info.raw, compressed: info.compressed, saveMs: Math.round(info.saveMs),
        })), resumeMs: Math.round(current.info.loadMs), earnings: [tailor(result).coin, tailor(missed).coin] };
    }
    await stale.send({ op: 'inspect' });
    const begin = await one.send({ op: 'new', branch: 'leave' });
    check(begin.world.tick === 6160 && begin.world.market.camp.wood === 6, 'timber still for sale');
    check(begin.world.postTraffic.ivo.point.speed > 0, 'ferryman walking');
    const clash = await stale.send({ op: 'new', branch: 'buy' }).then(() => '', e => e.message);
    check(clash.includes('Another tab'), 'stale write must fail');
    stale.close();

    for (let i = 0; i < 30; i++) await one.send(move, 'idle');
    const aid = await one.send({ op: 'act', action: { kind: 'help', npc: 'mara', method: 'help' } }, 'prompt');
    check(aid.answer.ok && aid.world.tick === 6190, 'Mara accepts one unit');
    const repeated = await one.send({ op: 'act', action: { kind: 'help', npc: 'mara', method: 'help' } }, 'refusal');
    check(!repeated.answer.ok && repeated.world.market.camp.grain === aid.world.market.camp.grain, 'duplicate aid');
    for (let i = 0; i < 60; i++) await one.send(move, 'idle');
    const loaded = await one.send({ op: 'save' });
    check(loaded.world.tick === 6250 && loaded.world.postTraffic.ivo.point.freight === 'wood', 'outbound pickup');
    check(loaded.world.market.crossing.wood === 0, 'cargo has not reached home');
    one.close();

    const current = await two.send({ op: 'inspect' });
    const resume = await two.send({ op: 'resume' });
    check(current.info.digest === loaded.info.digest, 'same checkpoint bytes');
    check(JSON.stringify(resume.world) === JSON.stringify(loaded.world), 'same projection after recovery');
    for (let i = 0; i < 50; i++) await two.send({ ...move, ticks: 5 }, 'travel');
    const arrived = await two.send(move, 'arrival');
    check(arrived.world.market.crossing.wood === 1 && arrived.world.market.camp.wood === 5, 'one delivery');
    const catchDay = await two.send({ op: 'wait', ticks: 1199 });
    check(catchDay.world.tick === 7700 && catchDay.world.residents.ivo.contribution === 2, 'two trout');
    const night = await two.send({ op: 'act', action: { kind: 'rest' } }, 'sleep');
    check(night.answer.ok && night.world.tick === 12000 && two.progress() === 12000, 'real sleep');
    check(night.info.previous === catchDay.info.compressed, 'backup rotated');
    two.close();

    await new Promise((resolve, reject) => {
      const open = indexedDB.open('exile-posts-v1');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result, tx = db.transaction('copies', 'readwrite');
        const store = tx.objectStore('copies'), request = store.get('valley');
        request.onsuccess = () => {
          const image = request.result;
          image.current.data = new Uint8Array([0, 0]).buffer;
          store.put(image, 'valley');
        };
        tx.oncomplete = () => { db.close();resolve(); };
        tx.onabort = () => reject(tx.error);
      };
    });
    const fallback = await three.send({ op: 'inspect' });
    check(fallback.info.backup && fallback.info.digest === catchDay.info.digest, 'previous image recovered');
    await three.send({ op: 'resume' });
    const recovered = await three.send({ op: 'act', action: { kind: 'rest' } }, 'sleep-again');
    check(recovered.info.digest === night.info.digest, 'every simulated byte after recovering and replaying');
    three.close();

    await four.send({ op: 'inspect' });
    const sold = await four.send({ op: 'new', branch: 'buy' }, 'sale');
    check(sold.world.market.camp.wood === 5 && sold.world.players.p1.bag.coin === begin.world.players.p1.bag.coin - 6,
      'market charged the quote');
    await four.send({ op: 'wait', ticks: 30 }, 'before-aid');
    check((await four.send({ op: 'act', action: { kind: 'help', npc: 'mara', method: 'help' } }, 'second-aid')).answer.ok,
      'same help in both branches');
    const lost = await four.send({ op: 'wait', ticks: 1510 }, 'second-wait');
    check(lost.world.residents.ivo.contribution === 0 && lost.world.market.crossing.wood === 0, 'no phantom trout');
    return { mode: 'browser-worker', idle: group('idle', 90), travel: group('travel', 50), prompt: group('prompt', 1),
      sale: group('sale', 1), refusal: group('refusal', 1), sleep: group('sleep', 1), wait: group('wait', 1),
      checkpoint: [begin, loaded, catchDay, night].map(({ info }) => ({
        tick: info.tick, raw: info.raw, compressed: info.compressed, saveMs: Math.round(info.saveMs),
      })), resumeMs: Math.round(current.info.loadMs), exactBackupReplay: true };
  } finally {
    for (const connection of [one, stale, two, three, four]) connection.close();
  }
}

async function demo(page) {
  const start = performance.now();
  const json = await page.evaluate(async () => JSON.stringify((await import('/people/recording.js')).recording()));
  const data = JSON.parse(json);
  const [leave, buy] = data.branches;
  assert.equal(data.format, 'exile-posts/1');
  assert.deepEqual(leave.frames.map(f => f.tick), buy.frames.map(f => f.tick));
  if (values.workshops) {
    assert.deepEqual(leave.frames[0], buy.frames[0]);
    assert.equal(leave.frames.at(-1).crowns, 7);
    assert.equal(buy.frames.at(-1).crowns, 1);
    assert.equal(leave.frames.at(-1).actors.length, 14);
  } else {
    assert.deepEqual(leave.frames.filter(f => f.tick < 6160), buy.frames.filter(f => f.tick < 6160));
    assert.equal(leave.frames.at(-1).trout, 2);
    assert.equal(buy.frames.at(-1).trout, 0);
    assert.equal(leave.frames.at(-1).actors.length, 8);
  }
  assert.doesNotMatch(json, /players|requestHash|hf-run-copy|illness|satiety|bladder|promptings|chronicleDays/);
  await writeFile(values.frames, json + '\n');
  report({ mode: 'public-frames', frames: leave.frames.length + buy.frames.length, wallMs: Math.round(performance.now() - start) });
}

async function checkClock(page) {
  const overlaps = await page.evaluate(() => {
    const p = document.getElementById('post-clock').getBoundingClientRect();
    return ['status', 'objective', 'compass', 'location', 'quick', 'actions', 'touchButtons'].filter(id => {
      const q = document.getElementById(id).getBoundingClientRect();
      return p.left < q.right && p.right > q.left && p.top < q.bottom && p.bottom > q.top;
    });
  });
  const { width, height } = page.viewportSize();
  assert.deepEqual(overlaps, [], `Clock overlaps ${overlaps.join(', ')} at ${width}×${height}`);
}

async function ui(page) {
  const click = selector => page.locator(selector).click();
  const tick = () => page.evaluate(() => window.__exile.w.tick);
  const position = () => page.evaluate(() => [window.__exile.p.x, window.__exile.p.z]);
  const t = performance.now();
  await click('#post-leave');
  await page.locator('#post-clock').waitFor();
  assert.equal(await page.evaluate(() => !!window.__exile.view.atlas), !values.webgl, 'requested renderer');
  const opened = performance.now();
  await checkClock(page);
  if (!values.webgl) {
    const original = page.viewportSize();
    for (const size of [{ width: 320, height: 568 }, { width: 568, height: 320 }, original]) {
      await page.setViewportSize(size);
      await page.waitForFunction(({ width, height }) => innerWidth === width && innerHeight === height, size);
      await checkClock(page);
    }
  }
  const old = await position();
  await page.keyboard.down('w');
  await page.waitForFunction(([x, z]) => Math.hypot(window.__exile.p.x - x, window.__exile.p.z - z) > .15, old);
  await page.keyboard.up('w');
  await page.keyboard.press('b');
  await page.locator('.packItem').first().waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.__exile.panel);
  await click('#post-clock');
  await page.locator('#post-wait').waitFor();
  const paused = await tick();
  assert(paused > (values.workshops ? 6100 : 6160));
  assert.equal(await page.locator('#post-sheet ul>li').count(), values.workshops ? 14 : 8);
  await click('#post-save');
  await page.getByText('Saved in this browser.', { exact: true }).waitFor();
  assert.equal(await tick(), paused);
  const at = await position();
  await click('#post-quit');
  await page.locator('#post-resume').waitFor();
  await click('#post-resume');
  await page.locator('#post-clock').waitFor();
  assert.deepEqual(await position(), at);
  assert.equal(await page.evaluate(() => Object.keys(localStorage).some(k => /hf-lab|exile:alder:slot/.test(k))), false);
  report({ mode: values.webgl ? '3D' : 'map', openedMs: Math.round(opened - t), resumedFrom: paused,
    wallMs: Math.round(performance.now() - t) });
}

let browser;
try {
  browser = await driver.launch(engine === 'chromium' ? { args: ['--enable-unsafe-swiftshader'] } : {});
  report({ mode: 'source', browser: browser.version(), workerBytes });
  for (const test of [protocol, ui]) {
    const phone = !values.webgl;
    const context = await browser.newContext(phone
      ? { viewport: { width: 390, height: 750 }, hasTouch: true, isMobile: true }
      : { viewport: { width: 1320, height: 800 } });
    try {
      const page = await context.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message.slice(0, 160)));
      page.on('console', message => {
        if (message.type() === 'error') errors.push(message.text().slice(0, 160));
      });
      page.on('response', r => {
        if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
      });
      page.on('request', r => {
        if (new URL(r.url()).origin !== new URL(url).origin || r.method() !== 'GET') errors.push(r.url());
      });
      page.setDefaultTimeout(45000);
      await page.goto(url + '?debug=1' + (test === protocol || phone ? '&atlas=1' : ''));
      await page.locator('#post-leave').waitFor();
      if (test === protocol) {
        if (values.frames) await demo(page);
        report(await page.evaluate(protocol, !!values.workshops));
      } else await ui(page);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
