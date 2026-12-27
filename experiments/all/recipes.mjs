// The preview recipes of the second round of 2026-11-29 (see previews/NOTES.md): capture.mjs loads this module and
// puts each winner under the game's own key, so a plain run makes the shipped loops. The first round's recipe stays
// runnable as `<slug>:round1`, and each runner-up as `<slug>:alt`.
export function make(helpers) {
  const a = makeHaulAnt(helpers), b = makeCinderCrumb(helpers), c = makeExileKitchen(helpers);
  return {
    'ant-promotion': a['ant-promotion:A'], 'ant-promotion:alt': a['ant-promotion:B'],
    kitchen: c['kitchen:B'], 'kitchen:alt': c['kitchen:A'],
    cinderhill: b['cinderhill:A'], 'cinderhill:alt': b['cinderhill:B'],
    haul: a['haul:B'], 'haul:alt': a['haul:A'], 'haul:round1': a['haul:round1'],
    crumbwar: b['crumbwar:feastA'], 'crumbwar:alt': b['crumbwar:feastB'],
    exile: rider(true), 'exile:alt': rider(false),
    'exile:convoy': c['exile:B'], 'exile:convoy-alt': c['exile:A'],
  };
}

// Both routes use the ordinary title, character choices, mount and camera.
// The driver's debug handle is read only. Never set a pose, advance the
// simulation, change the scene or inject a save to get a picture.
function rider(bridge) {
  const view = { width: 768, height: 960 };
  const sample = page => page.evaluate(() => {
    const { playing, ready, quality, panel, p, w, view, control } = window.__exile;
    const hero = view.actors.get(p.id), horse = view.actors.get('horse' + p.id);
    const framed = (height) => {
      const v = hero.position;
      const q = view.project(v.x, v.y + height, v.z);
      return q.visible && q.x > innerWidth * .27 && q.x < innerWidth * .68 && q.y > 20 && q.y < innerHeight - 20;
    };
    const round = x => Math.round(x * 100) / 100;
    return {
      riding: playing && ready && !panel && p.mounted && !p.swimming && p.health > 0,
      visible: quality === 'full' && hero?.visible && horse?.visible && framed(.05) && framed(2.7) &&
        view.renderer.info.render.calls > 0 && !view.renderer.getContext().isContextLost(),
      t: w.tick, x: round(p.x), z: round(p.z), speed: round(p.speed), yaw: round(control.yaw),
    };
  });
  async function aim(page, yaw, pitch) {
    const [x, y] = await page.evaluate(() => [window.__exile.control.yaw, window.__exile.control.pitch]);
    await page.mouse.move(380, 470);
    await page.mouse.down();
    await page.mouse.move(380 + (yaw - x) / .0043, 470 + (pitch - y) / .0043, { steps: 3 });
    await page.mouse.up();
  }
  return {
    view, clip: { x: 0, y: 0, ...view }, scale: 1.25, touch: false, loadWait: false,
    bank: !bridge, query: { debug: '1' }, warm: 0, fps: 10, seconds: bridge ? 3.2 : 3,
    loopWidths: [480, 400, 360], quality: [54, 42, 32], method: 5,
    async start(page, my) {
      await page.waitForFunction(() => !!window.__exile);
      const click = (id, value) => page.locator('#startPanel [data-do="' + id + '"]' +
        (value ? '[data-value="' + value + '"]' : '')).first().click();
      await click('title', 'options');
      await click('setting', 'quality|full');
      if (bridge) await click('setting', 'look|north');
      await click('title', 'landing');
      await click('new');
      if (!bridge) {
        await click('style', 'sex|female');
        await click('style', 'style|braid');
        await click('style', 'color|#9c4131');
      }
      await click('title', 'world');
      await click('difficulty', 'hearth');
      await page.fill('#seed', '87201');
      await click('begin');
      await page.waitForFunction(() => window.__exile.playing && window.__exile.ready);
      await page.evaluate(() => {
        for (const id of ['hud', 'alert']) document.getElementById(id).style.visibility = 'hidden';
      });
      await page.keyboard.press('KeyG');
      await page.waitForFunction(() => window.__exile.p.mounted, null, { timeout: 4000 });
      await page.mouse.move(380, 470);
      await page.mouse.wheel(0, bridge ? -250 : -318);
      if (bridge) {
        // Go around the campfire. Stop short of the ferryman, then look
        // across the water to the mill and the two halves of Bell Ferry.
        await aim(page, 1.24, .19);
        await page.keyboard.down('KeyW');
        await page.waitForFunction(() => window.__exile.p.x >= -29.4, null, { timeout: 5000 });
        await page.keyboard.up('KeyW');
        const { x, z } = await sample(page);
        await aim(page, Math.atan2(-14.8 - x, z - 1.5), .19);
        await page.keyboard.down('KeyW');
        await page.waitForFunction(() => window.__exile.p.z < 21, null, { timeout: 4000 });
      } else {
        // Side view. Ride out of the shade of the tents onto the riverbank.
        await aim(page, 1.13, .115);
        await page.keyboard.down('KeyD');
        await page.waitForFunction(() => window.__exile.p.z > 38, null, { timeout: 5000 });
      }
      my.samples = 0;
    },
    probe: sample,
    async step(page, my) {
      const s = await sample(page);
      my.samples++;
      if (!s.visible || !s.riding) my.lost = true;
      if (!bridge) return;
      if (s.z < 3.7 && !my.stopped) {
        await page.keyboard.up('KeyW');
        await page.mouse.move(280, 470);
        await page.mouse.down();
        my.stopped = true;
        my.pan = 0;
      }
      if (my.stopped && my.pan < 10) {
        my.pan++;
        await page.mouse.move(280 + my.pan * 18, 470 - my.pan * 1.8, { steps: 2 });
        if (my.pan === 10) await page.mouse.up();
      }
    },
    verify(a, b, my) {
      if (!(a.riding && b.riding && a.visible && b.visible && !my.lost && my.samples >= 14 &&
            a.speed > 6 && b.t - a.t >= 30)) return false;
      return bridge ? a.z > 15 && b.z < 4 && b.z > -1 && Math.abs(b.x + 15) < 3 &&
        b.yaw - a.yaw > .37 && my.stopped && b.speed < 1 :
        b.z - a.z > 18 && b.x - a.x > 7 && b.speed > 6;
    },
  };
}

