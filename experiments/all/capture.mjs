// Captures the previews the all-games page shows: for each main game, a still (previews/<slug>.webp, 640x800) and a
// short loop of real play (previews/<slug>-loop.webp, 480x600, animated WebP). It opens the live game in Chromium,
// starts a run, plays it with pointer or keyboard input or the game's order queue, and takes
// screenshots while it plays. Every address carries ?labRunSource=agent, so the lab files the play as an agent run.
//
//   PLAYWRIGHT=~/code/human-framework/node_modules node experiments/all/capture.mjs            every game
//   PLAYWRIGHT=... node experiments/all/capture.mjs lantern kitchen                            only these
//   node experiments/all/capture.mjs --check                                                 check the recipes offline
//   KEEP=1 ...                                                                                  keep the raw frames (path is printed)
//   SITE=http://localhost:8788 ...                                                             another host
//
// Needs ffmpeg, img2webp and cwebp on the PATH (Homebrew: ffmpeg, webp). Look at every file it writes before you
// commit it: a run can die early, a dialog can cover the shot, and a WebGL game can come back black.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MAIN, slugOf } from '../experiments/catalog.js';

const require = createRequire(process.env.PLAYWRIGHT ? process.env.PLAYWRIGHT + '/' : import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = process.env.OUT ? resolve(process.env.OUT) : join(HERE, 'previews');
const DEFAULT_SITE = 'https://pocketpicnic.party', SITE = process.env.SITE || DEFAULT_SITE;
const POSTER = [640, 800], LOOP = [480, 600], LARGE = [960, 1200], POSTER_MAX = 60e3, LOOP_MAX = 400e3, LARGE_MAX = 150e3;
// Frames a second and seconds of a loop, unless a game sets its own `fps` or `seconds`.
const FPS = 10, SECONDS = 5;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// A finger held on the glass at `at`, pushed toward a direction: the floating sticks of Ant Promotion and Crumbwar.
const stick = (anchor, reach = 60) => ({
  down: false,
  async push(page, dx, dy) {
    if (!this.down) { await page.mouse.move(anchor.x, anchor.y); await page.mouse.down(); this.down = true; }
    const n = Math.hypot(dx, dy) || 1;
    await page.mouse.move(anchor.x + dx / n * reach, anchor.y + dy / n * reach, { steps: 2 });
  },
});

// Enlarge what `sel` draws around a point of the screen. Set through the element's own style, which a strict
// Content-Security-Policy allows. A canvas with two pixels per CSS pixel stays sharp at up to twice the size.
const zoomOn = (page, sel, k, x, y) => page.evaluate(([sel, k, x, y]) => { const e = document.querySelector(sel), r = e.getBoundingClientRect(); e.style.transformOrigin = `${x - r.left}px ${y - r.top}px`; e.style.transform = `scale(${k})`; }, [sel, k, x, y]);

const hideCaptureUi = (page, selectors) => page.addStyleTag({
  content: `${selectors}, .kit-hint, .lab-notice, .lab-warning, #labNotice, [data-lab-notice], #notes-button { visibility: hidden !important; }`,
});

// Capture-only changes to the game's own response. Require every source anchor before using the edit.
async function routeCapture(context, pattern, edit, patched) {
  await context.route(pattern, async route => {
    const response = await route.fetch();
    const source = await response.text();
    const body = edit(source);
    await route.fulfill({ response, body: body ?? source });
    if (response.ok() && body != null) patched();
  });
}

function antScene({ view, clip, magnify }, a = window.__ant) {
  const { s } = a;
  const p = s.player, f = a.me(s), look = a.save.look;
  const zoom = Math.sqrt(view.width * view.height) / (480 + 14 * a.level(s));
  // The flat camera and the perspective camera in look3d.js both look at the player.
  const pitch = 1.02, depth = view.height / (2 * Math.tan(0.25) * zoom);
  const big = [];
  let target = null;
  for (const m of s.mobs) {
    const form = a.FORMS[m.f];
    if (form.level < 13 || m.gone) continue;
    const dx = m.x - p.x, dy = m.y - p.y;
    const scale = look === 3 ? depth / (depth - dy * Math.cos(pitch)) : 1;
    const px = zoom * magnify * scale, x = dx * px, y = dy * px * (look === 3 ? Math.sin(pitch) : 1);
    if (scale <= 0 || Math.abs(x) + form.r * px * 1.2 >= clip.width / 2 ||
        Math.abs(y) + form.r * px * 2 >= clip.height / 2) continue;
    big.push(form.name);
    const angle = Math.atan2(dy, dx) - p.a;
    if (m.staged && !m.guard && a.powerOf(m) < f.power && Math.hypot(dx, dy) < 185 &&
        Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < 0.42) {
      target = { id: m.id, f: m.f, x: m.x, y: m.y };
    }
  }
  return { t: s.t, form: f.name, look, practice: a.practice?.name, playing: a.mode === 'play' && !s.dead,
    deaths: s.deaths, powers: s.powers, cd: p.cd || 0, big, target, staged: s.mobs.filter(m => m.staged).map(m => m.id),
    meals: s.items.filter(it => it.k === 'meal').map(({ f, x, y }) => ({ f, x, y })) };
}

const dragonReady = s => s.playing && s.practice === 'Dragon' && s.form === 'Dragon' &&
  (s.look === 3 || s.look === 0) && s.cd <= 0 && s.target && s.big.length >= 3;

async function cinderOrders(sim = window.previewColony(), rules) {
  const { CMD, FOOD, KIND } = rules ?? await import(new URL('./war/sim.js', location.href).href);
  const cell = c => ({ x: c % sim.L.sw + 0.5, y: Math.floor(c / sim.L.sw) + 0.5 });
  const door = cell(sim.door[0]), beast = cell(sim.beast[1]);
  const trail = (kind, at) => ({ type: CMD.TRAIL, kind, level: 2, points: [Math.floor(at.x), Math.floor(at.y)] });
  const orders = [{ type: CMD.DIET, share: 3 }];
  for (const kind of [FOOD.SUGAR, FOOD.PROTEIN]) {
    let pile, distance = Infinity;
    for (let i = 0; i < sim.pileCell.length; i++) {
      if (!sim.pileAmount[i] || sim.pileKind[i] !== kind) continue;
      const at = cell(sim.pileCell[i]), d = Math.hypot(at.x - door.x, at.y - door.y);
      if (d < distance) { pile = at; distance = d; }
    }
    if (!pile) throw new Error(`The Hunt has no pile of food kind ${kind}`);
    orders.push(trail(KIND.FORAGE, pile));
  }
  orders.push(trail(KIND.RAID, beast));
  return { orders, beast, door };
}

function cinderScene(clip, s = window.previewColony(), g = window.game) {
  const state = g.state(), bc = s.beast[1], bx = bc % s.L.sw + 0.5, by = Math.floor(bc / s.L.sw) + 0.5;
  const door = g.door(0), beast = g.toScreen(bx, by, 0.6);
  const visible = (p, margin) => p.s > 0 && p.x >= clip.x + margin && p.x <= clip.x + clip.width - margin &&
    p.y >= clip.y + margin && p.y <= clip.y + clip.height - margin;
  const ants = [], slots = new Set();
  let gap = Infinity;
  for (let i = 0; i < s.n; i++) {
    if (s.team[i] || s.layer[i] || !s.hp[i]) continue;
    const x = s.x[i] / 256, y = s.y[i] / 256, slot = s.tr[i];
    if (!visible(g.toScreen(x, y, 0.18), 10)) continue;
    if (s.caste[i]) gap = Math.min(gap, Math.hypot(x - bx, y - by));
    if (slot < 0 || !s.trLive[slot]) continue;
    ants.push([s.id[i], x, y, slot]);
    slots.add(slot);
  }
  return { playing: state.screen === 'play', gl: state.gl, tick: state.t, harm: state.harm, hp: s.beast[0], gap,
    framed: visible(g.toScreen(door.x, door.y, 1.5), 22) && visible(beast, 4.4 * beast.s),
    beast, trails: slots.size, ants };
}

const cinderReady = s => s.playing && s.gl && s.framed && s.hp > 0 && s.gap < 5 && s.trails >= 2;

function trackCinderMotion(s, my) {
  const moved = new Map();
  for (const [id, x, y, slot] of s.ants) {
    const p = my.ants?.get(id);
    if (p?.[3] === slot && Math.hypot(x - p[1], y - p[2]) >= 0.12) moved.set(slot, (moved.get(slot) || 0) + 1);
  }
  if ([...moved.values()].filter(n => n >= 2).length >= 2) my.marching = (my.marching || 0) + 1;
  if (my.harm != null && s.harm > my.harm && s.framed && s.gap < 5) my.firstHit ??= s.tick;
  my.harm = s.harm;
  my.ants = new Map(s.ants.map(a => [a[0], a]));
  my.samples = (my.samples || 0) + 1;
}

// One entry per main game. view: the browser's size in CSS pixels. clip: the 4:5 part of it that becomes the preview
// (the play, without the bars of buttons). start: from the loaded page to a run. warm: seconds played before the first
// frame is kept. step: one move of the scripted player, called `fps` times a second. ready: play on until it is true
// (the moment worth showing). until: stop the loop early when it is true. probe and verify: what the game's state was as
// the loop started and ended, and whether the loop showed what it is for; a loop that did not is played again (three
// tries). route: changes made to the page's files before it loads (Crumbwar only). large: also write <slug>-l.webp
// (960x1200) from the 2x still, for the card shown largest. trim: seconds cut from the end of the loop. quality and
// method: the loop encoder's quality steps and effort. The still is taken just before the loop starts.
const PHONE = { width: 390, height: 844 };
const GAMES = {
  lantern: {
    view: { width: 480, height: 670 }, scale: 2, large: true,
    clip: { x: 0, y: 53, width: 480, height: 600 },
    warm: .2, fps: 8, seconds: 4.8, method: 5, quality: [60, 52, 46],
    async start(page) {
      await page.click('#moreOptions');
      await page.click('#toSettings');
      await page.click('#toView');
      await page.click('[data-view="3d"]');
      await page.waitForFunction(() => window.lanternState().view === '3d', null, { timeout: 12000 });
      await page.click('#controls .back');
      await page.click('#settings .back');
      await page.evaluate(() => {
        for (const id of ['hud', 'big', 'pause', 'tip', 'say', 'warn']) document.getElementById(id).style.visibility = 'hidden';
      });
      await page.click('#play');
      await sleep(800);
      if (await page.isVisible('#tutorNo')) await page.click('#tutorNo');
      await sleep(400);
      if (await page.isVisible('#tutSkip')) await page.click('#tutSkip');
    },
    ready: page => page.evaluate(() => {
      const s = window.lanternSim();
      return !s.over && s.t >= 1 && s.t < 2 && !s.taken;
    }),
    async step(page, my) {
      const returning = my.rec && my.startTime && Date.now() - my.startTime > 3550;
      const move = await page.evaluate(opening => {
        const s = window.lanternSim(), c = window.lanternCentre();
        const ember = s.embers.find(e => !e.got && e.kind === 'ember' && e.y > s.y - .01);
        const side = Math.sign((ember?.x ?? c) - c) || 1;
        let target = !ember || ember.y - s.y > .68 ? c - .095 * side : ember.x;
        if (opening && s.taken >= opening.taken + 2) target = c + opening.off;
        return { dx: target - s.x, off: s.x - c, taken: s.taken };
      }, returning ? my.opening : null);
      if (my.rec) {
        my.startTime ??= Date.now();
        my.opening ??= { off: move.off, taken: move.taken };
      }
      const dx = move.dx;
      if (Math.abs(dx) > .018) await page.keyboard.press(dx > 0 ? 'ArrowRight' : 'ArrowLeft', { delay: Math.min(82, Math.round(Math.abs(dx) * 1000)) });
    },
    probe: page => page.evaluate(() => {
      const s = window.lanternSim(), p = window.lanternState();
      return { taken: s.taken, x: s.x, y: s.y, off: s.x - window.lanternCentre(), hearts: s.hearts, over: s.over, view: p.view, play: p.playing && !p.paused };
    }),
    verify: (a, b) => a.play && b.play && a.view === '3d' && b.view === '3d' &&
      !b.over && b.hearts === a.hearts && b.taken - a.taken >= 2 && Math.abs(b.off - a.off) < .095,
  },
  'ant-promotion': {
    view: { width: 480, height: 800 }, scale: 2,
    clip: { x: 0, y: 100, width: 480, height: 600 },
    warm: 0, readyWait: 8, fps: 9, seconds: 6.2,
    method: 4, quality: [62, 58, 54, 50, 46],
    async start(page) {
      const url = new URL(page.url());
      url.searchParams.set('seed', '11');
      await page.goto(url.href);
      await page.addStyleTag({ content: `
        #say, #power, .kit-hint, .lab-notice, #labNotice, [data-lab-notice], #notes-button,
        #who, #rival { visibility: hidden !important; }
        #hud { top: 119px; left: 68px; right: 68px; }
      ` });
      await zoomOn(page, '#c', 1.64, 240, 400);
      await page.click('#toPractice');
      await page.click('.practiceOpt[data-name="Crocodile"]');
    },
    probe(page, priorId = null) {
      return page.evaluate(priorId => {
        const a = window.__ant, s = a.s, p = s.player, f = a.me(s);
        let prey = null, distance = Infinity;
        for (const m of s.mobs) {
          if (a.powerOf(m) >= f.power || (m.alert && a.FORMS[m.f].speed > f.speed)) continue;
          const d = Math.hypot(m.x - p.x, m.y - p.y);
          if (d < distance) { prey = m; distance = d; }
        }
        const held = p.fx?.name === 'Crocodile' ? p.fx.at : null;
        return {
          t: s.t, form: f.name, level: f.level, mode: a.mode, dead: !!s.dead,
          deaths: s.deaths, eaten: s.eaten, xp: p.xp, powers: s.powers, cd: p.cd || 0,
          held: held ? a.FORMS[held.f].name : null, heldId: held?.id,
          priorGone: priorId != null && !s.mobs.some(m => m.id === priorId),
          prey: prey ? a.FORMS[prey.f].name : null, distance,
          dx: prey ? prey.x - p.x : 0, dy: prey ? prey.y - p.y : 0,
        };
      }, priorId);
    },
    async ready(page) {
      const s = await this.probe(page);
      return s.mode === 'play' && s.eaten === 0 && s.prey === 'Gorilla' &&
        s.distance >= 82 && s.distance <= 109;
    },
    async step(page, my) {
      const s = await this.probe(page, my.grab?.id);
      my.pad ??= stick({ x: 150, y: 740 }, 55);
      if (my.rec) {
        my.broken ||= s.mode !== 'play' || s.dead || s.t < (my.lastT || 0);
        my.lastT = s.t;
        if (my.grab && s.priorGone && s.eaten > my.grab.eaten) {
          (my.meals ??= []).push(my.grab.name);
          my.grab = null;
        }
      }
      if (s.held) {
        if (my.rec) {
          my.firstGrab ??= s.t;
          my.grab ??= { id: s.heldId, name: s.held, eaten: s.eaten };
        }
        // With the stick released, the game's Death roll turns the animal for the full hold.
        if (my.pad.down) { await page.mouse.up(); my.pad.down = false; }
        return;
      }
      if (s.mode !== 'play' || s.dead) return;
      await my.pad.push(page, s.dx, s.dy);
      if (my.rec && s.distance < 56 && s.cd <= 0) await page.keyboard.press('Space');
    },
    verify(a, b, my) {
      return a.form === 'Crocodile' && a.level === 12 && a.prey === 'Gorilla' &&
        b.form === a.form && b.mode === 'play' && !b.dead && !my.broken &&
        b.deaths === a.deaths && b.eaten - a.eaten >= 2 && b.xp > a.xp &&
        my.firstGrab - a.t <= 1.5 && b.powers - a.powers >= 2 &&
        my.meals?.length >= 2 && my.meals[0] === 'Gorilla' && b.t - a.t > 4.5;
    },
  },
  // The runner-up of the 2026-11-29 judging (see previews/NOTES.md): eat until the promotion card, pick, play on as the
  // new animal. Not run by default (a key with a colon); run it with `node capture.mjs ant-promotion:evolve`.
  'ant-promotion:evolve': {
    view: { width: 480, height: 800 }, scale: 2,
    clip: { x: 0, y: 100, width: 480, height: 600 },
    warm: 0, readyWait: 13, fps: 10, seconds: 6.8,
    method: 6, quality: [72, 66, 60, 54, 50, 46],
    async start(page) {
      // This is the game's own seed parameter. Earn every point from the starting ant.
      const url = new URL(page.url());
      url.searchParams.set('seed', '42');
      await page.goto(url.href);
      await page.addStyleTag({ content: `
        #say, #power, .kit-hint, .lab-notice, #labNotice, [data-lab-notice], #notes-button,
        #who, #rival, body:has(#evolve.on) #hud { visibility: hidden !important; }
        #evolveSay, #opts small { display: none; }
        #hud { top: 119px; left: 68px; right: 68px; }
        #evolve > div { transform: scale(1.16); }
        #evolve h2 { font-size: 2em; }
        #opts .opt { background-color: #344b30; }
        #opts .opt b { font-size: 1.34em; }
        #opts .opt canvas { width: 100%; height: auto; }
      ` });
      await zoomOn(page, '#c', 2.05, 240, 400);
      await page.click('#continue');
    },
    // The game centers the camera on the player. Track the closest animal the player can eat.
    probe(page) {
      return page.evaluate(() => {
        const a = window.__ant, s = a.s, p = s.player, f = a.me(s);
        let prey = null, distance = Infinity;
        for (const m of s.mobs) {
          if (a.powerOf(m) >= f.power || (m.alert && a.FORMS[m.f].speed > f.speed)) continue;
          const d = Math.hypot(m.x - p.x, m.y - p.y);
          if (d < distance) { prey = m; distance = d; }
        }
        return {
          t: s.t, xp: p.xp, eaten: s.eaten, deaths: s.deaths, form: f.name, mode: a.mode,
          power: f.power, dead: !!s.dead, beam: a.beam, choosing: !!s.choosing,
          offers: s.choosing?.map(o => o.name) || [], x: p.x, y: p.y,
          distance, dx: prey ? prey.x - p.x : 0, dy: prey ? prey.y - p.y : 0,
        };
      });
    },
    async ready(page) {
      const s = await this.probe(page);
      return s.form === 'Ant' && s.xp === 3 && s.distance >= 50 && s.distance <= 88 && !s.dead;
    },
    async step(page, my) {
      const s = await this.probe(page);
      my.pad ??= stick({ x: 150, y: 740 }, 55);
      if (my.rec && s.form === 'Ant' && s.xp === 6) my.firstBite ??= s.t;
      if (s.mode === 'evolve') {
        if (my.pad.down) { await page.mouse.up(); my.pad.down = false; }
        if (!my.rec || my.picked) return;
        my.cardAt ??= Date.now();
        my.full = s.xp >= 9 && s.choosing && s.offers.join('|') === 'Beetle|Fire Ant|Spider';
        my.eatenAtCard = s.eaten;
        if (Date.now() - my.cardAt < 1050) return;
        const button = page.locator('#opts .opt').filter({ hasText: 'Beetle' });
        const box = await button.boundingBox();
        if (!box) return;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down(); await sleep(280); await page.mouse.up();
        my.picked = true;
        return;
      }
      if (s.mode !== 'play' || s.dead) return;
      if (my.rec && my.picked && s.form === 'Beetle') {
        my.sawBeam ||= s.beam > 0;
        my.afterPick ??= { x: s.x, y: s.y };
      }
      await my.pad.push(page, s.dx, s.dy);
    },
    verify(a, b, my) {
      return a.mode === 'play' && a.form === 'Ant' && a.xp === 3 &&
        my.firstBite - a.t <= 1.8 && my.full && my.eatenAtCard === a.eaten + 2 && my.picked && my.sawBeam &&
        b.form === 'Beetle' && b.power > a.power && b.eaten > my.eatenAtCard &&
        b.mode === 'play' && !b.choosing && !b.dead && b.deaths === a.deaths &&
        my.afterPick && Math.hypot(b.x - my.afterPick.x, b.y - my.afterPick.y) > 40;
    },
  },
  // The Rush shift's Juggle control lets the player keep catching for several guests before taking a dish to the board.
  kitchen: {
    view: { width: 500, height: 780 }, clip: { x: 10, y: 176, width: 480, height: 600 }, scale: 2,
    touch: false, warm: 0.1, fps: 10, seconds: 5.5, method: 4, quality: [66, 56, 46],
    async start(page) {
      // The Rush button unlocks after serving all three first-day guests. Play that day at normal speed.
      await page.click('#play');
      const deadline = Date.now() + 150000;
      while (!await page.locator('#dayMenu').isVisible()) {
        if (Date.now() > deadline) throw new Error('Day one did not finish before the Rush setup deadline');
        const action = await page.evaluate(() => {
          const s = window.kitchenState();
          if (!s) return null;
          const button = [...document.querySelectorAll('#storyBtns button, #restart')].find(el => el.offsetWidth);
          if (button) {
            const r = button.getBoundingClientRect();
            return { click: true, x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }
          if (s.phase === 'ring') return { click: true, x: 250, y: 390 };
          if (s.phase === 'chop' && !s.cook?.striking && !s.cook?.over) {
            const piece = s.cook.xs.find(Boolean);
            if (piece) return { click: true, ...window.kitchenScreen(piece[0], 1.035, piece[1]) };
          }
          if (s.phase !== 'catch' || s.extra) return null;
          const items = s.items.filter(it => it.y > 0.015).sort((a, b) => a.y - b.y);
          const needed = it => (s.need[it.id] || 0) > (s.got[it.id] || 0);
          const want = items.find(needed), bad = items.find(it => !needed(it) && it.y < 0.40 && (!want || it.y < want.y));
          let goal = want?.x ?? s.tray;
          if (bad && Math.abs(goal - bad.x) < 0.42) goal = bad.x + (bad.x > 0 ? -0.48 : 0.48);
          return window.kitchenScreen(goal, 1.22, 0.62);
        });
        if (action) {
          if (action.click) await page.mouse.click(action.x, action.y);
          else await page.mouse.move(action.x, action.y);
        }
        await sleep(90);
      }
      await page.click('#dayMenu');
      await page.click('#cog');
      await page.click('#juggle1');
      await page.click('#cog');
      await page.click('#rush');
      await page.waitForFunction(() => window.kitchenState()?.rush?.juggle);
      await page.evaluate(() => {
        for (const id of ['coach', 'finger', 'banner', 'rushMission', 'swap', 'rail', 'rushHud']) document.getElementById(id).style.visibility = 'hidden';
      });
    },
    ready: page => page.evaluate(() => {
      const s = window.kitchenState(), r = s?.rush;
      return s?.phase === 'sky' && r?.juggle && r.people >= 2 && !s.hint
        && r.items.some(it => it.owner != null && it.y > 0.29 && it.y < 0.56);
    }),
    async step(page, my) {
      const p = await page.evaluate(() => {
        const s = window.kitchenState(), r = s?.rush;
        if (!r) return null;
        const items = r.items.filter(it => it.owner != null && it.y > 0.087).sort((a, b) => a.y - b.y);
        // The two ingredients in a fork share a height. Alternate sides when a new fork becomes the lowest.
        const pair = items.filter(it => it.y < (items[0]?.y ?? 0) + 0.09);
        return { phase: s.phase, x: s.tray, y: items[0]?.y,
          targets: pair.map(it => ({ side: Math.sign(it.x), pos: window.kitchenScreen(it.x, 1.22, 0.62) })),
          got: Object.fromEntries(r.line.flatMap(e => Object.entries(e.got).map(([id, n]) => [e.n + ':' + id, n]))),
          coach: ['coach', 'finger'].some(id => document.getElementById(id).checkVisibility({ visibilityProperty: true })) || s.hint,
          people: r.people };
      });
      if (!p) return;
      if (my.rec) {
        my.t0 ??= Date.now();
        my.minX = Math.min(my.minX ?? p.x, p.x);
        my.maxX = Math.max(my.maxX ?? p.x, p.x);
        my.bad ||= p.coach || p.phase !== 'sky';
        if (my.got) for (const [id, n] of Object.entries(p.got)) if (n > (my.got[id] || 0)) {
          my.catches = (my.catches || 0) + n - (my.got[id] || 0);
          my.firstCatch ??= (Date.now() - my.t0) / 1000;
        }
        my.got = p.got;
      }
      my.side ??= 1;
      if (p.y == null) return;
      if (my.lastY != null && p.y > my.lastY + 0.19) my.side *= -1;
      my.lastY = p.y;
      const target = (p.targets.find(t => t.side === my.side) || p.targets[0]).pos;
      my.pointer ??= 250;
      my.pointer += clamp(target.x - my.pointer, -64, 64);
      await page.mouse.move(clamp(my.pointer, 8, 492), target.y);
    },
    probe: page => page.evaluate(() => {
      const s = window.kitchenState(), r = s.rush;
      return { phase: s.phase, t: s.t, tray: r.tray, orders: r.line.map(e => ({ id: e.n, recipe: e.recipe, ready: e.ready })),
        people: r.people, strikes: r.strikes, x: s.tray };
    }),
    verify: (a, b, my) => a.phase === 'sky' && b.phase === 'sky' && a.people >= 2 && b.people >= 2
      && b.strikes === a.strikes && my.catches >= 3 && my.firstCatch <= 2 && my.maxX - my.minX > 0.55 && !my.bad,
  },
  // Half the soldiers hold the north meat ford against the steady rival.
  cinderhill: {
    view: { width: 560, height: 840 }, scale: 2,
    clip: { x: 40, y: 120, width: 480, height: 600 }, warm: 0, readyWait: 100,
    seconds: 5.8, fps: 10, quality: [78, 72, 66, 60, 54, 50, 46], method: 5,
    async center(page, at) {
      const p = await page.evaluate(at => {
        const m = document.querySelector('#mini'), r = m.getBoundingClientRect(), c = m.querySelector('canvas');
        return [r.x + at.x / c.width * r.width, r.y + at.y / c.height * r.height];
      }, at);
      await page.mouse.click(...p);
    },
    async start(page) {
      this.framed = false;
      this.combat = {};
      const url = new URL(page.url());
      url.searchParams.set('seed', '7');
      await page.evaluate(() => {
        for (const [name, value] of Object.entries({ rival: 'steady', guide: 'off', idle: 'quiet', light: 'day', sound: 'off' }))
          localStorage.setItem('cinderhill:war:' + name, value);
      });
      await page.goto(url.href);
      await page.click('#play');
      this.playAt = Date.now();
      await page.click('#nestBtn');
      await page.click('#diets [data-diet="3"]');
      await page.click('#nestBtn');
      // A meal for the soldiers and seeds for the hill. A tap on a pile is the game's short forage order.
      const food = await page.evaluate(() => {
        const g = window.game, d = g.door(0);
        return [1, 0].map(kind => g.piles().filter(p => p.kind === kind)
          .sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y))[0]);
      });
      const tapWorld = async at => {
        await this.center(page, at);
        const p = await page.evaluate(({ x, y }) => window.game.toScreen(x, y, 0), at);
        await page.mouse.click(p.x, p.y);
      };
      // Wait for the terrain camera to return from the nest before projecting the taps.
      await sleep(750);
      for (const [n, pile] of food.entries()) {
        await tapWorld({ x: pile.x + 0.5, y: pile.y + 0.5 });
        await page.waitForFunction(n => window.game.trails() === n + 1, n, { timeout: 3500 });
      }
      // Collect a read-only reference to the running sim. The public state exposes deaths for the whole
      // map. The instance lets us reject a death behind the camera or under ground.
      const cdp = await page.context().newCDPSession(page);
      try {
        const proto = await cdp.send('Runtime.evaluate', {
          expression: "import(new URL('/cinderhill/war/sim.js', location.href).href).then(m => m.Sim.prototype)", awaitPromise: true,
        });
        const found = await cdp.send('Runtime.queryObjects', { prototypeObjectId: proto.result.objectId });
        const bound = await cdp.send('Runtime.callFunctionOn', {
          objectId: found.objects.objectId, returnByValue: true,
          functionDeclaration: function () {
            const g = window.game.state();
            const s = this.find(s => s.tick === g.t && s.n === g.ants && s.tick > 0);
            if (!s) return false;
            window.previewAnts = () => Array.from({ length: s.n }, (_, i) => ({
              id: s.id[i], t: s.team[i], hp: s.hp[i], major: s.caste[i] > 0,
              surface: s.layer[i] === 0, x: s.x[i] / 256, y: s.y[i] / 256,
            }));
            return true;
          }.toString(),
        });
        if (!bound.result?.value) throw new Error('Could not identify the playing colony');
      } finally { await cdp.detach(); }
      await page.click('#speed');
      await page.click('#speed');
      const target = await page.evaluate(() => {
        const p = window.game.piles().find(p => p.kind === 1 && p.amount >= 150);
        return { x: p.x + 0.5, y: p.y + 0.5 };
      });
      await page.click('[data-tool="raid"]');
      await tapWorld(target);
      await page.waitForFunction(() => window.game.trails() === 3 && document.querySelector('#routeName').textContent === 'Raid', null, { timeout: 4000 });
      this.goal = target;
      // Only the transparent UI layer is hidden. The ant bodies, trails, particles and landscape are drawn on #gl.
      await page.evaluate(() => {
        for (const id of ['c', 'toast', 'guide', 'route', 'mini', 'top', 'versus', 'bar']) {
          const el = document.getElementById(id);
          if (el) el.style.opacity = '0';
        }
      });
    },
    async ready(page) {
      if (!this.framed) {
        const at = await page.evaluate(goal => {
          const ants = window.previewAnts().filter(a => a.surface && Math.hypot(a.x - goal.x, a.y - goal.y) < 9);
          const own = ants.filter(a => a.t === 0), rival = ants.filter(a => a.t === 1);
          let best, distance = 6;
          for (const a of own) for (const b of rival) {
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (d < distance) { distance = d; best = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
          }
          return own.length && rival.length >= 2 && best;
        }, this.goal);
        if (!at) return false;
        await page.click('#speed'); // 4× to 1× for the fight.
        // Put the meeting point and the objective in the same picture as the column closes.
        const weight = 0.32;
        await this.center(page, { x: at.x + weight * (this.goal.x - at.x), y: at.y + weight * (this.goal.y - at.y) });
        const z = await page.evaluate(() => window.game.camera().z);
        await page.mouse.move(this.view.width / 2, this.view.height / 2);
        await page.mouse.wheel(0, -Math.log(32 / z) / 0.0015);
        await sleep(100);
        this.framed = true;
      }
      const s = await this.sample(page);
      return s.us >= 1 && s.them >= 2 && s.gap < 1.8 && Date.now() - this.playAt <= 120000;
    },
    async sample(page) {
      return page.evaluate(clip => {
        const g = window.game, state = g.state(), ants = window.previewAnts();
        const seen = ants.filter(a => {
          if (!a.surface) return false;
          const p = g.toScreen(a.x, a.y, 0.18), m = 12;
          return p.s > 0 && p.x > clip.x + m && p.x < clip.x + clip.width - m && p.y > clip.y + m && p.y < clip.y + clip.height - m;
        });
        const own = seen.filter(a => !a.t), foes = seen.filter(a => a.t);
        let gap = 999;
        for (const a of own) for (const b of foes) gap = Math.min(gap, Math.hypot(a.x - b.x, a.y - b.y));
        return { tick: state.t, us: own.length, them: foes.length, soldiers: own.filter(a => a.major).length, gap,
          kills: state.kills, died: state.died, gl: state.gl, playing: state.screen === 'play',
          seen: seen.map(a => {
            const near = (a.t ? own : foes).filter(b => Math.hypot(a.x - b.x, a.y - b.y) < 1.6);
            return [a.id, a.hp, near.length > 0, a.major || near.some(b => b.major)];
          }), alive: ants.map(a => a.id) };
      }, this.clip);
    },
    async step(page, my) {
      if (!my.rec) return;
      const s = await this.sample(page);
      my.samples = (my.samples || 0) + 1;
      if (s.us && s.them) my.together = (my.together || 0) + 1;
      my.firstSample ??= Date.now();
      const current = new Map(s.seen.map(row => [row[0], row])), alive = new Set(s.alive);
      for (const [id, old, contact, soldier] of my.last || []) {
        const now = current.get(id);
        if (now && now[1] < old && (contact || now[2])) {
          my.bites = (my.bites || 0) + 1;
          my.firstBiteMS ??= Date.now() - my.firstSample;
          if (soldier || now[3]) my.soldierBites = (my.soldierBites || 0) + 1;
        }
        if (contact && !alive.has(id)) (my.fallen ??= new Set()).add(id);
      }
      my.last = s.seen;
      this.combat = { localDeaths: my.fallen?.size || 0, hpDrops: my.bites || 0, soldierHits: my.soldierBites || 0, firstBiteMS: my.firstBiteMS ?? null, both: my.together || 0, samples: my.samples };
    },
    async probe(page) {
      const { seen, alive, ...s } = await this.sample(page);
      return { ...s, ...this.combat, goal: this.goal, playSeconds: Math.round((Date.now() - this.playAt) / 1000) };
    },
    verify(a, b, my) {
      return a.gl && b.gl && a.playing && b.playing && a.us > 0 && a.them > 0 &&
        (my.together || 0) >= my.samples * 0.65 && b.localDeaths >= 1 && b.hpDrops >= 1 && b.firstBiteMS < 2000 &&
        b.soldierHits > 0 &&
        (b.kills > a.kills || b.died > a.died);
    },
  },
  haul: {
    view: PHONE, scale: 2, clip: { x: 31, y: 0, width: 328, height: 410 }, loadWait: false, warm: 7,
    // The board is enlarged around the cracker so its border is outside the picture, and the coach's notes are hidden.
    async start(page) {
      await page.waitForSelector('#allocation:enabled', { timeout: 20000 });
      await page.evaluate(() => { const n = document.querySelector('.board-notes'); if (n) n.style.visibility = 'hidden'; window.scrollTo(0, 0); });
      const field = await page.locator('#field').boundingBox(), cx = field.x + field.width / 2, cy = field.y + field.height * 0.36;
      await zoomOn(page, '#field', 1.65, cx, cy);
      this.clip = { x: clamp(Math.round(cx - 164), 0, PHONE.width - 328), y: clamp(Math.round(cy - 200), Math.ceil(field.y), PHONE.height - 410), width: 328, height: 410 };
    },
    // Send eight of the twenty ants to pull the cracker, then move two more across every few seconds.
    async step(page, my) {
      my.n = (my.n || 0) + 1;
      if (my.n % 25 !== 1) return;
      const box = await page.locator('#allocation').boundingBox(); if (!box) return;
      const share = Math.min(0.75, 0.4 + my.n / 400);
      await page.mouse.move(box.x + 10, box.y + box.height / 2); await page.mouse.down();
      await page.mouse.move(box.x + box.width * share, box.y + box.height / 2, { steps: 6 }); await page.mouse.up();
    },
  },
  crumbwar: {
    scale: 2, touch: false,
    mode: 'classic', fieldScale: 1.14, view: { width: 1000, height: 1120 },
    clip: { x: 260, y: 260, width: 480, height: 600 },
    warm: 2, readyWait: 74, fps: 9, seconds: 6.4, method: 4, quality: [74, 66, 58, 50, 46],
    async route(context, my) {
      const label = 'g.fillText(l.text, l.x, l.y);';
      await context.route(/\/crumbwar\/client\.js(\?|$)/, async route => {
        const res = await route.fetch(), body = await res.text();
        my.patch = body.split(label).length === 2 ? 'done' : 'missing';
        await route.fulfill({ response: res, body: my.patch === 'done' ? body.replace(label, '/* capture: names hidden */') : body });
      });
    },
    async start(page) {
      this.finished = false;
      await page.click('[data-play="' + this.mode + '"]');
      await page.waitForFunction(() => window.crumbwar?.state.x != null, null, { timeout: 30000 });
      await page.evaluate(({ clip, scale }) => {
        for (const id of ['hud', 'notes-button']) {
          const el = document.getElementById(id);
          if (el) el.style.visibility = 'hidden';
        }
        // A fixed crop of the original field. Apply the pan in the camera matrix so stationary
        // crumbs land on exactly the same pixels in every frame. Player physics and input use
        // the original camera centre. Only the drawing's screen translation changes.
        const canvas = document.querySelector('#view'), ctx = canvas.getContext('2d');
        const nativeTransform = ctx.setTransform, nativeEllipse = ctx.ellipse, nativeRect = ctx.fillRect;
        const colours = ['#e2574c', '#4c8fe2', '#5fbf6a', '#e8c84a'];
        const camera = {};
        ctx.setTransform = function (a, b, c, d, e, f) {
          if (a !== Math.max(canvas.width, canvas.height) / 1100 || a !== d || b || c)
            return nativeTransform.apply(this, arguments);
          const x = (canvas.width / 2 - e) / a, y = (canvas.height / 2 - f) / a;
          const k = a * innerWidth / canvas.width * scale;
          // Look down the home colony's approach to the pile, where couriers pass one another.
          const colony = window.crumbwar.state.me?.colony ?? 0;
          const focusX = (colony === 0 || colony === 3) ? 1510 : 1690, focusY = colony < 2 ? 1510 : 1690;
          const dx = (x - focusX) * k, dy = (y - focusY) * k;
          const ox = canvas.width / 2 - focusX * a, oy = canvas.height / 2 - focusY * a;
          nativeTransform.call(this, a, b, c, d, ox, oy);
          canvas.style.transform = 'scale(' + scale + ')';
          Object.assign(camera, { x, y, k, dx, dy, zoom: a, ox, oy, ants: [], food: [] });
        };
        // Count the bodies and the crumbs actually painted. Rival positions in the public
        // network snapshot lead the painting by three ticks. All original calls draw as usual.
        ctx.ellipse = function (x, y, rx, ry) {
          if (camera.ants && x === -8 && y === 0 && rx === 7 && ry === 5) {
            const m = this.getTransform(), colony = colours.indexOf(this.fillStyle);
            if (colony >= 0) camera.ants.push({ x: (m.e - camera.ox) / camera.zoom,
              y: (m.f - camera.oy) / camera.zoom, colony, carry: 0 });
          }
          return nativeEllipse.apply(this, arguments);
        };
        ctx.fillRect = function (x, y, w, h) {
          if (camera.food && w === h) {
            if ((w === 6 && this.fillStyle === '#ecd9a4') || (w === 11 && this.fillStyle === '#ffffff'))
              camera.food.push({ x: x + w / 2, y: y + w / 2 });
            if (x === 12 && (w === 5 || w === 9) && y === -w / 2 && camera.ants.length)
              camera.ants.at(-1).carry = w === 5 ? 1 : 2;
          }
          return nativeRect.apply(this, arguments);
        };
        window.captureCrumbwar = () => {
          const s = window.crumbwar.state;
          if (!s.playing || !s.alive || s.me?.inBreak || s.scores?.inBreak || !camera.k) return { live: false };
          const { x, y, k, dx, dy } = camera;
          const inClip = (p, pad) => {
            const i = innerWidth / 2 + dx + (p.x - x) * k - clip.x;
            const j = innerHeight / 2 + dy + (p.y - y) * k - clip.y;
            return i > pad && i < clip.width - pad && j > pad && j < clip.height - pad;
          };
          const me = camera.ants.at(-1);
          if (me?.colony !== s.me.colony || Math.hypot(me.x - x, me.y - y) > 1) return { live: false };
          const ants = camera.ants.filter(p => inClip(p, 24));
          const food = camera.food.filter(f => inClip(f, 8));
          const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
          let best = { colonies: [], ants: 0, crumbs: 0, carriers: 0, otherHaulers: 0 };
          // All counted colours converge on ONE actual crumb with at least three neighbours.
          // The player must be in the group. Leave room at the crop edges for ant bodies
          // so a sliver of a third colour at the edge never qualifies.
          for (const f of food) {
            if (dist(me, f) > 190 || !inClip(me, 30)) continue;
            const near = ants.filter(a => dist(a, f) < 190);
            const colonies = [...new Set(near.map(a => a.colony))].sort();
            if (colonies.length < best.colonies.length || (colonies.length === best.colonies.length && near.length <= best.ants)) continue;
            const crumbs = food.filter(p => dist(p, f) < 82).length;
            if (crumbs >= 4) best = { colonies, ants: near.length, crumbs, pileX: Math.round(f.x), pileY: Math.round(f.y), carriers: near.filter(a => a.carry).length, otherHaulers: near.filter(a => a.carry && a.colony !== me.colony).length };
          }
          return { live: true, ...best, visible: ants.length, x: Math.round(x), y: Math.round(y),
            carry: me.carry, playerVisible: inClip(me, 31), colony: me.colony, tick: s.tick, left: s.scores?.left,
            deaths: s.scores?.deaths, nearest: Math.round(food.reduce((n, f) => Math.min(n, dist(me, f)), 1000)) };
        };
      }, { clip: this.clip, scale: this.fieldScale });
    },
    probe(page) { return page.evaluate(() => window.captureCrumbwar()); },
    async ready(page) {
      const s = await this.probe(page);
      return s.live && s.left > 28 && !s.carry && s.playerVisible && s.colonies.length >= 3 &&
        s.ants >= 4 && s.otherHaulers >= 1 && Math.hypot(s.x - 1600, s.y - 1600) < 295 && s.nearest >= 30 && s.nearest <= 125;
    },
    async step(page, my) {
      const s = await this.probe(page);
      if (!s.live) { if (my.rec) my.lost = true; return; }
      const homeX = s.colony === 0 || s.colony === 3 ? 1000 : 2200;
      const homeY = s.colony < 2 ? 1000 : 2200;
      let dx = 1600 - s.x, dy = 1600 - s.y;
      if (my.rec) {
        my.first ??= { ...s, at: Date.now() };
        my.samples = (my.samples || 0) + 1;
        if (!s.playerVisible || (my.got != null && !s.carry)) my.lost = true;
        if (s.colonies.length >= 3) my.busy = (my.busy || 0) + 1;
        const age = Date.now() - my.first.at;
        if (s.carry) {
          if (s.otherHaulers) my.withCourier = (my.withCourier || 0) + 1;
          my.got ??= age;
          // Cross the pile, then swing towards the nest and leave on the lane we came in by.
          if (age < 2300) {
            dx = 1600 - homeX; dy = 1600 - homeY;
          } else {
            my.turnHome ??= Math.hypot(homeX - s.x, homeY - s.y);
            dx = my.first.x - s.x; dy = my.first.y - s.y;
            if (Math.hypot(dx, dy) < 13) { dx = 0; dy = 0; }
            my.homeward = my.turnHome - Math.hypot(homeX - s.x, homeY - s.y);
          }
          if (age > 4670 && Math.hypot(s.x - my.first.x, s.y - my.first.y) < 36 &&
              s.colonies.length >= 3 && my.busy >= my.samples * 0.55 && my.homeward > 100) this.finished = true;
        } else {
          const f = await page.evaluate(() => {
            const c = window.crumbwar, s = c.state;
            return c.view.food.filter(f => f.kind <= 2).sort((a, b) =>
              Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
          });
          if (f) { dx = f.x - s.x; dy = f.y - s.y; }
        }
      } else if (s.carry) {
        // A pickup before the three-colony opening: bank it, then make another approach.
        dx = homeX - s.x; dy = homeY - s.y;
      }
      const n = Math.hypot(dx, dy) || 1;
      await page.mouse.move(500 + 85 * dx / n, 560 + 85 * dy / n);
    },
    async until() { return this.finished; },
    verify(a, b, my) {
      return a.live && b.live && a.playerVisible && b.playerVisible && !a.carry && b.carry &&
        a.colonies.length >= 3 && b.colonies.length >= 3 && b.tick > a.tick && a.deaths === b.deaths &&
        !my.lost && my.got <= 1750 && my.withCourier >= 2 && my.homeward > 100 && my.busy >= my.samples * 0.55 &&
        Math.hypot(a.x - b.x, a.y - b.y) < 50;
    },
  },
  exile: {
    // Unity WebGL, made for a keyboard and mouse: a wide screen, the preview a 4:5 part of its middle.
    path: '/exile/convoy.html',
    view: { width: 1280, height: 1000 }, touch: false, args: ['--use-angle=metal', '--ignore-gpu-blocklist'],
    scale: 1.5, clip: { x: 510, y: 137, width: 544, height: 680 },
    fps: 10, seconds: 4.9, warm: 0, readyWait: 135, method: 4, quality: [64, 55, 46],
    async start(page) {
      await page.waitForFunction(() => document.querySelector('#card')?.style.display === 'none' &&
        typeof window.exileEvent === 'function', null, { timeout: 120000 });
      await page.evaluate(() => {
        const original = window.exileEvent, ledger = {};
        window.exileEvent = (name, json) => {
          if (['fireLit', 'carterArrival', 'carterOrder', 'carterLance', 'carterLanceAim', 'carterLanceResult', 'end'].includes(name))
            ledger[name] = { at: performance.now(), ...JSON.parse(json) };
          return original(name, json);
        };
        window.exileCapture = ledger;
      });
      for (let i = 0; i < 25 && !await page.evaluate(() => !!window.exileCapture.fireLit); i++) {
        await page.keyboard.press('Enter', { delay: 100 });
        await sleep(400);
      }
      // From the southwest both the lowered lance and the shield show in profile.
      await page.keyboard.down('KeyE'); await sleep(225); await page.keyboard.up('KeyE');
      for (let i = 0; i < 12 && !await page.evaluate(() => !!window.exileCapture.carterOrder); i++) {
        await page.keyboard.press('Digit3', { delay: 100 });
        await sleep(350);
      }
    },
    ready: page => page.evaluate(() => {
      const s = window.exileCapture;
      return !!s.carterOrder && !!s.carterLanceAim && !s.carterLanceResult && performance.now() - s.carterLanceAim.at >= 65;
    }),
    async step(page, my) {
      if (!my.rec) return;
      const stage = await page.evaluate(() => window.exileCapture.carterLanceResult ? 'past' : window.exileCapture.carterLanceAim ? 'aim' : '');
      if (stage === 'aim' && !my.guarding) {
        await page.keyboard.down('KeyK'); my.guarding = true;
      }
      if (stage === 'past' && my.guarding && !my.released) {
        await page.keyboard.up('KeyK'); my.released = true;
      }
    },
    probe: page => page.evaluate(() => {
      const s = window.exileCapture;
      return { road: s.carterArrival?.road, order: s.carterOrder?.choice, lance: s.carterLance?.ms,
        aim: !!s.carterLanceAim, result: s.carterLanceResult?.response || null,
        rendered: document.querySelector('#game').getContext('webgl2')?.isContextLost() === false, ended: !!s.end };
    }),
    verify: (a, b, my) => a.rendered && b.rendered && !!a.order && a.lance > 0 && !a.result &&
      b.aim && b.result === 'guard' && my.guarding && !b.ended,
  },
};

// The second round of 2026-11-29 replaced six recipes (recipes.mjs). A replaced one stays runnable as `<slug>:round1`.
{
  const round2 = (await import('./recipes.mjs')).make({ sleep, clamp, stick, zoomOn, PHONE, GAMES });
  for (const [key, entry] of Object.entries(round2)) {
    if (!key.includes(':') && GAMES[key]) GAMES[key + ':round1'] ??= GAMES[key];
    GAMES[key] = entry;
  }
}
// The combat clips of 2026-12-16 replace the two round-two winners.
for (const slug of ['ant-promotion', 'cinderhill']) GAMES[slug + ':round2'] = GAMES[slug];
Object.assign(GAMES, {
  'ant-promotion': {
    view: { width: 480, height: 800 }, scale: 2, touch: false,
    clip: { x: 0, y: 100, width: 480, height: 600 },
    warm: 0, readyWait: 5, fps: 8, seconds: 3.6, zoom: 1.2,
    method: 4, quality: [62, 58, 54, 50, 46],
    async start(page) {
      const url = new URL(page.url());
      for (const [k, v] of Object.entries({ seed: '837', look: '3', cover: '0' })) url.searchParams.set(k, v);
      await page.goto(url.href);
      await page.click('#toPractice');
      await page.click('.practiceOpt[data-name="Dragon"]');
      await page.waitForFunction(() => {
        const a = window.__ant;
        return a?.practice?.name === 'Dragon' && a.mode === 'play' && a.s.t > 0 &&
          (a.save.look === 1 || getComputedStyle(document.querySelector('#gl')).display !== 'none');
      }, null, { timeout: 5000 });
      await page.evaluate(() => {
        const a = window.__ant;
        if (a.save.look === 1) a.look(0); // the game's fallback reports WebGL failure by changing to Cartoon
        document.activeElement.blur();
      });
      await hideCaptureUi(page, '#hud, #pause, #say, #power');
      for (const sel of ['#c', '#gl']) {
        if (this.zoom !== 1 && await page.locator(sel).isVisible()) await zoomOn(page, sel, this.zoom, 240, 400);
      }
    },
    probe(page) {
      return page.evaluate(antScene, { view: this.view, clip: this.clip, magnify: this.zoom });
    },
    async ready(page) { return dragonReady(await this.probe(page)); },
    async step(page, my) {
      if (!my.rec) return;
      const s = await this.probe(page);
      my.opening ??= s.t;
      if (my.cast || !dragonReady(s) || s.t - my.opening < 0.6) return;
      my.cast = s;
      await page.keyboard.press('Space');
    },
    verify(a, b, my) {
      const cast = my.cast;
      return dragonReady(a) && cast && b.form === a.form && b.practice === a.practice &&
        b.playing && b.look === a.look && b.deaths === a.deaths && b.powers === a.powers + 1 &&
        cast.t >= a.t && cast.t - a.t < 2 && b.t - cast.t >= 0.7 && b.big.length >= 2 &&
        !b.staged.includes(cast.target.id) &&
        b.meals.some(m => m.f === cast.target.f && Math.hypot(m.x - cast.target.x, m.y - cast.target.y) < 24);
    },
  },
  // The Hunt is the mission with a live beetle. Garden's other red beetles are piles of food.
  cinderhill: {
    view: { width: 560, height: 840 }, scale: 2,
    clip: { x: 40, y: 120, width: 480, height: 600 }, warm: 0, readyWait: 35,
    seconds: 5.2, fps: 10, quality: [72, 66, 60, 54, 50, 46, 38, 30, 22], method: 5,
    async start(page) {
      const url = new URL(page.url());
      url.searchParams.set('seed', '7');
      url.searchParams.set('mission', 'hunt');
      await page.evaluate(() => {
        for (const [name, value] of Object.entries({ rival: 'steady', guide: 'off', idle: 'quiet', light: 'day', style: 'garden', view: 'tilt', size: '1.5', sound: 'off' }))
          localStorage.setItem('cinderhill:war:' + name, value);
      });
      await page.goto(url.href);
      await page.click('#play');
      await page.waitForFunction(() => window.game?.state().screen === 'play');
      if (!await page.evaluate(() => window.game.state().gl)) throw new Error('Cinderhill needs WebGL for the Garden look');

      // Keep a read-only reference for the fields the public hooks omit (pile kind, beetle and ant trail IDs).
      const cdp = await page.context().newCDPSession(page);
      try {
        const { result } = await cdp.send('Runtime.evaluate', {
          expression: "import(new URL('./war/sim.js', location.href).href).then(m => m.Sim.prototype)", awaitPromise: true,
        });
        const { objects } = await cdp.send('Runtime.queryObjects', { prototypeObjectId: result.objectId });
        const bound = await cdp.send('Runtime.callFunctionOn', {
          objectId: objects.objectId, returnByValue: true,
          functionDeclaration: function () {
            const { t, ants } = window.game.state();
            const sim = this.find(s => s.tick === t && s.n === ants && s.mission?.id === 'hunt');
            if (!sim) return false;
            window.previewColony = () => sim;
            return true;
          }.toString(),
        });
        if (!bound.result?.value) throw new Error('Could not find the live Hunt simulation');
      } finally { await cdp.detach(); }

      const { orders, beast, door } = await page.evaluate(cinderOrders);
      await page.evaluate(orders => {
        for (const order of orders) window.game.order(order);
      }, orders);
      await page.waitForFunction(() => window.game.trails() >= 3, null, { timeout: 4000 });
      await page.evaluate(({ beast, door, width, zoom }) => {
        const g = window.game;
        // The 3D layer holds the hill, trails and ants. Keep only the fight's part of the overlay,
        // which draws the live beetle. This crops out the trail badges, hill label and pointer.
        g.setCamera({ x: (door.x + beast.x) / 2, y: (door.y + beast.y) / 2, z: zoom ?? Math.min(12, (width - 100) / Math.abs(beast.x - door.x)) });
        g.setSpeed(zoom ? 1 : 4);
      }, { beast, door, width: this.clip.width, zoom: this.closeZoom });
      await hideCaptureUi(page, '#toast, #guide, #route, #mini, #top, #versus, #bar, #diet, #nestWrap');
    },
    probe(page) { return page.evaluate(cinderScene, this.clip); },
    async ready(page) {
      const s = await this.probe(page);
      if (!cinderReady(s)) return false;
      await page.evaluate(p => {
        document.querySelector('#c').style.clipPath = `ellipse(${4.4 * p.s}px ${2.7 * p.s}px at ${p.x}px ${p.y}px)`;
      }, s.beast);
      await page.mouse.move(0, 0);
      return true;
    },
    async step(page, my) {
      const s = await this.probe(page);
      if (!my.slow && s.gap < 11) {
        await page.evaluate(() => window.game.setSpeed(1));
        my.slow = true;
      }
      if (!my.rec) return;
      trackCinderMotion(s, my);
    },
    verify(a, b, my) {
      return a.playing && b.playing && a.gl && b.gl && a.framed && b.framed && b.hp > 0 &&
        a.gap < 5 && b.harm > a.harm && my.firstHit - a.tick <= 40 &&
        my.samples >= 10 && my.marching >= my.samples / 2;
    },
  },
});
// Body Defense and The Fox Ate the Moon (recipes2.mjs).
Object.assign(GAMES, await (await import('./recipes2.mjs')).make({ sleep }));
// The story games (recipes-story.mjs).
Object.assign(GAMES, (await import('./recipes-story.mjs')).make({ sleep }));
// The three that moved from Pocket (recipes-promoted.mjs).
Object.assign(GAMES, (await import('./recipes-promoted.mjs')).make({ sleep }));
const roundTwo = await import('./recipes-round-two.mjs');
for (const [key, recipe] of Object.entries(roundTwo.make({ GAMES, stick, routeCapture, hideCaptureUi }))) {
  GAMES[key + ':previous'] = GAMES[key];
  GAMES[key] = { ...recipe, loopWidths: [480, 400, 360] };
}

// The round-two start still clicks the lobby's hidden solo link. Keep its framing and first order on direct entry.
GAMES.haul.start = async page => {
  await page.waitForFunction(() => window.previewHaul?.()?.tick >= 25, null, { timeout: 20000 });
  await page.addStyleTag({ content: '#field { position: fixed !important; inset: 0; width: 100vw !important; height: 100vh !important; z-index: 999; }' });
  await hideCaptureUi(page, '.board-notes, #welcome');
  await page.locator('#allocation').evaluate(el => {
    el.value = '9';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

function size(file) { return statSync(file).size; }

// A PNG's width, from its header.
const pngWidth = file => readFileSync(file).readUInt32BE(16);
// A JPEG's size, from its first frame header.
function jpegSize(b) {
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return { w: 0, h: 0 };
}

function gameURL(key) {
  const game = GAMES[key], slug = key.split(':')[0];
  const url = new URL(game.path ?? (slug === 'haul' ? '/haul/play/' : MAIN.find(([href]) => slugOf(href) === slug)?.[0] ?? `/${slug}/`), SITE);
  url.search = new URLSearchParams({ labRunSource: 'agent', lang: 'en', ...game.query });
  if (slug === 'haul') url.searchParams.set('mode', 'practice');
  return url;
}

export async function openGame(key, context, my) {
  const game = GAMES[key];
  if (game.route) await game.route(context, my);
  const page = await context.newPage();
  await page.goto(gameURL(key).href, { waitUntil: 'load' });
  // Navigation follows host redirects when present. The capture routes match paths on either host.
  if (game.loadWait ?? !['cinderhill', 'ant-promotion'].includes(key)) await sleep(2500);
  // Hide any recording notice from the picture.
  await page.addStyleTag({ content: '.lab-notice, #labNotice, [data-lab-notice] { visibility: hidden !important; }' }).catch(() => {});
  await game.start(page, my);
  if (game.route && my.patch !== 'done') throw new Error('The capture changes did not match the live game files');
  return page;
}

async function capture(slug, out) {
  for (let attempt = 1; ; attempt++) {
    try { return await captureOnce(slug, out); } catch (error) {
      if (!error.retry || attempt >= 3) throw error;
      console.log(`${slug}: ${error.message}; playing again`);
    }
  }
}

async function captureOnce(key, out) {
  const game = GAMES[key], slug = key.split(':')[0];
  const dir = mkdtempSync(join(tmpdir(), `hub-capture-${slug}-`));
  const fps = game.fps || FPS, seconds0 = game.seconds || SECONDS;
  const { chromium } = require('playwright');
  let browser;
  try {
    browser = await chromium.launch({ args: game.args || ['--use-angle=metal', '--ignore-gpu-blocklist'] });
    // A game whose files are changed for the capture runs without its service worker, so every file comes through the route.
    const context = await browser.newContext({ viewport: game.view, deviceScaleFactor: game.scale, hasTouch: game.touch !== false, locale: 'en-US',
      serviceWorkers: game.route ? 'block' : 'allow', bypassCSP: game.bypassCSP });
    const my = {};
    const page = await openGame(key, context, my);
    const tick = async () => { const t0 = Date.now(); await game.step(page, my); await sleep(Math.max(0, 1000 / fps - (Date.now() - t0))); };
    for (let i = 0; i < game.warm * fps; i++) await tick();
    // Some games are only worth showing from a certain moment: play on until it comes (a minute at most, unless the game says).
    if (game.ready) {
      let ok = false;
      for (const from = Date.now(); Date.now() - from < (game.readyWait || 60) * 1000 && !(ok = await game.ready(page).catch(() => false));) await tick();
      if (!ok && process.env.KEEP) await page.screenshot({ path: join(dir, 'not-ready.png') }).catch(() => {});
      if (!ok) throw Object.assign(new Error(`the moment to show did not come (${JSON.stringify(game.probe ? await game.probe(page).catch(e => e.message) : null)})`), { retry: true });
    }
    // Keep the loop's seconds of play. The frames come from the browser's own screencast, so taking them does not slow the
    // player's hand; each is shown for as long as it was really on screen.
    // The still is taken as the loop starts, so a card's picture does not jump when its loop fades in.
    const still0 = join(dir, 'still.png'); await page.screenshot({ path: still0, clip: game.clip });
    // A loop is never drawn larger than the frames the browser gives (one per CSS pixel), in a size both codecs like.
    const loopWidths = new Set((game.loopWidths ?? [LOOP[0]]).map(w => Math.floor(Math.min(w, game.clip.width) / 8) * 8));
    const before = game.probe ? await game.probe(page) : null;
    my.rec = true; my.menu = false;
    const cdp = await context.newCDPSession(page), cast = [];
    cdp.on('Page.screencastFrame', frame => { cast.push({ data: frame.data, at: frame.metadata.timestamp * 1000 }); cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {}); });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 });
    for (const from = Date.now(); Date.now() - from < seconds0 * 1000;) {
      await tick();
      if (game.until && await game.until(page).catch(() => false)) break;
    }
    await cdp.send('Page.stopScreencast').catch(() => {});
    my.rec = false;
    const after = game.probe ? await game.probe(page) : null;
    if (game.verify && !game.verify(before, after, my)) throw Object.assign(new Error(`the loop did not show its moment (${JSON.stringify(before)} -> ${JSON.stringify(after)})`), { retry: true });
    // Frames on a steady clock of `fps` a second: a frame is kept when its time on the clock has come.
    // trim: seconds cut from the end (the time it takes to see that `until` came true).
    if (game.trim && cast.length) { const end = cast.at(-1).at - game.trim * 1000; while (cast.length && cast.at(-1).at > end) cast.pop(); }
    const iv = 1000 / fps; let due = -Infinity;
    // A frame of another size is the browser's copy of the still just taken, not a frame of play.
    const full = f => jpegSize(Buffer.from(f.data, 'base64'));
    const sz = cast.length ? full(cast.at(-1)) : null;
    for (let i = cast.length - 1; i >= 0; i--) { const z = full(cast[i]); if (z.w !== sz.w || z.h !== sz.h) cast.splice(i, 1); }
    const kept = cast.filter(f => { if (f.at < due - iv * 0.3) return false; due = Math.max(Number.isFinite(due) ? due + iv : f.at + iv, f.at + iv * 0.5); return true; });
    if (kept.length < 12) throw new Error(`only ${kept.length} frames; is the game drawing?`);
    const times = kept.map(f => f.at), frames = kept.length, name = (kind, i) => join(dir, `${kind}${String(i).padStart(3, '0')}.${kind === 'f' ? 'jpg' : 'png'}`);
    kept.forEach((f, i) => writeFileSync(name('f', i), Buffer.from(f.data, 'base64')));
    await page.mouse.up().catch(() => {});
    await context.close();
    // Loop: frames at the loop's size, quality lowered until the file fits.
    const loop = join(out, `${slug}-loop.webp`), tmpLoop = join(dir, 'loop.webp');
    let loopQ;
    // How long each frame shows, in ms. Their sum is the loop's length (`ms` in sizes.json); the Trailer reads the same
    // number from the file itself and turns when the loop ends.
    const shows = times.map((t, i) => Math.round(clamp(i + 1 < frames ? times[i + 1] - t : iv, iv * 0.6, 300)));
    for (const width of loopWidths) {
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(dir, 'f%03d.jpg'), '-vf', `crop=iw*${game.clip.width / game.view.width}:ih*${game.clip.height / game.view.height}:iw*${game.clip.x / game.view.width}:ih*${game.clip.y / game.view.height},scale=${width}:${width * 5 / 4}:flags=lanczos`, '-start_number', '0', join(dir, 's%03d.png')]);
      for (const q of game.quality || [62, 54, 46, 38, 30, 22]) {
        const args = ['-loop', '0', '-lossy', '-q', String(q), '-m', String(game.method || 4), '-min_size', '-kmax', '0'];
        for (let i = 0; i < frames; i++) args.push('-d', String(shows[i]), name('s', i));
        execFileSync('img2webp', [...args, '-o', tmpLoop], { stdio: 'ignore' });
        loopQ = q;
        if (size(tmpLoop) <= (game.max || LOOP_MAX)) break;
      }
      if (size(tmpLoop) <= (game.max || LOOP_MAX)) break;
    }
    if (size(tmpLoop) > (game.max || LOOP_MAX)) throw new Error(`loop is ${size(tmpLoop)} bytes at the lowest quality, over ${game.max || LOOP_MAX}`);
    writeFileSync(loop, readFileSync(tmpLoop));
    const still = join(out, `${slug}.webp`), from = still0;
    for (const q of [82, 76, 70, 62, 54, 46]) {
      execFileSync('cwebp', ['-quiet', '-q', String(q), '-m', '6', '-resize', String(POSTER[0]), String(POSTER[1]), from, '-o', still]);
      if (size(still) <= POSTER_MAX) break;
    }
    // A small copy for the small pictures (the List look, the Stage strip, phone tiles).
    execFileSync('cwebp', ['-quiet', '-q', '72', '-m', '6', '-resize', '200', '250', from, '-o', join(out, `${slug}-s.webp`)]);
    execFileSync('cwebp', ['-quiet', '-q', '76', '-m', '6', '-resize', '320', '400', from, '-o', join(out, `${slug}-m.webp`)]);
    // The large still, for the card shown largest: only from a screenshot at least that wide (never scaled up).
    let large;
    if (game.large && pngWidth(from) >= LARGE[0]) {
      const file = join(out, `${slug}-l.webp`);
      for (const q of [80, 74, 68, 60, 52]) {
        execFileSync('cwebp', ['-quiet', '-q', String(q), '-m', '6', '-resize', String(LARGE[0]), String(LARGE[1]), from, '-o', file]);
        if (size(file) <= LARGE_MAX) break;
      }
      large = size(file);
    } else if (game.large) throw new Error(`${slug}: no large still, the screenshot is ${pngWidth(from)} px wide`);
    // SHEET=1: a contact sheet for judging (six frames evenly through the loop, then the last and first frames side by
    // side, which is the seam) in the candidate's folder.
    if (process.env.SHEET) {
      const pick = [0, 1, 2, 3, 4, 5].map(i => name('s', Math.round(i * (frames - 1) / 5)));
      execFileSync('montage', [...pick, '-tile', '6x1', '-geometry', '240x300+4+4', '-background', '#222', join(dir, 'row1.png')]);
      execFileSync('montage', [name('s', frames - 1), name('s', 0), '-tile', '2x1', '-geometry', '240x300+4+4', '-background', '#222', join(dir, 'row2.png')]);
      execFileSync('magick', [join(dir, 'row1.png'), join(dir, 'row2.png'), '-background', '#222', '-append', join(out, 'sheet.png')]);
    }
    const seconds = ((times.at(-1) - times[0]) / 1000 + 1 / fps).toFixed(1);
    console.log(`${slug}: still ${size(still)} bytes, loop ${size(loop)} bytes (q ${loopQ}), ${frames} frames over ${seconds} s at ${fps} a second${large ? `, large ${large} bytes` : ''}${process.env.KEEP ? `, frames in ${dir}` : ''}`);
    if (before) console.log(`${slug}: as the loop started ${JSON.stringify(before)}, as it ended ${JSON.stringify(after)}`);
    return { slug, still: size(still), loop: size(loop), seconds: Number(seconds), ms: shows.reduce((a, b) => a + b, 0), fps, ...(large ? { large } : {}) };
  } finally {
    await browser?.close();
    if (!process.env.KEEP) rmSync(dir, { recursive: true, force: true });
  }
}

