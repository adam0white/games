/**
 * Every sound is made here in code with Web Audio: a wind bed, a distant wolf, the bell, the lantern's creak,
 * footsteps in snow, a door, a low tone for a breach and a warm one for a threat turned back. One master gain.
 * Nothing sounds until `setOn(true)` has been called and the browser has seen a user gesture; turning it off
 * silences and suspends the context.
 */
import type { SceneEventKind, Weather } from './types.ts';

export type SoundName = 'wolf' | 'bell' | 'creak' | 'steps' | 'door' | 'breach' | 'warm' | 'call';

/** Pure: what each moment sounds like (null: silent). */
export const EVENT_SOUND: Record<SceneEventKind, SoundName | null> = {
  'wolf-approach': 'wolf',
  'wolf-turned': 'warm',
  breach: 'breach',
  'thief-at-wall': 'creak',
  'thief-repelled': 'warm',
  freeze: null,
  'leave-post': 'steps',
  relief: 'steps',
  bell: 'bell',
  'grain-taken': 'breach',
  arrival: 'door',
  dawn: 'warm',
  call: 'call',
  nod: null,
  refuse: null,
  'no-answer': null,
};

/** Pure: how loud the wind bed is, 0..1. */
export function windLevel(weather: Weather, night: boolean): number {
  const base = weather === 'storm' ? 1 : weather === 'wind' ? 0.7 : weather === 'snow' ? 0.32 : 0.2;
  return night ? base : base * 0.6;
}

export interface SceneSound {
  setOn(on: boolean): void;
  readonly on: boolean;
  setWind(level: number): void;
  play(name: SoundName): void;
  destroy(): void;
}

type AudioCtor = typeof AudioContext;

