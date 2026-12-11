import * as cast from './cast/index.js';
import { thumb } from './jobs/moon/view.js';
import { flame, clamp } from './jobs/moon/lesson.js';
const { oval, line, star, cut } = cast;
const gold = '#e6a552',
  ink = '#1b101a';
function wash(c, h, colors) {
  const g = c.createLinearGradient(0, 0, 0, h);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function wings(c, w, h, lit) {
  // Work in a 1000 × 700 proscenium. Keep the cast in CSS pixels.
  c.save();
  c.scale(w / 1000, h / 700);
  for (const mirrored of [false, true]) {
    c.save();
    if (mirrored) {
      c.translate(1000, 0);
      c.scale(-1, 1);
    }
    const dark = lit ? '#19162d' : '#3c1020',
      scarlet = lit ? '#244162' : '#841e2a';
    cut(c, 'M-5 -5 L523 -6 Q392 161 123 113 Q121 211 50 297 L117 518 -10 534Z', dark, ink, 6);
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(-18 * i, -8 * i);
      cut(c, 'M-5 -5 L164 -5 Q163 157 47 279 Q77 376 84 479 L49 497 27 476 -22 499Z', i % 2 ? dark : scarlet);
      cut(c, 'M126 42 Q107 231 45 270 L62 246 Q107 157 126 42', lit ? '#528595' : '#bc4039');
      c.restore();
    }
    cut(c, 'M0 265 L57 279 50 298 0 286Z', gold);
    cut(c, 'M0 0 L530 0 Q409 133 253 83 Q152 167 -8 69Z', scarlet, dark, 5);
    cut(c, 'M0 68 Q154 174 252 87 Q408 139 526 0', null, gold, 2.6);
    for (let i = 0; i < 7; i++) star(c, 33 + i * 31, 69 + 25 * Math.sin(i * 0.42), i === 3 ? 10 : 5, gold);
    c.restore();
  }
  c.restore();
}
function trunk(c, x, y, r) {
  c.save();
  c.translate(x, y);
  c.scale(r / 100, r / 100);
  cut(c, 'M-103 -38 Q-96 -73 -70 -72 L77 -72 Q101 -71 103 -39 L102 52 -100 54Z', '#81342a', '#301523', 9);
  for (const u of [-66, 66]) line(c, u, -73, u, 53, gold, 13);
  line(c, -98, -17, 101, -17, ink, 5);
  c.fillStyle = gold;
  c.fillRect(-11, -29, 22, 27);
  star(c, 0, 20, 16, '#e8b064');
  c.restore();
}
export function house(canvas) {
  const c = canvas.getContext('2d');
  let w, h, d;
  function resize() {
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1800000 / (w * h)));
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
  }
  resize();
  return {
    resize,
    dispose() {},
    draw(s, g, time, options, moment, age, drag) {
      const lit = options.look === 'b',
        still = options.motion === 'reduced',
        t = still ? 0 : time;
      const r = Math.min(w * 0.052, h * 0.058),
        mid = w * 0.5,
        deck = h * 0.532;
      const bow = moment === 'encore' && !still ? Math.sin(Math.PI * clamp(age / 1.15)) : 0;
      const build = moment === 'encore' && !still ? clamp((age - 0.85) / 1.18) : 1;
      const travel = moment === 'tour' && !still ? Math.sin(Math.PI * clamp(age / 2)) : 0;
      const lamp = w * 0.18,
        power = (key) => s.gear[key] + s.lasting[key];
      const light = 1 - Math.exp(-power('wicks') * 0.42);
      const rw = w * (0.303 + 0.156 * (1 - Math.exp(-power('cloth') * 0.45)));
      const top = h * 0.175 + (1 - build) * h * 0.33,
        height = Math.max(2, deck - top);
      c.setTransform(d, 0, 0, d, 0, 0);
      c.fillStyle = wash(
        c,
        h,
        lit ? ['#15142a', '#31546c', '#131123', '#19101b'] : ['#291021', '#77312f', '#2c101d', '#180f19']
      );
      c.fillRect(0, 0, w, h);
      const glow = c.createRadialGradient(mid, deck, 0, mid, deck, w * 0.59);
      glow.addColorStop(0, lit ? '#f9cc7a' : '#ffa537');
      glow.addColorStop(1, '#ed6c3700');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, deck);
      for (let i = -2; i < 22; i++) {
        const x = ((i - travel * 2) * w) / 18,
          y = deck - h * (0.06 + 0.08 * (1 + Math.sin(i * 17)));
        c.fillStyle = lit ? '#17233b99' : '#5a2024a6';
        c.fillRect(x, y, w * 0.054, deck - y);
        c.beginPath();
        c.moveTo(x - w * 0.009, y);
        c.lineTo(x + w * 0.02, y - h * 0.036);
        c.lineTo(x + w * 0.058, y);
        c.fill();
        c.fillStyle = '#ffc977aa';
        c.fillRect(x + w * 0.01, y + h * 0.012, w * 0.011, h * 0.019);
      }
      c.fillStyle = wash(c, h, ['#907348', '#341a21', '#1d1019', '#2a1320']);
      c.fillRect(0, deck, w, h);
      for (let i = 0; i < 9; i++) {
        const y = deck + i * h * 0.054;
        line(c, 0, y, w, y, ink, 2);
        line(c, 0, y + 2, w, y + 2, '#ffd27530', 1);
        for (let j = 0; j < 3; j++)
          line(
            c,
            w * (j * 0.39 + 0.15 * (i % 2)),
            y,
            w * (j * 0.39 + 0.15 * (i % 2)),
            y + h * 0.054,
            '#0c0b1480',
            1.2
          );
      }
      // The take feeds through two spools under the stage. The moving
      // needle reads the same sample as the hand on the cloth.
      const spool = Math.min(h * 0.055, w * 0.058),
        track = h * 0.785;
      const strip = lit ? '#56777b' : '#92533a',
        stroke = lit ? '#8ec1b4' : '#eaa762';
      for (const x of [w * 0.105, w * 0.895]) {
        c.save();
        c.translate(x, track);
        c.rotate(still ? 0 : t * 0.54);
        oval(c, 0, 0, spool, spool, ink);
        oval(c, 0, 0, spool * 0.9, spool * 0.9, strip);
        for (let j = 0; j < 6; j++) {
          c.rotate(Math.PI / 3);
          oval(c, 0, 0.57 * spool, 0.2 * spool, 0.23 * spool, ink);
        }
        oval(c, 0, 0, spool * 0.2, spool * 0.2, stroke);
        star(c, 0, 0, spool * 0.16, ink);
        c.restore();
      }
      const tape = g.copy.path,
        size = tape.length;
      const read = g.phase === 'copy' ? g.t : g.phase === 'handoff' ? 0 : size - 1;
      const center = track - spool * 0.19;
      c.fillStyle = '#150e18aa';
      c.fillRect(w * 0.17, center - spool * 0.72, w * 0.66, spool * 1.44);
      for (const sign of [-1, 1]) {
        line(c, w * 0.105, center + sign * spool * 0.72, w * 0.895, center + sign * spool * 0.72, strip, 1);
        for (let i = 0; i < 26; i++) {
          const x = w * (0.18 + 0.0255 * i);
          line(c, x, center + sign * spool * 0.57, x + spool * 0.15, center + sign * spool * 0.57, strip, 1.25);
        }
      }
      c.strokeStyle = stroke;
      c.lineWidth = 1.3;
      c.beginPath();
      for (let i = 0; i <= 180; i++) {
        const j = Math.floor(((size - 1) * i) / 180);
        const y = center + spool * 0.45 * clamp(tape[j][3], -1, 1);
        c.lineTo(w * (0.17 + (0.66 * i) / 180), y);
      }
      c.stroke();
      const needle = w * (0.17 + (0.66 * read) / Math.max(1, size - 1));
      line(c, needle, center - 0.82 * spool, needle, center + 0.82 * spool, '#ffebaa', 2);
      star(c, needle, center, spool * 0.18, '#fff6bd');
      // Linen, rigging and two brass rollers.
      const left = mid - rw / 2;
      c.fillStyle = wash(c, deck, ['#ad4524', '#ffdf98', lit ? '#f6e7ba' : '#ffd679']);
      c.fillRect(left, top, rw, height);
      for (let i = 0; i < rw; i += 3) line(c, left + i, top, left + i + 1, deck, '#af773325', 0.7);
      for (const x of [left, left + rw]) {
        line(c, x, 0, x, deck, '#38171c', 3);
        line(c, x, top, x, deck, gold, 2);
        line(c, x + 5, top, x + 5, deck, '#7535247a', 1);
      }
      for (const y of [top, deck]) {
        line(c, left - r * 0.3, y, left + rw + r * 0.3, y, ink, r * 0.25);
        line(c, left - r * 0.32, y - r * 0.04, left + rw + r * 0.32, y - r * 0.04, gold, 1.4);
        for (const x of [left - r * 0.35, left + rw + r * 0.35]) oval(c, x, y, r * 0.16, r * 0.18, gold);
      }
      // Light travels across the backstage section into the cloth.
      const lean = flame(g.set, g.t) / 2.25;
      const py = deck - 2 * r,
        reach = (0.055 + 0.12 * light) * h;
      c.fillStyle = lit ? '#fee69866' : '#ffe59e55';
      c.beginPath();
      c.moveTo(lamp, py - r * 0.6);
      c.lineTo(mid, deck - 0.155 * h - reach);
      c.lineTo(mid, deck - 0.155 * h + reach);
      c.fill();
      if (build > 0.12) {
        c.save();
        c.globalAlpha = build;
        thumb(c, { x: left, y: top, w: rw, h: height, lit }, g, cast);
        c.restore();
      }
      cast.lamp(c, lamp, py, r * (0.86 + 0.14 * light), lean, t, still);
      for (let i = 0; i < Math.min(4, power('wicks')); i++)
        cast.lamp(c, lamp + (i % 2 ? 1 : -1) * r * (0.52 + 0.21 * i), deck - r * 0.9, r * 0.44, lean, t, still);
      const n = Math.min(16, 1 + power('seats') * 3 + s.tours);
      for (let row = 0; row < 4; row++) {
        const y = deck - (row * 0.042 + 0.011) * h;
        line(c, w * 0.714, y, w * 0.924, y, ink, 6);
        line(c, w * 0.714, y - 3, w * 0.924, y - 3, '#d88747', 2);
      }
      c.save();
      c.translate(w * 0.75, deck - r * 0.78);
      cast.crowd(c, 0, 0, Math.min(w * 0.032, h * 0.022), n, t * 1.4);
      c.restore();
      // Nell leans forward for a bow. Paper scraps shower the audience.
      c.save();
      c.translate(w * 0.292, deck);
      c.rotate(-bow * 0.72);
      c.scale(-1, 1);
      cast.nell(c, 0, -r * 2, r * 0.56, 0, lit);
      c.restore();
      if (bow || moment === 'open' || moment === 'school')
        for (let i = 0; i < 31; i++) {
          star(
            c,
            w * (0.15 + ((i * 37) % 71) / 100),
            h * (0.12 + 0.4 * ((age * (still ? 0 : 0.52) + i * 0.071) % 1)),
            r * (i % 2 ? 0.1 : 0.16),
            '#ffed9a',
            t + i
          );
        }
      if (travel) trunk(c, w * (0.1 + 0.75 * clamp(age / 2)), deck - r * 0.71, r * 1.3);
      if (s.encores) {
        c.save();
        c.globalAlpha = 0.55;
        const y = h * 0.237;
        line(c, w * 0.22, 0, w * 0.22, y, '#2b1420', 2);
        cast.bird(c, w * 0.22, y, r * 0.86, -0.2, lit);
        if (s.tours) {
          line(c, w * 0.74, 0, w * 0.74, y, ink, 2);
          cast.fox(c, w * 0.71, y, r * 0.52, 0.5, lit);
        }
        c.restore();
      }
      if (s.apprentices) {
        for (const [i, key] of ['wicks', 'cloth', 'seats'].entries()) {
          const n = s.places[key];
          for (let j = 0; j < n; j++) {
            const x = w * (0.18 + i * 0.32) + (j - (n - 1) / 2) * Math.min(r * 0.61, (w * 0.2) / n);
            cast.hand(c, x, deck - r * 0.23, r * 0.4, -0.75, lit);
          }
        }
      }
      wings(c, w, h, lit);
      if (moment === 'away')
        for (let i = 0; i < 17; i++) {
          const u = (i * 0.071 + age * (still ? 0 : 0.46)) % 1;
          star(c, w * (0.2 + u * 0.6), deck - Math.sin(Math.PI * u) * h * 0.3, 3 + (i % 5), gold);
        }
      if (drag) cast.hand(c, drag.x, drag.y, 30, -0.45, lit);
    },
  };
}
