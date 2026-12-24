import { sound } from '../kit/audio.js';
import { feedback } from '../kit/fx.js';

// Every sound of the play screen, made in code: kicks, tackles, the net, a whistle and a crowd that never quite stops.
//   const a = matchSound(() => quiet or not);   a.cue('kick')   a.crowd(0..1)   a.rest()   a.unlock()
// crowd(x) is how near a goal is: 0 a murmur, 1 everybody on their feet. rest() lets it fade out (menu, hidden tab, end).
// One player for the page: the kit adds listeners each time it is asked for one.
let one = null;
export function matchSound(on) {
  if (one) { one.on = on; return one; }
  let bed = null, high = null, level = 0, awake = false;
  // The crowd is one loop of soft noise through two filters: a low murmur, and a brighter shout that opens near a goal.
  const setup = ctx => {
    const n = ctx.sampleRate * 3, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0); let v = 0;
    for (let i = 0; i < n; i++) { v = v * .94 + (Math.random() * 2 - 1) * .06; d[i] = v * (3 + Math.sin(i / n * Math.PI * 14) + .6 * Math.sin(i / n * Math.PI * 38)); }
    for (let i = 0; i < 4000; i++) { const u = i / 4000; d[i] = d[i] * u + d[n - 4000 + i] * (1 - u); }
    const src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), top = ctx.createBiquadFilter();
    bed = ctx.createGain(); high = ctx.createGain(); bed.gain.value = high.gain.value = 0;
    src.buffer = buf; src.loop = true; src.loopEnd = (n - 4000) / ctx.sampleRate;
    low.type = 'lowpass'; low.frequency.value = 520; top.type = 'bandpass'; top.frequency.value = 1150; top.Q.value = .7;
    src.connect(low).connect(bed).connect(ctx.destination); src.connect(top).connect(high).connect(ctx.destination); src.start();
  };
  const snd = sound({ on:() => one.on(), setup });
  const { fx, log } = feedback({ canSound:() => one.on() });
  const swell = (secs = .5) => {
    const c = snd.ctx; if (!c || !bed) return; const live = awake && !document.hidden && one.on();
    bed.gain.setTargetAtTime(live ? .05 + .1 * level : 0, c.currentTime, secs); high.gain.setTargetAtTime(live ? .3 * level * level : 0, c.currentTime, secs);
  };
  addEventListener('visibilitychange', () => swell(.1));
  const cues = {
    press() { snd.tone(620, .07, .04, 'triangle', 90); },
    order() { snd.tone(520, .07, .05, 'triangle', 120); snd.tone(780, .1, .035, 'triangle', 60); },
    ask() { snd.tone(340, .09, .04, 'triangle', -40); },
    no() { snd.tone(300, .16, .05, 'square', -90); snd.tone(210, .2, .05, 'triangle', -40); },
    change() { snd.tone(440, .1, .05, 'triangle', 220); snd.tone(660, .14, .04, 'triangle', 110); },
    run() { for (const d of [0, 95, 190]) setTimeout(() => snd.noise(.04, .1, 320), d); },
    pass() { snd.noise(.05, .3, 900); snd.tone(190, .09, .1, 'triangle', -80); },
    shot() { snd.noise(.09, .5, 620); snd.tone(130, .18, .2, 'triangle', -75); },
    tackle() { snd.noise(.26, .32, 480); snd.tone(105, .16, .13, 'triangle', -45); setTimeout(() => snd.noise(.05, .22, 900), 90); },
    cut() { snd.noise(.07, .3, 700); snd.tone(240, .1, .07, 'triangle', -90); },
    shield() { snd.noise(.12, .34, 300); snd.tone(95, .18, .12, 'triangle', -30); },
    cheer() { snd.noise(1.1, .3, 1250); setTimeout(() => snd.noise(.7, .2, 2000), 120); },      // a ball won: short, so that a goal stays the loudest
    won1() { snd.tone(587, .12, .06, 'triangle', 40); setTimeout(() => snd.tone(880, .2, .06, 'triangle', 30), 80); },      // the ball is ours: two notes up, over the cheer
    fresh() { snd.noise(.5, .12, 700); for (const [i, d] of [0, 190, 380].entries()) setTimeout(() => { snd.tone(82, .16, .2, 'sine', -22); snd.tone(330 + i * 65, .12, .035, 'triangle', 20); }, d); },      // one from the bench has the ball: three heartbeats, each a little higher
    freshgoal() { for (const [i, hz] of [784, 988, 1175, 1568].entries()) setTimeout(() => { snd.tone(hz, .5, .05, 'triangle'); snd.tone(hz / 2, .5, .03, 'triangle'); }, 620 + i * 110); snd.noise(3.2, .3, 1400); },      // on top of net()
    save() { snd.noise(.09, .4, 420); snd.tone(150, .12, .1, 'triangle', -60); },
    whistle() { snd.tone(2150, .3, .035, 'square', 50); snd.tone(2240, .3, .028, 'square', -30); },
    fulltime() { for (const d of [0, 330, 660]) setTimeout(() => { snd.tone(2150, d === 660 ? .8 : .22, .035, 'square', 40); snd.tone(2240, d === 660 ? .8 : .22, .028, 'square', -30); }, d); },
    net() {                       // our goal: the net, a roar in two waves, and a rising chord
      snd.noise(.3, .4, 3200); snd.noise(2.6, .5, 1100); setTimeout(() => snd.noise(2.2, .34, 1700), 260);
      snd.tone(65, .5, .2, 'sine', -20);
      for (const [i, hz] of [392, 523, 659, 784, 1047].entries()) setTimeout(() => { snd.tone(hz, .9, .055, 'triangle'); snd.tone(hz * 2, .5, .018, 'sine'); }, 90 + i * 95);
    },
    groan() { snd.noise(.3, .3, 2600); snd.noise(1.3, .3, 420); snd.tone(196, .9, .06, 'sawtooth', -80); },
    won() { for (const [i, hz] of [523, 659, 784].entries()) setTimeout(() => snd.tone(hz, .4, .05, 'triangle'), i * 80); },
  };
  one = {
    on, snd, log, cue(id) { fx(id, cues[id]); },
    unlock() { try { snd.unlock(); } catch {} awake = true; swell(); },
    crowd(x, secs) { level = Math.max(0, Math.min(1, x)); awake = true; swell(secs); },
    rest() { awake = false; swell(.25); },
  };
  return one;
}
