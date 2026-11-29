// Captures the previews the all-games page shows: for each main game, a still (previews/<slug>.webp, 640x800) and a
// short loop of real play (previews/<slug>-loop.webp, 480x600, animated WebP). It opens the live game in Chromium,
// starts a run, plays it with real pointer (and, for Exile, keyboard) input chosen from the game's own state, and takes
// screenshots while it plays. Every address carries ?labRunSource=agent, so the lab files the play as an agent run.
//
//   PLAYWRIGHT=~/code/human-framework/node_modules node experiments/all/capture.mjs            every game
//   PLAYWRIGHT=... node experiments/all/capture.mjs lantern kitchen                            only these
//   KEEP=1 ...                                                                                  keep the raw frames (path is printed)
//   SITE=http://localhost:8788 ...                                                             another host
//
// Needs ffmpeg, img2webp and cwebp on the PATH (Homebrew: ffmpeg, webp). Look at every file it writes before you
// commit it: a run can die early, a dialog can cover the shot, and a WebGL game can come back black.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(process.env.PLAYWRIGHT ? process.env.PLAYWRIGHT + '/' : import.meta.url);
const { chromium } = require('playwright');
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, 'previews');
const SITE = process.env.SITE || 'https://play.adamwhite.work';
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
  // Lantern leads the page and is shown largest, so it is played on a wider phone: its loop is a true 480x600.
  lantern: {
    view: { width: 480, height: 1040 }, scale: 2, clip: { x: 0, y: 370, width: 480, height: 600 }, warm: 9, fps: 20, seconds: 4, large: true,
    // Below about q 60 the light's flash after an ember leaves square ghosts in the water and steps in the dark banks;
    // the slower encoder (m 6) keeps 80 frames at q 62 under 400 kB on the runs tried.
    method: 6, quality: [62, 58, 54, 50, 46, 42],
    probe: page => page.evaluate(() => ({ hearts: window.lanternSim().hearts, over: window.lanternSim().over || null, x: window.lanternSim().x })),
    // The boat still has every heart, the run goes on, and the boat crossed the river's middle at least twice.
    verify: (a, b, my) => b.hearts >= a.hearts && !b.over && (my.crossings || 0) >= 2,
    async start(page) {
      await page.click('#play'); await sleep(800);
      if (await page.isVisible('#tutorNo')) await page.click('#tutorNo');
      await sleep(400);
      if (await page.isVisible('#tutSkip')) await page.click('#tutSkip');
    },
    // Slide steering: the boat moves as far as the finger does. The boat weaves from bank to bank so the steering shows:
    // it crosses to the other side about every 1.1 s (22 steps), goes for an ember ahead on the side it is heading to,
    // and keeps to that side but nearer the middle when a rock lies on its line.
    async step(page, my) {
      my.n = (my.n || 0) + 1;
      if (my.n % 22 === 0) my.side = -(my.side || 1);
      const r = await page.evaluate(side => {
        const s = window.lanternSim(), c = window.lanternCentre(), h = 0.24; // about half the river's width early in a night
        const X = k => k.x ?? k.x0, Y = k => k.y0 ?? k.y;
        let goal = c + side * 0.85 * h;
        const ember = (s.embers || []).filter(k => !k.got && Y(k) - s.y > 0.15 && Y(k) - s.y < 1.2 && (X(k) - c) * side > 0.03 && Math.abs(X(k) - c) < h)[0];
        if (ember) goal = X(ember);
        const blocks = g => (s.rocks || []).some(k => k.on !== false && Y(k) - s.y > -0.05 && Y(k) - s.y < 1.3 && Math.abs(X(k) - g) < (k.rad || 0.03) + 0.07);
        if (blocks(goal)) goal = [c + side * 0.5 * h, c + side * 0.2 * h, c - side * 0.3 * h, c - side * 0.85 * h].find(g => !blocks(g)) ?? c;
        return { want: goal - s.x, off: s.x - c };
      }, my.side || 1).catch(() => null);
      const want = r ? r.want : 0;
      // Count the crossings during the loop: from one side of the river's middle to the other (0.05 either way).
      if (my.rec && r && Math.abs(r.off) > 0.05) { const at = Math.sign(r.off); if (my.at && at !== my.at) my.crossings = (my.crossings || 0) + 1; my.at = at; }
      if (!my.down) { my.x = 240; await page.mouse.move(my.x, 640); await page.mouse.down(); my.down = true; }
      // The finger moves at up to 320 CSS pixels a second (the step runs 20 times a second).
      my.x = clamp(my.x + clamp(want * 480, -16, 16), 30, 450);
      await page.mouse.move(my.x, 640, { steps: 1 });
      if (my.x <= 31 || my.x >= 449) { await page.mouse.up(); my.down = false; }
    },
  },
  'ant-promotion': {
    view: PHONE, scale: 2, clip: { x: 0, y: 178, width: 390, height: 487.5 }, warm: 3,
    // The player's animal is in the middle of the screen; the picture is enlarged around it.
    async start(page) { await page.click('#continue'); await sleep(600); await zoomOn(page, '#c', 1.6, 195, 422); },
    // The loop starts when an animal the player can eat is close (inside the picture, one to two seconds away) and no
    // stronger one is near, so the eat falls inside the loop. The player's own count of eaten animals (s.eaten) proves it.
    ready: page => page.evaluate(() => {
      const a = window.__ant, s = a.s; if (!s || a.mode !== 'play' || s.choosing || s.dead) return false;
      // Still the first animal (no promotion beam or new-power lines) and no line of the game's text on the screen.
      if (s.player.stack.length > 1 || document.getElementById('say')?.classList.contains('on')) return false;
      if (s.player.xp + 3 >= 8 + a.level(s)) return false; // one more eat would not fill the bar (sim.js needFor), so no promotion card
      const p = s.player, mine = a.me(s).power;
      if (s.mobs.some(m => a.powerOf(m) > mine && Math.hypot(m.x - p.x, m.y - p.y) < 260)) return false;
      // Catchable, by the game's rule: weaker, and either not alert or not faster.
      const F = a.me(s);
      return s.mobs.some(m => { const d = Math.hypot(m.x - p.x, m.y - p.y); return a.powerOf(m) < mine && (!m.alert || a.FORMS[m.f].speed <= F.speed) && d > 60 && d < 130; });
    }),
    probe: page => page.evaluate(() => { const s = window.__ant.s; return { eaten: s.eaten, deaths: s.deaths, mode: window.__ant.mode, choosing: !!s.choosing }; }),
    // At least one animal eaten, no death and no promotion card during the loop.
    verify: (a, b, my) => b.eaten > a.eaten && b.deaths === a.deaths && b.mode === 'play' && !b.choosing && !my.menu,
    // Chase the nearest animal we can catch (weaker, and not both alert and faster); run from a stronger one that is close.
    // During the loop, after one eat, keep clear of every animal, so a second and third eat do not bring the promotion card.
    async step(page, my) {
      my.stick ??= stick({ x: 300, y: 730 });
      const r = await page.evaluate(rec => {
        const a = window.__ant, s = a.s; if (!s || a.mode !== 'play') return null;
        const p = s.player, mine = a.me(s).power; let best = null, bd = 1e9, fx = 0, fy = 0;
        const done = rec.e0 != null && s.eaten > rec.e0;
        for (const m of s.mobs) {
          const d = Math.hypot(m.x - p.x, m.y - p.y), pw = a.powerOf(m);
          if (pw < mine && (!m.alert || a.FORMS[m.f].speed <= a.me(s).speed) && d < bd) { bd = d; best = m; }
          if ((pw > mine || done) && d < (done ? 120 : 150)) { fx += (p.x - m.x) / d; fy += (p.y - m.y) / d; }
        }
        const dir = fx || fy ? [fx, fy] : done ? [Math.cos(s.t / 2), Math.sin(s.t / 2)] : best ? [best.x - p.x, best.y - p.y] : [1, 0];
        return { dir, eaten: s.eaten };
      }, { e0: my.rec ? my.e0 ?? null : null }).catch(() => null);
      if (my.rec && r) my.e0 ??= r.eaten;
      const dir = r?.dir;
      if (dir) await my.stick.push(page, dir[0], dir[1]);
      // A promotion: take the first animal offered, then carry on.
      for (const id of ['#opts .opt', '#goOn']) if (await page.locator(id).first().isVisible().catch(() => false)) { my.menu = true; await page.mouse.up(); my.stick.down = false; await page.locator(id).first().click().catch(() => {}); }
    },
  },
  kitchen: {
    view: PHONE, scale: 2, clip: { x: 0, y: 200, width: 390, height: 487.5 }, warm: 2.5, seconds: 7, readyWait: 100,
    // The picture runs from under the title cards to above the order ticket: the tray, the board, the register and the
    // guest's face with the bubble and stars over it are all inside it.
    // One guest from the last catch to the guest served: the last thing the order needs lands on the tray, the food goes
    // to the board and is chopped, the dish goes to the guest, who is happy. The first day's first two guests come with
    // the coach's lines and a pointing finger, so the loop is the third guest's (the coach is silent from then on). It
    // starts when the last missing thing is under a second above the tray and stops as the register is to be rung (that
    // step shows a pointing finger on the first two days).
    ready: page => page.evaluate(() => {
      const s = window.kitchenState(); if (!s || s.phase !== 'catch' || s.guest < 2 || s.hint || !s.need) return false;
      const sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
      if (sum(s.got) !== sum(s.need) - 1) return false;
      const id = Object.keys(s.need).find(k => (s.got[k] || 0) < s.need[k]);
      return s.items.some(it => it.id === id && it.y < 0.085 + 0.4 && it.y > 0.085 + 0.15);
    }),
    until: page => page.evaluate(() => window.kitchenState()?.phase === 'ring'), trim: 0.35,
    probe: page => page.evaluate(() => { const s = window.kitchenState(); return { phase: s.phase, guest: s.guest, served: s.served, coach: getComputedStyle(document.getElementById('coach')).display !== 'none' }; }),
    // The loop starts in the catch and ends with the guest served, with no coach line; the step saw the dish go out.
    verify: (a, b, my) => a.phase === 'catch' && my.phases?.includes('chop') && my.phases?.includes('serve') && !my.coach,
    async start(page) { await page.click('#play'); },
    // Close what the game says, then hold the tray under the lowest falling thing the recipe still needs, and keep it out
    // from under a thing the order does not want that would land first. If one lands anyway, "Catch again" (free) starts
    // the order over.
    async step(page, my) {
      const st = await page.evaluate(() => {
        const s = window.kitchenState(); if (!s) return null;
        const coach = getComputedStyle(document.getElementById('coach')).display !== 'none';
        const ok = [...document.querySelectorAll('button')].find(b => b.offsetParent && /^(OK|Got it|Next|Catch again)$/i.test(b.textContent.trim()));
        if (ok) { const r = ok.getBoundingClientRect(); return { coach, tap: [r.x + r.width / 2, r.y + r.height / 2] }; }
        const needed = it => s.need && (s.need[it.id] || 0) > ((s.got || {})[it.id] || 0);
        const low = (a, b) => a.y - b.y, above = it => it.y > -0.05;
        const want = s.items.filter(it => needed(it) && above(it)).sort(low)[0];
        const bad = s.items.filter(it => !needed(it) && above(it) && it.y < 0.5 && (!want || it.y < want.y)).sort(low)[0];
        const px = it => window.kitchenScreen(it.x, 1, 0).x;
        if (!want && !bad) return { phase: s.phase, coach };
        return { phase: s.phase, coach, x: want ? px(want) : null, avoid: bad ? px(bad) : null };
      }).catch(() => null);
      if (!st) return;
      if (my.rec) { (my.phases ??= []).push(st.phase); my.coach ||= st.coach || !!st.tap; }
      // Ring the register (after the loop ends) so the day goes on.
      if (st.phase === 'ring' || st.phase === 'close') {
        if (my.down) { await page.mouse.up(); my.down = false; }
        my.n = (my.n || 0) + 1; if (my.n % 5 === 0) await page.mouse.click(195, 500);
        return;
      }
      // The chopping board: aim the knife at the next piece and strike, about twice a second.
      if (st.phase === 'chop') {
        if (my.down) { await page.mouse.up(); my.down = false; }
        my.n = (my.n || 0) + 1;
        if (my.n % 5 === 0 && await page.evaluate(() => window.kitchenAim())) await page.dispatchEvent('#chopBtn', 'pointerdown');
        return;
      }
      if (st.tap) { if (my.down) { await page.mouse.up(); my.down = false; } await page.mouse.click(st.tap[0], st.tap[1]); return; }
      if (st.x == null && st.avoid == null) return;
      if (!my.down) { await page.mouse.move(195, 700); await page.mouse.down(); my.down = true; my.x = 195; }
      let goal = st.x ?? my.x;
      if (st.avoid != null && Math.abs(st.avoid - goal) < 70) {
        const side = (st.x ?? my.x) >= st.avoid ? 1 : -1, g = st.avoid + side * 90;
        goal = g > 20 && g < 370 ? g : st.avoid - side * 90;
      }
      my.x += clamp(goal - my.x, -40, 40);
      await page.mouse.move(clamp(my.x, 20, 370), 700, { steps: 2 });
    },
  },
  cinderhill: {
    view: PHONE, scale: 2, clip: { x: 0, y: 236, width: 390, height: 487.5 }, warm: 30,
    async start(page) {
      await page.click('#play'); await sleep(1500);
      if (await page.isVisible('#guideSkip')) await page.click('#guideSkip');
      await sleep(500);
      // Forage: drag from the hill to each pile of food on the screen, as the first mission asks.
      const spots = await page.evaluate(() => {
        const g = window.game, d = g.door(0), a = g.toScreen(d.x, d.y, 0);
        const piles = g.piles().map(p => ({ ...g.toScreen(p.x, p.y, 0), far: Math.hypot(p.x - d.x, p.y - d.y) }))
          .filter(p => p.x > 20 && p.x < innerWidth - 20 && p.y > 140 && p.y < innerHeight - 140).sort((p, q) => p.far - q.far);
        return { a, piles: piles.slice(0, 2) };
      });
      for (const pile of spots.piles) {
        await page.click('button:has-text("Forage")');
        await page.mouse.move(spots.a.x, spots.a.y); await page.mouse.down();
        await page.mouse.move(pile.x, pile.y, { steps: 14 }); await page.mouse.up(); await sleep(600);
      }
      // The camera's own zoom stops short of a close view, so the whole page is enlarged around the hill.
      const at = spots.a; await zoomOn(page, 'body', 1.7, at.x, at.y);
      this.clip = { x: 0, y: clamp(at.y - 244, 120, 844 - 487.5 - 90), width: 390, height: 487.5 };
    },
    async step() {},
  },
  haul: {
    view: PHONE, scale: 2, clip: { x: 30, y: 203, width: 328, height: 410 }, warm: 7,
    // The board is enlarged around the cracker so its border is outside the picture.
    async start(page) { await page.click('text=Practice'); await page.waitForSelector('#allocation:not([disabled])', { timeout: 20000 }); await zoomOn(page, 'canvas', 1.65, 195, 276);
      // The practice coach's caption sits over the bottom of the board; the picture is of the tug, so it is hidden.
      await page.evaluate(() => { for (const e of document.querySelectorAll('body *')) if (!e.children.length && /^Coach\b/.test(e.textContent.trim())) e.style.visibility = 'hidden'; }); },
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
    view: PHONE, scale: 2, clip: { x: 39, y: 226, width: 312, height: 390 }, warm: 30, touch: false, readyWait: 90,
    // Capture only: the game writes the names of the two nearest ants over the field ("Nurse · bot"). The client file is
    // fetched from the live site and only the line that draws those names is taken out before the page runs it. Nothing
    // else in the game's picture changes. If the line is not found the capture stops rather than show the names.
    async route(context, my) {
      const target = 'g.fillText(l.text, l.x, l.y);';
      await context.route(/\/crumbwar\/client\.js(\?|$)/, async route => {
        const res = await route.fetch(), body = await res.text();
        if (body.split(target).length !== 2) { my.patch = 'missing'; await route.fulfill({ response: res, body }); return; }
        my.patch = 'done'; await route.fulfill({ response: res, body: body.replace(target, '/* capture: names hidden */') });
      });
    },
    // Two colonies in the picture: an ant of another colony as well as the player's colour, three ants at least.
    // The picture is about 300 x 380 of the game's units around the player's ant.
    ready: page => page.evaluate(() => {
      const c = window.crumbwar, s = c.state; if (!s.playing || s.x == null || !s.alive) return false;
      const near = c.view.ants.filter(a => Math.abs(a.x - s.x) < 140 && Math.abs(a.y - s.y) < 170);
      return near.length >= 3 && near.some(a => a.colony !== s.me.colony);
    }),
    probe: page => page.evaluate(() => {
      const c = window.crumbwar, s = c.state, near = c.view.ants.filter(a => Math.abs(a.x - s.x) < 150 && Math.abs(a.y - s.y) < 190);
      return { colonies: [...new Set([s.me.colony, ...near.map(a => a.colony)])], ants: near.length };
    }),
    verify: (a, b) => a.colonies.length >= 2 && b.colonies.length >= 2,
    // The game's camera is fixed for a screen size, so the picture is enlarged around the player's ant (the canvas has two
    // pixels per CSS pixel, so it stays sharp).
    async start(page) { await page.click('#play'); await sleep(1500); await zoomOn(page, 'canvas', 1.3, 195, 422); },
    // With a mouse the ant walks toward the pointer. Walk to the food patch in the middle of the field, where the colonies
    // meet, and stay there: take the nearest crumb within reach of the middle, and with a crumb in the jaws (or none
    // left) walk slowly round the middle among the other ants. Once in the middle, the nearest ant of another colony
    // is followed whenever it is a little away, so that colour stays in the picture.
    async step(page, my) {
      my.n = (my.n || 0) + 1;
      const dir = await page.evaluate(n => {
        const c = window.crumbwar, s = c.state; if (!s.playing || s.x == null) return null;
        const M = 1600, toMid = Math.hypot(M - s.x, M - s.y);
        if (toMid > 260) return [M - s.x, M - s.y];
        const other = c.view.ants.filter(a => a.colony !== s.me.colony).map(a => ({ a, d: Math.hypot(a.x - s.x, a.y - s.y) })).sort((p, q) => p.d - q.d)[0];
        if (other && other.d > 60 && other.d < 450 && Math.hypot(other.a.x - M, other.a.y - M) < 380) return [other.a.x - s.x, other.a.y - s.y];
        if (!s.carry) {
          let best = null, bd = 1e9;
          for (const f of c.view.food) { const d = Math.hypot(f.x - s.x, f.y - s.y); if (d < bd && Math.hypot(f.x - M, f.y - M) < 260) { bd = d; best = f; } }
          if (best) return [best.x - s.x, best.y - s.y];
        }
        const a = n / 25, gx = M + Math.cos(a) * 90, gy = M + Math.sin(a) * 90;
        return [gx - s.x, gy - s.y];
      }, my.n).catch(() => null);
      if (!dir) return;
      const n = Math.hypot(dir[0], dir[1]) || 1;
      await page.mouse.move(195 + dir[0] / n * 120, 422 + dir[1] / n * 120, { steps: 2 });
    },
  },
  // Unity WebGL, made for a keyboard and mouse. Run to the trees and strike. The preview is the middle of a wide screen.
  exile: {
    view: { width: 1280, height: 1000 }, scale: 2, clip: { x: 400, y: 300, width: 480, height: 600 }, warm: 5, touch: false,
    args: ['--use-angle=metal', '--ignore-gpu-blocklist'],
    async start(page) {
      await page.waitForFunction(() => document.querySelector('canvas') && document.querySelector('canvas').width > 300, null, { timeout: 90000 });
      await sleep(9000); await page.mouse.click(150, 250); await page.keyboard.press('Enter'); await sleep(1500);
    },
    async step(page, my) {
      my.n = (my.n || 0) + 1;
      if (my.n === 1) await page.keyboard.down('KeyW');
      if (my.n % 30 === 0) { await page.keyboard.down('KeyD'); await sleep(250); await page.keyboard.up('KeyD'); }
      if (my.n % 4 === 0) await page.mouse.click(640, 500);
    },
  },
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