function makeHaulAnt({ sleep, zoomOn, PHONE, GAMES }) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const grips = page => page.evaluate(() => (document.body.dataset.grips || '0,0').split(',').map(Number));
  const haulBase = GAMES.haul;
  // Log the badge counts each step; the badge draws state.grips.
  const logGrips = async (page, my) => { if (my.rec) (my.log ??= []).push((await grips(page))[0]); };
  const haulVerify = (a, b, my) => {
    const log = my.log || [];
    const drops = log.filter((n, i) => i && n < log[i - 1]).length;
    console.log('haul grips log', log.join(' '), 'drops', drops);
    return log.length > 20 && drops === 0 && log.at(-1) - log[0] >= 2;
  };
  // Steady input: the slider is moved by its own arrow keys, so every value sent only ever rises.
  const steady = (every, perStep, first) => ({
    ...haulBase,
    async start(page) { await haulBase.start.call(this, page); await page.focus('#allocation'); },
    async step(page, my) {
      my.n = (my.n || 0) + 1;
      if (my.n === 1) for (let i = 0; i < first; i++) { await page.keyboard.press('ArrowRight'); await sleep(30); }
      else if (my.n % every === 0) for (let i = 0; i < perStep; i++) await page.keyboard.press('ArrowRight');
      await logGrips(page, my);
    },
    probe: page => grips(page),
    verify: haulVerify,
  });
  return {
    // The first round's recipe, measured: drags that start at the left end of the track send a pull near 0 first.
    'haul:round1': { ...haulBase, async step(page, my) { await haulBase.step.call(this, page, my); await logGrips(page, my); }, probe: page => grips(page), verify: (a, b, my) => { haulVerify(a, b, my); return true; } },
    'haul:A': steady(25, 1, 8),
    // Hold: ten pullers sent before the loop, no change during it; the rope count stays put while the tug goes on.
    'haul:B': { ...steady(1e9, 0, 10), verify: (a, b, my) => { const log = my.log || []; console.log('haul grips log', log.join(' ')); return log.length > 20 && log.every(n => n === log[0]) && log[0] >= 9; } },
    // Eat as an ant, a short promotion card, then play on as the beetle.
    'ant-promotion:A': shortCard(GAMES, { dwell: 380, press: 120, cardScale: 0.92, seconds: 6.2 }),
    'ant-promotion:B': shortCard(GAMES, { dwell: 260, press: 100, cardScale: 0.78, seconds: 5.6, dim: true }),
  };
}