export function createSound(): SceneSound {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let windGain: GainNode | null = null;
  let windFilter: BiquadFilterNode | null = null;
  let noise: AudioBuffer | null = null;
  let on = false;
  let wind = 0.3;
  let unlock: (() => void) | null = null;

  const build = (): boolean => {
    if (ctx) return true;
    const Ctor: AudioCtor | undefined =
      typeof window === 'undefined'
        ? undefined
        : (window.AudioContext ??
          (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext);
    if (!Ctor) return false;
    try {
      ctx = new Ctor();
    } catch {
      return false;
    }
    master = ctx.createGain();
    master.gain.value = 0;
    const squash = ctx.createDynamicsCompressor();
    master.connect(squash).connect(ctx.destination);
    // Two seconds of soft noise, shared by the wind, the footsteps and the door.
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = last * 0.96 + (Math.random() * 2 - 1) * 0.04;
      data[i] = last * 6;
    }
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.7;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    src.connect(windFilter).connect(windGain).connect(master);
    src.start();
    // The wind breathes: two slow oscillators move its pitch and its loudness.
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.11;
    const gustDepth = ctx.createGain();
    gustDepth.gain.value = 180;
    gust.connect(gustDepth).connect(windFilter.frequency);
    gust.start();
    return true;
  };

  const apply = () => {
    if (!ctx || !master || !windGain) return;
    const now = ctx.currentTime;
    master.gain.setTargetAtTime(on ? 0.6 : 0, now, 0.12);
    windGain.gain.setTargetAtTime(0.5 * wind, now, 1.2);
    if (on) void ctx.resume().catch(() => undefined);
    else void ctx.suspend().catch(() => undefined);
  };

  const env = (g: GainNode, at: number, peak: number, attack: number, decay: number) => {
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  };

  const tone = (
    freq: number,
    at: number,
    peak: number,
    attack: number,
    decay: number,
    type: OscillatorType = 'sine',
  ) => {
    if (!ctx || !master) return null;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    env(g, at, peak, attack, decay);
    o.connect(g).connect(master);
    o.start(at);
    o.stop(at + attack + decay + 0.1);
    return o;
  };

  const burst = (at: number, peak: number, decay: number, freq: number, q = 0.8) => {
    if (!ctx || !master || !noise) return;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    env(g, at, peak, 0.008, decay);
    src.connect(f).connect(g).connect(master);
    src.start(at, Math.random());
    src.stop(at + decay + 0.1);
  };

  const sounds: Record<SoundName, (at: number) => void> = {
    wolf: (at) => {
      // A long howl far off: up, held, falling away.
      const o = tone(300, at, 0.09, 0.5, 2.4, 'triangle');
      if (!o) return;
      o.frequency.setValueAtTime(300, at);
      o.frequency.exponentialRampToValueAtTime(520, at + 0.7);
      o.frequency.setValueAtTime(520, at + 1.5);
      o.frequency.exponentialRampToValueAtTime(330, at + 2.8);
      const o2 = tone(302, at + 0.9, 0.04, 0.6, 1.8, 'sine');
      o2?.frequency.exponentialRampToValueAtTime(470, at + 1.6);
    },
    bell: (at) => {
      for (const [ratio, peak, decay] of [
        [1, 0.3, 2.6],
        [2.0, 0.16, 1.8],
        [2.76, 0.11, 1.2],
        [4.07, 0.06, 0.8],
        [5.4, 0.035, 0.5],
      ] as const)
        tone(196 * ratio, at, peak, 0.006, decay);
      burst(at, 0.2, 0.05, 2400, 1.5);
    },
    creak: (at) => {
      const o = tone(96, at, 0.05, 0.05, 0.36, 'sawtooth');
      o?.frequency.linearRampToValueAtTime(132, at + 0.2);
      o?.frequency.linearRampToValueAtTime(104, at + 0.4);
      burst(at, 0.03, 0.3, 1800, 6);
    },
    steps: (at) => {
      for (let i = 0; i < 4; i++) {
        burst(at + i * 0.34, 0.26, 0.09, 900, 0.7);
        burst(at + i * 0.34 + 0.05, 0.12, 0.07, 2600, 1.2);
      }
    },
    door: (at) => {
      sounds.creak(at);
      const o = tone(92, at + 0.45, 0.4, 0.005, 0.18);
      o?.frequency.exponentialRampToValueAtTime(48, at + 0.62);
      burst(at + 0.45, 0.2, 0.05, 500, 0.6);
    },
    breach: (at) => {
      const o = tone(110, at, 0.3, 0.04, 1.3, 'triangle');
      o?.frequency.exponentialRampToValueAtTime(78, at + 1.2);
      tone(116.5, at, 0.16, 0.04, 1.1);
    },
    warm: (at) => {
      tone(329.6, at, 0.12, 0.05, 0.9);
      tone(415.3, at + 0.08, 0.1, 0.05, 0.9);
      tone(493.9, at + 0.16, 0.08, 0.05, 1.0);
    },
    call: (at) => {
      // A called name, wordless: two short notes.
      tone(392, at, 0.07, 0.02, 0.16, 'triangle');
      tone(523.3, at + 0.16, 0.07, 0.02, 0.22, 'triangle');
    },
  };

  return {
    get on() {
      return on;
    },
    setOn(next) {
      on = next;
      if (!on) {
        apply();
        return;
      }
      if (!build()) return;
      apply();
      // If this call was not inside a gesture, the context stays suspended: start on the next tap or key.
      if (ctx && ctx.state !== 'running' && !unlock && typeof window !== 'undefined') {
        unlock = () => {
          if (on) apply();
          if (unlock) {
            window.removeEventListener('pointerdown', unlock);
            window.removeEventListener('keydown', unlock);
          }
          unlock = null;
        };
        window.addEventListener('pointerdown', unlock);
        window.addEventListener('keydown', unlock);
      }
    },
    setWind(level) {
      wind = Math.max(0, Math.min(1, level));
      if (on) apply();
    },
    play(name) {
      if (!on || !ctx || ctx.state !== 'running') return;
      sounds[name](ctx.currentTime + 0.02);
    },
    destroy() {
      on = false;
      if (unlock && typeof window !== 'undefined') {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      }
      void ctx?.close().catch(() => undefined);
      ctx = null;
    },
  };
}
