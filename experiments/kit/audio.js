// Sound made in code, for phones. A phone keeps audio silent until it is started inside a touch, and
// iOS Safari may refuse on touch-down, so the kit tries again whenever a finger lifts.
//   const snd = sound({ on: () => save.sound, setup: ctx => { build looping nodes once }, floor: 0.0001 });
//   floor is the gain a note fades to: 0.0001 rings out softly, 0.001 ends sooner at a louder level
//   snd.unlock()   call inside a tap handler (a Play button)
//   snd.tone(440, 0.3, 0.1, 'triangle', slide)   snd.noise(0.12, 0.2, 1800)
//   snd.hold()     silence while paused; snd.release() to go on
// An iPhone with its silent switch on mutes Web Audio in the default session (tester t1, note #80: "there is no sound").
// When the game's sound is on, the kit asks for the 'playback' audio session (Safari 16.4+), which plays through the
// silent switch, as a video does. It also pauses music from other apps. The game's own Sound button stays the way to mute.
// iOS Safari also has an 'interrupted' state (WebKit's AudioContextState: a call, Siri, another app's audio, the phone
// locked): like 'suspended', it needs resume() in a touch, so the kit treats both alike (2026-11-29).
// A bed of music (2026-11-29, owner: "seeing the music button ... made me think there's something there I can't hear"):
//   sound({ on, music: { preset: 'bell', volume: 0.5, key, bpm, on: () => musicOn } })
// builds a kit/music.js score on the context and plays it whenever sound (and music.on, if given) is on, the page is
// shown and the sound is not held, fading out otherwise. Its mood drifts slowly: busier and brighter over about four
// minutes, then quieter again. Any music.js option passes through. `snd.song` is the score (null until the first tap),
// for a game that wants ember() or chime(n). A game that conducts its own score in `setup` leaves `music` out.
import { music } from './music.js';

const asleep = c => c.state === 'suspended' || c.state === 'interrupted';
export function sound({ on = () => true, setup = null, floor = 0.0001, music: bed = null } = {}) {
  let ctx = null, held = false, song = null, since = 0, seed = 1, playing = false;
  const wake = () => { try { ctx.resume().catch(() => {}); } catch {} }; // a refused resume is tried again on the next touch
  function conduct() {
    if (!song) return;
    try {
      const play = on() && (bed.on?.() ?? true) && !held && !document.hidden && ctx.state === 'running';
      if (play && !playing) song.start(seed); // from the top of a chord: the clock may have run past it while off
      playing = play;
      const t = (performance.now() - since) / 1000, wave = 0.5 - 0.5 * Math.cos(2 * Math.PI * t / 240); // 0 to 1 and back over four minutes
      song.set({ on: play, progress: 0.1 + 0.65 * wave, danger: 0, light: 1 });
    } catch {}
  }
  function get() {
    if (!on()) return null;
    try {
      if (!ctx) {
        try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch {}
        ctx = new (window.AudioContext || window.webkitAudioContext)(); setup?.(ctx);
        if (bed) startBed();
      }
      if (asleep(ctx) && !held) wake();
    } catch { return null; }
    return ctx;
  }
  function startBed() {
    try {
      const { on: _, volume = 0.5, seed: first = 1 + Math.floor(Math.random() * 1e6), ...opts } = bed;
      seed = first; song = music(ctx, opts); song.volume(volume); since = performance.now();
      setInterval(conduct, 250); addEventListener('visibilitychange', conduct); ctx.addEventListener?.('statechange', conduct); conduct();
    } catch { song = null; }
  }
  // With a bed, the first tap anywhere starts it (a tap is the only moment a phone lets audio begin). Only on 'click':
  // it comes after the tapped button's own handler, so a first tap on a Sound switch that turns sound off starts nothing.
  for (const type of ['pointerup', 'touchend', 'click']) addEventListener(type, () => { try { if (bed && !ctx && !held && type === 'click') get(); else if (ctx && asleep(ctx) && !held && on()) wake(); } catch {} });
  return {
    get ctx() { return ctx; },
    get song() { return song; },
    unlock: get,
    hold() { held = true; conduct(); try { ctx?.suspend().catch(() => {}); } catch {} },
    release() { held = false; if (ctx && on()) wake(); conduct(); },
    // A note that fades out. `slide` moves the pitch by that many hertz over the note.
    tone(freq, dur = 0.08, vol = 0.12, type = 'sine', slide = 0) {
      if (held) return;
      const ac = get(); if (!ac) return;
      try {
        const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime;
        o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
        v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(floor, t + dur);
        o.connect(v).connect(ac.destination); o.start(t); o.stop(t + dur);
      } catch {}
    },
    // A short burst of filtered noise: a crunch, a splash.
    noise(dur = 0.12, vol = 0.2, hz = 1800) {
      if (held) return;
      const ac = get(); if (!ac) return;
      try {
        const n = Math.ceil(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
        const src = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
        src.buffer = buf; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = 0.8; v.gain.value = vol;
        src.connect(f).connect(v).connect(ac.destination); src.start();
      } catch {}
    },
  };
}
