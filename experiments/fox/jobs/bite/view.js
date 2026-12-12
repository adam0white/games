import { dropTrace } from '../../transfer.js';
import { foxRig, hang, litBite, tent } from './c.js';
import * as cast from '../../cast/index.js';
import { clamp, smooth, falling } from './drops.js';
import { backdrop, board, ink, cream, gold, rust, teal } from './tent.js';
export { captions } from './text.js';
import { aligned as inRing, signal, captions } from './text.js';

const { star, line, oval, cut } = cast;
const turn = 2 * Math.PI;
const mix = (a, b, f) => a + (b - a) * f;
function arc(c, x, y, r, color, width, from = -0.25, fraction = 1) {
  c.beginPath();
  c.arc(x, y, r, from * turn, (from + fraction) * turn);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function glow(c, x, y, r, color) {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, '#ffcf6000');
  oval(c, x, y, r, r, light);
}
function label(c, text, x, y, font, color, max, align = 'center') {
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.font = 'bold ' + Math.max(13, font) + 'px Georgia, serif';
  c.fillText(text, x, y, max);
}

function pose(g, w, h, lit, reduced) {
  const { t, d, head, lift, hit } = g;
  const x = head.x * w, y = head.y * h;
  const dir = d.x <= 0.5 ? 1 : -1;
  const r = Math.min(0.145 * w, 0.149 * h);
  const fall = clamp((t - d.release) / (d.hit - d.release));
  const shut = lift === null ? 0 : smooth((t - lift) / (reduced ? 4 : 15));
  const missed = g.miss;
  const tear = ['still', 'skid', 'fast', 'slow'].includes(hit?.cause);
  const roll = missed ? 0 : shut;
  const since = Math.max(0, t - d.hit);
  const loose = missed && !hit?.cause ? Math.max(0, t - (lift ?? d.close + d.tolerance)) : since;
  const rock = reduced ? 0 : hit && !missed ? Math.sin(since / 4) * Math.exp(-since / 10) * 0.05 : 0;
  const radius = r * (lit && !reduced ? 0.59 + 0.11 * (1 - fall) : 0.59);
  let mx = g.moon.x * w, my = g.moon.y * h;
  if (hit && !missed) {
    // Settle in the jaw, then slide into the stitched pocket as it shuts.
    const caught = smooth(since / 9);
    mx = mix(mx, x + dir * r * 1.43 * roll, caught);
    my = mix(my, y + r * (rock + roll * 0.72), caught);
  } else if (hit && !tear) {
    mx -= dir * r * 0.046 * loose;
    my += r * (0.0018 * loose ** 2 - 0.032 * loose);
  }
  return { x, y, dir, r, mx, my, radius, fall, shut, missed, tear, since, roll, rock };
}

// The mouth of the shared puppet opens to the left of its head hinge.
// Keep that opening at (x, y), independent of the side the fox faces.
function fox(c, g, p, h, lit, company, small, set) {
  const { x, y, r, dir, shut, roll, rock } = p;
  c.save();
  c.translate(x, y);
  c.scale(dir, 1);
  const pin = r * 0.97, grip = Math.min(h * 0.9 - y, 2.56 * r);
  if (set) foxRig(set, g, p, h, grip);
  else {
    company.rod(c, pin, 0.84*r, 0.34*r, grip, r * 0.82);
    company.rod(c, -0.31*r, 0.54*r, 0.19*r, grip, r * 0.41);
    c.save();
    c.rotate(rock);
    company.fox(c, r * 0.11, r * 0.28, r, 1.15 * (1 - shut), lit);
    c.restore();
  }
  if (!small) {
    if (roll > 0 && g.d.final) {
      glow(c, r * 1.43, r * 0.72, r * 0.9 * roll, '#ffbd62ae');
      c.save();
      c.globalAlpha = roll;
      c.setLineDash([3, 3]);
      arc(c, r * 1.48, r * 0.67, r * 0.43, gold, 1.5, -0.06, 0.62);
      c.restore();
      // On the last bite a second light reveals the pocket. The same
      // little sleeping face is still whole behind the teeth.
      const reveal = smooth((g.t - g.lift - 13) / 18);
      if (reveal) {
        c.save();
        c.globalAlpha = reveal;
        company.moon(c, 1.43*r, 0.68*r, r * 0.34, -0.36, lit);
        c.restore();
      }
      star(c, 1.43*r, 0.72*r, r * 0.26 * roll * (1 - reveal), cream);
    }
    if (g.copy && !set) {
      line(c, 0.32*r, grip, 2.28*r, h - y, ink, r * 0.4);
    }
  }
  if (!set) company.hand(c, 0.25*r, grip, r * (g.copy ? 1.15 : 1.36), 0.07 + 0.17*shut, lit);
  c.restore();
}