// LOCK=dir: one capture at a time across processes (a loaded machine drops screencast frames).
export async function locked(fn, lock, waitMs = 120000) {
  const deadline = performance.now() + waitMs;
  for (;;) {
    try { mkdirSync(lock); break; } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (statSync(lock, { throwIfNoEntry: false })?.isDirectory() === false) throw error;
      const left = deadline - performance.now();
      if (left <= 0) throw new Error(`Timed out waiting for capture lock ${lock}`);
      await sleep(Math.min(2000, left));
    }
  }
  try { return await fn(); } finally { rmdirSync(lock); }
}

async function checkCombatPreviews() {
  const { default: assert } = await import('node:assert/strict');
  const valley = await import('../exile/frontier/simulation.js');
  for (const key of ['exile:convoy', 'exile:convoy-alt', 'exile:round1']) {
    assert.equal(gameURL(key).pathname, '/exile/convoy.html');
    assert.equal(gameURL(key).searchParams.get('labRunSource'), 'agent');
  }
  for (const key of ['exile', 'exile:alt']) {
    assert.equal(gameURL(key).pathname, '/exile/');
    assert.equal(gameURL(key).searchParams.get('debug'), '1');
    const w = valley.createWorld({ seed: 87201, difficulty: 'hearth' }), p = valley.addPlayer(w, 'p1');
    const ride = (yaw, ticks) => {
      for (let i = 0; i < ticks; i++) valley.tick(w, { p1: { x: Math.sin(yaw), z: -Math.cos(yaw), yaw } });
    };
    const read = () => ({ t: w.tick, x: p.x, z: p.z, speed: p.speed, riding: p.mounted, visible: true, yaw: p.yaw });
    assert.ok(valley.command(w, p.id, { kind: 'mount' }).ok);
    const across = GAMES[key].bank;
    if (across) ride(1.13 + Math.PI / 2, 30);
    else { ride(1.24, 21); ride(.57, 9); }
    const before = read(), { verify } = GAMES[key];
    if (across) ride(1.13 + Math.PI / 2, 58);
    else { ride(.57, 39); valley.tick(w, {}); }
    const after = read(), my = { samples: 27, stopped: !across };
    if (!across) after.yaw += .75; // The camera turns while the rider is stopped.
    assert.ok(verify(before, after, my), key + ' needs a clear route from the camp');
    assert.ok(!verify(before, { ...before, t: after.t }, my), 'A stationary rider passed');
    assert.ok(!verify(before, after, { ...my, lost: true }), 'A lost view passed');
    assert.ok(!verify(before, { ...after, riding: false }, my), 'A dismount passed');
    if (!across) assert.ok(!verify(before, { ...after, yaw: before.yaw }, my), 'The ferry turn is missing');
  }
  const rules = await import('../cinderhill/war/sim.js');
  const { Host } = await import('../cinderhill/war/host.js');
  const h = new Host({ seed: 7, mission: 'hunt', ai: { 1: 1 }, antsBy: [30, 30], traits: [[], []], tiers: true });
  const cinder = GAMES['cinderhill:previous'], { sim } = h, { orders, beast, door } = await cinderOrders(sim, rules);
  for (const o of orders) h.order({ ...o, team: 0 });
  // The tilted camera's projection, without the renderer.
  const { width, height } = cinder.view, f = height * 1.7, d = f / ((cinder.clip.width - 100) / Math.abs(beast.x - door.x));
  const sin = Math.sin(0.72), cos = Math.cos(0.72);
  const game = {
    state: () => ({ screen: 'play', gl: true, t: sim.tick, harm: sim.g(0, rules.CG.HARM) }),
    door: () => door,
    toScreen(x, y, z = 0) {
      const dy = y - (beast.y + door.y) / 2, dx = x - (beast.x + door.x) / 2;
      const scale = f / (d - dy * sin - z * cos);
      return { x: width / 2 + dx * scale, y: height / 2 + (dy * cos - z * sin) * scale, s: scale };
    },
  };
  const scene = () => cinderScene(cinder.clip, sim, game);
  while (sim.tick < 700 && !cinderReady(scene())) h.tick();
  const first = scene(), motion = {};
  assert.ok(cinderReady(first), 'Hunt never brought visible trails and a soldier to the beetle');
  for (let i = 0; i < cinder.seconds * cinder.fps; i++) {
    trackCinderMotion(scene(), motion);
    h.run(rules.TICK_HZ / cinder.fps);
  }
  const last = scene();
  assert.ok(cinder.verify(first, last, motion), `Hunt failed the marching and combat checks (${first.tick}–${last.tick}, harm ${first.harm}–${last.harm}, first hit ${motion.firstHit}, marching ${motion.marching}/${motion.samples})`);
  assert.ok(!cinder.verify(first, { ...last, harm: first.harm }, motion), 'Hunt accepted a loop without combat');
  assert.ok(!cinder.verify(first, last, { ...motion, marching: 0 }), 'Hunt accepted stationary ants');

  const ant = await import('../ant-promotion/sim.js');
  const { practiceStack, practiceStage, practiceTick } = await import('../ant-promotion/practice.js');
  const dragon = ant.FORMS.find(f => f.name === 'Dragon'), recipe = GAMES['ant-promotion:previous'];
  for (const look of [0, 3]) {
    for (const power of [true, false]) {
      const s = ant.create(837, practiceStack(dragon), 0, ant.SPAWN_WEIGHTS, false, null, [], { cover: false });
      practiceStage(s, dragon);
      const view = { ...ant, s, save: { look }, practice: dragon, mode: 'play' };
      const read = () => antScene({ view: recipe.view, clip: recipe.clip, magnify: recipe.zoom }, view);
      const run = n => { for (let i = 0; i < n; i++) { ant.step(s, {}); practiceTick(s); } };
      run(24); // Lead in at the same opening as the capture.
      const before = read();
      assert.ok(dragonReady(before), 'Practice did not open with a target and two other big animals');
      run(41);
      const cast = read();
      assert.ok(dragonReady(cast), 'The target left the shot before Fire breath');
      ant.step(s, { power });
      run(175);
      assert.equal(!!recipe.verify(before, read(), { cast }), power, 'The preview must show a successful Fire breath');
      assert.ok(!recipe.verify({ ...before, big: [] }, read(), { cast }), 'The preview must show nearby big animals');
    }
  }
  const { createHandler } = await import('../../src/worker.mjs');
  const handler = createHandler([], undefined, null, { handoffFrom: null, redirectFrom: null });
  const env = { ASSETS: { fetch: async () => new Response('asset') } };
  const suffix = '/crumbwar/?labRunSource=agent&lang=en';
  const response = await handler.fetch(new Request(`${DEFAULT_SITE}${suffix}`, { headers: { Accept: 'text/html' } }), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'asset');
  const crumb = {}, client = readFileSync(new URL('../../workers/crumbwar/public/crumbwar/client.js', import.meta.url), 'utf8');
  await GAMES.crumbwar.route({
    async route(pattern, handler) {
      assert.match(`${DEFAULT_SITE}/crumbwar/client.js`, pattern);
      await handler({ fetch: async () => new Response(client), fulfill: async ({ body }) => assert.match(body, /capture: names hidden/) });
    },
  }, crumb);
  assert.equal(crumb.patch, 'done');
  await roundTwo.check(GAMES, { cinderOrders, cinderScene, trackCinderMotion });
  console.log('Preview recipe checks passed. The verifiers rejected their dull cases.');
}

