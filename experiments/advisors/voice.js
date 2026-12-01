// The two lights' voices. voiceParams is pure (checked in Node); sing plays one on a Web Audio context.
//
// Warm: low (330 Hz), round (strong low harmonics), a soft attack, a small rise. Cool: high (990 Hz), glassy (odd
// upper harmonics), a sharp attack, a wide rise. Each sounds from its own side of the screen. As the blur grows, every
// number slides toward one shared middle voice (560 Hz, centred), so at full blur the two are the same sound, as they
// are the same colour.

const WARM = { f: 330, harm: [1, 0.5, 0.22, 0.1, 0.04, 0.02], slide: 30, attack: 0.03, dur: 0.48, vol: 0.05 };
const COOL = { f: 990, harm: [1, 0.04, 0.34, 0.02, 0.24, 0.02], slide: 160, attack: 0.004, dur: 0.34, vol: 0.04 };
const MID = { f: 560, harm: [1, 0.26, 0.26, 0.06, 0.12, 0.02], slide: 80, attack: 0.012, dur: 0.4, vol: 0.045 };
const mix = (a, b, k) => a + (b - a) * k;

// who: 'w' or 'c'; blur 0 to 1; side: the screen side the light stands on ('left' or 'right')
export function voiceParams(who, blur, side) {
  const k = Math.max(0, Math.min(1, blur)), from = who === 'w' ? WARM : COOL;
  const r = v => +v.toFixed(5);
  return {
    f: r(from.f * (MID.f / from.f) ** k), // pitch slides in octaves, not hertz
    harm: from.harm.map((h, i) => r(mix(h, MID.harm[i], k))),
    slide: r(mix(from.slide, MID.slide, k)),
    attack: r(mix(from.attack, MID.attack, k)),
    dur: r(mix(from.dur, MID.dur, k)),
    vol: r(mix(from.vol, MID.vol, k)),
    pan: r((side === 'left' ? -0.4 : 0.4) * (1 - k)) + 0, // + 0 turns -0 into 0
  };
}

// One call of a light: the note and, 70 ms later, a softer one a third above. Returns the nodes' end time.
export function sing(ctx, dest, p, when = ctx.currentTime) {
  const real = new Float32Array(p.harm.length + 1), imag = new Float32Array(p.harm.length + 1);
  p.harm.forEach((h, i) => { imag[i + 1] = h; });
  const wave = ctx.createPeriodicWave(real, imag);
  const out = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
  if (out.pan) out.pan.value = p.pan;
  out.connect(dest);
  for (const [at, mul, vol, dur] of [[0, 1, p.vol, p.dur], [0.07, 1.25, p.vol * 0.7, p.dur * 0.75]]) {
    const t = when + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.setPeriodicWave(wave);
    o.frequency.setValueAtTime(p.f * mul, t); o.frequency.exponentialRampToValueAtTime(p.f * mul + p.slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + p.attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  return when + 0.07 + p.dur;
}
