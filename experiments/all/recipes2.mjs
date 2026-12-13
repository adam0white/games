// Body Defense resumes a saved run. The Fox uses the game's own paper theatre scenes.
// capture.mjs loads these recipes after recipes.mjs. See previews/NOTES.md.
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

  // Centre the 4:5 crop on the stage, then the fox's snout as the moon falls.
  const fox = {
    view: { width: 480, height: 600 }, scale: 2,
    clip: { x: 0, y: 0, width: 480, height: 600 },
    warm: 0, fps: 10, seconds: 5, quality: [78, 70, 62, 54],
    async start(page) {
      await page.evaluate(async () => {
        const { paintScene } = await import('/fox/scene-art.js');
        const canvas = document.createElement('canvas');
        canvas.width = 1800;
        canvas.height = 1200;
        canvas.style.cssText = 'position:fixed;top:0;width:900px;height:600px;z-index:99999';
        document.body.append(canvas);
        window.previewShow = ms => {
          const stage = ms < 3000;
          canvas.style.left = (240 - (stage ? 226 : 248) * 600 / 320) + 'px';
          canvas.dataset.scene = stage ? 'open' : 'bite';
          paintScene(canvas, canvas.dataset.scene, stage ? ms * .3 : (ms - 3000) * .45);
        };
        window.previewShow(0);
      });
    },
    async step(page, my) {
      my.t0 ??= Date.now();
      await page.evaluate(ms => window.previewShow(ms), Date.now() - my.t0);
    },
    probe: page => page.evaluate(() => document.querySelector('body > canvas[data-scene]')?.dataset.scene),
    verify: (a, b) => a === 'open' && b === 'bite',
  };
  return { defence, fox };
}
