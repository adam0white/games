// Hillfall sound: every cue and the battle score are made in code on the Web Audio clock. No audio files.
// The score has three layers (bass and pad, a plucked line, drums) and `heat` 0..1 brings them in as fighting grows.
import { sound, musicOn } from '../kit/audio.js';

export function makeAudio({ on }) {
  const snd = sound({ on });
  let out = null, musicGain = null, timer = null, step = 0, nextAt = 0, heat = 0, wantHeat = 0, key = 0, playing = false, noiseBuf = null, last = {};
  const ctx = () => { const ac = snd.unlock(); if (ac && !out) { out = ac.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 6; out.connect(ac.destination); musicGain = ac.createGain(); musicGain.gain.value = 0; musicGain.connect(out); const n = ac.sampleRate; noiseBuf = ac.createBuffer(1, n, n); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } return ac; };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function tone(f, at, dur, vol, type = 'sine', dest = out, slide = 0) {
    const ac = snd.ctx; if (!ac || !dest) return;
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), at + dur);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(dest); o.start(at); o.stop(at + dur + 0.02);
  }
  function hiss(at, dur, vol, freq, q = 1, dest = out, type = 'bandpass') {
    const ac = snd.ctx; if (!ac || !dest || !noiseBuf) return;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(f).connect(g).connect(dest); s.start(at, Math.random() * 0.5); s.stop(at + dur + 0.02);
  }
  // a cue, at most once per `gap` ms so forty ants biting do not become a wall of noise
  function cue(name, gap, fn) { if (!on()) return; const ac = ctx(); if (!ac || ac.state !== 'running') return; const now = performance.now(); if (now - (last[name] ?? 0) < gap) return; last[name] = now; try { fn(ac.currentTime, ac); } catch {} }
  const sfx = {
    lift: mine => cue('honey', 300, t => {
      const root = mine ? 76 : 69;
      for (let i = 0; i < 3; i++) tone(hz(root + (mine ? 4 : -3) * i), t + 0.065 * i, 0.24, 0.1);
    }),
    deliver: mine => cue('deliver', 500, t => {
      const notes = mine ? [62, 69, 74, 78, 81] : [69, 65, 62, 58, 53];
      notes.forEach((n, i) => tone(hz(n), t + i * 0.085, 0.52, 0.14, 'triangle'));
      for (const f of [120, 124, 129]) tone(f, t + 0.3, 1.72, 0.042, 'sawtooth', out, 245);
    }),
    swarm: () => cue('swarm', 500, t => {
      hiss(t, 0.68, 0.33, 620, 0.6); tone(164, t, 0.57, 0.35, 'sine', out, -127);
    }),
    bite: () => cue('bite', 55, t => { hiss(t, 0.05, 0.1, 2400 + Math.random() * 1200, 2); tone(170 + Math.random() * 60, t, 0.05, 0.05, 'square'); }),
    spit: () => cue('spit', 70, t => { tone(900, t, 0.12, 0.05, 'sine', out, -600); hiss(t, 0.06, 0.04, 5000, 3); }),
    die: () => cue('die', 60, t => { tone(260, t, 0.16, 0.09, 'sawtooth', out, -200); hiss(t, 0.12, 0.09, 900, 1); }),
    lose: () => cue('lose', 200, t => { tone(196, t, 0.22, 0.08, 'triangle', out, -90); }),
    hill: () => cue('hill', 160, t => { tone(70, t, 0.2, 0.22, 'sine', out, -30); hiss(t, 0.15, 0.1, 300, 0.7); }),
    spawn: () => cue('spawn', 90, t => { tone(520, t, 0.07, 0.05, 'triangle'); tone(780, t + 0.06, 0.09, 0.05, 'triangle'); }),
    order: () => cue('order', 60, t => { tone(660, t, 0.05, 0.05, 'triangle'); }),
    select: () => cue('select', 60, t => { tone(880, t, 0.04, 0.04, 'sine'); }),
    refuse: () => cue('refuse', 150, t => { tone(160, t, 0.12, 0.08, 'square'); }),
    coin: () => cue('coin', 110, t => { tone(1320, t, 0.05, 0.025, 'sine'); }),
    click: () => cue('click', 40, t => { tone(540, t, 0.04, 0.05, 'triangle'); }),
    capture: mine => cue('capture', 200, t => { const n = mine ? [72, 76, 79, 84] : [72, 68, 65, 60]; n.forEach((m, i) => tone(hz(m), t + i * 0.09, 0.3, 0.09, 'triangle')); }),
    power: kind => cue('power', 150, t => { if (kind === 'frenzy') { tone(110, t, 0.5, 0.16, 'sawtooth', out, 330); hiss(t, 0.5, 0.12, 1200, 0.5); } else if (kind === 'mend') { [76, 83, 88].forEach((m, i) => tone(hz(m), t + i * 0.07, 0.6, 0.08, 'sine')); } else { hiss(t, 0.7, 0.12, 6000, 6); tone(1400, t, 0.6, 0.03, 'sawtooth', out, 500); } }),
    windfall: () => cue('windfall', 300, t => { tone(880, t, 0.5, 0.08, 'sine', out, -700); tone(90, t + 0.5, 0.3, 0.25, 'sine', out, -40); hiss(t + 0.5, 0.25, 0.15, 400, 0.6); }),
    alarm: () => cue('alarm', 2500, t => { for (let i = 0; i < 3; i++) tone(620, t + i * 0.16, 0.12, 0.09, 'square', out, 120); }),
    tier: () => cue('tier', 300, t => { [60, 64, 67, 72, 76].forEach((m, i) => tone(hz(m), t + i * 0.08, 0.5, 0.08, 'triangle')); }),
    horn: () => cue('horn', 400, t => { tone(98, t, 1.1, 0.16, 'sawtooth', out, 12); tone(147, t + 0.05, 1.0, 0.1, 'sawtooth', out, 10); }),
    win: () => cue('win', 500, t => { [60, 64, 67, 72, 67, 72, 76, 79, 84].forEach((m, i) => tone(hz(m), t + i * 0.11, 0.5, 0.1, 'triangle')); }),
    defeat: () => cue('defeat', 500, t => { [67, 63, 60, 55, 51, 48].forEach((m, i) => tone(hz(m), t + i * 0.17, 0.7, 0.1, 'sawtooth')); }),
  };

  // ---- the score: 16 steps a bar at 112 bpm, four bars of chords in a minor key
  const CH = [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -1, 2]], LINE = [0, 7, 3, 7, 10, 7, 3, 12, 0, 7, 3, 7, 10, 12, 15, 10];
  function schedule() {
    const ac = snd.ctx; if (!ac || !playing) return;
    const spb = 60 / 112 / 4;
    if (nextAt < ac.currentTime) nextAt = ac.currentTime + 0.05;
    while (nextAt < ac.currentTime + 0.3) {
      heat += (wantHeat - heat) * 0.04;
      const bar = Math.floor(step / 16) % 4, s = step % 16, ch = CH[bar], root = 45 + key + ch[0], t = nextAt;
      if (s === 0) { for (const n of ch) tone(hz(57 + key + n), t, spb * 16, 0.028 + heat * 0.012, 'triangle', musicGain); tone(hz(root - 12), t, spb * 12, 0.11, 'sine', musicGain); }
      if (s === 8 || (heat > 0.5 && s === 12)) tone(hz(root - 12), t, spb * 4, 0.08, 'sine', musicGain);
      if (s % 2 === 0 && (heat > 0.15 || s % 8 === 0)) { const n = LINE[(s + bar * 4) % 16]; tone(hz(69 + key + ch[0] + (n % 12 === 3 && bar === 2 ? 4 : n)), t, spb * 1.8, 0.03 + heat * 0.03, 'triangle', musicGain); }
      if (heat > 0.3) { if (s % 4 === 0) { tone(120, t, 0.12, 0.2 * heat + 0.05, 'sine', musicGain, -70); } if (s % 4 === 2) hiss(t, 0.03, 0.03 + heat * 0.03, 8000, 2, musicGain, 'highpass'); }
      if (heat > 0.6 && (s === 4 || s === 12)) hiss(t, 0.12, 0.09 * heat, 1800, 0.8, musicGain);
      if (heat > 0.75 && s % 2 === 1) tone(hz(81 + key + ch[(s >> 1) % 3]), t, spb, 0.02, 'square', musicGain);
      step++; nextAt += spb;
    }
  }
  return {
    snd, sfx,
    start(seed = 0) { const ac = ctx(); if (!ac) return; key = [0, -2, 3, -4, 2][Math.abs(seed) % 5]; step = 0; nextAt = 0; playing = true; clearInterval(timer); timer = setInterval(schedule, 90); this.volume(); },
    stop() { playing = false; clearInterval(timer); if (musicGain && snd.ctx) musicGain.gain.setTargetAtTime(0, snd.ctx.currentTime, 0.3); },
    heat(h) { wantHeat = Math.min(1, Math.max(0, h)); },
    volume() { if (musicGain && snd.ctx) musicGain.gain.setTargetAtTime(on() && musicOn() && playing ? 0.8 : 0, snd.ctx.currentTime, 0.3); },
    hold() { snd.hold(); }, release() { snd.release(); },
    get state() { return { playing, heat, step }; },
  };
}
