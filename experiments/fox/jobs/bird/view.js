import { peckPhase, peckLead } from './flight.js';
import { streamer } from '../../transfer.js';
import { litBird, moonRig } from './c.js';
import * as cast from '../../cast/index.js';
import { clamp, mix, gates } from './flight.js';
import {words as all} from '../../text.js';
export { captions } from './text.js';
import { captions,prompt,words as W } from './text.js';

const ink = '#291522',
  gold = '#ffca70',
  cream = '#fff0bb',
  coral = '#a83422',
  teal = '#095650';
const tau = 2 * Math.PI;
const { cut, oval, line, star } = cast;
const fade = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

function label(c, text, x, y, size, color, max, align = 'center') {
  c.font = 'bold ' + cast.typeSize(size) + 'px Georgia, serif';
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(text, x, y, max);
}
function ring(c, x, y, r, color, width, amount = 1) {
  c.beginPath();
  c.arc(x, y, r, -tau / 4, (amount - 0.25) * tau);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
function halo(c, x, y, r, color) {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, '#ffdc8300');
  oval(c, x, y, r, r, light);
}

// The lower edge of the cloth is a row of lit windows in the square.
// All the cloth, roof edges and punched-out windows are baked at resize.
function square(c, w, h, r, lit) {
  cast.cloth(c, w, h, r, -0.5 * w, h, lit);
  c.save();
  for (let j = 0; j < 2; j++) {
    const width = w / (j ? 10 : 15);
    for (let i = -1; i <= w / width; i++) {
      const x = width * (i + 0.31 * j);
      const y = h * (0.767 + 0.049 * j + 0.033 * Math.cos(i * 3.57 + j));
      const tint = lit ? '#293154' : '#6c2630';
      c.globalAlpha = j ? 0.49 : 0.21;
      c.fillStyle = tint;
      c.fillRect(x, y, width, 0.866 * h - y);
      c.fillRect(x + width * 0.73, y - h * 0.038, width * 0.094, h * 0.05);
      c.beginPath();
      c.moveTo(x - width * 0.05, y);
      c.lineTo(x + width * 0.5, y - h * (0.04 + 0.02 * Math.sin(i)));
      c.lineTo(x + width * 1.05, y);
      c.fill();
      for (let k = 0; k < 3; k++) {
        c.fillStyle = (i + k + j) % 3 ? '#ffe395' : tint;
        c.fillRect(x + width * (0.15 + 0.29 * k), y + 0.012 * h, 0.12 * width, 0.023 * h);
      }
    }
  }
  c.restore();
  // A scalloped border and the brass eyes that hold the cloth.
  c.fillStyle = lit ? '#151831' : '#30151e';
  c.fillRect(0, 0, w, h * 0.084);
  for (let i = 0; i < 16; i++) {
    const x = ((i + 0.5) * w) / 16,
      y = 0.079 * h;
    oval(c, x, y, w / 31, 0.02 * h, lit ? '#151831' : '#30151e');
    star(c, x, y, r * 0.105, gold);
  }
  c.fillStyle = lit ? '#11152b' : '#20101c';
  c.fillRect(0, h * 0.866, w, h * 0.134);
  line(c, 0, h * 0.867, w, h * 0.867, gold, 1.5);
}

function perch(c, x, y, r, side, active, seated, progress) {
  c.save();
  c.translate(x, y);
  c.scale((side * r) / 100, r / 100);
  if (!active) c.globalAlpha = 0.4;
  cut(
    c,
    'M-97 58L-42 52 48 54Q97 50 138 29L121 5 145 25 179 8 156 32 228 13 216 28 135 57 95 64 106 409 71 409 73 70 -18 72Z',
    ink
  );
  cut(
    c,
    'M105 43Q80 21 60 30Q77 51 105 43M143 24Q133-16 153-27Q162-4 143 24M163 33Q188-1 218 1Q192 26 163 33',
    teal
  );
  line(c, -54, 52, 39, 52, gold, 5);
  line(c, 87, 69, 91, 166, '#ba6339', 3);
  for (let j = 0; j < 3; j++) {
    line(c, 74, 77 + j * 6, 99, 81 + j * 6, gold, 3);
  }
  if (active) {
    line(c, -58, 53, 57, 53, teal, 10);
    star(c, 0, 55, 22, seated ? cream : teal);
    star(c, 0, 55, 12, seated ? teal : cream);
    if (!seated) {
      ring(c, 0, 0, 86, '#fff6caab', 6);
      ring(c, 0, 0, 86, teal, 8, progress);
    }
  }
  c.restore();
}

