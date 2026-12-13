import { words as W } from '../../text.js';
import { breeze, windSign, expression } from '../../signals.js';
import { kitchenMarks, windowFaces, pressMoon } from '../../kitchen.js';
import { windowAt, clamp, correction, wind, flame, echoedAt, IMPACT, HANDOFF, REVEAL } from './lesson.js';
import { sprite, oval, line, star, random } from '../../cast/paper.js';
import { chalk, marks, stream, review, compare, ghost, count, swing, fist, introduce, strike, knockers } from './marks.js';
import { candle, cloth, windowScene, face } from '../../cast/room.js';

const tau = 2 * Math.PI;
const ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
const mix = (a, b, f) => a + (b - a) * f;
const ink = '#2b141a';
export const radius = (w, h) => Math.min(w * 0.068, h * 0.063);
const rng = random(88);
const motes = Array.from({ length: 54 }, () => [rng(), rng(), rng(), rng()]);

function pose({ g, title, reduced }, t, w, h, r, left, p) {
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
  const drift = path[frame]?.[3] ?? 0, hand = path[frame]?.[2] ?? 0;
  const marker = left + (w - left) * (review ? 0.5 : 0.54) + r * windowAt(set, frame);
  const height = (title ? 0.419 : review ? 0.502 : 0.37) * h;
  const mouth = h * (title ? 0.642 : review ? 0.786 : 0.656);
  const air = wind(set, frame), forecast = flame(set, frame);
  const lean = title ? 0.17 * Math.sin(time * 1.8) : performing ? windSign(set,frame) : forecast / 2.25;
  const since = frame + elapsed - set.first;
  const knocking = g.simple && (frame < set.first - 38 || g.guide && !set.tale) ? null : performing || (phase === 'drop' && !title && elapsed < IMPACT)
    ? swing(set, frame + elapsed, p.knock) : null;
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
  } else if (g.wait && phase === 'hold') {
    jaw = 1;
    if (!reduced) {
      mx += .064 * r * Math.sin(g.wait * .75);
      my += .035 * r * Math.cos(g.wait * .53);
    }
  } else if (g.guide==='show' && g.motion===4 && g.t>185) {
    const u = clamp((g.t-185)/18);
    my = mix(height,mouth,u*u);
    scale = 1-.65*u*u;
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
    if (take.held) {
      // Still on the stick. The teeth close on empty air.
      jaw = 1 - ease(elapsed / 8);
      reach = .72 * Math.sin(Math.PI * clamp(elapsed / 23));
      mx = marker + drift * r;
      my = height - reach * r;
    } else if (hit) {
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
  // Nell follows the landing with her head. A catch gets a nod.
  p.nod = !falling ? 0 : (take.caught ? 1 : -1) *
    Math.sin(Math.PI * clamp((elapsed - IMPACT) / 38));
  p.marker = marker;
  p.height = height;
  p.mouth = mouth;
  p.time = time;
  p.transfer = transfer;
  p.tap = tap;
  p.echo = echo;
  p.jaw = jaw;
  p.mx = mx;
  p.my = my;
  p.scale = scale;
  p.drift = drift;
  p.air = air;
  p.hand = hand;
  p.lean = lean;
  p.performing = performing;
  p.falling = falling;
  p.elapsed = take?.held ? 0 : elapsed;
  p.reach = reach;
  p.review = review;
  p.swing = knocking;
  p.since = since;
  p.caught = take?.caught;
  p.progress = clamp(frame / (set.third ?? set.first));
}

// Distance from cloth z is a fraction of the candle-to-cloth distance.
// Stage positions are authored on the cloth. Each rod is set back along
// its projection ray so its centre stays playable as its depth changes.
export function project(z, flameX, flameY, sourceRadius) {
  const m = 1 / (1 - z);
  return { m, x: (1 - m) * flameX, y: (1 - m) * flameY, blur: (m - 1) * sourceRadius };
}
const pieces = ['head', 'body', 'tail', 'jaw', 'nell', 'hand', 'moon'];

// Keep the whole canvas. Only the placement of props changes with the
// measured paper slip. Defaults cover a frame before layout is available.
export function composition(w, h, slip) {
  const side = slip ? slip.width < 0.5 * w && slip.left < 0.1 * w :
    (w >= 800 && w >= 1.2 * h) || w >= 1.5 * h;
  const left = side ? (slip?.right ?? w * 0.32) + 8 : 0;
  const height = side ? h : (slip?.top ?? h * 0.59) - 6;
  return { left, height, r: Math.min((w - left) * 0.063, height * 0.063) };
}

export function stagePose(state, t, w, fullHeight, out = { p: { knock: {} } }) {
  const { g, title } = state;
  const baseR = radius(w, fullHeight);
  const card = !title && ['practice', 'score', 'end'].includes(g.phase);
  const layout = card ? composition(w, fullHeight, state.slip) : null;
  const left = layout?.left ?? 0, h = layout?.height ?? fullHeight;
  const r = layout?.r ?? (g.copy && !title ? Math.min(baseR, w * 0.54 / (3.75 + Math.abs(g.current.path[g.current.peak][3]))) : baseR);
  const p = out.p;
  pose(state, t, w, h, r, left, p);
  p.candleX = p.review ? left + (w - left) * .18 : w * .54 - Math.min(w * .328, 6.5 * baseR);
  p.leftHand = state.leftHand && !p.review;
  if (p.leftHand) p.candleX = w - p.candleX;
  p.width = w;
  p.candleY = p.review ? h * .818 : Math.min(.851 * h - 1.97 * baseR, .68 * h);
  if (g.gifts >= 3) p.candleY -= .48 * r;
  if (g.wick && g.simple) p.candleY -= Math.min(3,g.wick)*.16*r;
  p.left = left;
  out.left = left;
  out.h = h;
  out.r = r;
  return out;
}

export function destination(c, g, p, w, r) {
  let target;
  for (const v of g.set.gusts) if (v.arrive >= g.t) { target = v; break; }
  if (target && !g.proud && !g.bank && g.t>=target.start-45 && p.performing) {
    const x=w*.54+target.window*r;
    c.save();
    c.strokeStyle='#546250a0'; c.lineWidth=2;
    c.strokeRect(x-r*1.7,p.height-r*1.9,r*3.4,r*3.8);
    star(c,x,p.height-r*1.9,r*.24,'#154c45');
    c.restore();
  }
}

export function dust(c, p, w, h, r, time = p.time) {
  for (const [u, v, speed, size] of motes) {
    const x = u * w + r * (0.4 * Math.sin(time * speed * 0.55 + v * 5) + 0.35 * p.air * size);
    const y = h * (1 - (v + time * (speed + 0.25) * 0.021) % 1);
    oval(c, x, y, 0.6 + size, 0.7 + size, '#ffffce96');
  }
}

export function annotate(c, { g, title, reduced }, p, w, h, r, moonFace, ghostFace) {
  const { time, marker } = p, gripY = .81 * h;
  const contact = p.performing || p.review;
  if (title && g.simple) return;
  if(g.debut && !title){
    const size=Math.min(w*.102,h*.074);
    const x=p.leftHand ? size*1.6 : w-size*1.6;
    const y=h*.6+(reduced?0:Math.sin(time*3)*size*.06);
    line(c,x,y+size,x,h,ink,size*1.9);
    face(c,x,y,size,12,time,false);
  }
  if (!title && !g.copy && g.phase === 'hold' && g.step) strike(c,g,w,h,r,reduced);
  if(!title && !g.copy && !g.proud && g.step && g.set.tale && (p.performing || g.phase==='drop' && g.t<=IMPACT))knockers(c,g,p,w,h,r,reduced);
  if (!title && g.eyes) {
    c.save(); c.translate(p.left,0);
    windowFaces(c,w-p.left,h,g.eyes,g.glow,reduced);
    if(p.review && !g.audienceOnCard){
      const x=(w-p.left)/2;
      c.fillStyle='#3d1827'; c.fillRect(x-43,1,86,18);
      c.fillStyle='#ffedbb';c.font='bold 13px Arial';c.textAlign='center';c.textBaseline='middle';
      c.fillText(W.listeners(g.eyes),x,10,80);
    }
    c.restore();
  }
  if (!title && !p.review && !g.set.calm && g.motion!==0 && p.performing) breeze(c,p,w,h,r,reduced);
  if (!title && (!g.guide || g.set.tale) && !(g.motion<3 && !g.set.tale)) expression(c,p,g,w,h,r,reduced);
  if(!title && g.phase==='hold' && g.set.tale && !g.copy && !g.example && !g.proud && g.t>=g.set.first){
    const near=Math.abs(p.drift)<.14;
    const side=p.mx>w*.5 ? -1 : 1;
    const x=clamp(p.mx+side*(1.7*r+49),52,w-52);
    const y=p.height-1.04*r;
    c.save();
    c.fillStyle=near?'#19564f':'#421b29';
    c.fillRect(x-48,y-12,96,24);
    c.fillStyle='#fff4c1';c.textAlign='center';c.textBaseline='middle';c.font='bold 15px Georgia';
    c.fillText(near?W.slider:p.drift>0?W.left:W.right,x,y,90);
    c.restore();
  }
  if (g.simple) {
    kitchenMarks(c,g,p,w,h,r,reduced);
    if (p.performing && !g.copy && g.phase === 'hold') {
      stream(c,{...p, lean:correction(p.drift)},r);
    }
    if (g.gifts >= 6 && p.performing) {
      c.save(); c.lineWidth=2; c.strokeStyle='#fff5bb';
      c.beginPath(); c.arc(p.mx,p.my,r,0,tau); c.stroke(); c.restore();
    }
    if (g.copy && g.phase==='copy') {
      const path = g.current.path;
      const error = path[Math.min(g.t,path.length-1)][3];
      const x = p.marker + r*(error-3.4);
      oval(c,x,p.height,r,r,'#fff5bf88');
      c.save();
      c.strokeStyle='#fff5cc'; c.lineWidth=2; c.setLineDash([5,4]);
      c.beginPath(); c.arc(x,p.height,r,0,tau); c.stroke(); c.restore();
    }
    if (contact) {
      if (p.performing) chalk(c,p,r);
      moonFace?.();
      if (g.phase === 'ready' && (g.set.tale === 1 || g.holdHint) && !g.path.length) pressMoon(c,p,r,reduced,h);
    }
    return;
  }
  if (contact) {
    if (moonFace) {
      chalk(c, p, r);
      moonFace();
    } else {
      c.save();
      c.beginPath();
      c.rect(0, 0, w, h);
      c.arc(p.mx, p.my, r, 0, tau);
      c.clip('evenodd');
      chalk(c, p, r);
      c.restore();
    }
    if (!p.review) stream(c, {...p, lean:correction(p.drift)}, r);
    if (!g.step && !g.path.length) {
      // A gust carries the outline away. The lower arrow brings
      // the grip back in the opposite direction, before first input.
      const sign = Math.sign(g.set.gusts[0].size);
      const u = reduced ? 1 : ease((1-Math.cos(time*2.8))/2);
      const aim = r*sign*(1.6+1.1*u);
      c.save();
      c.strokeStyle = '#713521a0';
      c.lineWidth = 2;
      c.setLineDash([6,4]);
      c.beginPath();
      c.arc(marker+aim,p.height,r,0,tau);
      c.stroke();
      c.restore();
      stream(c,{...p, lean:sign, height:p.height-3.85*r},r);
      stream(c,{...p, lean:-sign*1.25, height:gripY-r*3.35},r);
    }
    if(!g.hideGusts) marks(c, p, r, g);
  }
  if (!title && g.copy && ['copy', 'drop'].includes(g.phase)) ghost(c, p, r, g, w, h, ghostFace);
  const beatFrame = g.set.first + p.since;
  const onBeat = p.performing ||
    (!title && g.phase === 'drop' && p.elapsed < IMPACT && p.swing);
  if (onBeat && g.step && (g.copy || !p.performing || !g.set.tale && !g.set.route) && (g.phase!=='hold' || beatFrame<g.set.first)) count(c, w, h, r, g.set, beatFrame, reduced, g.phase !== 'ready');
  if (!title && g.phase === 'handoff') compare(c, w, h, g);
}

export function theatre(lit) {
  let canvas, c, backdrop, w, fullHeight, baseR, dpr, cx, cy, front;
  const sprites = new Map();
  function sheet(name, z) {
    const key = name + z;
    if (!sprites.has(key)) {
      const projection = project(z, 0, 0, 29);
      const density = Math.max(0.62, baseR * dpr * projection.m / 100);
      sprites.set(key, sprite(name, density, projection.blur / projection.m, lit));
    }
    return sprites.get(key);
  }
  function resize(width = canvas.clientWidth, height = canvas.clientHeight) {
    if (backdrop && width === w && height === fullHeight && dpr ===
      Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((lit ? 1050000 : 1650000) / (w * fullHeight)))) return;
    w = Math.max(1, width);
    const h = fullHeight = Math.max(1, height);
    const r = baseR = radius(w, h);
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
    const { left, h, r, p } = stagePose(state, t, w, fullHeight);
    front = null;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!title && (g.phase === 'window' || g.phase === 'end')) {
      windowScene(c, w, fullHeight, g.phase === 'window' ? g.t : REVEAL, reduced, reduced ? 0 : t, g, left, h);
      return 0;
    }
    const { time, marker, mouth, mx, my, jaw, transfer, echo, tap } = p;
    const flicker = reduced ? 0 : Math.sin(12 * time) + 0.66 * Math.sin(21 * time);
    const flameX = (p.lean * 0.78 + flicker * 0.135) * r, flameY = r * flicker * 0.13;
    // Seat the puppet on the cloth in calm air. Its rod tilts backwards
    // in a push. A shared depth and origin keep the jaw hinge attached.
    const swell = reduced || p.review ? 0 : title ? 0.63 + 0.31 * Math.sin(time * 1.82) :
      clamp(Math.abs(p.air) / 2.9 + Math.abs(p.drift) / 3.6);
    const contact = p.performing || p.review;
    const depth = p.falling ? Math.sin(Math.PI * clamp(p.elapsed / IMPACT)) :
      g.phase === 'handoff' && !title ? 1 - transfer : 1;
    const moonZ = lit && !contact ? 0.30 * swell * depth : 0;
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
    c.drawImage(backdrop, 0, 0, w, fullHeight);
    c.fillStyle = 'rgba(94,22,12,' + (0.045 + 0.016 * flicker + 0.012 * Math.abs(p.lean)) + ')';
    c.fillRect(0, 0, w, fullHeight);
    if (lit) {
      const x = p.candleX + flameX, y = p.candleY - r + flameY;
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
      destination(c, g, p, w, r);
    }
    if (!g.simple && !reduced) dust(c, p, w, h, r);
    if (!g.simple && p.review) review(c, p, w - left, h, r, g.current, g.set);
    const gripX = w * 0.54 + p.hand * r;
    const gripY = 0.81 * h;
    const fx = marker + p.reach * r;
    const foxX = fx + fox.x + 1.8 * r * fox.m;
    const foxY = mouth + fox.y + 1.7 * r * fox.m;
    if (!title && g.step && (g.set.tale ? !(g.motion < 3) || p.falling || p.review : g.motion !== 3)) line(c, foxX, foxY, foxX + r * 0.75, h, ink, r * 0.13);
    const rock = reduced ? 0 : 0.038 * Math.sin(time * 1.8);
    const head = rock - 0.21 + jaw * 0.54 + 0.048 * p.drift * (1 - clamp(p.elapsed / IMPACT)) - tap * 0.1;
    if (!title && g.step && (g.set.tale ? !(g.motion < 3) || p.falling || p.review : g.motion !== 3)) {
    shadow('tail', fx, mouth, rock * 2, 1, 243, 254);
    shadow('body', fx, mouth);
    shadow('jaw', fx, mouth, head - jaw * 1.44, 1, 86, 56);
    shadow('head', fx, mouth, head, 1, 86, 56);
    }
    function room() {
      if (title) return;
      if (p.review) {
        const base = p.candleY + r * 1.96;
        c.fillStyle = lit ? '#261a30' : '#49191c';
        c.fillRect(p.candleX - r * 1.49, base, 2.98 * r, fullHeight - base);
        line(c, p.candleX - r * 1.49, base, p.candleX + r * 1.49, base, '#dc884f', 2);
      }
      if (!g.set.calm && g.motion !== 0) candle(c, p.candleX, p.candleY, r, p.lean, time, reduced);
      const side = p.leftHand ? -1 : 1;
      const inset = Math.min((lit ? 0.82 : 0.35) * r, w * 0.06);
      const edge = p.leftHand ? inset : w - inset;
      const faceY = h * 0.527 + rock * r;
      const childScale = Math.min(1.84, w / r * 0.077);
      if (p.swing && !g.copy) fist(c, p, w, h, r, reduced);
      if (!g.debut && (!(g.motion < 3) || g.set.tale)) {
      line(c, edge + side * r * 0.48, faceY + childScale * 2 * r, edge, h, '#180f16', childScale * r * 1.65);
      c.save();
      c.translate(edge, faceY);
      c.scale(side, 1);
      shadow('nell', 0, 0, rock * 0.48 + (reduced ? 0 : .27 * p.nod), childScale);
      c.restore();
      }
      const top = mx + moon.x, pin = my + moon.y;
      const slope = (gripX - top) / Math.max(1, gripY - pin);
      const leave = clamp(p.elapsed / IMPACT);
      if (!p.review && leave < 1) {
        const bottom = mix(h * 0.867, h, leave);
        const end = gripX + (bottom - gripY) * slope;
        const start = contact ? pin : pin + r * p.scale * moon.m * 0.82;
        const u = mix(top + (start - pin) * slope, end, leave), v = mix(start, bottom, leave);
        line(c, u, v, end, bottom, '#ffda8b', Math.max(5, r * 0.155));
        line(c, u, v, end, bottom, ink, Math.max(3, r * 0.105));
        line(c, u + 1, v, end + 1, bottom, '#ab6b41', 0.85);
      }
      // The larger hand comes from the left. The star cuffs follow
      // Nell from the fox rod to the same grip on the moon rod.
      if (p.performing && !g.copy) {
        line(c, -r, h, gripX - r, gripY + 0.12 * r, ink, 0.78 * r);
        c.save();
        c.translate(gripX, gripY);
        c.scale(-1, 1);
        shadow('hand', 0, 0, 0.12, 1.45);
        c.restore();
      }
      if (g.motion < 4 || g.set.calm) return;
      const handX = mix(foxX + r * 0.15, gripX, transfer);
      const handY = mix(p.review ? h * 0.97 : gripY - r * 0.84, gripY, transfer);
      const pair = !p.swing || !!g.copy;
      for (const j of pair ? [1, 0] : [0]) {
        const y = handY - j * r * 0.59;
        const x = handX - j * r * 0.59 * transfer * (leave ? 0 : slope);
        line(c, edge + side * r, handY + r * (0.55 - j), x + r * 0.75, y, '#211219', r * 0.46);
        shadow('hand', x, y, j ? -0.12 : 0.09, 0.94);
        line(c, x - 0.23*r, y - 0.21*r, x + 0.29*r, y - 0.23*r, '#eaa55e', 1.6);
      }
      if (!g.simple && !title && !g.copy && p.performing) introduce(c, edge, faceY, w, h, r, g);
    }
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
    const glow = !contact && (!p.falling || p.caught || echo >= 0);
    if (glow) {
      const halo = c.createRadialGradient(mx, my, 0, mx, my, 2.05 * r);
      halo.addColorStop(0, echo >= 0 ? '#fffecb' : '#fffbc283');
      halo.addColorStop(1, '#ffd57400');
      oval(c, mx, my, 2.1 * r, 2.1 * r, halo);
    }
    function moonFace() {
      shadow('moon', mx, my, 0.14 * p.drift + rock, p.scale);
    }
    const kick = echo >= 0 ? 1 - clamp(echo / 30) : 0;
    // As the jaw shuts, only the light inside the fox shows through.
    const swallowed = p.caught && p.falling ? ease((p.elapsed - IMPACT - 4) / 20) : 0;
    if (swallowed) {
      oval(c, mx, my, r * 0.28, r * 0.28, '#ffce77');
      star(c, mx, my, r * (0.22 + 0.33 * kick), '#fffaab');
    }
    if (!contact && swallowed < 1) {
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
    function annotations() {
      annotate(c, state, p, w, h, r, moonFace);
    }
    if (lit) front = () => { room(); annotations(); };
    else { room(); annotations(); }
    return reduced || p.review ? 0 : 0.21 + Math.abs(p.air) * 0.39;
  }
  return {
    init(target) { if (canvas !== target) backdrop = null; canvas = target; c = canvas.getContext('2d', { alpha: false }); },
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
