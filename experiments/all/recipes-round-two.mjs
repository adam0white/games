// Capture-only framing and input for the Picnic clips. The old recipes stay under :previous.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { make as storyRecipes, check as checkStories } from './recipes-live-story.mjs';

const HUNT = [50, 48];
const HUNT_ZOOM = 20;
const DRAGON_ZOOM = 2.16; // 1.8 times the previous clip's 1.2 scale
const PORTRAIT = { x: 0, y: 0, width: 480, height: 600 };
const QUALITY = [68, 62, 56, 50, 44, 38, 30, 22];

// A source change on the live site should stop the recipe rather than silently lose its framing.
function edit(source, changes) {
  for (const [before, after] of changes) {
    if (!source.includes(before)) return null;
    source = source.replaceAll(before, after);
  }
  return source;
}

const huntMap = source => edit(source, [
  ['beast: { at: [80, 38], hp: 2800', `beast: { at: [${HUNT.join(', ')}], hp: 2800`],
]);
const huntOverlay = source => edit(source, [
  ['for (const [s, m] of trailMid) {\n      if (!ownsTrail(s)', 'for (const [s, m] of []) {\n      if (!ownsTrail(s)'],
]);
const dragonPage = source => edit(source, [
  ['Math.sqrt(W * H) / (480 + 14 * level(s))', `${DRAGON_ZOOM} * Math.sqrt(W * H) / (480 + 14 * level(s))`],
  ['const x0 = cx - W / 2 / zoom', 'const x0 = cx + 32 - W / 2 / zoom'],
  ['x1 = cx + W / 2 / zoom', 'x1 = cx + 32 + W / 2 / zoom'],
  ['(x - p.x + sx) * zoom + W / 2', '(x - p.x - 32 + sx) * zoom + W / 2'],
  ['R.begin(W, H, dpr, p.x + (calm ? 0 : jolt)', 'R.begin(W, H, dpr, p.x + 32 + (calm ? 0 : jolt)'],
  ["const joy = pad.touch; if (joy && mode === 'play')", "const joy = null; if (joy && mode === 'play')"],
  ["const F = me(s); floats.push({ x: e.x, y: e.y - F.r - 26, text: skill(e.label) + '!'", `const F = me(s);
          if (F.name === 'Dragon') {
            // Draw the trail of the successful cast with the game's world-space particle renderer.
            for (const meal of s.items.filter(it => it.k === 'meal' && it.t > 11.9)) {
              const dx = meal.x - e.x, dy = meal.y - e.y;
              for (let i = 0; i < 8; i++) {
                const u = 0.22 + i * 0.09;
                burst(e.x + u * dx, e.y + u * dy, ['#fff2ad', '#ffab28', '#fa4919'], 5, 31, 3 + u * 6);
              }
              burst(meal.x, meal.y, ['#fff2ad', '#ffab28', '#fa4919'], 18, 75, 8);
              if (FORMS[meal.f].name === 'Yeti') window.previewFire = (window.previewFire || 0) + 1;
            }
          } else floats.push({ x: e.x, y: e.y - F.r - 26, text: skill(e.label) + '!'`],
]);

function dragonScene({ view, clip, nativeZoom }, a = window.__ant, fire = window.previewFire || 0) {
  const { s } = a;
  const { x, y, a: angle, cd, xp } = s.player;
  const F = a.me(s), look = a.save.look;
  const zoom = nativeZoom * Math.sqrt(view.width * view.height) / (480 + 14 * a.level(s));
  const pitch = look === 3 ? 1.02 : Math.PI / 2;
  const depth = view.height / (2 * Math.tan(0.25) * zoom);
  const visible = (m, r) => {
    const dx = m.x - x - 32, dy = m.y - y, scale = zoom * depth / (depth - dy * Math.cos(pitch));
    return scale > 0 && Math.abs(dx * scale) + r * scale < clip.width / 2 &&
      Math.abs(dy * scale * Math.sin(pitch)) + r * scale < clip.height / 2;
  };
  const yeti = s.mobs.find(m => m.staged && !m.gone && a.FORMS[m.f].name === 'Yeti');
  const meal = s.items.find(m => m.k === 'meal' && a.FORMS[m.f]?.name === 'Yeti');
  return {
    t: s.t, x, y, angle, xp, fire, cd: cd || 0, powers: s.powers, playing: a.mode === 'play' && !s.dead &&
      a.practice?.name === 'Dragon' && F.name === 'Dragon',
    yeti: yeti && { x: yeti.x, y: yeti.y, visible: visible(yeti, a.FORMS[yeti.f].r * 1.35) },
    meal: meal && { x: meal.x, y: meal.y, visible: visible(meal, meal.r) },
  };
}