function washing(c, x, y, half, r, h, lit, reduced, time) {
  for (const sign of [-1, 1]) {
    c.save();
    c.translate(x, y + sign * (half + r * 0.42));
    c.scale(1, sign);
    const length = Math.max(0, (sign < 0 ? y - 0.29 * h : 0.85 * h - y) - half - r * 0.42);
    const width = 0.41 * r,
      dx = reduced ? 0 : 0.105 * r * Math.sin(time * 3.1 + sign);
    c.fillStyle = lit ? '#202541cb' : '#602233d9';
    c.beginPath();
    c.moveTo(-width, 1);
    c.quadraticCurveTo(-width - dx, length / 2, -0.72 * width, length);
    c.lineTo(width * 0.96, length);
    c.quadraticCurveTo(width + dx, length / 2, width, 0);
    c.fill();
    for (const j of [0, 0.15]) line(c, -width, r * j, width, r * j, gold, 2);
    if (length > r * 0.6) star(c, 0, r * 0.45, r * 0.18, cream);
    c.restore();
  }
  line(c, x, y - half, x, y + half, '#fff3bdac', 1);
}

// Same pose for the cloth and the miniature. The bird's beak points
// left on its sheet. Turn at each perch and hinge the wing at its rivet.
function pose(g, reduced) {
  const elapsed = g.tickCount - g.peckAt;
  const peck = elapsed >= 0 ? 1 - fade(elapsed / 19) : 0;
  const flap = reduced || g.seated ? 0 : Math.sin(g.t * 0.19) * clamp(280 * Math.abs(g.speed));
  return {
    peck,
    wing: 0.22 + 0.54 * flap + 0.51 * peck + (g.seated ? 0.58 : 0),
    angle: g.f.sign * (-0.48 * peck + (reduced ? 0 : clamp((g.rod - g.bird) * -0.82, -0.26, 0.26))),
  };
}
function puppet(c, x, y, r, g, p, lit, actors) {
  c.save();
  c.translate(x, y);
  c.rotate(p.angle);
  c.scale(-g.f.sign, 1);
  for (const i of [-1, 1]) {
    const u = i * r * 0.17,
      v = r * (g.seated ? 0.52 : 0.42);
    line(c, u, 0.22 * r, u + r * 0.06, v, ink, 0.079 * r);
    line(c, u + r * 0.06, v, u - r * 0.09, v, ink, 0.06 * r);
  }
  actors.bird(c, 0, 0, r, p.wing, lit);
  oval(c, 0.08 * r, -0.03 * r, 0.066 * r, 0.066 * r, gold);
  oval(c, 0.08 * r, -0.03 * r, 0.029 * r, 0.029 * r, ink);
  c.restore();
}

function hand(c, x, y, r, lit, g, rig, feedback) {
  if (!rig) cast.rod(c, x, y, x, y - 2.7 * r, r);
  if (!rig) cast.hand(c, x, y - 0.88 * r, (g.copy ? 0.76 : 0.96) * r, g.copy ? -1.76 : -1.32, lit);
  const knob=clamp(r*.53,10,19);
  oval(c,x,y,knob,knob,ink);
  oval(c,x,y,knob*.75,knob*.75,gold);
  if (feedback) {
    const word = g.feedback.word;
    const toward = g.rod > 0.5 ? -1 : 1;
    const size = clamp(r * 0.53, 13, 20);
    const u = x + toward * (size * 3.5 + r * 0.52),
      v = y - r * 0.85;
    const success = ['soft', 'beat', 'burst'].includes(word);
    c.fillStyle = success ? teal : coral;
    c.fillRect(u - 3.42 * size, v - size * 0.77, 6.84 * size, size * 1.54);
    label(c, feedback, u, v, size, cream, 6.5 * size);
  }
}

