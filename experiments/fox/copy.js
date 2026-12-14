import { HANDOFF, DROP, REVEAL, IMPACT, echoedAt, clamp, habit, record, sample } from './jobs/moon/lesson.js';
import { quality, perform } from './take.js';
import * as cast from './cast/index.js';
import { words as W } from './text.js';

// The Moon clock visits every sample. Slow down over the strongest
// slip and over the knock sequence, even on a very long or short take.
const beats = [44, 212, 48, 52, 96];
export const copyTicks = beats.reduce((a, b) => a + b);
export const answerAt = copyTicks - beats.at(-1);
// Two contiguous excerpts at 60 source samples per second. Cut from the
// largest wobble to the count. Leave the original clock for old replays.
export function firstClock(g) {
  const n=g.copy.path.length-1;
  const count=Math.min(157,n), wobble=beats[1]-count;
  const start=Math.max(0,Math.min(g.current.peak-24,n-beats[1]));
  const clock=moonClock(g);
  for(let i=0;i<=beats[1];i++)
    clock[beats[0]+i]=HANDOFF+(i<wobble?start+i:Math.max(0,n-beats[1]+i));
  return clock;
}
function moonClock(g) {
  const n = Math.max(1, g.copy.path.length - 1);
  const weights = [0];
  for (let t = 1; t <= n; t++) {
    const slip = t >= g.current.peak - 6 && t < g.current.peak + 46;
    const knocks = t > g.set.first - 14 && t <= g.set.third + 15;
    weights.push(weights.at(-1) + (slip || knocks ? 1 : 65 / n));
  }
  const length = [HANDOFF, n, DROP, echoedAt(g) + 96, REVEAL];
  const clock = [0];
  for (let p = 0; p < length.length; p++) {
    const start = clock.at(-1);
    let tick = 0;
    for (let f = 1; f <= beats[p]; f++) {
      if (p === 1) {
        const goal = (f / beats[p]) * weights.at(-1);
        while (tick < n && weights[tick + 1] <= goal) tick++;
      } else tick = Math.floor(f * length[p] / beats[p]);
      clock.push(start + tick);
    }
  }
  return clock;
}

// Nell can follow the final knock even when the pupil motor lags.
// Keep the copied hand, add a nervous slip, then correct into the ring.
export const debutTicks=780;
function debutClock(g){
  const n=g.set.third+8;
  const path=Array.from({length:n+1},(_,i)=>{
    const hand=g.copy.path[Math.min(i,g.copy.path.length-1)][2];
    const wobble=1.2*Math.sin(Math.PI*clamp((i-.32*n)/(.09*n)));
    const pose=sample(g.set,i,hand+wobble);
    return sample(g.set,i,pose[2]-pose[3]*clamp((i-n+80)/80));
  });
  g.copy=record(g.set,path);
  const lengths=[HANDOFF,n,DROP,echoedAt(g)+96,REVEAL];
  const clock=[0];
  for(const [i,span] of [150,420,45,95,70].entries()){
    const start=clock.at(-1);
    for(let k=1;k<=span;k++)clock.push(start+Math.floor(lengths[i]*k/span));
  }
  return clock;
}
export function performanceCopy(job, take, age = 0, student, first=false) {
  const sim = job.replay(take, undefined, { motor: student && perform(student, take) });
  const player = student && take.job !== 'moon' ? job.replay(take) : null;
  const moon = take.job === 'moon', bird = take.job === 'bird';
  const debut=moon && first;
  const duration=debut?debutTicks:copyTicks;
  const clock = moon ? (debut?debutClock:moonClock)(sim.view()) : null;
  // One complete recognisable phrase. Bird flies the fourth flight
  // (the answer beat). Bite carries the final catch into the pocket.
  const end = bird ? (take.anchors.find(a => a.name === 'rest3')?.tick ?? take.ticks) : take.ticks;
  const start = bird ? (take.anchors.find(a => a.name === 'rest2')?.tick ?? 0) :
    (take.anchors.findLast(a => a.name.startsWith('start'))?.tick ?? 0);
  // The last picture for Lamp, last pair of beats for Call, and the
  // approach to the final hand-over for Street. Unknown jobs use their
  // last six seconds until they supply a more specific phrase.
  const last = take.anchors.at(take.job === 'street' ? -2 : -1).tick;
  const cue = take.job === 'call' ? take.anchors.at(-2).tick : last;
  const from = take.job === 'call' ? Math.max(0, cue - 145) :
    take.job === 'street' ? Math.max(0, last - 220) :
    ['bird', 'bite', 'lamp'].includes(take.job) ? start : Math.max(0, end - answerAt);
  let frame = 0, tick = 0;
  function seek(next, sound) {
    frame = Math.min(duration, next);
    const target = moon ? clock[frame] : from + Math.floor((end - from - 1) * clamp(frame / answerAt));
    while (tick < target && !sim.done()) {
      sim.step();
      if (player && !player.done()) player.step();
      tick++;
      if (!sound) continue;
      const g = sim.view();
      if (moon) {
        if (g.phase === 'copy' && g.set.knocks.includes(g.t)) sound.knock();
        if (g.phase === 'drop' && g.t === IMPACT) sound.knock(true);
        if (g.phase === 'echo' && g.t === echoedAt(g)) sound.echo();
      } else if (bird && g.t === g.f.beat) sound.knock(true);
      else if (take.job === 'bite' && g.t === g.d.hit) sound.knock(true);
      else if (take.job === 'lamp' && g.t === g.p.beat) sound.knock(true);
      else if (take.job === 'call' && (tick === cue || tick === last)) sound.knock(tick === last);
      else if (take.job === 'street' && tick === last) sound.knock(true);
    }
  }
  seek(age);
  const values = { bird: Math.round(32 * take.style.width), bite: Math.round(100 * take.style.give),
    lamp: take.style.distance, call: take.style.offset, street: take.style.arrival };
  const trait = moon ? W.habits[habit(sim.view().current)] :
    W.copyHabit[take.job]?.(values[take.job]) ?? W.copyScore(Math.round(100 * quality(take.parts)));
  return {
    view: sim.view, original: player?.view,
    trait,
    done: () => frame >= duration,
    step(speed, sound) {
      const before = frame;
      seek(frame + speed, sound);
      if (!moon && before < answerAt && frame >= answerAt) sound.echo();
      for (let i = 0; i < 4; i++) {
        const at = (debut?700:answerAt) + 12 + i * 17;
        if (before < at && frame >= at) sound.note(i);
      }
      return frame;
    },
  };
}