async function capture(slug) {
  for (let attempt = 1; ; attempt++) {
    try { return await captureOnce(slug); } catch (error) {
      if (!error.retry || attempt >= 3) throw error;
      console.log(`${slug}: ${error.message}; playing again`);
    }
  }
}

async function captureOnce(slug) {
  const game = GAMES[slug], dir = mkdtempSync(join(tmpdir(), `hub-capture-${slug}-`));
  const fps = game.fps || FPS, seconds0 = game.seconds || SECONDS;
  const browser = await chromium.launch({ args: game.args || ['--use-angle=metal', '--ignore-gpu-blocklist'] });
  try {
    // A game whose files are changed for the capture runs without its service worker, so every file comes through the route.
    const context = await browser.newContext({ viewport: game.view, deviceScaleFactor: game.scale, hasTouch: game.touch !== false, locale: 'en-US', serviceWorkers: game.route ? 'block' : 'allow' });
    const my = {};
    if (game.route) await game.route(context, my);
    const page = await context.newPage();
    await page.goto(`${SITE}/${slug}/?labRunSource=agent&lang=en`, { waitUntil: 'load' });
    await sleep(2500);
    if (game.route && my.patch !== 'done') throw new Error(`the capture change to the page was not made (${my.patch || 'file not loaded'})`);
    // The recording notice is true (this play is recorded as an agent run); it is hidden only so it is not in the picture.
    await page.addStyleTag({ content: '.lab-notice, #labNotice, [data-lab-notice] { visibility: hidden !important; }' }).catch(() => {});
    await game.start(page);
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
    const loopW = Math.floor(Math.min(LOOP[0], game.clip.width) / 8) * 8;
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
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(dir, 'f%03d.jpg'), '-vf', `crop=iw*${game.clip.width / game.view.width}:ih*${game.clip.height / game.view.height}:iw*${game.clip.x / game.view.width}:ih*${game.clip.y / game.view.height},scale=${loopW}:${loopW * 5 / 4}:flags=lanczos`, '-start_number', '0', join(dir, 's%03d.png')]);
    const loop = join(OUT, `${slug}-loop.webp`), tmpLoop = join(dir, 'loop.webp');
    let loopQ;
    // How long each frame shows, in ms. Their sum is the loop's length (`ms` in sizes.json); the Trailer reads the same
    // number from the file itself and turns when the loop ends.
    const shows = times.map((t, i) => Math.round(clamp(i + 1 < frames ? times[i + 1] - t : iv, iv * 0.6, 300)));
    for (const q of game.quality || [62, 54, 46, 38, 30, 22]) {
      const args = ['-loop', '0', '-lossy', '-q', String(q), '-m', String(game.method || 4), '-min_size', '-kmax', '0'];
      for (let i = 0; i < frames; i++) args.push('-d', String(shows[i]), name('s', i));
      execFileSync('img2webp', [...args, '-o', tmpLoop], { stdio: 'ignore' });
      loopQ = q;
      if (size(tmpLoop) <= LOOP_MAX) break;
    }
    if (size(tmpLoop) > LOOP_MAX) throw new Error(`loop is ${size(tmpLoop)} bytes at the lowest quality, over ${LOOP_MAX}`);
    writeFileSync(loop, readFileSync(tmpLoop));
    const still = join(OUT, `${slug}.webp`), from = still0;
    for (const q of [82, 76, 70, 62, 54, 46]) {
      execFileSync('cwebp', ['-quiet', '-q', String(q), '-m', '6', '-resize', String(POSTER[0]), String(POSTER[1]), from, '-o', still]);
      if (size(still) <= POSTER_MAX) break;
    }
    // A small copy for the small pictures (the List look, the Stage strip, phone tiles).
    execFileSync('cwebp', ['-quiet', '-q', '72', '-m', '6', '-resize', '200', '250', from, '-o', join(OUT, `${slug}-s.webp`)]);
    execFileSync('cwebp', ['-quiet', '-q', '76', '-m', '6', '-resize', '320', '400', from, '-o', join(OUT, `${slug}-m.webp`)]);
    // The large still, for the card shown largest: only from a screenshot at least that wide (never scaled up).
    let large;
    if (game.large && pngWidth(from) >= LARGE[0]) {
      const file = join(OUT, `${slug}-l.webp`);
      for (const q of [80, 74, 68, 60, 52]) {
        execFileSync('cwebp', ['-quiet', '-q', String(q), '-m', '6', '-resize', String(LARGE[0]), String(LARGE[1]), from, '-o', file]);
        if (size(file) <= LARGE_MAX) break;
      }
      large = size(file);
    } else if (game.large) console.log(`${slug}: no large still, the screenshot is ${pngWidth(from)} px wide`);
    const seconds = ((times.at(-1) - times[0]) / 1000 + 1 / fps).toFixed(1);
    console.log(`${slug}: still ${size(still)} bytes, loop ${size(loop)} bytes (q ${loopQ}), ${frames} frames over ${seconds} s at ${fps} a second${large ? `, large ${large} bytes` : ''}${process.env.KEEP ? `, frames in ${dir}` : ''}`);
    if (before) console.log(`${slug}: as the loop started ${JSON.stringify(before)}, as it ended ${JSON.stringify(after)}`);
    return { slug, still: size(still), loop: size(loop), seconds: Number(seconds), ms: shows.reduce((a, b) => a + b, 0), fps, ...(large ? { large } : {}) };
  } finally {
    await browser.close();
    if (!process.env.KEEP) rmSync(dir, { recursive: true, force: true });
  }
}

mkdirSync(OUT, { recursive: true });
const asked = process.argv.slice(2), slugs = asked.length ? asked : Object.keys(GAMES);
const done = [];
for (const slug of slugs) {
  if (!GAMES[slug]) { console.error(`no such game: ${slug}`); process.exitCode = 1; continue; }
  try { done.push(await capture(slug)); } catch (error) { console.error(`${slug}: ${error.message}`); process.exitCode = 1; }
}
// sizes.json keeps the last numbers of every game; a run of some games replaces only theirs.
let old = []; try { old = JSON.parse(readFileSync(join(OUT, 'sizes.json'), 'utf8')); } catch { /* first run */ }
const all = Object.keys(GAMES).map(slug => done.find(d => d.slug === slug) || old.find(d => d.slug === slug)).filter(Boolean);
writeFileSync(join(OUT, 'sizes.json'), JSON.stringify(all, null, 1) + '\n');