function guideMarks(c, g, X, rail, r) {
  const x = X(g.lead),
    next = X(g.ahead),
    size = clamp(r*.86,19,31);
  const d = next - x,
    cursor = g.wait ? (g.preview ?? g.rod) : g.rod,
    good = Math.abs(cursor - g.lead) < 0.043;
  if (g.wait && g.preview !== null) oval(c,X(cursor),rail,size*.48,size*.48,gold);
  const color = good ? teal : coral;
  if (Math.abs(d) > size * 0.6) {
    const dir = Math.sign(d);
    const edge = next + dir * size * 0.65;
    c.save();
    c.setLineDash([2, 5]);
    line(c, x, rail, edge, rail, color, 3.5);
    c.restore();
    for (const s of [-1, 1]) line(c, edge, rail, edge - dir * 0.56 * size, rail + s * size * 0.39, color, 3);
  }
  ring(c, x, rail, size, cream, 6);
  ring(c, x, rail, size, color, 3.4);
  if (g.keep && g.t > g.f.beat) {
    const u = X(g.f.to);
    line(c, u, rail - size * 0.52, u, rail + size * 0.52, teal, 3);
    star(c, X(g.f.to + g.keep), rail + size * 1.6, 0.52 * size, coral);
  }
}

// Normalized distance becomes an ellipse in screen pixels. A saved
// miss keeps both positions from the same instant, even after rewind.
function birdTarget(c, g, w, h, r, measure) {
  const { f, t, limits, mark } = g;
  if (!mark && g.seated) return;
  const peck = f.peck && !g.struck && t <= f.beat + limits.ticks;
  const x = (mark?.x ?? (peck ? g.moon : f.to)) * w;
  const y = (mark?.y ?? (peck || t >= f.land - 40 ? g.height : f.endY)) * h;
  const radius = mark?.radius ?? (peck ? limits.radius : limits.distance);
  const bx = (mark?.bird ?? g.bird) * w,
    by = (mark?.top ?? g.height - g.rise) * h;
  const inside = Math.hypot((bx - x) / w, (by - y) / h) <= radius;
  const color = mark ? coral : inside ? teal : ink;
  c.save();
  c.setLineDash(mark || inside ? [] : [6, 5]);
  c.beginPath();
  c.ellipse(x, y, radius * w, radius * h, 0, 0, tau);
  c.lineWidth = 5;
  c.strokeStyle = cream;
  c.stroke();
  c.lineWidth = 2.6;
  c.strokeStyle = color;
  c.stroke();
  c.setLineDash([]);
  if (mark || g.mode === 'learn') line(c, bx, by, x, y, color, mark ? 3 : 1.5);
  const unit = Math.max(5, r * 0.14);
  oval(c, bx, by, unit + 2, unit + 2, cream);
  oval(c, bx, by, unit, unit, color);
  if (measure) {
    const size = clamp(r * 0.42, 13, 18);
    const u = clamp(x, 6 * size, w - 6 * size),
      v = y - radius * h - size * 1.2;
    c.fillStyle = color;
    c.fillRect(u - 5.9 * size, v - size * 0.77, 11.8 * size, 1.54 * size);
    label(c, measure, u, v, size, cream, 11.3 * size);
  }
  c.restore();
}