function dragonMove(s, opening, castAt) {
  if (s.t - opening < 0.32) return { x: 0, y: -1 };
  const target = s.yeti || s.meal;
  if (!target || (s.meal && s.t - castAt < 0.55)) return null;
  const dx = target.x - s.x, dy = target.y - s.y, d = Math.hypot(dx, dy);
  const da = Math.atan2(dy, dx) - s.angle;
  return { x: dx / d, y: dy / d, cast: !!s.yeti && s.yeti.visible && s.cd <= 0 &&
    d < 174 && Math.cos(da) > 0.97 };
}

function watchDragon(s, my) {
  my.opening ??= s.t;
  my.turned ||= Math.abs(s.angle) > 0.8;
  if (s.meal?.visible && s.fire > 0) my.meal ??= s;
}

function verifyDragon(a, b, my) {
  return a.playing && b.playing && a.yeti?.visible && my.turned && my.cast && my.meal &&
    my.meal.t > my.cast && b.t - my.meal.t >= 0.55 && b.powers === a.powers + 1 &&
    b.fire === a.fire + 1 && !b.yeti && !b.meal && b.xp > my.meal.xp &&
    Math.hypot(b.x - a.x, b.y - a.y) > 65;
}

function huntFraming({ view, clip }, s = window.previewColony(), g = window.game) {
  const door = g.door(0), hill = g.toScreen(door.x, door.y, 1.5);
  const beetle = g.toScreen(s.beast[1] % s.L.sw + 0.5, Math.floor(s.beast[1] / s.L.sw) + 0.5, 0.6);
  let largeAnts = 0;
  for (let i = 0; i < s.n; i++) {
    if (s.team[i] || s.layer[i] || !s.hp[i]) continue;
    const x = s.x[i] / 256, y = s.y[i] / 256, p = g.toScreen(x, y, 0.18);
    if (Math.hypot(x - door.x, y - door.y) < 1.5 || p.x < clip.x + 28 || p.x > clip.x + clip.width - 28 ||
        p.y < clip.y + 28 || p.y > clip.y + clip.height - 28) continue;
    // Garden scales the ant's length with the larger-ant setting and shrinks it at the entrance.
    const major = s.caste[i] === 1 || s.caste[i] === 3;
    const a = s.heading[i] * Math.PI / 128, half = 0.98 * 1.5 * (major ? 1.45 : 1);
    const left = g.toScreen(x - 0.8 * half * Math.cos(a), y - 0.8 * half * Math.sin(a), 0.18);
    const right = g.toScreen(x + 0.88 * half * Math.cos(a), y + 0.88 * half * Math.sin(a), 0.18);
    if (Math.hypot(right.x - left.x, right.y - left.y) * 400 / clip.width >= 24) largeAnts++;
  }
  return {
    largeAnts, close: g.camera().z >= 19 && hill.x < view.width / 2 - clip.width * 0.22 &&
      beetle.x > view.width / 2 + clip.width * 0.22,
  };
}

function readHaul(s = window.previewHaul?.()) {
  if (!s) return null;
  return {
    tick: s.tick, x: s.cracker.x, owner: s.cracker.owner, grips: [...s.grips],
    near: s.crews.map(crew => crew.filter(c => c.phase === 'approach' && Math.abs(c.x - s.cracker.x) < 0.56).length),
  };
}

