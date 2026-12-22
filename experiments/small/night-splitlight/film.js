// Long exposure (2026-12-22, the polish round's wildcard; the free bench's setting "Long exposure"): the bench keeps
// the light that has crossed it, as a photographic plate left open would. Each time the trace changes, the last leg of
// every beam is added faintly to a film the size of the bench, and the film fades slowly. Drawing only: the rules never
// read it, nothing is stored, and no plate or daily uses it.
import { bandColour } from './art.js';

const FADE = 9; // seconds for the film to fall to about a third
export function film() {
  let canvas = null, g = null, last = 0, owed = 0, lit = -Infinity, count = 0;
  function ready(w, h) {
    if (canvas && canvas.width === w && canvas.height === h) return;
    canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    g = canvas.getContext('2d'); g.setTransform(w / 360, 0, 0, h / 400, 0, 0);
    g.lineCap = 'round';
  }
  return {
    clear() { canvas = null; count = 0; lit = -Infinity; },
    // How many traces the film has taken since it was cleared (for checks).
    count: () => count,
    // True while there may be light on the film still fading (the page keeps painting meanwhile).
    live: now => now - lit < FADE * 5,
    // Add a trace (art.js's dense field) to the film. w, h: the bench canvas in pixels. now in seconds.
    expose(field, w, h, now) {
      ready(w, h);
      g.globalCompositeOperation = 'lighter';
      for (const ray of field.rays) {
        const n = ray.points.length;
        if (n < 2) continue;
        const a = ray.points[n - 2], b = ray.points[n - 1];
        g.strokeStyle = bandColour(ray.band, .05); g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
        if (ray.angle !== null) { g.fillStyle = bandColour(ray.band, .3); g.beginPath(); g.arc(b.x, b.y, 1.3, 0, Math.PI * 2); g.fill(); }
      }
      lit = now; count++;
    },
    // Fade the film by the time since the last call and lay it over the bench (ctx is in bench units).
    draw(ctx, now) {
      if (!canvas) return;
      owed += Math.max(0, Math.min(.25, now - last)); last = now;
      // In steps of half a second: a canvas holds 8 bits, and a smaller fade would round to nothing.
      if (owed >= .5) {
        g.globalCompositeOperation = 'destination-out';
        g.fillStyle = `rgba(0,0,0,${1 - Math.exp(-owed / FADE)})`; g.fillRect(0, 0, 360, 400);
        owed = 0;
      }
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(canvas, 0, 0, 360, 400); ctx.restore();
    },
  };
}
