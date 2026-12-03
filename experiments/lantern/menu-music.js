// The menu's own music (round fifteen; owner: the old menu sound "sounds like static and isn't pleasing after a minute").
// That sound was the river's looping noise bed, not music. This is a quiet loop for the menu: sine pads on a slow D-major
// progression and a few soft bell notes from the pentatonic scale. Oscillators only: no noise, no sawtooth, no detuned
// stacks, nothing that wobbles faster than a breath. Everything goes through one lowpass and one gain into `dest`.
//   const m = menuMusic(ac, dest, { seed });   build once, after the page's audio has started
//   m.set(true)   fade in over FADE seconds and keep scheduling; m.set(false) fades out and stops scheduling
//   m.stop()      for good
//   menuPlan(seconds, seed)   the notes the loop plays in its first `seconds`, as plain data (the node test reads it)
const midi = n => 440 * 2 ** ((n - 69) / 12);
function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Eight chords, three voices each, CHORD seconds apiece: one pass is about a minute, and the bells differ on every pass.
export const CHORDS = [[50, 57, 66], [43, 59, 66], [47, 57, 62], [45, 57, 64], [42, 57, 62], [43, 57, 62], [40, 55, 62], [45, 55, 61]]; // D, Gmaj7, Bm7, Asus2, D/F#, Gsus2, Em7, A7
export const CHORD = 8, CYCLE = CHORDS.length * CHORD;
const BELLS = [74, 76, 78, 81, 83, 86]; // D major pentatonic, an octave and a bit above the pads
const PAD = { vol: 0.014, attack: 2.5, over: 1.5 }; // each chord rings on `over` seconds into the next, so the change is a crossfade
const BELL = { vol: 0.025, partial: 0.003, dur: 2.5, gapMin: 2.2, gapMax: 5 };
// The loudest the notes can add up to: two chords crossfading and two bells ringing at once (a bell lasts 2.5 s and the gap is
// at least 2.2 s). A bound on summed peak gains, before the master LEVEL.
export const MENU_PEAK = 2 * 3 * PAD.vol + 2 * (BELL.vol + BELL.partial);
export const LEVEL = 1, FADE = 1.5, CUT = 1800;

// The notes of pass k, at times from the loop's start. The bells of a pass come from their own seed, so pass k sounds the same
// whether it is planned in one go (menuPlan) or bit by bit (the scheduler).
function pass(k, seed) {
  const out = [], t0 = k * CYCLE, r = rng((seed ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0);
  CHORDS.forEach((chord, i) => { for (const n of chord) out.push({ at: t0 + i * CHORD, dur: CHORD + PAD.over, freq: midi(n), type: 'sine', vol: PAD.vol, attack: PAD.attack, kind: 'pad' }); });
  // Busier and quieter passes take turns over about four minutes, so the loop does not settle into one texture.
  const busy = 0.5 + 0.5 * Math.sin(k * Math.PI / 2);
  let at = t0 + 1 + r() * 2;
  while (at < t0 + CYCLE) {
    const n = BELLS[Math.floor(r() * BELLS.length)];
    out.push({ at, dur: BELL.dur, freq: midi(n), type: 'sine', vol: BELL.vol, attack: 0.02, kind: 'bell' });
    out.push({ at, dur: 0.8, freq: midi(n) * 2, type: 'sine', vol: BELL.partial, attack: 0.01, kind: 'partial' });
    at += BELL.gapMin + (BELL.gapMax - BELL.gapMin) * (1 - busy * 0.5) * r();
  }
  return out;
}
export function menuPlan(seconds, seed = 1) {
  const out = [];
  for (let k = 0; k * CYCLE < seconds; k++) out.push(...pass(k, seed).filter(n => n.at < seconds));
  return out;
}

export function menuMusic(ac, dest = ac.destination, { seed = 1 } = {}) {
  const master = ac.createGain(), lp = ac.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = CUT; lp.Q.value = 0.5;
  master.gain.value = 0; lp.connect(master).connect(dest);
  let timer = null, off = null, start = 0, k = 0, queue = [], on = false;
  const AHEAD = 1.5; // seconds scheduled ahead on the audio clock, so a slow frame never leaves a gap
  function play(n) {
    try {
      const o = ac.createOscillator(), v = ac.createGain(), at = start + n.at, end = at + n.dur;
      o.type = n.type; o.frequency.setValueAtTime(n.freq, at);
      v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(n.vol, at + n.attack);
      if (n.kind === 'pad') { v.gain.setValueAtTime(n.vol, end - 3); v.gain.linearRampToValueAtTime(0, end); }
      else v.gain.exponentialRampToValueAtTime(0.0001, end);
      o.connect(v).connect(lp); o.start(at); o.stop(end + 0.05);
    } catch {}
  }
  function pump() {
    const until = ac.currentTime - start + AHEAD;
    while (!queue.length || queue[queue.length - 1].at < until) { queue.push(...pass(k, seed)); k++; }
    while (queue.length && queue[0].at < until) { const n = queue.shift(); if (start + n.at + n.dur > ac.currentTime) play(n); }
  }
  function ramp(to) {
    const g = master.gain, now = ac.currentTime;
    try { g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(to, now + FADE); } catch { g.value = to; }
  }
  return {
    set(want) {
      want = Boolean(want); if (want === on) return; on = want;
      clearTimeout(off); off = null;
      if (on) {
        if (!timer) { start = ac.currentTime + 0.05; k = 0; queue = []; pump(); timer = setInterval(pump, 250); } // from the top: nothing half-scheduled is left from before
        ramp(LEVEL);
      } else {
        ramp(0);
        off = setTimeout(() => { clearInterval(timer); timer = null; }, FADE * 1000 + 100); // stop scheduling once the fade is done
      }
    },
    stop() { on = false; clearTimeout(off); clearInterval(timer); timer = null; ramp(0); },
    get on() { return on; },
    master,
    plan: menuPlan,
  };
}
