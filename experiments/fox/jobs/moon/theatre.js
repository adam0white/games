import { windowAt, clamp, wind, flame, echoedAt, IMPACT, HANDOFF, REVEAL } from './lesson.js';
import { sprite, oval, line, star, random } from '../../cast/paper.js';
import { chalk, marks, review, compare, ghost, count, swing, fist } from './marks.js';
import { candle, cloth, windowScene } from '../../cast/room.js';

const tau = 2 * Math.PI;
const ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
const mix = (a, b, f) => a + (b - a) * f;
const ink = '#2b141a';
export const radius = (w, h) => Math.min(w * 0.068, h * 0.063);
const rng = random(88);
const motes = Array.from({ length: 54 }, () => [rng(), rng(), rng(), rng()]);

function pose({ g, title, reduced }, t, w, h, r) {
  const { phase, set, copy, current } = g;
  const time = reduced ? 0 : t;
  const review = !title && (phase === 'practice' || phase === 'score');
  const falling = !title && ['drop', 'echo'].includes(phase);
  const performing = !title && ['ready', 'hold', 'copy'].includes(phase);
  const transfer = title ? 0 : phase === 'handoff' ? ease(g.t / HANDOFF) : copy ? 1 : 0;
  const take = copy || current;
  const frame = performing ? g.t : falling || review ? take.path.length - 1 : 0;
  const elapsed = falling ? (phase === 'drop' ? g.t : 72) : 0;
  const path = copy ? copy.path : g.path;
  const x = path[frame]?.[3] ?? 0, drift = clamp(x, -4.55, 4.55);
  const marker = w * 0.54 + r * windowAt(set, frame), height = (title ? 0.419 : review ? 0.405 : 0.37) * h;
  const mouth = h * (title ? 0.642 : 0.656);
  const air = wind(set, frame), forecast = flame(set, frame);
  const lean = title ? 0.17 * Math.sin(time * 1.8) : forecast / 2.25;
  const since = frame + elapsed - set.first;
  const knocking = performing || (phase === 'drop' && !title && elapsed < IMPACT)
    ? swing(set, frame + elapsed) : null;
  const tap = knocking?.impact ?? 0;
  const echo = !title && phase === 'echo' ? g.t - echoedAt(g) : -1;
  const opening = !title && set.step && (performing || falling) ?
    ease((frame - set.first + 10) / (set.third - set.first)) : 0;
  let jaw = review ? (take.caught ? 1 : 0.24) : opening * 0.86 + tap * 0.12;
  let mx = marker + drift * r, my = height, scale = 1, reach = 0;
  const missX = d => -1.82 + clamp(d * 0.32, -0.86, 0.86);
  if (title) {
    mx = w/2 + .18*r*Math.sin(time*.9);
    my=h*.483;scale=1.82;
    my += 0.12 * r * Math.cos(time * 1.4);
  } else if (phase === 'handoff') {
    const landed = current.caught;
    mx = marker + r * (1 - transfer) * (landed ? 1.6 : missX(current.path.at(-1)[3]));
    my = mix(mouth + r * (landed ? 1.55 : 0.81), height, transfer);
    scale = mix(landed ? 0.43 : 0.77, 1, transfer);
  } else if (falling) {
    const down = clamp(elapsed / IMPACT), bounce = clamp((elapsed - IMPACT) / 38);
    const hit = take.caught;
    const offset = clamp(drift * 0.32, -0.86, 0.86);
    const destX = marker + (hit ? 0.28 : -0.1 + offset) * r;
    mx = mix(mx, destX, down ** 2);
    my = mix(height, mouth - r * (hit ? 0 : 1.58), down ** 2);
    if (hit) {
      scale = 1 - 0.57 * down ** 3;
      mx += ease(bounce) * 1.32 * r;
      my += ease(bounce) * 1.55 * r;
      jaw = mix(jaw, 1, down) * (1 - ease(bounce * 2));
    } else {
      jaw *= 1 - down;
      reach = offset * ease(down) * (1 - ease(bounce));
      mx -= bounce * 1.72 * r;
      my += (bounce * 2.39 - 1.57 * Math.sin(bounce * Math.PI)) * r;
      scale = 1 - 0.23 * bounce;
    }
  }
  return { marker, height, mouth, time, transfer, tap, echo, jaw, mx, my, scale, drift, air,
    lean, performing, falling, elapsed, reach, review, swing: knocking, since, caught: take?.caught, progress: clamp(frame / (set.third ?? set.first)) };
}