if (import.meta.main) {
  if (process.argv[2] === '--check') await checkCombatPreviews();
  else await main();
}

async function main() {
  // VARIANTS=file.mjs: more entries, keyed `slug:name` (its default export is an object like GAMES). Helpers the entries
  // may use are passed to the module's `make` export when it has one.
  if (process.env.VARIANTS) {
    const mod = await import(pathToFileURL(resolve(process.env.VARIANTS)).href);
    Object.assign(GAMES, typeof mod.make === 'function' ? mod.make({ sleep, clamp, stick, zoomOn, PHONE, GAMES }) : mod.default);
  }
  const asked = process.argv.slice(2), slugs = asked.length ? asked : Object.keys(GAMES).filter(k => !k.includes(':'));
  mkdirSync(OUT, { recursive: true });
  await locked(() => captureSet(slugs, OUT, capture), process.env.LOCK || join(OUT, '.capture-lock'));
}

function readSizes(out) {
  const sizes = new Map();
  let rows;
  try { rows = JSON.parse(readFileSync(join(out, 'sizes.json'), 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT') return sizes;
    throw new Error(`Cannot read sizes.json: ${error.message}`);
  }
  if (!Array.isArray(rows)) throw new Error('Expected an array in sizes.json');
  for (const row of rows) {
    if (typeof row?.slug !== 'string' || !row.slug.trim() || sizes.has(row.slug) ||
        ![row.still, row.loop, row.seconds, row.ms, row.fps, ...('large' in row ? [row.large] : [])].every(n => Number.isFinite(n) && n > 0))
      throw new Error('Invalid or duplicate entry in sizes.json');
    sizes.set(row.slug, row);
  }
  return sizes;
}

// Every replacement is a same-filesystem rename. Keep the old files linked until the last rename (sizes.json).
function publish(stage, out, files) {
  const undo = [];
  try {
    for (const name of files) {
      const dest = join(out, name), backup = join(stage, '.old-' + undo.length);
      mkdirSync(dirname(dest), { recursive: true });
      const existed = existsSync(dest);
      if (existed) linkSync(dest, backup);
      renameSync(join(stage, name), dest);
      undo.push(() => existed ? renameSync(backup, dest) : rmSync(dest));
    }
  } catch (error) {
    for (const restore of undo.reverse()) restore();
    throw error;
  }
}

export async function captureSet(keys, out, take) {
  if (!keys.length) return;
  for (const key of keys) if (!Object.hasOwn(GAMES, key)) throw new Error(`no such game: ${key}`);
  const sizes = keys.some(key => !key.includes(':')) ? readSizes(out) : null;
  const stage = mkdtempSync(join(out, '.capture-')), files = new Set();
  try {
    for (const key of new Set(keys)) {
      const candidate = key.includes(':'), folder = candidate ? key.replace(':', '-') : '';
      const dir = join(stage, folder), slug = key.split(':')[0];
      mkdirSync(dir, { recursive: true });
      const entry = await take(key, dir);
      for (const suffix of ['-loop', '', '-m', '-s', ...(GAMES[key].large ? ['-l'] : [])]) {
        const file = join(folder, slug + suffix + '.webp');
        if (!size(join(stage, file))) throw new Error(`Empty preview: ${file}`);
        files.add(file);
      }
      if (existsSync(join(dir, 'sheet.png'))) files.add(join(folder, 'sheet.png'));
      if (!candidate) sizes.set(slug, entry);
    }
    if (sizes) {
      writeFileSync(join(stage, 'sizes.json'), JSON.stringify([...sizes.values()], null, 1) + '\n');
      files.add('sizes.json');
    }
    publish(stage, out, files);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}
