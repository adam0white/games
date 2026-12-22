// Sound made in code, for phones. A phone keeps audio silent until it is started inside a touch, and
// iOS Safari may refuse on touch-down, so the kit tries again whenever a finger lifts.
//   const snd = sound({ on: () => save.sound, setup: ctx => { build looping nodes once }, floor: 0.0001 });
//   floor is the gain a note fades to: 0.0001 rings out softly, 0.001 ends sooner at a louder level
//   snd.unlock()   call inside a tap handler (a Play button)
//   snd.tone(440, 0.3, 0.1, 'triangle', slide)   snd.noise(0.12, 0.2, 1800)
//   snd.hold()     silence while paused; snd.release() to go on
//   dest: () => master   route tone and noise through a game's own gain, including cues already playing at pause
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
// One Music switch for every kit game on this device (2026-12-07, beads lab-13r): `musicSwitch()` below. The bed plays
// only while it is on; Sound stays the master, and the game's own cues keep playing with Music off.
import { music } from './music.js';
import { settings } from './settings.js';
import { read } from './save.js';

const asleep = c => c.state === 'suspended' || c.state === 'interrupted';
const cueNow = performance.now.bind(performance); // slowPace() may later scale the game clock
export function sound({ on = () => true, setup = null, floor = 0.0001, music: bed = null, dest = null } = {}) {
  let ctx = null, held = false, song = null, since = 0, seed = 1, playing = false;
  let pausedRunning = false, unlocking = false, releaseUntil = 0, pending = null;
  function playPending() {
    if (!pending || ctx.state !== 'running') return;
    const { cues, until } = pending;
    pending = null; // several resume promises and statechange can all report the same wake
    if (cueNow() < until) for (const { play, args } of cues) play(...args);
  }
  function wake() {
    try {
      ctx.resume().then(playPending).catch(() => {});
    } catch {} // a refused resume is tried again on the next touch
  }
  function conduct() {
    if (!song) return;
    try {
      const play = on() && musicOn() && (bed.on?.() ?? true) && !held && !document.hidden && ctx.state === 'running';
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
        const ac = new (window.AudioContext || window.webkitAudioContext)();
        try {
          ac.addEventListener?.('statechange', playPending);
          setup?.(ac);
        } catch {
          try { ac.close().catch(() => {}); } catch {}
          return null;
        }
        ctx = ac;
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
  function effectContext(play, args) {
    const ac = held ? null : get();
    if (!ac || ac.state === 'running') return ac;
    if ((unlocking || releaseUntil) && asleep(ac)) {
      unlocking = false;
      pending ??= { cues: [], until: releaseUntil || cueNow() + 150 };
      pending.cues.push({ play, args });
    }
    return null;
  }
  const api = {
    get ctx() { return ctx; },
    get song() { return song; },
    unlock() {
      // An unlock inside release belongs to the same chord. Alone it gets one cue.
      if (!releaseUntil) {
        pending = null; unlocking = true;
        queueMicrotask(() => { unlocking = false; });
      }
      return get();
    },
    hold() {
      unlocking = false; releaseUntil = 0; pending = null;
      if (!held) pausedRunning = ctx?.state === 'running';
      held = true; conduct(); try { ctx?.suspend().catch(() => {}); } catch {}
    },
    release() {
      if (held && pausedRunning) {
        releaseUntil = cueNow() + 150;
        queueMicrotask(() => { releaseUntil = 0; });
      }
      held = false; if (ctx && on()) wake(); conduct();
    },
    // A note that fades out. `slide` moves the pitch by that many hertz over the note.
    tone(freq, dur = 0.08, vol = 0.12, type = 'sine', slide = 0) {
      const ac = effectContext(api.tone, arguments); if (!ac) return;
      try {
        const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime;
        o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
        v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(floor, t + dur);
        o.connect(v).connect(dest?.() ?? ac.destination); o.start(t); o.stop(t + dur);
      } catch {}
    },
    // A short burst of filtered noise: a crunch, a splash.
    noise(dur = 0.12, vol = 0.2, hz = 1800) {
      const ac = effectContext(api.noise, arguments); if (!ac) return;
      try {
        const n = Math.ceil(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
        const src = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
        src.buffer = buf; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = 0.8; v.gain.value = vol;
        src.connect(f).connect(v).connect(dest?.() ?? ac.destination); src.start();
      } catch {}
    },
  };
  try { (window.kitAudio ??= []).push(api); } catch {} // for checks: kitAudio[0].tone() is a cue, whatever Music says
  return api;
}

// The Music switch (2026-12-07, beads lab-13r). One setting for the device, like 'kit:lang': a player who wants quiet in one
// game has it in all of them. Kept through settings.js under 'kit:music' ('1' on, the default; '0' off). It silences only the
// bed (sound({ music })); Sound stays the master switch and the game's cues keep playing.
//   const mus = musicSwitch({ rec, buttons: ['music', 'music2'], lang: () => lang });
//   rec.start({ ...mus.snapshot(), ... })      records the value in use with each run; a change is a 'setting' event
//   mus.draw()                                  after a language change
// words(on) gives the button text when a game writes its switches its own way ('Music on'); else the kit's words below.
export const MUSIC_KEY = 'kit:music';
export const MUSIC_WORDS = { en: { on: 'Music: on', off: 'Music: off' }, tr: { on: 'Müzik: açık', off: 'Müzik: kapalı' } };
let shared = null;
const musicSet = () => (shared ??= settings('kit', { music: { values: ['1', '0'], def: '1', key: MUSIC_KEY } }));
export const musicOn = () => musicSet().get('music') === '1';
// For a switch drawn elsewhere (the root page's Settings sheet): the same key, and other tabs hear of it as usual.
export const setMusic = on => { musicSet().set('music', on ? '1' : '0'); };
// Another tab, or a page coming back from the back-forward cache, may have changed it: read storage again.
function fresh() { if (read(MUSIC_KEY) !== null) shared = null; }
try { addEventListener('storage', e => { if (e.key === MUSIC_KEY) fresh(); }); addEventListener('pageshow', e => { if (e.persisted) fresh(); }); } catch {}
export function musicSwitch({ rec = null, buttons = [], lang = () => document.documentElement.lang, words = null, onChange = null } = {}) {
  const els = () => buttons.map(b => (typeof b === 'string' ? document.getElementById(b) : b)).filter(Boolean);
  const draw = () => {
    const on = musicOn(), w = MUSIC_WORDS[String(lang() || '').slice(0, 2) === 'tr' ? 'tr' : 'en'];
    for (const b of els()) { b.textContent = words ? words(on) : on ? w.on : w.off; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('off', !on); }
  };
  for (const b of els()) b.addEventListener('click', () => {
    const from = musicSet().get('music'), to = from === '1' ? '0' : '1';
    musicSet().set('music', to);
    try { rec?.event('setting', { name: 'music', from, to, def: '1' }); } catch {} // the shape settings.js records
    draw(); onChange?.(to === '1');
  });
  try { addEventListener('storage', e => { if (e.key === MUSIC_KEY) draw(); }); addEventListener('pageshow', e => { if (e.persisted) draw(); }); } catch {}
  draw();
  return { on: musicOn, snapshot: () => ({ music: musicSet().get('music') }), draw };
}
