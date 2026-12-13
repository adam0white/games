import {nextRow} from './take.js';
import { face } from './cast/room.js';
// Under Nan's table. Same hand scale and sample format as the scored Moon.
// The presentation clock advances only a demonstration or an active hand.
import { sample, clamp, wind, windowAt } from './jobs/moon/lesson.js';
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
    const p = sample(g.set,t,x,nextRow(g.path,4));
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

export function pressMoon(c,p,r,reduced,h) {
  const cycle = (p.time % 2.5) / 2.5;
  const reach = reduced ? 1 : Math.min(1,cycle * 2.5);
  const tap = reduced ? 0 : Math.sin(Math.PI * clamp((cycle-.4)*5));
  const glow = reduced ? .5 : .5 + .5 * Math.sin(p.time * 4);
  c.save();
  c.beginPath();
  c.arc(p.marker,h*.81,r*(1.1+.19*glow),0,2*Math.PI);
  c.strokeStyle='#fff9dd'; c.globalAlpha=.4+.6*glow; c.lineWidth=2+3*glow; c.stroke();
  c.restore();
  const y=h*.81+r*(.12+.9*(1-reach)**2+.21*tap);
  handMark(c,p.mx+.12*r,y,Math.max(32,r*1.24),reduced?.8:Math.max(.48,Math.min(.88,cycle*7,(1-cycle)*6)));
}

export function kitchenMarks(c,g,p,w,h,r,reduced) {
  const { motion:i, guide } = g;
  if(g.example && (p.performing || g.phase==='drop')){
    const lift=g.phase==='drop'?clamp(g.t/23):g.exampleLift??0;
    handMark(c,w*.54+p.hand*r,h*.81,Math.max(36,r),.95*(1-lift),lift);
  }
  if (guide === 'show' || guide === 'together') {
    const teaching = g.set.tale && p.performing && g.t>=200 && g.t<420;
    const alpha = guide === 'show' ? .86 : teaching ? .55 : .65 * (1 - clamp(g.t/68));
    const lift = i===4 && g.t>185 ? clamp((g.t-185)/14) : 0;
    if (alpha>0 && p.performing && (!g.set.tale || teaching)) handMark(c,w*.54 + (windowAt(g.set,Math.max(0,g.t-13))-wind(g.set,Math.max(0,g.t-13)))*r,h*.81,r,alpha,lift);
  }
  if (g.cloth && !p.review) {
    c.save();
    for (const sign of [-1,1]) {
      c.save();
      c.translate(w*(sign<0 ? .064 : .936),0); c.scale(sign,1);
      c.fillStyle='#742339'; c.fillRect(-r*.29,0,r*.58,h*.195);
      c.fillStyle='#fcce72';
      for(let j=0;j<Math.min(4,g.cloth);j++) {
        c.beginPath();c.arc(0,h*.17-r*.35*j,r*.115,0,Math.PI*2);c.fill();
      }
      c.restore();
    }
    c.restore();
  }
  // The first eight echoes are eight lit paper lanterns on one string.
  if (g.lights && !p.review) {
    c.save();
    const pitch=Math.min(w*.068,42), u=pitch*.27;
    c.lineWidth=1.5;
    c.strokeStyle='#57222a';
    c.beginPath();
    c.moveTo(w/2-pitch*5,h*.925);
    c.quadraticCurveTo(w/2,h*.995,w/2+pitch*5,h*.925); c.stroke();
    for (let j=0;j<8;j++) {
      const x=w/2+(j-3.5)*pitch, y=h*(.96-.035*((j-3.5)/5)**2);
      c.fillStyle=j<g.lights?'#ffcb56':'#7b3836';
      c.beginPath(); c.ellipse(x,y,u,u*1.22,0,0,Math.PI*2); c.fill(); c.stroke();
      c.fillStyle=j<g.lights?'#fff6b5':'#502331';
      c.fillRect(x-u*.24,y-u*.82,u*.48,u*1.64);
      c.fillStyle='#421a2c'; c.fillRect(x-u*.65,y-u*1.32,1.3*u,u*.32);
    }
    c.restore();
  }
  if (p.review && g.current && !g.set.calm) {
    // Time runs down the paper. Horizontal displacement is the actual
    // error in moon radii, with the release marked beside the target.
    const path=g.current.path, x=p.left+(w-p.left)*.28, y=h*.36;
    const unit=Math.min(r*.66,(w-p.left)*.033), length=h*.39;
    const knock=g.set.third, last=path.length-1;
    // Magnify the release interval, keeping a distinct end for a late grip.
    const row=t=>y+length*(t<=knock ? .84*t/knock : .84+.16*clamp((t-knock)/Math.max(45,last-knock)));
    c.save();
    if(!g.compactChart){
    c.font='bold 13px Arial'; c.textBaseline='middle'; c.textAlign='center';
    c.fillStyle='#431726';
    c.fillText(W.axes[1],x,y-11,Math.max(70,6*unit));
    c.save();c.translate(x-3*unit-12,y+length*.28);c.rotate(-Math.PI/2);
    c.fillText(W.axes[0],0,0);c.restore();
    for(const gust of g.set.gusts) {
      c.fillStyle='#b351357a';
      c.fillRect(x-3*unit,row(gust.at),6*unit,Math.max(2,row(gust.peak)-row(gust.at)));
    }
    c.fillStyle='#fff4c38c';
    c.fillRect(x-unit,y,unit*2,length);
    }
    c.strokeStyle='#572132'; c.lineWidth=2; c.beginPath();
    for(let i=0;i<path.length;i+=Math.max(1,Math.floor(path.length/220))) {
      c.lineTo(x+clamp(path[i][3],-4,4)*unit,row(i));
    }
    const end=x+clamp(path.at(-1)[3],-4,4)*unit, at=row(last);
    c.lineTo(end,at); c.stroke();
    const k=row(knock);
    c.strokeStyle='#105953';
    c.beginPath(); c.moveTo(x-3*unit,k); c.lineTo(x+3*unit,k); c.stroke();
    c.fillStyle='#194941'; c.beginPath(); c.fillRect(x-3*unit-27,k-34,55,20);
    c.font='bold 13px Arial'; c.textAlign='center'; c.textBaseline='middle';
    c.fillStyle='#fff3c4'; c.fillText(W.knockLabel,x-3*unit,k-23,53);
    c.fillStyle=p.caught?'#0e675a':'#bf3823'; c.beginPath();
    c.arc(end,at,Math.max(4,unit*.42),0,Math.PI*2); c.fill();
    if(g.callout>=0) {
      const i=g.callout, ref=[row(Math.floor(last*.24)),row(g.set.gusts[2].peak),at][i];
      const tx=x+3.4*unit, ty=Math.max(h*.38,Math.min(h-20,ref+(i===2?18:-16)));
      c.strokeStyle='#451524'; c.lineWidth=1.6;
      c.beginPath(); c.moveTo(i===2?end:x,ref); c.lineTo(tx,ty); c.stroke();
      c.font='bold 14px Georgia'; c.textAlign='left'; c.fillStyle='#401b29';
      const width=Math.min(w-tx-6,[161,69,194][i]);
      c.fillRect(tx,ty-12,width,24);
      c.fillStyle='#ffefba'; c.fillText(W.graphKeys[i],tx+6,ty,width-12);
    }
    c.restore();
  }
  if (g.previousTrace && p.performing) {
    const prev = g.previousTrace.path;
    // Follow the corresponding gust even when the first take ran longer.
    const a=g.set.anchors, b=g.previousTrace.anchors;
    const i=g.path.at(-1)?.[0]??0;
    const f=i+1<a.length ? (b[i+1].tick-b[i].tick)/(a[i+1]-a[i]) : 1;
    const at=Math.min(prev.length-1,Math.round(b[i].tick+(g.t-a[i])*f));
    c.save();
    c.strokeStyle = '#fcfbde99';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(p.marker + r*prev[at][3],p.height,r,0,Math.PI*2);
    c.stroke(); c.restore();
  }
}