function shortCard(GAMES, { dwell, press, cardScale, seconds, dim }) {
  const base = GAMES['ant-promotion:evolve'];
  return {
    ...base, seconds,
    async start(page) {
      const url = new URL(page.url());
      url.searchParams.set('seed', '42');
      await page.goto(url.href);
      await page.addStyleTag({ content: `
        #say, #power, .kit-hint, .lab-notice, #labNotice, [data-lab-notice], #notes-button,
        #who, #rival, body:has(#evolve.on) #hud { visibility: hidden !important; }
        #evolveSay, #opts small { display: none; }
        #hud { top: 119px; left: 68px; right: 68px; }
        #evolve > div { transform: scale(${cardScale}); }
        ${dim ? '#evolve { background: rgba(0,0,0,.18) !important; }' : ''}
        #opts .opt { background-color: #344b30; }
        #opts .opt canvas { width: 100%; height: auto; }
      ` });
      await page.evaluate(([k, x, y]) => { const e = document.querySelector('#c'), r = e.getBoundingClientRect(); e.style.transformOrigin = `${x - r.left}px ${y - r.top}px`; e.style.transform = `scale(${k})`; }, [2.05, 240, 400]);
      await page.click('#continue');
    },
    async step(page, my) {
      const s = await this.probe(page);
      my.pad ??= { down: false, async push(p, dx, dy) { const a = { x: 150, y: 740 }; if (!this.down) { await p.mouse.move(a.x, a.y); await p.mouse.down(); this.down = true; } const n = Math.hypot(dx, dy) || 1; await p.mouse.move(a.x + dx / n * 55, a.y + dy / n * 55, { steps: 2 }); } };
      if (my.rec && s.form === 'Ant' && s.xp === 6) my.firstBite ??= s.t;
      if (s.mode === 'evolve') {
        if (my.pad.down) { await page.mouse.up(); my.pad.down = false; }
        if (!my.rec || my.picked) return;
        my.cardAt ??= Date.now();
        my.full = s.xp >= 9 && s.choosing && s.offers.join('|') === 'Beetle|Fire Ant|Spider';
        my.eatenAtCard = s.eaten;
        if (Date.now() - my.cardAt < dwell) return;
        const box = await page.locator('#opts .opt').filter({ hasText: 'Beetle' }).boundingBox();
        if (!box) return;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down(); await new Promise(r => setTimeout(r, press)); await page.mouse.up();
        my.picked = true; my.pickedAt = Date.now();
        return;
      }
      if (my.rec && my.pickedAt && !my.cardMs) my.cardMs = Date.now() - my.cardAt;
      if (s.mode !== 'play' || s.dead) return;
      if (my.rec && my.picked && s.form === 'Beetle') {
        my.sawBeam ||= s.beam > 0;
        my.afterPick ??= { x: s.x, y: s.y };
      }
      await my.pad.push(page, s.dx, s.dy);
    },
    verify(a, b, my) {
      console.log('ant-promotion card on screen ms', my.cardMs);
      return base.verify(a, b, my) && my.cardMs < 1100;
    },
  };
}

