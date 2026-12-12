// Under Nan's table. Same hand scale and sample format as the scored Moon.
// The presentation clock advances only a demonstration or an active hand.
import { sample, clamp, wind } from './jobs/moon/lesson.js';
import { words as W } from './text.js';

const lengths = [100, 150, 160, 112, 205];
function scene(i) {
  const gusts = i === 1 || i === 2 ? [{
    at: 15, size: i === 1 ? 1.25 : -1.55, rise: i === 1 ? 74 : 42,
    peak: i === 1 ? 89 : 57, fade: Infinity, fall: Infinity,
  }] : [];
  const knocks = i === 4 ? [55, 120, 185] : i === 3 ? [65] : [];
  return { step: Number(i >= 3), first: knocks[0] ?? lengths[i], knocks,
    third: knocks[2] ?? lengths[i], gusts, anchors: [0, ...gusts.map(a => a.at), ...knocks] };
}

export function lesson(saved) {
  const g = { mode: 'learn', motion: 0, guide: 'show', t: 0, phase: 'ready', path: [], stumble: false };
  function reset(guide, motion = g.motion) {
    Object.assign(g, { motion, guide, phase: 'ready', step: Number(motion >= 3),
      set: scene(motion), path: [], t: 0, stumble: false, good: 0 });
  }
  reset('show');
  if (saved) {
    const { guide, motion, path, t } = saved;
    if (!Number.isInteger(motion) || !lengths[motion] || !['show','together','alone','lift'].includes(guide)
        || !Number.isInteger(t) || t < 0 || t > lengths[motion] + 28 || !Array.isArray(path)
        || (t && path.length !== t + 1) || path.length > t + 1 || saved.phase === 'drop') throw Error();
    reset(guide, motion);
    for (const [i,p] of path.entries()) {
      if (!Number.isFinite(p[2]) || sample(g.set,i,p[2]).some((v,j)=>p[j]!==v)) throw Error();
    }
    Object.assign(g, { path, t, good: path.filter(p => Math.abs(p[3]) < .75).length });
    if (guide === 'lift') {
      if (!['show','alone'].includes(saved.next) || motion===4) throw Error();
      reset(saved.next, saved.next === 'show' ? motion + 1 : motion);
    }
  }
  function grip() {
    if (g.guide === 'show') return;
    if (!g.path.length) g.path.push(sample(g.set, 0, 0));
    g.phase = 'hold';
    g.stumble = false;
  }
  function retry() {
    reset(g.guide);
    g.stumble = true;
  }
  function pass() {
    g.next = g.guide === 'alone' ? 'show' : 'alone';
    g.guide = 'lift';
  }
  function step(hand, down, audio) {
    const i = g.motion, demo = g.guide === 'show';
    if (g.guide === 'lift') {
      if (!down) {
        if (g.next === 'show' && i === 4) return true;
        reset(g.next, i + Number(g.next === 'show'));
      }
      return false;
    }
    if (!demo && g.phase !== 'hold') {
      if (down) grip();
      return false;
    }
    if (!demo && !down) {
      if (i === 4 && g.t >= 174 && g.t <= 230 && g.good > 120) {
        audio.knock(true);
        if (g.guide === 'alone') return true;
        reset('alone');
      } else retry();
      return false;
    }
    if (!g.path.length) g.path.push(sample(g.set,0,0));
    const t = ++g.t;
    if (i === 2 && t === 10) audio.gust();
    if (g.set.knocks.includes(t)) audio.knock();
    const x = demo ? -wind(g.set, Math.max(0,t-13)) : hand;
    const p = sample(g.set, t, x);
    g.path.push(p);
    if (Math.abs(p[3]) < .75) g.good++;
    if (demo) {
      if (t === lengths[i]) reset('together');
    } else if (i === 4) {
      if (t > 230) retry();
    } else if (t >= lengths[i]) {
      if (Math.abs(p[3]) < .75 && (i === 1 || i === 2 ? x * g.set.gusts[0].size < -.4 : g.good >= .75*t)) {
        audio.note(i);
        pass();
      } else retry();
    }
    return false;
  }
  return {
    view: () => g, grip, step, done: () => false,
    pause() { g.phase = 'ready'; },
    checkpoint: () => ({ mode:'learn', guide:g.guide, motion:g.motion, next:g.next,
      phase:g.phase, t:g.t, path:g.path, step:g.step }),
  };
}
export function line(g) {
  const i = g.motion;
  if (g.guide === 'lift') return W.praise[i];
  if (g.stumble) return W.repair[i];
  const n = g.set.knocks.filter(k => k <= g.t).length;
  if (n && i === 4) return W.count[n - 1];
  if (g.guide === 'show') return W.nan[i];
  if (i === 3 && n) return W.heard;
  if (i > 0 && i < 3 && Math.abs(g.path.at(-1)?.[3]) >= .75)
    return g.path.at(-1)[3] < 0 ? W.right : W.left;
  return (g.guide === 'alone' ? W.solo : W.together)[i];
}

