// Count 2D API calls, including cache misses. Delay and raster cost need a browser.
import { draw } from './art.js';
import { input, step } from './sim.js';
import { play } from './bots.mjs';
import { pathToFileURL } from 'node:url';

export function sampleCost() {
  let all, paints, gradients;
  const ctx = new Proxy(
    {},
    {
      get(obj, key) {
        if (key in obj) return obj[key];
        return (...args) => {
          all++;
          if (/^(fill|stroke|drawImage|fillRect|strokeRect|fillText|strokeText|clearRect|putImageData)$/.test(key))
            paints++;
          if (key === 'createImageData') return { data: new Uint8ClampedArray(4 * args[0] * args[1]) };
          if (key === 'measureText') return { width: args[0].length * 8 };
          if (/Gradient$/.test(key)) {
            gradients++;
            return { addColorStop() {} };
          }
        };
      }
    }
  );
  const old = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    const run = play('steady');
    return run.starts.map((s, i) => {
      const job = run.jobs[i],
        rows = [];
      let j = 0;
      function measure(t) {
        all = paints = gradients = 0;
        draw(ctx, 1222, 883, s, { count: 3, reduced: false, clock: t / 60 });
        return [all, paints, gradients];
      }
      measure(0);
      measure(0);
      for (let t = 0; t < job.ticks; t++) {
        while (job.tape[j]?.[0] === t) input(s, ...job.tape[j++].slice(1));
        if (t % 15 === 0) rows.push(measure(t));
        step(s);
      }
      const mean = (k) => Math.round(rows.reduce((v, x) => v + x[k], 0) / rows.length);
      return { stage: i + 7, samples: rows.length, methods: mean(0), paints: mean(1), gradients: mean(2) };
    });
  } finally {
    if (old === undefined) delete globalThis.document;
    else globalThis.document = old;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.table(sampleCost());