// Distance from cloth z is a fraction of the candle-to-cloth distance.
// Stage positions are authored on the cloth. Each rod is set back along
// its projection ray so its centre stays playable as its depth changes.
export function project(z, flameX, flameY, sourceRadius) {
  const m = 1 / (1 - z);
  return { m, x: (1 - m) * flameX, y: (1 - m) * flameY, blur: (m - 1) * sourceRadius };
}
const pieces = ['head', 'body', 'tail', 'jaw', 'nell', 'hand', 'moon'];

export function theatre(lit) {
  let canvas, c, backdrop, w, h, r, dpr, cx, cy, front;
  const sprites = new Map();
  function sheet(name, z) {
    const key = name + z;
    if (!sprites.has(key)) {
      const projection = project(z, 0, 0, 29);
      const density = Math.max(0.62, r * dpr * projection.m / 100);
      sprites.set(key, sprite(name, density, projection.blur / projection.m, lit));
    }
    return sprites.get(key);
  }
  function resize(width = canvas.clientWidth, height = canvas.clientHeight) {
    w = Math.max(1, width);
    h = Math.max(1, height);
    r = radius(w, h);
    dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((lit ? 1050000 : 1650000) / (w * h)));
    cx = w * 0.54 - Math.min(w * 0.328, 6.5 * r);
    cy = Math.min(0.851 * h - 1.97 * r, 0.68 * h);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    backdrop = document.createElement('canvas');
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    const bg = backdrop.getContext('2d');
    bg.scale(dpr, dpr);
    cloth(bg, w, h, r, cx, cy, lit);
    sprites.clear();
    for (const name of pieces) sheet(name, 0);
    if (lit) {
      for (const name of ['head', 'jaw', 'body', 'tail']) {
        for (let i = 1; i <= 3; i++) sheet(name, i * 0.065);
      }
      for (let i = 1; i <= 6; i++) sheet('moon', i * 0.05);
    }
  }
  function draw(state, t) {
    const { g, reduced, title } = state;
    front = null;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!title && (g.phase === 'window' || g.phase === 'end')) {
      windowScene(c, w, h, g.phase === 'window' ? g.t : REVEAL, reduced, reduced ? 0 : t);
      return 0;
    }
    const p = pose(state, t, w, h, r);
    const { time, marker, mouth, mx, my, jaw, transfer, echo, tap } = p;
    const flicker = reduced ? 0 : Math.sin(12 * time) + 0.66 * Math.sin(21 * time);
    const flameX = (p.lean * 0.78 + flicker * 0.135) * r, flameY = r * flicker * 0.13;
    // Seat the puppet on the cloth in calm air. Its rod tilts backwards
    // in a push. A shared depth and origin keep the jaw hinge attached.
    const swell = reduced || p.review ? 0 : title ? 0.12 + 0.08 * Math.sin(time * 1.82) :
      clamp(Math.abs(p.air) / 2.9 + Math.abs(p.drift) / 3.6);
    const moonZ = lit ? 0.30 * swell * (1 - clamp(p.elapsed / IMPACT)) : 0;
    const foxZ = lit ? 0.195 * (reduced || p.review ? 0 : clamp(swell * 0.76 + 0.16 * (1 - Math.cos(time * 2.3)))) * (1 - jaw) : 0;
    // The paper slides along a projection ray. Compensate the large
    // steady lean so only the small flame flicker can shift the aim.
    const moon = project(moonZ, r * flicker * 0.075, flameY * 0.65, 29);
    const fox = project(foxZ, flameX, flameY, 29);
    function shadow(name, x, y, angle = 0, scale = 1, ax = 0, ay = 0) {
      const room = name === 'nell' || name === 'hand';
      const z = room ? 0 : name === 'moon' ? moonZ : foxZ;
      const proj = room ? project(0, 0, 0, 0) : name === 'moon' ? moon : fox;
      const bucket = name === 'moon' ? 0.05 : 0.065;
      const img = sheet(name, Math.round(z / bucket) * bucket);
      c.save();
      c.translate(x + proj.x, y + proj.y);
      c.scale(scale * r / 100, scale * r / 100);
      c.scale(proj.m, proj.m);
      c.translate(ax, ay);
      c.rotate(angle);
      c.drawImage(img.sheet, img.x - ax, img.y - ay, img.w, img.h);
      c.restore();
    }
    c.drawImage(backdrop, 0, 0, w, h);
    c.fillStyle = 'rgba(94,22,12,' + (0.045 + 0.016 * flicker + 0.012 * Math.abs(p.lean)) + ')';
    c.fillRect(0, 0, w, h);
    if (lit) {
      const x = cx + flameX, y = cy - r + flameY;
      const light = c.createRadialGradient(x, y, r * 0.45, x, y, r * (6.2 + 0.24 * flicker));
      light.addColorStop(0, '#fffac9e8');
      light.addColorStop(0.39, '#ffbc498a');
      light.addColorStop(1, '#ff953000');
      c.fillStyle = light;
      c.fillRect(0, 0, w, h * 0.862);
    }
    if (!title && g.set.route) {
      const offset = windowAt(g.set, g.t);
      const unit = r * 4.6;
      const slide = ((reduced ? 0 : time * 0.16) + offset * .14) % 1;
      for (let i=-1; i<=w/unit+2; i++) {
        const x = (i-slide)*unit, y=h*.61 + r*Math.sin(i*3.9);
        c.fillStyle = lit ? '#34486c44' : '#82302244';
        c.fillRect(x,y,unit-.5,h-y);
        c.beginPath(); c.moveTo(x-r*.2,y); c.lineTo(x+unit*.4,y-r*1.3);
        c.lineTo(x+unit+r*.2,y); c.fill();
        for(let j=0;j<3;j++) {
          c.fillStyle = '#ffe6a363';
          c.fillRect(x+r*(.4+j*1.45),y+r*.36,r*.7,r*.93);
        }
      }
      const target=g.set.gusts.find(v=>v.arrive>=g.t);
      if (target && g.t>=target.start-45 && p.performing) {
        const x=w*.54+target.window*r;
        c.save();
        c.strokeStyle='#546250a0'; c.lineWidth=2;
        c.strokeRect(x-r*1.7,p.height-r*1.9,r*3.4,r*3.8);
        star(c,x,p.height-r*1.9,r*.24,'#154c45');
        c.restore();
      }
    }
    if (!reduced) for (const [u, v, speed, size] of motes) {
      const x = u * w + r * (0.4 * Math.sin(time * speed * 0.55 + v * 5) + 0.35 * p.air * size);
      const y = h * (1 - (v + time * (speed + 0.25) * 0.021) % 1);
      oval(c, x, y, 0.6 + size, 0.7 + size, '#ffffce96');
    }
    if (p.review) review(c, p, w, h, r, g.current, g.set);
    if (!lit && !title) candle(c, cx, cy, r, p.lean, time, reduced);
    // The moon rod slides out of the hinge on release. Nell's sleeve
    // crosses from the fox rod to that hinge during the handoff.
    const gripX = marker + r * 0.16 + transfer * 0.26 * r;
    const gripY = 0.81 * h;
    if (!title && !p.review && (!p.falling || p.elapsed < IMPACT)) {
      const leave = clamp(p.elapsed / IMPACT);
      const top = mx + moon.x, pin = my + moon.y;
      const end = top + (gripX - top) * (h - pin) / (gripY - pin);
      line(c, mix(top, end, leave), mix(pin, h, leave), end, h, '#422325', Math.max(3, r * 0.104));
      line(c, mix(top, end, leave) + 1, mix(pin, h, leave), end + 1, h, '#95502d', 0.85);
    }
    const fx = marker + p.reach * r;
    const foxX = fx + fox.x + 1.8 * r * fox.m;
    const foxY = mouth + fox.y + 1.7 * r * fox.m;
    if (!title && g.step) line(c, foxX, foxY, foxX + r * 0.75, h, ink, r * 0.13);
    const rock = reduced ? 0 : 0.038 * Math.sin(time * 1.8);
    const head = rock - 0.21 + jaw * 0.54 + 0.048 * p.drift * (1 - clamp(p.elapsed / IMPACT)) - tap * 0.1;
    if (!title && g.step) {
    shadow('tail', fx, mouth, rock * 2, 1, 243, 254);
    shadow('body', fx, mouth);
    shadow('jaw', fx, mouth, head - jaw * 1.44, 1, 86, 56);
    shadow('head', fx, mouth, head, 1, 86, 56);
    }
    function room() {
      if (title) return;
      if (lit) candle(c, cx, cy, r, p.lean, time, reduced);
      const edge = w - Math.min((lit ? 0.82 : 0.35) * r, w * 0.06);
      const faceY = h * 0.527 + rock * r;
      const childScale = Math.min(1.84, w / r * 0.077);
      if (p.swing) fist(c, p, w, h, r, reduced);
      line(c, edge + r * 0.48, faceY + childScale * 2 * r, edge, h, '#180f16', childScale * r * 1.65);
      shadow('nell', edge, faceY, rock * 0.48, childScale);
      const handX = mix(foxX + r * 0.15, gripX, transfer);
      line(c, edge + r, gripY + r * 0.55, handX + r * 0.75, gripY, '#211219', r * 0.45);
      shadow('hand', handX, gripY - Math.sin(Math.PI * transfer) * r * 0.15, 0.09);
    }
    if (!lit) room();
    if (!title && g.pupils && p.performing) {
      for (let i=0;i<5;i++) {
        const px=w*(.22+i*.14),py=h*.818;
        const pos=(g.path[Math.max(0,g.t-(reduced?0:i*2))]?.[3] || 0);
        const x=px+r*.21*pos;
        line(c,px,py,x,py-r,'#3b1c25',2);
        shadow('moon',x,py-r,0,.28);
        shadow('hand',px,py,-.14,.52);
      }
    }
    const glow = !p.falling || p.caught || echo >= 0;
    if (glow) {
      const halo = c.createRadialGradient(mx, my, 0, mx, my, 2.05 * r);
      halo.addColorStop(0, echo >= 0 ? '#fffecb' : '#fffbc283');
      halo.addColorStop(1, '#ffd57400');
      oval(c, mx, my, 2.1 * r, 2.1 * r, halo);
    }
    if (p.performing || p.review) chalk(c, p, r);
    const kick = echo >= 0 ? 1 - clamp(echo / 30) : 0;
    // As the jaw shuts, only the light inside the fox shows through.
    const swallowed = p.caught && p.falling ? ease((p.elapsed - IMPACT - 4) / 20) : 0;
    if (swallowed) {
      oval(c, mx, my, r * 0.28, r * 0.28, '#ffce77');
      star(c, mx, my, r * (0.22 + 0.33 * kick), '#fffaab');
    }
    if (swallowed < 1) {
      c.globalAlpha = 1 - swallowed;
      shadow('moon', mx, my, 0.14 * p.drift + rock, p.scale + (reduced ? 0 : kick * 0.16));
      c.globalAlpha = 1;
    }
    if (echo >= 0 || (p.falling && p.elapsed >= IMPACT && p.elapsed < IMPACT + 18)) {
      for (let j = 0; j < 9; j++) {
        const a = j * tau / 9, d = (p.scale + 0.27 + 0.52 * (reduced ? 0 : 1 - kick)) * r;
        star(c, mx + Math.cos(a) * d, my + Math.sin(a) * d, r * (0.09 + kick * 0.13), '#fff7ab', a);
      }
    }
    if (!title && g.phase === 'copy') ghost(c, p, r, g, moon.x, moon.y);
    if (p.performing || p.review) marks(c, p, r, g);
    function annotations() {
      const beatFrame = g.set.first + p.since;
      const onBeat = (p.performing && g.phase !== 'ready') ||
        (!title && g.phase === 'drop' && p.elapsed < IMPACT && p.swing);
      if (onBeat && g.step && beatFrame >= g.set.first - 120) count(c, w, h, r, g.set, beatFrame, reduced);
      if (!title && (g.phase === 'handoff' || g.phase === 'copy')) compare(c, w, h, g);
    }
    if (lit) front = () => { room(); annotations(); };
    else annotations();
    return reduced || p.review ? 0 : 0.21 + Math.abs(p.air) * 0.39;
  }
  return {
    init(target) { canvas = target; c = canvas.getContext('2d', { alpha: false }); },
    draw, resize,
    foreground(ctx) {
      const back = c;
      c = ctx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      front?.();
      c = back;
    },
    dispose() { sprites.clear(); front = backdrop = c = canvas = null; }
  };
}