function drawScene(c, bg, w, h, r, lit, reduced, g, time, rig) {
  const { f, t } = g;
  const X = (x) => w * x;
  const rail = h * 0.225,
    bx = X(g.bird),
    rx = X(g.rod),
    by = (g.height - g.rise) * h;
  const p = pose(g, reduced);
  const end = g.phase === 'end';
  if (rig) rig.actors(p);
  else c.drawImage(bg, 0, 0, w, h);
  c.save();
  c.lineCap = 'round';
  if (lit) {
    halo(c, 0.26 * w + g.air * w, 0.67 * h, r * 6.6, '#ffdc8dba');
    halo(c, bx, by, 4.3 * r, '#fffaad7a');
  }
  if (!reduced) {
    for (let i = 0; i < 28; i++) {
      const x = w * (0.1 + ((i * 0.381) % 0.8) + 0.022 * Math.sin(time * 0.63 + i) + g.air);
      const y = h * (0.78 - ((time * (0.013 + (i % 3) * 0.005) + i * 0.137) % 0.52));
      oval(c, x, y, 0.6 + (i % 2), 0.85 + (i % 2), '#fffbd497');
    }
  }
  function course(c) {
    const progress = clamp((t - f.beat) / f.beat);
    perch(c, X(f.from), f.y * h, r, -f.sign, false);
    if (!g.focus && g.next && t > f.land - 36) {
      c.save();
      c.globalAlpha = 0.65;
      star(c, X(g.next.to), g.next.endY * h + 0.55 * r, r * 0.39, teal);
      if (g.next.gate && g.seated) {
        c.globalAlpha = 0.32;
        for (const gate of gates(g.next, 0))
          washing(c, X(gate.x), gate.y * h, gate.half * h, r, h, lit, reduced, time);
      }
      c.restore();
    }
    perch(c, X(f.to), f.endY * h, r, f.sign, true, g.seated, progress);
    for (const gate of g.gates) washing(c, X(gate.x), gate.y * h, gate.half * h, r, h, lit, reduced, time);
  }
  if (rig) rig.scenery(course);
  else course(c);
  if (f.peck || g.copy) {
    const home = g.copy && g.i === g.count - 1;
    const follow = home ? fade((t - f.beat - 16) / 89) : 0;
    const drop = home ? 0 : fade((t - f.beat - 30) / 60);
    const mx = mix(X(g.moon) + f.sign * 1.71 * r, bx - f.sign * 1.96 * r, follow);
    const my =
      mix(mix((f.y + f.endY) * 0.5 * h - 1.24 * r, 0.787 * h, drop), by - 1.24 * r, follow) -
      (reduced ? 0 : r * Math.sin(Math.PI * follow));
    const size = r * (0.84 - drop * 0.36);
    const hx = mx - f.sign * r * 1.1;
    if (rig) moonRig(rig.set, mx, my, hx, h, r, size, g.air * 4 + p.peck * 0.15);
    else cast.rod(c, mx, my, hx, 0.86 * h, r * 0.65);
    if (!rig) cast.hand(c, hx, 0.826 * h, r * 0.78, 1.43, lit);
    const phase = peckPhase(f,t);
    const light = phase==='lift' ? 1 : 0;
    if (!rig) halo(c, mx, my, size * (2.16 + (reduced ? 0 : light)), light > 0.4 ? '#fffdea' : '#fffbc1ce');
    if (!rig) cast.moon(c, mx, my, size, g.air * 4 + p.peck * 0.15, lit);
    if (!g.struck && !g.copy && t <= f.beat + g.limits.ticks) {
      const d = clamp((f.beat - peckLead - t) / 92);
      ring(c, mx, my, size * (1.06 + 0.82 * d), cream, 5);
      ring(c, mx, my, size * (1.06 + 0.82 * d), phase==='past' ? coral : teal, 2.8);
      star(c, mx, my - size * (1.06 + 0.82 * d), size * 0.22, teal);
    }
    if (light > 0.55 && !g.copy && !g.struck) {
      for (let i = 0; i < 8; i++) {
        const a = (i * tau) / 8;
        line(
          c,
          mx + 1.24 * size * Math.cos(a),
          my + 1.24 * size * Math.sin(a),
          mx + 1.65 * size * Math.cos(a),
          my + 1.65 * size * Math.sin(a),
          cream,
          3
        );
      }
    }
    if (p.peck && g.feedback?.word === 'beat') {
      for (let i = 0; i < 7; i++) {
        const a = (i * tau) / 7,
          q = size * (reduced ? 1.23 : 1.87 - p.peck * 0.8);
        star(c, mx + q * Math.cos(a), my + q * Math.sin(a), size * 0.24 * p.peck, cream);
      }
    }
  }

  line(c, w * 0.095, rail, w * 0.905, rail, '#632d2c87', 1.4);
  if (!rig) line(c, rx, rail, bx, by, ink, Math.max(1.45, r * 0.044));
  if (g.stored || (g.swing > 0.5 && g.keep && t > f.land)) {
    line(c, rx + 2, rail, bx + 2, by, '#fffaaf', 2);
    for (let i = 1; i < 4; i++) star(c, mix(rx, bx, i / 4), mix(rail, by, i / 4), r * 0.12, gold);
  }
  const depth = lit ? 0.06 + clamp(Math.abs(g.bird - g.rod) / 0.27) * 0.115 : 0;
  const size = r / (1 - depth);
  if (lit) {
    // A diffuse second shadow away from the cloth. Keep the feet on
    // the same perch as A, even when the wing is at maximum extension.
    c.save();
    c.globalAlpha = 0.11;
    for (let i = 0; i < 6; i++) {
      const q = size * depth * 0.9;
      puppet(
        c,
        bx + q * (0.6 + Math.cos((tau * i) / 6)),
        by - q * (0.6 + Math.sin((tau * i) / 6)),
        size,
        g,
        p,
        lit,
        cast
      );
    }
    c.restore();
  }
  if (!rig) puppet(c, bx, by - (size - r) * 0.5, size, g, p, lit, cast);
  const { tag, status, line: message, feedback, measure, correction } = captions(g);
  if (!g.copy && !end && (!g.host || g.mark)) birdTarget(c, g, w, h, r, measure);
  if (g.thread) streamer(c, g, w, h, reduced);
  hand(c, rx, rail, r, lit, g, rig, '');
  if (!g.copy && !end && !(g.host && f.peck && !g.struck && t<=f.beat+g.limits.ticks)) guideMarks(c, g, X, rail, r);

  if (!rig) {
    const unit = Math.min(w / 29, h * 0.042);
    for (let i = 0; i < 3; i++) cast.crowd(c, w * (0.17 + 0.29 * i) - unit * 2, h * 0.817, unit, 4, time + i);
    cast.nell(c, 0.963 * w, 0.724 * h, r * 0.98, -0.045, lit);
    cast.lamp(c, 0.074 * w, 0.785 * h, 0.58 * r, g.air * 6, time, reduced);
  }

  const small = clamp(r * 0.38, 12, 18),
    mid = clamp(r * 0.54, 15, 23);
  if (!g.focus && !g.host) {
  label(c, tag, w * 0.089, h * 0.895, small, cream, 0.23 * w);
  label(c, status, w * 0.96, h * 0.895, small, gold, 0.27 * w, 'right');
  const length = Math.min(w * 0.31, 260);
  line(c, w / 2 - length / 2, h * 0.895, w / 2 + length / 2, h * 0.895, '#fff9bc64', 2);
  const at = w / 2 - length / 2 + length * ((g.i + t / f.span) / g.count);
  line(c, w / 2 - length / 2, h * 0.895, at, h * 0.895, gold, 2);
  star(c, at, 0.895 * h, small * 0.53, cream);
  }
  // The thread starts at .225h. Keep the caption below the perch.
  if(!g.copy && !end){
    const peck=g.f.peck && !g.struck && Math.abs(g.t-g.f.beat)<=76;
    const x=X(peck?g.moon:g.lead), y=peck?g.height*h:rail;
    const cue=peck && peckPhase(g.f,g.t)==='lift' ? W.lift :
      g.wait==='catch'?W.catch:g.wait==='backPull'?W.backPull:'';
    if(!g.host && !g.focus && (cue || g.stalled>=180)){
      const hint=g.stalled>=180;
      const words=g.set.sky?prompt(g):cue || prompt(g);
      const tx=clamp(hint?bx:x,85,w-85);
      // Above the wire, with a leader ending on the actual bird or ring.
      const ty=h*.142;
      line(c,tx,ty,hint && !cue?bx:x,hint && !cue?by:y,teal,2);
      c.fillStyle=teal;c.fillRect(tx-82,ty-11,164,22);
      label(c,words,tx,ty,14,cream,157);
    }
    if(g.warning){
      const d=g.warning;
      c.save();c.translate(d>0?w*.08:w*.92,h*.4);c.scale(d,1);
      line(c,0,-15,0,18,ink,3);
      cut(c,'M0 -14Q17 -27 33 -13L48 -12L33 0Q15 -9 0 3Z',coral,ink,2);
      for(let j=0;j<11;j++){
        const dx=(.17+j*.173+(reduced?0:g.t/115))%1*w*.86;
        const dy=(j%4)*8-15;
        line(c,dx,dy,dx+13,dy-2,cream,2);
      }
      c.restore();
      if(!g.focus)label(c,d>0?W.gustRight:W.gustLeft,w/2,h*.365,15,ink,w*.5);
    }
    if(!g.host && !g.focus && !peck && !g.seated && !cue && g.stalled<180){
      const tx=clamp(X(g.lead),44,w-44);
      const ty=rail+Math.max(38,r*1.15);
      c.fillStyle=g.pumps>2?coral:g.pumps?teal:ink;
      c.fillRect(tx-43,ty-10,86,20);
      label(c,W.pushCount(g.pumps),tx,ty,13,cream,82);
      if(!g.i && !g.host){
        c.fillStyle=ink;
        c.fillRect(6,h*.735-11,w-12,22);
        label(c,W.economyCue,w/2,h*.735,14,cream,w-22);
      }
    }
  }
  if(g.host){
    const when=t-f.beat;
    const mx=X(g.moon), my=g.height*h, tx=clamp(mx,52,w-52);
    const ty=clamp(my-Math.max(36,r*1.6),22,h-25);
    if(f.peck && when>=-90 && when<=18 && !g.struck){
      for(let i=0;i<3;i++){
        const on=when>=-60+i*30;
        const x=tx+(i-1)*21,y=ty;
        oval(c,x,y,10,10,ink);
        if(on)star(c,x,y,9,i===2?cream:gold);
      }
    }
    if(!(f.peck && when>=-90 && when<=90) && !g.seated && g.pumps){
      line(c,tx,ty,mx,my,ink,2);
      c.fillStyle=ink;c.fillRect(tx-47,ty-11,94,22);
      label(c,W.pushCount(g.pumps),tx,ty,13,cream,90);
    }
    const age=g.tickCount-g.peckAt;
    if(Number.isFinite(g.peckOffset) && age>=0 && age<62){
      const y=ty;
      line(c,tx,ty,mx,my,teal,2);
      c.fillStyle=g.peckOffset>=-2 && g.peckOffset<=6?teal:ink;
      c.fillRect(tx-48,y-13,96,26);
      label(c,all.peckVerdict(g.peckOffset),tx,y,16,cream,90);
    }
    c.restore();return;
  }
  const guideY=h*.815;
  c.fillStyle='#301723eb';
  c.fillRect(w*.02,guideY-mid*.86,w*.96,mid*1.72);
  if (correction && !g.focus) {
    c.fillStyle = ink;
    c.fillRect(w * 0.04, guideY+mid, w * 0.92, mid*1.65);
    label(c, correction, w * 0.5, guideY+mid*1.8, mid, cream, w * 0.88);
  }
  label(c, message, w / 2, guideY, mid, cream, w * 0.94);
  c.restore();
}