export async function check(GAMES, { cinderOrders, cinderScene, trackCinderMotion }) {
  const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.match(huntMap(source('../cinderhill/war/tables.js')), /beast: \{ at: \[50, 48\]/);
  assert.ok(huntOverlay(source('../cinderhill/war/main.js')));
  assert.match(dragonPage(source('../ant-promotion/index.html')), /window\.previewFire =/);

  const rules = await import('../cinderhill/war/sim.js');
  const { MISSIONS } = await import('../cinderhill/war/tables.js');
  const { Host } = await import('../cinderhill/war/host.js');
  const at = MISSIONS.hunt.beast.at;
  let host;
  try {
    MISSIONS.hunt.beast.at = HUNT;
    host = new Host({ seed: 7, mission: 'hunt', ai: { 1: 1 }, antsBy: [30, 30], traits: [[], []], tiers: true });
  } finally { MISSIONS.hunt.beast.at = at; }
  const { sim } = host;
  const { orders, beast, door } = await cinderOrders(sim, rules);
  for (const order of orders) host.order({ ...order, team: 0 });
  const hunt = GAMES.cinderhill, { width, height } = hunt.view;
  const sin = Math.sin(0.72), cos = Math.cos(0.72), f = height * 1.7;
  let z = hunt.closeZoom;
  const game = {
    state: () => ({ screen: 'play', gl: true, t: sim.tick, harm: sim.g(0, rules.CG.HARM) }),
    door: () => door, camera: () => ({ z }),
    toScreen(x, y, h = 0) {
      const dx = x - (door.x + beast.x) / 2, dy = y - (door.y + beast.y) / 2;
      const scale = f / (f / z - dy * sin - h * cos);
      return { x: width / 2 + dx * scale, y: height / 2 + (dy * cos - h * sin) * scale, s: scale };
    },
  };
  const sample = () => ({ ...cinderScene(hunt.clip, sim, game), ...huntFraming(hunt, sim, game) });
  let before;
  while (sim.tick < 850) {
    before = sample();
    if (before.close && before.largeAnts >= 2 && before.framed && before.gap < 5 && before.trails >= 2) break;
    host.tick();
  }
  const motion = {};
  for (let i = 0; i < hunt.seconds * hunt.fps; i++) {
    trackCinderMotion(sample(), motion);
    host.run(Math.round((i + 1) * rules.TICK_HZ / hunt.fps) - Math.round(i * rules.TICK_HZ / hunt.fps));
  }
  const after = sample();
  const { ants, ...summary } = after;
  assert.ok(hunt.verify(before, after, motion), JSON.stringify({ summary, marching: motion.marching, firstHit: motion.firstHit, start: before.tick }));
  z = 8.64;
  assert.ok(!hunt.verify(before, sample(), motion), 'Hunt accepted the old zoom');

  const ant = await import('../ant-promotion/sim.js');
  const { practiceStack, practiceStage, practiceTick } = await import('../ant-promotion/practice.js');
  const form = ant.FORMS.find(f => f.name === 'Dragon');
  const dragon = GAMES['ant-promotion'];
  for (const look of [0, 3]) {
    const s = ant.create(837, practiceStack(form), 0, ant.SPAWN_WEIGHTS, false, null, [], { cover: false });
    practiceStage(s, form);
    const a = { ...ant, s, save: { look }, practice: form, mode: 'play' };
    let fire = 0;
    const probe = () => dragonScene(dragon, a, fire);
    const step = input => {
      ant.step(s, input);
      practiceTick(s);
      if (s.events.some(e => e.t === 'power' && e.hit) && probe().meal) fire++;
    };
    for (let i = 0; i < 24; i++) step({});
    const first = probe(), track = {};
    let last;
    for (let i = 0; i < dragon.fps * dragon.seconds; i++) {
      last = probe();
      watchDragon(last, track);
      const move = dragonMove(last, track.opening, track.cast);
      const power = move?.cast && !track.cast;
      if (power) track.cast = last.t;
      for (let j = 0; j < 8; j++) step(power ? { ...(j === 0 ? move : {}), power: j === 0 } : move ?? {});
    }
    last = probe();
    assert.ok(dragon.verify(first, last, track), JSON.stringify({ look, first, last, track }));
    assert.ok(!dragon.verify(first, last, { ...track, turned: false }));
    assert.ok(!dragon.verify(first, { ...last, xp: track.meal.xp }, track));
  }

  const { createHaul, stepHaul, setPull } = await import('../../workers/crumbwar/public/haul/play/sim.js');
  const { practiceOrders } = await import('../../workers/crumbwar/public/haul/play/practice.js');
  for (const seed of [1, 2]) {
    const match = createHaul(seed), my = {};
    let first, last;
    for (let i = 0; i < 250; i++) {
      if (match.tick === 25) setPull(match, 0, 9);
      practiceOrders(match, 1);
      stepHaul(match);
      last = readHaul(match);
      if (haulReady(last)) first ??= last;
      my.bothGripped ||= last.grips.every(n => n > 0);
      my.pulled ||= my.bothGripped && Math.abs(last.x) > 0.025;
      if (my.pulled) break;
    }
    assert.ok(first && GAMES.haul.verify(first, last, my), JSON.stringify({ seed, first, last, my }));
    assert.ok(!GAMES.haul.verify(first, last, { ...my, bothGripped: false }));
  }
  await checkStories(GAMES, edit);
}

const haulReady = s => s && s.near.every(n => n > 0) && s.grips.every(n => n === 0);
const verifyHaul = (a, b, my) => haulReady(a) && my.bothGripped && my.pulled &&
  b.owner === null && b.tick > a.tick;

export function make({ GAMES, stick, routeCapture, hideCaptureUi }) {
  const hunt = GAMES.cinderhill;
  const dragon = GAMES['ant-promotion'];
  return {
    cinderhill: {
      ...hunt, loadWait: false, closeZoom: HUNT_ZOOM, readyWait: 45, fps: 8, seconds: 4.5, quality: QUALITY,
      async route(context, my) {
        const done = () => { my.patches = (my.patches || 0) + 1; if (my.patches === 2) my.patch = 'done'; };
        await routeCapture(context, /\/cinderhill\/war\/tables\.js(?:\?|$)/, huntMap, done);
        await routeCapture(context, /\/cinderhill\/war\/main\.js(?:\?|$)/, huntOverlay, done);
      },
      async probe(page) {
        return { ...await hunt.probe.call(this, page), ...await page.evaluate(huntFraming, { view: this.view, clip: this.clip }) };
      },
      async ready(page) {
        const s = await this.probe(page);
        return s.close && s.ants.length >= 2 && s.largeAnts >= 2 && await hunt.ready.call(this, page);
      },
      verify(a, b, my) {
        return a.close && b.close && a.largeAnts >= 2 && b.largeAnts >= 2 && hunt.verify(a, b, my);
      },
    },
    'ant-promotion': {
      ...dragon, loadWait: false, zoom: 1, nativeZoom: DRAGON_ZOOM, readyWait: 5, fps: 8, seconds: 3.7, quality: QUALITY,
      async route(context, my) {
        await routeCapture(context, /\/ant-promotion\/(?:(?:index\.html)?\?|index\.html$|$)/, dragonPage, () => { my.patch = 'done'; });
      },
      probe(page) { return page.evaluate(dragonScene, { view: this.view, clip: this.clip, nativeZoom: this.nativeZoom }); },
      async ready(page) {
        const s = await this.probe(page);
        return s.playing && s.yeti?.visible && s.cd <= 0;
      },
      async step(page, my) {
        if (!my.rec) return;
        const s = await this.probe(page);
        watchDragon(s, my);
        const move = dragonMove(s, my.opening, my.cast);
        if (!move) {
          if (my.stick?.down) { await page.mouse.up(); my.stick.down = false; }
          return;
        }
        my.stick ??= stick({ x: 100, y: 650 }, 52);
        await my.stick.push(page, move.x, move.y);
        if (move.cast && !my.cast) {
          my.cast = s.t;
          await page.keyboard.press('Space');
          await page.mouse.up();
          my.stick.down = false;
        }
      },
      verify: verifyDragon,
    },
    haul: {
      view: { width: 610, height: 640 }, scale: 2, touch: false,
      clip: { x: 65, y: 20, width: 480, height: 600 }, loadWait: false, warm: 0, readyWait: 15,
      seconds: 8, fps: 8, quality: QUALITY,
      async route(context, my) {
        await routeCapture(context, /\/haul\/play\/haul\.js(?:\?|$)/, source => edit(source, [
          ['function onState(next, s, h, reassigned)', 'window.previewHaul = () => state;\nfunction onState(next, s, h, reassigned)'],
          ['function fieldLabel(label, x, y, color) {', 'function fieldLabel(label, x, y, color) { return;'],
        ]), () => { my.patch = 'done'; });
      },
      async start(page) {
        await page.locator('#solo').click();
        await page.waitForFunction(() => window.previewHaul?.()?.tick >= 25, null, { timeout: 20000 });
        await page.addStyleTag({ content: '#field { position: fixed !important; inset: 0; width: 100vw !important; height: 100vh !important; z-index: 999; }' });
        await hideCaptureUi(page, '.board-notes, #welcome');
        const slider = page.locator('#allocation');
        // Send one monotone order just as Coach sends the first four.
        await slider.evaluate(el => {
          el.value = '9';
          el.dispatchEvent(new Event('input', { bubbles: true }));
        });
      },
      probe: page => page.evaluate(readHaul),
      async ready(page) { return haulReady(await this.probe(page)); },
      async step(page, my) {
        if (!my.rec) return;
        const s = await this.probe(page);
        my.bothGripped ||= s.grips.every(n => n > 0);
        my.pulled ||= my.bothGripped && Math.abs(s.x) > 0.025;
      },
      async until(page, my) { return my.pulled && Math.abs((await this.probe(page)).x) > 0.085; },
      verify: verifyHaul,
    },
    ...storyRecipes({ routeCapture, hideCaptureUi, edit, PORTRAIT, QUALITY }),
  };
}