// Candidate recipes for the 2026-11-29 second preview round: Cinderhill top down with the nest, and Crumbwar Feast.
// Load with VARIANTS=recipes.mjs; capture.mjs passes its helpers to make().
function makeCinderCrumb({ sleep }) {
  // ---- Cinderhill ----
  // Both candidates use the game's own "Top down" view setting and its own camera (window.game.setCamera), set
  // forage trails from the home door to a seed pile and a meat pile, and play at 4x until the trails are busy.
  // A: the surface only, door and both piles in the frame. B: the game's "Nest: slides over the lower half" setting,
  // so the frame holds the door and trails above and the nest's rooms below.
  const cinder = ({ nest, z, clip, aim }) => ({
    view: { width: 560, height: 840 }, scale: 2,
    clip, warm: 0, readyWait: 60, seconds: 5.6, fps: 10, quality: [80, 74, 68, 62, 56, 50, 46], method: 5,
    async start(page) {
      const url = new URL(page.url());
      url.searchParams.set('seed', '7');
      await page.evaluate(nest => {
        for (const [name, value] of Object.entries({ rival: 'steady', guide: 'off', idle: 'quiet', light: 'day', sound: 'off', view: 'top', size: '1.5', nest }))
          localStorage.setItem('cinderhill:war:' + name, value);
      }, nest ? 'sheet' : 'full');
      await page.goto(url.href);
      await sleep(1500);
      await page.click('#play');
      this.playAt = Date.now();
      await sleep(1600);
      const door = await page.evaluate(() => window.game.door(0));
      // The nearest seed pile and the nearest meat pile to the home door.
      const food = await page.evaluate(() => {
        const g = window.game, d = g.door(0);
        return [0, 1].map(kind => g.piles().filter(p => p.kind === kind)
          .sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y))[0]);
      });
      // A tap on a pile with the Forage tool is the game's short forage order.
      await page.evaluate(c => window.game.setCamera(c), { x: door.x, y: door.y, z: 14 });
      await sleep(400);
      for (const [n, pile] of food.entries()) {
        const p = await page.evaluate(({ x, y }) => window.game.toScreen(x + 0.5, y + 0.5, 0), pile);
        await page.mouse.click(p.x, p.y);
        await page.waitForFunction(n => window.game.trails() === n + 1, n, { timeout: 4000 });
      }
      this.door = door; this.food = food.map(p => ({ x: p.x + 0.5, y: p.y + 0.5 }));
      // A read-only handle on the running sim, for where the ants are (as in the shipped recipe).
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
              t: s.team[i], surface: s.layer[i] === 0, x: s.x[i] / 256, y: s.y[i] / 256,
            }));
            return true;
          }.toString(),
        });
        if (!bound.result?.value) throw new Error('Could not identify the playing colony');
      } finally { await cdp.detach(); }
      // Fast forward until the columns are out on both trails.
      await page.click('#speed');
      await page.click('#speed');
      await sleep(9000);
      await page.click('#speed');
      if (nest) { await page.click('#nestBtn'); await sleep(900); }
      // The game's own camera: centre between the door and the piles, at a zoom that keeps all three in the picture.
      // Put the world point `aim` gives at the screen point `at` (the nest sheet moves the surface up).
      const { world, at } = aim(door, this.food, clip);
      await page.evaluate(c => window.game.setCamera(c), { ...world, z });
      for (let i = 0; i < 3; i++) {
        await sleep(150);
        await page.evaluate(({ world, at }) => {
          const g = window.game, c = g.camera(), p = g.toScreen(world.x, world.y, 0);
          g.setCamera({ x: c.x + (p.x - at.x) / c.z, y: c.y + (p.y - at.y) / c.z });
        }, { world, at });
      }
      await sleep(300);
      // Hide the transparent UI layer and the panels; the ants, trails, piles and the nest are drawn on #gl and #nest.
      await page.evaluate(() => {
        for (const id of ['c', 'toast', 'guide', 'route', 'mini', 'top', 'versus', 'bar', 'diet', 'notes-button']) {
          const el = document.getElementById(id);
          if (el) el.style.opacity = '0';
        }
      });
      await sleep(300);
    },
    async sample(page) {
      return page.evaluate(({ clip, door }) => {
        const g = window.game, st = g.state(), ants = window.previewAnts();
        const inClip = (x, y) => { const p = g.toScreen(x, y, 0.18); return p.s > 0 && p.x > clip.x + 8 && p.x < clip.x + clip.width - 8 && p.y > clip.y + 8 && p.y < clip.y + clip.height - 8; };
        const seen = ants.filter(a => a.surface && a.t === 0 && inClip(a.x, a.y));
        const d = g.toScreen(door.x, door.y, 0);
        return { tick: st.t, gl: st.gl, playing: st.screen === 'play', nest: st.nest, loads: st.loads, haul: st.haul,
          seen: seen.length, nearDoor: seen.filter(a => Math.hypot(a.x - door.x, a.y - door.y) < 4).length,
          doorIn: d.x > clip.x + 20 && d.x < clip.x + clip.width - 20 && d.y > clip.y + 20 && d.y < clip.y + clip.height - 20,
          died: st.died };
      }, { clip: this.clip, door: this.door });
    },
    async ready(page) {
      const s = await this.sample(page);
      return s.seen >= 8 && s.doorIn;
    },
    async step(page, my) {
      if (!my.rec) return;
      const s = await this.sample(page);
      my.n = (my.n || 0) + 1;
      if (s.seen >= 6 && s.doorIn) my.busy = (my.busy || 0) + 1;
      my.minSeen = Math.min(my.minSeen ?? 99, s.seen);
    },
    probe(page) { return this.sample(page); },
    verify: (a, b, my) => a.gl && b.gl && a.playing && b.playing && a.nest === nest && b.nest === nest &&
      a.doorIn && b.doorIn && my.busy >= my.n * 0.9 && my.minSeen >= 5 && b.tick > a.tick &&
      (b.loads > a.loads || b.haul > a.haul),
  });

  // ---- Crumbwar, Feast ----
  // Feast grows the ant by eating crumbs and smaller ants; the game's camera follows the ant, so the clip is the middle
  // of the screen with the player's ringed green ant in its centre. Rival names are hidden (as in the Classic recipe);
  // the game's own rings and marks (+ edible, ! danger) stay.
  const RANK_AT = [10, 16, 28, 46, 75, 120], RATIO = 1.25;
  const rankOf = m => { let r = 0; while (r < 5 && m >= RANK_AT[r + 1]) r++; return r; };
  const gainOf = m => Math.max(0, m - Math.max(10, m * 0.6)) * 1.5;
  const crumb = ({ zoom, promote }) => ({
    scale: 2, touch: false, view: { width: 1000, height: 1120 },
    clip: { x: 260, y: 260, width: 480, height: 600 },
    warm: 1, readyWait: promote ? 110 : 80, fps: 9, seconds: 7, method: 4, quality: [74, 66, 58, 50, 46],
    async route(context, my) {
      const label = 'g.fillText(l.text, l.x, l.y);';
      await context.route(/\/crumbwar\/client\.js(\?|$)/, async route => {
        const res = await route.fetch(), body = await res.text();
        my.patch = body.split(label).length === 2 ? 'done' : 'missing';
        await route.fulfill({ response: res, body: my.patch === 'done' ? body.replace(label, '/* capture: names hidden */') : body });
      });
    },
    async start(page) {
      this.done = false;
      await page.click('[data-play="feast"]');
      await page.waitForFunction(() => window.crumbwar?.state.x != null, null, { timeout: 30000 });
      await page.evaluate(() => {
        for (const id of ['hud', 'notes-button', 'sprint', 'feed']) { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; }
      });
      // Enlarge the field around the screen centre, where the camera keeps the player's ant. Steering reads the
      // pointer against the window centre, which the enlargement does not move.
      await page.evaluate(k => { const c = document.querySelector('#view'); c.style.transformOrigin = '50% 50%'; c.style.transform = `scale(${k})`; }, zoom);
    },
    probe: page => page.evaluate(({ RANK_AT, RATIO }) => {
      const c = window.crumbwar, s = c.state, v = c.view;
      const G = [[1260, 1420, 90], [1940, 1780, 90], [1420, 1940, 80]];
      const grass = (x, y) => G.some(([gx, gy, r]) => (x - gx) ** 2 + (y - gy) ** 2 < r * r);
      const m = s.mass ?? 0, safeMe = s.prot || grass(s.x, s.y);
      const ants = v.ants.map(a => ({ ...a, d: Math.hypot(a.x - s.x, a.y - s.y) })).filter(a => a.d > 4);
      const edible = ants.filter(a => !a.prot && !grass(a.x, a.y) && Math.max(10, m - 0.125) >= (a.mass + 1) * RATIO);
      const danger = ants.filter(a => !a.prot && (a.mass + 1) >= Math.max(10, m - 0.125) * RATIO);
      const crumbs = v.food.filter(f => f.kind === 1).map(f => ({ x: f.x, y: f.y, d: Math.hypot(f.x - s.x, f.y - s.y) })).sort((a, b) => a.d - b.d);
      return { live: !!(s.playing && s.alive && s.me && !s.me.inBreak && !s.scores?.inBreak), x: s.x, y: s.y, mass: m, rank: s.rank, prot: !!s.prot, safeMe,
        tick: s.tick, deaths: s.scores?.deaths, kills: s.scores?.kills, left: s.scores?.left,
        edible: edible.sort((a, b) => a.d - b.d).map(a => ({ x: a.x, y: a.y, d: a.d, mass: a.mass, h: a.heading })),
        danger: danger.filter(a => a.d < 200).map(a => ({ x: a.x, y: a.y, d: a.d })),
        crumb: crumbs[0] || null };
    }, { RANK_AT, RATIO }),
    // The prey worth showing: in reach soon, and (for the promotion candidate) one whose meal lifts the rank.
    pick(s) {
      const next = RANK_AT[s.rank + 1] ?? Infinity;
      return s.edible.find(a => a.d < 300 && (promote ? s.mass + gainOf(a.mass) >= next + 0.3 : a.mass >= 13));
    },
    async ready(page) {
      const s = await this.probe(page);
      const prey = this.pick(s);
      return s.live && !s.prot && s.left > 20 && !s.danger.length && prey && prey.d >= 80 && prey.d <= Math.round(220 / zoom);
    },
    async step(page, my) {
      const s = await this.probe(page);
      if (!s.live) { if (my.rec) my.lost = true; return; }
      let dx = 0, dy = 0;
      const prey = this.pick(s);
      if (my.rec) {
        my.first ??= { ...s, at: Date.now() };
        my.n = (my.n || 0) + 1;
        if (my.last && s.kills > my.last.kills) { my.ateAt ??= Date.now(); my.meals = (my.meals || 0) + s.kills - my.last.kills; }
        if (s.rank > my.first.rank) my.promotedAt ??= Date.now();
        my.last = s;
        if (my.ateAt && Date.now() - my.ateAt > 2000) this.done = true;
      }
      const flee = s.danger[0];
      if (flee && !s.prot) { dx = s.x - flee.x; dy = s.y - flee.y; }
      else if (prey) { dx = prey.x - s.x; dy = prey.y - s.y; }
      else if (s.crumb && s.mass < 22) { dx = s.crumb.x - s.x; dy = s.crumb.y - s.y; }
      else { dx = 1600 - s.x; dy = 1600 - s.y; }
      // Before the moment, do not eat a meal that would spend the promotion: keep a little away from it.
      if (!my.rec && prey && prey.d < 80) { dx = -dx; dy = -dy; }
      const n = Math.hypot(dx, dy) || 1;
      await page.mouse.move(500 + 90 * dx / n, 560 + 90 * dy / n);
      // A held mouse button is the game's sprint: use it for the last stretch of a chase, and to get away.
      const dash = my.rec && !my.ateAt && ((prey && prey.d < 200) || (flee && !s.prot));
      if (dash && !my.down) { await page.mouse.down(); my.down = true; }
      if (!dash && my.down) { await page.mouse.up(); my.down = false; }
    },
    async until() { return this.done; },
    verify(a, b, my) {
      return a.live && b.live && !my.lost && b.deaths === a.deaths && my.meals >= 1 && b.kills > a.kills && b.mass > a.mass &&
        my.ateAt - my.first.at <= 5000 && (!promote || (b.rank > a.rank && my.promotedAt));
    },
  });
  const centre = clip => ({ x: clip.x + clip.width / 2, y: clip.y + clip.height / 2 });
  return {
    'crumbwar:feastA': crumb({ zoom: 1.3, promote: false }),
    'crumbwar:feastB': crumb({ zoom: 1.15, promote: true }),
    'cinderhill:A': cinder({ nest: false, z: 21, clip: { x: 40, y: 120, width: 480, height: 600 },
      aim: (door, food, clip) => ({ world: { x: (door.x * 2 + food[0].x + food[1].x) / 4, y: (door.y * 2 + food[0].y + food[1].y) / 4 }, at: centre(clip) }) }),
    // The nest sheet covers the lower half; the clip takes the lower part of the surface and the upper part of the nest.
    'cinderhill:B': cinder({ nest: true, z: 15, clip: { x: 40, y: 110, width: 480, height: 600 },
      aim: (door, food, clip) => ({ world: door, at: { x: clip.x + clip.width / 2, y: clip.y + 135 } }) }),
 };
}