function scoreSound(sound) {
  let signal;
  return (g) => {
    if (
      g.phase !== 'ready' &&
      g.phase !== 'end' &&
      g.signal &&
      signal !== g.signal &&
      g.tickCount - g.signal.tick < 10
    ) {
      signal = g.signal;
      if (signal.kind === 'lead') sound.note?.(0);
      if (signal.kind === 'beat') sound.knock?.(false);
      if (signal.kind === 'peck') sound.knock?.(true);
      if (signal.kind === 'land') sound.note?.(signal.value);
      if (signal.kind === 'miss') sound.paper?.();
      if (signal.kind === 'burst') sound.echo?.();
    }
  };
}

export function mountC(canvas, { sound = {}, motion = 'full' } = {}, createRenderer) {
  return litBird(canvas, motion === 'reduced', drawScene, square, scoreSound(sound), createRenderer);
}

export function mount(canvas, { look = 'a', sound = {}, motion = 'full' } = {}) {
  if (look === 'c') return mountC(canvas, { motion, sound });
  const cues = scoreSound(sound);
  const lit = look === 'b',
    reduced = motion === 'reduced';
  const c = canvas.getContext('2d', { alpha: false });
  if (!c) throw Error('Canvas unavailable');
  let w, h, dpr, r, bg;
  function resize() {
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1500000 / (w * h)));
    r = Math.min(w * 0.061, h * 0.066);
    bg = document.createElement('canvas');
    bg.width = canvas.width = Math.round(w * dpr);
    bg.height = canvas.height = Math.round(h * dpr);
    const b = bg.getContext('2d');
    b.scale(dpr, dpr);
    square(b, w, h, r, lit);
  }
  resize();
  return {
    resize,
    draw(g, t = 0) {
      if (!bg || c.isContextLost?.()) return false;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawScene(c, bg, w, h, r, lit, reduced, g, reduced ? 0 : t);
      cues(g);
      return true;
    },
    dispose() {
      bg = null;
    },
  };
}

export function thumb(c, { x, y, w, h, lit = false }, g, actors = cast) {
  const X = (v) => x + w * v,
    Y = (v) => y + h * v;
  const r = Math.min(w * 0.093, h * 0.102),
    p = pose(g, false);
  const bx = X(g.bird),
    by = Y(g.height - g.rise);
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  perch(c, X(g.f.to), Y(g.f.endY), 0.82 * r, g.f.sign, true, g.seated, clamp(g.t / g.f.land));
  actors.moon(c, X(g.moon) + g.f.sign * r * 1.62, by - r * 1.2, 0.78 * r, p.peck * 0.29, lit);
  actors.rod(c, X(g.rod), Y(0.21), X(g.rod), y, 0.8 * r);
  actors.hand(c, X(g.rod), Y(0.11), 0.82 * r, -1.76, lit);
  line(c, X(g.rod), Y(0.21), bx, by, ink, 1.5);
  puppet(c, bx, by, r, g, p, lit, actors);
  c.restore();
}