// Keep the first eight in the front row. They never turn into anonymous
// dots. Four more lean over the sill behind them when the families arrive.
export function windowSeat(w,h,n,i,house) {
  if (house) {
    const r=Math.min(w/39,h/34,18);
    const col=i%4, row=Math.floor(i/4);
    const split=row===2?(col<2?-.4:.4):0;
    return {x:w*.813+((col-(Math.min(n,4)-1)/2)*2.28+split)*r,y:h*.462-row*r*2.53,r};
  }
  const r = Math.min(w/25,h/16,30);
  const row = i>=8, seats = row ? n-8 : Math.min(n,8);
  const x = w*.5 + ((i%8)-(seats-1)/2)*2.36*r;
  const y = h*.22 - (row ? r*1.75 : 0);
  return {x,y,r};
}
export function windowFaces(c,w,h,n,glow,reduced,house=false) {
  c.save();
  for(let j=n-1;j>=0;j--) {
    const {x,y,r}=windowSeat(w,h,n,j,house);
    const lit = glow && (glow.group ? j>=8 : j===(glow.n-1)%n);
    const u=lit ? clamp((glow.age-(glow.group && j>=10?15:0))/72) : 1;
    const jump = reduced ? 0 : Math.sin(Math.PI*u);
    c.save();
    c.translate(x,y);
    c.fillStyle='#421c28'; c.fillRect(-1.19*r,-1.6*r,2.38*r,3.35*r);
    c.fillStyle=lit?'#fff7b6':'#e8a858'; c.fillRect(-1.1*r,-1.48*r,2.2*r,3.07*r);
    c.beginPath(); c.rect(-1.1*r,-1.48*r,2.2*r,3.07*r); c.clip();
    face(c,0,(.1-jump*.27)*r,.88*r,j,u*5,false);
    c.restore();
    if(lit) {
      c.strokeStyle='#fff8cb'; c.lineWidth=2;
      c.beginPath();c.arc(x,y,r*(1.2+u*1.8),0,2*Math.PI);c.stroke();
    }
  }
  c.restore();
}