// The extra jobs share a paired paper stage. Both halves are rendered
// in sync, with the player's half translucent and the learner's own motor errors.
export function duet(canvas, { motion, look }) {
  const c = canvas.getContext('2d');
  let w, h, scale;
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    scale = Math.min(2, globalThis.devicePixelRatio || 1);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
  }
  resize();
  return {
    resize, dispose() {},
    draw(g, job, age, original) {
      const reduced = motion === 'reduced', n = job.meta.number;
      const t = clamp((age - answerAt) / 50);
      const glow = c.createRadialGradient(w / 2, h * 0.46, 5, w / 2, h * 0.46, Math.max(w, h) * 0.63);
      glow.addColorStop(0, '#fff1c2');
      glow.addColorStop(0.62, '#edaf63');
      glow.addColorStop(1, '#64262c');
      c.setTransform(scale, 0, 0, scale, 0, 0);
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
      cast.line(c, w / 2, h * 0.14, w / 2, h * 0.76, '#743b2b', 2);
      const height = Math.min(w * 0.48, h * 0.47), top = h * 0.45 - height / 2;
      for (let i = 0; i < 2; i++) {
        const x = (i / 2 + 0.015) * w, width = 0.47 * w;
        c.save();
        c.fillStyle = '#461e27';
        c.font = 'bold ' + cast.typeSize(Math.min(18, w * 0.056)) + 'px Georgia,serif';
        c.textAlign = 'center';
        c.fillText(i ? W.helpers[n - 1] : W.you, x + width / 2, top - 16);
        c.globalAlpha = i ? 1 : 0.46;
        job.thumb(c, { x, y: top, w: width, h: height, lit: look !== 'a' }, i || !original ? g : original, cast);
        c.restore();
      }
      const r = Math.min(w / 18, h / 26);
      for (let i = 0; i < 3; i++) {
        const jump = reduced ? 0 : Math.sin(Math.PI * clamp((age - answerAt - i * 13) / 36));
        cast.crowd(c, w * ((i + 0.5) / 3) - 2.22 * r, h * 0.88 - jump * r, r, n === 2 ? 4 : 12, reduced ? 0 : t * 5);
        if (t) cast.star(c, w * (i + 0.5) / 3, h * 0.7, 7 + jump * 6, '#fff3be');
      }
    },
  };
}
