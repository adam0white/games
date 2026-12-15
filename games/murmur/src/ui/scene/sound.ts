/** Sound made in code with Web Audio: no files. One master gain; nothing is created until a user gesture has
 * happened and sound is switched on. */

export const CUES = [
  'alarm',
  'scanner',
  'brakes',
  'clink',
  'pencil',
  'agree',
  'refuse',
  'tick',
  'drum',
] as const;
export type Cue = (typeof CUES)[number];
export type Ambience = 'bus' | null;

export interface SceneSound {
  /** Call from a pointer or key event. Safe to call often. */
  gesture(): void;
  setOn(on: boolean): void;
  play(cue: Cue): void;
  ambience(kind: Ambience): void;
  /** Tab hidden or scene paused. */
  suspend(hidden: boolean): void;
  destroy(): void;
}

/** Master level. Quiet on purpose: these sit under reading. */
export const MASTER_GAIN = 0.5;

type Ctor = typeof AudioContext;

export function createSound(): SceneSound {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let on = false;
  let gestured = false;
  let hidden = false;
  let wanted: Ambience = null;
  let hum: { stop: () => void } | null = null;
  let noiseBuffer: AudioBuffer | null = null;

  function ensure(): AudioContext | null {
    if (!on || !gestured) return null;
    if (!ctx) {
      const C: Ctor | undefined =
        (globalThis as { AudioContext?: Ctor }).AudioContext ??
        (globalThis as { webkitAudioContext?: Ctor }).webkitAudioContext;
      if (!C) return null;
      try {
        ctx = new C();
      } catch {
        return null;
      }
      master = ctx.createGain();
      master.gain.value = MASTER_GAIN;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended' && !hidden) void ctx.resume().catch(() => {});
    return ctx;
  }

  function noise(c: AudioContext): AudioBufferSourceNode {
    if (!noiseBuffer) {
      noiseBuffer = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let seed = 1234567;
      for (let i = 0; i < data.length; i++) {
        seed = (seed * 16807) % 2147483647;
        data[i] = (seed / 2147483647) * 2 - 1;
      }
    }
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    return src;
  }

  /** One enveloped oscillator note. */
  function note(
    c: AudioContext,
    out: AudioNode,
    type: OscillatorType,
    from: number,
    to: number,
    at: number,
    length: number,
    level: number,
    attack = 0.008,
  ) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  function hiss(
    c: AudioContext,
    out: AudioNode,
    type: BiquadFilterType,
    from: number,
    to: number,
    at: number,
    length: number,
    level: number,
    q = 0.8,
  ): GainNode {
    const src = noise(c);
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    if (to !== from) filter.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + Math.min(0.04, length / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    src.connect(filter).connect(gain).connect(out);
    src.start(at, Math.random() * 0.5);
    src.stop(at + length + 0.05);
    return gain;
  }

  function startHum() {
    const c = ensure();
    if (!c || !master || hum) return;
    const out = c.createGain();
    const low = c.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 170;
    out.gain.setValueAtTime(0.0001, c.currentTime);
    out.gain.exponentialRampToValueAtTime(0.11, c.currentTime + 1.2);
    const a = c.createOscillator();
    const b = c.createOscillator();
    const wobble = c.createOscillator();
    const depth = c.createGain();
    a.type = 'sawtooth';
    b.type = 'sawtooth';
    a.frequency.value = 54;
    b.frequency.value = 81.5;
    wobble.frequency.value = 0.35;
    depth.gain.value = 3;
    wobble.connect(depth).connect(a.frequency);
    const rumble = noise(c);
    const rumbleGain = c.createGain();
    rumbleGain.gain.value = 0.5;
    a.connect(low);
    b.connect(low);
    rumble.connect(rumbleGain).connect(low);
    low.connect(out).connect(master);
    for (const n of [a, b, wobble, rumble]) n.start();
    hum = {
      stop() {
        out.gain.cancelScheduledValues(c.currentTime);
        out.gain.setTargetAtTime(0.0001, c.currentTime, 0.25);
        for (const n of [a, b, wobble, rumble]) n.stop(c.currentTime + 1.2);
      },
    };
  }
  function stopHum() {
    hum?.stop();
    hum = null;
  }

  return {
    gesture() {
      gestured = true;
      if (on) {
        ensure();
        if (wanted === 'bus') startHum();
      }
    },
    setOn(value) {
      on = value;
      if (!on) {
        stopHum();
        if (ctx && ctx.state === 'running') void ctx.suspend().catch(() => {});
      } else if (ensure() && wanted === 'bus') startHum();
    },
    play(cue) {
      const c = ensure();
      if (!c || !master || hidden) return;
      const t = c.currentTime + 0.01;
      switch (cue) {
        case 'alarm': {
          const low = c.createBiquadFilter();
          low.type = 'lowpass';
          low.frequency.value = 2400;
          low.connect(master);
          for (let i = 0; i < 6; i++)
            note(c, low, 'square', i % 2 ? 740 : 988, i % 2 ? 740 : 988, t + i * 0.13, 0.1, 0.07);
          break;
        }
        case 'scanner':
          note(c, master, 'sine', 1750, 2500, t, 0.07, 0.12);
          note(c, master, 'sine', 2500, 2500, t + 0.09, 0.05, 0.08);
          break;
        case 'brakes':
          hiss(c, master, 'bandpass', 3400, 900, t, 0.85, 0.11, 1.4);
          note(c, master, 'sine', 620, 540, t, 0.5, 0.02, 0.1);
          note(c, master, 'sine', 70, 48, t + 0.72, 0.22, 0.2);
          break;
        case 'clink':
          for (const [f, d, l] of [
            [2090, 0, 0.1],
            [3140, 0, 0.05],
            [2480, 0.13, 0.07],
            [3720, 0.13, 0.035],
          ] as const)
            note(c, master, 'sine', f, f * 0.995, t + d, 0.28, l, 0.002);
          break;
        case 'pencil': {
          const g = hiss(c, master, 'bandpass', 2300, 3100, t, 0.85, 0.1, 0.9);
          // The scratch comes in strokes, like joined-up writing.
          for (let i = 0; i < 7; i++) g.gain.setValueAtTime(i % 2 ? 0.03 : 0.1, t + 0.06 + i * 0.105);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.86);
          break;
        }
        case 'agree':
          note(c, master, 'sine', 392, 392, t, 0.32, 0.12, 0.02);
          note(c, master, 'sine', 523.25, 523.25, t + 0.13, 0.5, 0.11, 0.02);
          note(c, master, 'triangle', 784, 784, t + 0.13, 0.4, 0.025, 0.03);
          break;
        case 'refuse':
          note(c, master, 'triangle', 311.1, 300, t, 0.3, 0.12, 0.02);
          note(c, master, 'triangle', 233.1, 220, t + 0.16, 0.55, 0.12, 0.02);
          break;
        case 'drum': {
          // Two beats, a street away: the skin, then the room it is not in.
          const far = c.createBiquadFilter();
          far.type = 'lowpass';
          far.frequency.value = 420;
          far.connect(master);
          for (const [d, l] of [
            [0.1, 0.34],
            [0.52, 0.24],
            [1.9, 0.26],
            [2.32, 0.18],
          ] as const) {
            note(c, far, 'sine', 118, 62, t + d, 0.34, l, 0.006);
            hiss(c, far, 'lowpass', 600, 180, t + d, 0.12, l * 0.35);
          }
          break;
        }
        case 'tick':
          hiss(c, master, 'highpass', 3000, 3000, t, 0.03, 0.14);
          note(c, master, 'sine', 1040, 980, t, 0.045, 0.07, 0.002);
          break;
      }
    },
    ambience(kind) {
      wanted = kind;
      if (kind === 'bus') startHum();
      else stopHum();
    },
    suspend(value) {
      hidden = value;
      if (!ctx) return;
      if (hidden && ctx.state === 'running') void ctx.suspend().catch(() => {});
      else if (!hidden && on) void ctx.resume().catch(() => {});
    },
    destroy() {
      stopHum();
      on = false;
      if (ctx) void ctx.close().catch(() => {});
      ctx = null;
      master = null;
    },
  };
}