// The faint finger is anchored to the grip. On release it leaves the rod.
export function handMark(c, x, y, size, alpha, lift = 0) {
  c.save();
  c.translate(x, y + lift * size);
  c.rotate(-.35);
  c.scale(size/40,size/40);
  c.globalAlpha = clamp(alpha);
  c.fillStyle = '#fff5d3';
  c.strokeStyle = '#6b3826';
  c.lineWidth = 2;
  const hand = new Path2D('M-7 44L-22 22Q-27 10 -18 12L-9 20L-9 -1Q-4 -13 1 -1L1 10Q7 4 11 11Q18 8 20 16Q30 13 27 27L20 47Z');
  c.fill(hand); c.stroke(hand);
  c.restore();
}

export function kitchenMarks(c,g,p,w,h,r,reduced) {
  const { motion:i, guide } = g;
  if (guide === 'show' || guide === 'together') {
    const alpha = guide === 'show' ? .86 : .65 * (1 - clamp(g.t/68));
    const lift = i===4 && g.t>185 ? clamp((g.t-185)/14) : 0;
    handMark(c,w*.54 - wind(g.set,Math.max(0,g.t-13))*r,h*.81,r,alpha,lift);
  }
  if (g.previousTrace && p.performing) {
    const prev = g.previousTrace;
    c.save();
    c.strokeStyle = '#fcfbde99';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(p.marker + r*prev[Math.min(g.t, prev.length-1)][3],p.height,r,0,Math.PI*2);
    c.stroke(); c.restore();
  }
  if (g.eyes) windowFaces(c, w, h, g.eyes, g.glow, reduced);
}

export function windowFaces(c,w,h,n,glow,reduced) {
  const r = Math.min(w / 37,h / 23), y = h*.18;
  c.save();
  c.translate(w/2,y);
  for(let j=0;j<n;j++) {
    const x = (j-(n-1)/2)*r*2.6;
    const lit = glow && j === (glow.n-1)%n;
    const u = lit ? clamp(glow.age/72) : 1;
    const jump = reduced ? 0 : Math.sin(Math.PI*u);
    c.save();
    c.translate(x, -jump*r*.48);
    c.fillStyle = '#4b2028';
    c.fillRect(-r*1.25,-r*1.58,r*2.5,r*3.5);
    c.fillStyle = lit ? '#fff6bd' : '#e39c56';
    c.fillRect(-r*1.08,-r*1.42,2.16*r,3.14*r);
    c.fillStyle = '#341725';
    c.beginPath();
    c.arc(0,0,r*(.76+.07*(j%3)),0,Math.PI*2);
    c.fill();
    c.beginPath(); c.arc(0,1.7*r,r,Math.PI,Math.PI*2); c.fill();
    c.fillStyle = '#ffefb4';
    for(const sign of [-1,1]) {
      c.beginPath(); c.arc(sign*r*.32,-r*.06,r*.11,0,Math.PI*2); c.fill();
    }
    if (lit) {
      c.beginPath(); c.arc(0,.38*r,r*(.12+.13*jump),0,Math.PI*2); c.fill();
      c.strokeStyle='#fffad4'; c.lineWidth=2;
      c.beginPath(); c.arc(0,0,r*(1.25+u*1.8),0,Math.PI*2); c.stroke();
    }
    c.restore();
  }
  c.restore();
}