function paper(c, g, p, lit, reduced, company, small, set) {
  const { mx, my, radius: r, roll, tear, since, dir, fall } = p;
  if (tear) {
    const k = reduced ? 5 : Math.min(32, since);
    for (const sign of [-1, 1]) {
      c.save();
      c.translate(mx + sign * (0.08 + 0.038 * k) * r, my + (0.0022*k*k - 0.038*k) * r);
      c.rotate(sign * k * 0.035);
      c.scale(sign * r, r);
      cut(c, 'M0 -1 A1 1 0 0 1 0 1 L.14 .52 -.12 .24 .11 -.18 -.08 -.45Z', cream, ink, 0.054);
      c.restore();
    }
    return;
  }
  if (roll >= 1) return;
  c.save();
  c.globalAlpha = 1 - roll;
  const size = r * (1 - 0.62 * roll);
  const angle = dir * (0.08 - 0.22 * fall + roll * 0.78);
  if (set) set.paper('moon', 'moon', mx, my, size, .176 + .04 * (1 - fall), angle, { opacity: 1 - roll });
  else {
    if (!small) glow(c, mx, my, size * 2.05, '#fff8c6d1');
    company.moon(c, mx, my, size, angle, lit);
  }
  c.restore();
}

// The real moon is whole. Scraps take the opposite route.
function scraps(c, g, w, h, r, reduced) {
  const { d, t } = g;
  if(d.figure==='twin' && t<d.hit) {
    const second=falling(d,t+15);
    c.save();c.globalAlpha=.53;cast.moon(c,(1-second.x)*w,second.y*h,r*.40,0,false);c.restore();
  }
  if (d.cue !== 'fragments') return;
  for (let i = 0; i < 3; i++) {
    const k = clamp((t - d.release + 20 - i * 17) / (d.hit - d.release + 46));
    const x = mix(1 - d.from, 1 - d.x, k) + Math.sin(k * 9 + i) * 0.061;
    const y = 0.18 + 0.089 * i + 0.63 * k ** 2;
    c.save();
    c.translate(x*w, y*h);
    c.rotate(i + (reduced ? 0 : k * 5));
    c.scale(r * 0.4, r * 0.4);
    cut(c, 'M0 -1 A1 1 0 0 1 .66 .75 L.12 .22 .32 -.26 -.29 -.28Z', '#ffefb9', '#603220', 0.055);
    c.restore();
  }
}

function thread(c, g, w, h, p, lit, time, set) {
  const { d, t } = g;
  const scale = p.r * 0.46, side = d.from <= 0.5 ? 1 : -1;
  const loose = smooth((t - d.release) / 42);
  const x = d.from*w + side * (p.radius + scale * (1.2 + loose * 0.6));
  const y = d.top*h - scale * (0.24 + loose * 0.45);
  if (!set) line(c, x, h*0.08, x, y, '#4c2528a6', 1.4);
  if (t < d.release) {
    const tip = d.from*w;
    if (set) set.bar('moon thread', tip, h*.079, tip, d.top*h, 1.6, .166);
    else line(c, tip, h*0.079, tip, d.top*h, ink, 1.6);
    const count = d.cue === 'double' ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const f = clamp((t - d.release + (count - i) * 36) / 36);
      star(c, tip, mix(0.079, d.top, f) * h, scale * 0.31, ink);
      star(c, tip, mix(0.079, d.top, f) * h, scale * 0.19, gold);
    }
  }
  const angle = -0.15 + 0.27 * smooth((t - d.release + 18) / 18);
  const wing = Math.sin(time * 4.4) * 0.16;
  if (set) return hang(set, h, x, y, side, scale, angle, wing);
  c.save();
  c.translate(x, y);
  c.scale(side, 1);
  c.rotate(angle);
  cast.bird(c, 0, 0, scale, wing, lit);
  c.restore();
}

