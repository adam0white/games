// The preview recipes of 2026-12-04 for Body Defense and Intern to CEO (see previews/NOTES.md). capture.mjs loads this
// module after recipes.mjs. Body Defense is real play: a run built with the game's own sim and stored the way the page
// stores it, resumed on the live page, filmed while a mixed wave comes down the vessels. Intern to CEO is the game's
// own chapter pictures (intern/art.js, loaded from the page being captured) shown in chapter order over a five-step
// stair, because the game itself is mostly words and buttons, which do not read at card size.
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));

export async function make({ sleep }) {
  const sim = await import(pathToFileURL(join(HERE, '../defence/sim.js')).href);
  const defenceRun = wave => {
    const s = sim.newRun(3, {}, 'gut'), kinds = ['rush', 'mark', 'eat'];
    s.prot = 999;
    for (let n = 0; n < s.pools.length; n++) { sim.act(s, { t: 'open', n, kind: kinds[n % 3] }); sim.act(s, { t: 'grow', n, br: 'a' }); }
    for (let i = 0; i < 60 * 600 && !(s.wave >= wave && s.phase === 'calm') && s.phase !== 'lost' && s.phase !== 'won'; i++) sim.step(s);
    if (s.phase !== 'calm' || s.wave < wave) throw new Error(`the Body Defense fixture ended at wave ${s.wave}, ${s.phase}`);
    return JSON.stringify(sim.toSave(s));
  };
  const foes = page => page.evaluate(() => { const g = window.defenceState(); return { phase: g.phase, wave: g.wave, foes: g.foes.length ?? g.foes, vit: g.vit }; });
  const defence = {
    view: { width: 390, height: 844 }, scale: 2,
    clip: { x: 6, y: 196, width: 378, height: 472.5 },
    warm: .5, fps: 10, seconds: 6, readyWait: 90, max: 420e3,
    async start(page) {
      await page.evaluate(([key, run]) => {
        for (const [k, v] of Object.entries({ 'defence:set:story': 'off', 'defence:set:training': 'off', 'defence:set:hints': 'off', 'defence:set:names': 'off', [key]: run })) localStorage.setItem(k, v);
      }, [sim.RUN_KEY, defenceRun(3)]);
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => window.defenceState?.()?.screen === 'menu');
      await page.addStyleTag({ content: '.lab-notice, #labNotice, [data-lab-notice] { visibility: hidden !important; }' }).catch(() => {});
      await sleep(500);
      await page.tap('#play');
      await page.waitForFunction(() => window.defenceState().screen === 'play');
    },
    async step() {},
    ready: async page => { const f = await foes(page); return f.phase === 'wave' && f.foes >= 10; },
    probe: foes,
    verify: (a, b) => a.phase === 'wave' && a.foes >= 10 && b.vit > 0,
  };

  // Intern to CEO: five pictures, 1.3 s each, a short cross-fade between them, and the stair's marker one step up each time.
  const SCENES = ['bench', 'workshop', 'business', 'company', 'conglomerate'], HOLD = 1300;
  const intern = {
    view: { width: 480, height: 600 }, scale: 2,
    clip: { x: 0, y: 0, width: 480, height: 600 },
    warm: 0, fps: 10, seconds: SCENES.length * HOLD / 1000, quality: [70, 62, 54, 46],
    async start(page) {
      await page.evaluate(async scenes => {
        const { renderArt } = await import('/intern/art.js');
        const paper = '#eee2c6', ink = '#23302a', orange = '#c4623a', jade = '#7a9a86';
        const root = document.createElement('div');
        root.id = 'previewStage';
        root.style.cssText = `position:fixed;inset:0;z-index:99999;background:${paper};overflow:hidden`;
        const frame = document.createElement('div');
        frame.style.cssText = `position:absolute;left:0;right:0;top:86px;height:271px;border-block:3px solid ${ink};background:${paper}`;
        const layers = scenes.map((scene, i) => { const d = document.createElement('div'); d.style.cssText = `position:absolute;inset:0;opacity:${i ? 0 : 1};transition:opacity .28s ease`; d.dataset.scene = scene; frame.append(d); return d; });
        // The stair: five steps rising to the right; the marker stands on the step of the chapter shown.
        const W = 480, base = 560, stepW = 76, stepH = 30, left = 50;
        const steps = scenes.map((_, i) => `<rect data-step="${i}" x="${left + i * stepW}" y="${base - (i + 1) * stepH}" width="${stepW}" height="${(i + 1) * stepH}" fill="${paper}" stroke="${ink}" stroke-width="3"/>`).join('');
        const stair = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        stair.setAttribute('viewBox', `0 0 ${W} 600`); stair.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
        stair.innerHTML = `${steps}<path d="M0 ${base}H${W}" stroke="${ink}" stroke-width="3"/><g id="who" style="transition:transform .28s ease"><circle cx="0" cy="-34" r="9" fill="${paper}" stroke="${ink}" stroke-width="3"/><path d="M-11 0q0-22 11-22t11 22z" fill="${orange}" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/></g>`;
        root.append(frame, stair); document.body.append(root);
        const at = i => { const x = left + i * stepW + stepW / 2, y = base - (i + 1) * stepH; stair.querySelector('#who').style.transform = `translate(${x}px, ${y}px)`; stair.querySelectorAll('[data-step]').forEach((r, n) => r.setAttribute('fill', n < i ? jade : n === i ? '#e9c97a' : paper)); };
        window.previewShow = i => {
          const d = layers[i];
          d.innerHTML = renderArt({ scene: scenes[i], theme: 'lamp', phase: 'lit', dial: 5, target: 5 }); // drawn as it is shown, so its own animation starts now
          layers.forEach((l, n) => { l.style.opacity = n === i ? 1 : 0; });
          at(i);
        };
        window.previewShow(0);
      }, SCENES);
      await sleep(700);
    },
    async step(page, my) {
      if (!my.rec) return;
      my.t0 ??= Date.now();
      const i = Math.min(SCENES.length - 1, Math.floor((Date.now() - my.t0) / HOLD));
      if (i !== (my.shown ?? 0)) { my.shown = i; await page.evaluate(n => window.previewShow(n), i); }
    },
    probe: page => page.evaluate(() => [...document.querySelectorAll('#previewStage [data-scene]')].filter(d => d.querySelector('svg')).length),
    verify: (a, b) => b === SCENES.length,
  };
  return { defence, intern };
}