// Candidate recipes for the 2026-11-29 second preview round: Exile (cut before the captain's horse walks to the tower,
// end on a fight or the camp) and Sky Kitchen (catch, chop and serve in one loop). Used as VARIANTS by capture.mjs.
function makeExileKitchen({ sleep, clamp, GAMES }) {
  // ---------- Sky Kitchen
  // Day one at normal speed (the Rush button unlocks after it). The same scripted cook as the shipped recipe.
  async function dayOne(page) {
    await page.click('#play');
    const deadline = Date.now() + 150000;
    while (!await page.locator('#dayMenu').isVisible()) {
      if (Date.now() > deadline) throw new Error('Day one did not finish');
      const action = await page.evaluate(dayAction);
      if (action) { if (action.click) await page.mouse.click(action.x, action.y); else await page.mouse.move(action.x, action.y); }
      await sleep(90);
    }
  }
  // One move of the day's scripted cook, run in the page: catch what the order needs, chop each piece, open the register.
  function dayAction() {
    const s = window.kitchenState();
    if (!s) return null;
    const button = [...document.querySelectorAll('#storyBtns button, #restart')].find(el => el.offsetWidth);
    if (button) { const r = button.getBoundingClientRect(); return { click: true, x: r.x + r.width / 2, y: r.y + r.height / 2 }; }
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
  }
  const hide = (page, ids) => page.evaluate(ids => { for (const id of ids) { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; } }, ids);
  // The phases seen while recording, in order, without repeats.
  const notePhase = (my, phase) => { my.phases ??= []; if (my.phases.at(-1) !== phase) my.phases.push(phase); };
  const inOrder = (seen, want) => { let i = 0; for (const p of seen || []) if (p === want[i]) i++; return i === want.length; };

  const kitchenBase = {
    view: { width: 500, height: 780 }, clip: { x: 10, y: 176, width: 480, height: 600 }, scale: 2, touch: false,
    method: 4, quality: [62, 54, 46, 40, 34],
  };

  // A: Rush with one dish at a time (the default). The tray fills for a guest, the dish goes straight to the board,
  // the knife cuts every piece, the stars float up and the sky falls again.
  const kitchenA = {
    ...kitchenBase, warm: 0.1, fps: 9, seconds: 8, readyWait: 60,
    async start(page) {
      await dayOne(page);
      await page.click('#dayMenu');
      await page.click('#rush');
      await page.waitForFunction(() => window.kitchenState()?.rush && !window.kitchenState().rush.juggle);
      await hide(page, ['coach', 'finger', 'banner', 'rushMission', 'swap', 'rail', 'rushHud', 'ticket', 'chopBtn', 'pause', 'mission', 'line']);
    },
    // Two pieces from a full tray, the next one falling.
    ready: page => page.evaluate(() => {
      const s = window.kitchenState(), r = s?.rush;
      if (s?.phase !== 'sky' || !r || r.at || s.hint) return false;
      const e = r.line[0]; if (!e) return false;
      const left = Object.entries(e.need).reduce((n, [id, k]) => n + Math.max(0, k - (e.got[id] || 0)), 0);
      return left === 2 && r.items.some(it => it.owner === e.n && it.y > 0.3 && it.y < 0.6) && RECIPES_CHOP_ONLY(e.recipe);
      function RECIPES_CHOP_ONLY(id) { return ['sticks', 'fruitcup', 'salad', 'sandwich', 'crudites', 'berrybowl', 'melon'].includes(id); }
    }),
    async step(page, my) {
      const p = await page.evaluate(() => {
        const s = window.kitchenState(), r = s?.rush;
        if (!r) return null;
        const first = r.line[0];
        const items = r.items.filter(it => it.owner != null && it.y > 0.087).sort((a, b) => (a.owner === first?.n ? 0 : 1) - (b.owner === first?.n ? 0 : 1) || a.y - b.y);
        const piece = s.phase === 'chop' && s.cook && !s.cook.striking && !s.cook.over ? s.cook.xs.find(Boolean) : null;
        return { phase: s.phase, served: r.served, strikes: r.strikes, cuts: s.cook?.cuts ?? 0,
          got: r.line.reduce((n, e) => n + Object.values(e.got).reduce((a, b) => a + b, 0), 0) + r.served * 100,
          target: items[0] ? window.kitchenScreen(items[0].x, 1.22, 0.62) : null,
          piece: piece ? window.kitchenScreen(piece[0], 1.035, piece[1]) : null,
          coach: ['coach', 'finger'].some(id => document.getElementById(id).checkVisibility({ visibilityProperty: true })) };
      });
      if (!p) return;
      if (my.rec) {
        notePhase(my, p.phase);
        my.maxCuts = Math.max(my.maxCuts || 0, p.phase === 'chop' ? p.cuts : 0);
        if (my.lastGot != null && p.got > my.lastGot && p.got - my.lastGot < 50) my.catches = (my.catches || 0) + p.got - my.lastGot;
        my.lastGot = p.got;
        if (my.servedAt == null && my.phases.includes('chop') && p.phase === 'sky') my.servedAt = Date.now();
      }
      if (p.piece) { await page.mouse.click(p.piece.x, p.piece.y); return; }
      if (p.phase !== 'sky' || !p.target) return;
      my.pointer ??= 250;
      my.pointer += clamp(p.target.x - my.pointer, -64, 64);
      await page.mouse.move(clamp(my.pointer, 8, 492), p.target.y);
    },
    // Show the sky falling again for a moment after the pay floats up.
    until: async function () { return false; },
    probe: page => page.evaluate(() => { const s = window.kitchenState(), r = s.rush; return { phase: s.phase, served: r.served, strikes: r.strikes, coins: r.coins }; }),
    verify: (a, b, my) => a.phase === 'sky' && b.phase === 'sky' && b.served === a.served + 1 && b.strikes === a.strikes &&
      inOrder(my.phases, ['sky', 'chop', 'sky']) && my.maxCuts >= 2 && my.catches >= 2 && b.coins > a.coins,
  };
  kitchenA.until = async () => kitchenA._my?.servedAt != null && Date.now() - kitchenA._my.servedAt > 1300;
  const stepA = kitchenA.step;
  kitchenA.step = function (page, my) { kitchenA._my = my; return stepA.call(this, page, my); };

  // B: a guest on day two. The last pieces land on the tray, the board and knife, the dish slides to the guest, stars.
  const kitchenB = {
    ...kitchenBase, warm: 0, fps: 7, seconds: 10, readyWait: 60,
    async start(page) {
      await dayOne(page);
      await page.click('#nextDay');
      await hide(page, ['hud', 'pause', 'banner', 'ticket', 'patience', 'line', 'coach', 'finger', 'mission', 'wheelBtn', 'chopBtn', 'focus', 'gauge']);
    },
    ready: page => page.evaluate(() => {
      const s = window.kitchenState();
      if (s?.phase !== 'catch' || !s.need || s.extra || s.hint) return false;
      const left = Object.entries(s.need).reduce((n, [id, k]) => n + Math.max(0, k - (s.got[id] || 0)), 0);
      return left === 1 && s.items.some(it => (s.need[it.id] || 0) > (s.got[it.id] || 0) && it.y > 0.12 && it.y < 0.32);
    }),
    async step(page, my) {
      const phase = await page.evaluate(() => window.kitchenState()?.phase);
      if (my.rec) {
        notePhase(my, phase);
        if (phase === 'chop') my.cuts = Math.max(my.cuts || 0, await page.evaluate(() => window.kitchenState().cook?.cuts ?? 0));
        if (phase === 'serve' && my.serveAt == null) my.serveAt = Date.now();
      }
      if (phase === 'ring') return; // the register is the end of the loop
      const action = await page.evaluate(dayAction);
      if (action) { if (action.click) await page.mouse.click(action.x, action.y); else await page.mouse.move(action.x, action.y); }
    },
    probe: page => page.evaluate(() => { const s = window.kitchenState(); return { phase: s.phase, guest: s.guest, recipe: s.recipe }; }),
    verify: (a, b, my) => a.phase === 'catch' && b.guest === a.guest &&
      inOrder(my.phases, ['catch', 'chop', 'plate', 'serve']) && my.cuts >= 2 && !my.phases.includes('leave'),
  };
  kitchenB.until = async () => kitchenB._my?.serveAt != null && Date.now() - kitchenB._my.serveAt > 1500;
  const stepB = kitchenB.step;
  kitchenB.step = function (page, my) { kitchenB._my = my; return stepB.call(this, page, my); };

  // ---------- Exile
  // The shipped run up to the lance: the carter's order, the captain's charge, the hero blocks and the lance breaks.
  // Then, before the captain turns his horse back toward the tower, either a fight or the camp.
  const exileBase = GAMES.exile;
  const lanceStage = page => page.evaluate(() => window.exileCapture.carterLanceResult ? 'past' : window.exileCapture.carterLanceAim ? 'aim' : '');
  const exileA = {
    ...exileBase, seconds: 6.5,
    // A: after the block, the hero answers in the opening with a three-blow combo and a fourth.
    async step(page, my) {
      if (!my.rec) return;
      const stage = await lanceStage(page);
      if (stage === 'aim' && !my.guarding) { await page.keyboard.down('KeyK'); my.guarding = true; }
      if (stage === 'past' && my.guarding && !my.released) { await page.keyboard.up('KeyK'); my.released = true; my.resultAt = Date.now(); }
      if (my.released && (my.strikes || 0) < 5 && Date.now() - my.resultAt > 150 + (my.strikes || 0) * 380) {
        await page.keyboard.press('KeyJ', { delay: 60 }); my.strikes = (my.strikes || 0) + 1;
      }
      exileA._my = my;
    },
    until: async () => exileA._my?.resultAt != null && Date.now() - exileA._my.resultAt > 1750,
    verify: (a, b, my) => a.rendered && b.rendered && !!a.order && a.lance > 0 && !a.result &&
      b.aim && b.result === 'guard' && my.guarding && my.strikes >= 3 && !b.ended,
  };
  const exileB = {
    ...exileBase, seconds: 6.5,
    // B: after the block, the hero turns to the camp and stops by the fire among the carriers.
    async step(page, my) {
      if (!my.rec) return;
      const stage = await lanceStage(page);
      if (stage === 'aim' && !my.guarding) { await page.keyboard.down('KeyK'); my.guarding = true; }
      if (stage === 'past' && my.guarding && !my.released) { await page.keyboard.up('KeyK'); my.released = true; my.resultAt = Date.now(); }
      const since = my.resultAt != null ? Date.now() - my.resultAt : -1;
      if (since > 650 && !my.walking && !my.stopped) { await page.keyboard.down('KeyA'); my.walking = Date.now(); }
      if (my.walking && !my.stopped && Date.now() - my.walking > 900) { await page.keyboard.up('KeyA'); my.stopped = Date.now(); }
      exileB._my = my;
    },
    until: async () => exileB._my?.stopped != null && Date.now() - exileB._my.stopped > 100,
    verify: (a, b, my) => a.rendered && b.rendered && !!a.order && a.lance > 0 && !a.result &&
      b.aim && b.result === 'guard' && my.guarding && !!my.walking && !!my.stopped && !b.ended,
  };

  return { 'kitchen:A': kitchenA, 'kitchen:B': kitchenB, 'exile:A': exileA, 'exile:B': exileB };
}