function marks(c, g, w, h, p, reduced) {
  const { t, d, target, lift, hit } = g;
  const q = p.r * 0.75, x = target.x * w, y = target.y * h;
  const aligned = inRing(g);
  c.save();
  c.lineCap = 'round';
  if (hit?.cause && hit.cause !== 'early') {
    // The recorded contact stays put even if the jaw moves after impact.
    const u = d.x*w, v = d.contactY*h;
    const a = u+hit.dx*w, b = v+hit.dy*h;
    line(c,u,v,a,b,rust,3);
    arc(c,u,v,q,cream,5);
    arc(c,u,v,q,teal,2.5);
    for (const sign of [-1,1]) line(c,a-6,b-6*sign,a+6,b+6*sign,rust,4);
  }
  if (!hit && lift === null) {
    if (g.mode === 'learn' && g.cue === 'aim' && !aligned)
      line(c,p.x,p.y,x,y,rust,2);
    c.setLineDash([5, 5]);
    arc(c, x, y, q, ink, 5);
    arc(c, x, y, q, cream, 2.5);
    c.setLineDash([]);
    star(c, x, y, q * 0.26, aligned ? teal : ink);
    star(c, x, y, q * 0.13, cream);
    // A small cup stays attached to the jaw. The arrows move at the
    // speed of this paper, a visible head start before the ring follows.
    arc(c, p.x, p.y, q * 0.89, ink, 6, 0.065, 0.37);
    arc(c, p.x, p.y, q * 0.89, aligned ? '#84f7cc' : gold, 3, 0.065, 0.37);
    if (t >= d.hit - d.lead) {
      const k = (t - d.hit + d.lead) * d.speed;
      if (g.mode === 'learn') {
        const stop = d.contactY*h;
        line(c,x,y,x,stop,teal,2);
        arc(c,x,stop,q*.29,cream,6);
        arc(c,x,stop,q*.29,teal,3);
      }
      const v = (d.y + (reduced ? 0.08 : k)) * h;
      for (const side of [-1, 1]) {
        const u = x + side * q * 1.19;
        line(c, u, d.y * h, u, v, teal, 2);
        for (const sign of [-1, 1]) line(c, u + sign * q * 0.21, v - 0.15 * q, u, v + 0.1*q, teal, 4);
      }
    }
  }
  if (hit && !hit.cause && lift === null) {
    const k = clamp((t - d.hit) / (d.close - d.hit));
    arc(c, p.x, p.y, q, ink, 8);
    arc(c, p.x, p.y, q, k === 1 ? '#90ffca' : cream, 4.5, -0.25, k);
    // A player who reacts late can start lifting at the smaller star,
    // 300 ms before the ring fills. It is the mark named by the card.
    const a = turn * (0.75 - 18 / (d.close - d.hit));
    const u = p.x + q * Math.cos(a), v = p.y + q * Math.sin(a);
    star(c, u, v, q * 0.18, ink);
    star(c, u, v, q * 0.13, gold);
    star(c, p.x, p.y - q, q * 0.24, gold);
  }
  c.restore();
}

function pennant(c, text, x, y, size, color) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  cut(c, 'M-2.37 -.83 H2.37 L2.13 0 2.37 .83 H-2.37 L-2.13 0Z', color, gold, 0.063);
  c.restore();
  label(c, text, x, y, size, cream, 3.94 * size);
}

function lettering(c, g, p, w, h, standalone) {
  const { d } = g;
  const size = clamp(h * 0.027, 14, 21);
  const x = clamp(p.x, 2.5 * size, w - 2.5 * size);
  const y = Math.min(0.885*h, p.y + p.r * 1.43);
  const signalKey = signal(g);
  const {line, flag, tag, forecast} = captions(g,standalone);
  const bad = ['torn','early','late','wide','high','low','spill'].includes(signalKey);
  if (!g.focus) {
  pennant(c, flag, x, y, size, bad ? rust : ['caught', 'lift', 'align'].includes(signalKey) ? teal : ink);
  label(c, forecast, w*0.046, h*0.041, size, cream, w*0.67, 'left');
  label(c, tag, w*0.95, h*0.041, size, gold, w*0.21, 'right');
  }
  if (!standalone || g.bank || g.copy || d.final && !g.t) {
    c.fillStyle = '#201221ce';
    c.fillRect(0, h*0.92, w, h*0.08);
    label(c, line, w/2, h*0.96, size, cream, w*0.94);
  }
}

function scene(c, g, t, w, h, lit, reduced, standalone, frame) {
  const time = reduced ? 0 : t;
  const p = pose(g, w, h, lit, reduced);
  if (lit) {
    const x = w * 0.34 + p.r * 0.21 * Math.sin(time * 1.87);
    glow(c, x, h * 0.61, h * 0.55, '#fff4a176');
  }
  if (frame) tent(frame, g, p, time, reduced);
  else board(c, g, w, h, p.r);
  thread(c, g, w, h, p, lit, time, frame?.set);
  scraps(c, g, w, h, p.r, reduced);
  if (g.thread) dropTrace(c, g, w, h, reduced, falling);
  if (g.t < g.d.hit) {
    for (let i = 1; i < 16; i++) {
      const k = g.d.release + (g.d.hit - g.d.release) * i / 16;
      if (k < g.t) continue;
      const b = falling(g.d, k);
      oval(c, w*b.x, h*b.y, 2.1, 2.1, '#592631bb');
    }
  }
  if (g.mode === 'production' && g.phase === 'hold' && !g.hit) {
    // Show the pull on the long rod while the fox is still rising.
    const u = clamp(g.hand.x + g.slide, 0.12, 0.88) * w;
    const v = clamp(g.hand.y, 0.38, g.d.rail) * h;
    if (Math.hypot(u - p.x, v - p.y) > p.r * 0.28) {
      line(c, p.x, p.y, u, v, '#5a282b9c', 2);
      oval(c, u, v, 5, 5, ink);
      oval(c, u, v, 3, 3, cream);
    }
  }
  fox(c, g, p, h, lit, cast, false, frame?.set);
  paper(c, g, p, lit, reduced, cast, false, frame?.set);
  if (p.roll > 0 && !reduced) {
    const v = clamp((g.t - g.lift) / 32);
    for (let i = 0; i < 7; i++) {
      const a = (i + 0.33) * turn / 7;
      star(c, p.x + p.r * (1.43*p.dir + v * Math.cos(a)), p.y + p.r * (0.72 + v * Math.sin(a)),
        p.r * 0.15 * Math.sin(v * Math.PI), cream, a);
    }
  }
  marks(c, g, w, h, p, reduced);
  lettering(c, g, p, w, h, standalone);
}

function scoreSound(sound) {
  let previous;
  return g => {
    const t = previous && previous.index === g.index && previous.t <= g.t ? previous.t : g.t;
    const passed = at => t < at && g.t >= at;
    if (passed(g.d.release)) sound.paper?.();
    if (passed(g.d.hit - g.d.lead)) sound.note?.(3 - g.d.weight);
    if (passed(g.d.hit)) {
      if (g.hit?.cause) sound.paper?.();
      else sound.knock?.();
    }
    if (!g.hit?.cause && passed(g.d.close) && g.lift === null) sound.note?.(3);
    if (g.lift !== null && previous?.lift == null && previous?.index === g.index) {
      if (g.hit && !g.miss) {
        if (g.d.final) sound.echo?.();
        else sound.knock?.(true);
      } else sound.gust?.();
    }
    previous = { index: g.index, t: g.t, lift: g.lift };
  };
}

export function mountC(canvas, { motion = 'full', sound = {}, standalone = false } = {}, createRenderer) {
  return litBite(canvas, motion === 'reduced', standalone, scene, scoreSound(sound), createRenderer);
}

export function mount(canvas, { look = 'a', motion = 'full', sound = {}, standalone = false } = {}) {
  if (look === 'c') return mountC(canvas, { motion, sound, standalone });
  const c = canvas.getContext('2d', { alpha: false });
  if (!c) throw Error('No canvas');
  const lit = look === 'b', reduced = motion === 'reduced';
  const cues = scoreSound(sound);
  let w, h, sheet, density;
  function resize() {
    w = Math.max(canvas.clientWidth, 1);
    h = Math.max(canvas.clientHeight, 1);
    density = Math.min(2, globalThis.devicePixelRatio || 1, Math.sqrt(1700000 / (w*h)));
    canvas.width = Math.round(w*density);
    canvas.height = Math.round(h*density);
    sheet = backdrop(w, h, Math.min(w * 0.145, h * 0.149), lit, density);
  }
  resize();
  return {
    resize,
    draw(g, t = 0) {
      if (!sheet || c.isContextLost?.()) return false;
      c.setTransform(density, 0, 0, density, 0, 0);
      c.drawImage(sheet, 0, 0, w, h);
      scene(c, g, t, w, h, lit, reduced, standalone);
      cues(g);
      return true;
    },
    dispose() { sheet = null; },
  };
}

export function thumb(c, { x, y, w, h, lit = false }, g, company = cast) {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.translate(x, y);
  const p = pose(g, w, h, lit, true);
  fox(c, g, p, h, lit, company, true);
  paper(c, g, p, lit, true, company, true);
  c.restore();
}
